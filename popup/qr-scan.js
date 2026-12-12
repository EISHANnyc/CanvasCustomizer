(function() {
  var video = document.getElementById('qr-video');
  var statusEl = document.getElementById('qr-status');
  var streamRef = null;
  var done = false;

  function setStatus(msg) {
    if (statusEl) statusEl.textContent = msg;
  }

  if (typeof BarcodeDetector === 'undefined') {
    setStatus('BarcodeDetector unavailable in this browser — paste the QR JSON in the popup instead.');
    return;
  }

  var detector = new BarcodeDetector({ formats: ['qr_code'] });

  navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
    .then(function(stream) {
      streamRef = stream;
      video.srcObject = stream;
      setStatus('Scanning for QR code...');
      requestAnimationFrame(tick);
    })
    .catch(function(err) {
      setStatus('Camera blocked: ' + err.message);
    });

  function tick() {
    if (done) return;
    if (video.readyState === video.HAVE_ENOUGH_DATA) {
      detector.detect(video).then(function(codes) {
        if (done) return;
        for (var i = 0; i < codes.length; i++) {
          var raw = codes[i].rawValue || '';
          try {
            var parsed = JSON.parse(raw);
            if (parsed && parsed.token) {
              done = true;
              if (streamRef) streamRef.getTracks().forEach(function(t) { t.stop(); });
              chrome.storage.local.set({
                vibe_phone_sync: {
                  ip: parsed.ip || '',
                  token: parsed.token,
                  autosync: true
                }
              }, function() {
                setStatus('Paired (' + (parsed.ip || 'USB') + ')! You can close this tab and click Sync Now.');
              });
              return;
            }
          } catch (e) {}
        }
        requestAnimationFrame(tick);
      }).catch(function() {
        if (!done) requestAnimationFrame(tick);
      });
    } else {
      requestAnimationFrame(tick);
    }
  }
})();
