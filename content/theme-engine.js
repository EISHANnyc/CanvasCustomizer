(function() {
  'use strict';
  var isSubframe = false;
  try { isSubframe = (window !== window.top); } catch (e) { isSubframe = true; }

  // ── Auto-Restore Presets once on fresh extension install ──
  if (!isSubframe) {
    try {
      chrome.storage.local.get(['saved_user_palettes', 'vibe_palettes_seeded_v1'], function(seed) {
        if (chrome.runtime.lastError) return;
        if (seed && !seed.vibe_palettes_seeded_v1 && (!seed.saved_user_palettes || !seed.saved_user_palettes.length)) {
          chrome.storage.local.set({
            card_radius: 14,
            saved_user_palettes: (typeof DEFAULT_SAVED_PALETTES !== 'undefined' ? DEFAULT_SAVED_PALETTES : []),
            vibe_palettes_seeded_v1: true
          }, function() { void chrome.runtime.lastError; });
          try {
            localStorage.setItem('vibe_cached_radius', '14');
          } catch(e) {}
        }
      });
    } catch(e) {}
  }

  var DEFAULT_PRESET_ID = 'linen-day';
  var defaultOpenNewTab = false;
  var activeAccentOverride = '';
  try {
    defaultOpenNewTab = localStorage.getItem('vibe_open_new_tab') === 'true';
    activeAccentOverride = localStorage.getItem('vibe_cached_accent_color') || '';
  } catch(e) {}

  function sanitizeNavUrl(href) {
    if (!href || typeof href !== 'string') return '';
    var u = href.trim();
    if (!u || u === '#') return '';
    if (u.startsWith('/') && !u.startsWith('//')) return u;
    if (/^https?:\/\//i.test(u)) return u;
    return '';
  }

  function sanitizeCssColor(val, fallback) {
    if (!val || typeof val !== 'string') return fallback || 'var(--bcaccent)';
    var v = val.trim();
    if (/^(#[0-9a-f]{3,8}|rgba?\([\d.,\s%]+\)|hsla?\([\d.,\s%deg]+\)|var\(--[a-z0-9-]+\))$/i.test(v)) {
      return v;
    }
    return fallback || 'var(--bcaccent)';
  }

  function sanitizeImageUrl(url) {
    if (!url || typeof url !== 'string') return '';
    var u = url.trim();
    if (!u || /["'()\r\n\\]/.test(u)) return '';
    if (/^(https?:\/\/|data:image\/[a-z0-9.+-]+;base64,|chrome-extension:\/\/)/i.test(u)) return u;
    return '';
  }

  function scopedTitleKey(item) {
    if (!item) return '';
    var t = typeof normalizeTextKey === 'function' ? normalizeTextKey(item.title) : String(item.title || '').trim().toLowerCase();
    if (!t) return '';
    var scope = item.courseId
      ? ('id:' + String(item.courseId))
      : (item.course ? ('c:' + (typeof normalizeTextKey === 'function' ? normalizeTextKey(item.course) : String(item.course).trim().toLowerCase())) : '');
    return scope ? (scope + '::' + t) : t;
  }

  function openLinkSmart(href, e) {
    var safeHref = sanitizeNavUrl(href);
    if (!safeHref) return;
    var isMiddle = (e && (e.button === 1 || e.type === 'auxclick'));
    var isTriple = (e && e.detail >= 3);
    var isModifier = (e && (e.ctrlKey || e.metaKey || e.shiftKey));
    var shouldOpenNew = isMiddle || isTriple || isModifier || defaultOpenNewTab;

    if (shouldOpenNew) {
      if (e) {
        try { e.preventDefault(); e.stopPropagation(); } catch(err) {}
      }
      window.open(safeHref, '_blank', 'noopener,noreferrer');
    } else {
      window.location.href = safeHref;
    }
  }

  function applyAccentOverride(colorVal) {
    activeAccentOverride = (colorVal && /^#[0-9a-f]{3,8}$/i.test(String(colorVal).trim())) ? String(colorVal).trim() : '';
    try { localStorage.setItem('vibe_cached_accent_color', activeAccentOverride); } catch (e) {}
    if (activeAccentOverride) {
      var root = document.documentElement;
      root.style.setProperty('--bcaccent', activeAccentOverride);
      root.style.setProperty('--bclinks', activeAccentOverride);
      root.style.setProperty('--ic-brand-global-nav-ic-icon-svg-fill--active', activeAccentOverride);
      root.style.setProperty('--ic-brand-global-nav-menu-item__text-color--active', activeAccentOverride);
      root.style.setProperty('--ic-brand-global-nav-menu-item__badge-bgd', activeAccentOverride);
    }
  }

  function applyPresetTheme(preset) {
    if (!preset || !preset.colors) return;
    var c = preset.colors;
    var root = document.documentElement;
    var accentColor = activeAccentOverride || c.accent || c.links;
    var linkColor = activeAccentOverride || c.links;

    root.setAttribute('data-theme-mode', preset.mode || 'light');
    root.classList.toggle('vibe-theme-dark', preset.mode === 'dark');
    root.classList.toggle('vibe-theme-light', preset.mode === 'light');
    if (document.body) {
      document.body.classList.toggle('vibe-theme-dark', preset.mode === 'dark');
      document.body.classList.toggle('vibe-theme-light', preset.mode === 'light');
    }

    // CanvasCustomizer CSS variables
    root.style.setProperty('--bcbackground-0', c['background-0']);
    root.style.setProperty('--bcbackground-1', c['background-1']);
    root.style.setProperty('--bcbackground-2', c['background-2']);
    root.style.setProperty('--bcborders', c['borders']);
    root.style.setProperty('--bcbuttons', c['buttons']);
    root.style.setProperty('--bclinks', linkColor);
    root.style.setProperty('--bcsidebar', c['sidebar']);
    root.style.setProperty('--bc-sidebar', c['sidebar']);
    root.style.setProperty('--bcsidebar-text', c['sidebar-text']);
    root.style.setProperty('--bctext-0', c['text-0']);
    root.style.setProperty('--bctext-1', c['text-1']);
    root.style.setProperty('--bctext-2', c['text-2']);
    root.style.setProperty('--bccards', c['cards']);
    root.style.setProperty('--bcaccent', accentColor);

    // Canvas Native Theme Variables
    root.style.setProperty('--ic-brand-global-nav-bgd', c['sidebar']);
    root.style.setProperty('--ic-brand-global-nav-logo-bgd', c['sidebar']);
    root.style.setProperty('--ic-brand-global-nav-ic-icon-svg-fill', c['sidebar-text']);
    root.style.setProperty('--ic-brand-global-nav-ic-icon-svg-fill--active', accentColor);
    root.style.setProperty('--ic-brand-global-nav-menu-item__text-color', c['sidebar-text']);
    root.style.setProperty('--ic-brand-global-nav-menu-item__text-color--active', accentColor);
    root.style.setProperty('--ic-brand-global-nav-menu-item__badge-bgd', accentColor);
    root.style.setProperty('--ic-brand-global-nav-menu-item__badge-text', '#ffffff');
    root.style.setProperty('--ic-brand-header-image', 'none');

    var styleTag = document.getElementById('canvas-vibe-dynamic-styles');
    if (!styleTag) {
      styleTag = document.createElement('style');
      styleTag.id = 'canvas-vibe-dynamic-styles';
      (document.head || document.documentElement).appendChild(styleTag);
    }

    styleTag.textContent = '.ic-DashboardCard__header_content, .ic-DashboardCard__header-content { padding: 8px 14px 10px 14px !important; } .ic-DashboardCard__header-title, .ic-DashboardCard__header_content h2, .ic-DashboardCard__header_content h3, .ic-DashboardCard__header-content h2, .ic-DashboardCard__header-content h3, .ic-DashboardCard h2, .ic-DashboardCard h3 { margin: 0px 0px 4px 0px !important; margin-top: 0px !important; margin-bottom: 4px !important; padding-top: 0px !important; }\n';

    try {
      localStorage.setItem('vibe_cached_preset', preset.id);
    } catch (e) {}

    autoAdaptContentContrast();
  }

  // ── 0ms Instant Pre-Paint Theme Injection ──
  try {
    var cachedPresetId = localStorage.getItem('vibe_cached_preset') || DEFAULT_PRESET_ID;
    var cachedSoft = localStorage.getItem('vibe_cached_soft_night') === 'true';
    var cachedRadius = localStorage.getItem('vibe_cached_radius') || '14';

    if (cachedSoft) {
      document.documentElement.classList.add('vibe-soft-night');
    }
    if (cachedRadius) {
      document.documentElement.style.setProperty('--bc-card-radius', cachedRadius + 'px');
    }

    var catalog0 = (typeof PRESETS !== 'undefined') ? PRESETS : {};
    var p0 = catalog0[cachedPresetId] || catalog0[DEFAULT_PRESET_ID];
    if (p0) {
      applyPresetTheme(p0);
    }
  } catch (e) {}

  function isCanvasPage() {
    if (isSubframe) return false;
    var host = (location.hostname || '').toLowerCase();
    if (host === 'www.instructure.com' || host === 'community.instructure.com' || host === 'status.instructure.com' || host === 'developer.instructure.com') {
      return false;
    }
    var isCanvasHost = host === 'canvas.sfu.ca' || host.endsWith('.instructure.com') || host.endsWith('.canvaslms.com');
    var hasCanvasDOM = !!(
      document.getElementById('application') ||
      document.querySelector('.ic-app-header') ||
      document.querySelector('.ic-DashboardCard') ||
      document.getElementById('calendar-app') ||
      (document.body && (
        document.body.classList.contains('ic-app') ||
        document.body.classList.contains('with-right-side') ||
        document.body.classList.contains('with-left-side') ||
        document.body.classList.contains('primary-nav-expanded')
      ))
    );
    return isCanvasHost || (host.includes('canvas') && hasCanvasDOM);
  }

  function isExtensionContextValid() {
    try {
      return typeof chrome !== 'undefined' && !!chrome.runtime && !!chrome.runtime.id;
    } catch (e) {
      return false;
    }
  }

  function safeStorageGet(keys, callback) {
    if (!isExtensionContextValid() || !chrome.storage || !chrome.storage.local) {
      if (callback) callback({});
      return;
    }
    try {
      chrome.storage.local.get(keys, function(res) {
        if (!isExtensionContextValid() || (chrome.runtime && chrome.runtime.lastError) || !res) {
          if (callback) callback({});
          return;
        }
        if (callback) callback(res);
      });
    } catch (e) {
      if (callback) callback({});
    }
  }

  function safeStorageSet(data, callback) {
    if (!isExtensionContextValid() || !chrome.storage || !chrome.storage.local) {
      if (callback) callback();
      return;
    }
    try {
      chrome.storage.local.set(data, function() {
        if (callback) callback();
      });
    } catch (e) {
      if (callback) callback();
    }
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function hashString(str) {
    if (!str) return 0;
    var hash = 0;
    for (var i = 0; i < str.length; i++) {
      hash = ((hash << 5) - hash) + str.charCodeAt(i);
      hash |= 0;
    }
    return Math.abs(hash);
  }

  function detectCourseSubject(text) {
    if (!text) return null;
    var t = text.toUpperCase();
    if (/\b(MATH|CALCULUS|CALC|ALGEBRA|GEOMETRY|LINEAR|TRIG|DISCRETE)\b|MATH\d+/i.test(t)) return 'math';
    if (/\b(STAT|STATS|STATISTICS|PROBABILITY|PROB|BIOSTAT)\b|STAT\d+/i.test(t)) return 'stat';
    if (/\b(DATA|CS|CMPT|CIS|INFO|PYTHON|CODING|SOFTWARE|PROGRAMMING|ALGORITHM|COMPUTING)\b|DATA\d+|CMPT\d+|CS\d+/i.test(t)) return 'data';
    if (/\b(HIST|HISTORY|HUMANITIES|PHIL|PHILOSOPHY|LIT|LITERATURE|POLI|POLITICS|SOCIOLOGY|ANTH|ETHICS)\b|HIST\d+/i.test(t)) return 'history';
    if (/\b(SOUND|MUSIC|AUDIO|SONIC|ART|DESIGN|THEATRE|DRAMA|FILM|MEDIA|CREATIVE)\b|CA\d+/i.test(t)) return 'music';
    return null;
  }

  var canvasUserCourseColors = {};
  var canvasCourseIdMap = {};
  try {
    var savedColors = localStorage.getItem('vibe_canvas_user_colors');
    if (savedColors) canvasUserCourseColors = JSON.parse(savedColors) || {};
  } catch (e) {}
  try {
    var savedIdMap = localStorage.getItem('vibe_canvas_course_id_map');
    if (savedIdMap) canvasCourseIdMap = JSON.parse(savedIdMap) || {};
  } catch (e) {}

  function fetchCanvasUserColors(callback) {
    try {
      fetch('/api/v1/users/self/colors', { credentials: 'same-origin', headers: { 'Accept': 'application/json' } })
        .then(function(res) {
          if (!res.ok) throw new Error('status ' + res.status);
          return res.json();
        })
        .then(function(data) {
          if (data && data.custom_colors) {
            canvasUserCourseColors = Object.assign({}, canvasUserCourseColors, data.custom_colors);
            try {
              localStorage.setItem('vibe_canvas_user_colors', JSON.stringify(canvasUserCourseColors));
            } catch (e) {}
            if (callback) callback(canvasUserCourseColors);
          }
        })
        .catch(function(err) {});
    } catch (e) {}
  }

  function reapplyCourseColors() {
    safeStorageGet(['active_preset'], function(res) {
      var pId = (res && res.active_preset) || localStorage.getItem('vibe_cached_preset') || DEFAULT_PRESET_ID;
      applyCardHeroColors(pId);
      initTodoReformatter(pId);
    });
  }

  function getCourseColor(presetId, subject, index, key, courseId) {
    // 1. Direct Canvas user course custom color (highest priority!)
    if (courseId) {
      var cKey = String(courseId).replace(/^course_/, '').trim();
      if (canvasUserCourseColors && canvasUserCourseColors['course_' + cKey]) {
        return canvasUserCourseColors['course_' + cKey];
      }
    }
    // 2. Mapped Canvas course ID via key or subject
    if (key && canvasCourseIdMap) {
      var mappedId = canvasCourseIdMap[key] || canvasCourseIdMap[String(key).replace(/\s+/g, '').toUpperCase()];
      if (mappedId && canvasUserCourseColors && canvasUserCourseColors['course_' + mappedId]) {
        return canvasUserCourseColors['course_' + mappedId];
      }
    }
    if (subject && canvasCourseIdMap) {
      var mappedSubId = canvasCourseIdMap[subject] || canvasCourseIdMap[String(subject).replace(/\s+/g, '').toUpperCase()];
      if (mappedSubId && canvasUserCourseColors && canvasUserCourseColors['course_' + mappedSubId]) {
        return canvasUserCourseColors['course_' + mappedSubId];
      }
    }

    // 3. Fallback to preset palette colors
    var catalog = (typeof PRESETS !== 'undefined') ? PRESETS : {};
    var p = catalog[presetId] || catalog[DEFAULT_PRESET_ID];
    var cMap = (p && p.courseColors) ? p.courseColors : {};
    if (subject && cMap[subject]) {
      return cMap[subject];
    }
    var fallbacks = (cMap && cMap.fallback) ? cMap.fallback : ['#457354', '#B85338', '#CFA33C', '#A84542', '#486A8C', '#735381', '#387577', '#916342', '#526B59'];
    var idx = (key ? hashString(String(key)) : (index !== undefined ? index : 0)) % fallbacks.length;
    return fallbacks[idx];
  }

  // Parse RGB or Hex color string into {r, g, b}
  function parseRgbColor(colorStr) {
    if (!colorStr) return null;
    var m = colorStr.match(/rgba?\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
    if (m) {
      return { r: parseInt(m[1], 10), g: parseInt(m[2], 10), b: parseInt(m[3], 10) };
    }
    if (colorStr.indexOf('#') !== -1) {
      var h = colorStr.substring(colorStr.indexOf('#')).replace(/[^0-9A-Fa-f]/g, '');
      if (h.length === 3) h = h[0]+h[0]+h[1]+h[1]+h[2]+h[2];
      if (h.length >= 6) {
        var n = parseInt(h.substring(0, 6), 16);
        if (!isNaN(n)) {
          return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
        }
      }
    }
    return null;
  }

  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b);
    var h = 0, s = 0, l = (max + min) / 2;
    if (max !== min) {
      var d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      switch (max) {
        case r: h = (g - b) / d + (g < b ? 6 : 0); break;
        case g: h = (b - r) / d + 2; break;
        case b: h = (r - g) / d + 4; break;
      }
      h /= 6;
    }
    return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)];
  }

  function hslToRgb(h, s, l) {
    h /= 360; s /= 100; l /= 100;
    var r, g, b;
    if (s === 0) {
      r = g = b = l;
    } else {
      var hue2rgb = function(p, q, t) {
        if (t < 0) t += 1;
        if (t > 1) t -= 1;
        if (t < 1/6) return p + (q - p) * 6 * t;
        if (t < 1/2) return q;
        if (t < 2/3) return p + (q - p) * (2/3 - t) * 6;
        return p;
      };
      var q = l < 0.5 ? l * (1 + s) : l + s - l * s;
      var p = 2 * l - q;
      r = hue2rgb(p, q, h + 1/3);
      g = hue2rgb(p, q, h);
      b = hue2rgb(p, q, h - 1/3);
    }
    return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
  }

  function isLightNeutralColor(colorStr, minAlpha, minLum) {
    if (!colorStr || colorStr === 'transparent' || colorStr === 'rgba(0, 0, 0, 0)') return false;
    var alphaMatch = colorStr.match(/rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\)/i);
    var alpha = alphaMatch ? parseFloat(alphaMatch[1]) : 1;
    if (alpha < minAlpha) return false;
    var parsed = parseRgbColor(colorStr);
    if (!parsed) return false;
    var lum = 0.299 * parsed.r + 0.587 * parsed.g + 0.114 * parsed.b;
    var hsl = rgbToHsl(parsed.r, parsed.g, parsed.b);
    return lum > minLum && hsl[1] < 22;
  }

  function adaptDarkSurfaces(isDark, scope, isLti) {
    var root = scope || document.getElementById('content') || document.getElementById('main') || (isLti ? document.body : null);
    if (!root) return;

    if (!isDark) {
      var revertRoot = isLti && document.body ? document.body : root;
      var prev = revertRoot.querySelectorAll('[data-vibe-dark-surface], [data-vibe-lti-bg], [data-vibe-lti-border]');
      for (var r = 0; r < prev.length; r++) {
        var pe = prev[r];
        if (pe.hasAttribute('data-vibe-dark-surface') || pe.hasAttribute('data-vibe-lti-bg')) {
          pe.style.removeProperty('background-color');
          pe.style.removeProperty('background');
          pe.removeAttribute('data-vibe-dark-surface');
          pe.removeAttribute('data-vibe-lti-bg');
        }
        if (pe.hasAttribute('data-vibe-lti-border')) {
          pe.style.removeProperty('border-color');
          pe.removeAttribute('data-vibe-lti-border');
        }
      }
      return;
    }

    var uiSelector =
      'caption, thead, th, tr, [role="row"], [role="columnheader"], [role="rowheader"], ' +
      '[data-testid] div, [data-testid] span, [class*="-view"], [class*="rubric" i] div, [class*="rubric" i] td';
    var ltiSelector = 'div, main, aside, nav, section, header, ul, ol, li, form, fieldset, article';
    var scanRoot = isLti && document.body ? document.body : root;
    var candidates = scanRoot.querySelectorAll(isLti ? (uiSelector + ', ' + ltiSelector) : uiSelector);

    for (var i = 0; i < candidates.length; i++) {
      var el = candidates[i];
      if (el.closest('svg') || el.closest('.vibe-exempt') || el.closest('button') || el.tagName === 'BUTTON' || el.tagName === 'INPUT') continue;
      if (!isLti && (el.closest('.user_content') || el.closest('.vibe-feed-card') || el.closest('#vibe-side-duo') ||
          el.closest('#vibe-gpa-school-card') || el.closest('.ic-DashboardCard') || el.closest('#header') ||
          el.closest('#vibe-course-nav') || el.closest('a.btn'))) continue;

      var role = el.getAttribute('role') || '';
      if (isLti && (role === 'radio' || role === 'checkbox' || role === 'switch')) continue;

      var cs = window.getComputedStyle(el);
      if (!el.hasAttribute('data-vibe-dark-surface') && !el.hasAttribute('data-vibe-lti-bg') &&
          isLightNeutralColor(cs.backgroundColor, isLti ? 0.2 : 0.35, isLti ? 195 : 185)) {
        if (isLti) {
          el.setAttribute('data-vibe-lti-bg', '1');
          var isNav = el.tagName === 'ASIDE' || el.tagName === 'NAV' || role === 'navigation' ||
                      el.getAttribute('data-testid') === 'question-nav' ||
                      /question/i.test(el.getAttribute('aria-label') || '') ||
                      /questionnav|question-nav|drawerlayout__tray/i.test(el.className || '');
          var isRoot = el.id === 'root' || el.id === 'app' || el.tagName === 'MAIN';
          if (isNav) {
            el.style.setProperty('background-color', 'var(--bccards, var(--bcbackground-1, #1C1C1E))', 'important');
          } else if (isRoot || el.clientHeight > 360) {
            el.style.setProperty('background-color', 'var(--bcbackground-0, #121212)', 'important');
          } else if (parseFloat(cs.borderTopWidth) > 0 || el.hasAttribute('data-testid')) {
            el.style.setProperty('background-color', 'var(--bccards, var(--bcbackground-1, #1C1C1E))', 'important');
          } else {
            el.style.setProperty('background-color', 'transparent', 'important');
          }
        } else {
          el.setAttribute('data-vibe-dark-surface', '1');
          var isHeaderLike = el.tagName === 'TH' || el.tagName === 'CAPTION' || el.tagName === 'THEAD' ||
                             role === 'columnheader' || el.clientHeight < 64;
          var targetBg = isHeaderLike
            ? 'var(--bcbackground-2, var(--bcbackground-1, #262629))'
            : 'var(--bccards, var(--bcbackground-1, #1C1C1E))';
          el.style.setProperty('background-color', targetBg, 'important');
          el.style.setProperty('background', targetBg, 'important');
        }
      }

      if (isLti && (parseFloat(cs.borderTopWidth) > 0 || parseFloat(cs.borderRightWidth) > 0)) {
        var bdStr = cs.borderTopColor || cs.borderRightColor;
        if (isLightNeutralColor(bdStr, 0.2, 175)) {
          el.setAttribute('data-vibe-lti-border', '1');
          el.style.setProperty('border-color', 'var(--bcborders, rgba(255, 255, 255, 0.12))', 'important');
        }
      }
    }
  }

  function syncTinyMceIframes(isDark) {
    var iframes = document.querySelectorAll('iframe.tox-edit-area__iframe, iframe[id$="_ifr"]');
    if (!iframes || iframes.length === 0) return;

    var rootCs = window.getComputedStyle(document.documentElement);
    var bgCol = (rootCs.getPropertyValue('--bccards') || '').trim() || '#141416';
    var codeBg = (rootCs.getPropertyValue('--bcbackground-2') || '').trim() || '#262629';
    var txtCol = (rootCs.getPropertyValue('--bctext-0') || '').trim() || '#F4F4F5';
    var linkCol = (rootCs.getPropertyValue('--bclinks') || '').trim() || '#60A5FA';

    for (var i = 0; i < iframes.length; i++) {
      var ifr = iframes[i];
      if (!ifr.getAttribute('data-vibe-tinymce-hooked')) {
        ifr.setAttribute('data-vibe-tinymce-hooked', '1');
        ifr.addEventListener('load', function() {
          var curDark = document.documentElement.getAttribute('data-theme-mode') === 'dark' ||
                        (document.body && document.body.classList.contains('vibe-theme-dark'));
          syncTinyMceIframes(curDark);
        });
      }
      try {
        var doc = ifr.contentDocument || (ifr.contentWindow && ifr.contentWindow.document);
        if (!doc || !doc.head) continue;
        var st = doc.getElementById('vibe-tinymce-frame-style');
        if (!isDark) {
          if (st) st.remove();
          continue;
        }
        if (!st) {
          st = doc.createElement('style');
          st.id = 'vibe-tinymce-frame-style';
          doc.head.appendChild(st);
        }
        st.textContent =
          'html, body#tinymce, body.mce-content-body { ' +
            'background: ' + bgCol + ' !important; ' +
            'background-color: ' + bgCol + ' !important; ' +
            'color: ' + txtCol + ' !important; ' +
            'caret-color: ' + txtCol + ' !important; ' +
          '} ' +
          'body#tinymce p, body#tinymce li, body#tinymce span, body#tinymce div { color: inherit; } ' +
          'body#tinymce a { color: ' + linkCol + ' !important; } ' +
          'body#tinymce pre, body#tinymce code { background: ' + codeBg + ' !important; color: ' + txtCol + ' !important; }';
      } catch (e) {}
    }
  }

  // Dynamic contrast auto-adaptor: lifts dark unreadable text in dark mode and darkens pale text in light mode
  function autoAdaptContentContrast(scope) {
    var isDark = document.documentElement.getAttribute('data-theme-mode') === 'dark' ||
                 (document.body && document.body.classList.contains('vibe-theme-dark'));

    syncTinyMceIframes(isDark);

    var container = scope || document.getElementById('content') || document.getElementById('main') || document.body;
    if (!container) return;

    // 0. Unified Dark-Mode Surface Guard (UI bars, Rubric headers, New Quizzes / LTI iframes)
    var isLti = window.self !== window.top || location.hostname.indexOf('quiz') !== -1;
    if (isLti) {
      document.documentElement.classList.add('vibe-lti-frame');
    }
    adaptDarkSurfaces(isDark, container, isLti);

    // 1. Text color contrast adjustment strictly for user course content
    var colorCandidates = container.querySelectorAll(
      '.user_content [style*="color"], .user_content font[color], ' +
      '#course_syllabus [style*="color"], #course_syllabus font[color], ' +
      '.wiki_page [style*="color"], .wiki_page font[color], ' +
      '.assignment-description [style*="color"], .assignment-description font[color], ' +
      '.description.user_content [style*="color"], .description.user_content font[color]'
    );

    for (var i = 0; i < colorCandidates.length; i++) {
      var el = colorCandidates[i];
      if (el.closest('.vibe-feed-card') || el.closest('#vibe-side-duo') || el.closest('#vibe-gpa-school-card') ||
          el.closest('.ic-DashboardCard') || el.closest('#header') || el.closest('#vibe-course-nav') ||
          el.closest('button') || el.closest('a.btn')) continue;

      var origColor = el.getAttribute('data-vibe-orig-color');
      if (origColor === null) {
        origColor = el.style.color || el.getAttribute('color') || '__none__';
        el.setAttribute('data-vibe-orig-color', origColor);
      }

      if (isDark) {
        var testColor = (origColor === '__none__') ? '' : origColor;
        var parsed = parseRgbColor(testColor || window.getComputedStyle(el).color);
        if (!parsed) continue;

        var lum = 0.299 * parsed.r + 0.587 * parsed.g + 0.114 * parsed.b;
        var hsl = rgbToHsl(parsed.r, parsed.g, parsed.b);
        var h = hsl[0], s = hsl[1], l = hsl[2];

        if (lum < 155 || l < 55) {
          if (s < 12) {
            el.style.setProperty('color', '#e2e8f0', 'important');
          } else {
            var boostedL = Math.max(l, 72);
            var boostedS = Math.max(s, 55);
            var rgb = hslToRgb(h, boostedS, boostedL);
            el.style.setProperty('color', 'rgb(' + rgb[0] + ', ' + rgb[1] + ', ' + rgb[2] + ')', 'important');
          }
        }
      } else {
        // In light mode: restore original color or clear dark-mode override completely
        if (origColor === '__none__') {
          el.style.removeProperty('color');
        } else {
          var parsedLight = parseRgbColor(origColor);
          if (parsedLight) {
            var lumLight = 0.299 * parsedLight.r + 0.587 * parsedLight.g + 0.114 * parsedLight.b;
            if (lumLight > 195) {
              el.style.setProperty('color', '#29221C', 'important');
            } else {
              el.style.setProperty('color', origColor);
            }
          }
        }
      }
    }

    // 2. Text highlights: ONLY target inline text elements inside rich user content!
    // NEVER target layout containers, #content, trays, dropzones, modals, or dividers.
    var highlightCandidates = container.querySelectorAll(
      '.user_content mark, .user_content span[style*="background"], .user_content font[style*="background"], .user_content a[style*="background"], ' +
      '#course_syllabus mark, #course_syllabus span[style*="background"], #course_syllabus a[style*="background"], ' +
      '.wiki_page mark, .wiki_page span[style*="background"], .wiki_page a[style*="background"], ' +
      '.assignment-description mark, .assignment-description span[style*="background"], .assignment-description a[style*="background"], ' +
      '.description.user_content mark, .description.user_content span[style*="background"], .description.user_content a[style*="background"]'
    );

    for (var j = 0; j < highlightCandidates.length; j++) {
      var hlEl = highlightCandidates[j];
      if (hlEl.closest('.vibe-feed-card') || hlEl.closest('#vibe-side-duo') || hlEl.closest('#vibe-gpa-school-card') ||
          hlEl.closest('.ic-DashboardCard') || hlEl.closest('#header') || hlEl.closest('#vibe-course-nav') ||
          hlEl.closest('button') || hlEl.closest('a.btn')) continue;

      var origHlBg = hlEl.getAttribute('data-vibe-orig-bg');
      if (origHlBg === null) {
        origHlBg = hlEl.style.backgroundColor || hlEl.style.background || (hlEl.tagName === 'MARK' ? 'yellow' : '__none__');
        hlEl.setAttribute('data-vibe-orig-bg', origHlBg);
      }

      // If element has no inline background and is not a mark, do NOT treat as highlight!
      if (origHlBg === '__none__' && hlEl.tagName !== 'MARK') continue;

      // Prevent double-stacking / double-borders on nested highlight spans or links inside highlights
      if (hlEl.parentElement && hlEl.parentElement.closest('[data-vibe-orig-bg]')) {
        hlEl.style.setProperty('background-color', 'transparent', 'important');
        hlEl.style.setProperty('background', 'transparent', 'important');
        hlEl.style.removeProperty('border');
        hlEl.style.removeProperty('padding');
        hlEl.style.setProperty('color', 'inherit', 'important');
        if (hlEl.tagName === 'A') {
          hlEl.style.setProperty('text-decoration', 'underline', 'important');
        }
        continue;
      }

      var parsedHl = parseRgbColor(origHlBg === '__none__' ? 'rgb(254, 240, 138)' : origHlBg);
      if (!parsedHl) continue;

      var hlHsl = rgbToHsl(parsedHl.r, parsedHl.g, parsedHl.b);
      var hlH = hlHsl[0], hlS = hlHsl[1], hlL = hlHsl[2];

      // Pure white or off-white Word/Google Docs paste artifacts (s <= 10 && l >= 88)
      var isWhitePaste = (hlS <= 10 && hlL >= 88);

      if (isDark) {
        if (isWhitePaste) {
          hlEl.style.setProperty('background-color', 'transparent', 'important');
          hlEl.style.setProperty('background', 'transparent', 'important');
          hlEl.style.removeProperty('border');
          hlEl.style.removeProperty('padding');
          hlEl.style.setProperty('color', '#e2e8f0', 'important');
        } else {
          var darkText = '#ffffff';
          if (hlH >= 35 && hlH <= 80 || hlEl.tagName === 'MARK') {
            hlEl.style.setProperty('background-color', 'rgba(245, 158, 11, 0.22)', 'important');
            darkText = '#fef08a';
          } else if (hlH >= 300 || hlH <= 20) {
            hlEl.style.setProperty('background-color', 'rgba(244, 63, 94, 0.22)', 'important');
            darkText = '#fecdd3';
          } else if (hlH >= 85 && hlH <= 170) {
            hlEl.style.setProperty('background-color', 'rgba(16, 185, 129, 0.22)', 'important');
            darkText = '#a7f3d0';
          } else if (hlH >= 175 && hlH <= 260) {
            hlEl.style.setProperty('background-color', 'rgba(14, 165, 233, 0.22)', 'important');
            darkText = '#bae6fd';
          } else {
            hlEl.style.setProperty('background-color', 'rgba(168, 85, 247, 0.22)', 'important');
            darkText = '#e9d5ff';
          }

          hlEl.style.removeProperty('border');
          hlEl.style.setProperty('color', darkText, 'important');
          hlEl.style.setProperty('padding', '1px 4px', 'important');
          hlEl.style.setProperty('border-radius', '3px', 'important');
          hlEl.style.setProperty('box-decoration-break', 'clone');
          hlEl.style.setProperty('-webkit-box-decoration-break', 'clone');

          var subKidsD = hlEl.querySelectorAll('*');
          for (var skd = 0; skd < subKidsD.length; skd++) {
            subKidsD[skd].style.setProperty('color', 'inherit', 'important');
            if (subKidsD[skd].tagName === 'A') {
              subKidsD[skd].style.setProperty('background-color', 'transparent', 'important');
              subKidsD[skd].style.setProperty('background', 'transparent', 'important');
              subKidsD[skd].style.setProperty('text-decoration', 'underline', 'important');
            }
          }
        }
      } else {
        if (isWhitePaste) {
          hlEl.style.setProperty('background-color', 'transparent', 'important');
          hlEl.style.setProperty('background', 'transparent', 'important');
          hlEl.style.removeProperty('border');
          hlEl.style.removeProperty('padding');
          hlEl.style.removeProperty('color');
          var subKidsL1 = hlEl.querySelectorAll('*');
          for (var skl1 = 0; skl1 < subKidsL1.length; skl1++) {
            subKidsL1[skl1].style.removeProperty('color');
          }
        } else {
          var lightText = '#29221C';
          if (hlH >= 35 && hlH <= 80 || hlEl.tagName === 'MARK') {
            hlEl.style.setProperty('background-color', 'rgba(245, 158, 11, 0.22)', 'important');
            lightText = '#78350f';
          } else if (hlH >= 300 || hlH <= 20) {
            hlEl.style.setProperty('background-color', 'rgba(244, 63, 94, 0.16)', 'important');
            lightText = '#9f1239';
          } else if (hlH >= 85 && hlH <= 170) {
            hlEl.style.setProperty('background-color', 'rgba(16, 185, 129, 0.18)', 'important');
            lightText = '#065f46';
          } else if (hlH >= 175 && hlH <= 260) {
            hlEl.style.setProperty('background-color', 'rgba(14, 165, 233, 0.18)', 'important');
            lightText = '#075985';
          } else {
            hlEl.style.setProperty('background-color', 'rgba(168, 85, 247, 0.18)', 'important');
            lightText = '#581c87';
          }

          hlEl.style.removeProperty('border');
          hlEl.style.setProperty('color', lightText, 'important');
          hlEl.style.setProperty('padding', '1px 4px', 'important');
          hlEl.style.setProperty('border-radius', '3px', 'important');
          hlEl.style.setProperty('box-decoration-break', 'clone');
          hlEl.style.setProperty('-webkit-box-decoration-break', 'clone');

          var subKidsL2 = hlEl.querySelectorAll('*');
          for (var skl2 = 0; skl2 < subKidsL2.length; skl2++) {
            subKidsL2[skl2].style.setProperty('color', 'inherit', 'important');
            if (subKidsL2[skl2].tagName === 'A') {
              subKidsL2[skl2].style.setProperty('background-color', 'transparent', 'important');
              subKidsL2[skl2].style.setProperty('background', 'transparent', 'important');
              subKidsL2[skl2].style.setProperty('text-decoration', 'underline', 'important');
            }
          }
        }
      }
    }
  }

  // Global listener for Canvas 3-dot color popover interactions
  var lastInteractedCourseId = null;
  document.addEventListener('click', function(e) {
    var card = e.target.closest('.ic-DashboardCard');
    if (card) {
      var link = card.querySelector('a.ic-DashboardCard__link, a[href*="/courses/"]');
      if (link) {
        var m = (link.getAttribute('href') || '').match(/\/courses\/(\d+)/);
        if (m) lastInteractedCourseId = m[1];
      }
    }

    var targetBtn = e.target.closest('button, [role="button"], input[type="submit"]');
    if (targetBtn) {
      var text = (targetBtn.textContent || targetBtn.value || '').trim();
      var isApply = /apply/i.test(text) || targetBtn.classList.contains('ColorPicker__apply');
      if (isApply) {
        var dialog = targetBtn.closest('[role="dialog"], [class*="ColorPicker"], [class*="Popover"], [data-tray], form');
        if (dialog) {
          var hexInput = dialog.querySelector('input[type="text"], input[name="hex"], input[value^="#"]');
          var chosenHex = hexInput ? hexInput.value.trim() : null;
          if (chosenHex && /^#[0-9A-Fa-f]{3,8}$/.test(chosenHex) && lastInteractedCourseId) {
            canvasUserCourseColors['course_' + lastInteractedCourseId] = chosenHex;
            try {
              localStorage.setItem('vibe_canvas_user_colors', JSON.stringify(canvasUserCourseColors));
            } catch (err) {}
            reapplyCourseColors();
          }
        }
        setTimeout(function() {
          fetchCanvasUserColors(function() {
            reapplyCourseColors();
          });
        }, 400);
      }
    }
  }, true);


  var activeTimeZoneSetting = 'auto';
  try {
    activeTimeZoneSetting = localStorage.getItem('vibe_cached_timezone') || 'auto';
  } catch (e) {}

  function getActiveTimeZone() {
    if (activeTimeZoneSetting && activeTimeZoneSetting !== 'auto') {
      return activeTimeZoneSetting;
    }
    try {
      var sysTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (sysTz && sysTz !== 'undefined') return null;
    } catch (e) {}
    try {
      var domTz = document.documentElement && document.documentElement.getAttribute('data-vibe-canvas-tz');
      if (domTz) return domTz;
      var detTz = localStorage.getItem('vibe_detected_canvas_tz');
      if (detTz) return detTz;
    } catch (e) {}
    return null;
  }

  var cachedPartsFmtKey = null;
  var cachedPartsFmt = null;
  var cachedTimeFmtKey = null;
  var cachedTimeFmt = null;

  function getDatePartsInTz(dateObj) {
    var tz = getActiveTimeZone();
    var fmtKey = tz || '__sys__';
    try {
      if (!cachedPartsFmt || cachedPartsFmtKey !== fmtKey) {
        var opts = {
          year: 'numeric',
          month: 'numeric',
          day: 'numeric',
          weekday: 'short',
          hour: 'numeric',
          minute: 'numeric',
          hour12: false
        };
        if (tz) opts.timeZone = tz;
        cachedPartsFmt = new Intl.DateTimeFormat('en-US', opts);
        cachedPartsFmtKey = fmtKey;
      }
      var parts = cachedPartsFmt.formatToParts(dateObj);
      var out = { year: dateObj.getFullYear(), month: dateObj.getMonth(), day: dateObj.getDate(), weekday: '', hour: dateObj.getHours(), minute: dateObj.getMinutes() };
      for (var i = 0; i < parts.length; i++) {
        var pt = parts[i];
        if (pt.type === 'year') out.year = parseInt(pt.value, 10);
        else if (pt.type === 'month') out.month = parseInt(pt.value, 10) - 1;
        else if (pt.type === 'day') out.day = parseInt(pt.value, 10);
        else if (pt.type === 'weekday') out.weekday = pt.value;
        else if (pt.type === 'hour') {
          var hVal = parseInt(pt.value, 10);
          out.hour = (hVal === 24) ? 0 : hVal;
        }
        else if (pt.type === 'minute') out.minute = parseInt(pt.value, 10);
      }
      return out;
    } catch (e) {
      var shortDays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      return {
        year: dateObj.getFullYear(),
        month: dateObj.getMonth(),
        day: dateObj.getDate(),
        weekday: shortDays[dateObj.getDay()],
        hour: dateObj.getHours(),
        minute: dateObj.getMinutes()
      };
    }
  }

  function formatTimeInTz(dateObj) {
    var tz = getActiveTimeZone();
    var fmtKey = tz || '__sys__';
    try {
      if (!cachedTimeFmt || cachedTimeFmtKey !== fmtKey) {
        var opts = { hour: 'numeric', minute: '2-digit', hour12: true };
        if (tz) opts.timeZone = tz;
        cachedTimeFmt = new Intl.DateTimeFormat('en-US', opts);
        cachedTimeFmtKey = fmtKey;
      }
      return cachedTimeFmt.format(dateObj);
    } catch (e) {
      var hours = dateObj.getHours();
      var minutes = dateObj.getMinutes();
      var ampm = hours >= 12 ? 'PM' : 'AM';
      hours = hours % 12 || 12;
      return hours + ':' + (minutes < 10 ? '0' + minutes : minutes) + ' ' + ampm;
    }
  }

  function getUrgencyDetails(dateObj, item) {
    if (!item) item = {};
    if (item.type === 'announcement') {
      return {
        label: 'Notice',
        countdownShort: 'Notice',
        urgencyTier: 'notice',
        modifier: 'vibe-urgency-notice'
      };
    }
    var now = new Date();
    if (item.isOpenCard) {
      return {
        label: 'Opens Soon',
        countdownShort: 'Opens Soon',
        urgencyTier: 'locked',
        modifier: 'vibe-urgency-locked'
      };
    }
    if (item.unlockDateObj && item.unlockDateObj.getTime() > now.getTime()) {
      var mNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      var unlockParts = getDatePartsInTz(item.unlockDateObj);
      var openStr = 'Opens ' + mNames[unlockParts.month] + ' ' + unlockParts.day;
      return {
        label: openStr,
        countdownShort: openStr,
        urgencyTier: 'locked',
        modifier: 'vibe-urgency-locked'
      };
    }

    if (!dateObj || isNaN(dateObj.getTime())) {
      var fallback = item.dateStr || 'Upcoming';
      return {
        label: fallback,
        countdownShort: fallback,
        urgencyTier: 'relaxed',
        modifier: 'vibe-urgency-relaxed'
      };
    }

    var timeStr = formatTimeInTz(dateObj);
    var nowParts = getDatePartsInTz(now);
    var targetParts = getDatePartsInTz(dateObj);

    var diffMs = dateObj.getTime() - now.getTime();
    var diffMinutes = diffMs <= 0 ? Math.floor(diffMs / 60000) : Math.max(1, Math.ceil(diffMs / 60000));

    var todayStart = Date.UTC(nowParts.year, nowParts.month, nowParts.day);
    var targetStart = Date.UTC(targetParts.year, targetParts.month, targetParts.day);
    var dayDiff = Math.round((targetStart - todayStart) / 86400000);

    var monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    var dayName = targetParts.weekday;
    var mName = monthNames[targetParts.month];

    // Overdue by more than 3 hours
    if (diffMinutes < -180) {
      return {
        label: 'Overdue · ' + timeStr,
        countdownShort: 'Overdue',
        urgencyTier: 'critical',
        modifier: 'vibe-urgency-critical',
        timeStr: timeStr
      };
    }

    // Overdue or due now (within -3 hours to 0)
    if (diffMs <= 0 && diffMinutes >= -180) {
      return {
        label: 'Due Now',
        countdownShort: 'Due Now',
        urgencyTier: 'critical',
        modifier: 'vibe-urgency-critical',
        timeStr: timeStr
      };
    }

    // Critical: < 1 hour
    if (diffMs > 0 && diffMs < 3600000) {
      return {
        label: 'Due in ' + diffMinutes + 'm',
        countdownShort: 'In ' + diffMinutes + 'm',
        urgencyTier: 'critical',
        modifier: 'vibe-urgency-critical',
        timeStr: timeStr
      };
    }

    // Imminent: 1 to 5 hours
    if (diffMs >= 3600000 && diffMs < 6 * 3600000) {
      var hrsLeft = Math.floor(diffMs / 3600000);
      var remMins = Math.floor((diffMs % 3600000) / 60000);
      var hrSpan = hrsLeft + 'h' + (remMins >= 15 ? ' ' + remMins + 'm' : '');
      return {
        label: 'In ' + hrSpan + ' · ' + timeStr,
        countdownShort: 'In ' + hrSpan,
        urgencyTier: 'critical',
        modifier: 'vibe-urgency-critical',
        timeStr: timeStr
      };
    }

    // Due Today: same day
    if (dayDiff === 0) {
      var dueHour = targetParts.hour;
      var todayPrefix = dueHour >= 17 ? 'Tonight · ' : 'Today · ';
      var todayShort = dueHour >= 17 ? 'Tonight ' : 'Today ';
      return {
        label: todayPrefix + timeStr,
        countdownShort: todayShort + timeStr,
        urgencyTier: 'high',
        modifier: 'vibe-urgency-high',
        timeStr: timeStr
      };
    }

    // Due Tomorrow
    if (dayDiff === 1) {
      return {
        label: 'Tomorrow · ' + timeStr,
        countdownShort: 'Tomorrow ' + timeStr,
        urgencyTier: 'soon',
        modifier: 'vibe-urgency-soon',
        timeStr: timeStr
      };
    }

    // Due in 2 to 6 days
    if (dayDiff >= 2 && dayDiff <= 6) {
      return {
        label: 'In ' + dayDiff + 'd · ' + dayName + ' ' + timeStr,
        countdownShort: 'In ' + dayDiff + 'd · ' + dayName,
        urgencyTier: 'approaching',
        modifier: 'vibe-urgency-approaching',
        timeStr: timeStr
      };
    }

    // Due in > 6 days (use targetParts.day so active timezone matches mName across midnight boundaries)
    return {
      label: 'In ' + dayDiff + 'd · ' + mName + ' ' + targetParts.day,
      countdownShort: mName + ' ' + targetParts.day,
      urgencyTier: 'relaxed',
      modifier: 'vibe-urgency-relaxed',
      timeStr: timeStr
    };
  }

  function applySidebarBackground(sidebarBgUrl, opacity, blur, canvasWallpaperUrl) {
    var header = document.querySelector('header#header, .ic-app-header');
    if (!header) return;

    var layer = document.getElementById('vibe-sidebar-bg-layer');
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'vibe-sidebar-bg-layer';
      var tintEl = document.createElement('div');
      tintEl.className = 'vibe-sidebar-bg-tint';
      var imgEl = document.createElement('div');
      imgEl.className = 'vibe-sidebar-bg-img';
      layer.appendChild(tintEl);
      layer.appendChild(imgEl);
      header.insertBefore(layer, header.firstChild);
    }

    var imgDiv = layer.querySelector('.vibe-sidebar-bg-img');
    var op = (opacity !== undefined && opacity !== null && !isNaN(parseInt(opacity, 10))) ? parseInt(opacity, 10) : 15;
    var bl = (blur !== undefined && blur !== null && !isNaN(parseInt(blur, 10))) ? parseInt(blur, 10) : 16;

    // Use custom sidebar background if provided; otherwise fallback to Canvas main wallpaper
    var targetUrl = (sidebarBgUrl && String(sidebarBgUrl).trim()) ? String(sidebarBgUrl).trim() : (canvasWallpaperUrl && String(canvasWallpaperUrl).trim() ? String(canvasWallpaperUrl).trim() : '');

    if (targetUrl) {
      var cleanUrl = targetUrl.replace(/"/g, '\\"');
      if (imgDiv) {
        imgDiv.style.setProperty('background-image', 'url("' + cleanUrl + '")', 'important');
        imgDiv.style.setProperty('opacity', (op / 100).toString(), 'important');
        imgDiv.style.setProperty('filter', 'blur(' + bl + 'px)', 'important');
        imgDiv.style.display = 'block';
      }
      try {
        localStorage.setItem('vibe_cached_sidebar_url', targetUrl);
        localStorage.setItem('vibe_cached_sidebar_op', op);
        localStorage.setItem('vibe_cached_sidebar_bl', bl);
      } catch (e) {}
    } else {
      if (imgDiv) {
        imgDiv.style.removeProperty('background-image');
        imgDiv.style.display = 'none';
      }
      try {
        localStorage.removeItem('vibe_cached_sidebar_url');
        localStorage.removeItem('vibe_cached_sidebar_op');
        localStorage.removeItem('vibe_cached_sidebar_bl');
      } catch (e) {}
    }
  }

  function applySidebarTheme(presetId, sidebarBgData) {
    var catalog = (typeof PRESETS !== 'undefined') ? PRESETS : {};
    var p = catalog[presetId] || catalog[DEFAULT_PRESET_ID];
    if (!p || !p.colors) return;
    var c = p.colors;
    var accent = c.accent || c.links || '#0A84FF';

    // Remove any obsolete logo images or camera buttons from logomark container
    var obsoleteBtns = document.querySelectorAll('.vibe-sidebar-photo-btn, .vibe-sidebar-logo-img');
    for (var ob = 0; ob < obsoleteBtns.length; ob++) {
      obsoleteBtns[ob].remove();
    }
    var logoConts = document.querySelectorAll('.ic-app-header__logomark-container, .ic-brand-global-nav__logo-container');
    for (var lc = 0; lc < logoConts.length; lc++) {
      logoConts[lc].classList.remove('has-custom-photo');
      var defSvg = logoConts[lc].querySelector('svg');
      if (defSvg) defSvg.style.display = '';
    }

    // 1. Top School / Institution Logomark Container - blend seamlessly with sidebar
    var logomarkContainers = document.querySelectorAll('.ic-app-header__logomark-container, .ic-brand-global-nav__logo-container');
    for (var i = 0; i < logomarkContainers.length; i++) {
      logomarkContainers[i].style.setProperty('background-color', 'transparent', 'important');
      logomarkContainers[i].style.setProperty('background', 'transparent', 'important');
      logomarkContainers[i].style.setProperty('border-bottom', '1px solid ' + (c.borders || 'rgba(255, 255, 255, 0.15)'), 'important');
    }

    var logomarks = document.querySelectorAll('.ic-app-header__logomark, a.ic-app-header__logomark, .ic-brand-global-nav__logo');
    for (var j = 0; j < logomarks.length; j++) {
      logomarks[j].style.setProperty('background-color', 'transparent', 'important');
    }

    if (sidebarBgData) {
      applySidebarBackground(sidebarBgData.url, sidebarBgData.opacity, sidebarBgData.blur, sidebarBgData.canvasWp);
    } else {
      safeStorageGet(['vibe_sidebar_bg_url', 'vibe_sidebar_bg_opacity', 'vibe_sidebar_bg_blur', 'vibe_wallpaper_url'], function(res) {
        applySidebarBackground(
          res && res.vibe_sidebar_bg_url,
          res && res.vibe_sidebar_bg_opacity,
          res && res.vibe_sidebar_bg_blur,
          res && res.vibe_wallpaper_url
        );
      });
    }

    // 2. Active Menu Item (Dashboard etc.)
    var activeLinks = document.querySelectorAll('.ic-app-header__menu-list-item--active .ic-app-header__menu-list-link, .ic-app-header__menu-list-item.ic-app-header__menu-list-item--active .ic-app-header__menu-list-link');
    for (var k = 0; k < activeLinks.length; k++) {
      activeLinks[k].style.setProperty('border-left', '3.5px solid ' + accent, 'important');
      activeLinks[k].style.setProperty('box-shadow', 'inset 3.5px 0 0 ' + accent, 'important');
      var activeText = activeLinks[k].querySelector('.menu-item__text');
      if (activeText) activeText.style.setProperty('color', accent, 'important');
      var activeSvg = activeLinks[k].querySelector('svg, .ic-icon-svg');
      if (activeSvg) activeSvg.style.setProperty('fill', accent, 'important');
    }

    // 3. User Avatar border
    var avatars = document.querySelectorAll('.ic-avatar, .ic-app-header__menu-list-link .ic-avatar');
    for (var m = 0; m < avatars.length; m++) {
      avatars[m].style.setProperty('border', '2px solid ' + accent, 'important');
    }
  }

  function enhanceCalendarEvents(presetId) {
    var events = document.querySelectorAll('.fc-event, a.fc-event');
    if (!events.length) return;

    var catalog = (typeof PRESETS !== 'undefined') ? PRESETS : {};
    var p = catalog[presetId] || catalog[DEFAULT_PRESET_ID];
    var isLight = p && p.mode === 'light';

    for (var i = 0; i < events.length; i++) {
      var ev = events[i];
      var evText = (ev.textContent || ev.title || '').trim();
      var subject = detectCourseSubject(evText);

      var courseColor = null;
      if (subject) {
        courseColor = getCourseColor(presetId, subject, i);
      } else {
        courseColor = ev.style.borderColor || getComputedStyle(ev).borderColor;
        if (!courseColor || courseColor === 'transparent' || courseColor === 'rgba(0, 0, 0, 0)') {
          courseColor = ev.style.backgroundColor || getComputedStyle(ev).backgroundColor;
        }
      }

      if (courseColor && courseColor !== 'transparent' && courseColor !== 'rgba(0, 0, 0, 0)') {
        // 1. Subtle 4.5px left accent stripe
        ev.style.setProperty('border-left-width', '4.5px', 'important');
        ev.style.setProperty('border-left-style', 'solid', 'important');
        ev.style.setProperty('border-left-color', courseColor, 'important');
        ev.style.setProperty('border-top-width', '1px', 'important');
        ev.style.setProperty('border-right-width', '1px', 'important');
        ev.style.setProperty('border-bottom-width', '1px', 'important');
        ev.style.setProperty('border-top-color', courseColor, 'important');
        ev.style.setProperty('border-right-color', courseColor, 'important');
        ev.style.setProperty('border-bottom-color', courseColor, 'important');
        ev.style.setProperty('border-radius', '6px', 'important');

        // 2. Soft background tint based on theme mode
        var alpha = isLight ? '0.28' : '0.44';
        var tint = 'var(--bcbackground-1)';
        var rgbMatch = courseColor.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        if (rgbMatch) {
          tint = 'rgba(' + rgbMatch[1] + ', ' + rgbMatch[2] + ', ' + rgbMatch[3] + ', ' + alpha + ')';
        } else if (courseColor.indexOf('#') === 0) {
          var hex = courseColor.slice(1);
          if (hex.length === 3) hex = hex.split('').map(function(x) { return x + x; }).join('');
          if (hex.length === 6) {
            var r = parseInt(hex.slice(0, 2), 16);
            var g = parseInt(hex.slice(2, 4), 16);
            var b = parseInt(hex.slice(4, 6), 16);
            tint = 'rgba(' + r + ', ' + g + ', ' + b + ', ' + alpha + ')';
          }
        }
        ev.style.setProperty('background-color', tint, 'important');
        ev.style.setProperty('background', tint, 'important');
        ev.style.setProperty('color', 'var(--bctext-0)', 'important');

        // 3. Ensure high-contrast readable text
        var titleEl = ev.querySelector('.fc-title');
        if (titleEl) {
          titleEl.style.setProperty('color', 'var(--bctext-0)', 'important');
          titleEl.style.setProperty('font-weight', '600', 'important');
        }
        var timeEl = ev.querySelector('.fc-time');
        if (timeEl) {
          timeEl.style.setProperty('color', 'var(--bctext-0)', 'important');
          timeEl.style.setProperty('font-weight', '700', 'important');
          timeEl.style.setProperty('font-variant-numeric', 'tabular-nums', 'important');
        }

        // 4. Course Dot Chip indicator
        var contentEl = ev.querySelector('.fc-content') || ev;
        if (contentEl && !contentEl.querySelector('.vibe-course-dot')) {
          var dot = document.createElement('span');
          dot.className = 'vibe-course-dot';
          dot.style.cssText = 'display:inline-block; width:6px; height:6px; min-width:6px; border-radius:50%; background-color:' + courseColor + '; margin-right:4px; vertical-align:middle; box-shadow:0 0 0 1px rgba(0,0,0,0.15); flex-shrink:0;';
          contentEl.insertBefore(dot, contentEl.firstChild);
        }

        // 5. Tint icon if present
        var icon = ev.querySelector('i, svg');
        if (icon) {
          icon.style.setProperty('color', courseColor, 'important');
          icon.style.setProperty('fill', courseColor, 'important');
        }
      }
    }
  }

  function getCardCourseKey(card, text) {
    if (!card) return null;
    var link = card.querySelector('a.ic-DashboardCard__link') || card.querySelector('a[href*="/courses/"]');
    if (link && link.href) {
      var m = link.href.match(/\/courses\/(\d+)/);
      if (m && m[1]) return 'c_' + m[1];
    }
    var idAttr = card.getAttribute('data-course-id');
    if (idAttr) return 'c_' + idAttr;
    var code = (text || '').match(/\b([A-Z]{2,5}\s*\d{3}[A-Z]?)\b/i);
    if (code) return 'code_' + code[1].replace(/\s+/g, '').toUpperCase();
    return 'title_' + (text || '').substring(0, 24).trim().replace(/\s+/g, '_');
  }

  function discoverAndSaveCourses(cards, nicknames) {
    if (!cards || !cards.length) return;
    var list = [];
    var seen = {};

    for (var i = 0; i < cards.length; i++) {
      var card = cards[i];
      var link = card.querySelector('a.ic-DashboardCard__link, a[href*="/courses/"]');
      var cid = null;
      if (link) {
        var m = (link.getAttribute('href') || '').match(/\/courses\/(\d+)/);
        if (m) cid = m[1];
      }
      var text = (
        (card.getAttribute('aria-label') || '') + ' ' +
        (card.querySelector('.ic-DashboardCard__header-title') ? card.querySelector('.ic-DashboardCard__header-title').textContent : '') + ' ' +
        (card.querySelector('.ic-DashboardCard__header-subtitle') ? card.querySelector('.ic-DashboardCard__header-subtitle').textContent : '')
      ).trim();

      var codeMatch = text.match(/\b([A-Z]{2,6}\s*\d{2,4}[A-Z]?)\b/i);
      var codeClean = codeMatch ? codeMatch[1].replace(/\s+/g, '').toUpperCase() : (cid ? 'COURSE_' + cid : 'COURSE_' + i);
      var codeDisplay = codeMatch ? codeMatch[1].toUpperCase() : codeClean;

      if (!seen[codeClean]) {
        seen[codeClean] = true;
        var existingNick = (nicknames && (nicknames['code_' + codeClean] || (cid && nicknames['c_' + cid]))) || '';
        var cardTitleEl = card.querySelector('.ic-DashboardCard__header-title');
        var rawCourseName = (cardTitleEl ? cardTitleEl.textContent : codeDisplay).trim();
        list.push({
          id: cid,
          code: codeClean,
          name: rawCourseName || codeDisplay,
          label: codeDisplay,
          defaultNick: existingNick || codeDisplay
        });
      }
    }

    if (list.length > 0) {
      var sig = JSON.stringify(list);
      if (sig !== window.__vibeLastDiscoveredSig) {
        window.__vibeLastDiscoveredSig = sig;
        safeStorageSet({ discovered_courses: list });
      }
    }
  }

  function openPhotoCropperModal(options) {
    var existing = document.getElementById('vibe-photo-modal-overlay');
    if (existing) existing.remove();

    var title = options.title || 'Customize Course Photo';
    var initialUrl = options.initialUrl || '';
    var initialScale = options.initialScale || 100;
    var initialPosX = options.initialPosX !== undefined ? options.initialPosX : 50;
    var initialPosY = options.initialPosY !== undefined ? options.initialPosY : 50;
    var onSave = options.onSave;
    var onRemove = options.onRemove;
    var badgeLabel = options.badgeLabel || 'Course Preview';
    var heroColor = options.heroColor || '#0A84FF';

    var currentUrl = initialUrl;
    var currentScale = initialScale;
    var currentPosX = initialPosX;
    var currentPosY = initialPosY;

    var overlay = document.createElement('div');
    overlay.id = 'vibe-photo-modal-overlay';

    function closeModal() {
      if (typeof onMouseUp === 'function') onMouseUp();
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
    }

    var dialog = document.createElement('div');
    dialog.className = 'vibe-photo-modal-dialog';

    // Header
    var header = document.createElement('div');
    header.className = 'vibe-modal-header';
    var titleEl = document.createElement('div');
    titleEl.className = 'vibe-modal-title';
    titleEl.textContent = title;
    var closeBtn = document.createElement('button');
    closeBtn.className = 'vibe-modal-close-btn';
    closeBtn.innerHTML = '&times;';
    closeBtn.onclick = closeModal;
    header.appendChild(titleEl);
    header.appendChild(closeBtn);
    dialog.appendChild(header);

    // Live Preview Box
    var previewBox = document.createElement('div');
    previewBox.className = 'vibe-crop-preview-container';

    var previewImg = document.createElement('img');
    previewImg.className = 'vibe-crop-preview-img';
    previewImg.src = currentUrl || 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=600&q=80&auto=format&fit=crop';
    previewImg.style.display = currentUrl ? 'block' : 'none';

    var emptyPlaceholder = document.createElement('div');
    emptyPlaceholder.style.cssText = 'color:var(--bctext-2,#888);font-size:12px;font-weight:600;display:' + (currentUrl ? 'none' : 'block');
    emptyPlaceholder.textContent = 'Upload a photo or paste a URL below to preview';

    var badgeOverlay = document.createElement('div');
    badgeOverlay.className = 'vibe-crop-badge-overlay';
    badgeOverlay.textContent = badgeLabel;

    previewBox.appendChild(emptyPlaceholder);
    previewBox.appendChild(previewImg);
    previewBox.appendChild(badgeOverlay);
    dialog.appendChild(previewBox);

    function updatePreviewTransform() {
      if (!currentUrl) {
        previewImg.style.display = 'none';
        emptyPlaceholder.style.display = 'block';
        return;
      }
      previewImg.style.display = 'block';
      emptyPlaceholder.style.display = 'none';
      previewImg.src = currentUrl;
      previewImg.style.objectPosition = currentPosX + '% ' + currentPosY + '%';
      previewImg.style.transform = 'scale(' + (currentScale / 100) + ')';
    }

    // Drag to pan (dynamically bound to avoid global listener leaks)
    var isDragging = false;
    var startX = 0, startY = 0;
    var startPosX = 50, startPosY = 50;

    function onMouseMove(e) {
      if (!isDragging) return;
      var dx = e.clientX - startX;
      var dy = e.clientY - startY;
      currentPosX = Math.max(0, Math.min(100, Math.round(startPosX - (dx / 2))));
      currentPosY = Math.max(0, Math.min(100, Math.round(startPosY - (dy / 2))));
      if (posXSlider) posXSlider.value = currentPosX;
      if (posYSlider) posYSlider.value = currentPosY;
      updatePreviewTransform();
    }

    function onMouseUp() {
      isDragging = false;
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    }

    previewBox.addEventListener('mousedown', function(e) {
      if (!currentUrl) return;
      isDragging = true;
      startX = e.clientX;
      startY = e.clientY;
      startPosX = currentPosX;
      startPosY = currentPosY;
      e.preventDefault();
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
    });

    // URL & File row
    var sourceRow = document.createElement('div');
    sourceRow.style.cssText = 'display:flex;gap:8px;align-items:center;';

    var urlInput = document.createElement('input');
    urlInput.type = 'text';
    urlInput.placeholder = 'Paste image URL...';
    urlInput.value = (currentUrl && !currentUrl.startsWith('data:')) ? currentUrl : '';
    urlInput.style.cssText = 'flex:1;padding:7px 10px;border-radius:8px;border:1px solid var(--bcborders,rgba(255,255,255,0.2));background:var(--bcbackground-0,#1C1A17);color:var(--bctext-0,#FFF);font-size:12px;outline:none;';
    urlInput.addEventListener('input', function() {
      var val = urlInput.value.trim();
      if (val) {
        currentUrl = val;
        updatePreviewTransform();
      }
    });

    var fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/*';
    fileInput.style.display = 'none';
    fileInput.addEventListener('change', function(e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      var r = new FileReader();
      r.onload = function(evt) {
        currentUrl = evt.target.result;
        urlInput.value = '';
        updatePreviewTransform();
      };
      r.readAsDataURL(f);
    });

    var uploadBtn = document.createElement('button');
    uploadBtn.type = 'button';
    uploadBtn.className = 'vibe-modal-btn secondary';
    uploadBtn.textContent = 'Upload File';
    uploadBtn.onclick = function() { fileInput.click(); };

    sourceRow.appendChild(urlInput);
    sourceRow.appendChild(uploadBtn);
    sourceRow.appendChild(fileInput);
    dialog.appendChild(sourceRow);

    // Zoom & Pan controls
    var controls = document.createElement('div');
    controls.className = 'vibe-crop-controls';

    // Scale
    var scaleRow = document.createElement('div');
    scaleRow.className = 'vibe-crop-row';
    var scaleLabel = document.createElement('span');
    scaleLabel.className = 'vibe-crop-label';
    scaleLabel.textContent = 'Zoom';
    var scaleSlider = document.createElement('input');
    scaleSlider.type = 'range';
    scaleSlider.min = '100';
    scaleSlider.max = '250';
    scaleSlider.value = currentScale;
    scaleSlider.className = 'vibe-crop-slider';
    scaleSlider.addEventListener('input', function() {
      currentScale = parseInt(scaleSlider.value, 10);
      updatePreviewTransform();
    });
    scaleRow.appendChild(scaleLabel);
    scaleRow.appendChild(scaleSlider);
    controls.appendChild(scaleRow);

    // Position X
    var posXRow = document.createElement('div');
    posXRow.className = 'vibe-crop-row';
    var posXLabel = document.createElement('span');
    posXLabel.className = 'vibe-crop-label';
    posXLabel.textContent = 'Position X';
    var posXSlider = document.createElement('input');
    posXSlider.type = 'range';
    posXSlider.min = '0';
    posXSlider.max = '100';
    posXSlider.value = currentPosX;
    posXSlider.className = 'vibe-crop-slider';
    posXSlider.addEventListener('input', function() {
      currentPosX = parseInt(posXSlider.value, 10);
      updatePreviewTransform();
    });
    posXRow.appendChild(posXLabel);
    posXRow.appendChild(posXSlider);
    controls.appendChild(posXRow);

    // Position Y
    var posYRow = document.createElement('div');
    posYRow.className = 'vibe-crop-row';
    var posYLabel = document.createElement('span');
    posYLabel.className = 'vibe-crop-label';
    posYLabel.textContent = 'Position Y';
    var posYSlider = document.createElement('input');
    posYSlider.type = 'range';
    posYSlider.min = '0';
    posYSlider.max = '100';
    posYSlider.value = currentPosY;
    posYSlider.className = 'vibe-crop-slider';
    posYSlider.addEventListener('input', function() {
      currentPosY = parseInt(posYSlider.value, 10);
      updatePreviewTransform();
    });
    posYRow.appendChild(posYLabel);
    posYRow.appendChild(posYSlider);
    controls.appendChild(posYRow);

    dialog.appendChild(controls);

    // Actions footer
    var actions = document.createElement('div');
    actions.className = 'vibe-crop-actions';

    var leftActions = document.createElement('div');
    if (initialUrl && onRemove) {
      var removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'vibe-modal-btn danger';
      removeBtn.textContent = 'Remove Photo';
      removeBtn.onclick = function() {
        onRemove();
        closeModal();
      };
      leftActions.appendChild(removeBtn);
    }
    actions.appendChild(leftActions);

    var rightActions = document.createElement('div');
    rightActions.style.cssText = 'display:flex;gap:8px;';

    var cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'vibe-modal-btn secondary';
    cancelBtn.textContent = 'Cancel';
    cancelBtn.onclick = closeModal;

    var saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'vibe-modal-btn primary';
    saveBtn.textContent = 'Save & Apply';
    saveBtn.onclick = function() {
      if (!currentUrl) {
        alert('Please choose or enter an image first.');
        return;
      }
      if (onSave) {
        onSave({
          url: currentUrl,
          scale: currentScale,
          posX: currentPosX,
          posY: currentPosY
        });
      }
      closeModal();
    };

    rightActions.appendChild(cancelBtn);
    rightActions.appendChild(saveBtn);
    actions.appendChild(rightActions);
    dialog.appendChild(actions);

    overlay.appendChild(dialog);
    document.body.appendChild(overlay);

    updatePreviewTransform();
  }

  function applyCardHeroColors(presetId) {
    var cards = document.querySelectorAll('.ic-DashboardCard, [data-testid="draggable-card"]');
    if (!cards.length) return;

    safeStorageGet(['course_nicknames', 'course_images'], function(res) {
      var nicknames = (res && res.course_nicknames) || {};
      var courseImages = Object.assign({}, (res && res.course_images) || {});
      discoverAndSaveCourses(cards, nicknames);
      renderDashboardCards(cards, presetId, nicknames, courseImages);
      renderGpaSchoolCard(presetId);
    });
  }

  function renderDashboardCards(cards, presetId, nicknames, courseImages) {
    courseImages = courseImages || {};
    var courseMapDirty = false;
    var nameById = {};
    try { nameById = JSON.parse(localStorage.getItem('vibe_course_names_by_id') || '{}') || {}; } catch (e) {}
    var namesDirty = false;
    for (var i = 0; i < cards.length; i++) {
      var card = cards[i];
      var text = (
        (card.getAttribute('aria-label') || '') + ' ' +
        (card.querySelector('.ic-DashboardCard__header-title') ? card.querySelector('.ic-DashboardCard__header-title').textContent : '') + ' ' +
        (card.querySelector('.ic-DashboardCard__header-subtitle') ? card.querySelector('.ic-DashboardCard__header-subtitle').textContent : '')
      ).trim();

      var subject = detectCourseSubject(text);
      var courseKey = getCardCourseKey(card, text);

      var link = card.querySelector('a.ic-DashboardCard__link, a[href*="/courses/"]');
      var cid = null;
      if (link) {
        var m = (link.getAttribute('href') || '').match(/\/courses\/(\d+)/);
        if (m) cid = m[1];
      }
      var codeM = text.match(/\b([A-Z]{2,6}\s*\d{2,4}[A-Z]?)\b/i);
      var codeClean = codeM ? codeM[1].replace(/\s+/g, '').toUpperCase() : null;

      if (cid) {
        if (courseKey && canvasCourseIdMap[courseKey] !== cid) { canvasCourseIdMap[courseKey] = cid; courseMapDirty = true; }
        if (codeClean && canvasCourseIdMap[codeClean] !== cid) { canvasCourseIdMap[codeClean] = cid; courseMapDirty = true; }
        if (subject && canvasCourseIdMap[subject] !== cid) { canvasCourseIdMap[subject] = cid; courseMapDirty = true; }
        var rawCardTitle = (card.querySelector('.ic-DashboardCard__header-title') ? card.querySelector('.ic-DashboardCard__header-title').textContent : '') || (card.getAttribute('aria-label') || '');
        var bestLabel = (codeClean || rawCardTitle || '').trim();
        if (bestLabel && bestLabel.toUpperCase() !== 'COURSE' && nameById[String(cid)] !== bestLabel) {
          nameById[String(cid)] = bestLabel;
          namesDirty = true;
        }
      }

      var heroColor = getCourseColor(presetId, subject, i, courseKey, cid);

      card.setAttribute('data-vibe-subject', subject || ('general-' + i));
      card.setAttribute('data-vibe-color', heroColor);
      card.style.setProperty('--card-course-color', heroColor);

      var contentBox = card.querySelector('.ic-DashboardCard__header_content');
      if (contentBox) {
        contentBox.style.setProperty('color', 'var(--bctext-0)', 'important');
      }

      var actionContainer = card.querySelector('.ic-DashboardCard__action-container');

      // Check if custom photo exists for this course
      var customPhoto = (courseKey && courseImages[courseKey]) ||
                        (codeClean && courseImages['code_' + codeClean]) ||
                        (cid && courseImages['c_' + cid]) || null;

      var photoUrl = null;
      var photoScale = 100;
      var photoPosX = 50;
      var photoPosY = 50;

      if (customPhoto) {
        if (typeof customPhoto === 'object' && customPhoto !== null) {
          photoUrl = customPhoto.url;
          photoScale = customPhoto.scale || 100;
          photoPosX = customPhoto.posX !== undefined ? customPhoto.posX : 50;
          photoPosY = customPhoto.posY !== undefined ? customPhoto.posY : 50;
        } else if (typeof customPhoto === 'string') {
          photoUrl = customPhoto;
        }
      }

      var hero = card.querySelector('.ic-DashboardCard__header_hero') || card.querySelector('.ic-DashboardCard__header_image') || card.querySelector('.ic-DashboardCard__header');
      if (hero) {
        hero.style.setProperty('opacity', '1', 'important');
        hero.style.setProperty('min-height', '130px', 'important');
        hero.style.setProperty('display', 'block', 'important');
        hero.style.setProperty('position', 'relative', 'important');

        var safePhotoUrl = sanitizeImageUrl(photoUrl);
        if (safePhotoUrl) {
          hero.classList.add('vibe-has-custom-photo');
          hero.style.setProperty('background-image', "url('" + safePhotoUrl + "')", 'important');
          hero.style.setProperty('background-color', 'transparent', 'important');
          hero.style.setProperty('border', 'none', 'important');
          hero.style.setProperty('outline', 'none', 'important');
          hero.style.setProperty('box-shadow', 'none', 'important');
          hero.style.setProperty('background-size', photoScale === 100 ? 'cover' : (photoScale + '% auto'), 'important');
          hero.style.setProperty('background-position', photoPosX + '% ' + photoPosY + '%', 'important');
          hero.style.setProperty('border-bottom', '3.5px solid ' + heroColor, 'important');
        } else {
          hero.classList.remove('vibe-has-custom-photo');
          hero.style.removeProperty('background-image');
          hero.style.removeProperty('outline');
          hero.style.removeProperty('box-shadow');
          hero.style.setProperty('background-color', heroColor, 'important');
          hero.style.removeProperty('border-bottom');
        }

        // Camera / custom photo button on card banner
        var photoBtn = hero.querySelector('.vibe-card-photo-btn');
        if (!photoBtn) {
          photoBtn = document.createElement('button');
          photoBtn.className = 'vibe-card-photo-btn';
          photoBtn.type = 'button';
          photoBtn.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path><circle cx="12" cy="13" r="4"></circle></svg>';
          hero.appendChild(photoBtn);
        }
        photoBtn.title = photoUrl ? 'Crop, scale or change course photo' : 'Add custom photo to course card';

        (function(cKey, currentPhotoData, pId, cIdStr, cardName, cColor) {
          photoBtn.onclick = function(e) {
            e.preventDefault();
            e.stopPropagation();

            var initUrl = '';
            var initScale = 100;
            var initX = 50;
            var initY = 50;
            if (currentPhotoData) {
              if (typeof currentPhotoData === 'object') {
                initUrl = currentPhotoData.url || '';
                initScale = currentPhotoData.scale || 100;
                initX = currentPhotoData.posX !== undefined ? currentPhotoData.posX : 50;
                initY = currentPhotoData.posY !== undefined ? currentPhotoData.posY : 50;
              } else if (typeof currentPhotoData === 'string') {
                initUrl = currentPhotoData;
              }
            }

            openPhotoCropperModal({
              title: 'Customize Photo: ' + (cardName || 'Course'),
              badgeLabel: cardName || 'Course Preview',
              heroColor: cColor,
              initialUrl: initUrl,
              initialScale: initScale,
              initialPosX: initX,
              initialPosY: initY,
              onSave: function(croppedData) {
                safeStorageGet(['course_images'], function(res) {
                  var imgs = Object.assign({}, res && res.course_images);
                  imgs[cKey] = croppedData;
                  if (cIdStr) imgs['c_' + cIdStr] = croppedData;
                  safeStorageSet({ course_images: imgs }, function() {
                    applyCardHeroColors(pId);
                  });
                });
              },
              onRemove: function() {
                safeStorageGet(['course_images'], function(res) {
                  var imgs = Object.assign({}, res && res.course_images);
                  if (cKey) delete imgs[cKey];
                  if (cIdStr) delete imgs['c_' + cIdStr];
                  safeStorageSet({ course_images: imgs }, function() {
                    applyCardHeroColors(pId);
                  });
                });
              }
            });
          };
        })(courseKey || ('code_' + codeClean), customPhoto, presetId, cid, (codeClean || 'Course'), heroColor);
      }

      var badge = card.querySelector('.vibe-food-badge');
      if (badge) badge.remove();
      var buttonBg = card.querySelector('.ic-DashboardCard__header-button-bg');
      if (buttonBg) {
        buttonBg.style.setProperty('background-color', 'rgba(0, 0, 0, 0.2)', 'important');
      }

      // Course action badges match course color
      var badges = card.querySelectorAll('.ic-DashboardCard__action-badge');
      for (var b = 0; b < badges.length; b++) {
        var actionBadge = badges[b];
        actionBadge.style.setProperty('background-color', heroColor, 'important');
        actionBadge.style.setProperty('color', '#ffffff', 'important');
        var parentAction = actionBadge.closest('.ic-DashboardCard__action');
        if (parentAction) {
          var actionSvg = parentAction.querySelector('svg');
          if (actionSvg) {
            actionSvg.style.setProperty('fill', heroColor, 'important');
          }
        }
      }

      // Course Nickname Handling
      var courseKey = getCardCourseKey(card, text);
      var titleEl = card.querySelector('.ic-DashboardCard__header-title');
      if (titleEl) {
        titleEl.style.setProperty('color', 'var(--bctext-0)', 'important');
        titleEl.style.setProperty('margin', '0px 0px 4px 0px', 'important');
        titleEl.style.setProperty('margin-top', '0px', 'important');
        titleEl.style.setProperty('margin-bottom', '4px', 'important');
        titleEl.style.setProperty('padding-top', '0px', 'important');
      }
      if (contentBox) {
        contentBox.style.setProperty('padding-top', '8px', 'important');
      }
      var subEl = card.querySelector('.ic-DashboardCard__header-subtitle');
      if (subEl) {
        subEl.style.setProperty('color', 'var(--bctext-1)', 'important');
      }
      var termEl = card.querySelector('.ic-DashboardCard__header-term');
      if (termEl) {
        termEl.style.setProperty('color', 'var(--bctext-2)', 'important');
      }
      if (titleEl && courseKey) {
        if (!card.hasAttribute('data-vibe-orig-title')) {
          card.setAttribute('data-vibe-orig-title', titleEl.textContent.trim());
        }
        var origTitle = card.getAttribute('data-vibe-orig-title');
        var customNick = nicknames[courseKey];

        var displaySpan = titleEl.querySelector('.vibe-title-text');
        if (!displaySpan) {
          displaySpan = document.createElement('span');
          displaySpan.className = 'vibe-title-text';
          displaySpan.textContent = customNick || origTitle;
          titleEl.replaceChildren(displaySpan);
        } else {
          displaySpan.textContent = customNick || origTitle;
        }

        if (!titleEl.querySelector('.vibe-edit-nick-btn')) {
          var editBtn = document.createElement('button');
          editBtn.className = 'vibe-edit-nick-btn';
          editBtn.type = 'button';
          editBtn.title = 'Set custom course nickname';
          editBtn.setAttribute('aria-label', 'Edit nickname for ' + (customNick || origTitle));
          editBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"></path></svg>';

          (function(k, o, c, crd) {
            editBtn.addEventListener('click', function(e) {
              e.preventDefault();
              e.stopPropagation();
              var val = prompt('Set a custom nickname for this course (leave blank to reset):', c || o);
              if (val !== null) {
                var trimmed = val.trim();
                safeStorageGet(['course_nicknames'], function(store) {
                  var nMap = Object.assign({}, store && store.course_nicknames);
                  var cIdM = k ? k.match(/^c_(\d+)/) : null;
                  var cId = cIdM ? cIdM[1] : null;
                  var codeM = ((crd ? crd.getAttribute('aria-label') : '') + ' ' + o).match(/\b([A-Z]{2,5}\s*\d{3}[A-Z]?)\b/i);
                  var codeKey = codeM ? 'code_' + codeM[1].replace(/\s+/g, '').toUpperCase() : null;

                  if (trimmed && trimmed !== o) {
                    nMap[k] = trimmed;
                    if (cId) {
                      nMap['c_' + cId] = trimmed;
                      nMap['id_' + cId] = trimmed;
                    }
                    if (codeKey) nMap[codeKey] = trimmed;
                  } else {
                    delete nMap[k];
                    if (cId) {
                      delete nMap['c_' + cId];
                      delete nMap['id_' + cId];
                    }
                    if (codeKey) delete nMap[codeKey];
                  }
                  safeStorageSet({ course_nicknames: nMap }, function() {
                    applyCardHeroColors(presetId);
                    initTodoReformatter(presetId);
                  });
                });
              }
            });
          })(courseKey, origTitle, customNick, card);

          titleEl.appendChild(editBtn);
        }
      }
    }

    try {
      if (courseMapDirty) localStorage.setItem('vibe_canvas_course_id_map', JSON.stringify(canvasCourseIdMap));
      if (namesDirty) localStorage.setItem('vibe_course_names_by_id', JSON.stringify(nameById));
    } catch (e) {}

    renderUrgentCourseBadges(cards, cachedPlannerItems || []);
  }

  // ── GPA School Card ─────────────────────────────────────────────────────
  var cachedCourseScores = null;
  var lastScoresFetchTime = 0;
  var gpaCardGuardObserver = null;

  var GPA_SCALES = {
    sfu: {
      name: 'Simon Fraser University',
      abbr: 'SFU',
      label: 'SFU · Simon Fraser University (4.33)',
      aliases: ['sfu', 'simon fraser', 'simon fraser university', 'siat'],
      breaks: [
        { min: 95, gpa: 4.33, letter: 'A+' },
        { min: 90, gpa: 4.00, letter: 'A' },
        { min: 85, gpa: 3.67, letter: 'A-' },
        { min: 80, gpa: 3.33, letter: 'B+' },
        { min: 75, gpa: 3.00, letter: 'B' },
        { min: 70, gpa: 2.67, letter: 'B-' },
        { min: 65, gpa: 2.33, letter: 'C+' },
        { min: 60, gpa: 2.00, letter: 'C' },
        { min: 55, gpa: 1.67, letter: 'C-' },
        { min: 50, gpa: 1.00, letter: 'D' },
        { min: 0,  gpa: 0.00, letter: 'F' }
      ]
    },
    ubc: {
      name: 'University of British Columbia',
      abbr: 'UBC',
      label: 'UBC · Univ. of British Columbia (4.33)',
      aliases: ['ubc', 'british columbia', 'university of british columbia'],
      breaks: [
        { min: 90, gpa: 4.33, letter: 'A+' },
        { min: 85, gpa: 4.00, letter: 'A' },
        { min: 80, gpa: 3.70, letter: 'A-' },
        { min: 76, gpa: 3.30, letter: 'B+' },
        { min: 72, gpa: 3.00, letter: 'B' },
        { min: 68, gpa: 2.70, letter: 'B-' },
        { min: 64, gpa: 2.30, letter: 'C+' },
        { min: 60, gpa: 2.00, letter: 'C' },
        { min: 55, gpa: 1.70, letter: 'C-' },
        { min: 50, gpa: 1.00, letter: 'D' },
        { min: 0,  gpa: 0.00, letter: 'F' }
      ]
    },
    uoft: {
      name: 'University of Toronto',
      abbr: 'UofT',
      label: 'UofT · University of Toronto (4.0)',
      aliases: ['uoft', 'toronto', 'university of toronto', 'u of t'],
      breaks: [
        { min: 90, gpa: 4.0, letter: 'A+' },
        { min: 85, gpa: 4.0, letter: 'A' },
        { min: 80, gpa: 3.7, letter: 'A-' },
        { min: 77, gpa: 3.3, letter: 'B+' },
        { min: 73, gpa: 3.0, letter: 'B' },
        { min: 70, gpa: 2.7, letter: 'B-' },
        { min: 67, gpa: 2.3, letter: 'C+' },
        { min: 63, gpa: 2.0, letter: 'C' },
        { min: 60, gpa: 1.7, letter: 'C-' },
        { min: 57, gpa: 1.3, letter: 'D+' },
        { min: 53, gpa: 1.0, letter: 'D' },
        { min: 50, gpa: 0.7, letter: 'D-' },
        { min: 0,  gpa: 0.0, letter: 'F' }
      ]
    },
    mcgill: {
      name: 'McGill University',
      abbr: 'McGill',
      label: 'McGill University (4.0)',
      aliases: ['mcgill', 'mcgill university'],
      breaks: [
        { min: 85, gpa: 4.0, letter: 'A' },
        { min: 80, gpa: 3.7, letter: 'A-' },
        { min: 75, gpa: 3.3, letter: 'B+' },
        { min: 70, gpa: 3.0, letter: 'B' },
        { min: 65, gpa: 2.7, letter: 'B-' },
        { min: 60, gpa: 2.3, letter: 'C+' },
        { min: 55, gpa: 2.0, letter: 'C' },
        { min: 50, gpa: 1.0, letter: 'D' },
        { min: 0,  gpa: 0.0, letter: 'F' }
      ]
    },
    waterloo: {
      name: 'University of Waterloo',
      abbr: 'Waterloo',
      label: 'Waterloo · University of Waterloo (4.0)',
      aliases: ['waterloo', 'uw waterloo', 'university of waterloo'],
      breaks: [
        { min: 90, gpa: 4.0, letter: 'A+' },
        { min: 85, gpa: 3.9, letter: 'A' },
        { min: 80, gpa: 3.7, letter: 'A-' },
        { min: 77, gpa: 3.3, letter: 'B+' },
        { min: 73, gpa: 3.0, letter: 'B' },
        { min: 70, gpa: 2.7, letter: 'B-' },
        { min: 67, gpa: 2.3, letter: 'C+' },
        { min: 63, gpa: 2.0, letter: 'C' },
        { min: 60, gpa: 1.7, letter: 'C-' },
        { min: 57, gpa: 1.3, letter: 'D+' },
        { min: 53, gpa: 1.0, letter: 'D' },
        { min: 50, gpa: 0.7, letter: 'D-' },
        { min: 0,  gpa: 0.0, letter: 'F' }
      ]
    },
    uw: {
      name: 'University of Washington',
      abbr: 'UW',
      label: 'UW · University of Washington (4.0)',
      aliases: ['uw', 'washington', 'university of washington', 'udub'],
      breaks: [
        { min: 95, gpa: 4.0, letter: 'A' },
        { min: 90, gpa: 3.7, letter: 'A-' },
        { min: 85, gpa: 3.3, letter: 'B+' },
        { min: 80, gpa: 3.0, letter: 'B' },
        { min: 75, gpa: 2.7, letter: 'B-' },
        { min: 70, gpa: 2.3, letter: 'C+' },
        { min: 65, gpa: 2.0, letter: 'C' },
        { min: 60, gpa: 1.7, letter: 'C-' },
        { min: 55, gpa: 1.0, letter: 'D' },
        { min: 0,  gpa: 0.0, letter: 'F' }
      ]
    },
    ucb: {
      name: 'UC Berkeley / UCLA / UC System',
      abbr: 'UC',
      label: 'UC System · Berkeley / UCLA (4.0)',
      aliases: ['ucb', 'berkeley', 'uc berkeley', 'ucla', 'uc', 'cal', 'uc davis', 'ucsd', 'ucsb', 'uci'],
      breaks: [
        { min: 93, gpa: 4.0, letter: 'A' },
        { min: 90, gpa: 3.7, letter: 'A-' },
        { min: 87, gpa: 3.3, letter: 'B+' },
        { min: 83, gpa: 3.0, letter: 'B' },
        { min: 80, gpa: 2.7, letter: 'B-' },
        { min: 77, gpa: 2.3, letter: 'C+' },
        { min: 73, gpa: 2.0, letter: 'C' },
        { min: 70, gpa: 1.7, letter: 'C-' },
        { min: 67, gpa: 1.3, letter: 'D+' },
        { min: 63, gpa: 1.0, letter: 'D' },
        { min: 60, gpa: 0.7, letter: 'D-' },
        { min: 0,  gpa: 0.0, letter: 'F' }
      ]
    },
    harvard: {
      name: 'Harvard / Ivy League',
      abbr: 'Harvard',
      label: 'Harvard / Ivy League (4.0)',
      aliases: ['harvard', 'harvard university', 'ivy', 'yale', 'princeton', 'columbia', 'brown', 'dartmouth', 'penn', 'cornell'],
      breaks: [
        { min: 93, gpa: 4.0, letter: 'A' },
        { min: 90, gpa: 3.7, letter: 'A-' },
        { min: 87, gpa: 3.3, letter: 'B+' },
        { min: 83, gpa: 3.0, letter: 'B' },
        { min: 80, gpa: 2.7, letter: 'B-' },
        { min: 77, gpa: 2.3, letter: 'C+' },
        { min: 73, gpa: 2.0, letter: 'C' },
        { min: 70, gpa: 1.7, letter: 'C-' },
        { min: 60, gpa: 1.0, letter: 'D' },
        { min: 0,  gpa: 0.0, letter: 'F' }
      ]
    },
    nyu: {
      name: 'New York University',
      abbr: 'NYU',
      label: 'NYU · New York University (4.0)',
      aliases: ['nyu', 'new york university'],
      breaks: [
        { min: 93, gpa: 4.0, letter: 'A' },
        { min: 90, gpa: 3.7, letter: 'A-' },
        { min: 87, gpa: 3.3, letter: 'B+' },
        { min: 83, gpa: 3.0, letter: 'B' },
        { min: 80, gpa: 2.7, letter: 'B-' },
        { min: 77, gpa: 2.3, letter: 'C+' },
        { min: 73, gpa: 2.0, letter: 'C' },
        { min: 70, gpa: 1.7, letter: 'C-' },
        { min: 65, gpa: 1.3, letter: 'D+' },
        { min: 60, gpa: 1.0, letter: 'D' },
        { min: 0,  gpa: 0.0, letter: 'F' }
      ]
    },
    ualberta: {
      name: 'University of Alberta',
      abbr: 'UAlberta',
      label: 'UAlberta · University of Alberta (4.0)',
      aliases: ['ualberta', 'alberta', 'university of alberta', 'u of a'],
      breaks: [
        { min: 90, gpa: 4.0, letter: 'A+' },
        { min: 85, gpa: 4.0, letter: 'A' },
        { min: 80, gpa: 3.7, letter: 'A-' },
        { min: 77, gpa: 3.3, letter: 'B+' },
        { min: 73, gpa: 3.0, letter: 'B' },
        { min: 70, gpa: 2.7, letter: 'B-' },
        { min: 67, gpa: 2.3, letter: 'C+' },
        { min: 63, gpa: 2.0, letter: 'C' },
        { min: 60, gpa: 1.7, letter: 'C-' },
        { min: 55, gpa: 1.3, letter: 'D+' },
        { min: 50, gpa: 1.0, letter: 'D' },
        { min: 0,  gpa: 0.0, letter: 'F' }
      ]
    },
    ucalgary: {
      name: 'University of Calgary',
      abbr: 'UCalgary',
      label: 'UCalgary · University of Calgary (4.0)',
      aliases: ['ucalgary', 'calgary', 'university of calgary', 'u of c'],
      breaks: [
        { min: 95, gpa: 4.0, letter: 'A+' },
        { min: 90, gpa: 4.0, letter: 'A' },
        { min: 85, gpa: 3.7, letter: 'A-' },
        { min: 80, gpa: 3.3, letter: 'B+' },
        { min: 75, gpa: 3.0, letter: 'B' },
        { min: 70, gpa: 2.7, letter: 'B-' },
        { min: 65, gpa: 2.3, letter: 'C+' },
        { min: 60, gpa: 2.0, letter: 'C' },
        { min: 55, gpa: 1.7, letter: 'C-' },
        { min: 50, gpa: 1.0, letter: 'D' },
        { min: 0,  gpa: 0.0, letter: 'F' }
      ]
    },
    uvic: {
      name: 'University of Victoria',
      abbr: 'UVic',
      label: 'UVic · University of Victoria (4.33)',
      aliases: ['uvic', 'victoria', 'university of victoria'],
      breaks: [
        { min: 90, gpa: 4.33, letter: 'A+' },
        { min: 85, gpa: 4.00, letter: 'A' },
        { min: 80, gpa: 3.67, letter: 'A-' },
        { min: 77, gpa: 3.33, letter: 'B+' },
        { min: 73, gpa: 3.00, letter: 'B' },
        { min: 70, gpa: 2.67, letter: 'B-' },
        { min: 65, gpa: 2.33, letter: 'C+' },
        { min: 60, gpa: 2.00, letter: 'C' },
        { min: 50, gpa: 1.00, letter: 'D' },
        { min: 0,  gpa: 0.00, letter: 'F' }
      ]
    },
    standard4: {
      name: 'Standard US 4.0 Scale',
      abbr: '4.0',
      label: 'Standard US 4.0 Scale',
      aliases: ['standard', 'standard4', '4.0', 'us', 'default'],
      breaks: [
        { min: 93, gpa: 4.0, letter: 'A' },
        { min: 90, gpa: 3.7, letter: 'A-' },
        { min: 87, gpa: 3.3, letter: 'B+' },
        { min: 83, gpa: 3.0, letter: 'B' },
        { min: 80, gpa: 2.7, letter: 'B-' },
        { min: 77, gpa: 2.3, letter: 'C+' },
        { min: 73, gpa: 2.0, letter: 'C' },
        { min: 70, gpa: 1.7, letter: 'C-' },
        { min: 67, gpa: 1.3, letter: 'D+' },
        { min: 63, gpa: 1.0, letter: 'D' },
        { min: 60, gpa: 0.7, letter: 'D-' },
        { min: 0,  gpa: 0.0, letter: 'F' }
      ]
    },
    scale433: {
      name: 'General 4.33 Scale',
      abbr: '4.33',
      label: 'General 4.33 Scale',
      aliases: ['4.33', 'scale433'],
      breaks: [
        { min: 90, gpa: 4.33, letter: 'A+' },
        { min: 85, gpa: 4.0,  letter: 'A' },
        { min: 80, gpa: 3.67, letter: 'A-' },
        { min: 77, gpa: 3.33, letter: 'B+' },
        { min: 73, gpa: 3.0,  letter: 'B' },
        { min: 70, gpa: 2.67, letter: 'B-' },
        { min: 65, gpa: 2.33, letter: 'C+' },
        { min: 60, gpa: 2.0,  letter: 'C' },
        { min: 55, gpa: 1.67, letter: 'C-' },
        { min: 50, gpa: 1.0,  letter: 'D' },
        { min: 0,  gpa: 0.0,  letter: 'F' }
      ]
    }
  };

  function matchGpaScale(query) {
    if (!query) return null;
    var q = String(query).trim().toLowerCase();
    if (!q) return null;
    if (GPA_SCALES[q]) return q;
    var keys = Object.keys(GPA_SCALES);
    // Pass 1: exact matches on key, abbr, or alias
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var s = GPA_SCALES[k];
      if (k === q) return k;
      if (s.abbr && s.abbr.toLowerCase() === q) return k;
      if (s.aliases && s.aliases.some(function(a) { return a.toLowerCase() === q; })) return k;
    }
    if (q.length < 2) return null;
    // Pass 2: prefix / whole-word matches (avoids "u" -> SFU or "calgary" -> UC Berkeley)
    var qEsc = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    var wordRe = new RegExp('\\b' + qEsc, 'i');
    for (var j = 0; j < keys.length; j++) {
      var k2 = keys[j];
      var s2 = GPA_SCALES[k2];
      if (s2.name && wordRe.test(s2.name)) return k2;
      if (s2.label && wordRe.test(s2.label)) return k2;
      if (s2.aliases && s2.aliases.some(function(a) { return a.length >= 3 && (a.toLowerCase().indexOf(q) === 0 || (q.length >= a.length && new RegExp('\\b' + a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(q))); })) return k2;
    }
    return null;
  }

  function getActiveGpaScale(scaleKey, customScaleData) {
    if (scaleKey === 'custom' && Array.isArray(customScaleData) && customScaleData.length > 0) {
      return {
        label: 'Custom Scale',
        breaks: customScaleData.toSorted(function(a, b) { return b.min - a.min; })
      };
    }
    return GPA_SCALES[scaleKey] || GPA_SCALES.sfu || GPA_SCALES.standard4;
  }

  function pctToGpa(pct, scaleKey, customScaleData) {
    var numPct = Number(pct);
    if (!isFinite(numPct)) return { gpa: 0, letter: 'F' };
    var scale = getActiveGpaScale(scaleKey, customScaleData);
    for (var i = 0; i < scale.breaks.length; i++) {
      var b = scale.breaks[i];
      if (numPct >= b.min) {
        return { gpa: b.gpa, letter: b.letter || '' };
      }
    }
    return { gpa: 0, letter: 'F' };
  }

  function fetchCourseGrades(callback) {
    var now = Date.now();
    if (cachedCourseScores && (now - lastScoresFetchTime) < 120000) {
      callback(cachedCourseScores);
      return;
    }
    var url = '/api/v1/courses?include[]=total_scores&include[]=current_grading_period_scores&enrollment_state=active&per_page=50';
    fetch(url, { credentials: 'same-origin' })
      .then(function(r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function(data) {
        if (!Array.isArray(data)) { callback(cachedCourseScores || []); return; }
        var toValidNum = function(v) {
          if (v === undefined || v === null || String(v).trim() === '') return null;
          var n = Number(v);
          return isFinite(n) ? n : null;
        };
        var results = [];
        for (var i = 0; i < data.length; i++) {
          var c = data[i];
          var score = null;
          if (c.enrollments && c.enrollments.length) {
            var ordered = c.enrollments.slice().sort(function(a, b) {
              var aStu = (a && (a.type === 'student' || a.role === 'StudentEnrollment')) ? 0 : 1;
              var bStu = (b && (b.type === 'student' || b.role === 'StudentEnrollment')) ? 0 : 1;
              return aStu - bStu;
            });
            for (var j = 0; j < ordered.length; j++) {
              var e = ordered[j];
              if (!e) continue;
              var isStudent = (e.type === 'student' || e.role === 'StudentEnrollment');
              if (!isStudent && e.enrollment_state !== 'active') continue;
              var periodCur = toValidNum(e.current_period_computed_current_score);
              var curScore = toValidNum(e.computed_current_score);
              if (curScore === null) curScore = toValidNum(e.current_score);
              var finScore = toValidNum(e.computed_final_score);
              if (finScore === null) finScore = toValidNum(e.final_score);
              if (periodCur !== null) {
                score = periodCur;
              } else if (curScore !== null) {
                score = curScore;
              } else if (finScore !== null && finScore > 0) {
                score = finScore;
              }
              if (score !== null) break;
            }
          }
          results.push({ id: String(c.id), name: c.name || 'Course', code: c.course_code || '', score: score });
        }
        cachedCourseScores = results;
        lastScoresFetchTime = Date.now();
        callback(results);
      })
      .catch(function() { callback(cachedCourseScores || []); });
  }

  function calculateGPA(courses, scaleKey, pastGpa, pastCredits, customScaleData, courseCredits) {
    var weightedTotal = 0, totalCredits = 0, count = 0;
    var breakdown = [];
    for (var i = 0; i < courses.length; i++) {
      var c = courses[i];
      if (!c || c.score === null || c.score === undefined || !isFinite(Number(c.score))) continue;
      var numScore = Number(c.score);
      var hasExplicitCredits = courseCredits && isFinite(parseFloat(courseCredits[String(c.id)])) && parseFloat(courseCredits[String(c.id)]) > 0;
      var isNonCreditCourse = /\bco-?op\b|\borientation\b/i.test((c.name || '') + ' ' + (c.code || ''));
      if (isNonCreditCourse && !hasExplicitCredits) continue;
      var info = pctToGpa(numScore, scaleKey, customScaleData);
      var crVal = hasExplicitCredits
        ? parseFloat(courseCredits[String(c.id)])
        : 3;
      weightedTotal += info.gpa * crVal;
      totalCredits += crVal;
      count++;
      breakdown.push({ name: c.name, code: c.code, score: numScore, gpa: info.gpa, letter: info.letter, id: c.id, credits: crVal });
    }
    var semGpa = totalCredits > 0 ? (weightedTotal / totalCredits) : null;
    var cumGpa = semGpa;
    var validPastGpa = (pastGpa !== null && pastGpa !== undefined && String(pastGpa).trim() !== '') ? Number(pastGpa) : NaN;
    var validPastCr = (pastCredits !== null && pastCredits !== undefined && String(pastCredits).trim() !== '') ? Number(pastCredits) : 0;
    if (isFinite(validPastGpa) && validPastGpa >= 0 && isFinite(validPastCr) && validPastCr > 0) {
      cumGpa = totalCredits > 0
        ? ((validPastGpa * validPastCr) + weightedTotal) / (validPastCr + totalCredits)
        : validPastGpa;
    }
    return { semGpa: semGpa, cumGpa: cumGpa, breakdown: breakdown, count: count, totalCredits: totalCredits };
  }

  function attachGpaCardGuard(card, container) {
    if (gpaCardGuardObserver) gpaCardGuardObserver.disconnect();
    var isGuarding = false;
    gpaCardGuardObserver = new MutationObserver(function() {
      if (isGuarding) return;
      isGuarding = true;
      try {
        if (!container.contains(card)) {
          container.appendChild(card);
        } else if (container.lastElementChild !== card) {
          container.appendChild(card);
        }
      } catch(e) {
      } finally {
        isGuarding = false;
      }
    });
    gpaCardGuardObserver.observe(container, { childList: true });
  }

  function renderGpaSchoolCard(presetId) {
    if (!window.location.pathname.match(/^\/?($|dashboard|courses\/?$)/i) &&
        window.location.pathname !== '/') return;

    var container = document.querySelector('.ic-DashboardCard__box__container');
    if (!container) return;

    safeStorageGet(['vibe_show_gpa', 'vibe_gpa_bg_color', 'vibe_gpa_scale', 'vibe_gpa_custom_scale', 'vibe_gpa_past_gpa', 'vibe_gpa_past_credits', 'vibe_gpa_mode', 'vibe_gpa_excluded_courses', 'vibe_gpa_course_credits', 'course_nicknames'], function(res) {
      var nicknames = (res && res.course_nicknames) || {};
      var showGpa = (res && res.vibe_show_gpa !== undefined) ? !!res.vibe_show_gpa : true;
      var existing = document.getElementById('vibe-gpa-school-card');

      if (!showGpa) {
        if (gpaCardGuardObserver) {
          gpaCardGuardObserver.disconnect();
          gpaCardGuardObserver = null;
        }
        if (existing) existing.remove();
        return;
      }

      var scaleKey        = (res && res.vibe_gpa_scale) || '';
      if (!scaleKey) {
        if (location.hostname.includes('sfu.ca')) scaleKey = 'sfu';
        else if (location.hostname.includes('ubc.ca')) scaleKey = 'ubc';
        else if (location.hostname.includes('utoronto.ca')) scaleKey = 'uoft';
        else if (location.hostname.includes('mcgill.ca')) scaleKey = 'mcgill';
        else if (location.hostname.includes('washington.edu')) scaleKey = 'uw';
        else if (location.hostname.includes('berkeley.edu')) scaleKey = 'ucb';
        else scaleKey = 'standard4';
      }
      if (scaleKey === 'gpa4') scaleKey = 'standard4';

      var customScaleData = (res && res.vibe_gpa_custom_scale) || null;
      if (!Array.isArray(customScaleData) || customScaleData.length === 0 || scaleKey !== 'custom') {
        var baseScale = GPA_SCALES[scaleKey] || GPA_SCALES.sfu || GPA_SCALES.standard4;
        customScaleData = baseScale.breaks.map(function(b) {
          return { min: b.min, gpa: b.gpa, letter: b.letter };
        });
      }

      var pastGpa     = (res && res.vibe_gpa_past_gpa !== undefined) ? parseFloat(res.vibe_gpa_past_gpa) : null;
      var pastCredits = (res && res.vibe_gpa_past_credits !== undefined) ? parseFloat(res.vibe_gpa_past_credits) : 0;
      var mode        = (res && res.vibe_gpa_mode) || 'semester';
      var customBg    = (res && res.vibe_gpa_bg_color) || '';
      var catalog     = (typeof PRESETS !== 'undefined') ? PRESETS : {};
      var p           = catalog[presetId] || catalog[DEFAULT_PRESET_ID];
      var accentColor = (p && p.colors && (p.colors.accent || p.colors.links)) || '#457354';
      var heroBg      = customBg || ('linear-gradient(135deg,' + accentColor + 'dd 0%,' + accentColor + '88 100%)');
      var colorInputVal = customBg && customBg.startsWith('#') ? customBg : accentColor;

      var excludedIds = Array.isArray(res && res.vibe_gpa_excluded_courses)
        ? res.vibe_gpa_excluded_courses.map(String)
        : [];
      var courseCreditsMap = (res && res.vibe_gpa_course_credits && typeof res.vibe_gpa_course_credits === 'object')
        ? res.vibe_gpa_course_credits
        : {};

      fetchCourseGrades(function(courses) {
        var includedCourses = courses.filter(function(c) {
          return excludedIds.indexOf(String(c.id)) === -1;
        });
        var result = calculateGPA(includedCourses, scaleKey, pastGpa, pastCredits, customScaleData, courseCreditsMap);
        var displayGpa = (mode === 'cumulative' && result.cumGpa !== null) ? result.cumGpa : result.semGpa;
        var gpaStr = displayGpa !== null ? displayGpa.toFixed(2) : '—';
        var modeLabel = mode === 'cumulative' ? 'Cumulative' : 'Semester';

        var activeScale = getActiveGpaScale(scaleKey, customScaleData);
        var scaleBadgeLabel = activeScale ? activeScale.label : scaleKey;

        var card = document.getElementById('vibe-gpa-school-card') || document.createElement('div');
        var isNew = !card.parentNode;
        card.id = 'vibe-gpa-school-card';
        card.className = 'ic-DashboardCard vibe-gpa-card';

        // Build breakdown rows: Course | Score | GPA (Grade letter removed to eliminate header overlap)
        var rowsHtml = '';
        var sorted = result.breakdown.toSorted(function(a, b) { return b.score - a.score; });
        for (var i = 0; i < sorted.length; i++) {
          var cr = sorted[i];
          var crClean = cr.code ? cr.code.replace(/\s+/g, '').toUpperCase() : '';
          var nick = (nicknames && (nicknames['c_' + cr.id] || nicknames[cr.id] || nicknames[crClean] || nicknames[cr.code])) || null;
          var shortName = nick || cr.code || cr.name.replace(/\s*\d{4}\s*.*$/, '').trim().substring(0, 18);
          var gpaColor = cr.gpa >= 3.0 ? '#4caf50' : cr.gpa >= 2.0 ? '#ff9800' : '#f44336';
          var crColor = getCourseColor(presetId, null, i, cr.name, cr.id);
          rowsHtml += '<div class="vibe-gpa-row">' +
            '<a class="vibe-gpa-row-name" href="/courses/' + encodeURIComponent(cr.id) + '/grades" title="' + escapeHtml(cr.name) + '" style="color:' + crColor + '; font-weight:600;">' + escapeHtml(shortName) + '</a>' +
            '<span class="vibe-gpa-row-score">' + cr.score.toFixed(1) + '%</span>' +
            '<span class="vibe-gpa-row-gp" style="color:' + gpaColor + '">' + cr.gpa.toFixed(2) + '</span>' +
          '</div>';
        }
        if (!rowsHtml) {
          rowsHtml = '<div class="vibe-gpa-empty">No graded courses yet</div>';
        }

        // Build Custom Scale Editor HTML
        var customRowsHtml = '';
        var editScaleList = customScaleData.toSorted(function(a, b) { return b.min - a.min; });
        for (var s = 0; s < editScaleList.length; s++) {
          var rowItem = editScaleList[s];
          customRowsHtml +=
            '<div class="vibe-gpa-custom-row">' +
              '<input type="number" class="vibe-scale-min" min="0" max="100" step="0.5" value="' + rowItem.min + '" title="Min %">' +
              '<input type="text" class="vibe-scale-letter" maxlength="3" value="' + escapeHtml(rowItem.letter || '') + '" title="Letter">' +
              '<input type="number" class="vibe-scale-gpa" min="0" max="10" step="0.01" value="' + rowItem.gpa + '" title="GPA points">' +
              '<button type="button" class="vibe-gpa-del-btn" title="Remove threshold">×</button>' +
            '</div>';
        }

        card.innerHTML =
          '<div class="vibe-gpa-hero" style="background:' + heroBg + '">' +
            '<button class="vibe-gpa-settings-btn" title="GPA Settings" aria-label="GPA Settings">' +
              '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>' +
            '</button>' +
            '<div class="vibe-gpa-big">' + gpaStr + '</div>' +
            '<div class="vibe-gpa-label">' + modeLabel + ' GPA</div>' +
            '<div class="vibe-gpa-scale-badge">' + scaleBadgeLabel + '</div>' +
          '</div>' +
          '<div class="vibe-gpa-body">' +
            '<div class="vibe-gpa-breakdown-header">' +
              '<span>Course</span><span style="text-align:right;">Score</span><span style="text-align:right;">GPA</span>' +
            '</div>' +
            '<div class="vibe-gpa-breakdown">' + rowsHtml + '</div>' +
          '</div>';

        if (isNew) {
          isApplyingTheme = true;
          container.appendChild(card);
          setTimeout(function() { isApplyingTheme = false; }, 120);
          attachGpaCardGuard(card, container);
        } else {
          if (container.lastElementChild !== card) {
            container.appendChild(card);
          }
        }

        // Clean up any existing modal backdrop in document.body, unless it's currently open
        var oldBackdrop = document.getElementById('vibe-gpa-modal-backdrop');
        if (oldBackdrop && oldBackdrop.classList.contains('vibe-modal-open')) {
          var sBtn = card.querySelector('.vibe-gpa-settings-btn');
          if (sBtn) {
            sBtn.onclick = function(e) {
              e.preventDefault(); e.stopPropagation();
              oldBackdrop.classList.add('vibe-modal-open');
            };
          }
          return;
        }
        if (oldBackdrop) oldBackdrop.remove();

        // Settings Modal Popup (Rendered directly on document.body so it is never clipped)
        var activeScaleObj = GPA_SCALES[scaleKey];
        var schoolSearchVal = activeScaleObj ? (activeScaleObj.name || activeScaleObj.label) : '';

        var scaleOptionsHtml = '';
        Object.keys(GPA_SCALES).forEach(function(k) {
          var s = GPA_SCALES[k];
          scaleOptionsHtml += '<option value="' + k + '"' + (scaleKey === k ? ' selected' : '') + '>' + escapeHtml(s.label) + '</option>';
        });
        scaleOptionsHtml += '<option value="custom"' + (scaleKey === 'custom' ? ' selected' : '') + '>Custom Scale...</option>';

        var schoolDatalistHtml = '';
        Object.keys(GPA_SCALES).forEach(function(k) {
          var s = GPA_SCALES[k];
          schoolDatalistHtml += '<option value="' + escapeHtml(s.name || s.label) + '">';
          if (s.abbr && s.abbr !== s.name) {
            schoolDatalistHtml += '<option value="' + escapeHtml(s.abbr) + '">';
          }
        });

        var coursesChecklistHtml = '';
        if (courses.length === 0) {
          coursesChecklistHtml = '<div class="vibe-gpa-editor-hint" style="padding:4px 0;">No graded courses found yet.</div>';
        } else {
          for (var ci = 0; ci < courses.length; ci++) {
            var cItem = courses[ci];
            var cIdStr = String(cItem.id);
            var isChecked = excludedIds.indexOf(cIdStr) === -1;
            var cClean = cItem.code ? cItem.code.replace(/\s+/g, '').toUpperCase() : '';
            var cNick = (nicknames && (nicknames['c_' + cItem.id] || nicknames[cItem.id] || nicknames[cClean] || nicknames[cItem.code])) || null;
            var cLabel = cNick || cItem.code || cItem.name;
            var cScoreStr = (typeof cItem.score === 'number' && !isNaN(cItem.score)) ? (cItem.score.toFixed(1) + '%') : '—';
            var cCredVal = (courseCreditsMap[cIdStr] && parseFloat(courseCreditsMap[cIdStr]) > 0) ? parseFloat(courseCreditsMap[cIdStr]) : 3;
            coursesChecklistHtml +=
              '<div class="vibe-gpa-course-item" title="' + escapeHtml(cItem.name) + '">' +
                '<label class="vibe-gpa-course-check-wrap">' +
                  '<input type="checkbox" class="vibe-gpa-course-cb" data-course-id="' + escapeHtml(cIdStr) + '"' + (isChecked ? ' checked' : '') + '>' +
                  '<span class="vibe-gpa-course-item-name">' + escapeHtml(cLabel) + '</span>' +
                '</label>' +
                '<span class="vibe-gpa-course-item-score">' + cScoreStr + '</span>' +
                '<input type="number" class="vibe-gpa-course-credits" data-course-id="' + escapeHtml(cIdStr) + '" min="0.5" max="12" step="0.5" value="' + cCredVal + '" title="Credit weight">' +
              '</div>';
          }
        }

        var modalBackdrop = document.createElement('div');
        modalBackdrop.id = 'vibe-gpa-modal-backdrop';
        modalBackdrop.className = 'vibe-gpa-modal-backdrop';
        modalBackdrop.innerHTML =
          '<div class="vibe-gpa-modal-box">' +
            '<div class="vibe-gpa-modal-header">' +
              '<div class="vibe-gpa-modal-title-wrap">' +
                '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>' +
                '<span class="vibe-gpa-modal-title">GPA Calculator Settings</span>' +
              '</div>' +
              '<button type="button" class="vibe-gpa-modal-close" id="vibe-gpa-modal-close" title="Close">×</button>' +
            '</div>' +
            '<div class="vibe-gpa-modal-body">' +
              '<div class="vibe-gpa-settings-row">' +
                '<label>School Lookup</label>' +
                '<div style="flex:1;position:relative;">' +
                  '<input type="text" id="vibe-gpa-school-input" list="vibe-gpa-school-list" placeholder="Search school (e.g. SFU, UBC, UofT, Harvard)..." autocomplete="off" value="' + escapeHtml(schoolSearchVal) + '">' +
                  '<datalist id="vibe-gpa-school-list">' + schoolDatalistHtml + '</datalist>' +
                '</div>' +
              '</div>' +
              '<div class="vibe-gpa-settings-row">' +
                '<label>Scale Preset</label>' +
                '<select id="vibe-gpa-scale-sel">' +
                  scaleOptionsHtml +
                '</select>' +
              '</div>' +
              '<div id="vibe-gpa-custom-editor-wrap" class="vibe-gpa-custom-editor-card" style="' + (scaleKey === 'custom' ? '' : 'display:none;') + '">' +
                '<div class="vibe-gpa-custom-editor-header">' +
                  '<span class="vibe-gpa-editor-title">Custom Grade Thresholds</span>' +
                  '<span class="vibe-gpa-editor-hint">Assign % to letter & GPA points</span>' +
                '</div>' +
                '<div class="vibe-gpa-custom-col-headers">' +
                  '<span>Min %</span><span>Letter</span><span>GPA Points</span><span></span>' +
                '</div>' +
                '<div class="vibe-gpa-custom-editor" id="vibe-gpa-custom-rows-container">' + customRowsHtml + '</div>' +
                '<button type="button" class="vibe-gpa-add-row-btn" id="vibe-gpa-add-custom-row">+ Add Grade Threshold</button>' +
              '</div>' +
              '<div class="vibe-gpa-settings-row">' +
                '<label>Calculation Mode</label>' +
                '<select id="vibe-gpa-mode-sel">' +
                  '<option value="semester"' + (mode === 'semester' ? ' selected' : '') + '>Semester (Current Courses)</option>' +
                  '<option value="cumulative"' + (mode === 'cumulative' ? ' selected' : '') + '>Cumulative (Include Past GPA)</option>' +
                '</select>' +
              '</div>' +
              '<div class="vibe-gpa-settings-row" id="vibe-gpa-cumulative-row" style="' + (mode === 'cumulative' ? 'display:flex !important;' : 'display:none !important;') + '">' +
                '<label>Past GPA</label>' +
                '<input id="vibe-gpa-past-gpa-input" type="number" step="0.01" min="0" max="10" placeholder="e.g. 3.50" value="' + (pastGpa !== null ? pastGpa : '') + '">' +
              '</div>' +
              '<div class="vibe-gpa-settings-row" id="vibe-gpa-credits-row" style="' + (mode === 'cumulative' ? 'display:flex !important;' : 'display:none !important;') + '">' +
                '<label>Past Credits</label>' +
                '<input id="vibe-gpa-past-credits-input" type="number" step="1" min="0" placeholder="e.g. 60" value="' + (pastCredits || '') + '">' +
              '</div>' +
              '<div class="vibe-gpa-settings-row">' +
                '<label>Card Accent</label>' +
                '<div style="display:flex;align-items:center;justify-content:center;gap:10px;flex:1;">' +
                  '<input id="vibe-gpa-color-input" type="color" value="' + colorInputVal + '" style="width:34px;height:28px;border:none;padding:0;background:none;cursor:pointer;border-radius:6px;">' +
                  '<button type="button" id="vibe-gpa-color-reset-btn" class="mini-text-btn" style="background:none;border:none;color:var(--bctext-2);font-size:12px;cursor:pointer;text-decoration:underline;">Reset to theme</button>' +
                '</div>' +
              '</div>' +
              '<div class="vibe-gpa-custom-editor-card">' +
                '<div class="vibe-gpa-custom-editor-header">' +
                  '<span class="vibe-gpa-editor-title">Included Courses</span>' +
                  '<span class="vibe-gpa-editor-hint">Uncheck to exclude from GPA</span>' +
                '</div>' +
                '<div class="vibe-gpa-course-list" id="vibe-gpa-course-list">' + coursesChecklistHtml + '</div>' +
              '</div>' +
            '</div>' +
            '<div class="vibe-gpa-modal-footer">' +
              '<button type="button" class="vibe-gpa-btn-secondary" id="vibe-gpa-modal-cancel">Cancel</button>' +
              '<button type="button" class="vibe-gpa-btn-primary" id="vibe-gpa-settings-save">Save Settings</button>' +
            '</div>' +
          '</div>';
        document.body.appendChild(modalBackdrop);

        // Wire settings button & modal popup
        var settingsBtn = card.querySelector('.vibe-gpa-settings-btn');
        var modalClose = modalBackdrop.querySelector('#vibe-gpa-modal-close');
        var modalCancel = modalBackdrop.querySelector('#vibe-gpa-modal-cancel');
        var schoolInput = modalBackdrop.querySelector('#vibe-gpa-school-input');
        var scaleSel = modalBackdrop.querySelector('#vibe-gpa-scale-sel');
        var customWrap = modalBackdrop.querySelector('#vibe-gpa-custom-editor-wrap');
        var customRowsContainer = modalBackdrop.querySelector('#vibe-gpa-custom-rows-container');
        var addRowBtn = modalBackdrop.querySelector('#vibe-gpa-add-custom-row');
        var modeSel = modalBackdrop.querySelector('#vibe-gpa-mode-sel');
        var cumRow = modalBackdrop.querySelector('#vibe-gpa-cumulative-row');
        var credsRow = modalBackdrop.querySelector('#vibe-gpa-credits-row');
        var colorInput = modalBackdrop.querySelector('#vibe-gpa-color-input');
        var colorResetBtn = modalBackdrop.querySelector('#vibe-gpa-color-reset-btn');
        var saveBtn = modalBackdrop.querySelector('#vibe-gpa-settings-save');
        var colorWasReset = false;

        function openModal() {
          if (modalBackdrop) modalBackdrop.classList.add('vibe-modal-open');
        }
        function closeModal() {
          if (modalBackdrop) modalBackdrop.classList.remove('vibe-modal-open');
        }

        if (settingsBtn) {
          settingsBtn.onclick = function(e) {
            e.preventDefault(); e.stopPropagation();
            openModal();
          };
        }
        if (modalClose) {
          modalClose.onclick = function(e) {
            e.preventDefault(); e.stopPropagation();
            closeModal();
          };
        }
        if (modalCancel) {
          modalCancel.onclick = function(e) {
            e.preventDefault(); e.stopPropagation();
            closeModal();
          };
        }
        if (modalBackdrop) {
          modalBackdrop.onclick = function(e) {
            if (e.target === modalBackdrop) {
              closeModal();
            }
          };
        }

        function populateCustomEditorFromScale(targetScaleKey) {
          if (!customRowsContainer) return;
          var s = GPA_SCALES[targetScaleKey] || GPA_SCALES.sfu;
          if (!s || !Array.isArray(s.breaks)) return;
          var html = '';
          s.breaks.toSorted(function(a, b) { return b.min - a.min; }).forEach(function(b) {
            html += '<div class="vibe-gpa-custom-row">' +
              '<input type="number" class="vibe-scale-min" min="0" max="100" step="0.5" value="' + b.min + '" title="Min %">' +
              '<input type="text" class="vibe-scale-letter" maxlength="3" value="' + escapeHtml(b.letter || '') + '" title="Letter">' +
              '<input type="number" class="vibe-scale-gpa" min="0" max="10" step="0.01" value="' + b.gpa.toFixed(2) + '" title="GPA points">' +
              '<button type="button" class="vibe-gpa-del-btn" title="Remove threshold">×</button>' +
            '</div>';
          });
          customRowsContainer.innerHTML = html;
          wireDelBtns();
        }

        if (schoolInput && scaleSel) {
          function onSchoolSearch() {
            var matchedKey = matchGpaScale(schoolInput.value);
            if (matchedKey) {
              scaleSel.value = matchedKey;
              if (customWrap) customWrap.style.display = 'none';
              populateCustomEditorFromScale(matchedKey);
            }
          }
          schoolInput.addEventListener('input', onSchoolSearch);
          schoolInput.addEventListener('change', onSchoolSearch);
        }

        if (scaleSel && customWrap) {
          scaleSel.onchange = function() {
            if (scaleSel.value === 'custom') {
              customWrap.style.display = '';
            } else {
              customWrap.style.display = 'none';
              var s = GPA_SCALES[scaleSel.value];
              if (s && schoolInput) schoolInput.value = s.name || s.label;
              if (s) populateCustomEditorFromScale(scaleSel.value);
            }
          };
        }

        if (addRowBtn && customRowsContainer) {
          addRowBtn.onclick = function(e) {
            e.preventDefault(); e.stopPropagation();
            var newRow = document.createElement('div');
            newRow.className = 'vibe-gpa-custom-row';
            newRow.innerHTML =
              '<input type="number" class="vibe-scale-min" min="0" max="100" step="0.5" value="50" title="Min %">' +
              '<input type="text" class="vibe-scale-letter" maxlength="3" value="C" title="Letter">' +
              '<input type="number" class="vibe-scale-gpa" min="0" max="10" step="0.01" value="2.00" title="GPA points">' +
              '<button type="button" class="vibe-gpa-del-btn" title="Remove threshold">×</button>';
            customRowsContainer.appendChild(newRow);
            wireDelBtns();
          };
        }

        function wireDelBtns() {
          if (!customRowsContainer) return;
          var delBtns = customRowsContainer.querySelectorAll('.vibe-gpa-del-btn');
          delBtns.forEach(function(btn) {
            btn.onclick = function(e) {
              e.preventDefault(); e.stopPropagation();
              var r = btn.closest('.vibe-gpa-custom-row');
              if (r) r.remove();
            };
          });
        }
        wireDelBtns();

        if (colorResetBtn && colorInput) {
          colorResetBtn.onclick = function(e) {
            e.preventDefault(); e.stopPropagation();
            colorWasReset = true;
            colorInput.value = accentColor;
          };
        }

        if (modeSel && cumRow && credsRow) {
          modeSel.onchange = function() {
            var isCum = modeSel.value === 'cumulative';
            cumRow.style.setProperty('display', isCum ? 'flex' : 'none', 'important');
            credsRow.style.setProperty('display', isCum ? 'flex' : 'none', 'important');
          };
        }

        if (saveBtn) {
          saveBtn.onclick = function(e) {
            e.preventDefault(); e.stopPropagation();
            var newScale = scaleSel ? scaleSel.value : 'standard4';
            var newMode  = modeSel ? modeSel.value : 'semester';
            var pgInput  = modalBackdrop.querySelector('#vibe-gpa-past-gpa-input');
            var pcInput  = modalBackdrop.querySelector('#vibe-gpa-past-credits-input');
            var newPg    = pgInput && pgInput.value.trim() !== '' ? parseFloat(pgInput.value) : null;
            var newPc    = pcInput && pcInput.value.trim() !== '' ? parseFloat(pcInput.value) : 0;

            var toSave = {
              vibe_gpa_scale: newScale,
              vibe_gpa_mode: newMode,
              vibe_gpa_past_gpa: (newPg !== null && isFinite(newPg)) ? newPg : null,
              vibe_gpa_past_credits: isFinite(newPc) ? newPc : 0
            };

            // Parse custom scale rows if user edited custom scale
            if (customRowsContainer) {
              var rows = customRowsContainer.querySelectorAll('.vibe-gpa-custom-row');
              var customArr = [];
              rows.forEach(function(r) {
                var minVal = parseFloat((r.querySelector('.vibe-scale-min') || {}).value);
                var letVal = ((r.querySelector('.vibe-scale-letter') || {}).value || '').trim();
                var gpaVal = parseFloat((r.querySelector('.vibe-scale-gpa') || {}).value);
                if (!isNaN(minVal) && !isNaN(gpaVal)) {
                  customArr.push({ min: minVal, letter: letVal, gpa: gpaVal });
                }
              });
              if (customArr.length > 0) {
                customArr.sort(function(a, b) { return b.min - a.min; });
                toSave.vibe_gpa_custom_scale = customArr;
              }
            }

            if (colorWasReset) {
              toSave.vibe_gpa_bg_color = '';
            } else if (colorInput && colorInput.value) {
              toSave.vibe_gpa_bg_color = colorInput.value;
            }

            var courseCbs = modalBackdrop.querySelectorAll('.vibe-gpa-course-cb');
            var newExcluded = [];
            courseCbs.forEach(function(cb) {
              if (!cb.checked) {
                var cid = cb.getAttribute('data-course-id');
                if (cid) newExcluded.push(cid);
              }
            });
            toSave.vibe_gpa_excluded_courses = newExcluded;

            var creditInputs = modalBackdrop.querySelectorAll('.vibe-gpa-course-credits');
            var newCreditsMap = {};
            creditInputs.forEach(function(inp) {
              var cid = inp.getAttribute('data-course-id');
              var val = parseFloat(inp.value);
              if (cid && !isNaN(val) && val > 0) {
                newCreditsMap[cid] = val;
              }
            });
            toSave.vibe_gpa_course_credits = newCreditsMap;

            safeStorageSet(toSave, function() {
              closeModal();
              cachedCourseScores = null; // force refresh
              renderGpaSchoolCard(presetId);
            });
          };
        }
      });
    });
  }
  // ── End GPA Card ──────────────────────────────────────────────────────────

  function renderUrgentCourseBadges(cards, items, presetId) {
    if (!cards || !cards.length) {
      cards = document.querySelectorAll('.ic-DashboardCard, [data-testid="draggable-card"]');
    }
    if (!cards || !cards.length) return;
    if (!items || !items.length) {
      items = cachedPlannerItems || [];
    }
    presetId = presetId || localStorage.getItem('vibe_cached_preset') || DEFAULT_PRESET_ID;

    var courseUpcomingMap = {};
    var coursePastMap = {};

    // Group items by course
    for (var i = 0; i < (items || []).length; i++) {
      var item = items[i];
      if (!item.dateObj || isNaN(item.dateObj.getTime())) continue;

      var itemCid = item.courseId || (item.href ? (item.href.match(/\/courses\/(\d+)/) || [])[1] : null);
      var cKey = itemCid ? ('c_' + itemCid) : null;
      var codeMatch = (item.course || item.title || '').match(/\b([A-Z]{2,5}\s*\d{3}[A-Z]?)\b/i);
      var codeKey = codeMatch ? ('code_' + codeMatch[1].replace(/\s+/g, '').toUpperCase()) : null;

      var targetKeys = [];
      if (cKey) targetKeys.push(cKey);
      if (codeKey) targetKeys.push(codeKey);

      var isPast = item.isSubmitted || item.isGraded || (item.score !== null && item.score !== undefined) || (item.dateObj.getTime() < Date.now() - 3600 * 1000);

      for (var k = 0; k < targetKeys.length; k++) {
        var tKey = targetKeys[k];
        if (isPast) {
          if (!coursePastMap[tKey]) coursePastMap[tKey] = [];
          coursePastMap[tKey].push(item);
        } else {
          if (!courseUpcomingMap[tKey]) courseUpcomingMap[tKey] = [];
          courseUpcomingMap[tKey].push(item);
        }
      }
    }

    // Sort upcoming ascending by due date
    for (var uKey in courseUpcomingMap) {
      if (courseUpcomingMap.hasOwnProperty(uKey)) {
        courseUpcomingMap[uKey].sort(function(a, b) {
          return a.dateObj.getTime() - b.dateObj.getTime();
        });
      }
    }
    // Sort past descending by due date
    for (var pKey in coursePastMap) {
      if (coursePastMap.hasOwnProperty(pKey)) {
        coursePastMap[pKey].sort(function(a, b) {
          return b.dateObj.getTime() - a.dateObj.getTime();
        });
      }
    }

    // Fetch grades asynchronously to display grade pill on card hero
    fetchCourseGrades(function(scoresData) {
      var scoreMap = {};
      if (Array.isArray(scoresData)) {
        for (var s = 0; s < scoresData.length; s++) {
          var item = scoresData[s];
          if (item && item.score !== null && item.score !== undefined) {
            if (item.id) scoreMap[String(item.id)] = item.score;
            if (item.code) {
              var cleanCode = item.code.replace(/\s+/g, '').toUpperCase();
              scoreMap['code_' + cleanCode] = item.score;
            }
          }
        }
      } else if (scoresData && scoresData.map) {
        scoreMap = scoresData.map;
      }

      for (var c = 0; c < cards.length; c++) {
        var card = cards[c];
        if (card.id === 'vibe-gpa-school-card') continue;
        var hero = card.querySelector('.ic-DashboardCard__header_hero') || card.querySelector('.ic-DashboardCard__header_image') || card.querySelector('.ic-DashboardCard__header');
        if (!hero) continue;

        var link = card.querySelector('a.ic-DashboardCard__link, a[href*="/courses/"]');
        var cid = null;
        if (link) {
          var m = (link.getAttribute('href') || link.href || '').match(/\/courses\/(\d+)/);
          if (m) cid = m[1];
        }

        var text = (
          (card.getAttribute('aria-label') || '') + ' ' +
          (card.querySelector('.ic-DashboardCard__header-title') ? card.querySelector('.ic-DashboardCard__header-title').textContent : '')
        ).trim();
        var codeM = text.match(/\b([A-Z]{2,6}\s*\d{2,4}[A-Z]?)\b/i);
        var codeClean = codeM ? ('code_' + codeM[1].replace(/\s+/g, '').toUpperCase()) : null;

        var rawScore = (cid && scoreMap[String(cid)] !== undefined)
          ? scoreMap[String(cid)]
          : (codeClean && scoreMap[codeClean] !== undefined ? scoreMap[codeClean] : undefined);

        if (rawScore !== undefined && rawScore !== null) {
          var formattedScore = (Math.round(rawScore * 10) / 10) + '%';
          var existingGradeBadge = hero.querySelector('.vibe-card-grade-badge');
          if (!existingGradeBadge) {
            existingGradeBadge = document.createElement('div');
            existingGradeBadge.className = 'vibe-card-grade-badge';
            hero.appendChild(existingGradeBadge);
          }
          existingGradeBadge.textContent = formattedScore;
          existingGradeBadge.title = 'Current Grade: ' + formattedScore;
        }
      }
    });

    for (var c = 0; c < cards.length; c++) {
      var card = cards[c];
      var contentBox = card.querySelector('.ic-DashboardCard__header_content') || card.querySelector('.ic-DashboardCard__header-content');
      if (!contentBox) continue;

      // Remove obsolete ugly badges
      var oldBadges = card.querySelectorAll('.vibe-urgent-badge');
      for (var b = 0; b < oldBadges.length; b++) {
        oldBadges[b].remove();
      }

      var cardCourseId = null;
      var link = card.querySelector('a.ic-DashboardCard__link, a[href*="/courses/"]');
      if (link) {
        var m = (link.getAttribute('href') || link.href || '').match(/\/courses\/(\d+)/);
        if (m) cardCourseId = m[1];
      }
      var cardText = (card.textContent || '').toUpperCase();
      var cardCodeMatch = cardText.match(/\b([A-Z]{2,5}\s*\d{3}[A-Z]?)\b/i);
      var cardCodeKey = cardCodeMatch ? ('code_' + cardCodeMatch[1].replace(/\s+/g, '').toUpperCase()) : null;

      var upList = (cardCourseId && courseUpcomingMap['c_' + cardCourseId]) || (cardCodeKey && courseUpcomingMap[cardCodeKey]) || [];
      var pastList = (cardCourseId && coursePastMap['c_' + cardCourseId]) || (cardCodeKey && coursePastMap[cardCodeKey]) || [];

      // Combine: up to 1-2 past (with strikethrough) and upcoming items
      var displayItems = [];
      if (pastList.length > 0 && upList.length < 3) {
        displayItems.push(Object.assign({}, pastList[0], { isPastDue: true }));
      }
      for (var u = 0; u < upList.length && displayItems.length < 4; u++) {
        displayItems.push(Object.assign({}, upList[u], { isPastDue: false }));
      }

      // Render Course Card Due items list section (matching user reference mockup)
      var existingDueSection = card.querySelector('.vibe-card-due-section');
      if (!existingDueSection) {
        existingDueSection = document.createElement('div');
        existingDueSection.className = 'vibe-card-due-section';
        card.appendChild(existingDueSection);
      }

      if (displayItems.length > 0) {
        var dueHtml = '<div class="vibe-card-due-header">Due</div><div class="vibe-card-due-list">';
        for (var d = 0; d < displayItems.length; d++) {
          var dItem = displayItems[d];
          var dTitle = sanitizeTitle(dItem.title);
          if (/^Opens:\s*/i.test(dTitle)) dTitle = dTitle.replace(/^Opens:\s*/i, '');
          if (dTitle.length > 24) dTitle = dTitle.substring(0, 22) + '…';
          var dParts = getDatePartsInTz(dItem.dateObj);
          var dDateStr = (dParts.month + 1) + '/' + dParts.day;
          var strikeCls = dItem.isPastDue ? ' strike' : '';
          var itemHref = (dItem.href && dItem.href !== '#') ? dItem.href : '';
          var escTitle = (dItem.title || '').replace(/"/g, '&quot;');
          if (itemHref) {
            dueHtml += '<a class="vibe-card-due-row' + strikeCls + '" href="' + escapeHtml(itemHref) + '" title="' + escapeHtml(dItem.title) + '"><span class="vibe-card-due-title' + strikeCls + '">' + escapeHtml(dTitle) + '</span><span class="vibe-card-due-date">' + escapeHtml(dDateStr) + '</span></a>';
          } else {
            dueHtml += '<div class="vibe-card-due-row' + strikeCls + '" title="' + escapeHtml(dItem.title) + '"><span class="vibe-card-due-title' + strikeCls + '">' + escapeHtml(dTitle) + '</span><span class="vibe-card-due-date">' + escapeHtml(dDateStr) + '</span></div>';
          }
        }
        dueHtml += '</div>';
        existingDueSection.innerHTML = dueHtml;

        var dueLinks = existingDueSection.querySelectorAll('a.vibe-card-due-row');
        for (var dl = 0; dl < dueLinks.length; dl++) {
          dueLinks[dl].addEventListener('click', function(e) {
            e.stopPropagation();
          });
        }
      } else {
        existingDueSection.innerHTML =
          '<div class="vibe-card-due-header">Due</div>' +
          '<div class="vibe-card-due-list">' +
            '<div class="vibe-card-due-row"><span class="vibe-card-due-title" style="opacity:0.45;font-size:11px;">No upcoming assignments</span></div>' +
          '</div>';
      }
    }
  }

  // --------------------------------------------------------------------------
  // Duo Sidebar Widget Engine (Upcoming Tasks & Graded Work)
  // --------------------------------------------------------------------------
  var cachedPlannerItems = null;
  var lastPlannerFetchTime = 0;
  var cachedGradedItems = null;
  var lastGradedFetchTime = 0;
  var isRenderingWidget = false;

  function hideNativeTodoList(rightSide) {
    var target = rightSide || document.getElementById('right-side') || document.getElementById('right-side-wrapper');
    if (!target) return;
    var selectors = [
      '.todo-list-wrapper',
      '.to-do-list',
      '.events_list',
      '.todo-list-header',
      '.events_list_header',
      '.recent_feedback',
      '.right-side-list',
      '.ToDoSidebarItem',
      'div[data-testid*="todo"]',
      'div[data-testid*="coming-up"]',
      'section[data-testid*="todo"]',
      'section[data-testid*="coming-up"]'
    ];
    try {
      var els = target.querySelectorAll(selectors.join(', '));
      for (var i = 0; i < els.length; i++) {
        if (!els[i].closest('#vibe-todo-widget') && !els[i].closest('#vibe-graded-widget')) {
          els[i].style.setProperty('display', 'none', 'important');
        }
      }
      var headers = target.querySelectorAll('h2');
      for (var h = 0; h < headers.length; h++) {
        var hText = (headers[h].textContent || '').trim().toLowerCase();
        if (hText === 'to do' || hText === 'coming up' || hText === 'recent feedback') {
          headers[h].style.setProperty('display', 'none', 'important');
        }
      }
    } catch (e) {}
  }

  // Dismiss/Restore feature removed — purge any legacy hidden-task keys silently so nothing stays trapped
  try {
    localStorage.removeItem('vibe_dismissed_tasks_v2');
    localStorage.removeItem('vibe_dismissed_graded_v1');
    localStorage.removeItem('vibe_dismissed_tasks');
    localStorage.removeItem('vibe_dismissed_todo');
    localStorage.removeItem('vibe_dismissed_graded');
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.remove([
        'vibe_dismissed_tasks_v2',
        'vibe_dismissed_graded_v1',
        'vibe_dismissed_tasks',
        'vibe_dismissed_todo',
        'vibe_dismissed_graded'
      ]);
    }
  } catch (e) {}

  function getDismissedTasks() {
    return {};
  }

  function canonicalTaskId(raw) {
    var s = String(raw || '').trim().toLowerCase();
    if (!s) return '';
    if (s.indexOf('planner_') === 0) return 'assignment_' + s.slice(8);
    return s;
  }

  function resolveCanonicalItemKey(itemOrKey, hrefFallback) {
    var href = (itemOrKey && typeof itemOrKey === 'object') ? (itemOrKey.href || itemOrKey.html_url || '') : (hrefFallback || '');
    var rawKey = (itemOrKey && typeof itemOrKey === 'object') ? (itemOrKey.key || itemOrKey.id || '') : (itemOrKey || '');
    var cKey = canonicalTaskId(rawKey);
    if (cKey && (cKey.indexOf('custom_task_') === 0 || cKey.indexOf('assignment_') === 0 || cKey.indexOf('quiz_') === 0 || cKey.indexOf('discussion_topic_') === 0)) {
      return cKey;
    }
    if (href) {
      var m = String(href).match(/\/courses\/\d+\/(assignments|quizzes|discussion_topics)\/(\d+)/i);
      if (m) {
        var t = m[1].toLowerCase();
        var prefix = t === 'assignments' ? 'assignment' : (t === 'quizzes' ? 'quiz' : 'discussion_topic');
        return prefix + '_' + m[2];
      }
    }
    return cKey;
  }

  var TOMBSTONE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
  function getSyncTombstones(storageKey) {
    try {
      var raw = localStorage.getItem(storageKey);
      var obj = raw ? JSON.parse(raw) : {};
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
      var cutoff = Date.now() - TOMBSTONE_TTL_MS;
      var out = {};
      Object.keys(obj).forEach(function(k) {
        var ts = Number(obj[k]);
        if (k && Number.isFinite(ts) && ts > cutoff) out[k] = ts;
      });
      return out;
    } catch (e) { return {}; }
  }
  function saveSyncTombstones(storageKey, map) {
    try { localStorage.setItem(storageKey, JSON.stringify(map || {})); } catch (e) {}
  }

  function getDoneStateV2() {
    try {
      var raw = localStorage.getItem('vibe_done_state_v2');
      var obj = raw ? JSON.parse(raw) : {};
      return (obj && typeof obj === 'object' && !Array.isArray(obj)) ? obj : {};
    } catch (e) { return {}; }
  }
  function setDoneStateEntry(key, isDone, reopenedOpt) {
    var cid = canonicalTaskId(key);
    if (!cid) return;
    var ds = getDoneStateV2();
    var prev = ds[cid];
    var now = Date.now();
    var rev = Math.max(now, prev && Number(prev.rev) ? Number(prev.rev) + 1 : now);
    var entry = { done: !!isDone, rev: rev };
    if (reopenedOpt !== undefined) entry.reopened = !!reopenedOpt;
    ds[cid] = entry;
    try { localStorage.setItem('vibe_done_state_v2', JSON.stringify(ds)); } catch (e) {}
  }

  function pushFullStateNow() {
    if (isSubframe || typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.sendMessage) return;
    try {
      var map = getManuallyCompletedTasks();
      var doneIds = Object.keys(map).map(canonicalTaskId).filter(Boolean);
      var ds = getDoneStateV2();
      doneIds.forEach(function(id) {
        if (!ds[id] || !ds[id].done) ds[id] = { done: true, rev: Date.now() };
      });
      chrome.runtime.sendMessage({
        type: 'VIBE_PUSH_STATE',
        state: {
          schemaVersion: 2,
          doneIds: doneIds,
          doneState: ds,
          notes: getAssignmentNotes(),
          noteTombstones: getSyncTombstones('vibe_note_tombstones_v2'),
          customTasks: getCustomTasks(),
          customTaskTombstones: getSyncTombstones('vibe_custom_task_tombstones_v2')
        }
      }, function() {
        void chrome.runtime.lastError;
      });
    } catch (e) {}
  }

  var debouncedCloudSyncTimer = null;
  function scheduleDebouncedCloudSync(delayMs) {
    if (isSubframe || typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.sendMessage) return;
    // Push lightweight state doc IMMEDIATELY (0ms) so the phone sees checkmarks/restores/notes in ~1-2s!
    pushFullStateNow();
    if (debouncedCloudSyncTimer) clearTimeout(debouncedCloudSyncTimer);
    debouncedCloudSyncTimer = setTimeout(async function() {
      debouncedCloudSyncTimer = null;
      try {
        var payload = await buildCanvasSyncPayload();
        chrome.runtime.sendMessage({ type: 'VIBE_AUTO_SYNC', payload: payload }, function(resp) {
          void chrome.runtime.lastError;
          if (resp && resp.ok) {
            try { localStorage.setItem('vibe_last_phone_autosync', String(Date.now())); } catch (e) {}
          }
        });
      } catch (e) {}
    }, typeof delayMs === 'number' ? delayMs : 600);
  }

  function saveDismissedTask(key, skipSync) {
    if (!key) return;
    try {
      var map = getDismissedTasks();
      map[key] = Date.now();
      localStorage.setItem('vibe_dismissed_tasks_v2', JSON.stringify(map));
      if (!skipSync) scheduleDebouncedCloudSync();
    } catch (e) {}
  }

  function getManuallyCompletedTasks() {
    try {
      var saved = localStorage.getItem('vibe_completed_tasks_v1');
      return saved ? JSON.parse(saved) : {};
    } catch (e) {
      return {};
    }
  }

  function saveManuallyCompletedTask(item) {
    if (!item) return;
    try {
      var map = getManuallyCompletedTasks();
      var k = item.key || ('task_' + (item.plannableId || item.title));
      var origDue = item.dateISO || (item.dateObj ? (typeof item.dateObj.toISOString === 'function' ? item.dateObj.toISOString() : String(item.dateObj)) : null);
      var compEntry = {
        key: k,
        title: item.title,
        course: item.course,
        courseId: item.courseId,
        href: item.href,
        dateObj: origDue,
        dueDateObj: origDue,
        gradedDateObj: null,
        isGraded: false,
        isSubmitted: false,
        isCompleted: true,
        isCustomTask: !!item.isCustomTask,
        customDate: item.customDate || '',
        customTime: item.customTime || '',
        score: null,
        grade: 'Complete',
        points: item.points || null,
        completedAt: Date.now()
      };
      map[k] = compEntry;
      localStorage.setItem('vibe_completed_tasks_v1', JSON.stringify(map));
      setDoneStateEntry(resolveCanonicalItemKey(item), true, false);

      scheduleDebouncedCloudSync();

      lastGradedFetchTime = 0;
      if (Array.isArray(cachedGradedItems)) {
        cachedGradedItems.unshift({
          key: k,
          title: item.title,
          course: item.course,
          courseId: item.courseId,
          href: item.href,
          dateObj: item.dateObj || item.dueDateObj || null,
          dueDateObj: item.dateObj || item.dueDateObj || null,
          gradedDateObj: null,
          isGraded: false,
          isSubmitted: false,
          isCompleted: true,
          score: null,
          grade: 'Complete',
          points: item.points || null
        });
      }
    } catch (e) {}
  }

  function removeManuallyCompletedTask(key, titleFallback, courseIdFallback) {
    if (!key && !titleFallback) return;
    try {
      var map = getManuallyCompletedTasks();
      var normTarget = titleFallback ? normalizeTextKey(titleFallback) : '';
      if (key && map[key]) delete map[key];
      if (key) setDoneStateEntry(key, false);
      if (normTarget) {
        Object.keys(map).forEach(function(k) {
          var entry = map[k];
          if (entry && normalizeTextKey(entry.title) === normTarget) {
            if (!courseIdFallback || !entry.courseId || String(entry.courseId) === String(courseIdFallback)) {
              delete map[k];
              setDoneStateEntry(k, false);
            }
          }
        });
      }
      localStorage.setItem('vibe_completed_tasks_v1', JSON.stringify(map));
      localStorage.removeItem('vibe_cached_graded_v1');
      localStorage.removeItem('vibe_cached_upcoming_v1');
      scheduleDebouncedCloudSync();
      lastGradedFetchTime = 0;
      if (Array.isArray(cachedGradedItems)) {
        cachedGradedItems = cachedGradedItems.filter(function(x) {
          if (!x) return false;
          if (key && x.key === key) return false;
          if (normTarget && normalizeTextKey(x.title) === normTarget && (!courseIdFallback || !x.courseId || String(x.courseId) === String(courseIdFallback)) && !x.isSubmitted && (x.score === null || x.score === undefined)) return false;
          return true;
        });
      }
    } catch (e) {}
  }

  function getDismissedGraded() {
    return {};
  }

  function unDismissTask(key) {
    if (!key) return;
    try {
      var map = getDismissedTasks();
      delete map[key];
      localStorage.setItem('vibe_dismissed_tasks_v2', JSON.stringify(map));
      scheduleDebouncedCloudSync();
    } catch (e) {}
  }

  function unDismissGraded(key) {
    if (!key) return;
    try {
      var map = getDismissedGraded();
      delete map[key];
      localStorage.setItem('vibe_dismissed_graded_v1', JSON.stringify(map));
    } catch (e) {}
  }

  var pendingRestoreFlights = {};
  var pendingRestoreClearTimer = null;
  var isRestoringAll = false;
  var cachedNicknames = null;

  function scheduleClearPendingFlights() {
    if (pendingRestoreClearTimer) clearTimeout(pendingRestoreClearTimer);
    pendingRestoreClearTimer = setTimeout(function() {
      pendingRestoreFlights = {};
      pendingRestoreClearTimer = null;
    }, 900);
  }

  function flipOpenSpaceBelow(destRow, shiftPx, delayMs) {
    if (!destRow || !shiftPx || typeof HTMLElement.prototype.animate !== 'function') return;
    var listRoot = destRow.closest('#vibe-graded-card-list, #vibe-todo-card-list');
    if (!listRoot) return;
    var rootRect = listRoot.getBoundingClientRect();
    var allNodes = listRoot.querySelectorAll('.vibe-minimal-row, .vibe-minimal-day-section');
    var destTop = destRow.getBoundingClientRect().top;
    var shifted = 0;
    for (var i = 0; i < allNodes.length && shifted < 10; i++) {
      var n = allNodes[i];
      if (n === destRow || n.contains(destRow)) continue;
      // If a section is strictly below destRow's section, shift the section itself instead of individual rows
      if (n.classList.contains('vibe-minimal-row') && n.closest('.vibe-minimal-day-section') !== destRow.closest('.vibe-minimal-day-section')) {
        continue;
      }
      var nr = n.getBoundingClientRect();
      if (nr.top > destTop + 2 && nr.top < rootRect.bottom + shiftPx) {
        n.animate([
          { transform: 'translate3d(0, ' + (-shiftPx) + 'px, 0)' },
          { transform: 'translate3d(0, 0, 0)' }
        ], {
          duration: 300,
          delay: delayMs || 0,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)'
        });
        shifted++;
      }
    }
  }

  function flyRowBetweenLists(fromRect, destRow, ghostHtml, delayMs) {
    if (!destRow || typeof destRow.getBoundingClientRect !== 'function') return;
    var prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !fromRect || !fromRect.width || !fromRect.height || typeof HTMLElement.prototype.animate !== 'function') {
      destRow.style.removeProperty('opacity');
      return;
    }
    var delay = delayMs || 0;
    // Measure final destination geometry ONCE (zero layout reflow during animation!)
    var toRect = destRow.getBoundingClientRect();
    if (!toRect || !toRect.width || !toRect.height) {
      destRow.style.removeProperty('opacity');
      return;
    }

    // If destination row is scrolled out of its list viewport, fade in gently instead of flying off-card
    var listBox = destRow.closest('#vibe-todo-card-list, #vibe-graded-card-list');
    if (listBox) {
      var boxRect = listBox.getBoundingClientRect();
      if (toRect.bottom < boxRect.top - 12 || toRect.top > boxRect.bottom + 12) {
        destRow.style.removeProperty('opacity');
        destRow.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' });
        return;
      }
    }

    // Remove any previous in-flight ghost for the same row key so rapid toggles never stack dupes
    var flyKey = destRow.getAttribute('data-key') || '';
    if (flyKey) {
      var oldGhosts = document.querySelectorAll('.vibe-fly-ghost[data-fly-key="' + CSS.escape(flyKey) + '"]');
      for (var og = 0; og < oldGhosts.length; og++) {
        if (oldGhosts[og].parentNode) oldGhosts[og].remove();
      }
    }

    // Hide real row until the flying ghost settles down into it
    destRow.style.setProperty('opacity', '0', 'important');
    // GPU-only FLIP: smoothly part rows below destRow to open up the slot
    flipOpenSpaceBelow(destRow, Math.round(toRect.height + 6), delay);

    var ghost = document.createElement('div');
    ghost.className = 'vibe-fly-ghost';
    if (flyKey) ghost.setAttribute('data-fly-key', flyKey);
    ghost.innerHTML = ghostHtml || destRow.innerHTML;
    ghost.style.left = fromRect.left + 'px';
    ghost.style.top = fromRect.top + 'px';
    ghost.style.width = fromRect.width + 'px';
    ghost.style.height = fromRect.height + 'px';
    document.body.appendChild(ghost);

    var dx = toRect.left - fromRect.left;
    var dy = toRect.top - fromRect.top;
    var scaleX = toRect.width / Math.max(1, fromRect.width);
    var liftScaleX = (1.035 * (0.5 + 0.5 * scaleX)).toFixed(3);
    var settleScaleX = (0.992 * scaleX).toFixed(3);

    var landed = false;
    var failsafeTimer = null;
    function finishLanding() {
      if (landed) return;
      landed = true;
      if (failsafeTimer) {
        clearTimeout(failsafeTimer);
        failsafeTimer = null;
      }
      if (destRow) destRow.style.removeProperty('opacity');
      if (ghost && ghost.parentNode) ghost.remove();
    }

    // 4-stage tactile physics: pick up -> glide arc -> cushion put-down -> rest
    var anim = ghost.animate([
      { transform: 'translate3d(0px, 0px, 0) scale(1)', opacity: 0.98, offset: 0 },
      { transform: 'translate3d(' + (dx * 0.18).toFixed(1) + 'px, ' + (dy * 0.18 - 6).toFixed(1) + 'px, 0) scale(' + liftScaleX + ', 1.035)', opacity: 1, offset: 0.18 },
      { transform: 'translate3d(' + (dx * 0.96).toFixed(1) + 'px, ' + (dy * 0.96 - 3).toFixed(1) + 'px, 0) scale(' + (1.02 * scaleX).toFixed(3) + ', 1.02)', opacity: 1, offset: 0.74 },
      { transform: 'translate3d(' + dx.toFixed(1) + 'px, ' + (dy + 1.5).toFixed(1) + 'px, 0) scale(' + settleScaleX + ', 0.988)', opacity: 1, offset: 0.89 },
      { transform: 'translate3d(' + dx.toFixed(1) + 'px, ' + dy.toFixed(1) + 'px, 0) scale(' + scaleX.toFixed(3) + ', 1)', opacity: 1, offset: 1 }
    ], {
      duration: 420,
      delay: delay,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      fill: 'forwards'
    });
    anim.onfinish = finishLanding;
    anim.oncancel = finishLanding;
    // Hard failsafe so throttled background tabs or rapid re-renders never leave a stuck ghost
    failsafeTimer = setTimeout(finishLanding, 420 + delay + 140);
  }

  function restoreAllDismissedItems(presetId) {
    if (isRestoringAll) return;
    isRestoringAll = true;
    setTimeout(function() { isRestoringAll = false; }, 550);
    // Capture source rects of manually completed items in Completed so they fly diagonally back to Tasks immediately!
    pendingRestoreFlights = {};
    scheduleClearPendingFlights();
    var manualMap = {};
    var manualList = [];
    try {
      manualMap = getManuallyCompletedTasks() || {};
      var gradListEl = document.getElementById('vibe-graded-card-list');
      if (gradListEl) {
        var gRows = gradListEl.querySelectorAll('.vibe-minimal-row[data-key]');
        var staggerIdx = 0;
        for (var i = 0; i < gRows.length; i++) {
          var gr = gRows[i];
          var gk = gr.getAttribute('data-key');
          if (gk && (manualMap[gk] || gr.querySelector('.vibe-check-manual'))) {
            var r = gr.getBoundingClientRect();
            if (r.width > 0 && r.height > 0) {
              var flightInfo = { rect: r, html: gr.innerHTML, delay: Math.min(staggerIdx * 40, 200) };
              pendingRestoreFlights[gk] = flightInfo;
              var tEl = gr.querySelector('.vibe-minimal-title');
              var normT = normalizeTextKey(tEl ? tEl.textContent : '');
              if (normT) pendingRestoreFlights['title:' + normT] = flightInfo;
              staggerIdx++;
            }
          }
        }
      }
      for (var mk in manualMap) {
        if (manualMap.hasOwnProperty(mk) && manualMap[mk]) {
          var mi = Object.assign({}, manualMap[mk]);
          mi.key = mi.key || mk;
          mi.isCompleted = false;
          mi.isGraded = false;
          mi.isReopened = true;
          if (mi.dateObj) mi.dateObj = parseItemDate(mi.dateObj);
          if (mi.dueDateObj) mi.dueDateObj = parseItemDate(mi.dueDateObj);
          manualList.push(mi);
        }
      }
      pendingCompletedAnimations = [];
      localStorage.removeItem('vibe_dismissed_tasks_v2');
      localStorage.removeItem('vibe_dismissed_graded_v1');
      localStorage.removeItem('vibe_completed_tasks_v1');
      localStorage.removeItem('vibe_cloud_done_ids');
      localStorage.removeItem('vibe_dismissed_tasks');
      localStorage.removeItem('vibe_dismissed_todo');
      localStorage.removeItem('vibe_dismissed_graded');
      localStorage.removeItem('vibe_cached_upcoming_v1');
      localStorage.removeItem('vibe_cached_graded_v1');
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({
          vibe_dismissed_tasks_v2: {},
          vibe_dismissed_graded_v1: {},
          vibe_completed_tasks_v1: {},
          vibe_dismissed_tasks: [],
          vibe_dismissed_todo: {},
          vibe_dismissed_graded: {}
        });
      }
      try {
        var clearedDs = getDoneStateV2();
        var nowRev = Date.now();
        // Mark EVERY previously completed key (local OR synced from phone) as undone with a fresh rev
        Object.keys(clearedDs).forEach(function(ck) {
          if (clearedDs[ck] && clearedDs[ck].done) {
            var nextRev = Math.max(nowRev, (Number(clearedDs[ck].rev) || 0) + 1);
            clearedDs[ck] = { done: false, reopened: false, rev: nextRev };
          }
        });
        Object.keys(manualMap).forEach(function(mk) {
          var cid = resolveCanonicalItemKey(manualMap[mk] || mk);
          if (cid) {
            var prevR = clearedDs[cid] ? (Number(clearedDs[cid].rev) || 0) : 0;
            clearedDs[cid] = { done: false, reopened: false, rev: Math.max(nowRev, prevR + 1) };
          }
        });
        localStorage.setItem('vibe_done_state_v2', JSON.stringify(clearedDs));
        if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
          chrome.runtime.sendMessage({ type: 'VIBE_PUSH_STATE', state: { schemaVersion: 2, doneIds: [], doneState: clearedDs } }, function() {
            void chrome.runtime.lastError;
          });
        }
      } catch (e) {}
      scheduleDebouncedCloudSync(400);
    } catch (e) {}

    // Instant (<5ms) in-memory restore so flights fire on frame 1 without waiting for network!
    var pid = presetId || DEFAULT_PRESET_ID;
    var manualNormSet = {};
    for (var m = 0; m < manualList.length; m++) {
      var mn = normalizeTextKey(manualList[m].title);
      if (mn) manualNormSet[mn] = true;
    }
    var nextGraded = Array.isArray(cachedGradedItems)
      ? cachedGradedItems.filter(function(it) {
          if (!it) return false;
          if (it.isCompleted) return false;
          if (manualMap[it.key]) return false;
          var itNorm = normalizeTextKey(it.title);
          if (itNorm && manualNormSet[itNorm] && !it.isSubmitted && (it.score === null || it.score === undefined)) return false;
          return true;
        })
      : [];
    var basePlanner = Array.isArray(cachedPlannerItems) ? cachedPlannerItems.slice() : [];
    var existingKeys = {};
    var existingTitles = {};
    for (var bp = 0; bp < basePlanner.length; bp++) {
      if (basePlanner[bp]) {
        if (basePlanner[bp].key) existingKeys[basePlanner[bp].key] = true;
        var bNorm = normalizeTextKey(basePlanner[bp].title);
        if (bNorm) existingTitles[bNorm] = true;
      }
    }
    for (var rIdx = 0; rIdx < manualList.length; rIdx++) {
      var ml = manualList[rIdx];
      if (!ml || ml.isCustomTask) continue;
      var mlNorm = normalizeTextKey(ml.title);
      if ((ml.key && existingKeys[ml.key]) || (mlNorm && existingTitles[mlNorm])) continue;
      if (ml.key) existingKeys[ml.key] = true;
      if (mlNorm) existingTitles[mlNorm] = true;
      basePlanner.push(ml);
    }
    cachedGradedItems = nextGraded;
    cachedPlannerItems = basePlanner;

    var duoContainer = document.getElementById('vibe-side-duo');
    if (duoContainer) {
      var domNow = harvestNativeTodoAndEvents();
      var mergedNow = mergeUpcomingItems(basePlanner, domNow, nextGraded);
      renderReformattedWidget(duoContainer, mergedNow, nextGraded, pid);
      persistSidebarCache(basePlanner, nextGraded);
    }

    // Only refresh from Canvas API if local planner cache was empty (prevents duplicate flash mid-restore)
    if (!basePlanner.length) {
      setTimeout(function() {
        lastPlannerFetchTime = 0;
        lastGradedFetchTime = 0;
        initTodoReformatter(pid);
      }, 600);
    }
  }

  var undoToastTimeout = null;

  function showUndoToast(item, type, presetId) {
    var oldToast = document.getElementById('vibe-undo-toast');
    if (oldToast) oldToast.remove();
    if (undoToastTimeout) clearTimeout(undoToastTimeout);

    var toast = document.createElement('div');
    toast.id = 'vibe-undo-toast';
    toast.className = 'vibe-undo-toast';
    toast.style.cssText = 'position: fixed !important; bottom: 28px !important; right: 32px !important; z-index: 2147483647 !important; background-color: var(--bcbackground-1, #1C2028) !important; color: var(--bctext-0, #FFFFFF) !important; border: 1px solid var(--bcborders, rgba(255, 255, 255, 0.12)) !important; border-radius: 10px !important; padding: 10px 14px 12px 14px !important; display: flex !important; align-items: center !important; gap: 12px !important; box-shadow: 0 8px 28px rgba(0, 0, 0, 0.32), 0 2px 8px rgba(0, 0, 0, 0.18) !important; font-size: 12px !important; font-weight: 500 !important; opacity: 0; transform: translateY(16px) scale(0.96); transition: transform 0.24s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.22s ease !important; overflow: hidden !important; pointer-events: none;';

    var labelText = (type === 'graded') ? 'Grade hidden' : 'Task marked Complete';

    toast.innerHTML =
      '<div class="vibe-undo-content" style="display: flex !important; align-items: center !important; gap: 7px !important; color: var(--bctext-0, #FFFFFF) !important;">' +
        '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="stroke: var(--bclinks, #0A84FF) !important;"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>' +
        '<span>' + labelText + '</span>' +
      '</div>' +
      '<button id="vibe-undo-action-btn" class="vibe-undo-btn" type="button" style="background: var(--bclinks, #0A84FF) !important; color: #FFFFFF !important; border: none !important; border-radius: 6px !important; padding: 4px 10px !important; font-size: 11px !important; font-weight: 700 !important; cursor: pointer !important;">Undo</button>' +
      '<div class="vibe-undo-progress"><div class="vibe-undo-progress-bar"></div></div>';

    document.body.appendChild(toast);

    requestAnimationFrame(function() {
      toast.classList.add('vibe-undo-visible');
      toast.style.opacity = '1';
      toast.style.pointerEvents = 'auto';
      if (typeof toast.animate === 'function' && !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) {
        toast.animate([
          { opacity: 0, transform: 'translate3d(0, 18px, 0) scale(0.95)' },
          { opacity: 1, transform: 'translate3d(0, -2px, 0) scale(1.015)', offset: 0.72 },
          { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' }
        ], {
          duration: 300,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          fill: 'forwards'
        });
      } else {
        toast.style.transform = 'translateY(0) scale(1)';
      }
    });

    var actionBtn = toast.querySelector('#vibe-undo-action-btn');
    if (actionBtn) {
      actionBtn.addEventListener('click', function(e) {
        e.preventDefault();
        e.stopPropagation();
        if (type === 'graded') {
          unDismissGraded(item.key);
        } else {
          removeManuallyCompletedTask(item.key, item.title, item.courseId);
          if (item.isReopened) {
            addReopenedCompletedTask(item);
          }
          if (Array.isArray(cachedPlannerItems) && !item.isCustomTask) {
            var alreadyInPlanner = cachedPlannerItems.some(function(p) { return p && p.key === item.key; });
            if (!alreadyInPlanner) {
              cachedPlannerItems.push(Object.assign({}, item, { isCompleted: false, isReopened: true }));
            }
          }
          if (Array.isArray(pendingCompletedAnimations)) {
            pendingCompletedAnimations = pendingCompletedAnimations.filter(function(p) { return p && p.key !== item.key; });
          }
          lastPlannerFetchTime = 0;
          lastGradedFetchTime = 0;
        }
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(16px) scale(0.96)';
        setTimeout(function() { if (toast.parentNode) toast.remove(); }, 200);
        if (undoToastTimeout) clearTimeout(undoToastTimeout);
        var glEl = document.getElementById('vibe-graded-card-list');
        var tlEl = document.getElementById('vibe-todo-card-list');
        if (glEl) glEl.removeAttribute('data-vibe-sig');
        if (tlEl) tlEl.removeAttribute('data-vibe-sig');
        initTodoReformatter(presetId || DEFAULT_PRESET_ID);
      });
    }

    undoToastTimeout = setTimeout(function() {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(16px) scale(0.96)';
      setTimeout(function() { if (toast.parentNode) toast.remove(); }, 260);
    }, 5000);
  }

  function parseItemDate(dateVal) {
    if (!dateVal) return null;
    if (dateVal instanceof Date) return isNaN(dateVal.getTime()) ? null : dateVal;
    var str = String(dateVal).trim();
    // Guard bare YYYY-MM-DD against JS UTC midnight shift (e.g. "2026-12-16" becoming Dec 15 4pm in GMT-8)
    var ymdOnly = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (ymdOnly) {
      return new Date(parseInt(ymdOnly[1], 10), parseInt(ymdOnly[2], 10) - 1, parseInt(ymdOnly[3], 10), 23, 59, 0);
    }
    // Only trust native Date() when input includes a 4-digit year (V8 parses yearless "Apr 20" as year 2001!)
    if (/\b\d{4}\b/.test(str)) {
      var d = new Date(str);
      if (!isNaN(d.getTime())) return d;
    }

    var now = new Date();

    if (/today/i.test(str)) {
      var timeMatch = str.match(/(\d{1,2}):(\d{2})\s*(am|pm)?/i);
      if (timeMatch) {
        var hrs = parseInt(timeMatch[1], 10);
        var mins = parseInt(timeMatch[2], 10);
        var ampm = (timeMatch[3] || '').toLowerCase();
        if (ampm === 'pm' && hrs < 12) hrs += 12;
        if (ampm === 'am' && hrs === 12) hrs = 0;
        return new Date(now.getFullYear(), now.getMonth(), now.getDate(), hrs, mins);
      }
      return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59);
    }

    if (/tomorrow/i.test(str)) {
      var tmMatch = str.match(/(\d{1,2}):(\d{2})\s*(am|pm)?/i);
      var tmHrs = 23, tmMins = 59;
      if (tmMatch) {
        tmHrs = parseInt(tmMatch[1], 10);
        tmMins = parseInt(tmMatch[2], 10);
        var tmAmpm = (tmMatch[3] || '').toLowerCase();
        if (tmAmpm === 'pm' && tmHrs < 12) tmHrs += 12;
        if (tmAmpm === 'am' && tmHrs === 12) tmHrs = 0;
      }
      var tmDate = new Date(now);
      tmDate.setDate(tmDate.getDate() + 1);
      tmDate.setHours(tmHrs, tmMins, 0, 0);
      return tmDate;
    }

    var monthNames = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
    var parts = str.match(/([a-z]{3,})\s+(\d{1,2})(?:,?\s*(\d{4}))?(?:\s+at\s+(\d{1,2}):(\d{2})\s*(am|pm)?)?/i);
    if (parts) {
      var mIdx = monthNames.indexOf(parts[1].toLowerCase().slice(0, 3));
      if (mIdx !== -1) {
        var day = parseInt(parts[2], 10);
        var explicitYear = parts[3] ? parseInt(parts[3], 10) : null;
        var h = 23, m = 59;
        if (parts[4] && parts[5]) {
          h = parseInt(parts[4], 10);
          m = parseInt(parts[5], 10);
          var ap = (parts[6] || '').toLowerCase();
          if (ap === 'pm' && h < 12) h += 12;
          if (ap === 'am' && h === 12) h = 0;
        }
        var yr = explicitYear || now.getFullYear();
        var candidate = new Date(yr, mIdx, day, h, m);
        // Handle Dec->Jan and Jan->Dec year boundaries when Canvas omits the year
        if (!explicitYear) {
          if ((now.getTime() - candidate.getTime()) > 180 * 86400000) {
            candidate = new Date(yr + 1, mIdx, day, h, m);
          } else if ((candidate.getTime() - now.getTime()) > 180 * 86400000) {
            candidate = new Date(yr - 1, mIdx, day, h, m);
          }
        }
        return candidate;
      }
    }
    return null;
  }

  function formatDayGroupHeader(dateObj, isCompletedGroup) {
    var nowParts = getDatePartsInTz(new Date());
    var targetParts = getDatePartsInTz(dateObj);
    var todayStart = Date.UTC(nowParts.year, nowParts.month, nowParts.day);
    var targetStart = Date.UTC(targetParts.year, targetParts.month, targetParts.day);
    var diffDays = Math.round((targetStart - todayStart) / (1000 * 60 * 60 * 24));

    var monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    var shortDay = targetParts.weekday;
    var monthName = monthNames[targetParts.month];
    var dayNum = targetParts.day;

    if (diffDays === 0) {
      return { label: 'Today · ' + monthName + ' ' + dayNum, isToday: true, isTomorrow: false };
    }
    if (diffDays === 1) {
      return { label: 'Tomorrow · ' + monthName + ' ' + dayNum, isToday: false, isTomorrow: true };
    }
    if (diffDays === -1) {
      return { label: 'Yesterday · ' + monthName + ' ' + dayNum, isToday: false, isTomorrow: false };
    }
    if (diffDays < -1) {
      if (isCompletedGroup) {
        return { label: shortDay + ', ' + monthName + ' ' + dayNum, isToday: false, isTomorrow: false };
      }
      return { label: 'Past Due · ' + monthName + ' ' + dayNum, isToday: false, isTomorrow: false, isPast: true };
    }
    return { label: shortDay + ', ' + monthName + ' ' + dayNum, isToday: false, isTomorrow: false };
  }

  function sanitizeTitle(str) {
    if (!str) return '';
    return str
      .replace(/^[\s\u{1F300}-\u{1F9FF}\u{2600}-\u{27BF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}🔒🔓📋📝📢📅💬⏳🎓✨]+/u, '')
      .replace(/^(Opens:\s*)+/i, 'Opens: ')
      .replace(/\s+[A-Z]{2,5}\s*\d{3}[A-Z]?(?:\s+[A-Z0-9]+)?\s+\d+(?:\.\d+)?\s+out\s+of\s+\d+(?:\.\d+)?/i, '')
      .replace(/\s+\d+(?:\.\d+)?\s+out\s+of\s+\d+(?:\.\d+)?/i, '')
      .trim();
  }

  function getActiveCourseId() {
    var m = (location.pathname || '').match(/\/courses\/(\d+)/);
    return m ? m[1] : null;
  }

  function formatCardTime(dateObj, item) {
    if (item.type === 'announcement') {
      return 'Notice';
    }
    var now = new Date();
    if (item.isOpenCard) {
      if (!dateObj) return 'Opens Soon';
      return 'Opens · ' + formatTimeInTz(dateObj);
    }
    if (item.unlockDateObj && item.unlockDateObj.getTime() > now.getTime()) {
      var mNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      var up = getDatePartsInTz(item.unlockDateObj);
      return 'Opens ' + mNames[up.month] + ' ' + up.day;
    }

    if (!dateObj) return item.dateStr || 'Upcoming';
    return formatTimeInTz(dateObj);
  }

  function fetchPlannerItems(daysAhead, callback) {
    var now = new Date();
    if (cachedPlannerItems && (Date.now() - lastPlannerFetchTime < 45000)) {
      if (callback) callback(cachedPlannerItems);
      return;
    }

    var start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
    var end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (daysAhead || 15), 23, 59, 59, 999);

    var url = '/api/v1/planner/items?start_date=' + encodeURIComponent(start.toISOString()) + '&end_date=' + encodeURIComponent(end.toISOString()) + '&per_page=100';

    fetch(url, { credentials: 'same-origin', headers: { 'Accept': 'application/json' } })
      .then(function(resp) {
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        return resp.json();
      })
      .then(function(data) {
        if (!Array.isArray(data)) throw new Error('Planner items not array');

        var parsed = [];
        var dismissedMap = getDismissedTasks();
        var completedMap = getManuallyCompletedTasks();

        for (var i = 0; i < data.length; i++) {
          var item = data[i];
          var plannable = item.plannable || {};

          if (item.submissions && (item.submissions.submitted || item.submissions.workflow_state === 'graded' || item.submissions.excused)) {
            continue;
          }

          var pType = item.plannable_type || 'assignment';
          var pId = item.plannable_id || plannable.id || i;
          var title = (plannable.title || item.title || 'Task').replace(/\s+/g, ' ').trim();
          var course = item.context_name || item.course_title || '';
          var href = item.html_url || plannable.html_url || '#';
          var dateISO = item.plannable_date || plannable.due_at || plannable.todo_date || plannable.posted_at || null;
          var dateObj = parseItemDate(dateISO);
          var unlockISO = plannable.unlock_at || null;
          var unlockObj = parseItemDate(unlockISO);

          var itemKey = (pType + '_' + pId).toLowerCase();
          if (dismissedMap[itemKey] || completedMap[itemKey]) continue;

          var itemType = 'assignment';
          if (pType === 'announcement' || /announcement/i.test(pType) || /announcement/i.test(title)) {
            itemType = 'announcement';
          } else if (pType === 'quiz' || /quiz|exam|test/i.test(title)) {
            itemType = 'quiz';
          } else if (pType === 'calendar_event' || pType === 'event') {
            itemType = 'event';
          } else if (pType === 'discussion_topic' || pType === 'discussion') {
            itemType = 'discussion';
          }

          var cm = (href || '').match(/\/courses\/(\d+)/);
          var cid = item.course_id || (item.context_type === 'Course' ? item.context_id : null) || (plannable ? plannable.course_id : null) || (cm ? cm[1] : null);

          parsed.push({
            key: itemKey,
            plannableType: pType,
            plannableId: pId,
            courseId: cid ? String(cid) : null,
            type: itemType,
            title: title,
            course: course,
            href: href,
            dateISO: dateISO,
            dateObj: dateObj,
            unlockDateISO: unlockISO,
            unlockDateObj: unlockObj,
            points: plannable.points_possible !== undefined ? plannable.points_possible : null,
            nativeDismissBtn: null
          });
        }

        // Parallel enrich unlock_at dates for assignments & quizzes
        var assignList = parsed.filter(function(x) {
          return (x.plannableType === 'assignment' || x.plannableType === 'quiz') && x.href && !x.unlockDateObj;
        }).slice(0, 18);

        var runBoundedEnrich = function(items, limit) {
          var idx = 0;
          var worker = function() {
            if (idx >= items.length) return Promise.resolve();
            var item = items[idx++];
            var match = item.href.match(/\/courses\/(\d+)\/assignments\/(\d+)/);
            if (!match) return worker();
            return fetch('/api/v1/courses/' + match[1] + '/assignments/' + match[2], { credentials: 'same-origin', headers: { 'Accept': 'application/json' } })
              .then(function(r) { return r.ok ? r.json() : null; })
              .then(function(d) {
                if (d && d.unlock_at) {
                  item.unlockDateISO = d.unlock_at;
                  item.unlockDateObj = parseItemDate(d.unlock_at);
                }
              })
              .catch(function() {})
              .then(worker);
          };
          var pool = [];
          var count = Math.min(limit, items.length);
          for (var w = 0; w < count; w++) pool.push(worker());
          return Promise.all(pool);
        };

        cachedPlannerItems = parsed;
        lastPlannerFetchTime = Date.now();
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
          var serializable = parsed.map(function(p) {
            return {
              id: p.plannableId || p.id,
              key: p.key,
              type: p.type,
              plannableType: p.plannableType,
              title: p.title,
              course: p.course,
              courseId: p.courseId || null,
              href: p.href,
              points: p.points,
              dateISO: (p.dateObj && !isNaN(new Date(p.dateObj).getTime())) ? new Date(p.dateObj).toISOString() : (p.dateISO || null)
            };
          });
          chrome.storage.local.set({ vibe_cached_tasks: serializable }, function() { void chrome.runtime.lastError; });
        }
        renderUrgentCourseBadges(document.querySelectorAll('.ic-DashboardCard, [data-testid="draggable-card"]'), parsed);
        if (callback) callback(parsed);

        if (assignList.length > 0) {
          runBoundedEnrich(assignList, 6).then(function() {
            var finalItems = [];
            for (var k = 0; k < parsed.length; k++) {
              var orig = parsed[k];
              finalItems.push(orig);

              if (orig.unlockDateObj && orig.unlockDateObj.getTime() > now.getTime()) {
                var unlockKey = 'open_' + orig.key;
                if (!dismissedMap[unlockKey]) {
                  finalItems.push({
                    key: unlockKey,
                    plannableType: 'event',
                    plannableId: 'open_' + orig.plannableId,
                    courseId: orig.courseId,
                    type: orig.type === 'quiz' ? 'quiz' : 'event',
                    title: 'Opens: ' + sanitizeTitle(orig.title),
                    course: orig.course,
                    href: orig.href,
                    dateISO: orig.unlockDateISO,
                    dateObj: orig.unlockDateObj,
                    unlockDateISO: null,
                    unlockDateObj: null,
                    isOpenCard: true,
                    points: orig.points,
                    nativeDismissBtn: null
                  });
                }
              }
            }
            cachedPlannerItems = finalItems;
            renderUrgentCourseBadges(document.querySelectorAll('.ic-DashboardCard, [data-testid="draggable-card"]'), finalItems);
            var upList = document.querySelector('#vibe-todo-card-list');
            if (upList) {
              safeStorageGet(['course_nicknames', 'active_preset'], function(res) {
                var nicknames = (res && res.course_nicknames) || {};
                var activePid = (res && res.active_preset) || DEFAULT_PRESET_ID;
                var domItems = harvestNativeTodoAndEvents();
                var merged = mergeUpcomingItems(finalItems, domItems, cachedGradedItems || []);
                populateGroupedCards(upList, merged, activePid, nicknames);
              });
            }
          });
        }
      })
      .catch(function() {
        var fallbackItems = harvestNativeTodoAndEvents();
        if (callback) callback(fallbackItems);
      });
  }

  function harvestNativeTodoAndEvents() {
    var items = [];
    var seenKeys = {};
    var dismissedMap = getDismissedTasks();
    var completedMap = getManuallyCompletedTasks();

    var todoNodes = document.querySelectorAll(
      '#right-side .to-do-list li, ' +
      '#right-side .todo-list-item, ' +
      '#right-side .todo, ' +
      '.to-do-list li, ' +
      'div[data-testid^="todo-item-"], ' +
      '.ToDoSidebarItem'
    );

    for (var i = 0; i < todoNodes.length; i++) {
      var node = todoNodes[i];
      if (node.closest('#vibe-side-duo') || node.closest('#vibe-todo-widget') || node.closest('#vibe-graded-widget')) continue;

      var link = node.querySelector('a.todo-item-link') || node.querySelector('a[href*="/courses/"]') || node.querySelector('a');
      var href = link ? link.getAttribute('href') : '#';

      var title = '';
      var titleEl = node.querySelector('.title, .header, h3, h4') || link;
      if (titleEl) title = titleEl.textContent.replace(/\s+/g, ' ').trim();
      if (!title && link) title = (link.getAttribute('title') || link.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim();

      var course = '';
      var courseEl = node.querySelector('.sub-title, .todo-details, .context, em, small');
      if (courseEl) course = courseEl.textContent.replace(/\s+/g, ' ').trim();

      var dateStr = '';
      var dateEl = node.querySelector('.date, .event-details-timestring, time');
      if (dateEl) dateStr = dateEl.textContent.trim();

      var dismissBtn = node.querySelector('a.disable_item_link, .delete-item, button.close, [title*="Ignore" i], [aria-label*="Ignore" i], button[data-testid$="-close"], a[role="button"]');

      var key = ('dom_' + title + '|' + course).toLowerCase().replace(/\s+/g, '_');
      if (seenKeys[key] || dismissedMap[key] || completedMap[key] || !title) continue;
      seenKeys[key] = true;

      var isAnnouncement = node.querySelector('.icon-announcement, [class*="announcement"]') || /announcement|welcome|crowdmark/i.test(title);
      var isInbox = window.location.href.indexOf('/conversations') !== -1;
      var isQuiz = /quiz|exam|test/i.test(title);
      var type = isAnnouncement ? 'announcement' : (isQuiz ? 'quiz' : 'assignment');

      var todoCm = (href || '').match(/\/courses\/(\d+)/);
      var todoCid = todoCm ? todoCm[1] : null;

      items.push({
        key: key,
        plannableType: type,
        plannableId: null,
        courseId: todoCid ? String(todoCid) : null,
        title: title || 'Task',
        course: course,
        dateStr: dateStr,
        dateObj: parseItemDate(dateStr),
        href: href,
        type: type,
        points: null,
        nativeDismissBtn: dismissBtn
      });
    }

    var eventNodes = document.querySelectorAll('#right-side .events_list li, #right-side .event, .events_list li');
    for (var j = 0; j < eventNodes.length; j++) {
      var evNode = eventNodes[j];
      if (evNode.closest('#vibe-side-duo') || evNode.closest('#vibe-todo-widget') || evNode.closest('#vibe-graded-widget')) continue;

      var evLink = evNode.querySelector('a[href*="/courses/"]') || evNode.querySelector('a');
      var evHref = evLink ? evLink.getAttribute('href') : '#';

      var evTitle = (evLink ? evLink.textContent : evNode.textContent).replace(/\s+/g, ' ').trim();
      var evCourse = '';
      var evCourseEl = evNode.querySelector('.context, .event-details, em, small');
      if (evCourseEl) evCourse = evCourseEl.textContent.replace(/\s+/g, ' ').trim();

      var evDate = '';
      var evDateEl = evNode.querySelector('.event-details-timestring, .date, time');
      if (evDateEl) evDate = evDateEl.textContent.trim();

      var evDismiss = evNode.querySelector('a.disable_item_link, button.close, [title*="Ignore" i]');

      var evKey = ('dom_' + evTitle + '|' + evCourse).toLowerCase().replace(/\s+/g, '_');
      if (seenKeys[evKey] || dismissedMap[evKey] || !evTitle) continue;
      seenKeys[evKey] = true;

      var evCm = (evHref || '').match(/\/courses\/(\d+)/);
      var evCid = evCm ? evCm[1] : null;

      items.push({
        key: evKey,
        plannableType: 'calendar_event',
        plannableId: null,
        courseId: evCid ? String(evCid) : null,
        title: evTitle || 'Event',
        course: evCourse,
        dateStr: evDate,
        dateObj: parseItemDate(evDate),
        href: evHref,
        type: 'event',
        points: null,
        nativeDismissBtn: evDismiss
      });
    }

    return items;
  }

  function normalizeTextKey(s) {
    return (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  function getEntityIdentifier(href) {
    if (!href) return null;
    var m = href.match(/\/(assignments|quizzes|discussion_topics|calendar_events)\/(\d+)/);
    return m ? m[1] + '_' + m[2] : null;
  }

  function getReopenedCompletedTasks() {
    try {
      var raw = localStorage.getItem('vibe_reopened_completed_v1');
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) { return []; }
  }
  function addReopenedCompletedTask(item, skipCloudPush) {
    if (!item) return;
    try {
      var list = getReopenedCompletedTasks();
      var nTitle = normalizeTextKey(item.title);
      var ent = getEntityIdentifier(item.href);
      var canonId = resolveCanonicalItemKey(item);
      var now = Date.now();
      list = list.filter(function(x) {
        if (!x) return false;
        if (item.key && x.key === item.key) return false;
        if (canonId && resolveCanonicalItemKey(x) === canonId) return false;
        if (ent && getEntityIdentifier(x.href) === ent) return false;
        if (nTitle && normalizeTextKey(x.title) === nTitle) return false;
        return true;
      });
      list.push({
        key: item.key || ('reopened_' + now),
        id: canonId || item.id || item.key,
        title: item.title || 'Task',
        course: item.course || 'COURSE',
        courseId: item.courseId || null,
        type: item.type || 'assignment',
        href: item.href || '#',
        reopenedAt: now,
        dateIso: (item.dueDateObj && !isNaN(item.dueDateObj.getTime())) ? item.dueDateObj.toISOString() : ((item.dateObj && !isNaN(item.dateObj.getTime())) ? item.dateObj.toISOString() : new Date().toISOString()),
        dateStr: item.dateStr || ''
      });
      localStorage.setItem('vibe_reopened_completed_v1', JSON.stringify(list));
      if (!skipCloudPush && canonId) {
        setDoneStateEntry(canonId, false, true);
        scheduleDebouncedCloudSync(500);
      }
    } catch (e) {}
  }
  function removeReopenedCompletedTask(key, title, href, skipCloudPush) {
    try {
      var list = getReopenedCompletedTasks();
      var nTitle = normalizeTextKey(title);
      var ent = getEntityIdentifier(href);
      var canonId = resolveCanonicalItemKey(key, href);
      var hadMatch = false;
      var next = list.filter(function(x) {
        if (!x) return false;
        var matched = (key && x.key === key)
          || (canonId && resolveCanonicalItemKey(x) === canonId)
          || (ent && getEntityIdentifier(x.href) === ent)
          || (nTitle && normalizeTextKey(x.title) === nTitle);
        if (matched) { hadMatch = true; return false; }
        return true;
      });
      localStorage.setItem('vibe_reopened_completed_v1', JSON.stringify(next));
      if (hadMatch && !skipCloudPush && canonId) {
        setDoneStateEntry(canonId, true, false);
        scheduleDebouncedCloudSync(500);
      }
    } catch (e) {}
  }

  function mergeUpcomingItems(plannerItems, domItems, gradedItems) {
    var merged = [];
    var seenKeys = {};
    var seenEntities = {};
    var seenNormTitles = {};

    var reopenedList = getReopenedCompletedTasks();
    // Auto-graduate reopened items if Canvas graded them AFTER the user reopened them,
    // and clean up duplicate manual "Complete" rows once Canvas has an actual grade/submission.
    if (Array.isArray(gradedItems) && gradedItems.length > 0) {
      var gradedByEnt = {};
      var gradedByScoped = {};
      for (var gg = 0; gg < gradedItems.length; gg++) {
        var gi = gradedItems[gg];
        if (!gi || gi.isCompleted) continue;
        var gHasScore = (gi.score !== null && gi.score !== undefined) || (gi.grade && gi.grade !== 'Complete');
        var gMs = (gi.gradedDateObj && !isNaN(gi.gradedDateObj.getTime())) ? gi.gradedDateObj.getTime() : 0;
        var gEnt0 = getEntityIdentifier(gi.href);
        var gSc0 = scopedTitleKey(gi);
        if (gEnt0) gradedByEnt[gEnt0] = { hasScore: gHasScore, gradedMs: gMs };
        if (gSc0) gradedByScoped[gSc0] = { hasScore: gHasScore, gradedMs: gMs };
      }
      var filteredReopened = reopenedList.filter(function(rIt) {
        if (!rIt) return false;
        var rAt = Number(rIt.reopenedAt) || 0;
        if (!rAt) return true;
        var matchG = gradedByEnt[getEntityIdentifier(rIt.href)] || gradedByScoped[scopedTitleKey(rIt)];
        if (matchG && matchG.hasScore && matchG.gradedMs > rAt) return false;
        return true;
      });
      if (filteredReopened.length !== reopenedList.length) {
        reopenedList = filteredReopened;
        try { localStorage.setItem('vibe_reopened_completed_v1', JSON.stringify(reopenedList)); } catch (e) {}
      }
      var mcCleanup = getManuallyCompletedTasks() || {};
      var mcChanged = false;
      Object.keys(mcCleanup).forEach(function(mcK) {
        var mcV = mcCleanup[mcK];
        if (!mcV || mcV.isCustomTask) return;
        var matchG2 = gradedByEnt[getEntityIdentifier(mcV.href)] || gradedByScoped[scopedTitleKey(mcV)];
        if (matchG2 && matchG2.hasScore) {
          delete mcCleanup[mcK];
          mcChanged = true;
        }
      });
      if (mcChanged) {
        try { localStorage.setItem('vibe_completed_tasks_v1', JSON.stringify(mcCleanup)); } catch (e) {}
      }
    }
    var reopenedEntities = {};
    var reopenedNormTitles = {};
    for (var r = 0; r < reopenedList.length; r++) {
      var rIt = reopenedList[r];
      if (!rIt) continue;
      var rEnt = getEntityIdentifier(rIt.href);
      if (rEnt) reopenedEntities[rEnt] = true;
      var rNorm = normalizeTextKey(rIt.title);
      if (rNorm) reopenedNormTitles[rNorm] = true;
    }

    var completedKeys = {};
    var completedEntities = {};
    var completedNormTitles = {};
    if (Array.isArray(gradedItems)) {
      for (var g = 0; g < gradedItems.length; g++) {
        var gItem = gradedItems[g];
        if (!gItem) continue;
        var gEnt = getEntityIdentifier(gItem.href);
        var gNorm = scopedTitleKey(gItem);
        var gRawNorm = normalizeTextKey(gItem.title);
        if ((gEnt && reopenedEntities[gEnt]) || (gRawNorm && reopenedNormTitles[gRawNorm])) continue;
        if (gItem.key) completedKeys[gItem.key] = true;
        if (gEnt) completedEntities[gEnt] = true;
        if (gNorm) completedNormTitles[gNorm] = true;
      }
    }
    // Also exclude cloud-synced done IDs (in case an item was checked off on phone before metadata arrived)
    try {
      var rawCloudDone = localStorage.getItem('vibe_cloud_done_ids');
      if (rawCloudDone) {
        var cloudArr = JSON.parse(rawCloudDone);
        if (Array.isArray(cloudArr)) {
          for (var cd = 0; cd < cloudArr.length; cd++) {
            var cKey = canonicalTaskId(cloudArr[cd]);
            if (cKey) completedKeys[cKey] = true;
          }
        }
      }
    } catch (e) {}

    // Also exclude manually completed items (scoped by course so "Quiz 1" in Course A never hides "Quiz 1" in Course B)
    var manualCompletedMap = getManuallyCompletedTasks() || {};
    for (var mcKey in manualCompletedMap) {
      if (!manualCompletedMap.hasOwnProperty(mcKey) || !manualCompletedMap[mcKey]) continue;
      var mcItem = manualCompletedMap[mcKey];
      completedKeys[mcKey] = true;
      if (mcItem.key) completedKeys[mcItem.key] = true;
      var mcEnt = getEntityIdentifier(mcItem.href);
      if (mcEnt) completedEntities[mcEnt] = true;
      var mcNorm = scopedTitleKey(mcItem);
      if (mcNorm) completedNormTitles[mcNorm] = true;
    }

    for (var i = 0; i < plannerItems.length; i++) {
      var item = plannerItems[i];
      if (!item) continue;
      var entityId = getEntityIdentifier(item.href);
      var normT = scopedTitleKey(item);

      // Exclude if already in completed/graded/manual-completed items or already added
      if (item.key && (completedKeys[item.key] || seenKeys[item.key])) continue;
      if (entityId && (completedEntities[entityId] || seenEntities[entityId])) continue;
      if (normT && (completedNormTitles[normT] || seenNormTitles[normT])) continue;

      if (item.key) seenKeys[item.key] = true;
      if (entityId) seenEntities[entityId] = true;
      if (normT) seenNormTitles[normT] = true;

      merged.push(item);
    }

    for (var j = 0; j < domItems.length; j++) {
      var dItem = domItems[j];
      if (!dItem) continue;
      if (dItem.key && (seenKeys[dItem.key] || completedKeys[dItem.key])) continue;
      var dEntityId = getEntityIdentifier(dItem.href);
      if (dEntityId && (seenEntities[dEntityId] || completedEntities[dEntityId])) {
        continue;
      }

      var dNormT = scopedTitleKey(dItem);
      if (dNormT && (seenNormTitles[dNormT] || completedNormTitles[dNormT])) {
        continue;
      }

      if (dItem.key) seenKeys[dItem.key] = true;
      if (dEntityId) seenEntities[dEntityId] = true;
      if (dNormT) seenNormTitles[dNormT] = true;
      merged.push(dItem);
    }

    var customTasks = getCustomTasks();
    var dismissedMap = getDismissedTasks();
    for (var ctIdx = 0; ctIdx < customTasks.length; ctIdx++) {
      var ct = customTasks[ctIdx];
      if (!ct || !ct.title || !ct.key || dismissedMap[ct.key] || completedKeys[ct.key] || seenKeys[ct.key]) continue;
      // Custom tasks have unique keys (custom_task_<ts>) — never drop them by title match
      // so users can create multiple custom tasks with the same title on different dates.
      seenKeys[ct.key] = true;
      var ctDate = parseCustomTaskDate(ct.date, ct.time);
      var ctDateLabel = formatCustomTaskLabel(ctDate, ct.date, ct.time);
      merged.push({
        key: ct.key,
        id: ct.key,
        title: ct.title,
        course: ct.course || 'Personal',
        courseId: ct.courseId || null,
        type: 'assignment',
        href: ct.courseId ? ('/courses/' + ct.courseId) : '#',
        dateObj: ctDate,
        dueDateObj: ctDate,
        dateStr: ctDateLabel,
        customDate: ct.date || '',
        customTime: ct.time || '12:00',
        isCustomTask: true
      });
    }

    // Re-inject any Canvas completed/graded tasks the user explicitly moved back to Tasks
    for (var ri = 0; ri < reopenedList.length; ri++) {
      var rItem = reopenedList[ri];
      if (!rItem || !rItem.title || dismissedMap[rItem.key] || completedKeys[rItem.key] || seenKeys[rItem.key]) continue;
      var rE = getEntityIdentifier(rItem.href);
      var rN = scopedTitleKey(rItem);
      if ((rE && (seenEntities[rE] || completedEntities[rE])) || (rN && (seenNormTitles[rN] || completedNormTitles[rN]))) continue;
      if (rItem.key) seenKeys[rItem.key] = true;
      if (rE) seenEntities[rE] = true;
      if (rN) seenNormTitles[rN] = true;
      var rD = rItem.dateIso ? new Date(rItem.dateIso) : new Date();
      merged.push({
        key: rItem.key,
        id: rItem.id || rItem.key,
        title: rItem.title,
        course: rItem.course || 'COURSE',
        courseId: rItem.courseId || null,
        type: rItem.type || 'assignment',
        href: rItem.href || '#',
        dateObj: rD,
        dueDateObj: rD,
        dateStr: rItem.dateStr || '',
        isReopened: true
      });
    }

    merged.sort(function(a, b) {
      var timeA = a.dateObj ? a.dateObj.getTime() : 9999999999999;
      var timeB = b.dateObj ? b.dateObj.getTime() : 9999999999999;
      return timeA - timeB;
    });

    return merged;
  }

  var DEFAULT_COURSE_NICKNAMES = {};

  function formatCourseCodeDisplay(rawText, href, courseId, nicknames) {
    var cId = courseId ? String(courseId) : '';
    if (!cId && href) {
      var m = String(href).match(/\/courses\/(\d+)/);
      if (m) cId = m[1];
    }
    var txt = (rawText || '').trim();
    if ((!txt || txt.toUpperCase() === 'COURSE') && cId) {
      try {
        var nameByIdMap = JSON.parse(localStorage.getItem('vibe_course_names_by_id') || '{}');
        if (nameByIdMap && nameByIdMap[cId]) {
          txt = String(nameByIdMap[cId]).trim();
        }
      } catch (e) {}
    }

    // 1. FIRST PRIORITY: User custom nicknames from storage or card edits!
    if (nicknames) {
      if (cId && nicknames['c_' + cId]) return nicknames['c_' + cId];
      if (cId && nicknames['id_' + cId]) return nicknames['id_' + cId];
      if (cId && nicknames['code_' + cId]) return nicknames['code_' + cId];

      var codeMatchUser = txt.match(/\b([A-Z]{2,6}(?:-[A-Z]{2,4})?\s*\d{2,4}[A-Z]?)\b/i);
      if (codeMatchUser) {
        var cleanCodeUser = codeMatchUser[1].replace(/\s+/g, '').toUpperCase();
        if (nicknames['code_' + cleanCodeUser]) return nicknames['code_' + cleanCodeUser];
      }
    }

    // 2. Automatic Course Code Extraction (e.g. "MATH 251", "CO-OP 101", "CS 101", "BIOL 111")
    var codeMatch = txt.match(/\b([A-Z]{2,6}(?:-[A-Z]{2,4})?\s*\d{2,4}[A-Z]?)\b/i);
    if (codeMatch) {
      return codeMatch[1].toUpperCase();
    }

    // 3. Fallback: Clean readable course name (truncated if long)
    if (txt && txt !== 'COURSE' && txt.length <= 25) return txt;
    return txt ? txt.substring(0, 22) + '...' : 'Course';
  }

  
  function groupGradedItemsByDay(items) {
    var groups = [];
    var groupMap = {};
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      var d = item.dueDateObj || item.gradedDateObj || item.submittedDateObj || item.dateObj;
      if (!d || isNaN(d.getTime())) {
        var noDateKey = 'earlier-completed';
        if (!groupMap[noDateKey]) {
          var noDateGroup = {
            key: noDateKey,
            header: { label: 'Completed', isToday: false, isTomorrow: false },
            items: [],
            timestamp: 0
          };
          groupMap[noDateKey] = noDateGroup;
          groups.push(noDateGroup);
        }
        groupMap[noDateKey].items.push(item);
        continue;
      }
      var dp = getDatePartsInTz(d);
      var y = dp.year;
      var m = ('0' + (dp.month + 1)).slice(-2);
      var dayNum = ('0' + dp.day).slice(-2);
      var groupKey = y + '-' + m + '-' + dayNum;
      var headerInfo = formatDayGroupHeader(d, true);

      if (!groupMap[groupKey]) {
        var dayMidnight = Date.UTC(dp.year, dp.month, dp.day);
        var newGroup = {
          key: groupKey,
          header: headerInfo,
          items: [],
          timestamp: dayMidnight
        };
        groupMap[groupKey] = newGroup;
        groups.push(newGroup);
      }
      groupMap[groupKey].items.push(item);
    }
    // Sort groups descending: most recent due date first (Today, Yesterday, earlier...)
    groups.sort(function(a, b) { return b.timestamp - a.timestamp; });

    // Sort items within each day group by due date/time descending
    for (var g = 0; g < groups.length; g++) {
      groups[g].items.sort(function(a, b) {
        var tA = (a.dueDateObj || a.gradedDateObj || a.submittedDateObj || a.dateObj) ? (a.dueDateObj || a.gradedDateObj || a.submittedDateObj || a.dateObj).getTime() : 0;
        var tB = (b.dueDateObj || b.gradedDateObj || b.submittedDateObj || b.dateObj) ? (b.dueDateObj || b.gradedDateObj || b.submittedDateObj || b.dateObj).getTime() : 0;
        return tB - tA;
      });
    }

    return groups;
  }

  function groupItemsByDay(items) {
    var groups = [];
    var groupMap = {};
    var nowParts = getDatePartsInTz(new Date());
    var todayKey = nowParts.year + '-' + ('0' + (nowParts.month + 1)).slice(-2) + '-' + ('0' + nowParts.day).slice(-2);

    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      var d = item.dueDateObj || item.dateObj;

      if (!d || isNaN(d.getTime())) {
        continue;
      }

      var dp = getDatePartsInTz(d);
      var y = dp.year;
      var m = ('0' + (dp.month + 1)).slice(-2);
      var dayNum = ('0' + dp.day).slice(-2);
      var groupKey = y + '-' + m + '-' + dayNum;
      if (groupKey < todayKey && !item.isCustomTask && !item.isReopened) {
        continue;
      }
      var headerInfo = formatDayGroupHeader(d);

      if (!groupMap[groupKey]) {
        var newGroup = {
          key: groupKey,
          header: headerInfo,
          items: []
        };
        groupMap[groupKey] = newGroup;
        groups.push(newGroup);
      }

      groupMap[groupKey].items.push(item);
    }

    return groups;
  }

  function parseScoreAndGrade(sub) {
    var score = null;
    var grade = null;
    var isGraded = false;
    var isSubmitted = false;

    if (!sub) return { score: null, grade: null, isGraded: false, isSubmitted: false };

    if (sub.score !== undefined && sub.score !== null && String(sub.score).trim() !== '' && isFinite(Number(sub.score))) score = Number(sub.score);
    else if (sub.entered_score !== undefined && sub.entered_score !== null && String(sub.entered_score).trim() !== '' && isFinite(Number(sub.entered_score))) score = Number(sub.entered_score);
    else if (sub.grade !== undefined && sub.grade !== null && /^\s*-?\d+(?:\.\d+)?\s*$/.test(String(sub.grade))) score = parseFloat(sub.grade);

    if (sub.grade !== undefined && sub.grade !== null && String(sub.grade).trim() !== '') grade = String(sub.grade).trim();
    else if (sub.entered_grade !== undefined && sub.entered_grade !== null && String(sub.entered_grade).trim() !== '') grade = String(sub.entered_grade).trim();

    if (sub.workflow_state === 'graded' || score !== null || grade !== null) {
      isGraded = true;
    }
    if (sub.submitted || sub.submitted_at || sub.workflow_state === 'submitted' || sub.workflow_state === 'graded') {
      isSubmitted = true;
    }

    return { score: score, grade: grade, isGraded: isGraded, isSubmitted: isSubmitted };
  }

  function fetchGradedAndSubmittedItems(presetId, callback) {
    if (typeof presetId === 'function') {
      callback = presetId;
      presetId = DEFAULT_PRESET_ID;
    }
    presetId = presetId || DEFAULT_PRESET_ID;
    var now = new Date();

    if (cachedGradedItems && (Date.now() - lastGradedFetchTime < 35000)) {
      if (callback) callback(cachedGradedItems);
      return;
    }

    var activeCid = getActiveCourseId();
    var parsedList = [];
    var seenKeys = {};

    function addParsedItem(item) {
      if (!item || !item.title) return;
      var entityId = getEntityIdentifier(item.href);
      var key = entityId || (normalizeTextKey(item.title) + '_' + (item.courseId || ''));
      if (item.points !== undefined && item.points !== null) {
        item.points_possible = item.points;
        item.maxScore = item.points;
      }
      if (seenKeys[key]) {
        var existing = seenKeys[key];
        if ((existing.score === null || existing.score === undefined) && item.score !== null && item.score !== undefined) {
          existing.score = item.score;
        }
        if (!existing.grade && item.grade) existing.grade = item.grade;
        if ((existing.points === null || existing.points === undefined || existing.points === 0) && item.points !== null && item.points !== undefined && item.points > 0) {
          existing.points = item.points;
          existing.points_possible = item.points;
          existing.maxScore = item.points;
        }
        if (!existing.course && item.course) existing.course = item.course;
        if (!existing.courseId && item.courseId) existing.courseId = item.courseId;
        if ((!existing.title || existing.title === 'Feedback' || existing.title === 'Assignment') && item.title && item.title !== 'Feedback' && item.title !== 'Assignment') {
          existing.title = item.title;
        }
        if (item.dueDateObj && (!existing.dueDateObj || existing.isDummyDate)) {
          existing.dueDateObj = item.dueDateObj;
          existing.isDummyDate = false;
        }
        if (item.gradedDateObj && (!existing.gradedDateObj || existing.isDummyDate)) {
          existing.gradedDateObj = item.gradedDateObj;
        }
        if (item.submittedDateObj && (!existing.submittedDateObj || existing.isDummyDate)) {
          existing.submittedDateObj = item.submittedDateObj;
        }
        if (existing.dueDateObj) {
          existing.dateObj = existing.dueDateObj;
        } else if (item.dateObj && (!existing.dateObj || existing.isDummyDate)) {
          existing.dateObj = item.dateObj;
        }
        if (!existing.isGraded && item.isGraded) existing.isGraded = true;
        if (!existing.isSubmitted && item.isSubmitted) existing.isSubmitted = true;
        if (item.isCompleted && !existing.isCompleted) existing.isCompleted = true;
        return;
      }
      seenKeys[key] = item;
      parsedList.push(item);
    }

    // 1. If currently inside a course page, fetch course assignments & submissions directly
    var courseFetchPromise = Promise.resolve();
    if (activeCid) {
      courseFetchPromise = fetch('/api/v1/courses/' + activeCid + '/assignments?include[]=submission&order_by=due_at&per_page=100', {
        credentials: 'same-origin',
        headers: { 'Accept': 'application/json' }
      })
      .then(function(r) { return r.ok ? r.json() : []; })
      .then(function(assignments) {
        if (Array.isArray(assignments)) {
          for (var i = 0; i < assignments.length; i++) {
            var a = assignments[i];
            var sub = a.submission;
            if (!sub) continue;

            var parsedSG = parseScoreAndGrade(sub, a.points_possible);
            if (!parsedSG.isGraded && !parsedSG.isSubmitted && sub.workflow_state !== 'pending_review') continue;

            var title = (a.name || a.title || 'Assignment').trim();
            var href = a.html_url || ('/courses/' + activeCid + '/assignments/' + a.id);
            var dueISO = a.due_at || null;
            var subISO = sub.graded_at || sub.submitted_at || null;
            var dueObj = parseItemDate(dueISO);
            var gradObj = parseItemDate(sub.graded_at);
            var submObj = parseItemDate(sub.submitted_at);

            addParsedItem({
              title: title,
              course: '',
              courseId: String(activeCid),
              href: href,
              dateObj: dueObj || gradObj || submObj || null,
              dueDateObj: dueObj,
              gradedDateObj: gradObj || submObj || null,
              submittedDateObj: submObj,
              isGraded: parsedSG.isGraded,
              isSubmitted: parsedSG.isSubmitted,
              score: parsedSG.score,
              grade: parsedSG.grade,
              points: (a.points_possible !== undefined && a.points_possible !== null) ? a.points_possible : sub.points_possible
            });
          }
        }
      })
      .catch(function() {});
    }

    // 2. Fetch Activity Stream (includes all recent submissions & grade posts)
    var streamFetchPromise = fetch('/api/v1/users/self/activity_stream?per_page=100', {
      credentials: 'same-origin',
      headers: { 'Accept': 'application/json' }
    })
    .then(function(r) { return r.ok ? r.json() : []; })
    .then(function(activities) {
      if (Array.isArray(activities)) {
        for (var k = 0; k < activities.length; k++) {
          var act = activities[k];
          if (act.type !== 'Submission' && !act.grade && !act.score && !act.assignment) continue;

          var actSG = parseScoreAndGrade(act);
          if (!actSG.isGraded && !actSG.isSubmitted) continue;

          var aTitle = ((act.assignment && act.assignment.title) || act.title || 'Assignment').trim();
          var aHref = act.html_url || (act.assignment && act.assignment.html_url) || '#';
          var aCourse = act.context_name || act.course_title || '';
          var actCid = act.course_id || (act.context_type === 'Course' ? act.context_id : null);

          var actPoints = act.points_possible !== undefined ? act.points_possible : (act.assignment ? act.assignment.points_possible : null);
          var actDue = (act.assignment && act.assignment.due_at) || act.due_at || null;
          var actGraded = act.graded_at || null;
          var actSubmitted = act.submitted_at || null;
          var dueObj = parseItemDate(actDue);
          var gradObj = parseItemDate(actGraded || actSubmitted);

          addParsedItem({
            title: aTitle,
            course: aCourse,
            courseId: actCid ? String(actCid) : null,
            href: aHref,
            dateObj: dueObj || gradObj || null,
            dueDateObj: dueObj,
            gradedDateObj: gradObj,
            submittedDateObj: parseItemDate(actSubmitted),
            isGraded: actSG.isGraded,
            isSubmitted: actSG.isSubmitted,
            score: actSG.score,
            grade: actSG.grade,
            points: actPoints
          });
        }
      }
    })
    .catch(function() {});

    // 3. Fetch Planner Items over 90-day past window
    var start90 = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 90, 0, 0, 0);
    var endNow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 23, 59, 59, 999);
    var plannerHistoryUrl = '/api/v1/planner/items?start_date=' + encodeURIComponent(start90.toISOString()) + '&end_date=' + encodeURIComponent(endNow.toISOString()) + '&per_page=100';

    var plannerFetchPromise = fetch(plannerHistoryUrl, {
      credentials: 'same-origin',
      headers: { 'Accept': 'application/json' }
    })
    .then(function(r) { return r.ok ? r.json() : []; })
    .then(function(data) {
      if (Array.isArray(data)) {
        for (var i = 0; i < data.length; i++) {
          var item = data[i];
          var rawSub = item.submissions;
          var sub = {};
          if (Array.isArray(rawSub) && rawSub.length > 0) sub = rawSub[0] || {};
          else if (typeof rawSub === 'object' && rawSub !== null) sub = rawSub;
          else if (rawSub === true) sub = { submitted: true };
          if (item.submission && typeof item.submission === 'object') Object.assign(sub, item.submission);

          var plannable = item.plannable || {};
          var isCompleted = !!(item.planner_override && item.planner_override.marked_complete);
          var parsedSG = parseScoreAndGrade(sub, plannable.points_possible);

          if (!parsedSG.isGraded && !parsedSG.isSubmitted && !isCompleted) continue;

          var title = (plannable.title || item.title || 'Assignment').replace(/\s+/g, ' ').trim();
          var course = (item.context_name || item.course_title || '').replace(/\s+/g, ' ').trim();
          var href = item.html_url || plannable.html_url || '#';
          var dueISO = plannable.due_at || item.plannable_date || null;
          var dueObj = parseItemDate(dueISO);
          var gradObj = parseItemDate(sub && sub.graded_at);
          var submObj = parseItemDate(sub && sub.submitted_at);

          var gCm = (href || '').match(/\/courses\/(\d+)/);
          var gCid = item.course_id || (item.context_type === 'Course' ? item.context_id : null) || (plannable ? plannable.course_id : null) || (gCm ? gCm[1] : null);

          addParsedItem({
            title: title,
            course: course,
            courseId: gCid ? String(gCid) : null,
            href: href,
            dateObj: dueObj || gradObj || submObj || null,
            dueDateObj: dueObj,
            gradedDateObj: gradObj || submObj || null,
            submittedDateObj: submObj,
            isGraded: parsedSG.isGraded,
            isSubmitted: parsedSG.isSubmitted,
            score: parsedSG.score,
            grade: parsedSG.grade,
            points: (plannable.points_possible !== undefined && plannable.points_possible !== null) ? plannable.points_possible : ((sub && sub.points_possible !== undefined) ? sub.points_possible : null)
          });
        }
      }
    })
    .catch(function() {});

    Promise.all([courseFetchPromise, streamFetchPromise, plannerFetchPromise]).then(function() {
      // 4. Harvest DOM Feedback from Native Sidebar as fallback (NEVER use new Date())
      var domFeedbackNodes = document.querySelectorAll('#right-side .recent_feedback li, .recent_feedback li');
      for (var f = 0; f < domFeedbackNodes.length; f++) {
        var fNode = domFeedbackNodes[f];
        var fLink = fNode.querySelector('a') || fNode;
        var fHref = fLink ? fLink.getAttribute('href') : '#';
        var fTitle = (fLink ? fLink.textContent : fNode.textContent).trim();
        var fScoreMatch = (fNode.textContent || '').match(/(\d+(?:\.\d+)?)\s*(?:\/\s*(\d+(?:\.\d+)?))?\s*(?:pts|points|%)/i);
        var fScore = fScoreMatch ? parseFloat(fScoreMatch[1]) : null;
        var fPts = (fScoreMatch && fScoreMatch[2]) ? parseFloat(fScoreMatch[2]) : null;

        var fCm = (fHref || '').match(/\/courses\/(\d+)/);
        var fCid = fCm ? fCm[1] : null;

        var fDateStr = null;
        var fTimeEl = fNode.querySelector('time[datetime]');
        if (fTimeEl) fDateStr = fTimeEl.getAttribute('datetime');
        if (!fDateStr) {
          var tipEl = fNode.querySelector('.tooltip_text, .screenreader-only');
          var tipText = tipEl ? tipEl.textContent : fNode.textContent;
          var dateMatch = (tipText || '').match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2}(?:\s*,\s*\d{4})?(?:\s+at\s+\d{1,2}:\d{2}\s*(?:am|pm)?)?/i);
          if (dateMatch) fDateStr = dateMatch[0];
        }
        var fDateObj = parseItemDate(fDateStr);

        addParsedItem({
          title: fTitle || 'Feedback',
          course: '',
          courseId: fCid ? String(fCid) : null,
          href: fHref,
          dateObj: fDateObj,
          dueDateObj: fDateObj,
          gradedDateObj: fDateObj,
          isDummyDate: !fDateObj,
          isGraded: true,
          isSubmitted: true,
          score: fScore,
          grade: null,
          points: fPts
        });
      }

      var completedMap = getManuallyCompletedTasks();
      for (var compKey in completedMap) {
        if (completedMap.hasOwnProperty(compKey)) {
          var cItem = completedMap[compKey];
          var cDueObj = parseItemDate(cItem.dueDateObj || cItem.dateObj);
          var cGradObj = parseItemDate(cItem.gradedDateObj);
          addParsedItem({
            title: cItem.title,
            course: cItem.course,
            courseId: cItem.courseId,
            href: cItem.href,
            dateObj: cDueObj || cGradObj || null,
            dueDateObj: cDueObj,
            gradedDateObj: cGradObj,
            isGraded: false,
            isSubmitted: false,
            isCompleted: true,
            score: null,
            grade: 'Complete',
            points: cItem.points
          });
        }
      }

      parsedList.sort(function(a, b) {
        var timeA = (a.dueDateObj || a.gradedDateObj || a.submittedDateObj || a.dateObj) ? (a.dueDateObj || a.gradedDateObj || a.submittedDateObj || a.dateObj).getTime() : 0;
        var timeB = (b.dueDateObj || b.gradedDateObj || b.submittedDateObj || b.dateObj) ? (b.dueDateObj || b.gradedDateObj || b.submittedDateObj || b.dateObj).getTime() : 0;
        return timeB - timeA;
      });

      cachedGradedItems = parsedList;
      lastGradedFetchTime = Date.now();
      if (callback) callback(parsedList);

      // Background enrich items where due date, score, or points is missing (assignments & quizzes)
      var enrichTasks = parsedList
        .filter(function(x) {
          var needsDate = (!x.dueDateObj || x.isDummyDate);
          var needsScore = (x.score === null || x.points === null || x.points === undefined);
          return (needsDate || needsScore) && x.href && (x.href.indexOf('/assignments/') !== -1 || x.href.indexOf('/quizzes/') !== -1);
        })
        .map(function(item) {
          var assignMatch = item.href.match(/\/courses\/(\d+)\/assignments\/(\d+)/);
          if (assignMatch) {
            return fetch('/api/v1/courses/' + assignMatch[1] + '/assignments/' + assignMatch[2] + '/submissions/self?include[]=assignment', { credentials: 'same-origin', headers: { 'Accept': 'application/json' } })
              .then(function(r) { return r.ok ? r.json() : null; })
              .then(function(subData) {
                if (subData) {
                  if (subData.score !== undefined && subData.score !== null) item.score = subData.score;
                  else if (subData.entered_score !== undefined && subData.entered_score !== null) item.score = subData.entered_score;
                  if (subData.grade !== undefined && subData.grade !== null) item.grade = String(subData.grade);
                  else if (subData.entered_grade !== undefined && subData.entered_grade !== null) item.grade = String(subData.entered_grade);
                  if (subData.assignment && subData.assignment.points_possible !== undefined && subData.assignment.points_possible !== null) {
                    item.points = subData.assignment.points_possible;
                    item.points_possible = item.points;
                    item.maxScore = item.points;
                  }
                  if (subData.assignment && (subData.assignment.name || subData.assignment.title)) {
                    var realName = subData.assignment.name || subData.assignment.title;
                    if (!item.title || item.title === 'Feedback' || item.title === 'Assignment') {
                      item.title = realName;
                    }
                  }
                  // Due Date Extraction from Assignment
                  if (subData.assignment && subData.assignment.due_at) {
                    var parsedDue = parseItemDate(subData.assignment.due_at);
                    if (parsedDue) {
                      item.dueDateObj = parsedDue;
                      item.dateObj = parsedDue;
                      item.isDummyDate = false;
                    }
                  }
                  if (subData.graded_at) {
                    item.gradedDateObj = parseItemDate(subData.graded_at);
                  }
                  if (subData.submitted_at) {
                    item.submittedDateObj = parseItemDate(subData.submitted_at);
                  }
                  if (!item.dueDateObj && (item.gradedDateObj || item.submittedDateObj)) {
                    item.dueDateObj = item.gradedDateObj || item.submittedDateObj;
                    item.dateObj = item.dueDateObj;
                  }
                  if (subData.workflow_state === 'graded' || item.score !== null || item.grade !== null) {
                    item.isGraded = true;
                  }
                  if (subData.submitted_at || subData.workflow_state === 'submitted') {
                    item.isSubmitted = true;
                  }
                }
              })
              .catch(function() {});
          }
          var quizMatch = item.href.match(/\/courses\/(\d+)\/quizzes\/(\d+)/);
          if (quizMatch) {
            return fetch('/api/v1/courses/' + quizMatch[1] + '/quizzes/' + quizMatch[2], { credentials: 'same-origin', headers: { 'Accept': 'application/json' } })
              .then(function(r) { return r.ok ? r.json() : null; })
              .then(function(quizData) {
                if (quizData) {
                  if (quizData.points_possible !== undefined && quizData.points_possible !== null) {
                    item.points = quizData.points_possible;
                    item.points_possible = item.points;
                    item.maxScore = item.points;
                  }
                  if (quizData.title && (!item.title || item.title === 'Feedback' || item.title === 'Assignment')) {
                    item.title = quizData.title;
                  }
                  if (quizData.due_at) {
                    var parsedQuizDue = parseItemDate(quizData.due_at);
                    if (parsedQuizDue) {
                      item.dueDateObj = parsedQuizDue;
                      item.dateObj = parsedQuizDue;
                      item.isDummyDate = false;
                    }
                  }
                }
              })
              .catch(function() {});
          }
          return Promise.resolve();
        });

      if (enrichTasks.length > 0) {
        Promise.all(enrichTasks).then(function() {
          parsedList.sort(function(a, b) {
            var timeA = (a.dueDateObj || a.gradedDateObj || a.submittedDateObj || a.dateObj) ? (a.dueDateObj || a.gradedDateObj || a.submittedDateObj || a.dateObj).getTime() : 0;
            var timeB = (b.dueDateObj || b.gradedDateObj || b.submittedDateObj || b.dateObj) ? (b.dueDateObj || b.gradedDateObj || b.submittedDateObj || b.dateObj).getTime() : 0;
            return timeB - timeA;
          });
          var gradList = document.querySelector('#vibe-graded-card-list');
          if (gradList) {
            safeStorageGet(['course_nicknames'], function(res) {
              var nicknames = (res && res.course_nicknames) || {};
              populateGradedCards(gradList, parsedList, presetId, nicknames);
            });
          }
        });
      }
    });
  }

  function hydrateSidebarCache() {
    try {
      if (!cachedPlannerItems) {
        var rawUp = localStorage.getItem('vibe_cached_upcoming_v1');
        if (rawUp) {
          var parsedUp = JSON.parse(rawUp);
          if (Array.isArray(parsedUp)) {
            cachedPlannerItems = parsedUp.map(function(it) {
              if (it && it.dateObj) it.dateObj = new Date(it.dateObj);
              if (it && it.dueDateObj) it.dueDateObj = new Date(it.dueDateObj);
              return it;
            });
          }
        }
      }
      if (!cachedGradedItems) {
        var rawGr = localStorage.getItem('vibe_cached_graded_v1');
        if (rawGr) {
          var parsedGr = JSON.parse(rawGr);
          if (Array.isArray(parsedGr)) {
            cachedGradedItems = parsedGr.map(function(it) {
              if (it && it.dateObj) it.dateObj = new Date(it.dateObj);
              if (it && it.dueDateObj) it.dueDateObj = new Date(it.dueDateObj);
              if (it && it.gradedDateObj) it.gradedDateObj = new Date(it.gradedDateObj);
              if (it && it.submittedDateObj) it.submittedDateObj = new Date(it.submittedDateObj);
              return it;
            });
          }
        }
      }
    } catch (e) {}
  }

  function persistSidebarCache(upcomingItems, gradedItems) {
    try {
      if (Array.isArray(upcomingItems)) {
        localStorage.setItem('vibe_cached_upcoming_v1', JSON.stringify(upcomingItems.slice(0, 60)));
      }
      if (Array.isArray(gradedItems)) {
        localStorage.setItem('vibe_cached_graded_v1', JSON.stringify(gradedItems.slice(0, 80)));
      }
    } catch (e) {}
  }

  function initTodoReformatter(presetId) {
    // Only mount tasks/completed sidebar duo on Dashboard and Course Home pages
    // Never inject on quizzes, submissions, assignments, grades, speedgrader, or modules
    var path = window.location.pathname;
    var isDashboard = path === '/' || path === '/dashboard' || (document.body && document.body.classList.contains('ic-dashboard-app'));
    var isCourseHome = /^\/courses\/\d+\/?$/.test(path);
    if (!isDashboard && !isCourseHome) {
      var strayDuo = document.getElementById('vibe-side-duo');
      if (strayDuo) strayDuo.remove();
      return;
    }
    var rightSide = document.getElementById('right-side') || document.getElementById('right-side-wrapper');
    if (!rightSide) return;

    hideNativeTodoList(rightSide);
    hydrateSidebarCache();

    var duoContainer = document.getElementById('vibe-side-duo');
    if (!duoContainer || !rightSide.contains(duoContainer)) {
      if (duoContainer && duoContainer.parentElement) {
        duoContainer.remove();
      }
      duoContainer = document.createElement('div');
      duoContainer.id = 'vibe-side-duo';
      duoContainer.className = 'vibe-sidebar-duo';
      rightSide.insertBefore(duoContainer, rightSide.firstChild);
    }

    if (!duoContainer.querySelector('#vibe-todo-widget') || !duoContainer.querySelector('#vibe-graded-widget')) {
      var instantUp = mergeUpcomingItems(cachedPlannerItems || [], [], cachedGradedItems || []);
      renderReformattedWidget(duoContainer, instantUp, cachedGradedItems || [], presetId);
    }

    if (isRenderingWidget) return;
    isRenderingWidget = true;

    // Run planner + graded fetches IN PARALLEL (was sequential)
    var latestPlanner = cachedPlannerItems || [];
    var latestGraded = cachedGradedItems || [];
    var pendingCount = 2;

    function renderMergedNow() {
      try {
        var domItems = harvestNativeTodoAndEvents();
        var upcomingItems = mergeUpcomingItems(latestPlanner, domItems, latestGraded);
        renderUrgentCourseBadges(document.querySelectorAll('.ic-DashboardCard, [data-testid="draggable-card"]'), upcomingItems);
        hideNativeTodoList(rightSide);
        renderReformattedWidget(duoContainer, upcomingItems, latestGraded, presetId);
        persistSidebarCache(latestPlanner, latestGraded);
      } catch (e) {
        console.error('[CanvasCustomizer] Error rendering widgets:', e);
      }
      pendingCount--;
      if (pendingCount <= 0) isRenderingWidget = false;
    }

    fetchPlannerItems(15, function(plannerItems) {
      latestPlanner = plannerItems || [];
      renderMergedNow();
    });
    fetchGradedAndSubmittedItems(presetId, function(gradedItems) {
      latestGraded = gradedItems || [];
      renderMergedNow();
    });
  }

  function getCustomTasks() {
    try {
      var raw = localStorage.getItem('vibe_custom_tasks');
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  }

  function saveCustomTasks(list, skipSync) {
    var prev = getCustomTasks();
    var now = Date.now();
    var clean = (Array.isArray(list) ? list : []).map(function(t) {
      if (!t || typeof t !== 'object') return t;
      return Object.assign({}, t, { updatedAt: t.updatedAt || now });
    });
    var nextKeys = {};
    clean.forEach(function(t) { if (t && t.key) nextKeys[t.key] = true; });
    var tombs = getSyncTombstones('vibe_custom_task_tombstones_v2');
    prev.forEach(function(t) {
      if (t && t.key && !nextKeys[t.key]) tombs[t.key] = now;
    });
    Object.keys(nextKeys).forEach(function(k) {
      if (tombs[k]) delete tombs[k];
    });
    saveSyncTombstones('vibe_custom_task_tombstones_v2', tombs);
    try { localStorage.setItem('vibe_custom_tasks', JSON.stringify(clean)); } catch (e) {}
    safeStorageSet({ vibe_custom_tasks: clean });
    if (!skipSync) scheduleDebouncedCloudSync();
  }

  function parseCustomTaskDate(dateStr, timeStr) {
    var hh = 23;
    var mm = 59;
    if (timeStr && /^\d{1,2}:\d{2}$/.test(timeStr)) {
      var tPts = timeStr.split(':');
      hh = Math.max(0, Math.min(23, parseInt(tPts[0], 10)));
      mm = Math.max(0, Math.min(59, parseInt(tPts[1], 10)));
    }
    var y, m, d;
    if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      var pts = dateStr.split('-');
      y = parseInt(pts[0], 10);
      m = parseInt(pts[1], 10);
      d = parseInt(pts[2], 10);
    } else {
      var nowParts = getDatePartsInTz(new Date());
      y = nowParts.year;
      m = nowParts.month + 1;
      d = nowParts.day;
    }
    // Interpret the entered wall-clock date+time in the active display timezone (not OS local TZ)
    // so custom tasks match formatTimeInTz() and sync exact UTC instants to the companion app.
    var tz = getActiveTimeZone();
    if (tz && activeTimeZoneSetting && activeTimeZoneSetting !== 'auto') {
      try {
        var fmt = new Intl.DateTimeFormat('en-US', {
          timeZone: tz,
          year: 'numeric', month: '2-digit', day: '2-digit',
          hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
        });
        var targetUtc = Date.UTC(y, m - 1, d, hh, mm, 0);
        var guessMs = targetUtc;
        for (var iter = 0; iter < 2; iter++) {
          var parts = fmt.formatToParts(new Date(guessMs));
          var pMap = {};
          for (var pi = 0; pi < parts.length; pi++) pMap[parts[pi].type] = parseInt(parts[pi].value, 10);
          var shownUtc = Date.UTC(pMap.year, (pMap.month || 1) - 1, pMap.day || 1, (pMap.hour || 0) % 24, pMap.minute || 0, 0);
          var diff = targetUtc - shownUtc;
          if (diff === 0) break;
          guessMs += diff;
        }
        return new Date(guessMs);
      } catch (e) {}
    }
    return new Date(y, m - 1, d, hh, mm, 0);
  }

  function formatCustomTaskLabel(dt, dateStr, timeStr) {
    if (!dt || isNaN(dt.getTime())) return dateStr || 'Today';
    var months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    var dp = getDatePartsInTz(dt);
    return months[dp.month] + ' ' + dp.day + ', ' + formatTimeInTz(dt);
  }

  function toLocalYmd(d) {
    var y = d.getFullYear();
    var m = d.getMonth() + 1;
    var day = d.getDate();
    return y + '-' + (m < 10 ? '0' + m : m) + '-' + (day < 10 ? '0' + day : day);
  }

  function getCanonicalNoteKey(itemOrHref) {
    var href = '';
    if (typeof itemOrHref === 'string') {
      href = itemOrHref;
    } else if (itemOrHref && typeof itemOrHref === 'object') {
      href = itemOrHref.href || itemOrHref.html_url || '';
    }
    if (href && href !== '#') {
      try {
        var u = new URL(href, window.location.origin);
        var m = u.pathname.match(/\/courses\/(\d+)\/(assignments|quizzes|discussion_topics)\/(\d+)/i);
        if (m) return 'course_' + m[1] + '_' + m[2].toLowerCase() + '_' + m[3];
      } catch (e) {}
    }
    if (itemOrHref && typeof itemOrHref === 'object') {
      return String(itemOrHref.key || itemOrHref.id || itemOrHref.href || itemOrHref.title || '');
    }
    return String(itemOrHref || '');
  }

  function getAssignmentNotes() {
    try {
      var raw = localStorage.getItem('vibe_assignment_notes');
      var map = raw ? JSON.parse(raw) : {};
      return (map && typeof map === 'object') ? map : {};
    } catch (e) {
      return {};
    }
  }

  function getNoteForItem(itemOrHref) {
    var map = getAssignmentNotes();
    var canon = getCanonicalNoteKey(itemOrHref);
    if (canon && map[canon]) return map[canon];
    if (itemOrHref && typeof itemOrHref === 'object') {
      var legacy = String(itemOrHref.key || itemOrHref.id || itemOrHref.href || itemOrHref.title || '');
      if (legacy && legacy !== canon && map[legacy]) {
        var migrated = map[legacy];
        if (canon) {
          map[canon] = migrated;
          delete map[legacy];
          try { localStorage.setItem('vibe_assignment_notes', JSON.stringify(map)); } catch (e) {}
          safeStorageSet({ vibe_assignment_notes: map });
        }
        return migrated;
      }
    }
    return '';
  }

  function saveAssignmentNote(noteKey, text, legacyKey) {
    if (!noteKey) return;
    var map = getAssignmentNotes();
    var tombs = getSyncTombstones('vibe_note_tombstones_v2');
    var clean = (text || '').trim();
    if (clean) {
      map[noteKey] = clean;
      if (tombs[noteKey]) delete tombs[noteKey];
    } else {
      delete map[noteKey];
      tombs[noteKey] = Date.now();
    }
    if (legacyKey && legacyKey !== noteKey && map[legacyKey] !== undefined) {
      delete map[legacyKey];
      tombs[legacyKey] = Date.now();
    }
    saveSyncTombstones('vibe_note_tombstones_v2', tombs);
    try { localStorage.setItem('vibe_assignment_notes', JSON.stringify(map)); } catch (e) {}
    safeStorageSet({ vibe_assignment_notes: map });
    scheduleDebouncedCloudSync();
  }

  function mountAssignmentPageNoteCard() {
    var pathMatch = window.location.pathname.match(/\/courses\/(\d+)\/(assignments|quizzes|discussion_topics)\/(\d+)/i);
    if (!pathMatch) return;
    var contentEl = document.getElementById('content');
    if (!contentEl) return;

    var canonKey = 'course_' + pathMatch[1] + '_' + pathMatch[2].toLowerCase() + '_' + pathMatch[3];
    var existing = document.getElementById('vibe-page-note-card');
    if (existing && existing.getAttribute('data-note-key') === canonKey) return;
    if (existing) existing.remove();

    var currentNote = getNoteForItem(window.location.href);
    var card = document.createElement('div');
    card.id = 'vibe-page-note-card';
    card.setAttribute('data-note-key', canonKey);
    card.innerHTML =
      '<div class="vibe-page-note-head">' +
        '<span class="vibe-page-note-label">' +
          '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>' +
          'Personal Note' +
        '</span>' +
        '<span class="vibe-page-note-status" id="vibe-page-note-status">' + (currentNote ? 'Saved' : 'Synced with Dashboard') + '</span>' +
      '</div>' +
      '<textarea id="vibe-page-note-input" class="vibe-page-note-input" placeholder="Jot a quick note for this assignment (Enter to save, Shift+Enter for new line)..." maxlength="500">' + escapeHtml(currentNote) + '</textarea>' +
      '<div class="vibe-page-note-foot">' +
        '<span class="vibe-page-note-hint">Shows in your Dashboard Tasks &amp; Completed sidebar</span>' +
        '<div class="vibe-page-note-btns">' +
          '<button type="button" class="vibe-gpa-btn-secondary" id="vibe-page-note-clear" style="' + (currentNote ? '' : 'display:none;') + '">Clear</button>' +
          '<button type="button" class="vibe-gpa-btn-primary" id="vibe-page-note-save">Save Note</button>' +
        '</div>' +
      '</div>';

    // Insert as direct first child of #content (outside React root tree to avoid reconciliation conflicts)
    contentEl.insertBefore(card, contentEl.firstChild);

    var input = card.querySelector('#vibe-page-note-input');
    var status = card.querySelector('#vibe-page-note-status');
    var saveBtn = card.querySelector('#vibe-page-note-save');
    var clearBtn = card.querySelector('#vibe-page-note-clear');

    function doSave() {
      var val = input ? input.value.trim() : '';
      saveAssignmentNote(canonKey, val);
      if (status) {
        status.textContent = val ? 'Saved ✓' : 'Cleared';
        status.classList.remove('is-saved-pop');
        void status.offsetWidth;
        if (val) status.classList.add('is-saved-pop');
      }
      if (val) {
        card.classList.add('is-saved-pulse');
        setTimeout(function() { card.classList.remove('is-saved-pulse'); }, 650);
      }
      if (clearBtn) clearBtn.style.display = val ? '' : 'none';
    }

    if (saveBtn) saveBtn.addEventListener('click', doSave);
    if (clearBtn) {
      clearBtn.addEventListener('click', function() {
        if (input) input.value = '';
        doSave();
      });
    }
    if (input) {
      input.addEventListener('keydown', function(e) {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          doSave();
        }
      });
    }
  }

  function openQuickNoteModal(item, rowEl, opts) {
    var existing = document.getElementById('vibe-quick-note-backdrop');
    if (existing) existing.remove();

    var noteKey = getCanonicalNoteKey(item);
    var legacyKey = String((item && (item.key || item.id || item.href || item.title)) || '');
    if (!noteKey) return;
    var currentNote = getNoteForItem(item);
    var prefixNote = (opts && opts.prefixNote) ? String(opts.prefixNote).trim() : '';
    var prefillNote = currentNote;
    var selectRangeEnd = 0;
    if (prefixNote) {
      if (!currentNote) {
        prefillNote = prefixNote;
        selectRangeEnd = prefillNote.length;
      } else if (currentNote.toLowerCase().indexOf(prefixNote.toLowerCase()) !== 0) {
        prefillNote = prefixNote + ' — ' + currentNote;
        selectRangeEnd = prefixNote.length;
      }
    } else if (!currentNote && opts && opts.defaultNote) {
      prefillNote = String(opts.defaultNote);
      selectRangeEnd = prefillNote.length;
    }

    var backdrop = document.createElement('div');
    backdrop.id = 'vibe-quick-note-backdrop';
    backdrop.className = 'vibe-qs-backdrop';
    backdrop.innerHTML =
      '<div class="vibe-qs-box vibe-task-modal-box" role="dialog" aria-label="Assignment Note">' +
        '<div class="vibe-task-modal-header">' +
          '<div class="vibe-task-modal-header-left">' +
            '<span class="vibe-task-modal-title">' + escapeHtml((item && item.title) || 'Assignment Note') + '</span>' +
            (currentNote ? '<button type="button" class="vibe-trash-btn" id="vibe-note-clear" title="Delete note" aria-label="Delete note">' +
              '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
                '<g class="vibe-trash-lid"><path d="M3 6h18"></path><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></g>' +
                '<path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>' +
                '<line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line>' +
              '</svg>' +
            '</button>' : '') +
          '</div>' +
          '<button type="button" class="vibe-task-modal-close" id="vibe-note-close" title="Close" aria-label="Close">' +
            '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>' +
          '</button>' +
        '</div>' +
        '<form id="vibe-note-form" class="vibe-task-modal-form" novalidate>' +
          '<textarea id="vibe-note-textarea" class="vibe-note-textarea" placeholder="Add a quick note (Enter to save, Shift+Enter for new line)..." maxlength="500">' + escapeHtml(prefillNote) + '</textarea>' +
          '<div class="vibe-task-modal-actions">' +
            '<button type="button" class="vibe-gpa-btn-secondary" id="vibe-note-cancel">Cancel</button>' +
            '<button type="submit" class="vibe-gpa-btn-primary">Save Note</button>' +
          '</div>' +
        '</form>' +
      '</div>';
    document.body.appendChild(backdrop);

    // Anchor note popup right beside the task row instead of the center of the screen
    if (rowEl && typeof rowEl.getBoundingClientRect === 'function') {
      var anchorRect = rowEl.getBoundingClientRect();
      var boxEl = backdrop.querySelector('.vibe-task-modal-box');
      if (boxEl && anchorRect.width > 0 && anchorRect.height > 0) {
        backdrop.classList.add('is-anchored');
        var boxW = Math.min(320, window.innerWidth - 24);
        var boxH = boxEl.offsetHeight || 195;
        var left = anchorRect.left - boxW - 12;
        if (left < 12) left = anchorRect.right + 12;
        if (left + boxW > window.innerWidth - 12) {
          left = Math.max(12, Math.min(window.innerWidth - boxW - 12, anchorRect.left));
        }
        var top = anchorRect.top - 8;
        if (top + boxH > window.innerHeight - 12) {
          top = Math.max(12, window.innerHeight - boxH - 12);
        }
        if (top < 12) top = 12;
        boxEl.style.left = Math.round(left) + 'px';
        boxEl.style.top = Math.round(top) + 'px';
      }
    }

    function closeNoteModal() {
      if (!backdrop.parentNode || backdrop.classList.contains('is-closing')) return;
      backdrop.classList.add('is-closing');
      setTimeout(function() { if (backdrop.parentNode) backdrop.remove(); }, 160);
    }

    function syncRowNoteState(savedText) {
      if (!rowEl) return;
      var btn = rowEl.querySelector('.vibe-note-btn');
      if (btn) {
        btn.classList.toggle('has-note', !!savedText);
        btn.title = savedText ? ('Note: ' + savedText) : 'Add note (or Shift+Click)';
      }
      var body = rowEl.querySelector('.vibe-minimal-body');
      if (body) {
        var prev = body.querySelector('.vibe-note-preview');
        if (savedText) {
          if (!prev) {
            prev = document.createElement('div');
            prev.className = 'vibe-note-preview';
            body.appendChild(prev);
          }
          prev.textContent = savedText;
          prev.title = savedText;
        } else if (prev) {
          prev.remove();
        }
      }
    }

    backdrop.addEventListener('click', function(e) {
      if (e.target === backdrop) closeNoteModal();
    });

    var ta = backdrop.querySelector('#vibe-note-textarea');
    var form = backdrop.querySelector('#vibe-note-form');
    var closeBtn = backdrop.querySelector('#vibe-note-close');
    var cancelBtn = backdrop.querySelector('#vibe-note-cancel');
    var clearBtn = backdrop.querySelector('#vibe-note-clear');

    if (closeBtn) closeBtn.addEventListener('click', closeNoteModal);
    if (cancelBtn) cancelBtn.addEventListener('click', closeNoteModal);
    if (clearBtn) {
      clearBtn.addEventListener('click', function() {
        saveAssignmentNote(noteKey, '', legacyKey);
        syncRowNoteState('');
        closeNoteModal();
      });
    }
    if (ta) {
      ta.focus();
      if (selectRangeEnd > 0) {
        ta.setSelectionRange(0, selectRangeEnd);
      } else {
        ta.setSelectionRange(ta.value.length, ta.value.length);
      }
      ta.addEventListener('keydown', function(e) {
        if (e.key === 'Escape') {
          e.preventDefault();
          closeNoteModal();
        } else if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          if (form) form.dispatchEvent(new Event('submit', { cancelable: true }));
        }
      });
    }
    if (form) {
      form.addEventListener('submit', function(e) {
        e.preventDefault();
        var val = ta ? ta.value.trim() : '';
        saveAssignmentNote(noteKey, val, legacyKey);
        syncRowNoteState(val);
        closeNoteModal();
      });
    }
  }

  function openCustomTaskModal(duoContainer, presetId, editTask) {
    var existing = document.getElementById('vibe-custom-task-backdrop');
    if (existing) {
      existing.remove();
      if (!editTask) return;
    }

    var isEdit = !!(editTask && editTask.key);
    var today = new Date();
    var selectedYmd = (isEdit && editTask.date && /^\d{4}-\d{2}-\d{2}$/.test(editTask.date))
      ? editTask.date
      : toLocalYmd(today);
    var selInitPts = selectedYmd.split('-');
    var viewYear = parseInt(selInitPts[0], 10);
    var viewMonth = parseInt(selInitPts[1], 10) - 1;

    var initTime = (isEdit && editTask.time && /^\d{1,2}:\d{2}$/.test(editTask.time)) ? editTask.time : '12:00';
    var initTPts = initTime.split(':');
    var initH24 = parseInt(initTPts[0], 10);
    var initMin = parseInt(initTPts[1], 10);
    var initAmpm = initH24 >= 12 ? 'PM' : 'AM';
    var initH12 = initH24 % 12 || 12;
    var initMinPad = initMin < 10 ? '0' + initMin : String(initMin);

    // Build course options for categorizing custom tasks into classes
    var courseOptsHtml = '<option value="">Personal</option>';
    try {
      var cNames = JSON.parse(localStorage.getItem('vibe_course_names_by_id') || '{}');
      var initCid = (isEdit && editTask.courseId) ? String(editTask.courseId) : '';
      Object.keys(cNames).forEach(function(cid) {
        var label = String(cNames[cid] || '').trim();
        if (!label || label.toUpperCase() === 'COURSE') return;
        courseOptsHtml += '<option value="' + escapeHtml(cid) + '" data-name="' + escapeHtml(label) + '"' + (initCid === String(cid) ? ' selected' : '') + '>' + escapeHtml(label) + '</option>';
      });
    } catch (e) {}

    var backdrop = document.createElement('div');
    backdrop.id = 'vibe-custom-task-backdrop';
    backdrop.className = 'vibe-qs-backdrop';
    backdrop.innerHTML =
      '<div class="vibe-qs-box vibe-task-modal-box" role="dialog" aria-label="' + (isEdit ? 'Edit Custom Task' : 'Add Custom Task') + '">' +
        '<div class="vibe-task-modal-header">' +
          '<div class="vibe-task-modal-header-left">' +
            '<span class="vibe-task-modal-title">' + (isEdit ? 'Edit Custom Task' : 'Add Custom Task') + '</span>' +
            (isEdit ? '<button type="button" class="vibe-trash-btn" id="vibe-task-modal-delete" title="Delete task" aria-label="Delete task">' +
              '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
                '<g class="vibe-trash-lid"><path d="M3 6h18"></path><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></g>' +
                '<path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>' +
                '<line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line>' +
              '</svg>' +
            '</button>' : '') +
          '</div>' +
          '<button type="button" class="vibe-task-modal-close" id="vibe-task-modal-close" title="Close" aria-label="Close">' +
            '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>' +
          '</button>' +
        '</div>' +
        '<form id="vibe-custom-task-form" class="vibe-task-modal-form" novalidate>' +
          '<div class="vibe-task-modal-top-fields">' +
            '<div>' +
              '<input type="text" id="vibe-custom-task-title" value="' + escapeHtml(isEdit ? editTask.title : '') + '" placeholder="Task title (e.g. STAT 285 Final)..." maxlength="80" autocomplete="off">' +
              '<div class="vibe-task-form-error" id="vibe-task-form-error">Please enter a task title</div>' +
            '</div>' +
            '<div class="vibe-course-pick-row">' +
              '<label class="vibe-time-card-label" for="vibe-custom-task-course">Class</label>' +
              '<select id="vibe-custom-task-course" class="vibe-course-pick-select">' + courseOptsHtml + '</select>' +
            '</div>' +
          '</div>' +
          '<div class="vibe-task-modal-grid">' +
            '<div class="vibe-cal-card">' +
              '<div class="vibe-cal-top">' +
                '<button type="button" class="vibe-cal-nav" id="vibe-cal-prev" aria-label="Previous month">' +
                  '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"></polyline></svg>' +
                '</button>' +
                '<span class="vibe-cal-month" id="vibe-cal-month-label"></span>' +
                '<button type="button" class="vibe-cal-nav" id="vibe-cal-next" aria-label="Next month">' +
                  '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>' +
                '</button>' +
              '</div>' +
              '<div class="vibe-cal-quick-row">' +
                '<button type="button" class="vibe-cal-chip" data-quick="today">Today</button>' +
                '<button type="button" class="vibe-cal-chip" data-quick="tomorrow">Tomorrow</button>' +
                '<span class="vibe-cal-picked" id="vibe-cal-picked-label"></span>' +
              '</div>' +
              '<div class="vibe-cal-weekdays">' +
                '<span>Su</span><span>Mo</span><span>Tu</span><span>We</span><span>Th</span><span>Fr</span><span>Sa</span>' +
              '</div>' +
              '<div class="vibe-cal-grid" id="vibe-cal-grid"></div>' +
            '</div>' +
            '<div class="vibe-time-card">' +
              '<div class="vibe-time-card-top">' +
                '<label class="vibe-time-card-label">Due time</label>' +
                '<div class="vibe-time-presets">' +
                  '<button type="button" class="vibe-cal-chip" data-time="09:00">9 AM</button>' +
                  '<button type="button" class="vibe-cal-chip" data-time="12:00">12 PM</button>' +
                  '<button type="button" class="vibe-cal-chip" data-time="17:00">5 PM</button>' +
                  '<button type="button" class="vibe-cal-chip" data-time="23:59">11:59 PM</button>' +
                '</div>' +
              '</div>' +
              '<div class="vibe-clock-layout">' +
                '<div class="vibe-clock-face" id="vibe-clock-face" aria-label="Interactive clock">' +
                  '<div class="vibe-clock-hand" id="vibe-clock-hand"></div>' +
                  '<div class="vibe-clock-center"></div>' +
                '</div>' +
                '<div class="vibe-clock-side">' +
                  '<div class="vibe-clock-controls-row">' +
                    '<div class="vibe-time-type-row">' +
                      '<input type="text" inputmode="numeric" maxlength="2" class="vibe-time-input is-mode-active" id="vibe-time-hour" value="' + initH12 + '" aria-label="Hour">' +
                      '<span class="vibe-time-colon">:</span>' +
                      '<input type="text" inputmode="numeric" maxlength="2" class="vibe-time-input" id="vibe-time-min" value="' + initMinPad + '" aria-label="Minute">' +
                    '</div>' +
                    '<div class="vibe-ampm-seg" id="vibe-ampm-seg" role="group" aria-label="AM or PM">' +
                      '<button type="button" class="vibe-ampm-opt' + (initAmpm === 'AM' ? ' active' : '') + '" data-ampm="AM">AM</button>' +
                      '<button type="button" class="vibe-ampm-opt' + (initAmpm === 'PM' ? ' active' : '') + '" data-ampm="PM">PM</button>' +
                    '</div>' +
                  '</div>' +
                  '<div class="vibe-clock-mode-hint" id="vibe-clock-mode-hint">Drag dial or type hour</div>' +
                '</div>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="vibe-task-modal-actions">' +
            '<button type="button" class="vibe-gpa-btn-secondary" id="vibe-task-modal-cancel">Cancel</button>' +
            '<button type="submit" class="vibe-gpa-btn-primary">' + (isEdit ? 'Save' : 'Add Task') + '</button>' +
          '</div>' +
        '</form>' +
      '</div>';
    document.body.appendChild(backdrop);

    function closeModal() {
      if (!backdrop.parentNode || backdrop.classList.contains('is-closing')) return;
      backdrop.classList.add('is-closing');
      setTimeout(function() { if (backdrop.parentNode) backdrop.remove(); }, 160);
    }

    backdrop.addEventListener('click', function(e) {
      if (e.target === backdrop) closeModal();
    });

    var closeBtn = backdrop.querySelector('#vibe-task-modal-close');
    var cancelBtn = backdrop.querySelector('#vibe-task-modal-cancel');
    var deleteBtn = backdrop.querySelector('#vibe-task-modal-delete');
    var form = backdrop.querySelector('#vibe-custom-task-form');
    var titleInp = backdrop.querySelector('#vibe-custom-task-title');
    var titleErr = backdrop.querySelector('#vibe-task-form-error');
    var hourSel = backdrop.querySelector('#vibe-time-hour');
    var minSel = backdrop.querySelector('#vibe-time-min');
    var ampmSeg = backdrop.querySelector('#vibe-ampm-seg');
    var clockFace = backdrop.querySelector('#vibe-clock-face');
    var clockHand = backdrop.querySelector('#vibe-clock-hand');
    var clockHint = backdrop.querySelector('#vibe-clock-mode-hint');
    var currentAmpm = initAmpm;
    var clockHour = initH12;
    var clockMin = initMin;
    var clockMode = 'hour'; // 'hour' or 'minute'
    var monthLabel = backdrop.querySelector('#vibe-cal-month-label');
    var pickedLabel = backdrop.querySelector('#vibe-cal-picked-label');
    var calGrid = backdrop.querySelector('#vibe-cal-grid');
    var prevBtn = backdrop.querySelector('#vibe-cal-prev');
    var nextBtn = backdrop.querySelector('#vibe-cal-next');

    function setAmpm(val) {
      currentAmpm = val === 'AM' ? 'AM' : 'PM';
      if (ampmSeg) {
        ampmSeg.querySelectorAll('.vibe-ampm-opt').forEach(function(b) {
          b.classList.toggle('active', b.getAttribute('data-ampm') === currentAmpm);
        });
      }
    }

    function renderClockDial() {
      if (!clockFace || !clockHand) return;
      clockFace.querySelectorAll('.vibe-clock-num').forEach(function(n) { n.remove(); });
      var radius = 50;
      var cx = 66;
      var cy = 66;
      for (var i = 0; i < 12; i++) {
        var val = clockMode === 'hour' ? (i === 0 ? 12 : i) : (i * 5);
        var label = clockMode === 'hour' ? String(val) : (val < 10 ? '0' + val : String(val));
        var angleRad = (i * 30 - 90) * Math.PI / 180;
        var numEl = document.createElement('span');
        numEl.className = 'vibe-clock-num';
        var isActive = clockMode === 'hour' ? (val === clockHour) : (Math.abs(clockMin - val) <= 2 || (val === 0 && clockMin >= 58));
        if (isActive) numEl.classList.add('is-active');
        numEl.textContent = label;
        numEl.style.left = (cx + radius * Math.cos(angleRad)).toFixed(1) + 'px';
        numEl.style.top = (cy + radius * Math.sin(angleRad)).toFixed(1) + 'px';
        clockFace.appendChild(numEl);
      }
      var deg = clockMode === 'hour' ? ((clockHour % 12) * 30) : (clockMin * 6);
      clockHand.style.transform = 'rotate(' + deg + 'deg)';
      if (hourSel) hourSel.classList.toggle('is-mode-active', clockMode === 'hour');
      if (minSel) minSel.classList.toggle('is-mode-active', clockMode === 'minute');
      if (clockHint) clockHint.textContent = clockMode === 'hour' ? 'Drag dial or type hour' : 'Drag dial or type minute';
    }

    function getTime24() {
      var h12 = Math.max(1, Math.min(12, parseInt(hourSel ? hourSel.value : clockHour, 10) || clockHour || 12));
      var mmNum = Math.max(0, Math.min(59, parseInt(minSel ? minSel.value : clockMin, 10) || 0));
      var mm = mmNum < 10 ? '0' + mmNum : String(mmNum);
      var isPm = currentAmpm === 'PM';
      var h24 = isPm ? (h12 === 12 ? 12 : h12 + 12) : (h12 === 12 ? 0 : h12);
      return (h24 < 10 ? '0' + h24 : String(h24)) + ':' + mm;
    }

    function syncTimeChips() {
      var cur = getTime24();
      backdrop.querySelectorAll('[data-time]').forEach(function(b) {
        b.classList.toggle('active', b.getAttribute('data-time') === cur);
      });
    }

    function setTime24(t24) {
      var pts = String(t24 || '12:00').split(':');
      var h24 = parseInt(pts[0], 10);
      var mNum = parseInt(pts[1] || '0', 10);
      if (isNaN(h24)) h24 = 12;
      if (isNaN(mNum)) mNum = 0;
      var ampm = h24 >= 12 ? 'PM' : 'AM';
      clockHour = h24 % 12 || 12;
      clockMin = Math.max(0, Math.min(59, mNum));
      clockMode = 'hour';
      if (hourSel) hourSel.value = String(clockHour);
      if (minSel) minSel.value = clockMin < 10 ? '0' + clockMin : String(clockMin);
      setAmpm(ampm);
      syncTimeChips();
      renderClockDial();
    }

    function updateFromClockPointer(clientX, clientY) {
      if (!clockFace) return;
      var rect = clockFace.getBoundingClientRect();
      var dx = clientX - (rect.left + rect.width / 2);
      var dy = clientY - (rect.top + rect.height / 2);
      var deg = (Math.atan2(dy, dx) * 180 / Math.PI) + 90;
      if (deg < 0) deg += 360;
      if (clockMode === 'hour') {
        var h = Math.round(deg / 30) % 12;
        clockHour = h === 0 ? 12 : h;
        if (hourSel) hourSel.value = String(clockHour);
      } else {
        var m = Math.round(deg / 6) % 60;
        clockMin = m;
        if (minSel) minSel.value = m < 10 ? '0' + m : String(m);
      }
      syncTimeChips();
      renderClockDial();
    }

    if (clockFace) {
      var draggingClock = false;
      clockFace.addEventListener('pointerdown', function(e) {
        draggingClock = true;
        try { clockFace.setPointerCapture(e.pointerId); } catch (err) {}
        updateFromClockPointer(e.clientX, e.clientY);
      });
      clockFace.addEventListener('pointermove', function(e) {
        if (!draggingClock) return;
        updateFromClockPointer(e.clientX, e.clientY);
      });
      clockFace.addEventListener('pointerup', function(e) {
        if (!draggingClock) return;
        draggingClock = false;
        if (clockMode === 'hour') {
          setTimeout(function() {
            if (clockMode === 'hour') {
              clockMode = 'minute';
              renderClockDial();
            }
          }, 300);
        }
      });
    }

    var MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    var SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    var todayYmd = toLocalYmd(today);

    function renderCalendar() {
      if (!calGrid || !monthLabel) return;
      monthLabel.textContent = MONTH_NAMES[viewMonth] + ' ' + viewYear;

      var selPts = selectedYmd.split('-');
      var selM = parseInt(selPts[1], 10) - 1;
      var selD = parseInt(selPts[2], 10);
      if (pickedLabel) pickedLabel.textContent = SHORT_MONTHS[selM] + ' ' + selD + ', ' + selPts[0];

      var firstDow = new Date(viewYear, viewMonth, 1).getDay();
      var daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
      var daysInPrev = new Date(viewYear, viewMonth, 0).getDate();

      var html = '';
      for (var p = firstDow - 1; p >= 0; p--) {
        var prevD = new Date(viewYear, viewMonth - 1, daysInPrev - p);
        var pYmd = toLocalYmd(prevD);
        html += '<button type="button" class="vibe-cal-day is-muted' + (pYmd === selectedYmd ? ' is-selected' : '') + '" data-ymd="' + pYmd + '">' + prevD.getDate() + '</button>';
      }
      for (var d = 1; d <= daysInMonth; d++) {
        var curD = new Date(viewYear, viewMonth, d);
        var ymd = toLocalYmd(curD);
        var cls = 'vibe-cal-day';
        if (ymd === todayYmd) cls += ' is-today';
        if (ymd === selectedYmd) cls += ' is-selected';
        html += '<button type="button" class="' + cls + '" data-ymd="' + ymd + '">' + d + '</button>';
      }
      var totalCells = firstDow + daysInMonth;
      var trailing = 42 - totalCells;
      for (var n = 1; n <= trailing; n++) {
        var nextD = new Date(viewYear, viewMonth + 1, n);
        var nYmd = toLocalYmd(nextD);
        html += '<button type="button" class="vibe-cal-day is-muted' + (nYmd === selectedYmd ? ' is-selected' : '') + '" data-ymd="' + nYmd + '">' + nextD.getDate() + '</button>';
      }
      calGrid.innerHTML = html;
    }

    if (calGrid) {
      calGrid.addEventListener('click', function(e) {
        var btn = e.target.closest('.vibe-cal-day');
        if (!btn) return;
        var ymd = btn.getAttribute('data-ymd');
        if (!ymd) return;
        selectedYmd = ymd;
        var pts = ymd.split('-');
        viewYear = parseInt(pts[0], 10);
        viewMonth = parseInt(pts[1], 10) - 1;
        renderCalendar();
      });
    }

    if (prevBtn) {
      prevBtn.addEventListener('click', function() {
        viewMonth--;
        if (viewMonth < 0) { viewMonth = 11; viewYear--; }
        renderCalendar();
      });
    }
    if (nextBtn) {
      nextBtn.addEventListener('click', function() {
        viewMonth++;
        if (viewMonth > 11) { viewMonth = 0; viewYear++; }
        renderCalendar();
      });
    }

    backdrop.querySelectorAll('[data-quick]').forEach(function(btn) {
      btn.addEventListener('click', function() {
        var q = btn.getAttribute('data-quick');
        var d = new Date();
        if (q === 'tomorrow') d.setDate(d.getDate() + 1);
        selectedYmd = toLocalYmd(d);
        viewYear = d.getFullYear();
        viewMonth = d.getMonth();
        renderCalendar();
      });
    });

    backdrop.querySelectorAll('[data-time]').forEach(function(btn) {
      btn.addEventListener('click', function() {
        setTime24(btn.getAttribute('data-time'));
      });
    });
    if (hourSel) {
      hourSel.addEventListener('focus', function() { clockMode = 'hour'; hourSel.select(); renderClockDial(); });
      hourSel.addEventListener('input', function() {
        var digits = hourSel.value.replace(/\D/g, '').slice(0, 2);
        hourSel.value = digits;
        var n = parseInt(digits, 10);
        if (!isNaN(n) && n >= 1 && n <= 12) {
          clockHour = n;
          syncTimeChips();
          renderClockDial();
        }
      });
      hourSel.addEventListener('blur', function() {
        var n = parseInt(hourSel.value, 10);
        if (isNaN(n) || n < 1 || n > 12) n = clockHour || 12;
        clockHour = n;
        hourSel.value = String(n);
        syncTimeChips();
        renderClockDial();
      });
    }
    if (minSel) {
      minSel.addEventListener('focus', function() { clockMode = 'minute'; minSel.select(); renderClockDial(); });
      minSel.addEventListener('input', function() {
        var digits = minSel.value.replace(/\D/g, '').slice(0, 2);
        minSel.value = digits;
        var n = parseInt(digits, 10);
        if (!isNaN(n) && n >= 0 && n <= 59) {
          clockMin = n;
          syncTimeChips();
          renderClockDial();
        }
      });
      minSel.addEventListener('blur', function() {
        var n = parseInt(minSel.value, 10);
        if (isNaN(n) || n < 0 || n > 59) n = clockMin || 0;
        clockMin = n;
        minSel.value = n < 10 ? '0' + n : String(n);
        syncTimeChips();
        renderClockDial();
      });
    }
    if (ampmSeg) {
      ampmSeg.addEventListener('click', function(e) {
        var opt = e.target.closest('.vibe-ampm-opt');
        if (!opt) return;
        setAmpm(opt.getAttribute('data-ampm'));
        syncTimeChips();
      });
    }

    syncTimeChips();
    renderClockDial();
    renderCalendar();

    function refreshAndSync() {
      var domNow = harvestNativeTodoAndEvents();
      var mergedNow = mergeUpcomingItems(cachedPlannerItems || [], domNow, cachedGradedItems || []);
      renderReformattedWidget(duoContainer, mergedNow, cachedGradedItems || [], presetId);
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
        pushFullStateNow();
        buildCanvasSyncPayload().then(function(payload) {
          chrome.runtime.sendMessage({ type: 'VIBE_AUTO_SYNC', payload: payload }, function(resp) {
            void chrome.runtime.lastError;
            if (resp && resp.ok) {
              try { localStorage.setItem('vibe_last_phone_autosync', String(Date.now())); } catch (e) {}
            }
          });
        }).catch(function() {});
      }
    }

    if (closeBtn) closeBtn.addEventListener('click', closeModal);
    if (cancelBtn) cancelBtn.addEventListener('click', closeModal);
    if (deleteBtn && isEdit) {
      deleteBtn.addEventListener('click', function() {
        var tasks = getCustomTasks().filter(function(t) { return t && t.key !== editTask.key; });
        saveCustomTasks(tasks, true);
        closeModal();
        refreshAndSync();
      });
    }
    if (titleInp) {
      titleInp.focus();
      titleInp.addEventListener('input', function() {
        if (titleErr) titleErr.classList.remove('visible');
        titleInp.classList.remove('vibe-task-input-invalid');
      });
      titleInp.addEventListener('keydown', function(e) {
        if (e.key === 'Escape') {
          e.preventDefault();
          closeModal();
        }
      });
    }
    if (form) {
      form.addEventListener('submit', function(e) {
        e.preventDefault();
        var titleVal = titleInp ? titleInp.value.trim() : '';
        if (!titleVal) {
          if (titleErr) titleErr.classList.add('visible');
          if (titleInp) {
            titleInp.classList.remove('vibe-input-shake');
            void titleInp.offsetWidth;
            titleInp.classList.add('vibe-task-input-invalid', 'vibe-input-shake');
            titleInp.focus();
          }
          return;
        }
        var timeVal = getTime24();
        var courseSel = backdrop.querySelector('#vibe-custom-task-course');
        var pickedCid = courseSel ? (courseSel.value || null) : null;
        var pickedCourse = (courseSel && courseSel.selectedIndex >= 0 && pickedCid)
          ? (courseSel.options[courseSel.selectedIndex].getAttribute('data-name') || courseSel.options[courseSel.selectedIndex].textContent || 'Personal')
          : 'Personal';
        var tasks = getCustomTasks();
        var nowTs = Date.now();
        if (isEdit) {
          tasks = tasks.map(function(t) {
            if (t && t.key === editTask.key) {
              return { key: t.key, title: titleVal, date: selectedYmd, time: timeVal, course: pickedCourse, courseId: pickedCid, updatedAt: nowTs };
            }
            return t;
          });
        } else {
          tasks.push({
            key: 'custom_task_' + nowTs,
            title: titleVal,
            date: selectedYmd,
            time: timeVal,
            course: pickedCourse,
            courseId: pickedCid,
            updatedAt: nowTs
          });
        }
        saveCustomTasks(tasks, true);
        closeModal();
        refreshAndSync();
      });
    }
  }

  function buildItemsRenderSig(items, presetId, nicknames) {
    var nickHash = nicknames ? Object.keys(nicknames).sort().map(function(k) { return k + '=' + nicknames[k]; }).join(',') : '';
    var parts = [presetId || '', getActiveTimeZone(), nickHash];
    if (Array.isArray(items)) {
      for (var i = 0; i < items.length; i++) {
        var it = items[i];
        if (!it) continue;
        var dtMs = (it.dateObj && typeof it.dateObj.getTime === 'function' && !isNaN(it.dateObj.getTime())) ? it.dateObj.getTime() : '';
        parts.push((it.key || it.id || '') + '@' + (it.title || '') + '@' + (it.course || '') + '@' + (it.courseId || '') + '@' + (it.score !== undefined && it.score !== null ? it.score : '') + '@' + (it.grade || '') + '@' + (it.dateStr || '') + '@' + dtMs);
      }
    }
    return parts.join('|');
  }

  function renderReformattedWidget(duoContainer, upcomingItems, gradedItems, presetId) {
    if (!duoContainer) return;

    var needsShell = !duoContainer.querySelector('#vibe-todo-widget') || !duoContainer.querySelector('#vibe-graded-widget');
    if (needsShell) {
      var html =
        '<div class="vibe-sidebar-tabs" id="vibe-sidebar-tabs" role="tablist">' +
          '<span class="vibe-tab-indicator" aria-hidden="true"></span>' +
          '<button class="vibe-tab-btn active" data-target="todo" type="button" role="tab" aria-selected="true">' +
            '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:6px;"><path d="M9 11l3 3L22 4"></path><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path></svg>' +
            '<span>Tasks</span>' +
          '</button>' +
          '<button class="vibe-tab-btn" data-target="graded" type="button" role="tab" aria-selected="false">' +
            '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:6px;"><path d="M22 10v6M2 10l10-5 10 5-10 5z"></path><path d="M6 12v5c3 3 9 3 12 0v-5"></path></svg>' +
            '<span>Completed</span>' +
          '</button>' +
        '</div>' +
        '<div class="vibe-feed-card" id="vibe-todo-widget">' +
          '<div class="vibe-feed-header">' +
            '<div class="vibe-feed-title-wrap">' +
              '<span class="vibe-feed-title">' +
                '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3L22 4"></path><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path></svg>' +
                '<span>Tasks</span>' +
              '</span>' +
              '<span class="vibe-feed-badge" id="vibe-todo-counter">0</span>' +
            '</div>' +
            '<div class="vibe-feed-header-actions">' +
              '<button id="vibe-todo-add-btn" class="vibe-feed-cal-link vibe-todo-add-btn" type="button" title="Add custom task" aria-label="Add custom task">' +
                '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>' +
              '</button>' +
              '<button id="vibe-todo-restore-btn" class="vibe-feed-cal-link" type="button" title="Restore all manually completed tasks" aria-label="Restore all manually completed tasks">' +
                '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"></path><path d="M3 3v5h5"></path></svg>' +
              '</button>' +
              '<a class="vibe-feed-cal-link" href="/calendar" title="View Full Calendar">' +
                '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>' +
              '</a>' +
            '</div>' +
          '</div>' +
          '<div class="vibe-todo-list" id="vibe-todo-card-list"></div>' +
        '</div>' +
        '<div class="vibe-feed-card" id="vibe-graded-widget">' +
          '<div class="vibe-feed-header">' +
            '<div class="vibe-feed-title-wrap">' +
              '<span class="vibe-feed-title">' +
                '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10v6M2 10l10-5 10 5-10 5z"></path><path d="M6 12v5c3 3 9 3 12 0v-5"></path></svg>' +
                '<span>Completed</span>' +
              '</span>' +
              '<span class="vibe-feed-badge" id="vibe-graded-counter">0</span>' +
            '</div>' +
            '<div class="vibe-feed-header-actions">' +
              '<a class="vibe-feed-cal-link" href="/grades" title="View All Grades">' +
                '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="6" y1="20" x2="6" y2="14"></line></svg>' +
              '</a>' +
            '</div>' +
          '</div>' +
          '<div class="vibe-graded-list" id="vibe-graded-card-list"></div>' +
        '</div>';

      duoContainer.innerHTML = html;

      // Responsive tab switcher + FLIP sliding capsule indicator
      var tabTrack = duoContainer.querySelector('#vibe-sidebar-tabs');
      var tabIndicator = duoContainer.querySelector('.vibe-tab-indicator');
      var tabBtns = duoContainer.querySelectorAll('.vibe-tab-btn');
      function updateTabIndicator(activeBtn) {
        if (!tabIndicator || !tabTrack || !activeBtn) return;
        var baseW = tabIndicator.offsetWidth || activeBtn.offsetWidth || 1;
        var sx = (activeBtn.offsetWidth || baseW) / baseW;
        tabIndicator.style.transform = 'translate3d(' + activeBtn.offsetLeft + 'px, 0, 0) scaleX(' + sx.toFixed(4) + ')';
      }
      var initialActiveTab = duoContainer.querySelector('.vibe-tab-btn.active');
      if (initialActiveTab) {
        requestAnimationFrame(function() { updateTabIndicator(initialActiveTab); });
      }
      for (var t = 0; t < tabBtns.length; t++) {
        tabBtns[t].addEventListener('click', function(e) {
          var btn = e.currentTarget;
          for (var k = 0; k < tabBtns.length; k++) {
            tabBtns[k].classList.remove('active');
            tabBtns[k].setAttribute('aria-selected', 'false');
          }
          btn.classList.add('active');
          btn.setAttribute('aria-selected', 'true');
          updateTabIndicator(btn);
          var goingCompleted = btn.getAttribute('data-target') === 'graded';
          var wasCompleted = duoContainer.classList.contains('show-completed');
          if (goingCompleted) {
            duoContainer.classList.add('show-completed');
            if (typeof flushPendingCompletedAnimations === 'function') {
              requestAnimationFrame(flushPendingCompletedAnimations);
            }
          } else {
            duoContainer.classList.remove('show-completed');
          }
          if (goingCompleted !== wasCompleted && !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) {
            var incomingPanel = duoContainer.querySelector(goingCompleted ? '#vibe-graded-widget' : '#vibe-todo-widget');
            if (incomingPanel && typeof incomingPanel.animate === 'function') {
              var slideFrom = goingCompleted ? '18px' : '-18px';
              incomingPanel.animate([
                { opacity: 0.45, transform: 'translate3d(' + slideFrom + ', 0, 0)' },
                { opacity: 1, transform: 'translate3d(0, 0, 0)' }
              ], {
                duration: 240,
                easing: 'cubic-bezier(0.22, 1, 0.36, 1)'
              });
            }
          }
        });
      }

      // Wire restore button (restores manually checked-off tasks back to Tasks with fly-back animation)
      var todoRestoreBtn = duoContainer.querySelector('#vibe-todo-restore-btn');
      if (todoRestoreBtn) {
        todoRestoreBtn.addEventListener('click', function(e) {
          e.preventDefault();
          e.stopPropagation();
          var gList = duoContainer.querySelector('#vibe-graded-card-list');
          var tList = duoContainer.querySelector('#vibe-todo-card-list');
          if (gList) gList.removeAttribute('data-vibe-sig');
          if (tList) tList.removeAttribute('data-vibe-sig');
          restoreAllDismissedItems(presetId);
        });
      }

      // Wire custom task pen button -> open modal popup (same backdrop style as Ctrl+K)
      var todoAddBtn = duoContainer.querySelector('#vibe-todo-add-btn');
      if (todoAddBtn) {
        todoAddBtn.addEventListener('click', function(e) {
          e.preventDefault();
          e.stopPropagation();
          openCustomTaskModal(duoContainer, presetId);
        });
      }
    }

    var upList = duoContainer.querySelector('#vibe-todo-card-list');
    var gradList = duoContainer.querySelector('#vibe-graded-card-list');

    function applyListsWithNicknames(nicknames) {
      var upSig = buildItemsRenderSig(upcomingItems, presetId, nicknames);
      var gradSig = buildItemsRenderSig(gradedItems, presetId, nicknames);

      if (upList && (upList.getAttribute('data-vibe-sig') !== upSig || upList.children.length === 0)) {
        upList.setAttribute('data-vibe-sig', upSig);
        populateGroupedCards(upList, upcomingItems, presetId, nicknames);
      }
      if (gradList && (gradList.getAttribute('data-vibe-sig') !== gradSig || gradList.children.length === 0)) {
        gradList.setAttribute('data-vibe-sig', gradSig);
        populateGradedCards(gradList, gradedItems, presetId, nicknames);
      }
    }

    if (cachedNicknames !== null) {
      // Synchronous render when nicknames are already cached (prevents async race on undo/restore flights!)
      applyListsWithNicknames(cachedNicknames);
      safeStorageGet(['course_nicknames'], function(res) {
        var fresh = (res && res.course_nicknames) || {};
        if (JSON.stringify(fresh) !== JSON.stringify(cachedNicknames)) {
          cachedNicknames = fresh;
          applyListsWithNicknames(fresh);
        }
      });
    } else {
      safeStorageGet(['course_nicknames'], function(res) {
        cachedNicknames = (res && res.course_nicknames) || {};
        applyListsWithNicknames(cachedNicknames);
      });
    }
  }

  // Revamped Minimalist Graded Cards (Clean, Tabular & High-Contrast)
  function populateGradedCards(container, items, presetId, nicknames) {
    if (!container) return;
    container.replaceChildren();
    
    var activeCid = getActiveCourseId();
    var filteredItems = items || [];
    if (activeCid) {
      filteredItems = filteredItems.filter(function(item) {
        if (item.courseId && String(item.courseId) === String(activeCid)) return true;
        if (item.href && item.href.indexOf('/courses/' + activeCid) !== -1) return true;
        return false;
      });
    }

    var dismissedGraded = getDismissedGraded();
    var reopenedNow = getReopenedCompletedTasks();
    var reopenedKeys = {};
    var reopenedEnts = {};
    var reopenedNorms = {};
    for (var rk = 0; rk < reopenedNow.length; rk++) {
      var rIt = reopenedNow[rk];
      if (!rIt) continue;
      if (rIt.key) reopenedKeys[rIt.key] = true;
      var rE = getEntityIdentifier(rIt.href);
      if (rE) reopenedEnts[rE] = true;
      var rN = normalizeTextKey(rIt.title);
      if (rN) reopenedNorms[rN] = true;
    }
    pendingCompletedAnimations = [];
    var seenGradedKeys = {};
    var seenGradedEnts = {};
    var seenGradedNorms = {};
    filteredItems = filteredItems.filter(function(item) {
      if (!item) return false;
      var k = item.key || ('graded_' + (item.id || (item.title + '_' + (item.courseId || item.course || '') + '_' + (item.score !== null ? item.score : '') + '_' + (item.grade || ''))));
      item.key = k;
      if (dismissedGraded[k] || reopenedKeys[k] || seenGradedKeys[k]) return false;
      var eId = getEntityIdentifier(item.href);
      if (eId && (reopenedEnts[eId] || seenGradedEnts[eId])) return false;
      var nT = scopedTitleKey(item);
      var rawNT = normalizeTextKey(item.title);
      if ((rawNT && reopenedNorms[rawNT]) || (nT && seenGradedNorms[nT])) return false;
      seenGradedKeys[k] = true;
      if (eId) seenGradedEnts[eId] = true;
      if (nT) seenGradedNorms[nT] = true;
      return true;
    });

    // Also include manually checked-off items (deduplicated) so single-item undos never drop other manual items
    var manualMapNow = getManuallyCompletedTasks() || {};
    for (var mmKey in manualMapNow) {
      if (!manualMapNow.hasOwnProperty(mmKey) || !manualMapNow[mmKey]) continue;
      var mm = Object.assign({}, manualMapNow[mmKey]);
      mm.key = mm.key || mmKey;
      if (activeCid) {
        var mmMatch = (mm.courseId && String(mm.courseId) === String(activeCid)) || (mm.href && mm.href.indexOf('/courses/' + activeCid) !== -1);
        if (!mmMatch) continue;
      }
      var mmEnt = getEntityIdentifier(mm.href);
      var mmNorm = scopedTitleKey(mm);
      var mmRawNorm = normalizeTextKey(mm.title);
      if (seenGradedKeys[mm.key] || reopenedKeys[mm.key]) continue;
      if (mmEnt && (seenGradedEnts[mmEnt] || reopenedEnts[mmEnt])) continue;
      if ((mmRawNorm && reopenedNorms[mmRawNorm]) || (mmNorm && seenGradedNorms[mmNorm])) continue;
      seenGradedKeys[mm.key] = true;
      if (mmEnt) seenGradedEnts[mmEnt] = true;
      if (mmNorm) seenGradedNorms[mmNorm] = true;
      mm.isCompleted = true;
      if (mm.dateObj) mm.dateObj = parseItemDate(mm.dateObj);
      if (mm.dueDateObj) mm.dueDateObj = parseItemDate(mm.dueDateObj);
      filteredItems.unshift(mm);
    }

    var counter = document.getElementById('vibe-graded-counter');
    if (counter) {
      counter.textContent = String(filteredItems.length);
    }

    if (filteredItems.length === 0) {
      var emptyMsg = activeCid ? '✨ No recently completed items for this course.' : '✨ No recently completed items found.';
      container.innerHTML = '<div class="vibe-todo-empty">' + emptyMsg + '</div>';
      return;
    }

    var groups = groupGradedItemsByDay(filteredItems);

    var cardIndex = 0;
    for (var g = 0; g < groups.length; g++) {
      var group = groups[g];
      var groupEl = document.createElement('div');
      groupEl.className = 'vibe-minimal-day-section';
      groupEl.setAttribute('data-day-key', group.key);

      var labelClass = 'vibe-minimal-day-label';
      if (group.header.isToday) labelClass += ' is-today';

      var countStr = String(group.items.length);

      var labelClass = 'vibe-minimal-day-label' + (group.header.isToday ? ' is-today' : (group.header.isTomorrow ? ' is-tomorrow' : ''));
      groupEl.innerHTML =
        '<div class="vibe-minimal-day-header">' +
          '<span class="' + labelClass + '">' + group.header.label + '</span>' +
          '<span class="vibe-minimal-day-line"></span>' +
          '<span class="vibe-minimal-day-count">' + countStr + '</span>' +
        '</div>' +
        '<div class="vibe-minimal-list"></div>';

      var groupList = groupEl.querySelector('.vibe-minimal-list');

      for (var i = 0; i < group.items.length; i++) {
        (function(item, idx) {
          var row = document.createElement('div');
          row.className = 'vibe-minimal-row vibe-graded-card';
          row.setAttribute('data-key', item.key);
          cardIndex++;

          var hasNumericalScore = (item.score !== null && item.score !== undefined && !isNaN(parseFloat(item.score)));
          var hasGradeStr = (item.grade !== null && item.grade !== undefined && String(item.grade).trim() !== '');
          var isCompleted = !hasNumericalScore && !hasGradeStr && !item.isSubmitted;

          // Resolve total/max points possible across all data fields
          var maxPoints = null;
          if (item.points !== undefined && item.points !== null && !isNaN(parseFloat(item.points))) {
            maxPoints = parseFloat(item.points);
          } else if (item.points_possible !== undefined && item.points_possible !== null && !isNaN(parseFloat(item.points_possible))) {
            maxPoints = parseFloat(item.points_possible);
          } else if (item.maxScore !== undefined && item.maxScore !== null && !isNaN(parseFloat(item.maxScore))) {
            maxPoints = parseFloat(item.maxScore);
          } else if (item.assignment && item.assignment.points_possible !== undefined && item.assignment.points_possible !== null && !isNaN(parseFloat(item.assignment.points_possible))) {
            maxPoints = parseFloat(item.assignment.points_possible);
          }

          if (hasGradeStr && typeof item.grade === 'string') {
            var slashMatch = item.grade.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
            if (slashMatch) {
              if (!hasNumericalScore) {
                item.score = parseFloat(slashMatch[1]);
                hasNumericalScore = true;
              }
              if (maxPoints === null) {
                maxPoints = parseFloat(slashMatch[2]);
              }
            }
          }

          var scoreClass = 'vibe-minimal-score-tag';
          var scoreText = '';
          if (hasNumericalScore) {
            var raw = parseFloat(item.score);
            var displayScore = (raw % 1 === 0) ? raw : raw.toFixed(1);

            if (maxPoints !== null && !isNaN(maxPoints)) {
              var displayMax = (maxPoints % 1 === 0) ? maxPoints : maxPoints.toFixed(1);
              scoreText = displayScore + '/' + displayMax;

              if (maxPoints > 0) {
                var pct = raw / maxPoints;
                if (pct >= 0.9) scoreClass += ' score-good';
                else if (pct >= 0.7) scoreClass += ' score-ok';
                else scoreClass += ' score-bad';
              } else {
                scoreClass += ' score-good';
              }
            } else {
              scoreText = String(displayScore);
              if (raw > 0) scoreClass += ' score-good';
            }
          } else if (hasGradeStr) {
            scoreText = String(item.grade).trim();
            var lowGrade = scoreText.toLowerCase();
            var pctMatch = scoreText.match(/^(\d+(?:\.\d+)?)\s*%$/);
            if (pctMatch) {
              var pNum = parseFloat(pctMatch[1]);
              if (pNum >= 90) scoreClass += ' score-good';
              else if (pNum >= 70) scoreClass += ' score-ok';
              else scoreClass += ' score-bad';
            } else if (lowGrade === 'complete' || lowGrade === 'done' || lowGrade === 'pass' || lowGrade === 'p' || lowGrade === 'excused' || lowGrade === 'ex') {
              scoreClass += ' score-good';
            } else if (lowGrade === 'incomplete' || lowGrade === 'fail' || lowGrade === 'f') {
              scoreClass += ' score-bad';
            } else if (['A','B','A+','A-','B+','B-'].indexOf(scoreText.toUpperCase()) !== -1) {
              scoreClass += ' score-good';
            } else if (['C','C+','C-'].indexOf(scoreText.toUpperCase()) !== -1) {
              scoreClass += ' score-ok';
            } else {
              scoreClass += ' score-bad';
            }
          } else if (item.isSubmitted) {
            scoreText = 'Submitted';
            scoreClass += ' score-good';
          } else if (isCompleted) {
            scoreText = '✓ Done';
          } else {
            scoreText = 'Graded';
          }

          if (scoreText.length >= 8) {
            scoreClass += ' score-text-long';
          }

          var subject = detectCourseSubject((item.course || '') + ' ' + (item.title || ''));
          var courseColor = sanitizeCssColor(getCourseColor(presetId, subject, idx, item.course, item.courseId), 'var(--bcaccent)');
          row.style.setProperty('--item-course-color', courseColor);

          var courseTitle = formatCourseCodeDisplay(item.course, item.href, item.courseId, nicknames);
          var cleanTitle = sanitizeTitle(item.title || 'Assignment');

          var targetDate = item.dueDateObj || item.gradedDateObj || item.submittedDateObj || item.dateObj;
          var timeDisplay = '';
          if (targetDate && !isNaN(targetDate.getTime())) {
            timeDisplay = formatCardTime(targetDate, item);
          } else {
            timeDisplay = 'Completed';
          }

          var isManualDone = !!(item.isCompleted || (!hasNumericalScore && !item.isSubmitted && (String(item.grade || '').toLowerCase() === 'complete' || String(item.grade || '').toLowerCase() === 'done')));
          var gradedNoteText = getNoteForItem(item);
          var gradedHasNote = !!gradedNoteText;
          row.innerHTML =
            '<button class="vibe-minimal-check checked' + (isManualDone ? ' vibe-check-manual' : '') + '" type="button" title="Move back to Tasks" aria-label="Move back to Tasks">' +
              '<svg class="vibe-check-icon-done" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>' +
              '<svg class="vibe-check-icon-undo" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg>' +
            '</button>' +
            '<div class="vibe-minimal-body" style="min-width: 0 !important; flex: 1 1 0 !important; overflow: hidden !important;">' +
              '<span class="vibe-minimal-title" title="' + escapeHtml(cleanTitle) + '" style="white-space: nowrap !important; overflow: hidden !important; text-overflow: ellipsis !important; display: block !important;">' + escapeHtml(cleanTitle) + '</span>' +
              '<div class="vibe-minimal-meta" style="min-width: 0 !important; max-width: 100% !important; overflow: hidden !important; text-overflow: ellipsis !important; white-space: nowrap !important; display: flex !important; align-items: center !important;">' +
                '<span class="vibe-minimal-course" style="color: ' + courseColor + ' !important; flex-shrink: 0 !important;">' + (escapeHtml(courseTitle || (subject ? subject.toUpperCase() : 'COURSE'))) + '</span>' +
                '<span class="vibe-minimal-sep" style="flex-shrink: 0 !important;">&#183;</span>' +
                '<span class="vibe-minimal-time" style="overflow: hidden !important; text-overflow: ellipsis !important; white-space: nowrap !important; min-width: 0 !important; flex-shrink: 1 !important;">' + escapeHtml(timeDisplay) + '</span>' +
              '</div>' +
              (gradedHasNote ? '<div class="vibe-note-preview" title="' + escapeHtml(gradedNoteText) + '">' + escapeHtml(gradedNoteText) + '</div>' : '') +
            '</div>' +
            '<div class="vibe-minimal-actions" style="opacity: 1; display: inline-flex !important; align-items: center !important; justify-content: flex-end !important; gap: 5px !important; margin-left: auto !important; margin-right: 0 !important; flex-shrink: 0 !important;">' +
              '<button class="vibe-note-btn' + (gradedHasNote ? ' has-note' : '') + '" type="button" title="' + escapeHtml(gradedHasNote ? ('Note: ' + gradedNoteText) : 'Add note (or Shift+Click)') + '" aria-label="Assignment note">' +
                '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>' +
              '</button>' +
              '<div class="' + scoreClass + '" style="width: 72px !important; min-width: 72px !important; max-width: 72px !important; text-align: center !important; justify-content: center !important; box-sizing: border-box !important; flex-shrink: 0 !important; margin-left: 0 !important; margin-right: 0 !important;">' + escapeHtml(scoreText) + '</div>' +
            '</div>';

          var gradedNoteBtn = row.querySelector('.vibe-note-btn');
          if (gradedNoteBtn) {
            gradedNoteBtn.addEventListener('click', function(e) {
              e.preventDefault();
              e.stopPropagation();
              openQuickNoteModal(item, row);
            });
          }

          var moveBackBtn = row.querySelector('.vibe-minimal-check.checked');
          if (moveBackBtn) {
            moveBackBtn.addEventListener('click', function(e) {
              e.preventDefault();
              e.stopPropagation();
              if (row.dataset.vibeBusy === '1') return;
              row.dataset.vibeBusy = '1';
              var srcRect = row.getBoundingClientRect();
              var flightInfo = { rect: srcRect, html: row.innerHTML, delay: 0 };
              pendingRestoreFlights[item.key] = flightInfo;
              var nTitle = normalizeTextKey(item.title);
              if (nTitle) pendingRestoreFlights['title:' + nTitle] = flightInfo;
              scheduleClearPendingFlights();
              if (isManualDone) {
                removeManuallyCompletedTask(item.key, item.title, item.courseId);
              } else {
                addReopenedCompletedTask(item);
              }
              var duoEl = document.getElementById('vibe-side-duo');
              if (duoEl) {
                var nextGraded = Array.isArray(cachedGradedItems) ? cachedGradedItems : [];
                var nextPlanner = Array.isArray(cachedPlannerItems) ? cachedPlannerItems.slice() : [];
                if (!item.isCustomTask) {
                  var itemScoped = scopedTitleKey(item);
                  var existsAlready = nextPlanner.some(function(p) { return p && (p.key === item.key || (itemScoped && scopedTitleKey(p) === itemScoped)); });
                  if (!existsAlready) {
                    nextPlanner.push(Object.assign({}, item, { isCompleted: false, isGraded: false, isReopened: true }));
                  }
                }
                cachedPlannerItems = nextPlanner;
                var glEl = duoEl.querySelector('#vibe-graded-card-list');
                var tlEl = duoEl.querySelector('#vibe-todo-card-list');
                if (glEl) glEl.removeAttribute('data-vibe-sig');
                if (tlEl) tlEl.removeAttribute('data-vibe-sig');
                var domNow = harvestNativeTodoAndEvents();
                var mergedNow = mergeUpcomingItems(nextPlanner, domNow, nextGraded);
                renderReformattedWidget(duoEl, mergedNow, nextGraded, presetId || DEFAULT_PRESET_ID);
                persistSidebarCache(nextPlanner, nextGraded);
                if (!isManualDone) {
                  setTimeout(function() {
                    var landedRow = document.querySelector('#vibe-todo-widget .vibe-minimal-row[data-key="' + CSS.escape(String(item.key || '')) + '"]');
                    openQuickNoteModal(item, landedRow || null, { prefixNote: 'Finish up' });
                  }, 420);
                }
              }
            });
          }

          function handleGradedRowNav(e) {
            if (e.target.closest('.vibe-minimal-check') || e.target.closest('.vibe-note-btn')) return;
            if (e.shiftKey) {
              e.preventDefault();
              e.stopPropagation();
              openQuickNoteModal(item, row);
              return;
            }
            openLinkSmart(item.href, e);
          }
          row.addEventListener('click', handleGradedRowNav);
          row.addEventListener('auxclick', handleGradedRowNav);

          groupList.appendChild(row);
        })(group.items[i], i);
      }
      groupEl.appendChild(groupList);
      container.appendChild(groupEl);
    }
  }

  var pendingCompletedAnimations = [];
  var vtSeqCounter = 0;

  function runListViewTransition(listRoot, mutateFn) {
    // Pure in-DOM update (never uses top-layer startViewTransition on scrolling lists so rows never escape overflow:hidden)
    if (typeof mutateFn === 'function') mutateFn();
    return false;
  }

  function animateRowSlideInLeft(row, gradList) {
    if (!row || typeof HTMLElement.prototype.animate !== 'function') return;
    var prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;
    var h = row.offsetHeight || 52;
    flipOpenSpaceBelow(row, h + 6, 0);
    row.animate([
      { opacity: 0, transform: 'translate3d(-24px, 0, 0) scale(0.98)' },
      { opacity: 1, transform: 'translate3d(0, 1px, 0) scale(0.994)', offset: 0.86 },
      { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' }
    ], {
      duration: 340,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)'
    });
    if (gradList && row.scrollIntoView) {
      try { row.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {}
    }
  }

  function findOrCreateGradedDayList(gradList, targetDateObj) {
    var d = (targetDateObj && !isNaN(targetDateObj.getTime())) ? targetDateObj : new Date();
    var dp = getDatePartsInTz(d);
    var groupKey = dp.year + '-' + ('0' + (dp.month + 1)).slice(-2) + '-' + ('0' + dp.day).slice(-2);
    var existingSec = gradList.querySelector('.vibe-minimal-day-section[data-day-key="' + groupKey + '"]');
    if (existingSec) {
      var listEl = existingSec.querySelector('.vibe-minimal-list');
      if (!listEl) {
        listEl = document.createElement('div');
        listEl.className = 'vibe-minimal-list';
        existingSec.appendChild(listEl);
      }
      return { section: existingSec, list: listEl };
    }
    var headerInfo = formatDayGroupHeader(d, true);
    var labelClass = 'vibe-minimal-day-label' + (headerInfo.isToday ? ' is-today' : (headerInfo.isTomorrow ? ' is-tomorrow' : ''));
    var newSec = document.createElement('div');
    newSec.className = 'vibe-minimal-day-section';
    newSec.setAttribute('data-day-key', groupKey);
    newSec.innerHTML =
      '<div class="vibe-minimal-day-header">' +
        '<span class="' + labelClass + '">' + headerInfo.label + '</span>' +
        '<span class="vibe-minimal-day-line"></span>' +
        '<span class="vibe-minimal-day-count">0</span>' +
      '</div>' +
      '<div class="vibe-minimal-list"></div>';
    // Insert in descending date order (newest day at top)
    var sections = gradList.querySelectorAll('.vibe-minimal-day-section[data-day-key]');
    var inserted = false;
    for (var s = 0; s < sections.length; s++) {
      var sk = sections[s].getAttribute('data-day-key') || '';
      if (sk < groupKey) {
        gradList.insertBefore(newSec, sections[s]);
        inserted = true;
        break;
      }
    }
    if (!inserted) gradList.appendChild(newSec);
    return { section: newSec, list: newSec.querySelector('.vibe-minimal-list') };
  }

  function refreshSectionCount(section) {
    if (!section) return;
    var cnt = section.querySelectorAll('.vibe-minimal-row:not(.vibe-row-completed)').length;
    var badge = section.querySelector('.vibe-minimal-day-count');
    if (badge) badge.textContent = String(cnt);
  }

  function pulseCompletedTab() {
    var compBtn = document.querySelector('#vibe-sidebar-tabs .vibe-tab-btn[data-target="graded"]');
    if (!compBtn) return;
    compBtn.classList.remove('vibe-tab-receive-pulse');
    void compBtn.offsetWidth;
    compBtn.classList.add('vibe-tab-receive-pulse');
    setTimeout(function() { compBtn.classList.remove('vibe-tab-receive-pulse'); }, 360);
  }

  function flushPendingCompletedAnimations() {
    if (!pendingCompletedAnimations.length) return;
    var gradList = document.getElementById('vibe-graded-card-list');
    if (!gradList) { pendingCompletedAnimations = []; return; }
    var batch = pendingCompletedAnimations.slice();
    pendingCompletedAnimations = [];

    var emptyEl = gradList.querySelector('.vibe-todo-empty');
    if (emptyEl) emptyEl.remove();

    for (var i = 0; i < batch.length; i++) {
      var entry = batch[i];
      var target = findOrCreateGradedDayList(gradList, entry.dateObj);
      entry.row.classList.add('vibe-row-entering-left');
      target.list.insertBefore(entry.row, target.list.firstChild);
      refreshSectionCount(target.section);
      animateRowSlideInLeft(entry.row, gradList);
    }
  }

  function insertNewlyCompletedToGradedList(item, presetId, nicknames, fromRect, ghostHtml) {
    if (!item) return;
    var gradList = document.getElementById('vibe-graded-card-list');
    if (!gradList) return;

    var emptyEl = gradList.querySelector('.vibe-todo-empty');
    if (emptyEl) emptyEl.remove();

    // Remove any existing row in Completed with the same key or normalized title so zero duplicates ever appear
    var insertNormT = normalizeTextKey(item.title || '');
    var existingGradRows = gradList.querySelectorAll('.vibe-minimal-row');
    for (var eg = 0; eg < existingGradRows.length; eg++) {
      var er = existingGradRows[eg];
      var ek = er.getAttribute('data-key') || '';
      var et = normalizeTextKey((er.querySelector('.vibe-minimal-title') || {}).textContent || '');
      if ((item.key && ek === item.key) || (insertNormT && et === insertNormT)) {
        var eSec = er.closest('.vibe-minimal-day-section');
        if (er.parentNode) er.parentNode.removeChild(er);
        if (eSec) {
          var leftCnt = eSec.querySelectorAll('.vibe-minimal-row').length;
          if (leftCnt === 0 && eSec.parentNode) eSec.parentNode.removeChild(eSec);
          else refreshSectionCount(eSec);
        }
      }
    }

    var row = document.createElement('div');
    row.className = 'vibe-minimal-row vibe-graded-card';
    row.setAttribute('data-key', item.key || '');

    var subject = detectCourseSubject((item.course || '') + ' ' + (item.title || ''));
    var courseColor = getCourseColor(presetId, subject, 0, item.course, item.courseId);
    row.style.setProperty('--item-course-color', courseColor);

    var courseDisplay = formatCourseCodeDisplay(item.course, item.href, item.courseId, nicknames);
    var cleanTitle = sanitizeTitle(item.title || 'Completed Task');
    var newlyNoteText = getNoteForItem(item);
    var newlyHasNote = !!newlyNoteText;

    row.innerHTML =
      '<button class="vibe-minimal-check checked vibe-check-manual" type="button" title="Move back to Tasks" aria-label="Move back to Tasks">' +
        '<svg class="vibe-check-icon-done" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>' +
        '<svg class="vibe-check-icon-undo" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg>' +
      '</button>' +
      '<div class="vibe-minimal-body">' +
        '<span class="vibe-minimal-title" title="' + escapeHtml(cleanTitle) + '">' + escapeHtml(cleanTitle) + '</span>' +
        '<div class="vibe-minimal-meta">' +
          '<span class="vibe-minimal-course" style="color: ' + courseColor + ' !important;">' + (escapeHtml(courseDisplay || (subject ? subject.toUpperCase() : 'COURSE'))) + '</span>' +
          '<span class="vibe-minimal-sep">·</span>' +
          '<span class="vibe-minimal-time">Today</span>' +
        '</div>' +
        (newlyHasNote ? '<div class="vibe-note-preview" title="' + escapeHtml(newlyNoteText) + '">' + escapeHtml(newlyNoteText) + '</div>' : '') +
      '</div>' +
      '<div class="vibe-minimal-actions" style="opacity: 1; display: inline-flex !important; align-items: center !important; justify-content: flex-end !important; width: auto !important; gap: 5px !important; margin-left: auto !important; margin-right: 0 !important; flex-shrink: 0 !important;">' +
        '<button class="vibe-note-btn' + (newlyHasNote ? ' has-note' : '') + '" type="button" title="' + escapeHtml(newlyHasNote ? ('Note: ' + newlyNoteText) : 'Add note (or Shift+Click)') + '" aria-label="Assignment note">' +
          '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>' +
        '</button>' +
        '<span class="vibe-minimal-score-tag score-good" style="width: 72px !important; min-width: 72px !important; max-width: 72px !important; text-align: center !important; justify-content: center !important; box-sizing: border-box !important; flex-shrink: 0 !important; margin-left: 0 !important; margin-right: 0 !important;">Complete</span>' +
      '</div>';

    var newlyNoteBtn = row.querySelector('.vibe-note-btn');
    if (newlyNoteBtn) {
      newlyNoteBtn.addEventListener('click', function(e) {
        e.preventDefault();
        e.stopPropagation();
        openQuickNoteModal(item, row);
      });
    }

    row.addEventListener('click', function(e) {
      if (e.target.closest('.vibe-minimal-check') || e.target.closest('.vibe-note-btn')) return;
      if (e.shiftKey) {
        e.preventDefault();
        e.stopPropagation();
        openQuickNoteModal(item, row);
        return;
      }
      if (item.href && item.href !== '#') {
        openLinkSmart(item.href, e);
      }
    });

    var uncompleteBtn = row.querySelector('.vibe-minimal-check.vibe-check-manual');
    if (uncompleteBtn) {
      uncompleteBtn.addEventListener('click', function(e) {
        e.preventDefault();
        e.stopPropagation();
        if (row.dataset.vibeBusy === '1') return;
        row.dataset.vibeBusy = '1';
        var srcRect = row.getBoundingClientRect();
        var flightInfo = { rect: srcRect, html: row.innerHTML, delay: 0 };
        pendingRestoreFlights[item.key] = flightInfo;
        var nTitle = normalizeTextKey(item.title);
        if (nTitle) pendingRestoreFlights['title:' + nTitle] = flightInfo;
        scheduleClearPendingFlights();
        removeManuallyCompletedTask(item.key, item.title);
        unDismissTask(item.key);
        var duoEl = document.getElementById('vibe-side-duo');
        if (duoEl) {
          var nextGraded = Array.isArray(cachedGradedItems) ? cachedGradedItems : [];
          var nextPlanner = Array.isArray(cachedPlannerItems) ? cachedPlannerItems.slice() : [];
          if (!item.isCustomTask) {
            var existsAlready = nextPlanner.some(function(p) { return p && (p.key === item.key || (nTitle && normalizeTextKey(p.title) === nTitle)); });
            if (!existsAlready) {
              nextPlanner.push(Object.assign({}, item, { isCompleted: false, isGraded: false }));
            }
          }
          cachedPlannerItems = nextPlanner;
          var domNow = harvestNativeTodoAndEvents();
          var mergedNow = mergeUpcomingItems(nextPlanner, domNow, nextGraded);
          var glEl2 = duoEl.querySelector('#vibe-graded-card-list');
          var tlEl2 = duoEl.querySelector('#vibe-todo-card-list');
          if (glEl2) glEl2.removeAttribute('data-vibe-sig');
          if (tlEl2) tlEl2.removeAttribute('data-vibe-sig');
          renderReformattedWidget(duoEl, mergedNow, nextGraded, presetId || DEFAULT_PRESET_ID);
          persistSidebarCache(nextPlanner, nextGraded);
        }
      });
    }

    var gradWidget = document.getElementById('vibe-graded-widget');
    var isGradVisible = !!(gradWidget && gradWidget.offsetParent !== null && getComputedStyle(gradWidget).display !== 'none');
    var targetDateObj = item.dueDateObj || item.dateObj || new Date();
    if (isGradVisible) {
      var target = findOrCreateGradedDayList(gradList, targetDateObj);
      target.list.insertBefore(row, target.list.firstChild);
      refreshSectionCount(target.section);
      if (fromRect && fromRect.width > 0) {
        flyRowBetweenLists(fromRect, row, ghostHtml || row.innerHTML, 0);
      } else {
        animateRowSlideInLeft(row, gradList);
      }
      updateGradedWidgetCount();
    } else {
      pendingCompletedAnimations.push({ row: row, dateObj: targetDateObj });
      var counter = document.getElementById('vibe-graded-counter');
      if (counter) {
        var cur = parseInt(counter.textContent || '0', 10) || 0;
        counter.textContent = String(cur + 1);
      }
    }
  }

  function updateGradedWidgetCount() {
    var gradList = document.getElementById('vibe-graded-card-list');
    var remaining = gradList ? gradList.querySelectorAll('.vibe-minimal-row:not(.vibe-row-completed), .vibe-graded-card:not(.vibe-dismissing)').length : 0;
    var counter = document.getElementById('vibe-graded-counter');
    if (counter) {
      counter.textContent = String(remaining);
    }
    if (remaining === 0 && gradList) {
      var activeCid = getActiveCourseId();
      var emptyMsg = activeCid ? '✨ No recently completed items for this course.' : '✨ No recently completed items found.';
      gradList.innerHTML = '<div class="vibe-todo-empty">' + emptyMsg + '</div>';
    }
  }

  // Revamped Minimalist Grouped Cards (Clean Checklist Architecture)
  function populateGroupedCards(container, items, presetId, nicknames) {
    if (!container) return;
    container.replaceChildren();
    var activeCid = getActiveCourseId();
    var filteredItems = items || [];
    if (activeCid) {
      filteredItems = filteredItems.filter(function(item) {
        if (item.courseId && String(item.courseId) === String(activeCid)) return true;
        if (item.href && item.href.indexOf('/courses/' + activeCid) !== -1) return true;
        return false;
      });
    }

    var groups = groupItemsByDay(filteredItems);

    var totalValidItems = 0;
    for (var g0 = 0; g0 < groups.length; g0++) {
      totalValidItems += groups[g0].items.length;
    }

    var counter = document.getElementById('vibe-todo-counter');
    if (counter) {
      counter.textContent = String(totalValidItems);
    }

    if (totalValidItems === 0) {
      var emptyMsg = activeCid ? '✨ All caught up! Nothing due for this course in the next 10 days.' : '✨ All caught up! Nothing due in the next 10 days.';
      container.innerHTML = '<div class="vibe-todo-empty">' + emptyMsg + '</div>';
      return;
    }

    var cardIndex = 0;
    for (var g = 0; g < groups.length; g++) {
      var group = groups[g];
      var groupEl = document.createElement('div');
      groupEl.className = 'vibe-minimal-day-section';
      groupEl.setAttribute('data-day-key', group.key);

      var labelClass = 'vibe-minimal-day-label';
      if (group.header.isToday) {
        labelClass += ' is-today';
      }

      var countStr = String(group.items.length);

      groupEl.innerHTML =
        '<div class="vibe-minimal-day-header">' +
          '<span class="' + labelClass + '">' + group.header.label + '</span>' +
          '<span class="vibe-minimal-day-line"></span>' +
          '<span class="vibe-minimal-day-count">' + countStr + '</span>' +
        '</div>' +
        '<div class="vibe-minimal-list"></div>';

      var cardsContainer = groupEl.querySelector('.vibe-minimal-list');

      for (var i = 0; i < group.items.length; i++) {
        (function(item, idx) {
          var row = document.createElement('div');
          row.className = 'vibe-minimal-row';
          row.setAttribute('data-key', item.key);

          var urgency = getUrgencyDetails(item.dateObj, item);
          var subject = detectCourseSubject(item.course + ' ' + item.title);
          var courseColor = getCourseColor(presetId, subject, idx, item.course, item.courseId);
          row.style.setProperty('--item-course-color', courseColor);

          var courseDisplay = formatCourseCodeDisplay(item.course, item.href, item.courseId, nicknames);
          var cleanTitle = sanitizeTitle(item.title);

          var timeStr = urgency.label || '';
          var timeUrgencyClass = '';
          if (urgency.modifier === 'vibe-urgency-critical' || urgency.modifier === 'vibe-urgency-high') {
            timeUrgencyClass = 'is-urgent';
          } else if (urgency.modifier === 'vibe-urgency-soon') {
            timeUrgencyClass = 'is-soon';
          }

          var isCustomItem = !!(item.isCustomTask || (item.key && String(item.key).indexOf('custom_task_') === 0));
          var openCustomTaskEditor = function() {
            var duoEl = document.getElementById('vibe-side-duo');
            var savedList = getCustomTasks();
            var savedRec = null;
            for (var sc = 0; sc < savedList.length; sc++) {
              if (savedList[sc] && savedList[sc].key === item.key) {
                savedRec = savedList[sc];
                break;
              }
            }
            openCustomTaskModal(duoEl, presetId, {
              key: item.key,
              title: (savedRec && savedRec.title) || item.title,
              date: (savedRec && savedRec.date) || item.customDate || '',
              time: (savedRec && savedRec.time) || item.customTime || '12:00',
              courseId: (savedRec && savedRec.courseId) || item.courseId || ''
            });
          };
          var todoNoteText = getNoteForItem(item);
          var todoHasNote = !!todoNoteText;
          row.innerHTML =
            '<button class="vibe-minimal-check" type="button" title="Complete task" aria-label="Complete task">' +
              '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>' +
            '</button>' +
            '<div class="vibe-minimal-body">' +
              '<span class="vibe-minimal-title" title="' + escapeHtml(cleanTitle) + '">' + escapeHtml(cleanTitle) + '</span>' +
              '<div class="vibe-minimal-meta">' +
                '<span class="vibe-minimal-course" style="color: ' + sanitizeCssColor(courseColor, 'var(--bcaccent)') + ' !important;">' + (escapeHtml(courseDisplay || (subject ? subject.toUpperCase() : 'COURSE'))) + '</span>' +
                '<span class="vibe-minimal-sep">·</span>' +
                '<span class="vibe-minimal-time ' + timeUrgencyClass + '">' + escapeHtml(timeStr) + '</span>' +
              '</div>' +
              (todoHasNote ? '<div class="vibe-note-preview" title="' + escapeHtml(todoNoteText) + '">' + escapeHtml(todoNoteText) + '</div>' : '') +
            '</div>' +
            '<div class="vibe-minimal-actions" style="margin-left: auto;">' +
              '<button class="vibe-note-btn' + (todoHasNote ? ' has-note' : '') + '" type="button" title="' + escapeHtml(todoHasNote ? ('Note: ' + todoNoteText) : 'Add note (or Shift+Click)') + '" aria-label="Assignment note">' +
                '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>' +
              '</button>' +
              (isCustomItem
                ? '<button class="vibe-minimal-edit" type="button" title="Edit / Delete task" aria-label="Edit task">' +
                    '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>' +
                  '</button>'
                : '') +
            '</div>';

          var editBtn = row.querySelector('.vibe-minimal-edit');
          if (editBtn) {
            editBtn.addEventListener('click', function(e) {
              e.preventDefault();
              e.stopPropagation();
              openCustomTaskEditor();
            });
          }

          var todoNoteBtn = row.querySelector('.vibe-note-btn');
          if (todoNoteBtn) {
            todoNoteBtn.addEventListener('click', function(e) {
              e.preventDefault();
              e.stopPropagation();
              openQuickNoteModal(item, row);
            });
          }

          function handleTodoRowNav(e) {
            if (e.target.closest('.vibe-minimal-check') || e.target.closest('.vibe-minimal-dismiss') || e.target.closest('.vibe-minimal-edit') || e.target.closest('.vibe-note-btn')) return;
            if (e.shiftKey) {
              e.preventDefault();
              e.stopPropagation();
              openQuickNoteModal(item, row);
              return;
            }
            if (isCustomItem && (!item.href || item.href === '#')) {
              e.preventDefault();
              e.stopPropagation();
              openCustomTaskEditor();
              return;
            }
            openLinkSmart(item.href, e);
          }
          row.addEventListener('click', handleTodoRowNav);
          row.addEventListener('auxclick', handleTodoRowNav);

              var checkBtn = row.querySelector('.vibe-minimal-check');
          if (checkBtn) {
            checkBtn.addEventListener('click', function(e) {
              e.preventDefault();
              e.stopPropagation();
              if (row.dataset.vibeBusy === '1') return;
              row.dataset.vibeBusy = '1';
              var fromRect = row.getBoundingClientRect();
              var ghostHtml = row.innerHTML;
              var parentGroup = row.closest('.vibe-minimal-day-section');
              var willEmptyGroup = parentGroup && parentGroup.querySelectorAll('.vibe-minimal-row:not(.vibe-row-completed):not(.vibe-row-completing)').length <= 1;
              checkBtn.classList.add('checked');
              row.classList.add('vibe-row-completed', 'vibe-row-completing');
              requestAnimationFrame(function() {
                row.classList.add('is-collapsing');
                if (willEmptyGroup && parentGroup) parentGroup.classList.add('vibe-group-leaving');
              });
              removeReopenedCompletedTask(item.key, item.title, item.href);
              // Remove from cachedPlannerItems immediately (scoped by key or course+title)
              var cScoped = scopedTitleKey(item);
              if (Array.isArray(cachedPlannerItems)) {
                cachedPlannerItems = cachedPlannerItems.filter(function(p) {
                  if (!p) return false;
                  if (item.key && p.key === item.key) return false;
                  if (cScoped && scopedTitleKey(p) === cScoped) return false;
                  return true;
                });
              }
              // Only save into manual completed if this item is NOT already a real Canvas graded/submitted item
              var isCanvasGradedOrig = !!(item.isReopened || (Array.isArray(cachedGradedItems) && cachedGradedItems.some(function(g) {
                if (!g || g.isCompleted) return false;
                if (item.key && g.key === item.key) return true;
                var gEnt = getEntityIdentifier(g.href);
                var iEnt = getEntityIdentifier(item.href);
                if (gEnt && iEnt && gEnt === iEnt) return true;
                return !!(cScoped && scopedTitleKey(g) === cScoped);
              })));
              if (!isCanvasGradedOrig) {
                saveManuallyCompletedTask(item);
                pulseCompletedTab();
                showUndoToast(item, 'todo', presetId);
                insertNewlyCompletedToGradedList(item, presetId, nicknames, fromRect, ghostHtml);
              } else {
                pulseCompletedTab();
                showUndoToast(item, 'todo', presetId);
                var glElNow = document.getElementById('vibe-graded-card-list');
                if (glElNow && Array.isArray(cachedGradedItems)) {
                  glElNow.removeAttribute('data-vibe-sig');
                  populateGradedCards(glElNow, cachedGradedItems, presetId, nicknames);
                  var landedGraded = glElNow.querySelector('.vibe-minimal-row[data-key="' + CSS.escape(String(item.key || '')) + '"]');
                  if (landedGraded && fromRect) {
                    flyRowBetweenLists(fromRect, landedGraded, ghostHtml, 0);
                  }
                }
              }
              setTimeout(function() {
                var listRoot = document.getElementById('vibe-todo-card-list');
                var cardWidget = document.getElementById('vibe-todo-widget');
                var prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
                // Snapshot positions of all remaining sections/rows + widget height BEFORE removing DOM node (FLIP)
                var beforeRects = [];
                var oldWidgetH = cardWidget ? cardWidget.getBoundingClientRect().height : 0;
                if (!prefersReduced && listRoot) {
                  var targets = listRoot.querySelectorAll('.vibe-minimal-day-section, .vibe-minimal-row');
                  for (var ti = 0; ti < targets.length; ti++) {
                    var el = targets[ti];
                    if (el === row || (willEmptyGroup && el === parentGroup) || (parentGroup && willEmptyGroup && parentGroup.contains(el))) continue;
                    beforeRects.push({ el: el, top: el.getBoundingClientRect().top });
                  }
                }

                if (row.parentNode) row.parentNode.removeChild(row);
                if (parentGroup) {
                  var remainingInGroup = parentGroup.querySelectorAll('.vibe-minimal-row:not(.vibe-row-completed)').length;
                  if (remainingInGroup === 0 && parentGroup.parentNode) {
                    parentGroup.parentNode.removeChild(parentGroup);
                  } else {
                    var countEl = parentGroup.querySelector('.vibe-minimal-day-count');
                    if (countEl) countEl.textContent = String(remainingInGroup);
                  }
                }
                updateTodoWidgetCount();

                // FLIP animate remaining rows/sections smoothly upward + glide widget card height
                if (!prefersReduced && typeof HTMLElement.prototype.animate === 'function') {
                  for (var bi = 0; bi < beforeRects.length; bi++) {
                    var entry = beforeRects[bi];
                    if (!entry.el || !entry.el.isConnected) continue;
                    var afterTop = entry.el.getBoundingClientRect().top;
                    var dy = entry.top - afterTop;
                    if (Math.abs(dy) > 1) {
                      entry.el.animate(
                        [{ transform: 'translate3d(0, ' + dy + 'px, 0)' }, { transform: 'translate3d(0, 0, 0)' }],
                        { duration: 300, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
                      );
                    }
                  }
                  if (cardWidget && oldWidgetH > 0) {
                    var newWidgetH = cardWidget.getBoundingClientRect().height;
                    if (Math.abs(oldWidgetH - newWidgetH) > 2) {
                      cardWidget.style.overflow = 'hidden';
                      var hAnim = cardWidget.animate(
                        [{ height: oldWidgetH + 'px' }, { height: newWidgetH + 'px' }],
                        { duration: 300, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
                      );
                      hAnim.onfinish = function() { cardWidget.style.removeProperty('overflow'); };
                      hAnim.oncancel = function() { cardWidget.style.removeProperty('overflow'); };
                    }
                  }
                }
              }, 190);
            });
          }

          var dismissBtn = row.querySelector('.vibe-minimal-dismiss');
          if (dismissBtn) {
            dismissBtn.addEventListener('click', function(e) {
              e.preventDefault();
              e.stopPropagation();
              row.classList.add('vibe-row-completed');
              saveDismissedTask(item.key);
              showUndoToast(item, 'todo', presetId);
              setTimeout(function() {
                var parentGroup = row.closest('.vibe-minimal-day-section');
                if (row.parentNode) row.parentNode.removeChild(row);
                if (parentGroup) {
                  var remainingInGroup = parentGroup.querySelectorAll('.vibe-minimal-row:not(.vibe-row-completed)').length;
                  if (remainingInGroup === 0 && parentGroup.parentNode) {
                    parentGroup.parentNode.removeChild(parentGroup);
                  } else {
                    var countEl = parentGroup.querySelector('.vibe-minimal-day-count');
                    if (countEl) countEl.textContent = String(remainingInGroup);
                  }
                }
                updateTodoWidgetCount();
              }, 180);
            });
          }

          cardsContainer.appendChild(row);
          if (pendingRestoreFlights) {
            var normFlightKey = 'title:' + normalizeTextKey(item.title);
            var flight = (item.key && pendingRestoreFlights[item.key]) || pendingRestoreFlights[normFlightKey];
            if (flight) {
              if (item.key) delete pendingRestoreFlights[item.key];
              delete pendingRestoreFlights[normFlightKey];
              // Hide synchronously BEFORE first paint so the destination row NEVER flashes in Tasks before the ghost lands!
              row.style.setProperty('opacity', '0', 'important');
              (function(f, targetRow) {
                requestAnimationFrame(function() {
                  if (targetRow && targetRow.isConnected) {
                    flyRowBetweenLists(f.rect, targetRow, f.html, f.delay);
                  } else if (targetRow) {
                    targetRow.style.removeProperty('opacity');
                  }
                });
              })(flight, row);
            }
          }
        })(group.items[i], cardIndex++);
      }

      container.appendChild(groupEl);
    }
  }

  function updateTodoWidgetCount() {
    var upList = document.getElementById('vibe-todo-card-list');
    var remaining = upList ? upList.querySelectorAll('.vibe-minimal-row:not(.vibe-row-completed), .vibe-todo-card:not(.vibe-dismissing)').length : 0;
    var counter = document.getElementById('vibe-todo-counter');
    if (counter) {
      counter.textContent = String(remaining);
    }
    if (remaining === 0 && upList) {
      var activeCid = getActiveCourseId();
      var emptyMsg = activeCid ? '✨ All caught up! Nothing due for this course in the next 10 days.' : '✨ All caught up! Nothing due in the next 10 days.';
      upList.innerHTML = '<div class="vibe-todo-empty">' + emptyMsg + '</div>';
    }
  }

  // ── Silky Ink Theme Transition ─────────────────────────────
  function playInkTransition(targetPreset, applyFn) {
    if (!targetPreset || !targetPreset.colors) {
      applyFn();
      return;
    }
    var targetBg = targetPreset.colors['background-0'] || '#242018';
    var maxRadius = Math.max(window.innerWidth, window.innerHeight) * 2.6 + 'px';
    var ov = document.createElement('div');
    ov.style.cssText = [
      'position:fixed', 'top:50%', 'left:50%', 'width:0', 'height:0',
      'border-radius:50%', 'background:' + targetBg,
      'transform:translate(-50%,-50%)', 'z-index:2147483646',
      'pointer-events:none',
      'transition:width 0.32s cubic-bezier(0.2,0.8,0.2,1),height 0.32s cubic-bezier(0.2,0.8,0.2,1),opacity 0.22s ease'
    ].join(';') + ';';

    document.body.appendChild(ov);
    void ov.offsetHeight;
    ov.style.width = maxRadius;
    ov.style.height = maxRadius;

    setTimeout(function() {
      applyFn();
      ov.style.opacity = '0';
      setTimeout(function() {
        if (ov.parentNode) ov.parentNode.removeChild(ov);
      }, 230);
    }, 280);
  }

  // ── Top Course Navigation Bar ───────────────────────────────
  var courseNavTimer = null;
  var courseNavObserver = null;
  var courseNavBadgeObserver = null;

  function extractCourseNavBadge(rawA) {
    if (!rawA) return null;
    var parent = rawA.closest('li, .section') || rawA;
    var badgeEl = parent.querySelector(
      '.nav-badge, .badge, .count, .unread-grade, .unread-count, [class*="badge"], [class*="unread"], [data-testid*="badge"]'
    );
    if (badgeEl) {
      var txt = (badgeEl.textContent || '').trim();
      var numMatch = txt.match(/\d+\+?/);
      if (numMatch) return numMatch[0];
    }
    // Check aria-label / title fallback (e.g. "Grades (1 unread)")
    var aria = (rawA.getAttribute('aria-label') || '') + ' ' +
               (parent.getAttribute('aria-label') || '') + ' ' +
               (rawA.getAttribute('title') || '');
    var ariaMatch = aria.match(/(\d+)\s*(unread|new|notification|alert)/i);
    if (ariaMatch) return ariaMatch[1];
    return null;
  }

  function extractCourseNavLabel(rawA) {
    if (!rawA) return '';
    var clone = rawA.cloneNode(true);
    var badges = clone.querySelectorAll(
      '.nav-badge, .badge, .count, .unread-grade, .unread-count, .screenreader-only, [class*="badge"], [class*="unread"], [class*="screenreader"]'
    );
    for (var b = 0; b < badges.length; b++) {
      badges[b].remove();
    }
    return (clone.textContent || '').trim().replace(/\s+/g, ' ');
  }

  function syncCourseNavBadges() {
    var nav = document.getElementById('vibe-course-nav');
    if (!nav) return;
    var rawLinks = document.querySelectorAll(
      '#section-tabs a, #left-side nav a, nav[aria-label*="Course" i] a, #left-side a[id$="-link"], #left-side a'
    );
    if (!rawLinks || rawLinks.length === 0) return;

    var pills = nav.querySelectorAll('.vibe-course-nav-pill');
    for (var p = 0; p < pills.length; p++) {
      var pill = pills[p];
      var pillHref = (pill.getAttribute('href') || '').replace(/\/$/, '');
      for (var j = 0; j < rawLinks.length; j++) {
        var rawA = rawLinks[j];
        var rHref = (rawA.getAttribute('href') || '').replace(/\/$/, '');
        if (rHref && rHref === pillHref) {
          var badgeVal = extractCourseNavBadge(rawA);
          var existingBadge = pill.querySelector('.vibe-nav-badge');
          if (badgeVal) {
            if (existingBadge) {
              if (existingBadge.textContent !== badgeVal) existingBadge.textContent = badgeVal;
            } else {
              var newB = document.createElement('span');
              newB.className = 'vibe-nav-badge';
              newB.textContent = badgeVal;
              pill.appendChild(newB);
            }
          } else if (existingBadge) {
            existingBadge.remove();
          }
          break;
        }
      }
    }
  }

  function updateActiveCourseNavPill() {
    var nav = document.getElementById('vibe-course-nav');
    if (!nav) return;
    var courseMatch = window.location.pathname.match(/^\/courses\/(\d+)/);
    if (!courseMatch) return;
    var currentPath = window.location.pathname.replace(/\/$/, '');
    var pills = nav.querySelectorAll('.vibe-course-nav-pill');
    for (var i = 0; i < pills.length; i++) {
      var pill = pills[i];
      var href = (pill.getAttribute('href') || '').replace(/\/$/, '');
      var isActive = currentPath === href ||
        (href !== '/courses/' + courseMatch[1] && currentPath.startsWith(href));
      pill.classList.toggle('active', !!isActive);
    }
  }

  function injectCourseNavBar(presetId) {
    // Hide course nav pills ONLY during active quiz taking, keep on quizzes list page
    if (window.location.pathname.indexOf('/taking') !== -1 ||
        /\/quizzes\/\d+\/take/.test(window.location.pathname)) {
      var existing = document.getElementById('vibe-course-nav');
      if (existing) existing.remove();
      return;
    }
    var courseMatch = window.location.pathname.match(/^\/courses\/(\d+)/);
    if (!courseMatch) return;
    if (document.getElementById('vibe-course-nav')) {
      updateActiveCourseNavPill();
      return;
    }

    var courseIdStr = courseMatch[1];
    var navCacheKey = 'vibe_course_nav_cache_' + courseIdStr;

    function mountCourseNavFromList(tabsList) {
      if (document.getElementById('vibe-course-nav')) return true;
      if (!Array.isArray(tabsList) || !tabsList.length) return false;
      var currentPath = window.location.pathname.replace(/\/$/, '');
      var nav = document.createElement('nav');
      nav.id = 'vibe-course-nav';
      nav.className = 'vibe-course-nav';
      nav.setAttribute('aria-label', 'Course Navigation Tabs');
      var seenHrefs = {};
      var count = 0;
      for (var i = 0; i < tabsList.length; i++) {
        var t = tabsList[i];
        if (!t || !t.href || !t.label) continue;
        var cleanHref = String(t.href).replace(/\/$/, '');
        if (seenHrefs[cleanHref]) continue;
        seenHrefs[cleanHref] = true;
        var isActive = !!t.isActive ||
          currentPath === cleanHref ||
          (cleanHref !== '/courses/' + courseIdStr && currentPath.startsWith(cleanHref));
        var pill = document.createElement('a');
        pill.className = 'vibe-course-nav-pill' + (isActive ? ' active' : '');
        pill.href = t.href;
        var labelSpan = document.createElement('span');
        labelSpan.textContent = t.label;
        pill.appendChild(labelSpan);
        if (t.badge) {
          var badgeSpan = document.createElement('span');
          badgeSpan.className = 'vibe-nav-badge';
          badgeSpan.textContent = t.badge;
          pill.appendChild(badgeSpan);
        }
        nav.appendChild(pill);
        count++;
      }
      if (count === 0) return false;
      var toggleAndCrumbs = document.querySelector('.ic-app-nav-toggle-and-crumbs');
      if (toggleAndCrumbs && toggleAndCrumbs.parentNode) {
        toggleAndCrumbs.parentNode.insertBefore(nav, toggleAndCrumbs.nextSibling);
      } else {
        var content = document.getElementById('wrapper') || document.getElementById('main') || document.getElementById('content') || document.getElementById('content-wrapper');
        if (content) content.insertBefore(nav, content.firstChild);
      }
      return true;
    }

    function tryBuildNav() {
      if (document.getElementById('vibe-course-nav')) return true;

      // Query any Canvas navigation links inside section-tabs or left-side
      var rawLinks = document.querySelectorAll(
        '#section-tabs a, #left-side nav a, nav[aria-label*="Course" i] a, #left-side a[id$="-link"], #left-side a'
      );
      if (!rawLinks || rawLinks.length === 0) return false;

      var tabsList = [];
      for (var i = 0; i < rawLinks.length; i++) {
        var rawA = rawLinks[i];
        var href = (rawA.getAttribute('href') || '').trim();
        var label = extractCourseNavLabel(rawA);
        if (!href || !label || href === '#' || href.startsWith('javascript:')) continue;
        var isActive = rawA.classList.contains('active') ||
          (rawA.parentElement && rawA.parentElement.classList.contains('active')) ||
          rawA.getAttribute('aria-current') === 'page';
        var badgeVal = extractCourseNavBadge(rawA);
        tabsList.push({ href: href, label: label, badge: badgeVal || '', isActive: isActive });
      }
      if (!tabsList.length) return false;

      try {
        localStorage.setItem(navCacheKey, JSON.stringify(tabsList.map(function(x) {
          return { href: x.href, label: x.label, badge: x.badge };
        })));
      } catch (e) {}

      if (!mountCourseNavFromList(tabsList)) return false;

      // Cleanup retry hooks
      if (courseNavTimer) { clearInterval(courseNavTimer); courseNavTimer = null; }
      if (courseNavObserver) { courseNavObserver.disconnect(); courseNavObserver = null; }

      // Keep observing #section-tabs or #left-side to live-sync badges whenever Canvas receives them
      var watchTarget = document.getElementById('section-tabs') || document.getElementById('left-side');
      if (watchTarget && window.MutationObserver) {
        if (courseNavBadgeObserver) courseNavBadgeObserver.disconnect();
        var badgeDebounceTimer = null;
        courseNavBadgeObserver = new MutationObserver(function() {
          if (badgeDebounceTimer) clearTimeout(badgeDebounceTimer);
          badgeDebounceTimer = setTimeout(syncCourseNavBadges, 80);
        });
        courseNavBadgeObserver.observe(watchTarget, { childList: true, subtree: true });
      }

      return true;
    }

    if (!tryBuildNav()) {
      // Fallback 1: instant mount from cached course nav (e.g. React /files pages without #section-tabs)
      var mountedFromCache = false;
      try {
        var cachedRaw = localStorage.getItem(navCacheKey);
        if (cachedRaw) {
          var cachedTabs = JSON.parse(cachedRaw);
          if (Array.isArray(cachedTabs) && cachedTabs.length) {
            mountedFromCache = mountCourseNavFromList(cachedTabs);
          }
        }
      } catch (e) {}

      // Fallback 2: fetch official Canvas per-course tabs API if not cached yet
      if (!mountedFromCache && typeof fetch === 'function') {
        fetch('/api/v1/courses/' + courseIdStr + '/tabs?per_page=50', { credentials: 'same-origin' })
          .then(function(r) { return r.ok ? r.json() : []; })
          .then(function(apiTabs) {
            if (!Array.isArray(apiTabs) || !apiTabs.length) return;
            var cleanTabs = apiTabs
              .filter(function(t) { return t && !t.hidden && t.html_url && t.label; })
              .map(function(t) { return { href: t.html_url, label: t.label, badge: '' }; });
            if (cleanTabs.length) {
              try { localStorage.setItem(navCacheKey, JSON.stringify(cleanTabs)); } catch (e) {}
              mountCourseNavFromList(cleanTabs);
            }
          }).catch(function() {});
      }

      var attempts = 0;
      if (courseNavTimer) { clearInterval(courseNavTimer); courseNavTimer = null; }
      courseNavTimer = setInterval(function() {
        attempts++;
        if (tryBuildNav() || attempts > 20) {
          if (courseNavTimer) { clearInterval(courseNavTimer); courseNavTimer = null; }
          if (courseNavObserver) { courseNavObserver.disconnect(); courseNavObserver = null; }
        }
      }, 250);

      var navTarget = document.getElementById('content') || document.getElementById('content-wrapper') || document.getElementById('main') || document.body;
      if (!courseNavObserver && window.MutationObserver && navTarget) {
        courseNavObserver = new MutationObserver(function() {
          if (tryBuildNav() || attempts > 20) {
            if (courseNavTimer) { clearInterval(courseNavTimer); courseNavTimer = null; }
            if (courseNavObserver) { courseNavObserver.disconnect(); courseNavObserver = null; }
          }
        });
        courseNavObserver.observe(navTarget, { childList: true, subtree: true });
      }
    }
  }


  // ── Course Shortcuts & Nickname Renaming ───────────────
  function checkCourseLandingRedirect() {}

  function applyCourseRedirectsAndRenaming() {
    safeStorageGet(['course_nicknames'], function(res) {
      var nicks = Object.assign({}, DEFAULT_COURSE_NICKNAMES, (res && res.course_nicknames) || {});

      // Specific Course Breadcrumb (only the course crumb li:nth-child(2))
      var courseCrumb = document.querySelector('#breadcrumbs li:nth-child(2) .ellipsible, #breadcrumbs li:nth-child(2) a, #breadcrumbs li:nth-child(2) span');
      if (courseCrumb) {
        var mPath = window.location.pathname.match(/^\/courses\/(\d+)/);
        var activeCId = mPath ? mPath[1] : null;
        var formattedCrumb = formatCourseCodeDisplay(courseCrumb.textContent, window.location.pathname, activeCId, nicks);
        if (formattedCrumb && formattedCrumb !== 'Course' && formattedCrumb !== courseCrumb.textContent.trim()) {
          courseCrumb.textContent = formattedCrumb;
        }
      }

      // 3. Dashboard card titles: ONLY modify title text, NEVER wipe card header content
      var cards = document.querySelectorAll('.ic-DashboardCard');
      for (var c = 0; c < cards.length; c++) {
        var cardEl = cards[c];
        var cardLink = cardEl.querySelector('a.ic-DashboardCard__link');
        var cardHref = cardLink ? (cardLink.getAttribute('href') || '') : '';
        var cardCm = cardHref.match(/\/courses\/(\d+)/);
        var cardCid = cardCm ? cardCm[1] : null;

        var titleEl = cardEl.querySelector('.ic-DashboardCard__header-title');
        if (titleEl) {
          var directTitle = titleEl.querySelector('span, a') || titleEl;
          var rawTitle = directTitle.textContent.trim();
          var cleanTitle = formatCourseCodeDisplay(rawTitle, cardHref, cardCid, nicks);
          if (cleanTitle && cleanTitle !== 'Course' && cleanTitle !== rawTitle) {
            directTitle.textContent = cleanTitle;
            if (titleEl.hasAttribute('title')) titleEl.setAttribute('title', cleanTitle);
          }
        }
      }

      // 4. Courses tray drawer links
      var trayLinks = document.querySelectorAll('.navigation-tray-container a[href*="/courses/"]');
      for (var t = 0; t < trayLinks.length; t++) {
        var tLink = trayLinks[t];
        var tHref = tLink.getAttribute('href') || '';
        var tCm = tHref.match(/\/courses\/(\d+)/);
        var tCid = tCm ? tCm[1] : null;
        if (tLink.children.length === 0) {
          var cleanTrayName = formatCourseCodeDisplay(tLink.textContent, tHref, tCid, nicks);
          if (cleanTrayName && cleanTrayName !== 'Course' && cleanTrayName !== tLink.textContent.trim()) {
            tLink.textContent = cleanTrayName;
          }
        }
      }
    });
  }

  // ── Adaptive Layout Coordinator (Quizzes, Unlocked Scrolling & Responsive Scaler) ──
  function syncCanvasLayout() {
    var header = document.getElementById('header') || document.querySelector('.ic-app-header');
    var navWidth = 84;
    if (header) {
      var rect = header.getBoundingClientRect();
      if (rect.width > 20) {
        navWidth = Math.round(rect.width);
      }
    }
    if (document.documentElement) {
      document.documentElement.style.setProperty('--vibe-nav-width', navWidth + 'px');
    }

    var url = window.location.href;
    var pathname = window.location.pathname;

    var isInbox = url.indexOf('/conversations') !== -1;
    var isQuiz = (
      url.indexOf('/quizzes') !== -1 ||
      url.indexOf('/taking') !== -1 ||
      url.indexOf('/take') !== -1 ||
      url.indexOf('quiz-lti') !== -1 ||
      (document.body && document.body.classList.contains('quizzes')) ||
      (document.body && document.body.classList.contains('full-width')) ||
      !!document.getElementById('questions') ||
      !!document.getElementById('question_list') ||
      !!document.getElementById('assessment_questions') ||
      !!document.querySelector('.quiz-submission') ||
      !!document.querySelector('iframe#tool_content') ||
      !!document.querySelector('iframe[src*="quiz"]') ||
      !!document.querySelector('[data-testid*="quiz"]') ||
      !!document.querySelector('[aria-label*="Question Navigator"]') ||
      !!document.querySelector('[aria-label*="Question list"]') ||
      !!document.querySelector('[aria-label*="question list"]')
    );

    var isDashboard = (
      (pathname === '/' || pathname === '/dashboard') &&
      !isQuiz &&
      (!!document.getElementById('dashboard') || (document.body && document.body.classList.contains('ic-dashboard-app')))
    );

    if (document.documentElement) {
      document.documentElement.classList.toggle('vibe-quiz-page', isQuiz);
      document.documentElement.classList.toggle('vibe-dashboard-page', isDashboard);
    }
    if (document.body) {
      document.body.classList.toggle('vibe-quiz-page', isQuiz);
      document.body.classList.toggle('vibe-inbox-page', isInbox);
      document.body.classList.toggle('vibe-dashboard-page', isDashboard);
    }

    // Always ensure root scroll containers allow vertical scrolling
    if (document.documentElement) {
      document.documentElement.style.removeProperty('overflow-x');
      document.documentElement.style.setProperty('overflow-y', 'auto', 'important');
    }
    if (document.body) {
      document.body.style.removeProperty('overflow-x');
      document.body.style.setProperty('overflow-y', 'auto', 'important');
    }

    var app = document.getElementById('application');
    if (app) {
      app.style.setProperty('overflow-y', 'auto', 'important');
      app.style.setProperty('height', 'auto', 'important');
    }

    var wrapper = document.getElementById('wrapper');
    if (wrapper) {
      wrapper.style.setProperty('margin-left', navWidth + 'px', 'important');
      wrapper.style.setProperty('width', 'calc(100% - ' + navWidth + 'px)', 'important');
      wrapper.style.setProperty('max-width', 'calc(100% - ' + navWidth + 'px)', 'important');
      wrapper.style.setProperty('overflow', 'visible', 'important');

      if (isQuiz) {
        wrapper.style.setProperty('padding', '0', 'important');
      }
    }

    var notRight = document.getElementById('not_right_side');
    var contentWrapper = document.getElementById('content-wrapper');
    var rightSideWrapper = document.getElementById('right-side-wrapper');

    if (isQuiz) {
      if (notRight) {
        notRight.style.setProperty('display', 'block', 'important');
        notRight.style.setProperty('width', '100%', 'important');
        notRight.style.setProperty('max-width', '100%', 'important');
        notRight.style.setProperty('margin', '0', 'important');
        notRight.style.setProperty('padding', '0', 'important');
      }
      if (contentWrapper) {
        contentWrapper.style.setProperty('display', 'block', 'important');
        contentWrapper.style.setProperty('width', '100%', 'important');
        contentWrapper.style.setProperty('max-width', '100%', 'important');
        contentWrapper.style.setProperty('flex', '1 1 100%', 'important');
        contentWrapper.style.setProperty('margin', '0', 'important');
        contentWrapper.style.setProperty('padding', '0', 'important');
        contentWrapper.style.setProperty('overflow', 'visible', 'important');
      }
      if (rightSideWrapper) {
        var hasNativeContent = !!rightSideWrapper.querySelector('#sidebar_content, table.summary, a[href*="/take"]');
        if (hasNativeContent) {
          rightSideWrapper.style.setProperty('display', 'block', 'important');
          rightSideWrapper.style.setProperty('width', '100%', 'important');
          rightSideWrapper.style.setProperty('max-width', '860px', 'important');
          rightSideWrapper.style.setProperty('margin', '0 auto', 'important');
          rightSideWrapper.style.setProperty('flex', 'none', 'important');
        } else if (!rightSideWrapper.querySelector('.vibe-sidebar-duo')) {
          rightSideWrapper.style.setProperty('display', 'none', 'important');
          rightSideWrapper.style.setProperty('width', '0', 'important');
          rightSideWrapper.style.setProperty('max-width', '0', 'important');
          rightSideWrapper.style.setProperty('flex', '0 0 0', 'important');
        }
      }

      // Ensure question navigation drawer clears the global header
      var questionDrawers = document.querySelectorAll(
        '[data-testid="question-nav"], [aria-label*="Question Navigator"], [aria-label*="Question list"], [aria-label*="question list"], aside[aria-label*="uestion"], nav[aria-label*="Question"], div[class*="QuestionNav"], div[class*="questionNav"], div[class*="question-nav"], div[class*="Drawer"], div[class*="drawer"]'
      );
      for (var d = 0; d < questionDrawers.length; d++) {
        var drawer = questionDrawers[d];
        var dStyle = window.getComputedStyle(drawer);
        if (dStyle.position === 'fixed' || dStyle.position === 'absolute') {
          var dRect = drawer.getBoundingClientRect();
          if (dRect.left < navWidth) {
            drawer.style.setProperty('left', navWidth + 'px', 'important');
          }
        }
      }

      // Ensure quiz question & submission review containers are fully scrollable
      var submissionContainers = document.querySelectorAll('.quiz-submission, #quiz-submission-version-switcher, #questions, #assessment_questions, .take_quiz_wrapper');
      for (var s = 0; s < submissionContainers.length; s++) {
        submissionContainers[s].style.setProperty('overflow-y', 'visible', 'important');
        submissionContainers[s].style.setProperty('height', 'auto', 'important');
        submissionContainers[s].style.setProperty('max-height', 'none', 'important');
      }
    } else if (!isDashboard) {
      if (rightSideWrapper && !rightSideWrapper.querySelector('.vibe-sidebar-duo')) {
        var rightSide = document.getElementById('right-side');
        if (!rightSide || rightSide.children.length === 0 || window.getComputedStyle(rightSide).display === 'none') {
          rightSideWrapper.style.setProperty('display', 'none', 'important');
          rightSideWrapper.style.setProperty('width', '0', 'important');
          rightSideWrapper.style.setProperty('flex', '0 0 0', 'important');
          if (contentWrapper) {
            contentWrapper.style.setProperty('width', '100%', 'important');
            contentWrapper.style.setProperty('max-width', '100%', 'important');
            contentWrapper.style.setProperty('flex', '1 1 100%', 'important');
          }
        }
      }
    }
  }

  function cleanupObsoleteWidgets() {
    var pop = document.getElementById('vibe-pomodoro-popover');
    if (pop) pop.remove();
    var sq = document.getElementById('vibe-pomodoro-squircle');
    if (sq) sq.remove();
    try {
      localStorage.removeItem('vibe_pomodoro_state_v5');
      localStorage.removeItem('vibe_pomodoro_state_v4');
      localStorage.removeItem('vibe_pomodoro_squircle_pos');
      localStorage.removeItem('vibe_pomodoro_squircle_size');
    } catch(e) {}
  }

  function isDashboardPage() {
    var p = (window.location.pathname || '').replace(/\/+$/, '');
    return p === '' || p === '/' || p === '/dashboard' || p === '/courses';
  }

  function sanitizeFilesAndTables() {
    // Expand gradebook details/comments rows across all table columns
    var gradeTable = document.getElementById('grades_summary');
    if (gradeTable) {
      var colTds = gradeTable.querySelectorAll('tr.comments > td[colspan], tr.grade_details > td[colspan]');
      for (var k = 0; k < colTds.length; k++) {
        if (colTds[k].getAttribute('colspan') !== '12') {
          colTds[k].setAttribute('colspan', '12');
        }
      }
    }

    var hasTables = document.querySelector(
      'div[role="grid"], div[role="table"], .ReactVirtualized__Table, .ef-main, table.ic-Table, table'
    );
    if (!hasTables) return;

    var rowsAndCells = document.querySelectorAll(
      'div[role="row"], div[role="gridcell"], div[role="cell"], div[role="columnheader"], ' +
      '.ReactVirtualized__Table__row, .ReactVirtualized__Table__rowColumn, .ReactVirtualized__Table__headerRow, ' +
      '.ef-item-row, .ef-item-row-content, .ef-header, .ef-directory-header, ' +
      'table.ic-Table tbody tr, table.ic-Table tbody td, table tbody tr, table tbody td'
    );

    for (var i = 0; i < rowsAndCells.length; i++) {
      var el = rowsAndCells[i];
      var inlineBg = el.style.backgroundColor || el.style.background;
      if (inlineBg && (
        inlineBg.includes('255, 255, 255') ||
        inlineBg.includes('#fff') ||
        inlineBg.includes('#ffffff') ||
        inlineBg.includes('white') ||
        inlineBg.includes('245, 245, 245') ||
        inlineBg.includes('250, 250, 250') ||
        inlineBg.includes('240, 240, 240')
      )) {
        el.style.removeProperty('background-color');
        el.style.removeProperty('background');
      }
    }
  }

  function applyWallpaper(url, opacity, blur) {
    var baseLayer = document.getElementById('vibe-theme-base-layer');
    if (!baseLayer) {
      baseLayer = document.createElement('div');
      baseLayer.id = 'vibe-theme-base-layer';
      (document.body || document.documentElement).appendChild(baseLayer);
    }
    var layer = document.getElementById('vibe-wallpaper-layer');
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'vibe-wallpaper-layer';
      (document.body || document.documentElement).appendChild(layer);
    }
    if (url && String(url).trim()) {
      var cleanUrl = String(url).trim().replace(/"/g, '\\"');
      layer.style.setProperty('background-image', 'url("' + cleanUrl + '")', 'important');
      var op = (opacity !== undefined && opacity !== null && !isNaN(parseInt(opacity, 10))) ? parseInt(opacity, 10) : 25;
      var bl = (blur !== undefined && blur !== null && !isNaN(parseInt(blur, 10))) ? parseInt(blur, 10) : 0;

      // Context-aware: non-dashboard content pages (files, courses, calendar, grades, etc.) get reduced opacity + more blur for readability
      var isContentPage = !isDashboardPage();
      var effectiveOp = isContentPage ? Math.min(op, 45) : op;
      var effectiveBl = isContentPage ? Math.max(bl, 15) : bl;

      layer.style.setProperty('opacity', (effectiveOp / 100).toString(), 'important');
      layer.style.setProperty('filter', 'blur(' + effectiveBl + 'px)', 'important');
      document.documentElement.classList.add('vibe-has-wallpaper');
      if (document.body) document.body.classList.add('vibe-has-wallpaper');
      try {
        localStorage.setItem('vibe_cached_wallpaper', url);
        localStorage.setItem('vibe_cached_wp_op', op);
        localStorage.setItem('vibe_cached_wp_bl', bl);
      } catch (e) {}
    } else {
      layer.style.removeProperty('background-image');
      document.documentElement.classList.remove('vibe-has-wallpaper');
      if (document.body) document.body.classList.remove('vibe-has-wallpaper');
      try {
        localStorage.removeItem('vibe_cached_wallpaper');
        localStorage.removeItem('vibe_cached_wp_op');
        localStorage.removeItem('vibe_cached_wp_bl');
      } catch (e) {}
    }

    // Sync sidebar background with canvas wallpaper if not using custom sidebar image
    safeStorageGet(['vibe_sidebar_bg_url', 'vibe_sidebar_bg_opacity', 'vibe_sidebar_bg_blur'], function(sRes) {
      applySidebarBackground(
        sRes && sRes.vibe_sidebar_bg_url,
        sRes && sRes.vibe_sidebar_bg_opacity,
        sRes && sRes.vibe_sidebar_bg_blur,
        url
      );
    });
  }

  // ── Quiz Full-Box Answer Click Delegation ────────────────────────────
  function initQuizAnswerClickDelegation() {
    document.addEventListener('click', function(e) {
      var answerEl = e.target.closest('.answer, .answer_row');
      if (!answerEl) return;
      var input = answerEl.querySelector('input[type="radio"], input[type="checkbox"]');
      if (!input || e.target === input) return;

      if (input.type === 'radio') {
        if (!input.checked) {
          input.checked = true;
          input.dispatchEvent(new Event('change', { bubbles: true }));
          input.dispatchEvent(new Event('input', { bubbles: true }));
        }
      } else if (input.type === 'checkbox') {
        if (!e.target.closest('label')) {
          input.checked = !input.checked;
          input.dispatchEvent(new Event('change', { bubbles: true }));
          input.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }
    });
  }

  var isVibeInitialized = false;
  var isObserverAttached = false;
  function bindCoursesDrawerRename() {
    var coursesNavBtn = document.getElementById('global_nav_courses_link');
    if (coursesNavBtn && !coursesNavBtn.dataset.vibeDrawerBound) {
      coursesNavBtn.dataset.vibeDrawerBound = '1';
      coursesNavBtn.addEventListener('click', function() {
        setTimeout(applyCourseRedirectsAndRenaming, 60);
        setTimeout(applyCourseRedirectsAndRenaming, 250);
        setTimeout(applyCourseRedirectsAndRenaming, 600);
      });
    }
  }
  function init() {
    if (isVibeInitialized) return;
    if (!isCanvasPage()) return;
    isVibeInitialized = true;

    applyCourseRedirectsAndRenaming();
    initQuizAnswerClickDelegation();

    // Early synchronous pass using cached preset & wallpaper (0ms)
    cleanupObsoleteWidgets();
    var resizeRaf = null;
    window.addEventListener('resize', function() {
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(function() {
        resizeRaf = null;
        syncCanvasLayout();
      });
    }, { passive: true });
    var cachedId = DEFAULT_PRESET_ID;
    var cachedWp = null, cachedOp = null, cachedBl = null, cachedSbUrl = null, cachedSbOp = null, cachedSbBl = null;
    try {
      cachedId = localStorage.getItem('vibe_cached_preset') || DEFAULT_PRESET_ID;
      cachedWp = localStorage.getItem('vibe_cached_wallpaper');
      cachedOp = localStorage.getItem('vibe_cached_wp_op');
      cachedBl = localStorage.getItem('vibe_cached_wp_bl');
      cachedSbUrl = localStorage.getItem('vibe_cached_sidebar_url');
      cachedSbOp = localStorage.getItem('vibe_cached_sidebar_op');
      cachedSbBl = localStorage.getItem('vibe_cached_sidebar_bl');
    } catch (e) {}
    fetchCanvasUserColors();
    autoAdaptContentContrast();
    applyCardHeroColors(cachedId);
    applySidebarTheme(cachedId);
    enhanceCalendarEvents(cachedId);
    initTodoReformatter(cachedId);

    if (cachedWp) {
      applyWallpaper(cachedWp, cachedOp, cachedBl);
    }

    if (cachedSbUrl || cachedWp) {
      applySidebarBackground(cachedSbUrl, cachedSbOp, cachedSbBl, cachedWp);
    }

    bindCoursesDrawerRename();

    var currentActivePresetId = DEFAULT_PRESET_ID;
    var activeThemeShortcut = { code: 'KeyD', alt: true, shift: true, ctrl: false, meta: false };

    function isTextInputTarget(el) {
      if (!el || el.nodeType !== 1) return false;
      var tag = el.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
      if (el.isContentEditable) return true;
      return typeof el.closest === 'function' && !!el.closest('[contenteditable="true"], .tox-edit-area');
    }

    function openQuickSwitcher() {
      var existing = document.getElementById('vibe-qs-backdrop');
      if (existing) {
        existing.remove();
        return;
      }

      safeStorageGet(['discovered_courses', 'course_nicknames', 'active_preset', 'saved_user_palettes'], function(res) {
        if (document.getElementById('vibe-qs-backdrop')) return;

        var backdrop = document.createElement('div');
        backdrop.id = 'vibe-qs-backdrop';
        backdrop.className = 'vibe-qs-backdrop';
        backdrop.innerHTML =
          '<div class="vibe-qs-box" role="dialog" aria-label="Quick Course Switcher">' +
            '<div class="vibe-qs-search-row">' +
              '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>' +
              '<input type="text" id="vibe-qs-input" placeholder="Jump to course, Modules, Grades, or action..." autocomplete="off">' +
              '<span class="vibe-qs-esc">ESC</span>' +
            '</div>' +
            '<div class="vibe-qs-results" id="vibe-qs-results"></div>' +
          '</div>';

        var qsInput = backdrop.querySelector('#vibe-qs-input');
        var qsResults = backdrop.querySelector('#vibe-qs-results');
        var selectedIdx = 0;
        var flatEntries = [];
        var renderedRows = [];

        function closeQs() {
          if (backdrop.parentNode) backdrop.remove();
        }

        function updateActiveRow() {
          for (var r = 0; r < renderedRows.length; r++) {
            renderedRows[r].classList.toggle('active', r === selectedIdx);
          }
          if (renderedRows[selectedIdx] && typeof renderedRows[selectedIdx].scrollIntoView === 'function') {
            renderedRows[selectedIdx].scrollIntoView({ block: 'nearest' });
          }
        }

        backdrop.addEventListener('click', function(e) {
          if (e.target === backdrop) closeQs();
        });

        var courses = (res && Array.isArray(res.discovered_courses)) ? res.discovered_courses : [];
        var nicks = (res && res.course_nicknames) || {};
        var curId = (res && res.active_preset) || currentActivePresetId || DEFAULT_PRESET_ID;
        var userPals = (res && Array.isArray(res.saved_user_palettes)) ? res.saved_user_palettes : null;

        var baseEntries = [];
        courses.forEach(function(c) {
          if (!c || !c.id) return;
          var label = nicks['c_' + c.id] || nicks[c.id] || c.name || c.code || ('Course ' + c.id);
          var sub = c.code && c.code !== label ? c.code : '';
          baseEntries.push({
            label: label,
            sub: sub,
            href: '/courses/' + c.id,
            courseId: c.id
          });
        });

        baseEntries.push({
          label: 'Toggle Dark / Light Mode',
          sub: 'Switch theme mode',
          action: function() {
            if (typeof getPairedPresetId !== 'function') return;
            var nextId = getPairedPresetId(curId, userPals);
            if (nextId && nextId !== curId) {
              currentActivePresetId = nextId;
              try { localStorage.setItem('vibe_cached_preset', nextId); } catch (err) {}
              safeStorageSet({ active_preset: nextId });
            }
          }
        });
        baseEntries.push({ label: 'Dashboard', sub: 'Canvas Home', href: '/' });
        baseEntries.push({ label: 'Calendar', sub: 'Full Schedule', href: '/calendar' });
        baseEntries.push({ label: 'Grades', sub: 'All Courses', href: '/grades' });

        function renderResults(query) {
          var q = (query || '').trim().toLowerCase();
          flatEntries = baseEntries.filter(function(ent) {
            if (!q) return true;
            return ent.label.toLowerCase().indexOf(q) !== -1 || (ent.sub && ent.sub.toLowerCase().indexOf(q) !== -1);
          }).slice(0, 12);

          if (selectedIdx >= flatEntries.length) selectedIdx = 0;
          renderedRows = [];
          var frag = document.createDocumentFragment();

          if (flatEntries.length === 0) {
            var emptyEl = document.createElement('div');
            emptyEl.className = 'vibe-qs-empty';
            emptyEl.textContent = 'No matching courses or actions';
            frag.appendChild(emptyEl);
            qsResults.replaceChildren(frag);
            return;
          }

          flatEntries.forEach(function(ent, idx) {
            var row = document.createElement('div');
            row.className = 'vibe-qs-item' + (idx === selectedIdx ? ' active' : '');

            var mainBtn = document.createElement('button');
            mainBtn.type = 'button';
            mainBtn.className = 'vibe-qs-item-main';
            var titleSpan = document.createElement('span');
            titleSpan.className = 'vibe-qs-item-title';
            titleSpan.textContent = ent.label;
            mainBtn.appendChild(titleSpan);
            if (ent.sub) {
              var subSpan = document.createElement('span');
              subSpan.className = 'vibe-qs-item-sub';
              subSpan.textContent = ent.sub;
              mainBtn.appendChild(subSpan);
            }
            mainBtn.addEventListener('click', function() {
              closeQs();
              if (ent.action) ent.action();
              else if (ent.href) window.location.href = ent.href;
            });
            row.appendChild(mainBtn);

            if (ent.courseId) {
              var tabsWrap = document.createElement('div');
              tabsWrap.className = 'vibe-qs-sublinks';
              [
                { name: 'Modules', path: '/modules' },
                { name: 'Assign', path: '/assignments' },
                { name: 'Grades', path: '/grades' }
              ].forEach(function(tab) {
                var a = document.createElement('a');
                a.href = '/courses/' + ent.courseId + tab.path;
                a.className = 'vibe-qs-pill';
                a.textContent = tab.name;
                tabsWrap.appendChild(a);
              });
              row.appendChild(tabsWrap);
            }
            renderedRows.push(row);
            frag.appendChild(row);
          });
          qsResults.replaceChildren(frag);
        }

        renderResults('');
        document.body.appendChild(backdrop);

        if (qsInput) {
          qsInput.focus();
          qsInput.addEventListener('input', function() {
            selectedIdx = 0;
            renderResults(qsInput.value);
          });
          qsInput.addEventListener('keydown', function(e) {
            if (e.isComposing || e.keyCode === 229) return;
            if (e.key === 'Escape') {
              e.preventDefault();
              closeQs();
            } else if (e.key === 'ArrowDown') {
              e.preventDefault();
              if (flatEntries.length > 0) {
                selectedIdx = (selectedIdx + 1) % flatEntries.length;
                updateActiveRow();
              }
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              if (flatEntries.length > 0) {
                selectedIdx = (selectedIdx - 1 + flatEntries.length) % flatEntries.length;
                updateActiveRow();
              }
            } else if (e.key === 'Enter') {
              e.preventDefault();
              var picked = flatEntries[selectedIdx];
              if (picked) {
                closeQs();
                if (picked.action) picked.action();
                else if (picked.href) window.location.href = picked.href;
              }
            }
          });
        }
      });
    }

    if (window === window.top) {
      document.addEventListener('keydown', function(e) {
        if (e.repeat || e.isComposing || e.keyCode === 229) return;
        var pathTarget = (typeof e.composedPath === 'function') ? e.composedPath()[0] : null;
        if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.code === 'KeyK') {
          if (isTextInputTarget(document.activeElement) || isTextInputTarget(pathTarget)) return;
          e.preventDefault();
          openQuickSwitcher();
          return;
        }
        var sc = activeThemeShortcut;
        if (!sc || !sc.code || e.code !== sc.code) return;
        if (e.altKey !== !!sc.alt || e.shiftKey !== !!sc.shift || e.ctrlKey !== !!sc.ctrl || e.metaKey !== !!sc.meta) return;
        if (isTextInputTarget(document.activeElement) || isTextInputTarget(pathTarget)) return;
        if (typeof getPairedPresetId !== 'function') return;

        e.preventDefault();
        safeStorageGet(['active_preset', 'saved_user_palettes'], function(res) {
          var curId = (res && res.active_preset) || currentActivePresetId || DEFAULT_PRESET_ID;
          var userPals = (res && Array.isArray(res.saved_user_palettes)) ? res.saved_user_palettes : null;
          var nextId = getPairedPresetId(curId, userPals);
          if (!nextId || nextId === curId) return;
          currentActivePresetId = nextId;
          try { localStorage.setItem('vibe_cached_preset', nextId); } catch (err) {}
          safeStorageSet({ active_preset: nextId });
        });
      });
    }

    safeStorageGet([
      'active_preset', 'card_radius', 'vibe_soft_night', 'vibe_accent_color',
      'vibe_wallpaper_url', 'vibe_wallpaper_opacity', 'vibe_wallpaper_blur',
      'vibe_sidebar_bg_url', 'vibe_sidebar_bg_opacity', 'vibe_sidebar_bg_blur',
      'custom_theme_colors', 'saved_user_palettes', 'vibe_open_new_tab', 'vibe_theme_shortcut', 'vibe_timezone',
      'vibe_assignment_notes', 'vibe_custom_tasks'
    ], function(res) {
      if (res && res.vibe_assignment_notes && typeof res.vibe_assignment_notes === 'object') {
        try {
          localStorage.setItem('vibe_assignment_notes', JSON.stringify(res.vibe_assignment_notes));
        } catch (e) {}
      }
      if (res && Array.isArray(res.vibe_custom_tasks)) {
        try {
          localStorage.setItem('vibe_custom_tasks', JSON.stringify(res.vibe_custom_tasks));
        } catch (e) {}
      }
      if (res && res.vibe_accent_color !== undefined) {
        applyAccentOverride(res.vibe_accent_color || '');
      }
      if (res && res.vibe_timezone) {
        activeTimeZoneSetting = res.vibe_timezone;
        try { localStorage.setItem('vibe_cached_timezone', activeTimeZoneSetting); } catch (e) {}
      }
      if (res && res.vibe_theme_shortcut && res.vibe_theme_shortcut.code) {
        activeThemeShortcut = res.vibe_theme_shortcut;
      }
      if (res && res.vibe_open_new_tab !== undefined) {
        defaultOpenNewTab = !!res.vibe_open_new_tab;
        try { localStorage.setItem('vibe_open_new_tab', defaultOpenNewTab ? 'true' : 'false'); } catch(e) {}
      }
      if (res && res.vibe_soft_night !== undefined) {
        document.documentElement.classList.toggle('vibe-soft-night', !!res.vibe_soft_night);
        try { localStorage.setItem('vibe_cached_soft_night', res.vibe_soft_night ? 'true' : 'false'); } catch (e) {}
      }
      if (res) {
        applyWallpaper(res.vibe_wallpaper_url, res.vibe_wallpaper_opacity, res.vibe_wallpaper_blur);
        applySidebarBackground(
          res.vibe_sidebar_bg_url,
          res.vibe_sidebar_bg_opacity,
          res.vibe_sidebar_bg_blur,
          res.vibe_wallpaper_url
        );
      }
      var presetId = (res && res.active_preset) || DEFAULT_PRESET_ID;
      currentActivePresetId = presetId;
      try { localStorage.setItem('vibe_cached_preset', presetId); } catch (e) {}
      var catalog = (typeof PRESETS !== 'undefined') ? Object.assign({}, PRESETS) : {};

      // Register any saved user palettes into catalog & PRESETS so sidebar/calendar/GPA resolve user-pal-* cleanly
      var userPals = (res && Array.isArray(res.saved_user_palettes)) ? res.saved_user_palettes : null;
      if (Array.isArray(userPals)) {
        userPals.forEach(function(up) {
          if (up && up.id && up.colors) {
            catalog[up.id] = up;
            if (typeof PRESETS !== 'undefined') PRESETS[up.id] = up;
          }
        });
      }

      var preset = catalog[presetId] || catalog[DEFAULT_PRESET_ID];
      if (preset) {
        if (presetId.indexOf('custom') !== -1 && res && res.custom_theme_colors) {
          var customC = res.custom_theme_colors[presetId] ||
            (res.custom_theme_colors['background-0'] ? res.custom_theme_colors : null);
          if (customC) {
            preset = Object.assign({}, preset, { colors: Object.assign({}, preset.colors, customC) });
            if (typeof PRESETS !== 'undefined' && PRESETS[presetId]) {
              PRESETS[presetId] = preset;
            }
          }
        }
        applyPresetTheme(preset);
      }
      if (res && res.card_radius !== undefined && res.card_radius !== null) {
        var r0 = parseInt(res.card_radius, 10);
        if (!isNaN(r0)) {
          document.documentElement.style.setProperty('--bc-card-radius', r0 + 'px');
          try { localStorage.setItem('vibe_cached_radius', r0); } catch (e) {}
        }
      }
      applyCardHeroColors(presetId);
      applySidebarTheme(presetId);
      enhanceCalendarEvents(presetId);
      initTodoReformatter(presetId);
      injectCourseNavBar(presetId);
      mountAssignmentPageNoteCard();
      if (!window.__vibeNoteNavBound) {
        window.__vibeNoteNavBound = true;
        window.addEventListener('popstate', function() { setTimeout(mountAssignmentPageNoteCard, 120); });
        window.addEventListener('hashchange', function() { setTimeout(mountAssignmentPageNoteCard, 120); });
      }
      cleanupObsoleteWidgets();
      syncCanvasLayout();
    });

    if (isExtensionContextValid() && chrome.storage && chrome.storage.onChanged) {
      try {
        chrome.storage.onChanged.addListener(function(changes, area) {
          if (area === 'local' && isExtensionContextValid()) {
            if (changes.vibe_assignment_notes && changes.vibe_assignment_notes.newValue) {
              try {
                localStorage.setItem('vibe_assignment_notes', JSON.stringify(changes.vibe_assignment_notes.newValue));
              } catch (e) {}
              var pageCard = document.getElementById('vibe-page-note-card');
              if (pageCard) {
                var pKey = pageCard.getAttribute('data-note-key');
                var pIn = pageCard.querySelector('#vibe-page-note-input');
                if (pKey && pIn && document.activeElement !== pIn) {
                  pIn.value = changes.vibe_assignment_notes.newValue[pKey] || '';
                }
              }
            }
            if (changes.vibe_open_new_tab !== undefined) {
              defaultOpenNewTab = !!changes.vibe_open_new_tab.newValue;
              try { localStorage.setItem('vibe_open_new_tab', defaultOpenNewTab ? 'true' : 'false'); } catch(e) {}
            }
            if (changes.vibe_soft_night !== undefined) {
              document.documentElement.classList.toggle('vibe-soft-night', !!changes.vibe_soft_night.newValue);
              try { localStorage.setItem('vibe_cached_soft_night', changes.vibe_soft_night.newValue ? 'true' : 'false'); } catch (e) {}
            }
            if (changes.vibe_wallpaper_url) {
              safeStorageGet(['vibe_wallpaper_url', 'vibe_wallpaper_opacity', 'vibe_wallpaper_blur'], function(res) {
                applyWallpaper(
                  res && res.vibe_wallpaper_url,
                  res && res.vibe_wallpaper_opacity,
                  res && res.vibe_wallpaper_blur
                );
              });
            } else if (changes.vibe_wallpaper_opacity || changes.vibe_wallpaper_blur) {
              var wpLayer = document.getElementById('vibe-wallpaper-layer');
              if (wpLayer) {
                var isContentPage = !isDashboardPage();
                if (changes.vibe_wallpaper_opacity && changes.vibe_wallpaper_opacity.newValue !== undefined) {
                  var op = parseInt(changes.vibe_wallpaper_opacity.newValue, 10);
                  var effOp = isContentPage ? Math.min(op, 45) : op;
                  wpLayer.style.setProperty('opacity', (effOp / 100).toString(), 'important');
                  try { localStorage.setItem('vibe_cached_wp_op', op); } catch (e) {}
                }
                if (changes.vibe_wallpaper_blur && changes.vibe_wallpaper_blur.newValue !== undefined) {
                  var bl = parseInt(changes.vibe_wallpaper_blur.newValue, 10);
                  var effBl = isContentPage ? Math.max(bl, 15) : bl;
                  wpLayer.style.setProperty('filter', 'blur(' + effBl + 'px)', 'important');
                  try { localStorage.setItem('vibe_cached_wp_bl', bl); } catch (e) {}
                }
              }
            }
            if (changes.vibe_sidebar_bg_url) {
              safeStorageGet([
                'vibe_sidebar_bg_url', 'vibe_sidebar_bg_opacity', 'vibe_sidebar_bg_blur', 'vibe_wallpaper_url'
              ], function(res) {
                applySidebarBackground(
                  res && res.vibe_sidebar_bg_url,
                  res && res.vibe_sidebar_bg_opacity,
                  res && res.vibe_sidebar_bg_blur,
                  res && res.vibe_wallpaper_url
                );
              });
            } else if (changes.vibe_sidebar_bg_opacity || changes.vibe_sidebar_bg_blur) {
              var sbImg = document.querySelector('#vibe-sidebar-bg-layer .vibe-sidebar-bg-img');
              if (sbImg) {
                if (changes.vibe_sidebar_bg_opacity && changes.vibe_sidebar_bg_opacity.newValue !== undefined) {
                  var sOp = parseInt(changes.vibe_sidebar_bg_opacity.newValue, 10);
                  sbImg.style.setProperty('opacity', (sOp / 100).toString(), 'important');
                  try { localStorage.setItem('vibe_cached_sidebar_op', sOp); } catch (e) {}
                }
                if (changes.vibe_sidebar_bg_blur && changes.vibe_sidebar_bg_blur.newValue !== undefined) {
                  var sBl = parseInt(changes.vibe_sidebar_bg_blur.newValue, 10);
                  sbImg.style.setProperty('filter', 'blur(' + sBl + 'px)', 'important');
                  try { localStorage.setItem('vibe_cached_sidebar_bl', sBl); } catch (e) {}
                }
              }
            }
            if (changes.custom_theme_colors) {
              safeStorageGet(['active_preset', 'custom_theme_colors'], function(res) {
                var pId = (res && res.active_preset) || DEFAULT_PRESET_ID;
                if (pId.indexOf('custom') !== -1) {
                  var catalog = (typeof PRESETS !== 'undefined') ? PRESETS : {};
                  var p = catalog[pId];
                  if (p) {
                    var customC = (res && res.custom_theme_colors && res.custom_theme_colors[pId]) ||
                      (res && res.custom_theme_colors && res.custom_theme_colors['background-0'] ? res.custom_theme_colors : null);
                    var merged = customC ? Object.assign({}, p, { colors: Object.assign({}, p.colors, customC) }) : p;
                    applyPresetTheme(merged);
                    applyCardHeroColors(pId);
                    applySidebarTheme(pId);
                  }
                }
              });
            }
            if (changes.course_images) {
              safeStorageGet(['active_preset'], function(res) {
                var pId = (res && res.active_preset) || DEFAULT_PRESET_ID;
                applyCardHeroColors(pId);
              });
            }
            syncCanvasLayout();
            if (changes.vibe_timezone) {
              activeTimeZoneSetting = changes.vibe_timezone.newValue || 'auto';
              try { localStorage.setItem('vibe_cached_timezone', activeTimeZoneSetting); } catch (e) {}
              safeStorageGet(['active_preset'], function(tzRes) {
                var tzPid = (tzRes && tzRes.active_preset) || currentActivePresetId || DEFAULT_PRESET_ID;
                applyCardHeroColors(tzPid);
                initTodoReformatter(tzPid);
              });
            }
            if (changes.vibe_theme_shortcut && changes.vibe_theme_shortcut.newValue && changes.vibe_theme_shortcut.newValue.code) {
              activeThemeShortcut = changes.vibe_theme_shortcut.newValue;
            }
            if (changes.vibe_custom_tasks && Array.isArray(changes.vibe_custom_tasks.newValue)) {
              var nextCtJson = JSON.stringify(changes.vibe_custom_tasks.newValue);
              var curCtJson = '';
              try { curCtJson = localStorage.getItem('vibe_custom_tasks') || ''; } catch (e) {}
              if (nextCtJson !== curCtJson) {
                try { localStorage.setItem('vibe_custom_tasks', nextCtJson); } catch (e) {}
                initTodoReformatter(currentActivePresetId || DEFAULT_PRESET_ID);
              }
            }
            if (changes.vibe_accent_color !== undefined) {
              var nextAcc = changes.vibe_accent_color.newValue || '';
              applyAccentOverride(nextAcc);
              if (!nextAcc) {
                var catNow = (typeof PRESETS !== 'undefined') ? PRESETS : {};
                var pNow = catNow[currentActivePresetId] || catNow[DEFAULT_PRESET_ID];
                if (pNow) applyPresetTheme(pNow);
              }
            }
            if (changes.vibe_full_reset_signal) {
              try {
                [
                  'vibe_dismissed_tasks_v2', 'vibe_dismissed_graded_v1', 'vibe_completed_tasks_v1',
                  'vibe_reopened_completed_v1', 'vibe_custom_tasks', 'vibe_assignment_notes',
                  'vibe_cached_preset', 'vibe_cached_radius', 'vibe_cached_soft_night', 'vibe_cached_timezone',
                  'vibe_cached_accent_color', 'vibe_open_new_tab', 'vibe_cached_wallpaper',
                  'vibe_cached_wp_op', 'vibe_cached_wp_bl', 'vibe_cached_sidebar_url',
                  'vibe_cached_sidebar_op', 'vibe_cached_sidebar_bl', 'vibe_cached_upcoming_v1',
                  'vibe_cached_graded_v1', 'vibe_cloud_done_ids', 'vibe_last_phone_autosync'
                ].forEach(function(k) { localStorage.removeItem(k); });
              } catch (e) {}
              activeAccentOverride = '';
              cachedPlannerItems = null;
              lastPlannerFetchTime = 0;
              cachedGradedItems = null;
              lastGradedFetchTime = 0;
              var defP = (typeof PRESETS !== 'undefined') ? PRESETS[DEFAULT_PRESET_ID] : null;
              if (defP) applyPresetTheme(defP);
              applyWallpaper('', 25, 0);
              applySidebarBackground('', 15, 16, '');
              applyCardHeroColors(DEFAULT_PRESET_ID);
              initTodoReformatter(DEFAULT_PRESET_ID);
              renderGpaSchoolCard(DEFAULT_PRESET_ID);
            }
            if (changes.active_preset && changes.active_preset.newValue) {
              var newId = changes.active_preset.newValue;
              currentActivePresetId = newId;
              try { localStorage.setItem('vibe_cached_preset', newId); } catch (e) {}
              safeStorageGet(['saved_user_palettes', 'custom_theme_colors'], function(spRes) {
                var catalog = (typeof PRESETS !== 'undefined') ? Object.assign({}, PRESETS) : {};
                var userPals = (spRes && Array.isArray(spRes.saved_user_palettes)) ? spRes.saved_user_palettes : null;
                if (Array.isArray(userPals)) {
                  userPals.forEach(function(up) {
                    if (up && up.id && up.colors) {
                      catalog[up.id] = up;
                      if (typeof PRESETS !== 'undefined') PRESETS[up.id] = up;
                    }
                  });
                }
                var p = catalog[newId] || catalog[DEFAULT_PRESET_ID];
                if (p && newId.indexOf('custom') !== -1 && spRes && spRes.custom_theme_colors) {
                  var customC = spRes.custom_theme_colors[newId] || (spRes.custom_theme_colors['background-0'] ? spRes.custom_theme_colors : null);
                  if (customC) {
                    p = Object.assign({}, p, { colors: Object.assign({}, p.colors, customC) });
                    if (typeof PRESETS !== 'undefined') PRESETS[newId] = p;
                  }
                }
                playInkTransition(p, function() {
                  if (p) applyPresetTheme(p);
                  applyCardHeroColors(newId);
                  applySidebarTheme(newId);
                  enhanceCalendarEvents(newId);
                  initTodoReformatter(newId);
                  var oldNav = document.getElementById('vibe-course-nav');
                  if (oldNav) oldNav.remove();
                  injectCourseNavBar(newId);
                  applyCourseRedirectsAndRenaming();
                });
              });
            }
            if (changes.course_nicknames) {
              safeStorageGet(['active_preset'], function(res) {
                var pId = (res && res.active_preset) || DEFAULT_PRESET_ID;
                applyCardHeroColors(pId);
                initTodoReformatter(pId);
                applyCourseRedirectsAndRenaming();
              });
            }
            if (changes.card_radius && changes.card_radius.newValue !== undefined) {
              var r = parseInt(changes.card_radius.newValue, 10);
              if (!isNaN(r)) {
                document.documentElement.style.setProperty('--bc-card-radius', r + 'px');
                try { localStorage.setItem('vibe_cached_radius', r); } catch (e) {}
              }
            }
            if (changes.vibe_restore_signal) {
              safeStorageGet(['active_preset'], function(res) {
                var pId = (res && res.active_preset) || DEFAULT_PRESET_ID;
                restoreAllDismissedItems(pId);
              });
            }
            if (changes.vibe_show_gpa !== undefined || changes.vibe_gpa_bg_color !== undefined) {
              safeStorageGet(['active_preset'], function(res) {
                var pId = (res && res.active_preset) || DEFAULT_PRESET_ID;
                renderGpaSchoolCard(pId);
              });
            }
          }
        });
      } catch (e) {}
    }

    if (isExtensionContextValid() && chrome.runtime && chrome.runtime.onMessage) {
      try {
        chrome.runtime.onMessage.addListener(function(msg, sender, sendResponse) {
          if (!msg) return;
          if (msg.action === 'restore_tasks' || msg.type === 'RESTORE_TASKS') {
            safeStorageGet(['active_preset'], function(res) {
              restoreAllDismissedItems(res && res.active_preset ? res.active_preset : DEFAULT_PRESET_ID);
            });
            return;
          }
          if (msg.action === 'full_reset' || msg.type === 'FULL_RESET') {
            try {
              localStorage.removeItem('vibe_dismissed_tasks_v2');
              localStorage.removeItem('vibe_dismissed_graded_v1');
              localStorage.removeItem('vibe_completed_tasks_v1');
              localStorage.removeItem('vibe_custom_nicknames');
              localStorage.removeItem('vibe_custom_photos');
              localStorage.removeItem('vibe_cached_preset');
              localStorage.removeItem('vibe_cached_radius');
              localStorage.removeItem('vibe_cached_wp_url');
              localStorage.removeItem('vibe_cached_wallpaper');
              localStorage.removeItem('vibe_cached_sidebar_url');
            } catch (e) {}
            cachedPlannerItems = null;
            lastPlannerFetchTime = 0;
            cachedGradedItems = null;
            lastGradedFetchTime = 0;
            init();
            return;
          }
          if (msg.type !== 'VIBE_LIVE_PARAM') return;
          if (msg.key === 'vibe_wallpaper_opacity') {
            var op = parseInt(msg.value, 10);
            var wpLayer = document.getElementById('vibe-wallpaper-layer');
            if (wpLayer) {
              var isContentPage = !isDashboardPage();
              var effOp = isContentPage ? Math.min(op, 45) : op;
              wpLayer.style.setProperty('opacity', (effOp / 100).toString(), 'important');
              try { localStorage.setItem('vibe_cached_wp_op', op); } catch(e) {}
            }
          } else if (msg.key === 'vibe_wallpaper_blur') {
            var bl = parseInt(msg.value, 10);
            var wpLayer = document.getElementById('vibe-wallpaper-layer');
            if (wpLayer) {
              var isContentPage = !isDashboardPage();
              var effBl = isContentPage ? Math.max(bl, 15) : bl;
              wpLayer.style.setProperty('filter', 'blur(' + effBl + 'px)', 'important');
              try { localStorage.setItem('vibe_cached_wp_bl', bl); } catch(e) {}
            }
          } else if (msg.key === 'vibe_sidebar_bg_opacity') {
            var sImg = document.querySelector('#vibe-sidebar-bg-layer .vibe-sidebar-bg-img');
            if (sImg) {
              var sOp = parseInt(msg.value, 10);
              sImg.style.setProperty('opacity', (sOp / 100).toString(), 'important');
              try { localStorage.setItem('vibe_cached_sidebar_op', sOp); } catch(e) {}
            }
          } else if (msg.key === 'vibe_sidebar_bg_blur') {
            var sImg = document.querySelector('#vibe-sidebar-bg-layer .vibe-sidebar-bg-img');
            if (sImg) {
              var sBl = parseInt(msg.value, 10);
              sImg.style.setProperty('filter', 'blur(' + sBl + 'px)', 'important');
              try { localStorage.setItem('vibe_cached_sidebar_bl', sBl); } catch(e) {}
            }
          } else if (msg.key === 'card_radius') {
            var r = parseInt(msg.value, 10);
            if (!isNaN(r)) {
              document.documentElement.style.setProperty('--bc-card-radius', r + 'px');
              try { localStorage.setItem('vibe_cached_radius', r); } catch(e) {}
            }
          } else if (msg.key === 'vibe_show_gpa') {
            safeStorageGet(['active_preset'], function(res) {
              var activeId = (res && res.active_preset) || localStorage.getItem('vibe_cached_preset') || DEFAULT_PRESET_ID;
              renderGpaSchoolCard(activeId);
            });
          } else if (msg.key === 'vibe_accent_color') {
            applyAccentOverride(msg.value || '');
            if (!msg.value) {
              var catAcc = (typeof PRESETS !== 'undefined') ? PRESETS : {};
              var pAcc = catAcc[currentActivePresetId] || catAcc[DEFAULT_PRESET_ID];
              if (pAcc) applyPresetTheme(pAcc);
            }
          } else if (msg.key === 'vibe_gpa_bg_color') {
            var gpaHero = document.querySelector('#vibe-gpa-school-card .vibe-gpa-hero');
            if (gpaHero) {
              if (msg.value) {
                gpaHero.style.background = msg.value;
              } else {
                safeStorageGet(['active_preset'], function(res) {
                  var activeId = (res && res.active_preset) || localStorage.getItem('vibe_cached_preset') || DEFAULT_PRESET_ID;
                  var catalog = (typeof PRESETS !== 'undefined') ? PRESETS : {};
                  var p = catalog[activeId] || catalog[DEFAULT_PRESET_ID];
                  var accent = (p && p.colors && (p.colors.accent || p.colors.links)) || '#457354';
                  gpaHero.style.background = 'linear-gradient(135deg,' + accent + 'dd 0%,' + accent + '88 100%)';
                });
              }
            }
          }
        });
      } catch (e) {}
    }
  }

  var observerTimeout = null;
  var isApplyingTheme = false;
  function attachObserver() {
    if (isObserverAttached || !isCanvasPage()) return;
    var root = document.getElementById('application') || document.getElementById('main') || document.body;
    if (!root) return;
    isObserverAttached = true;
    var observer = new MutationObserver(function(mutations) {
      if (isApplyingTheme) return;

      var hasForeignMutation = false;
      for (var m = 0; m < mutations.length; m++) {
        var t = mutations[m].target;
        var el = (t && t.nodeType === 1) ? t : (t && t.parentElement);
        if (!el || typeof el.closest !== 'function') continue;
        if (
          el.closest('#vibe-side-duo') ||
          el.closest('#vibe-course-nav') ||
          el.closest('#canvas-vibe-dynamic-styles') ||
          el.closest('.vibe-toast') ||
          el.closest('#vibe-undo-toast') ||
          el.closest('#vibe-wallpaper-layer') ||
          el.closest('#vibe-sidebar-bg-layer') ||
          el.closest('#vibe-gpa-school-card') ||
          el.closest('#vibe-gpa-modal-backdrop') ||
          el.closest('#vibe-qs-backdrop') ||
          el.closest('#vibe-photo-modal-overlay') ||
          el.closest('.vibe-card-due-section') ||
          el.closest('.vibe-card-grade-badge') ||
          el.closest('#vibe-custom-task-backdrop') ||
          el.closest('#vibe-quick-note-backdrop') ||
          el.closest('#vibe-page-note-card') ||
          el.closest('#vibe-cal-stack-menu') ||
          el.closest('.vibe-cal-stack-pill') ||
          el.closest('.vibe-cal-now-line') ||
          el.closest('.vibe-cal-now-guide')
        ) {
          continue;
        }
        hasForeignMutation = true;
        break;
      }
      if (!hasForeignMutation) return;

      if (observerTimeout) clearTimeout(observerTimeout);
      observerTimeout = setTimeout(function() {
        if (document.hidden || !isExtensionContextValid()) return;
        safeStorageGet([
          'active_preset', 'custom_theme_colors',
          'vibe_sidebar_bg_url', 'vibe_sidebar_bg_opacity', 'vibe_sidebar_bg_blur', 'vibe_wallpaper_url'
        ], function(res) {
          var activeId = (res && res.active_preset) || DEFAULT_PRESET_ID;
          try { if (!res || !res.active_preset) activeId = localStorage.getItem('vibe_cached_preset') || DEFAULT_PRESET_ID; } catch (e) {}
          isApplyingTheme = true;
          try {
            hideNativeTodoList();
            applyCourseRedirectsAndRenaming();
            applyCardHeroColors(activeId);
            applySidebarTheme(activeId);
            applySidebarBackground(
              res && res.vibe_sidebar_bg_url,
              res && res.vibe_sidebar_bg_opacity,
              res && res.vibe_sidebar_bg_blur,
              res && res.vibe_wallpaper_url
            );
            enhanceCalendarEvents(activeId);
            initTodoReformatter(activeId);
            syncCanvasLayout();
            sanitizeFilesAndTables();
            autoAdaptContentContrast();
            if (window.location.pathname.match(/^\/courses\/\d+/) && !document.getElementById('vibe-course-nav')) {
              injectCourseNavBar(activeId);
            }
          } finally {
            setTimeout(function() { isApplyingTheme = false; }, 180);
          }
        });
      }, 280);
    });

    observer.observe(root, { childList: true, subtree: true });
  }

  var activeMountInterval = null;
  function startMountRetentionGuard() {
    if (isSubframe || activeMountInterval) return;
    var mountAttempts = 0;
    var stableTicks = 0;
    activeMountInterval = setInterval(function() {
      mountAttempts++;
      if (mountAttempts > 40) {
        clearInterval(activeMountInterval);
        activeMountInterval = null;
        return;
      }

      var rightSide = document.getElementById('right-side') || document.getElementById('right-side-wrapper');
      var duo = document.getElementById('vibe-side-duo');
      var appHeader = document.querySelector('header#header, .ic-app-header');
      var expectsDuo = isDashboardPage() || /^\/courses\/\d+\/?$/.test(window.location.pathname || '');
      var isHeaderSettled = !appHeader || !!appHeader.querySelector('#vibe-sidebar-bg-layer');
      var isDuoSettled = !expectsDuo || !rightSide || (!!duo && rightSide.contains(duo) && !!duo.querySelector('#vibe-todo-widget'));

      if (isHeaderSettled && isDuoSettled) {
        stableTicks++;
        if (stableTicks >= 3) {
          clearInterval(activeMountInterval);
          activeMountInterval = null;
          return;
        }
      } else {
        stableTicks = 0;
      }

      if (expectsDuo && rightSide && (!duo || !rightSide.contains(duo) || !duo.querySelector('#vibe-todo-widget'))) {
        safeStorageGet(['active_preset'], function(res) {
          var activeId = (res && res.active_preset) || localStorage.getItem('vibe_cached_preset') || DEFAULT_PRESET_ID;
          initTodoReformatter(activeId);
        });
      } else if (rightSide && duo) {
        hideNativeTodoList(rightSide);
      }

      if (appHeader && !appHeader.querySelector('#vibe-sidebar-bg-layer')) {
        safeStorageGet([
          'active_preset', 'vibe_sidebar_bg_url', 'vibe_sidebar_bg_opacity', 'vibe_sidebar_bg_blur', 'vibe_wallpaper_url'
        ], function(res) {
          var activeId = (res && res.active_preset) || localStorage.getItem('vibe_cached_preset') || DEFAULT_PRESET_ID;
          applySidebarTheme(activeId);
          applySidebarBackground(
            res && res.vibe_sidebar_bg_url,
            res && res.vibe_sidebar_bg_opacity,
            res && res.vibe_sidebar_bg_blur,
            res && res.vibe_wallpaper_url
          );
        });
      }
    }, 150);
  }

  function attachNavigationListeners() {
    function handleRouteTransition() {
      cleanupObsoleteWidgets();
      syncCanvasLayout();
      checkCourseLandingRedirect();
      applyCourseRedirectsAndRenaming();
      sanitizeFilesAndTables();
      safeStorageGet([
        'active_preset', 'vibe_sidebar_bg_url', 'vibe_sidebar_bg_opacity', 'vibe_sidebar_bg_blur',
        'vibe_wallpaper_url', 'vibe_wallpaper_opacity', 'vibe_wallpaper_blur'
      ], function(res) {
        var activeId = (res && res.active_preset) || localStorage.getItem('vibe_cached_preset') || DEFAULT_PRESET_ID;
        // Re-apply wallpaper so course vs dashboard context-aware opacity kicks in
        if (res) {
          applyWallpaper(res.vibe_wallpaper_url, res.vibe_wallpaper_opacity, res.vibe_wallpaper_blur);
        }
        initTodoReformatter(activeId);
        applySidebarTheme(activeId);
        applySidebarBackground(
          res && res.vibe_sidebar_bg_url,
          res && res.vibe_sidebar_bg_opacity,
          res && res.vibe_sidebar_bg_blur,
          res && res.vibe_wallpaper_url
        );
        sanitizeFilesAndTables();
        autoAdaptContentContrast();
        if (window.location.pathname.match(/^\/courses\/\d+/)) {
          if (!document.getElementById('vibe-course-nav')) {
            injectCourseNavBar(activeId);
          } else {
            updateActiveCourseNavPill();
          }
        }
      });
    }

    try {
      var origPush = history.pushState;
      if (origPush) {
        history.pushState = function() {
          var ret = origPush.apply(this, arguments);
          setTimeout(handleRouteTransition, 40);
          return ret;
        };
      }
      var origReplace = history.replaceState;
      if (origReplace) {
        history.replaceState = function() {
          var ret = origReplace.apply(this, arguments);
          setTimeout(handleRouteTransition, 40);
          return ret;
        };
      }
    } catch (e) {}

    window.addEventListener('popstate', handleRouteTransition);
    window.addEventListener('hashchange', handleRouteTransition);
  }

  // Instant 0ms execution at document_start
  init();
  sanitizeFilesAndTables();
  if (!isSubframe) {
    attachObserver();
    startMountRetentionGuard();
    attachNavigationListeners();
  }

  // Backup pass when DOM is fully loaded
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() {
      init();
      bindCoursesDrawerRename();
      sanitizeFilesAndTables();
      autoAdaptContentContrast();
      if (!isSubframe) {
        attachObserver();
        startMountRetentionGuard();
      }
    });
  } else {
    bindCoursesDrawerRename();
    autoAdaptContentContrast();
  }
  window.addEventListener('load', function() {
    autoAdaptContentContrast();
    setTimeout(autoAdaptContentContrast, 500);
    setTimeout(autoAdaptContentContrast, 1500);
  });

  if (!window.__vibeCalDismissGuard) {
    window.__vibeCalDismissGuard = true;
    var justClosedPopoverAt = 0;
    var lastClickedEventRect = null;
    var suppressNextFcEventRect = false;
    function getOpenCalPopover() {
      var list = document.querySelectorAll('.event-details[id^="popover-"], .qtip');
      for (var i = 0; i < list.length; i++) {
        if (list[i].offsetWidth > 0 && list[i].offsetHeight > 0 && !list[i].closest('.ui-dialog')) {
          return list[i];
        }
      }
      return null;
    }
    function closeCalPopover(pop) {
      if (!pop) return;
      var closeBtn = pop.querySelector('.popover_close, .x-close-link, a[aria-label="Close"], .close_event_link, .qtip-close, button[aria-label="Close"], [title="Close"]');
      if (closeBtn) closeBtn.click();
      else pop.style.display = 'none';
    }
    function computeCalPopoverPos(rect, popH) {
      var popW = Math.min(400, window.innerWidth - 24);
      var h = popH || 260;
      var openLeft = false;
      var left = rect.right + 10;
      if (left + popW > window.innerWidth - 12) {
        left = rect.left - popW - 10;
        openLeft = true;
      }
      if (left < 12) left = Math.max(12, Math.min(window.innerWidth - popW - 12, rect.left));
      var top = rect.top;
      var flippedUp = false;
      if (top + h > window.innerHeight - 12) {
        top = Math.max(12, window.innerHeight - h - 12);
        flippedUp = true;
      }
      var origin = (flippedUp ? 'bottom ' : 'top ') + (openLeft ? 'right' : 'left');
      return { left: Math.round(left) + 'px', top: Math.round(top) + 'px', origin: origin };
    }
    function primeCalPopoverPos(rect) {
      if (!rect) return;
      var pos = computeCalPopoverPos(rect, 280);
      document.documentElement.style.setProperty('--vibe-cal-pop-x', pos.left);
      document.documentElement.style.setProperty('--vibe-cal-pop-y', pos.top);
      document.documentElement.style.setProperty('--vibe-cal-pop-origin', pos.origin);
    }
    function anchorCalPopover(pop, rect) {
      if (!pop || !rect) return;
      var pos = computeCalPopoverPos(rect, pop.offsetHeight || 260);
      // CSS custom properties win over Canvas's non-!important jQuery .css({top,left}) permanently!
      if (pop.style.getPropertyValue('--vibe-pop-x') !== pos.left) {
        pop.style.setProperty('--vibe-pop-x', pos.left);
      }
      if (pop.style.getPropertyValue('--vibe-pop-y') !== pos.top) {
        pop.style.setProperty('--vibe-pop-y', pos.top);
      }
      if (pop.style.getPropertyValue('--vibe-cal-pop-origin') !== pos.origin) {
        pop.style.setProperty('--vibe-cal-pop-origin', pos.origin);
      }
      if (pop.getAttribute('data-vibe-anchored') !== '1') {
        pop.setAttribute('data-vibe-anchored', '1');
      }
    }
    function upgradeCalendarToolbarIcons() {
      var prev = document.querySelector('.calendar_navigator .navigate_prev');
      if (prev && !prev.querySelector('svg')) {
        var pIcon = prev.querySelector('i');
        if (pIcon) pIcon.outerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"></polyline></svg>';
      }
      var next = document.querySelector('.calendar_navigator .navigate_next');
      if (next && !next.querySelector('svg')) {
        var nIcon = next.querySelector('i');
        if (nIcon) nIcon.outerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"></polyline></svg>';
      }
      var addBtn = document.querySelector('#create_new_event_link');
      if (addBtn && !addBtn.querySelector('svg')) {
        var aIcon = addBtn.querySelector('i');
        if (aIcon) aIcon.outerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>';
      }
    }
    if (window.location.pathname.indexOf('/calendar') !== -1) {
      setTimeout(upgradeCalendarToolbarIcons, 200);
      setTimeout(upgradeCalendarToolbarIcons, 900);
    }
    if (window.location.pathname.indexOf('/calendar') !== -1 && typeof MutationObserver !== 'undefined') {
      var activeStackPill = null;
      var isCollapsingStacks = false;
      var closeStackMenu = function(immediate) {
        var existing = document.getElementById('vibe-cal-stack-menu');
        if (activeStackPill) {
          activeStackPill.setAttribute('aria-expanded', 'false');
          activeStackPill = null;
        }
        if (!existing) return;
        if (immediate || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) {
          existing.remove();
          return;
        }
        if (existing.getAttribute('data-closing') === '1') return;
        existing.removeAttribute('id');
        existing.setAttribute('data-closing', '1');
        var anims = (typeof existing.getAnimations === 'function') ? existing.getAnimations() : [];
        var done = false;
        var finishRemove = function() {
          if (done) return;
          done = true;
          if (existing.parentNode) existing.remove();
        };
        if (anims.length > 0 && typeof Promise !== 'undefined') {
          Promise.allSettled(anims.map(function(a) { return a.finished; })).then(finishRemove);
        }
        setTimeout(finishRemove, 210);
      };
      var collapseWeekOverlaps = function() {
        if (isCollapsingStacks) return;
        var containers = document.querySelectorAll('#calendar-app .fc-time-grid .fc-event-container');
        if (!containers || !containers.length) return;
        closeStackMenu(true);
        isCollapsingStacks = true;
        try {
          containers.forEach(function(cont) {
            cont.querySelectorAll('.vibe-cal-stack-pill').forEach(function(p) { p.remove(); });
            var evs = Array.from(cont.querySelectorAll('.fc-time-grid-event'));
            evs.forEach(function(el) {
              if (el.getAttribute('data-vibe-stacked') === '1') {
                el.style.removeProperty('display');
                el.style.removeProperty('visibility');
                el.style.removeProperty('pointer-events');
                el.removeAttribute('data-vibe-stacked');
              }
            });
            if (evs.length < 2) return;
            var contRect = cont.getBoundingClientRect();
            var parsed = [];
            evs.forEach(function(el) {
              if (!el.offsetParent) return;
              var r = el.getBoundingClientRect();
              if (r.height <= 0) return;
              var topPx = Math.round(r.top - contRect.top);
              var tEl = el.querySelector('.fc-time');
              var timeKey = tEl ? tEl.textContent.trim().toLowerCase() : '';
              parsed.push({ el: el, top: topPx, height: Math.round(r.height), timeKey: timeKey });
            });
            if (parsed.length < 2) return;
            parsed.sort(function(a, b) { return a.top - b.top; });

            var groups = [];
            parsed.forEach(function(item) {
              var last = groups[groups.length - 1];
              var sameTimeClose = !!(last && item.timeKey && last.timeKey === item.timeKey && Math.abs(item.top - last.top) <= 44);
              var posClose = !!(last && Math.abs(item.top - last.top) <= 22);
              if (sameTimeClose || posClose) {
                last.items.push(item.el);
                if (item.height > last.height) last.height = item.height;
              } else {
                groups.push({ top: item.top, height: item.height, timeKey: item.timeKey, items: [item.el] });
              }
            });

            groups.forEach(function(grp) {
              if (grp.items.length < 2) return;
              var colors = [];
              var timeStr = '';
              grp.items.forEach(function(evEl) {
                evEl.setAttribute('data-vibe-stacked', '1');
                evEl.style.setProperty('display', 'none', 'important');
                var cs = getComputedStyle(evEl);
                var c = cs.borderLeftColor || cs.borderColor || 'rgb(184, 83, 56)';
                if (c && colors.indexOf(c) === -1) colors.push(c);
                if (!timeStr) {
                  var tEl = evEl.querySelector('.fc-time');
                  if (tEl) timeStr = tEl.textContent.trim();
                }
              });

              var pill = document.createElement('button');
              pill.type = 'button';
              pill.className = 'vibe-cal-stack-pill';
              pill.setAttribute('aria-expanded', 'false');
              var matchH = Math.max(34, grp.height || 34);
              pill.style.top = grp.top + 'px';
              pill.style.setProperty('height', matchH + 'px', 'important');
              pill.style.setProperty('min-height', matchH + 'px', 'important');
              if (colors.length === 1) {
                pill.style.background = 'color-mix(in srgb, ' + colors[0] + ' 54%, var(--bccards, #1e1a24))';
                pill.style.border = '1px solid ' + colors[0];
                pill.style.borderLeft = '4.5px solid ' + colors[0];
              } else {
                var gradStops = colors.slice(0, 4).join(', ');
                pill.style.background = 'linear-gradient(135deg, ' + gradStops + ')';
                pill.style.border = '1px solid rgba(255, 255, 255, 0.25)';
              }
              pill.innerHTML =
                '<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' +
                  (timeStr ? (escapeHtml(timeStr) + ' · ') : '') + grp.items.length + ' items' +
                '</span>' +
                '<span class="vibe-cal-stack-chevron">▾</span>';

              pill.addEventListener('click', function(e) {
                e.preventDefault();
                e.stopPropagation();
                var openPopNow = getOpenCalPopover();
                if (openPopNow) closeCalPopover(openPopNow);
                var wasOpen = (activeStackPill === pill);
                closeStackMenu();
                if (wasOpen) return;
                activeStackPill = pill;
                pill.setAttribute('aria-expanded', 'true');
                var pRect = pill.getBoundingClientRect();
                lastClickedEventRect = pRect;
                primeCalPopoverPos(pRect);
                var menu = document.createElement('div');
                menu.id = 'vibe-cal-stack-menu';
                menu.className = 'vibe-cal-stack-menu';
                menu.setAttribute('role', 'menu');
                menu.innerHTML = '<div class="vibe-cal-stack-menu-title">' + (timeStr ? escapeHtml(timeStr) + ' · ' : '') + grp.items.length + ' items</div>';
                grp.items.forEach(function(evEl) {
                  var cs = getComputedStyle(evEl);
                  var dotColor = cs.borderLeftColor || cs.borderColor || 'var(--bcaccent)';
                  var titleEl = evEl.querySelector('.fc-title');
                  var rawT = (titleEl && titleEl.textContent) ? titleEl.textContent : (evEl.getAttribute('title') || 'Event');
                  var titleText = rawT.replace(/^Assignment Title:\s*/i, '').replace(/^\d{1,2}:\d{2}\s*(?:AM|PM|a|p)\s+/i, '').trim();
                  var itemBtn = document.createElement('button');
                  itemBtn.type = 'button';
                  itemBtn.className = 'vibe-cal-stack-item';
                  itemBtn.setAttribute('role', 'menuitem');
                  itemBtn.innerHTML =
                    '<span class="vibe-cal-stack-dot" style="background:' + dotColor + ';"></span>' +
                    '<span class="vibe-cal-stack-item-text">' + escapeHtml(titleText) + '</span>';
                  itemBtn.addEventListener('click', function(evClick) {
                    evClick.preventDefault();
                    evClick.stopPropagation();
                    closeStackMenu();
                    lastClickedEventRect = pRect;
                    primeCalPopoverPos(pRect);
                    suppressNextFcEventRect = true;
                    // Keep hidden stacked event visually invisible during synthetic click so it NEVER flashes on the grid
                    evEl.style.setProperty('visibility', 'hidden', 'important');
                    evEl.style.setProperty('pointer-events', 'none', 'important');
                    evEl.style.removeProperty('display');
                    try {
                      evEl.click();
                    } finally {
                      suppressNextFcEventRect = false;
                      if (evEl.getAttribute('data-vibe-stacked') === '1') {
                        evEl.style.setProperty('display', 'none', 'important');
                      }
                      evEl.style.removeProperty('visibility');
                      evEl.style.removeProperty('pointer-events');
                    }
                    [0, 30, 100, 220].forEach(function(ms) {
                      setTimeout(function() {
                        var pop = getOpenCalPopover();
                        if (pop) anchorCalPopover(pop, pRect);
                      }, ms);
                    });
                  });
                  menu.appendChild(itemBtn);
                });
                // Compute origin-aware coordinates BEFORE appending so @starting-style expands straight out of the pill!
                var mW = Math.min(296, window.innerWidth - 24);
                var estH = Math.min(window.innerHeight - 24, 42 + grp.items.length * 36);
                var openedLeft = false;
                var mLeft = pRect.right + 10;
                if (mLeft + mW > window.innerWidth - 12) {
                  mLeft = pRect.left - mW - 10;
                  openedLeft = true;
                }
                if (mLeft < 12) mLeft = 12;
                var flippedUp = false;
                var mTop = pRect.top;
                if (mTop + estH > window.innerHeight - 12) {
                  mTop = Math.max(12, pRect.bottom - estH);
                  flippedUp = true;
                }
                menu.style.left = Math.round(mLeft) + 'px';
                menu.style.top = Math.round(mTop) + 'px';
                menu.style.setProperty('--vibe-menu-origin', (flippedUp ? 'bottom ' : 'top ') + (openedLeft ? 'right' : 'left'));
                menu.style.setProperty('--vibe-menu-dx', openedLeft ? '10px' : '-10px');
                document.body.appendChild(menu);
                // Re-clamp bottom edge once real height is known without resetting the animation
                var realH = menu.offsetHeight;
                if (mTop + realH > window.innerHeight - 12) {
                  menu.style.top = Math.round(Math.max(12, window.innerHeight - realH - 12)) + 'px';
                }
              });

              cont.appendChild(pill);
            });
          });
        } finally {
          isCollapsingStacks = false;
        }
      };

      var updateWeekNowLine = function() {
        var calApp = document.getElementById('calendar-app');
        if (!calApp) return;
        var nowParts = getDatePartsInTz(new Date());
        var todayYmd = nowParts.year + '-' + ('0' + (nowParts.month + 1)).slice(-2) + '-' + ('0' + nowParts.day).slice(-2);

        // Tag real local-timezone Today across Week & Month (FullCalendar in UTC flips .fc-today early after 4/5pm!)
        calApp.classList.add('vibe-has-local-today');
        calApp.querySelectorAll('.vibe-is-today').forEach(function(el) {
          if (el.getAttribute('data-date') !== todayYmd) el.classList.remove('vibe-is-today');
        });
        calApp.querySelectorAll('[data-date="' + todayYmd + '"]').forEach(function(el) {
          if (!el.classList.contains('vibe-is-today')) el.classList.add('vibe-is-today');
        });

        var grid = calApp.querySelector('.fc-agendaWeek-view .fc-time-grid');
        if (!grid) return;
        var prevLine = grid.querySelector('.vibe-cal-now-line');
        var prevGuide = grid.querySelector('.vibe-cal-now-guide');
        var todayCol = grid.querySelector('.fc-bg td[data-date="' + todayYmd + '"]');
        var slats = grid.querySelectorAll('.fc-slats tr[data-time]');
        if (!todayCol || !slats || !slats.length) {
          if (prevLine) prevLine.remove();
          if (prevGuide) prevGuide.remove();
          return;
        }
        var nowH = nowParts.hour;
        var nowM = nowParts.minute;
        var nowDec = nowH + (nowM / 60);
        var gridRect = grid.getBoundingClientRect();
        var todayRect = todayCol.getBoundingClientRect();
        if (!gridRect.width || !todayRect.width) return;

        // Parse each slat start and compute exact slat duration (handles both 30-min and 1-hr slats accurately!)
        var parseSlatHrs = function(el, idx) {
          var tAttr = el.getAttribute('data-time') || '';
          var m = tAttr.match(/^(\d{2}):(\d{2})/);
          if (!m) return null;
          var sh = parseInt(m[1], 10);
          var sm = parseInt(m[2], 10);
          var hrs = sh + sm / 60;
          if (sh === 0 && sm === 0 && idx > 0) hrs = 24;
          return hrs;
        };
        var topPx = null;
        for (var s = 0; s < slats.length; s++) {
          var sStart = parseSlatHrs(slats[s], s);
          if (sStart === null) continue;
          var nextStart = (s + 1 < slats.length) ? parseSlatHrs(slats[s + 1], s + 1) : null;
          var slotDur = (nextStart !== null && nextStart > sStart) ? (nextStart - sStart) : 0.5;
          if (nowDec >= sStart && nowDec < sStart + slotDur) {
            var sr = slats[s].getBoundingClientRect();
            topPx = (sr.top - gridRect.top) + ((nowDec - sStart) / slotDur) * sr.height;
            break;
          }
        }
        if (topPx === null || isNaN(topPx)) {
          if (prevLine) prevLine.remove();
          if (prevGuide) prevGuide.remove();
          return;
        }

        var guide = prevGuide || document.createElement('div');
        guide.className = 'vibe-cal-now-guide';
        guide.style.top = Math.round(topPx) + 'px';
        if (!guide.parentNode) grid.appendChild(guide);

        var line = prevLine || document.createElement('div');
        line.className = 'vibe-cal-now-line';
        line.style.top = Math.round(topPx) + 'px';
        line.style.left = Math.round(todayRect.left - gridRect.left) + 'px';
        line.style.width = Math.round(todayRect.width) + 'px';
        if (!line.parentNode) grid.appendChild(line);
      };

      var stackRaf = 0;
      var queueStackCollapse = function() {
        if (isCollapsingStacks || stackRaf) return;
        stackRaf = requestAnimationFrame(function() {
          stackRaf = 0;
          collapseWeekOverlaps();
          updateWeekNowLine();
        });
      };

      document.addEventListener('pointerdown', function(ev) {
        var menu = document.getElementById('vibe-cal-stack-menu');
        if (menu && ev.target && !ev.target.closest('#vibe-cal-stack-menu, .vibe-cal-stack-pill')) {
          closeStackMenu();
        }
      }, true);
      document.addEventListener('keydown', function(ev) {
        if (ev.key === 'Escape' && document.getElementById('vibe-cal-stack-menu')) {
          closeStackMenu();
        }
      });

      var isOwnStackMutation = function(mutations) {
        for (var m = 0; m < mutations.length; m++) {
          var rec = mutations[m];
          if (rec.target && rec.target.closest && rec.target.closest('.vibe-cal-stack-pill, #vibe-cal-stack-menu, .vibe-cal-now-line, .vibe-cal-now-guide')) continue;
          var nodes = Array.from(rec.addedNodes || []).concat(Array.from(rec.removedNodes || []));
          if (!nodes.length) return false;
          for (var n = 0; n < nodes.length; n++) {
            var nd = nodes[n];
            if (!nd || nd.nodeType !== 1 || (!nd.classList.contains('vibe-cal-stack-pill') && !nd.classList.contains('vibe-cal-now-line') && !nd.classList.contains('vibe-cal-now-guide') && nd.id !== 'vibe-cal-stack-menu')) {
              return false;
            }
          }
        }
        return true;
      };

      var calStackObs = new MutationObserver(function(mutations) {
        if (isCollapsingStacks || isOwnStackMutation(mutations)) return;
        queueStackCollapse();
      });
      var calStackTries = 0;
      var attachCalStackObs = function() {
        var app = document.getElementById('calendar-app');
        if (app) {
          calStackObs.observe(app, { childList: true, subtree: true });
          queueStackCollapse();
        } else if (calStackTries < 50) {
          calStackTries++;
          setTimeout(attachCalStackObs, 250);
        }
      };
      attachCalStackObs();

      var popObs = new MutationObserver(function(muts) {
        if (!lastClickedEventRect) return;
        for (var i = 0; i < muts.length; i++) {
          var added = muts[i].addedNodes;
          for (var j = 0; j < added.length; j++) {
            var nd = added[j];
            if (nd && nd.nodeType === 1 && ((nd.classList && (nd.classList.contains('event-details') || nd.classList.contains('qtip'))) || (nd.id && nd.id.indexOf('popover-') === 0))) {
              anchorCalPopover(nd, lastClickedEventRect);
              return;
            }
          }
        }
      });
      var attachPopObs = function() {
        if (document.body && !window.__vibePopObsAttached) {
          window.__vibePopObsAttached = true;
          popObs.observe(document.body, { childList: true });
        }
      };
      if (document.body) {
        attachPopObs();
      } else {
        document.addEventListener('DOMContentLoaded', attachPopObs, { once: true });
      }
      window.addEventListener('resize', queueStackCollapse, { passive: true });
      window.addEventListener('hashchange', function() {
        closeStackMenu();
        setTimeout(function() { collapseWeekOverlaps(); updateWeekNowLine(); }, 250);
        setTimeout(function() { collapseWeekOverlaps(); updateWeekNowLine(); }, 800);
        setTimeout(function() { collapseWeekOverlaps(); updateWeekNowLine(); }, 1600);
      });
      setTimeout(function() { collapseWeekOverlaps(); updateWeekNowLine(); }, 500);
      setTimeout(function() { collapseWeekOverlaps(); updateWeekNowLine(); }, 1200);
      setTimeout(function() { collapseWeekOverlaps(); updateWeekNowLine(); }, 2400);
      setInterval(function() {
        if (document.visibilityState === 'visible') updateWeekNowLine();
      }, 60000);
    }
    document.addEventListener('click', function(ev) {
      if (window.location.pathname.indexOf('/calendar') === -1) return;
      if (suppressNextFcEventRect) return;
      var fcEv = ev.target && ev.target.closest('.fc-event');
      if (!fcEv) return;
      lastClickedEventRect = fcEv.getBoundingClientRect();
      // Prime root CSS coords BEFORE Canvas inserts & focuses popover (prevents 500px scrollY jump flicker!)
      primeCalPopoverPos(lastClickedEventRect);
      // Keep position locked if Canvas runs delayed jQuery UI reposition callbacks
      [0, 30, 100, 220, 420].forEach(function(ms) {
        setTimeout(function() {
          var pop = getOpenCalPopover();
          if (pop && lastClickedEventRect) anchorCalPopover(pop, lastClickedEventRect);
        }, ms);
      });
    }, true);
    ['pointerdown', 'mousedown', 'mouseup', 'click'].forEach(function(evtName) {
      document.addEventListener(evtName, function(ev) {
        if (window.location.pathname.indexOf('/calendar') === -1) return;
        var now = Date.now();
        var evEl = ev.target && ev.target.nodeType === 1 ? ev.target : (ev.target && ev.target.parentElement);
        if (!evEl || typeof evEl.closest !== 'function') return;
        if (evEl.closest('.vibe-cal-stack-pill, #vibe-cal-stack-menu')) return;
        if ((now - justClosedPopoverAt) < 420) {
          if (evEl.closest('#calendar-app .fc-view-container') && !evEl.closest('.fc-event')) {
            ev.preventDefault();
            ev.stopImmediatePropagation();
          }
          return;
        }
        var openPop = getOpenCalPopover();
        if (!openPop) return;
        if (evEl.closest('.event-details, .qtip, .fc-event, .ui-dialog')) return;
        if (evEl.closest('#calendar-app .fc-view-container')) {
          ev.preventDefault();
          ev.stopImmediatePropagation();
          if (evtName === 'pointerdown' || evtName === 'mousedown') {
            justClosedPopoverAt = now;
            closeCalPopover(openPop);
          }
        }
      }, true);
    });
  }

  // Universal Middle Click, Triple Click & New Tab delegator for Course Cards & Due Rows with 400ms debounce
  var lastOpenTabTime = 0;
  function openLinkSmartNewTab(url, e) {
    var now = Date.now();
    if (now - lastOpenTabTime < 400) return;
    lastOpenTabTime = now;
    if (e) {
      try { e.preventDefault(); e.stopPropagation(); } catch(err) {}
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  document.addEventListener('auxclick', function(e) {
    if (e.button === 1) { // Middle click
      var dueRow = e.target.closest('.vibe-card-due-row');
      if (dueRow && dueRow.href) {
        openLinkSmartNewTab(dueRow.href, e);
        return;
      }
      var card = e.target.closest('.ic-DashboardCard, [data-testid="draggable-card"]');
      if (card && !e.target.closest('.ic-DashboardCard__header-button, .vibe-edit-nick-btn, a')) {
        var link = card.querySelector('a.ic-DashboardCard__link, a[href*="/courses/"]');
        if (link && link.href) {
          openLinkSmartNewTab(link.href, e);
        }
      }
    }
  }, true);

  document.addEventListener('click', function(e) {
    var isTriple = (e.detail >= 3);
    var dueRow = e.target.closest('.vibe-card-due-row');
    if (dueRow && dueRow.href && (isTriple || defaultOpenNewTab)) {
      openLinkSmartNewTab(dueRow.href, e);
      return;
    }
    var card = e.target.closest('.ic-DashboardCard, [data-testid="draggable-card"]');
    if (card && (isTriple || defaultOpenNewTab)) {
      if (!e.target.closest('.ic-DashboardCard__header-button, .vibe-edit-nick-btn, .vibe-card-due-row, .vibe-card-grade-badge')) {
        var cardLink = card.querySelector('a.ic-DashboardCard__link, a[href*="/courses/"]');
        if (cardLink && cardLink.href) {
          openLinkSmartNewTab(cardLink.href, e);
        }
      }
    }
  }, true);

  function extractActiveThemeColors() {
    try {
      var cs = getComputedStyle(document.documentElement);
      var g = function(name) { return (cs.getPropertyValue(name) || '').trim() || null; };
      var bg = g('--bcbackground-0');
      var surface = g('--bccards') || g('--bcbackground-1');
      var accent = g('--bcaccent') || g('--bclinks') || g('--bcbuttons');
      if (!bg && !surface && !accent) return null;
      return {
        bg: bg,
        surface: surface,
        surfaceMuted: g('--bcbackground-2'),
        border: g('--bcborders'),
        text: g('--bctext-0'),
        text2: g('--bctext-1') || g('--bctext-2'),
        accent: accent
      };
    } catch (e) {
      return null;
    }
  }

  async function buildCanvasSyncPayload() {
    var now = new Date();
    var startIso = new Date(now.getTime() - 7 * 86400000).toISOString();
    var endIso = new Date(now.getTime() + 90 * 86400000).toISOString();
    var csrfMatch = document.cookie.match(/(?:^|;\s*)_csrf_token=([^;]+)/);
    var headers = { 'Accept': 'application/json', 'X-Requested-With': 'XMLHttpRequest' };
    if (csrfMatch) headers['X-CSRF-Token'] = decodeURIComponent(csrfMatch[1]);
    var fetchOpts = { credentials: 'same-origin', headers: headers };

    var [coursesRes, plannerRes, todoRes] = await Promise.all([
      fetch('/api/v1/courses?enrollment_state=active&per_page=100', fetchOpts),
      fetch('/api/v1/planner/items?start_date=' + encodeURIComponent(startIso) + '&end_date=' + encodeURIComponent(endIso) + '&per_page=100', fetchOpts),
      fetch('/api/v1/users/self/todo?per_page=100', fetchOpts)
    ]);

    if (!plannerRes.ok && !todoRes.ok) {
      var fallbackList = Array.isArray(cachedPlannerItems) && cachedPlannerItems.length > 0 ? cachedPlannerItems : null;
      if (!fallbackList && typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        fallbackList = await new Promise(function(resolve) {
          chrome.storage.local.get(['vibe_cached_tasks'], function(r) {
            resolve((r && Array.isArray(r.vibe_cached_tasks) && r.vibe_cached_tasks.length > 0) ? r.vibe_cached_tasks : null);
          });
        });
      }
      if (fallbackList) {
        return {
          version: 1,
          syncedAtUtc: new Date().toISOString(),
          source: 'cloud',
          items: fallbackList.map(function(c) {
            var pType = c.plannableType || c.type || 'assignment';
            var pId = String(c.id || c.key || Math.random()).replace(/[^a-zA-Z0-9_-]/g, '');
            var rawDate = c.dateISO || c.dateObj;
            var dueIso = null;
            if (rawDate) {
              var dt = new Date(rawDate);
              if (!isNaN(dt.getTime())) dueIso = dt.toISOString();
            }
            return {
              id: pType + '_' + pId,
              plannableId: pId,
              plannableType: pType,
              title: c.title || 'Task',
              courseId: null,
              courseName: c.course || null,
              courseCode: c.course || null,
              dueAtUtc: dueIso,
              submitted: false,
              pointsPossible: typeof c.points === 'number' ? c.points : null,
              htmlUrl: c.href && c.href !== '#' ? (c.href.startsWith('http') ? c.href : location.origin + c.href) : null
            };
          })
        };
      }
      throw new Error('Canvas API HTTP ' + plannerRes.status + ' — refresh Canvas tab or log in again');
    }

    var courses = coursesRes.ok ? await coursesRes.json() : [];
    var planner = plannerRes.ok ? await plannerRes.json() : [];
    var todos = todoRes.ok ? await todoRes.json() : [];

    var dismissedMap = typeof getDismissedTasks === 'function' ? getDismissedTasks() : {};
    var completedMap = typeof getManuallyCompletedTasks === 'function' ? getManuallyCompletedTasks() : {};

    var courseMap = {};
    if (Array.isArray(courses)) {
      courses.forEach(function(c) {
        if (c && c.id) courseMap[String(c.id)] = c;
      });
    }

    // Fetch recent assignment submissions across active courses so scores & grades sync to phone
    var activeCourseIds = Object.keys(courseMap).slice(0, 8);
    var assignmentSubById = {};
    var recentGradedAssignments = [];
    var fourteenDaysAgoMs = Date.now() - 14 * 86400000;
    try {
      var assignLists = await Promise.all(activeCourseIds.map(function(cid) {
        return fetch('/api/v1/courses/' + cid + '/assignments?include[]=submission&order_by=due_at&per_page=50', fetchOpts)
          .then(function(r) { return r.ok ? r.json() : []; })
          .then(function(list) { return { cid: cid, list: Array.isArray(list) ? list : [] }; })
          .catch(function() { return { cid: cid, list: [] }; });
      }));
      assignLists.forEach(function(entry) {
        entry.list.forEach(function(a) {
          if (!a || !a.id) return;
          var sub = a.submission;
          var parsedSG = sub && typeof parseScoreAndGrade === 'function'
            ? parseScoreAndGrade(sub, a.points_possible)
            : { isGraded: false, isSubmitted: false, score: null, grade: null };
          var info = {
            cid: entry.cid,
            assignment: a,
            score: typeof parsedSG.score === 'number' ? parsedSG.score : null,
            grade: parsedSG.grade ? String(parsedSG.grade) : null,
            graded: !!parsedSG.isGraded,
            submitted: !!(parsedSG.isSubmitted || parsedSG.isGraded || (sub && sub.workflow_state === 'pending_review')),
            gradedAtMs: sub && sub.graded_at ? new Date(sub.graded_at).getTime() : 0
          };
          assignmentSubById[String(a.id)] = info;
          if (info.graded && (info.gradedAtMs >= fourteenDaysAgoMs || (a.due_at && new Date(a.due_at).getTime() >= fourteenDaysAgoMs))) {
            recentGradedAssignments.push(info);
          }
        });
      });
    } catch (e) {}

    var activePresetForColors = localStorage.getItem('vibe_cached_preset') || DEFAULT_PRESET_ID;
    function resolveCourseColor(courseName, cid, title) {
      try {
        if (typeof detectCourseSubject === 'function' && typeof getCourseColor === 'function') {
          var subj = detectCourseSubject((courseName || '') + ' ' + (title || ''));
          return getCourseColor(activePresetForColors, subj, 0, courseName, cid);
        }
      } catch (e) {}
      return null;
    }

    var validTypes = { assignment: 1, quiz: 1, discussion_topic: 1, planner_note: 1, calendar_event: 1, todo: 1 };
    var startOfTodayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    var byId = {};
    function toStrictIsoUtc(rawDate) {
      if (!rawDate) return null;
      var s = String(rawDate).trim();
      if (!s) return null;
      // Date-only strings like "2026-12-13" must become full ISO UTC for Android Instant.parse()
      var d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(s + 'T23:59:00') : new Date(s);
      return isNaN(d.getTime()) ? null : d.toISOString();
    }

    if (Array.isArray(planner)) {
      planner.forEach(function(p) {
        if (!p || p.plannable_type === 'announcement') return;
        var pType = validTypes[p.plannable_type] ? p.plannable_type : 'assignment';
        var pObj = p.plannable || {};
        var pId = p.plannable_id || pObj.id;
        var title = (pObj.title || pObj.name || '').trim();
        if (!pId || !title) return;
        var cid = p.course_id ? String(p.course_id) : null;
        var cInfo = cid ? courseMap[cid] : null;
        var cName = (cInfo && cInfo.name) || p.context_name || null;
        var sub = p.submissions || {};
        var aInfo = assignmentSubById[String(pId)] || (pObj.assignment_id ? assignmentSubById[String(pObj.assignment_id)] : null);
        var itemKeyLower = (pType + '_' + pId).toLowerCase();
        var submitted = !!(sub.submitted || sub.graded || sub.excused || (aInfo && aInfo.submitted));
        var done = !!(dismissedMap[itemKeyLower] || completedMap[itemKeyLower] || (p.planner_override && p.planner_override.marked_complete));
        var dueAt = toStrictIsoUtc(pObj.due_at || p.plannable_date || null);
        var dueMs = dueAt ? new Date(dueAt).getTime() : NaN;
        if (!submitted && !done && !isNaN(dueMs) && dueMs < startOfTodayMs) return;
        var rawUrl = p.html_url || null;
        var normUrl = rawUrl ? (/^https?:\/\//i.test(rawUrl) ? rawUrl : location.origin + rawUrl) : null;
        var key = pType + '_' + pId;
        byId[key] = {
          id: key,
          plannableId: String(pId),
          plannableType: pType,
          title: title,
          courseId: cid,
          courseName: cName,
          courseCode: (cInfo && cInfo.course_code) || null,
          courseColor: resolveCourseColor(cName, cid, title),
          dueAtUtc: dueAt,
          submitted: submitted,
          done: done,
          graded: !!(sub.graded || (aInfo && aInfo.graded)),
          score: aInfo ? aInfo.score : null,
          grade: aInfo ? aInfo.grade : null,
          pointsPossible: typeof pObj.points_possible === 'number' ? pObj.points_possible : null,
          htmlUrl: normUrl
        };
      });
    }

    recentGradedAssignments.forEach(function(info) {
      var a = info.assignment;
      var pType = a.is_quiz_assignment ? 'quiz' : 'assignment';
      var key = pType + '_' + a.id;
      if (byId[key]) return;
      var cInfo = courseMap[info.cid] || null;
      var cName = (cInfo && cInfo.name) || null;
      byId[key] = {
        id: key,
        plannableId: String(a.id),
        plannableType: pType,
        title: (a.name || 'Assignment').trim(),
        courseId: info.cid,
        courseName: cName,
        courseCode: (cInfo && cInfo.course_code) || null,
        courseColor: resolveCourseColor(cName, info.cid, a.name),
        dueAtUtc: toStrictIsoUtc(a.due_at || null),
        submitted: true,
        graded: info.graded,
        score: info.score,
        grade: info.grade,
        pointsPossible: typeof a.points_possible === 'number' ? a.points_possible : null,
        htmlUrl: a.html_url || (location.origin + '/courses/' + info.cid + '/assignments/' + a.id)
      };
    });

    if (Array.isArray(todos)) {
      todos.forEach(function(t) {
        if (!t || !t.assignment) return;
        var a = t.assignment;
        var pType = a.is_quiz_assignment ? 'quiz' : 'assignment';
        var pId = a.id;
        var title = (a.name || '').trim();
        if (!pId || !title) return;
        var key = pType + '_' + pId;
        if (byId[key] || byId['assignment_' + pId] || byId['quiz_' + pId]) return;
        var dueMs = a.due_at ? new Date(a.due_at).getTime() : NaN;
        if (!isNaN(dueMs) && dueMs < startOfTodayMs) return;
        var cid = t.course_id ? String(t.course_id) : null;
        var cInfo = cid ? courseMap[cid] : null;
        var cName = (cInfo && cInfo.name) || t.context_name || null;
        var itemKeyLower = key.toLowerCase();
        var done = !!(dismissedMap[itemKeyLower] || completedMap[itemKeyLower]);
        var rawUrl = t.html_url || a.html_url || null;
        var normUrl = rawUrl ? (/^https?:\/\//i.test(rawUrl) ? rawUrl : location.origin + rawUrl) : null;
        byId[key] = {
          id: key,
          plannableId: String(pId),
          plannableType: pType,
          title: title,
          courseId: cid,
          courseName: cName,
          courseCode: (cInfo && cInfo.course_code) || null,
          courseColor: resolveCourseColor(cName, cid, title),
          dueAtUtc: toStrictIsoUtc(a.due_at || null),
          submitted: false,
          done: done,
          pointsPossible: typeof a.points_possible === 'number' ? a.points_possible : null,
          htmlUrl: normUrl
        };
      });
    }

    var customTasksList = typeof getCustomTasks === 'function' ? getCustomTasks() : [];
    customTasksList.forEach(function(ct) {
      if (!ct || !ct.key || !ct.title) return;
      var itemKeyLower = String(ct.key).toLowerCase();
      if (dismissedMap[itemKeyLower]) return;
      var dt = parseCustomTaskDate(ct.date, ct.time);
      byId[ct.key] = {
        id: ct.key,
        plannableId: String(ct.key),
        plannableType: 'todo',
        title: ct.title,
        courseId: ct.courseId ? String(ct.courseId) : null,
        courseName: ct.course || 'Personal',
        courseCode: ct.course || 'Personal',
        courseColor: null,
        dueAtUtc: toStrictIsoUtc(dt),
        submitted: false,
        done: !!completedMap[itemKeyLower],
        pointsPossible: null,
        htmlUrl: ct.courseId ? (location.origin + '/courses/' + ct.courseId) : null
      };
    });

    var syncPayload = {
      version: 1,
      syncedAtUtc: new Date().toISOString(),
      source: 'cloud',
      theme: extractActiveThemeColors(),
      items: Object.values(byId)
    };
    try {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({ vibe_cached_sync_payload: syncPayload }, function() { void chrome.runtime.lastError; });
      }
    } catch (e) {}
    return syncPayload;
  }

  var lastCloudPullMs = 0;
  var lastCloudStateSig = '';
  function pullCloudStateNow(force, onDone) {
    if (isSubframe || typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local || !chrome.runtime || !chrome.runtime.sendMessage) {
      if (onDone) onDone();
      return;
    }
    var now = Date.now();
    if (!force && (now - lastCloudPullMs < 1000)) {
      if (onDone) onDone();
      return;
    }
    lastCloudPullMs = now;
    chrome.storage.local.get(['vibe_firebase', 'vibe_theme_updated_at', 'vibe_nicknames_updated_at'], function(res) {
      if (chrome.runtime.lastError || !res || !res.vibe_firebase || !res.vibe_firebase.spaceId) {
        if (onDone) onDone();
        return;
      }
      chrome.runtime.sendMessage({ type: 'VIBE_PULL_STATE' }, function(pullResp) {
        void chrome.runtime.lastError;
        if (!pullResp || !pullResp.ok || !pullResp.state) {
          if (onDone) onDone();
          return;
        }
        var st = pullResp.state;
        // Fast zero-allocation short-circuit when Firestore state hasn't changed since last poll
        var stateSig = String(st.updatedAt || '') + '|' + (st.doneState ? Object.keys(st.doneState).length : 0) + '|' + (Array.isArray(st.doneIds) ? st.doneIds.length : 0) + '|' + (Array.isArray(st.customTasks) ? st.customTasks.length : 0);
        if (!force && st.updatedAt && stateSig === lastCloudStateSig) {
          if (onDone) onDone();
          return;
        }
        lastCloudStateSig = stateSig;
        try {
          var uiDirty = false;
          var metaById = {};
          var allKnown = [];
          if (Array.isArray(cachedPlannerItems)) allKnown = allKnown.concat(cachedPlannerItems);
          if (Array.isArray(cachedGradedItems)) allKnown = allKnown.concat(cachedGradedItems);
          try {
            var rawUp = localStorage.getItem('vibe_cached_upcoming_v1');
            if (rawUp) {
              var parsedUp = JSON.parse(rawUp);
              if (Array.isArray(parsedUp)) allKnown = allKnown.concat(parsedUp);
            }
          } catch (e) {}
          allKnown.forEach(function(it) {
            if (!it) return;
            var k = resolveCanonicalItemKey(it);
            if (k && it.title && !metaById[k]) metaById[k] = it;
          });
          getCustomTasks().forEach(function(ct) {
            if (!ct || !ct.key) return;
            var dt = parseCustomTaskDate(ct.date, ct.time);
            metaById[canonicalTaskId(ct.key)] = {
              key: ct.key, title: ct.title, course: ct.course || 'Personal', courseId: ct.courseId || null,
              href: ct.courseId ? ('/courses/' + ct.courseId) : '#',
              dateObj: dt ? dt.toISOString() : null, dueDateObj: dt ? dt.toISOString() : null,
              isCustomTask: true, customDate: ct.date || '', customTime: ct.time || ''
            };
          });

          // 1. Reconcile doneState (v2 per-key rev) or doneIds (v1 fallback)
          var map = getManuallyCompletedTasks();
          var localDs = getDoneStateV2();
          var remoteDs = (st.doneState && typeof st.doneState === 'object' && !Array.isArray(st.doneState)) ? st.doneState : null;
          var doneChanged = false;
          var activeCloudDoneIds = {};
          if (remoteDs) {
            Object.keys(remoteDs).forEach(function(rawId) {
              var id = canonicalTaskId(rawId);
              var rEnt = remoteDs[rawId];
              if (!id || !rEnt || typeof rEnt !== 'object') return;
              var rRev = Number(rEnt.rev) || 0;
              var lEnt = localDs[id];
              var lRev = lEnt ? (Number(lEnt.rev) || 0) : 0;
              if (rRev >= lRev) {
                localDs[id] = { done: !!rEnt.done, reopened: !!rEnt.reopened, rev: rRev };
                if (rEnt.reopened) {
                  if (map[id]) { delete map[id]; doneChanged = true; }
                  if (metaById[id]) {
                    var alreadyRe = getReopenedCompletedTasks().some(function(x) { return x && resolveCanonicalItemKey(x) === id; });
                    if (!alreadyRe) {
                      addReopenedCompletedTask(metaById[id], true);
                      doneChanged = true;
                    }
                  }
                } else if (rEnt.done) {
                  activeCloudDoneIds[id] = true;
                  var wasRe = getReopenedCompletedTasks().some(function(x) { return x && resolveCanonicalItemKey(x) === id; });
                  if (wasRe) {
                    removeReopenedCompletedTask(id, metaById[id] ? metaById[id].title : '', metaById[id] ? metaById[id].href : '', true);
                    doneChanged = true;
                  }
                  if (!map[id]) {
                    if (metaById[id] && !metaById[id].isSubmitted && !metaById[id].isGraded) {
                      var m = metaById[id];
                      map[id] = {
                        key: id, title: m.title, course: m.course || 'COURSE', courseId: m.courseId || null,
                        href: m.href || '#', dateObj: m.dateObj || m.dateISO || null, dueDateObj: m.dueDateObj || m.dateObj || m.dateISO || null,
                        isCompleted: true, isCustomTask: !!m.isCustomTask, customDate: m.customDate || '', customTime: m.customTime || '',
                        grade: 'Complete', completedAt: rRev || Date.now()
                      };
                    }
                    doneChanged = true;
                  }
                } else {
                  if (map[id]) {
                    delete map[id];
                    lastPlannerFetchTime = 0;
                    doneChanged = true;
                  }
                  var wasRe2 = getReopenedCompletedTasks().some(function(x) { return x && resolveCanonicalItemKey(x) === id; });
                  if (wasRe2) {
                    removeReopenedCompletedTask(id, metaById[id] ? metaById[id].title : '', metaById[id] ? metaById[id].href : '', true);
                    doneChanged = true;
                  }
                }
              } else if (lEnt && lEnt.done) {
                activeCloudDoneIds[id] = true;
              }
            });
            try { localStorage.setItem('vibe_done_state_v2', JSON.stringify(localDs)); } catch (e) {}
            try {
              var prevCdStr = localStorage.getItem('vibe_cloud_done_ids') || '[]';
              var nextCdStr = JSON.stringify(Object.keys(activeCloudDoneIds));
              if (prevCdStr !== nextCdStr) {
                localStorage.setItem('vibe_cloud_done_ids', nextCdStr);
                doneChanged = true;
              }
            } catch (e) {}
          } else if (Array.isArray(st.doneIds)) {
            var prevCloud = {};
            try {
              var rawPrev = localStorage.getItem('vibe_cloud_done_ids');
              if (rawPrev) JSON.parse(rawPrev).forEach(function(id) { prevCloud[canonicalTaskId(id)] = true; });
            } catch (e) {}
            var nextCloudSet = {};
            for (var i = 0; i < st.doneIds.length; i++) {
              var id = canonicalTaskId(st.doneIds[i]);
              if (!id) continue;
              nextCloudSet[id] = true;
              if (!map[id] && metaById[id]) {
                var m2 = metaById[id];
                map[id] = {
                  key: id, title: m2.title, course: m2.course || 'COURSE', courseId: m2.courseId || null,
                  href: m2.href || '#', dateObj: m2.dateObj || m2.dateISO || null, dueDateObj: m2.dueDateObj || m2.dateObj || m2.dateISO || null,
                  isCompleted: true, isCustomTask: !!m2.isCustomTask, customDate: m2.customDate || '', customTime: m2.customTime || '',
                  grade: 'Complete', completedAt: Date.now()
                };
                doneChanged = true;
              }
            }
            Object.keys(prevCloud).forEach(function(oldId) {
              if (!nextCloudSet[oldId] && map[oldId]) {
                delete map[oldId];
                doneChanged = true;
              }
            });
            var nextCdStr2 = JSON.stringify(Object.keys(nextCloudSet));
            if ((localStorage.getItem('vibe_cloud_done_ids') || '[]') !== nextCdStr2) {
              localStorage.setItem('vibe_cloud_done_ids', nextCdStr2);
              doneChanged = true;
            }
          }
          if (doneChanged) {
            localStorage.setItem('vibe_completed_tasks_v1', JSON.stringify(map));
            lastGradedFetchTime = 0;
            uiDirty = true;
          }

          // 2. Reconcile notes, custom tasks, nicknames & theme settings with tombstones + rev timestamps
          var storagePatch = {};
          if (st.notes && typeof st.notes === 'object' && !Array.isArray(st.notes)) {
            var localNotes = getAssignmentNotes();
            var noteTombs = getSyncTombstones('vibe_note_tombstones_v2');
            var remoteNoteTombs = (st.noteTombstones && typeof st.noteTombstones === 'object') ? st.noteTombstones : {};
            var mergedNotes = Object.assign({}, localNotes);
            Object.keys(st.notes).forEach(function(k) {
              if (noteTombs[k]) return;
              if (st.notes[k] && !mergedNotes[k]) mergedNotes[k] = st.notes[k];
            });
            Object.keys(remoteNoteTombs).forEach(function(k) {
              var rDel = Number(remoteNoteTombs[k]) || 0;
              if (rDel > (noteTombs[k] || 0)) {
                noteTombs[k] = rDel;
                delete mergedNotes[k];
              }
            });
            saveSyncTombstones('vibe_note_tombstones_v2', noteTombs);
            if (JSON.stringify(mergedNotes) !== JSON.stringify(localNotes)) {
              localStorage.setItem('vibe_assignment_notes', JSON.stringify(mergedNotes));
              storagePatch.vibe_assignment_notes = mergedNotes;
              uiDirty = true;
            }
          }
          if (Array.isArray(st.customTasks)) {
            var localCt = getCustomTasks();
            var ctTombs = getSyncTombstones('vibe_custom_task_tombstones_v2');
            var remoteCtTombs = (st.customTaskTombstones && typeof st.customTaskTombstones === 'object') ? st.customTaskTombstones : {};
            Object.keys(remoteCtTombs).forEach(function(k) {
              var rDel = Number(remoteCtTombs[k]) || 0;
              if (rDel > (ctTombs[k] || 0)) ctTombs[k] = rDel;
            });
            var byKey = {};
            localCt.forEach(function(ct) {
              if (!ct || !ct.key) return;
              var upd = Number(ct.updatedAt) || 0;
              if (ctTombs[ct.key] && ctTombs[ct.key] >= upd) return;
              byKey[ct.key] = ct;
            });
            st.customTasks.forEach(function(ct) {
              if (!ct || !ct.key) return;
              var upd = Number(ct.updatedAt) || 0;
              if (ctTombs[ct.key] && ctTombs[ct.key] >= upd) return;
              if (!byKey[ct.key] || upd > (Number(byKey[ct.key].updatedAt) || 0)) {
                byKey[ct.key] = ct;
              }
            });
            saveSyncTombstones('vibe_custom_task_tombstones_v2', ctTombs);
            var mergedCt = Object.keys(byKey).map(function(k) { return byKey[k]; });
            if (JSON.stringify(mergedCt) !== JSON.stringify(localCt)) {
              localStorage.setItem('vibe_custom_tasks', JSON.stringify(mergedCt));
              storagePatch.vibe_custom_tasks = mergedCt;
              uiDirty = true;
            }
          }
          var localNickTs = Number(res && res.vibe_nicknames_updated_at) || 0;
          var remoteNickTs = Number(st.nicknamesUpdatedAt) || 0;
          if (st.nicknames && typeof st.nicknames === 'object' && !Array.isArray(st.nicknames) && Object.keys(st.nicknames).length > 0 && remoteNickTs > localNickTs) {
            storagePatch.course_nicknames = st.nicknames;
            storagePatch.vibe_nicknames_updated_at = remoteNickTs;
          }
          var localThemeTs = Number(res && res.vibe_theme_updated_at) || 0;
          var remoteThemeTs = Number(st.themeUpdatedAt) || 0;
          if (st.themeSettings && typeof st.themeSettings === 'object' && remoteThemeTs > localThemeTs) {
            var ts = st.themeSettings;
            if (ts.active_preset) storagePatch.active_preset = ts.active_preset;
            if (ts.vibe_accent_color !== undefined) storagePatch.vibe_accent_color = ts.vibe_accent_color;
            if (ts.card_radius !== undefined && Number.isFinite(Number(ts.card_radius))) storagePatch.card_radius = Number(ts.card_radius);
            if (ts.vibe_soft_night !== undefined) storagePatch.vibe_soft_night = Boolean(ts.vibe_soft_night);
            storagePatch.vibe_theme_updated_at = remoteThemeTs;
          }
          if (Object.keys(storagePatch).length > 0) {
            safeStorageSet(storagePatch);
          }
          if (uiDirty) {
            var activeId = localStorage.getItem('vibe_cached_preset') || DEFAULT_PRESET_ID;
            if (typeof initTodoReformatter === 'function') initTodoReformatter(activeId);
          }
        } catch (e) {}
        if (onDone) onDone();
      });
    });
  }

  if (!isSubframe && typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener(function(msg, sender, sendResponse) {
      if (!msg || msg.type !== 'VIBE_PULL_CANVAS_SYNC') return false;
      // Always pull latest phone checkmarks/edits BEFORE building and pushing snapshot!
      pullCloudStateNow(true, function() {
        (async function() {
          try {
            var payload = await buildCanvasSyncPayload();
            sendResponse({ ok: true, payload: payload });
          } catch (err) {
            sendResponse({ ok: false, error: err && err.message ? err.message : 'Failed reading Canvas' });
          }
        })();
      });
      return true;
    });
  }

  // Strictly opt-in: dynamic Firestore polling only while linked & visible (zero timers when unpaired!)
  var cloudPollTimer = null;
  var cloudFocusBound = false;
  function onCloudVisibilityOrFocus() {
    if (document.visibilityState === 'visible') pullCloudStateNow(false);
  }
  function startCloudSyncPolling() {
    pullCloudStateNow(true);
    setTimeout(function() { pullCloudStateNow(true); }, 3500);
    if (!cloudFocusBound) {
      cloudFocusBound = true;
      document.addEventListener('visibilitychange', onCloudVisibilityOrFocus);
      window.addEventListener('focus', onCloudVisibilityOrFocus);
    }
    if (!cloudPollTimer) {
      cloudPollTimer = setInterval(function() {
        if (document.visibilityState === 'visible') pullCloudStateNow(false);
      }, 4000);
    }
  }
  function stopCloudSyncPolling() {
    if (cloudPollTimer) {
      clearInterval(cloudPollTimer);
      cloudPollTimer = null;
    }
    if (cloudFocusBound) {
      cloudFocusBound = false;
      document.removeEventListener('visibilitychange', onCloudVisibilityOrFocus);
      window.removeEventListener('focus', onCloudVisibilityOrFocus);
    }
    lastCloudStateSig = '';
  }

  if (!isSubframe && typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local && chrome.runtime && chrome.runtime.sendMessage) {
    chrome.storage.onChanged.addListener(function(changes, area) {
      if (area !== 'local' || !changes.vibe_firebase) return;
      var nextFb = changes.vibe_firebase.newValue;
      if (nextFb && nextFb.spaceId) startCloudSyncPolling();
      else stopCloudSyncPolling();
    });
    chrome.storage.local.get(['vibe_firebase'], function(res) {
      if (chrome.runtime.lastError) return;
      var fb = (res && res.vibe_firebase) || null;
      if (!(fb && fb.spaceId)) return;
      startCloudSyncPolling();

      var minIntervalMs = 30 * 60 * 1000;
      var last = parseInt(localStorage.getItem('vibe_last_phone_autosync') || '0', 10);
      if (Date.now() - last < minIntervalMs) return;
      localStorage.setItem('vibe_last_phone_autosync', String(Date.now()));
      setTimeout(async function() {
        try {
          var payload = await buildCanvasSyncPayload();
          chrome.runtime.sendMessage({ type: 'VIBE_AUTO_SYNC', payload: payload }, function(resp) {
            void chrome.runtime.lastError;
            if (!resp || !resp.ok) {
              localStorage.setItem('vibe_last_phone_autosync', String(last));
            }
          });
        } catch (e) {
          localStorage.setItem('vibe_last_phone_autosync', String(last));
        }
      }, 2500);
    });
  }
})();
