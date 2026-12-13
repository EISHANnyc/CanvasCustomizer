# CanvasCustomizer

A lightweight Chrome extension that themes Canvas LMS and cleans up the dashboard, tasks, calendar, and grades. Free, local-first, no accounts or tracking.

## What it does

- **Themes**: 16 built-in dark and light palettes, custom color picker, card radius, and custom wallpapers with opacity/blur.
- **Dashboard & Tasks**: Clean side-by-side Tasks and Completed lists with instant caching, custom tasks, assignment quick notes (synced onto assignment pages), and smooth task completion/restore animations.
- **GPA Calculator**: Live semester/cumulative GPA card supporting common university scales (4.0, 4.33, SFU, UBC, UofT, NYU, custom).
- **Calendar & Grades**: Fixes dark/light mode across Calendar (Week/Month/Agenda/popovers) and Grades, plus auto-corrects Canvas FullCalendar timezone double-shifts.
- **Course Cards**: Custom nicknames, colors, and card cover images.
- **Optional Phone Sync**: Strictly opt-in Firebase (Anonymous Auth + Firestore, secured via `firebase/firestore.rules`) with single-use 6-character pairing codes / pairing links — bring your own free Firebase Spark project, or use 100% offline with zero sign-in required.

## How to install

1. Download or clone this repo:
   ```bash
   git clone https://github.com/EISHANnyc/CanvasCustomizer.git
   ```
2. Open `chrome://extensions` in Chrome, Brave, or Edge.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and pick the `CanvasCustomizer` folder.
5. Refresh Canvas and click the extension icon to pick a theme.

## How it works

- `content/theme.css` + `content/theme-engine.js` inject themes, GPA, tasks/completed sidebar, quick notes, and layout fixes strictly on Canvas domains (`*.instructure.com`, `canvas.sfu.ca`, `*.canvaslms.com`).
- `content/tz-fix.js` runs in the page main world at `document_start` to prevent FullCalendar timezone double-shifting when OS timezone metadata is missing.
- `popup/` handles quick theme switching; `options/` holds wallpaper, course card, GPA, and phone sync settings.
- All settings stay in local Chrome storage.

## License

[MIT](LICENSE)
