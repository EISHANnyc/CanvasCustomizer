// Background service worker for CanvasCustomizer auto-sync to Canvas Reminder phone app.
// Needed because content scripts on HTTPS Canvas pages cannot fetch http:// LAN/localhost directly (Mixed Content).

async function postToPhone(url, token, payload) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);
  try {
    return await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + token
      },
      body: JSON.stringify(payload),
      signal: ctrl.signal
    });
  } finally {
    clearTimeout(timer);
  }
}

const CLOUD_BASE = 'https://canvas-reminder-sync.canvas-reminder-sync-01104b.workers.dev';

function isAllowedLanIp(ip) {
  if (!ip) return false;
  if (ip === 'localhost' || ip === '127.0.0.1') return true;
  const m = ip.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const [a, b, c, d] = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
  if ([a, b, c, d].some(n => n < 0 || n > 255)) return false;
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

async function getSyncConfig() {
  const res = await chrome.storage.local.get(['vibe_phone_sync']);
  const cfg = (res && res.vibe_phone_sync) || {};
  return {
    cfg,
    token: (cfg.token || '').trim(),
    ip: (cfg.ip || '').trim()
  };
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg) return false;

  if (msg.type === 'VIBE_PULL_DONE_IDS') {
    (async () => {
      try {
        const { token } = await getSyncConfig();
        if (!token) { sendResponse({ ok: false }); return; }
        const r = await fetch(CLOUD_BASE + '/done', {
          headers: { 'Authorization': 'Bearer ' + token }
        });
        if (!r.ok) { sendResponse({ ok: false, status: r.status }); return; }
        const j = await r.json().catch(() => ({}));
        sendResponse({ ok: true, doneIds: Array.isArray(j.doneIds) ? j.doneIds : [] });
      } catch (e) {
        sendResponse({ ok: false });
      }
    })();
    return true;
  }

  if (msg.type === 'VIBE_PUSH_DONE_IDS' && Array.isArray(msg.doneIds)) {
    (async () => {
      try {
        const { token } = await getSyncConfig();
        if (!token) { sendResponse({ ok: false }); return; }
        const r = await fetch(CLOUD_BASE + '/done', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
          body: JSON.stringify({ doneIds: msg.doneIds })
        });
        sendResponse({ ok: r.ok, status: r.status });
      } catch (e) {
        sendResponse({ ok: false });
      }
    })();
    return true;
  }

  if (msg.type !== 'VIBE_AUTO_SYNC' || !msg.payload) return false;

  (async () => {
    try {
      const { cfg, token, ip } = await getSyncConfig();
      if ((!cfg.autosync && !msg.force) || !token) {
        sendResponse({ ok: false, skipped: true });
        return;
      }

      const targets = [{ url: CLOUD_BASE + '/sync', source: 'cloud' }];
      if (isAllowedLanIp(ip)) targets.push({ url: 'http://' + ip + ':8787/sync', source: 'lan' });
      targets.push({ url: 'http://localhost:8787/sync', source: 'usb' });

      let lastHttpError = null;
      for (const tgt of targets) {
        try {
          const payload = { ...msg.payload, source: tgt.source };
          const r = await postToPhone(tgt.url, token, payload);
          if (r.ok) {
            const j = await r.json().catch(() => ({}));
            const fallbackCount = Array.isArray(payload.items) ? payload.items.length : 0;
            sendResponse({ ok: true, count: j.count || fallbackCount, source: tgt.source });
            return;
          }
          if (r.status === 401) {
            sendResponse({ ok: false, error: 'Wrong pairing token (401)' });
            return;
          }
          lastHttpError = 'Sync failed (HTTP ' + r.status + ')';
        } catch (e) {
          // fall through to next transport
        }
      }
      sendResponse({ ok: false, error: lastHttpError || 'Phone unreachable' });
    } catch (err) {
      sendResponse({ ok: false, error: err && err.message ? err.message : 'Auto-sync error' });
    }
  })();

  return true;
});
