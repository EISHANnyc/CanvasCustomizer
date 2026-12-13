// Fixes Canvas FullCalendar timezone double-shift when OS/Chrome Intl timezone is undefined
// or when Canvas Calendar2 pre-shifts timestamps to fake-UTC while FullCalendar applies local/named TZ again.
(function () {
  'use strict';
  try {
    var cachedResolvedTz = null;
    var lastSavedEnvTz = null;

    var NON_INTEGER_TZ_MAP = {
      '-330': 'Asia/Kolkata',
      '-345': 'Asia/Kathmandu',
      '-210': 'Asia/Tehran',
      '-270': 'Asia/Kabul',
      '-390': 'Asia/Yangon',
      '-570': 'Australia/Adelaide',
      '-525': 'Australia/Eucla',
      '-630': 'Australia/Lord_Howe',
      '-765': 'Pacific/Chatham',
      '210': 'America/St_Johns'
    };

    var persistCanvasEnvTz = function (tz) {
      if (!tz || tz === lastSavedEnvTz) return;
      lastSavedEnvTz = tz;
      try {
        localStorage.setItem('vibe_detected_canvas_tz', tz);
        document.documentElement.setAttribute('data-vibe-canvas-tz', tz);
      } catch (e) {}
    };

    var origResolvedOptions = Intl.DateTimeFormat.prototype.resolvedOptions;
    if (typeof origResolvedOptions === 'function') {
      var probe = origResolvedOptions.call(new Intl.DateTimeFormat());
      if (probe && probe.timeZone && probe.timeZone !== 'undefined') {
        document.addEventListener('DOMContentLoaded', function () {
          if (window.ENV && window.ENV.TIMEZONE) {
            persistCanvasEnvTz(window.ENV.TIMEZONE);
          }
        });
      } else {
        var resolveCanvasTz = function () {
          if (window.ENV && window.ENV.TIMEZONE) {
            persistCanvasEnvTz(window.ENV.TIMEZONE);
            cachedResolvedTz = window.ENV.TIMEZONE;
            return cachedResolvedTz;
          }
          if (cachedResolvedTz) return cachedResolvedTz;
          try {
            var cached = localStorage.getItem('vibe_detected_canvas_tz');
            if (cached) {
              cachedResolvedTz = cached;
              return cachedResolvedTz;
            }
          } catch (e) {}
          var offMin = new Date().getTimezoneOffset();
          if (NON_INTEGER_TZ_MAP[String(offMin)]) {
            cachedResolvedTz = NON_INTEGER_TZ_MAP[String(offMin)];
            return cachedResolvedTz;
          }
          var offHours = Math.round(offMin / 60);
          cachedResolvedTz = offHours === 0 ? 'Etc/UTC' : ('Etc/GMT' + (offHours > 0 ? '+' + offHours : String(offHours)));
          return cachedResolvedTz;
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

    // Calendar2 double-shift guard + Week scrollTime/slot layout + Month UTC-label guard (strictly on /calendar)
    var isCalendarPath = function () {
      return Boolean(window.location && /^\/calendar\/?$/.test(window.location.pathname || ''));
    };

    var calInitialized = false;
    var initCalendarTzGuard = function () {
      if (calInitialized || !isCalendarPath()) return;
      calInitialized = true;

      var fixedCalTz = false;
      var appliedCalOpts = false;
      var mutatingCal = false;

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

      var fixMonthViewTimes = function (fc) {
        try {
          if (!fc || !fc.length) return;
          // Only rewrite Month view times when UTC lock / double-shift is active (never corrupt normal users)
          if (!fixedCalTz && fc.fullCalendar('option', 'timezone') !== 'UTC') return;
          var view = fc.fullCalendar('getView');
          if (!view || view.name !== 'month') return;
          var evs = fc.fullCalendar('clientEvents');
          if (!evs || !evs.length) return;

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

          mutatingCal = true;
          try {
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
                    // Prefer FullCalendar's exact attached segment event data first
                    var seg = window.jQuery(a).data('fcSeg');
                    if (seg && seg.event && seg.event.start && !seg.event.allDay) {
                      var segExpected = formatUtcCompactTime(seg.event.start);
                      if (segExpected && timeEl.textContent.trim() !== segExpected) {
                        timeEl.textContent = segExpected;
                      }
                      continue;
                    }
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
          } finally {
            mutatingCal = false;
          }
        } catch (e) {}
      };

      var applyCalendarOptions = function (fc, extraOpts) {
        if (!fc || !fc.length) return;
        try {
          var desired = {
            scrollTime: '08:00:00',
            maxTime: '24:00:00',
            slotDuration: '01:00:00',
            slotLabelInterval: '02:00:00'
          };
          if (extraOpts) {
            for (var k in extraOpts) desired[k] = extraOpts[k];
          }
          var patch = {};
          var dirty = false;
          for (var key in desired) {
            if (fc.fullCalendar('option', key) !== desired[key]) {
              patch[key] = desired[key];
              dirty = true;
            }
          }
          if (dirty) {
            mutatingCal = true;
            try {
              fc.fullCalendar('option', patch);
            } finally {
              mutatingCal = false;
            }
          }
          appliedCalOpts = true;
        } catch (e) {}
      };

      var checkCalDoubleShift = function () {
        if (!isCalendarPath() || mutatingCal) return false;
        try {
          if (!window.jQuery) return false;
          var fc = window.jQuery('#calendar-app .fc');
          if (!fc || !fc.length || typeof fc.fullCalendar !== 'function') return false;

          var curTz = fc.fullCalendar('option', 'timezone');
          var evs = fc.fullCalendar('clientEvents') || [];
          var needsUtcLock = false;

          if (curTz === 'UTC') {
            fixedCalTz = true;
          } else {
            fixedCalTz = false;
            for (var i = 0; i < evs.length; i++) {
              var ev = evs[i];
              if (!ev || ev.allDay) continue;
              var raw = ev.start_at || (ev.assignment && ev.assignment.due_at) || (ev.object && (ev.object.start_at || (ev.object.assignment && ev.object.assignment.due_at)));
              if (raw && ev.start && typeof ev.start.toISOString === 'function') {
                var rawMs = Date.parse(raw);
                var fcIsoMs = Date.parse(ev.start.toISOString());
                var diff = Math.abs(rawMs - fcIsoMs);
                // Trip when delta is a real timezone offset (15-min multiple +/-60s for :59 vs :00 seconds, >= 30m, < 24h)
                var nearestQuarter = Math.round(diff / 900000) * 900000;
                if (!isNaN(rawMs) && !isNaN(fcIsoMs) && diff >= 1800000 && diff < 86400000 && Math.abs(diff - nearestQuarter) <= 60000) {
                  needsUtcLock = true;
                  fixedCalTz = true;
                  break;
                }
              }
            }
          }

          if (needsUtcLock) {
            applyCalendarOptions(fc, { timezone: 'UTC' });
          } else if (!appliedCalOpts) {
            applyCalendarOptions(fc);
          }

          if (fixedCalTz) {
            fixMonthViewTimes(fc);
          }
          return appliedCalOpts && (fixedCalTz || evs.length > 0);
        } catch (e) {}
        return false;
      };

      var calTries = 0;
      var calTimer = setInterval(function () {
        calTries++;
        if (checkCalDoubleShift() || calTries > 100) {
          clearInterval(calTimer);
        }
      }, 80);

      window.addEventListener('hashchange', function () {
        if (!isCalendarPath()) return;
        setTimeout(checkCalDoubleShift, 200);
        setTimeout(checkCalDoubleShift, 650);
      });
      document.addEventListener('click', function (e) {
        if (!isCalendarPath()) return;
        var el = e.target && e.target.nodeType === 1 ? e.target : (e.target && e.target.parentElement);
        if (el && el.closest && el.closest('#month, #week, .navigate_prev, .navigate_next, .navigate_today, .fc-prev-button, .fc-next-button, .fc-today-button, #calendar-app .navigation')) {
          setTimeout(checkCalDoubleShift, 250);
          setTimeout(checkCalDoubleShift, 750);
        }
      }, true);

      if (typeof MutationObserver !== 'undefined') {
        var monthFixQueued = false;
        var calMo = new MutationObserver(function () {
          if (mutatingCal || monthFixQueued || !isCalendarPath()) return;
          monthFixQueued = true;
          setTimeout(function () {
            monthFixQueued = false;
            checkCalDoubleShift();
          }, 160);
        });
        var moTries = 0;
        var attachCalMo = function () {
          if (!isCalendarPath()) return;
          var container = document.querySelector('#calendar-app .fc-view-container') || document.getElementById('calendar-app');
          if (container) {
            calMo.observe(container, { childList: true, subtree: true });
          } else if (moTries < 50) {
            moTries++;
            setTimeout(attachCalMo, 300);
          }
        };
        attachCalMo();
      }
    };

    initCalendarTzGuard();
    // Handle SPA pushState navigation into /calendar
    var origPush = history.pushState;
    if (typeof origPush === 'function') {
      history.pushState = function () {
        var ret = origPush.apply(this, arguments);
        setTimeout(initCalendarTzGuard, 100);
        return ret;
      };
    }
    window.addEventListener('popstate', function () { setTimeout(initCalendarTzGuard, 100); });
  } catch (e) {}
})();
