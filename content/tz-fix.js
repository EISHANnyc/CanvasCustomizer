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

    // Calendar2 double-shift guard + instant Week 8AM-12:30AM bounds + Month 3:59p fix
    if (window.location && window.location.pathname && window.location.pathname.indexOf('/calendar') !== -1) {
      var fixedCalTz = false;
      var appliedCalOpts = false;

      var formatUtcCompactTime = function (momentObj) {
        if (!momentObj || typeof momentObj.utc !== 'function') return '';
        var u = momentObj.clone ? momentObj.clone().utc() : momentObj;
        var h24 = typeof u.hours === 'function' ? u.hours() : 0;
        var m = typeof u.minutes === 'function' ? u.minutes() : 0;
        var suffix = h24 >= 12 ? 'p' : 'a';
        var h12 = h24 % 12 || 12;
        if (m === 0) return h12 + suffix;
        return h12 + ':' + (m < 10 ? '0' + m : String(m)) + suffix;
      };

      var fixMonthViewTimes = function () {
        try {
          if (!window.jQuery) return;
          var fc = window.jQuery('#calendar-app .fc');
          if (!fc || !fc.length || typeof fc.fullCalendar !== 'function') return;
          var view = fc.fullCalendar('getView');
          if (!view || view.name !== 'month') return;
          var evs = fc.fullCalendar('clientEvents');
          if (!evs || !evs.length) return;

          // Build lookup by date+title first (handles duplicate titles on different days), plus title fallback
          var byDateTitle = {};
          var byTitle = {};
          for (var i = 0; i < evs.length; i++) {
            var ev = evs[i];
            if (!ev || !ev.start || ev.allDay) continue;
            var t = String(ev.title || '').trim();
            if (!t) continue;
            var expected = formatUtcCompactTime(ev.start);
            if (!expected) continue;
            var u = ev.start.clone ? ev.start.clone().utc() : ev.start;
            var dKey = (typeof u.format === 'function') ? u.format('YYYY-MM-DD') : '';
            if (dKey) {
              var dtKey = dKey + '|' + t;
              if (!byDateTitle[dtKey]) byDateTitle[dtKey] = [];
              byDateTitle[dtKey].push(expected);
            }
            if (!byTitle[t]) byTitle[t] = [];
            byTitle[t].push(expected);
          }

          var rows = document.querySelectorAll('.fc-month-view .fc-row');
          for (var rIdx = 0; rIdx < rows.length; rIdx++) {
            var rowEl = rows[rIdx];
            var bgDates = Array.prototype.map.call(rowEl.querySelectorAll('.fc-bg td[data-date]'), function (td) {
              return td.getAttribute('data-date') || '';
            });
            var eventCells = rowEl.querySelectorAll('.fc-content-skeleton tbody tr');
            for (var trIdx = 0; trIdx < eventCells.length; trIdx++) {
              var tds = eventCells[trIdx].children;
              var colCursor = 0;
              for (var cIdx = 0; cIdx < tds.length; cIdx++) {
                var td = tds[cIdx];
                var span = parseInt(td.getAttribute('colspan') || '1', 10) || 1;
                var cellDate = bgDates[colCursor] || '';
                var evLinks = td.querySelectorAll('.fc-event');
                for (var eIdx = 0; eIdx < evLinks.length; eIdx++) {
                  var a = evLinks[eIdx];
                  var timeEl = a.querySelector('.fc-time');
                  if (!timeEl) continue;
                  var rawTitle = (a.getAttribute('title') || '').trim();
                  var titleEl = a.querySelector('.fc-title');
                  var cleanTxt = titleEl ? titleEl.textContent.replace(/^Assignment Title:\s*/i, '').trim() : '';
                  var candidates = (cellDate && byDateTitle[cellDate + '|' + rawTitle])
                    || (cellDate && cleanTxt && byDateTitle[cellDate + '|' + cleanTxt])
                    || byTitle[rawTitle]
                    || (cleanTxt && byTitle[cleanTxt]);
                  if (candidates && candidates.length >= 1) {
                    var curTxt = timeEl.textContent.trim();
                    if (curTxt && candidates.indexOf(curTxt) === -1) {
                      timeEl.textContent = candidates[0];
                    }
                  }
                }
                colCursor += span;
              }
            }
          }
        } catch (e) {}
      };

      var applyCalendarOptions = function (fc) {
        if (!fc || !fc.length) return;
        try {
          if (fc.fullCalendar('option', 'minTime') !== '08:00:00') {
            fc.fullCalendar('option', 'minTime', '08:00:00');
          }
          if (fc.fullCalendar('option', 'maxTime') !== '25:00:00') {
            fc.fullCalendar('option', 'maxTime', '25:00:00');
          }
          if (fc.fullCalendar('option', 'scrollTime') !== '08:00:00') {
            fc.fullCalendar('option', 'scrollTime', '08:00:00');
          }
          if (fc.fullCalendar('option', 'slotDuration') !== '01:00:00') {
            fc.fullCalendar('option', 'slotDuration', '01:00:00');
          }
          if (fc.fullCalendar('option', 'slotLabelInterval') !== '02:00:00') {
            fc.fullCalendar('option', 'slotLabelInterval', '02:00:00');
          }
          appliedCalOpts = true;
        } catch (e) {}
      };

      var checkCalDoubleShift = function () {
        try {
          if (!window.jQuery) return false;
          var fc = window.jQuery('#calendar-app .fc');
          if (!fc || !fc.length || typeof fc.fullCalendar !== 'function') return false;

          if (!appliedCalOpts) {
            applyCalendarOptions(fc);
          }

          var curTz = fc.fullCalendar('option', 'timezone');
          if (curTz === 'UTC') {
            fixedCalTz = true;
          } else {
            fixedCalTz = false;
            var evs = fc.fullCalendar('clientEvents');
            if (evs && evs.length) {
              for (var i = 0; i < evs.length; i++) {
                var ev = evs[i];
                var raw = ev && (ev.start_at || (ev.assignment && ev.assignment.due_at) || (ev.object && ev.object.start_at));
                if (raw && ev.start && typeof ev.start.toISOString === 'function') {
                  var rawMs = Date.parse(raw);
                  var fcIsoMs = Date.parse(ev.start.toISOString());
                  if (!isNaN(rawMs) && !isNaN(fcIsoMs) && Math.abs(rawMs - fcIsoMs) >= 1800000) {
                    fc.fullCalendar('option', 'timezone', 'UTC');
                    applyCalendarOptions(fc);
                    fixedCalTz = true;
                    break;
                  }
                }
              }
            }
          }

          fixMonthViewTimes();
          return fixedCalTz && appliedCalOpts;
        } catch (e) {}
        return false;
      };

      var calTries = 0;
      var calTimer = setInterval(function () {
        calTries++;
        if (checkCalDoubleShift() || calTries > 120) {
          clearInterval(calTimer);
        }
      }, 80);

      // Re-verify UTC lock + Month times whenever user switches views, weeks/months, or FullCalendar re-renders
      window.addEventListener('hashchange', function () {
        setTimeout(checkCalDoubleShift, 200);
        setTimeout(checkCalDoubleShift, 650);
      });
      document.addEventListener('click', function (e) {
        if (e.target && e.target.closest && e.target.closest('#month, #week, .navigate_prev, .navigate_next, .navigate_today, .fc-prev-button, .fc-next-button, .fc-today-button, #calendar-app .navigation')) {
          setTimeout(checkCalDoubleShift, 250);
          setTimeout(checkCalDoubleShift, 750);
        }
      }, true);
      if (typeof MutationObserver !== 'undefined') {
        var monthFixQueued = false;
        var calMo = new MutationObserver(function () {
          if (monthFixQueued) return;
          monthFixQueued = true;
          setTimeout(function () {
            monthFixQueued = false;
            checkCalDoubleShift();
          }, 140);
        });
        var attachCalMo = function () {
          var app = document.getElementById('calendar-app');
          if (app) {
            calMo.observe(app, { childList: true, subtree: true });
          } else {
            setTimeout(attachCalMo, 300);
          }
        };
        attachCalMo();
      }
    }
  } catch (e) {}
})();
