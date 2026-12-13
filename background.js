// Background service worker: strictly opt-in Firebase (Anonymous Auth + Firestore) phone sync.
// Zero external requests unless the user pairs a device; zero hardcoded credentials.

// Inline Firestore + Anonymous Auth REST client (avoids Chrome MV3 importScripts cache/fetch errors).
(function (root) {
  'use strict';

  var KEY = 'vibe_firebase';
  var BACKEND_KEY = 'vibe_firebase_backend';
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
    if (c && c.projectId && c.apiKey) {
      o[BACKEND_KEY] = { projectId: c.projectId, apiKey: c.apiKey };
    }
    await chrome.storage.local.set(o);
  }
  async function getSavedBackend() {
    var r = await chrome.storage.local.get([BACKEND_KEY, KEY]);
    var b = r[BACKEND_KEY] || r[KEY] || null;
    if (b && b.projectId && b.apiKey) return { projectId: b.projectId, apiKey: b.apiKey };
    if (DEFAULT_PROJECT_ID && DEFAULT_API_KEY) return { projectId: DEFAULT_PROJECT_ID, apiKey: DEFAULT_API_KEY };
    return null;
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

  function parseConfigInput(raw, fallbackBackend) {
    var s = String(raw || '').trim();
    var fbPid = (fallbackBackend && fallbackBackend.projectId) || DEFAULT_PROJECT_ID;
    var fbKey = (fallbackBackend && fallbackBackend.apiKey) || DEFAULT_API_KEY;
    if (!s) {
      if (fbPid && fbKey) return { mode: 'create', projectId: fbPid, apiKey: fbKey };
      return null;
    }
    if (/^[2-9A-HJ-NP-Z]{6}$/i.test(s)) {
      if (fbPid && fbKey) return { mode: 'join', projectId: fbPid, apiKey: fbKey, code: s.toUpperCase() };
      return null;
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
    enable: async function (input) {
      var savedBackend = await getSavedBackend();
      var parsed = parseConfigInput(input, savedBackend);
      if (!parsed) throw new Error('Paste your Firebase web config (or a cc1. pairing link) in Sync Settings → Advanced');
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
          schemaVersion: Number(d.schemaVersion) || 1,
          doneIds: parse(d.doneIds, null),
          doneState: parse(d.doneState, null),
          notes: parse(d.notes, null),
          noteTombstones: parse(d.noteTombstones, null),
          customTasks: parse(d.customTasks, null),
          customTaskTombstones: parse(d.customTaskTombstones, null),
          nicknames: parse(d.nicknames, null),
          nicknamesUpdatedAt: Number(d.nicknamesUpdatedAt) || 0,
          themeSettings: parse(d.themeSettings, null),
          themeUpdatedAt: Number(d.themeUpdatedAt) || 0,
          phoneLastSeen: Number(d.phoneLastSeen) || 0,
          updatedAt: d.updatedAt || null
        }
      };
    },
    pushState: async function (partial) {
      var cfg = await getCfg();
      if (!cfg || !cfg.spaceId) return { ok: false, skipped: true };
      var obj = { updatedAt: new Date() };
      var mask = ['updatedAt'];
      ['doneIds', 'doneState', 'notes', 'noteTombstones', 'customTasks', 'customTaskTombstones', 'nicknames', 'themeSettings'].forEach(function (k) {
        if (partial[k] !== undefined) { obj[k] = JSON.stringify(partial[k]); mask.push(k); }
      });
      ['schemaVersion', 'themeUpdatedAt', 'nicknamesUpdatedAt'].forEach(function (k) {
        if (partial[k] !== undefined && Number.isFinite(Number(partial[k]))) { obj[k] = Number(partial[k]); mask.push(k); }
      });
      var q = mask.map(function (m) { return 'updateMask.fieldPaths=' + m; }).join('&');
      var r = await call(cfg, 'PATCH', 'spaces/' + cfg.spaceId + '/data/state', toFields(obj), q);
      var e = explain(r, 'Push state');
      return e ? { ok: false, error: e } : { ok: true };
    }
  };

  root.VibeFB = FB;
})(typeof self !== 'undefined' ? self : this);

// One-time safe migration (never touches course covers or palettes)
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get([
    'vibe_phone_sync', 'wallpaper_opacity', 'wallpaper_blur',
    'sidebar_bg_opacity', 'sidebar_bg_blur', 'card_radius'
  ], (res) => {
    if (chrome.runtime.lastError || !res) return;
    const patch = {};
    const numKeys = { wallpaper_opacity: 25, wallpaper_blur: 0, sidebar_bg_opacity: 15, sidebar_bg_blur: 0, card_radius: 14 };
    Object.keys(numKeys).forEach((k) => {
      if (res[k] !== undefined && !Number.isFinite(Number(res[k]))) patch[k] = numKeys[k];
    });
    if (Object.keys(patch).length) chrome.storage.local.set(patch, () => { void chrome.runtime.lastError; });
  });
});

// Auto-push theme & course setting edits to Firestore when linked (debounced, skips echoes from remote pulls)
let settingsPushTimer = null;
let suppressSettingsPushUntil = 0;
const THEME_KEYS = ['active_preset', 'vibe_accent_color', 'card_radius', 'vibe_soft_night'];
const SYNCED_SETTINGS_KEYS = [
  'active_preset', 'vibe_accent_color', 'card_radius', 'vibe_soft_night',
  'course_nicknames', 'vibe_assignment_notes', 'vibe_custom_tasks'
];

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || Date.now() < suppressSettingsPushUntil) return;
  const touchedTheme = THEME_KEYS.some((k) => Boolean(changes[k]));
  const touchedNick = Boolean(changes.course_nicknames);
  const touched = touchedTheme || touchedNick || Boolean(changes.vibe_assignment_notes) || Boolean(changes.vibe_custom_tasks);
  if (!touched) return;
  const now = Date.now();
  const tsPatch = {};
  if (touchedTheme) tsPatch.vibe_theme_updated_at = now;
  if (touchedNick) tsPatch.vibe_nicknames_updated_at = now;
  if (Object.keys(tsPatch).length) {
    chrome.storage.local.set(tsPatch, () => { void chrome.runtime.lastError; });
  }
  if (settingsPushTimer) clearTimeout(settingsPushTimer);
  settingsPushTimer = setTimeout(async () => {
    settingsPushTimer = null;
    try {
      if (!(await VibeFB.isLinked())) return;
      const res = await chrome.storage.local.get(SYNCED_SETTINGS_KEYS.concat(['vibe_theme_updated_at', 'vibe_nicknames_updated_at']));
      await VibeFB.pushState({
        schemaVersion: 2,
        notes: res.vibe_assignment_notes || {},
        customTasks: Array.isArray(res.vibe_custom_tasks) ? res.vibe_custom_tasks : [],
        nicknames: res.course_nicknames || {},
        nicknamesUpdatedAt: Number(res.vibe_nicknames_updated_at) || Date.now(),
        themeSettings: {
          active_preset: res.active_preset || 'linen-day',
          vibe_accent_color: res.vibe_accent_color || '',
          card_radius: Number.isFinite(Number(res.card_radius)) ? Number(res.card_radius) : 14,
          vibe_soft_night: Boolean(res.vibe_soft_night)
        },
        themeUpdatedAt: Number(res.vibe_theme_updated_at) || Date.now()
      });
    } catch (e) { /* offline / retry next change */ }
  }, 1500);
});

function reply(fn, sendResponse) {
  (async () => {
    try { sendResponse(await fn()); }
    catch (e) { sendResponse({ ok: false, error: e && e.message ? e.message : 'Sync error' }); }
  })();
  return true;
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || (sender && sender.id && sender.id !== chrome.runtime.id)) return false;
  const fromExtensionUi = Boolean(sender && sender.url && sender.url.startsWith('chrome-extension://'));

  // ---- Firebase link management (Options / Popup only) ----
  if (msg.type === 'VIBE_FB_STATUS') {
    return reply(async () => {
      const c = await VibeFB.getCfg();
      const meta = await chrome.storage.local.get(['vibe_fb_last_sync']);
      const ls = (meta && meta.vibe_fb_last_sync) || null;
      return {
        ok: true,
        linked: !!(c && c.spaceId),
        projectId: c ? c.projectId || '' : '',
        lastSyncAt: ls && ls.at ? ls.at : 0,
        lastSyncCount: ls && typeof ls.count === 'number' ? ls.count : 0
      };
    }, sendResponse);
  }
  if (msg.type === 'VIBE_FB_ENABLE' && fromExtensionUi) {
    return reply(async () => ({ ok: true, ...(await VibeFB.enable(msg.input)) }), sendResponse);
  }
  if (msg.type === 'VIBE_FB_PAIR' && fromExtensionUi) {
    return reply(async () => ({ ok: true, ...(await VibeFB.makePairCode()) }), sendResponse);
  }
  if (msg.type === 'VIBE_FB_UNLINK' && fromExtensionUi) {
    return reply(async () => { await VibeFB.unlink(); return { ok: true }; }, sendResponse);
  }

  // ---- Shared Firestore state (doneIds, notes, customTasks, nicknames, themeSettings) ----
  if (msg.type === 'VIBE_PULL_STATE') {
    return reply(async () => {
      const r = await VibeFB.pullState();
      if (r.ok && r.state) suppressSettingsPushUntil = Date.now() + 4000;
      return r;
    }, sendResponse);
  }
  if (msg.type === 'VIBE_PUSH_STATE' && msg.state && typeof msg.state === 'object') {
    return reply(() => VibeFB.pushState(msg.state), sendResponse);
  }

  // ---- Task snapshot push to Firestore (strictly opt-in) ----
  if (msg.type !== 'VIBE_AUTO_SYNC' || !msg.payload) return false;
  return reply(async () => {
    const linked = await VibeFB.isLinked();
    const allowManual = Boolean(msg.manual && fromExtensionUi);
    if (!linked) {
      return { ok: false, skipped: true, error: 'Pair your phone first in Sync' };
    }
    const r = await VibeFB.pushTasks({ ...msg.payload, source: 'cloud' });
    if (r.ok) {
      chrome.storage.local.set({ vibe_fb_last_sync: { at: Date.now(), count: r.count || 0 } }, () => { void chrome.runtime.lastError; });
      if (allowManual) {
        const st = await chrome.storage.local.get(SYNCED_SETTINGS_KEYS.concat(['vibe_theme_updated_at', 'vibe_nicknames_updated_at']));
        const doneIds = Array.isArray(msg.payload.items)
          ? msg.payload.items.filter((i) => i && i.done && i.id).map((i) => String(i.id).toLowerCase())
          : undefined;
        const statePatch = {
          schemaVersion: 2,
          notes: st.vibe_assignment_notes || {},
          customTasks: Array.isArray(st.vibe_custom_tasks) ? st.vibe_custom_tasks : [],
          nicknames: st.course_nicknames || {},
          nicknamesUpdatedAt: Number(st.vibe_nicknames_updated_at) || Date.now(),
          themeSettings: {
            active_preset: st.active_preset || 'linen-day',
            vibe_accent_color: st.vibe_accent_color || '',
            card_radius: Number.isFinite(Number(st.card_radius)) ? Number(st.card_radius) : 14,
            vibe_soft_night: Boolean(st.vibe_soft_night)
          },
          themeUpdatedAt: Number(st.vibe_theme_updated_at) || Date.now()
        };
        if (doneIds) statePatch.doneIds = doneIds;
        await VibeFB.pushState(statePatch).catch(() => {});
      }
      return { ok: true, count: r.count, source: 'firebase' };
    }
    return { ok: false, error: r.error || 'Sync failed' };
  }, sendResponse);
});
