const fs = require('fs');
const path = require('path');

const base = path.resolve(__dirname, '..');
console.log('Testing extension package at:', base);

// 1. Validate Manifest
const manifestPath = path.join(base, 'manifest.json');
if (!fs.existsSync(manifestPath)) {
  console.error('FAIL: manifest.json missing');
  process.exit(1);
}
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
console.log('PASS: manifest.json found, version', manifest.version);
if (manifest.manifest_version !== 3) {
  console.error('FAIL: Must be Manifest V3');
  process.exit(1);
}

// Ensure manifest strictly scopes to Canvas domains and never leaks dev/personal endpoints
for (let i = 0; i < manifest.content_scripts.length; i++) {
  const matches = manifest.content_scripts[i].matches || [];
  if (matches.includes('<all_urls>') || matches.includes('http://*/*') || matches.includes('https://*/*')) {
    console.error(`FAIL: content_scripts[${i}] must be strictly scoped to Canvas domains!`);
    process.exit(1);
  }
}
const hostPerms = manifest.host_permissions || [];
const optHostPerms = manifest.optional_host_permissions || [];
for (const h of hostPerms) {
  if (/localhost|127\.0\.0\.1|workers\.dev|<all_urls>|http:\/\/\*\//i.test(h)) {
    console.error('FAIL: Disallowed default host_permission:', h);
    process.exit(1);
  }
}
for (const h of optHostPerms) {
  if (h === 'http://*/*' || h === '<all_urls>') {
    console.error('FAIL: Over-broad optional_host_permission:', h);
    process.exit(1);
  }
}
if (JSON.stringify(manifest).includes('workers.dev') || JSON.stringify(manifest).includes('assets/memes')) {
  console.error('FAIL: Personal worker URL or meme assets found in manifest.json!');
  process.exit(1);
}
console.log('PASS: Manifest permissions and content scripts strictly scoped');

// 2. Validate Presets: 50% Dark and 50% Light
const presetsFile = path.join(base, 'shared/presets.js');
const { PRESETS, DEFAULT_SAVED_PALETTES, getPairedPresetId } = require(presetsFile);

const darkPresets = Object.values(PRESETS).filter(p => p.mode === 'dark');
const lightPresets = Object.values(PRESETS).filter(p => p.mode === 'light');
console.log(`PASS: Found ${darkPresets.length} Dark presets and ${lightPresets.length} Light presets`);

if (darkPresets.length === 0 || darkPresets.length !== lightPresets.length) {
  console.error(`FAIL: Presets must be balanced 50/50 dark and light! Found ${darkPresets.length} dark and ${lightPresets.length} light.`);
  process.exit(1);
}

// 3. Validate Color properties on every preset
const requiredColorProps = [
  'background-0', 'background-1', 'background-2',
  'borders', 'buttons', 'links',
  'sidebar', 'sidebar-text',
  'text-0', 'text-1', 'text-2',
  'cards', 'accent'
];

for (const [id, preset] of Object.entries(PRESETS)) {
  for (const prop of requiredColorProps) {
    if (!preset.colors[prop]) {
      console.error(`FAIL: Preset ${id} missing required color property: ${prop}`);
      process.exit(1);
    }
  }

  // Validate subject courseColors
  const requiredSubjects = ['math', 'stat', 'music', 'data', 'history'];
  if (!preset.courseColors) {
    console.error(`FAIL: Preset ${id} missing courseColors object!`);
    process.exit(1);
  }
  for (const sub of requiredSubjects) {
    if (!preset.courseColors[sub]) {
      console.error(`FAIL: Preset ${id} missing subject color for ${sub}`);
      process.exit(1);
    }
  }
}
console.log(`PASS: All ${Object.keys(PRESETS).length} presets have complete, valid color maps and subject courseColors`);

// 3b. Validate DEFAULT_SAVED_PALETTES seed
if (!Array.isArray(DEFAULT_SAVED_PALETTES) || DEFAULT_SAVED_PALETTES.length === 0) {
  console.error('FAIL: DEFAULT_SAVED_PALETTES must be a non-empty array');
  process.exit(1);
}
for (const pal of DEFAULT_SAVED_PALETTES) {
  if (!pal.id || !pal.name || (pal.mode !== 'dark' && pal.mode !== 'light')) {
    console.error('FAIL: Invalid saved palette metadata:', pal && pal.id);
    process.exit(1);
  }
  for (const prop of requiredColorProps) {
    if (!pal.colors || !pal.colors[prop]) {
      console.error(`FAIL: Saved palette ${pal.id} missing color ${prop}`);
      process.exit(1);
    }
  }
  if (!pal.courseColors || !pal.courseColors.math) {
    console.error(`FAIL: Saved palette ${pal.id} missing courseColors`);
    process.exit(1);
  }
}
console.log(`PASS: All ${DEFAULT_SAVED_PALETTES.length} DEFAULT_SAVED_PALETTES entries are valid`);

// 3c. Validate getPairedPresetId helper
if (typeof getPairedPresetId !== 'function') {
  console.error('FAIL: getPairedPresetId is not exported');
  process.exit(1);
}
const pairChecks = [
  ['linen-day', null, 'linen-night'],
  ['linen-night', null, 'linen-day'],
  ['dracula-day', null, 'dracula-night'],
  ['pal-matcha-latte', DEFAULT_SAVED_PALETTES, 'linen-day'],
  ['pal-rose-milk', DEFAULT_SAVED_PALETTES, 'dracula-night'],
  ['user-pal-1792136693370', DEFAULT_SAVED_PALETTES, 'linen-day']
];
for (const [inputId, extras, expected] of pairChecks) {
  const actual = getPairedPresetId(inputId, extras);
  if (actual !== expected) {
    console.error(`FAIL: getPairedPresetId(${inputId}) expected ${expected}, got ${actual}`);
    process.exit(1);
  }
}
console.log('PASS: getPairedPresetId resolves paired and fallback presets accurately');


// 4. Validate Files
const filesToCheck = [
  'background.js',
  'content/theme.css',
  'content/theme-engine.js',
  'content/tz-fix.js',
  'options/options.html',
  'popup/popup.html',
  'popup/popup.css',
  'popup/popup.js',
  'shared/fb-rest.js',
  'shared/presets.js',
  'firebase/firestore.rules',
  'icons/icon16.png',
  'icons/icon48.png',
  'icons/icon128.png'
];

for (const file of filesToCheck) {
  const fp = path.join(base, file);
  if (!fs.existsSync(fp)) {
    console.error('FAIL: Missing file ' + file);
    process.exit(1);
  }
}

// 5. Verify options/options.html version badge matches manifest.json
const optionsHtml = fs.readFileSync(path.join(base, 'options/options.html'), 'utf8');
if (!optionsHtml.includes('v' + manifest.version)) {
  console.error(`FAIL: options/options.html version badge does not match manifest version v${manifest.version}`);
  process.exit(1);
}

// 6. Verify no hardcoded personal secrets/keys or Canvas tokens exist in source
const secretChecks = ['background.js', 'shared/fb-rest.js', 'popup/popup.js', 'content/theme-engine.js', 'manifest.json'];
const secretRe = /AIzaSy[A-Za-z0-9_-]{20,}|canvas-sync-eish|27892~|workers\.dev/;
for (const f of secretChecks) {
  const txt = fs.readFileSync(path.join(base, f), 'utf8');
  if (secretRe.test(txt)) {
    console.error(`FAIL: Hardcoded personal key/token found in ${f}`);
    process.exit(1);
  }
}
console.log('PASS: Zero hardcoded personal keys or tokens in extension source');
console.log('ALL VERIFICATION CHECKS PASSED SUCCESSFULLY!');
