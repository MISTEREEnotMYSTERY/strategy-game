# Kingdom Vale (Stage 4)

**First follow SETUP.md** to connect Supabase. Students log in at login.html.

## Launch
1. Unzip and open a terminal in the `realm` folder.
2. Run `python3 -m http.server 8000` (Windows: `py -m http.server 8000`), or `npx serve`.
3. Open http://localhost:8000

Internet access is needed to load Three.js and supabase-js (both MIT licence) from jsDelivr.

## Controls
Drag, WASD or arrow keys to pan. Scroll, pinch or +/- to zoom.

## Files
- login.html, js/login.js: account screens
- js/supabase.js, js/guard.js: sessions and page protection
- js/config.js: your Supabase URL and publishable key
- js/world.js: scenery
- js/camera.js: isometric camera and input
- js/ui.js: menus and settings
- js/main.js: renderer, lights, loading and loop

## Building
Open Build, pick a building, click or tap the map (or drag the preview), then Confirm.
R rotates, Enter confirms, Esc cancels. Click a building to move, rotate or remove it.
Each change is saved to your Supabase account.
