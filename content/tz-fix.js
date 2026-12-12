// Fixes Canvas FullCalendar 8-hour shift when OS/Chrome Intl timezone is undefined
// or when Canvas Calendar2 pre-shifts timestamps to fake-UTC while FullCalendar applies local/named TZ again.
(function () {
  'use strict';
  try {
    var origResolvedOptions = Intl.DateTimeFormat.prototype.resolvedOptions;
    if (typeof origResolvedOptions === 'function') {
      var probe = origResolvedOptions.call(new Intl.DateTimeFormat());
      if (probe && probe.timeZone && probe.timeZone !== 'undefined') {
        document.addEventListener('DOMContentLoaded', function () {
          if (window.ENV && window.ENV.TIMEZONE) {
            try {
              localStorage.setItem('vibe_detected_canvas_tz', window.ENV.TIMEZONE);
              document.documentElement.setAttribute('data-vibe-canvas-tz', window.ENV.TIMEZONE);
            } catch (e) {}
          }
        });
      } else {
        var resolveCanvasTz = function () {
          if (window.ENV && window.ENV.TIMEZONE) {
            try {
              localStorage.setItem('vibe_detected_canvas_tz', window.ENV.TIMEZONE);
              document.documentElement.setAttribute('data-vibe-canvas-tz', window.ENV.TIMEZONE);
            } catch (e) {}
            return window.ENV.TIMEZONE;
          }
          try {
            var cached = localStorage.getItem('vibe_detected_canvas_tz');
            if (cached) return cached;
          } catch (e) {}
          var offHours = Math.round(new Date().getTimezoneOffset() / 60);
          if (offHours === 0) return 'Etc/UTC';
          return 'Etc/GMT' + (offHours > 0 ? '+' + offHours : String(offHours));
        };

        Intl.DateTimeFormat.prototype.resolvedOptions = function () {
          var opts = origResolvedOptions.apply(this, arguments);
          if (opts && (!opts.timeZone || opts.timeZone === 'undefined')) {
            opts.timeZone = resolveCanvasTz();
          }
          return opts;
        };

        document.addEventListener('DOMContentLoaded', function () {
          resolveCanvasTz();
        });
      }
    }

    // Calendar2 double-shift guard: if Canvas pre-converted start_at into fake-UTC
    // while FullCalendar's timezone option is non-UTC, snap FullCalendar to 'UTC' once.
    if (window.location && window.location.pathname && window.location.pathname.indexOf('/calendar') !== -1) {
      var fixedCalTz = false;
      var checkCalDoubleShift = function () {
        if (fixedCalTz) return true;
        try {
          if (!window.jQuery) return false;
          var fc = window.jQuery('#calendar-app .fc');
          if (!fc || !fc.length || typeof fc.fullCalendar !== 'function') return false;
          var curTz = fc.fullCalendar('option', 'timezone');
          if (curTz === 'UTC') {
            fixedCalTz = true;
            return true;
          }
          var evs = fc.fullCalendar('clientEvents');
          if (!evs || !evs.length) return false;
          for (var i = 0; i < evs.length; i++) {
            var ev = evs[i];
            var raw = ev && (ev.start_at || (ev.assignment && ev.assignment.due_at) || (ev.object && ev.object.start_at));
            if (raw && ev.start && typeof ev.start.toISOString === 'function') {
              var rawMs = Date.parse(raw);
              var fcIsoMs = Date.parse(ev.start.toISOString());
              if (!isNaN(rawMs) && !isNaN(fcIsoMs) && Math.abs(rawMs - fcIsoMs) >= 3600000) {
                fc.fullCalendar('option', 'timezone', 'UTC');
                fixedCalTz = true;
                return true;
              }
            }
          }
        } catch (e) {}
        return false;
      };

      var calTries = 0;
      var calTimer = setInterval(function () {
        calTries++;
        if (checkCalDoubleShift() || calTries > 60) {
          clearInterval(calTimer);
        }
      }, 250);
    }
  } catch (e) {}
})();
