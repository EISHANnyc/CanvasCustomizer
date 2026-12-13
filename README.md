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

[![Download ZIP](https://img.shields.io/badge/Download_CanvasCustomizer-ZIP-2ea44f?style=for-the-badge&logo=googlechrome&logoColor=white)](https://github.com/EISHANnyc/CanvasCustomizer/archive/refs/heads/main.zip)

1. Click the **Download** button above — it downloads a `.zip` file automatically.
2. Open the `.zip` file and extract the folder somewhere you won't delete it (like Documents).
3. In Chrome, Brave, or Edge, type `chrome://extensions` in the address bar and hit Enter.
4. Turn on **Developer mode** (toggle in the top-right corner).
5. Click **Load unpacked** (top-left) and select the extracted `CanvasCustomizer-main` folder.
6. Refresh Canvas and click the extension icon in your toolbar to pick a theme.

## How it works

- `content/theme.css` + `content/theme-engine.js` inject themes, GPA, tasks/completed sidebar, quick notes, and layout fixes strictly on Canvas domains (`*.instructure.com`, `canvas.sfu.ca`, `*.canvaslms.com`).
- `content/tz-fix.js` runs in the page main world at `document_start` to prevent FullCalendar timezone double-shifting when OS timezone metadata is missing.
- `popup/` handles quick theme switching; `options/` holds wallpaper, course card, GPA, and phone sync settings.
- All settings stay in local Chrome storage.

## License

[MIT](LICENSE)
