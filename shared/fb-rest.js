// Minimal Firestore + Anonymous Auth client over REST (zero SDK, MV3-safe).
// Config lives in chrome.storage.local under `vibe_firebase`.
// Schema: spaces/{sid}, spaces/{sid}/members/{uid}, spaces/{sid}/data/{tasks|state}, pairCodes/{CODE}
(function (root) {
  'use strict';

  var KEY = 'vibe_firebase';
  var ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  var DEFAULT_PROJECT_ID = '';
  var DEFAULT_API_KEY = '';

  function randHex(bytes) {
    var a = new Uint8Array(bytes);
    crypto.getRandomValues(a);
    return Array.from(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  function randCode() {
    var a = new Uint8Array(6);
    crypto.getRandomValues(a);
    return Array.from(a, function (b) { return ALPHABET[b % ALPHABET.length]; }).join('');
  }
  function b64urlEncode(str) {
    var bytes = new TextEncoder().encode(str);
    var bin = '';
    bytes.forEach(function (b) { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function b64urlDecode(str) {
    var pad = str.replace(/-/g, '+').replace(/_/g, '/');
    while (pad.length % 4) pad += '=';
    var bin = atob(pad);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  async function getCfg() {
    var r = await chrome.storage.local.get([KEY]);
    return r[KEY] || null;
  }
  async function setCfg(c) {
    var o = {}; o[KEY] = c;
    await chrome.storage.local.set(o);
  }

  async function http(url, opts, timeoutMs) {
    var ctrl = new AbortController();
    var t = setTimeout(function () { ctrl.abort(); }, timeoutMs || 8000);
    try {
      var r = await fetch(url, Object.assign({}, opts, { signal: ctrl.signal }));
      var text = await r.text();
      var json = null;
      try { json = text ? JSON.parse(text) : null; } catch (e) {}
      return { ok: r.ok, status: r.status, json: json };
    } finally {
      clearTimeout(t);
    }
  }

  async function ensureToken(cfg) {
    if (cfg.idToken && cfg.expiresAt && cfg.expiresAt > Date.now() + 60000) return cfg;
    var res;
    if (cfg.refreshToken) {
      res = await http('https://securetoken.googleapis.com/v1/token?key=' + encodeURIComponent(cfg.apiKey), {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(cfg.refreshToken)
      });
      if (res.ok && res.json && res.json.id_token) {
        cfg.idToken = res.json.id_token;
        cfg.refreshToken = res.json.refresh_token || cfg.refreshToken;
        cfg.expiresAt = Date.now() + (parseInt(res.json.expires_in, 10) || 3600) * 1000;
        await setCfg(cfg);
        return cfg;
      }
    }
    res = await http('https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=' + encodeURIComponent(cfg.apiKey), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ returnSecureToken: true })
    });
    if (!res.ok || !res.json || !res.json.idToken) {
      var why = res.json && res.json.error && res.json.error.message;
      throw new Error('Anonymous sign-in failed' + (why ? ' (' + why + ')' : ''));
    }
    cfg.uid = res.json.localId;
    cfg.idToken = res.json.idToken;
    cfg.refreshToken = res.json.refreshToken;
    cfg.expiresAt = Date.now() + (parseInt(res.json.expiresIn, 10) || 3600) * 1000;
    await setCfg(cfg);
    return cfg;
  }

  function enc(v) {
    if (v instanceof Date) return { timestampValue: v.toISOString() };
    if (typeof v === 'boolean') return { booleanValue: v };
    if (typeof v === 'number') return { integerValue: String(Math.round(v)) };
    return { stringValue: String(v == null ? '' : v) };
  }
  function toFields(obj) {
    var f = {};
    Object.keys(obj).forEach(function (k) { f[k] = enc(obj[k]); });
    return { fields: f };
  }
  function fromFields(doc) {
    var out = {};
    var f = (doc && doc.fields) || {};
    Object.keys(f).forEach(function (k) {
      var v = f[k];
      out[k] = v.stringValue !== undefined ? v.stringValue
        : v.integerValue !== undefined ? Number(v.integerValue)
        : v.booleanValue !== undefined ? v.booleanValue
        : v.timestampValue !== undefined ? v.timestampValue : null;
    });
    return out;
  }

  function base(cfg) {
    return 'https://firestore.googleapis.com/v1/projects/' + encodeURIComponent(cfg.projectId) + '/databases/(default)/documents/';
  }
  async function call(cfg, method, path, body, query) {
    cfg = await ensureToken(cfg);
    var url = base(cfg) + path + (query ? '?' + query : '');
    return http(url, {
      method: method,
      headers: { 'Authorization': 'Bearer ' + cfg.idToken, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined
    });
  }
  function explain(res, what) {
    if (res.ok) return null;
    var msg = res.json && res.json.error && res.json.error.message;
    if (res.status === 403) return what + ': blocked by Firestore rules or API not enabled' + (msg ? ' (' + msg + ')' : '');
    if (res.status === 404) return what + ': not found or expired';
    return what + ': HTTP ' + res.status + (msg ? ' ' + msg : '');
  }

  function parseConfigInput(raw) {
    var s = String(raw || '').trim();
    if (!s) {
      return { mode: 'create', projectId: DEFAULT_PROJECT_ID, apiKey: DEFAULT_API_KEY };
    }
    if (/^[2-9A-HJ-NP-Z]{6}$/i.test(s)) {
      return { mode: 'join', projectId: DEFAULT_PROJECT_ID, apiKey: DEFAULT_API_KEY, code: s.toUpperCase() };
    }
    if (s.indexOf('cc1.') === 0) {
      try {
        var dec = JSON.parse(b64urlDecode(s.slice(4)));
        if (dec && dec.p && dec.k && dec.c) {
          return { mode: 'join', projectId: String(dec.p).trim(), apiKey: String(dec.k).trim(), code: String(dec.c).trim().toUpperCase() };
        }
      } catch (e) { return null; }
    }
    var key = (s.match(/apiKey["']?\s*[:=]\s*["']([^"']+)["']/) || [])[1];
    var pid = (s.match(/projectId["']?\s*[:=]\s*["']([^"']+)["']/) || [])[1];
    if (!key || !pid) return null;
    return { mode: 'create', apiKey: key.trim(), projectId: pid.trim() };
  }

  var FB = {
    getCfg: getCfg,
    isLinked: async function () {
      var c = await getCfg();
      return !!(c && c.apiKey && c.projectId && c.spaceId);
    },

    // Accepts either a Firebase web config (creates a private space) OR a `cc1...` pairing link (joins existing space).
    enable: async function (input) {
      var parsed = parseConfigInput(input);
      if (!parsed) throw new Error('Paste Firebase web config (apiKey + projectId) or a cc1... pairing link');
      if (parsed.mode === 'join') {
        return FB.joinWithCode(parsed.projectId, parsed.apiKey, parsed.code);
      }
      var cfg = { apiKey: parsed.apiKey, projectId: parsed.projectId };
      cfg = await ensureToken(cfg);
      var sid = randHex(16);
      var secret = randHex(16);
      var r = await call(cfg, 'PATCH', 'spaces/' + sid,
        toFields({ ownerUid: cfg.uid, joinSecret: secret, createdAt: new Date() }),
        'currentDocument.exists=false');
      var e = explain(r, 'Create space'); if (e) throw new Error(e);
      r = await call(cfg, 'PATCH', 'spaces/' + sid + '/members/' + cfg.uid,
        toFields({ joinedAt: new Date() }),
        'currentDocument.exists=false');
      e = explain(r, 'Join space'); if (e) throw new Error(e);
      cfg.spaceId = sid;
      cfg.spaceSecret = secret;
      await setCfg(cfg);
      return { projectId: cfg.projectId, joined: false };
    },

    joinWithCode: async function (projectId, apiKey, code) {
      var cleanCode = String(code || '').trim().toUpperCase();
      if (!/^[2-9A-HJ-NP-Z]{6}$/.test(cleanCode)) throw new Error('Pairing code must be 6 valid characters');
      var cfg = { apiKey: apiKey, projectId: projectId };
      cfg = await ensureToken(cfg);
      var r = await call(cfg, 'GET', 'pairCodes/' + cleanCode);
      var e = explain(r, 'Lookup pairing code'); if (e) throw new Error(e);
      var d = fromFields(r.json);
      if (!d.sid || !d.secret) throw new Error('Invalid pairing code payload');
      var jr = await call(cfg, 'PATCH', 'spaces/' + d.sid + '/members/' + cfg.uid,
        toFields({ secret: d.secret, joinedAt: new Date() }),
        'currentDocument.exists=false');
      var je = explain(jr, 'Join paired space'); if (je) throw new Error(je);
      // Burn single-use code (best-effort)
      try { await call(cfg, 'DELETE', 'pairCodes/' + cleanCode); } catch (err) {}
      cfg.spaceId = d.sid;
      cfg.spaceSecret = d.secret;
      await setCfg(cfg);
      return { projectId: cfg.projectId, joined: true };
    },

    makePairCode: async function () {
      var cfg = await getCfg();
      if (!cfg || !cfg.spaceId) throw new Error('Cloud sync is not enabled');
      var exp = new Date(Date.now() + 10 * 60 * 1000);
      for (var i = 0; i < 5; i++) {
        var code = randCode();
        var r = await call(cfg, 'POST', 'pairCodes',
          toFields({ sid: cfg.spaceId, secret: cfg.spaceSecret, ownerUid: cfg.uid, exp: exp }),
          'documentId=' + code);
        if (r.ok) {
          var link = 'cc1.' + b64urlEncode(JSON.stringify({ p: cfg.projectId, k: cfg.apiKey, c: code }));
          return { code: code, link: link, expiresAt: exp.getTime() };
        }
        if (r.status !== 409) throw new Error(explain(r, 'Create pairing code'));
      }
      throw new Error('Could not allocate a pairing code, try again');
    },

    unlink: async function () {
      var cfg = await getCfg();
      if (cfg && cfg.spaceId && cfg.uid) {
        try { await call(cfg, 'DELETE', 'spaces/' + cfg.spaceId + '/members/' + cfg.uid); } catch (e) {}
      }
      await chrome.storage.local.remove([KEY]);
    },

    pushTasks: async function (payload) {
      var cfg = await getCfg();
      if (!cfg || !cfg.spaceId) return { ok: false, skipped: true };
      var r = await call(cfg, 'PATCH', 'spaces/' + cfg.spaceId + '/data/tasks',
        toFields({ payload: JSON.stringify(payload), updatedAt: new Date() }),
        'updateMask.fieldPaths=payload&updateMask.fieldPaths=updatedAt');
      var e = explain(r, 'Push tasks');
      return e ? { ok: false, error: e } : { ok: true, count: (payload.items || []).length };
    },

    pullState: async function () {
      var cfg = await getCfg();
      if (!cfg || !cfg.spaceId) return { ok: false, skipped: true };
      var r = await call(cfg, 'GET', 'spaces/' + cfg.spaceId + '/data/state');
      if (r.status === 404) return { ok: true, state: null };
      var e = explain(r, 'Pull state');
      if (e) return { ok: false, error: e };
      var d = fromFields(r.json);
      function parse(s, fb) { try { return s ? JSON.parse(s) : fb; } catch (x) { return fb; } }
      return {
        ok: true,
        state: {
          doneIds: parse(d.doneIds, null),
          notes: parse(d.notes, null),
          customTasks: parse(d.customTasks, null),
          nicknames: parse(d.nicknames, null),
          themeSettings: parse(d.themeSettings, null),
          updatedAt: d.updatedAt || null
        }
      };
    },

    // Uses updateMask so phone (doneIds) and extension (notes/customTasks/nicknames/themeSettings) never clobber each other.
    pushState: async function (partial) {
      var cfg = await getCfg();
      if (!cfg || !cfg.spaceId) return { ok: false, skipped: true };
      var obj = { updatedAt: new Date() };
      var mask = ['updatedAt'];
      ['doneIds', 'notes', 'customTasks', 'nicknames', 'themeSettings'].forEach(function (k) {
        if (partial[k] !== undefined) { obj[k] = JSON.stringify(partial[k]); mask.push(k); }
      });
      var q = mask.map(function (m) { return 'updateMask.fieldPaths=' + m; }).join('&');
      var r = await call(cfg, 'PATCH', 'spaces/' + cfg.spaceId + '/data/state', toFields(obj), q);
      var e = explain(r, 'Push state');
      return e ? { ok: false, error: e } : { ok: true };
    }
  };

  root.VibeFB = FB;
})(typeof self !== 'undefined' ? self : this);
