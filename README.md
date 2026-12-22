# Kingdom Vale (Stage 1)

## Launch
1. Unzip and open a terminal in the `realm` folder.
2. Run `python3 -m http.server 8000` (Windows: `py -m http.server 8000`), or `npx serve`.
3. Open http://localhost:8000

Internet access is needed to load Three.js (MIT licence) from jsDelivr.

## Controls
Drag, WASD or arrow keys to pan. Scroll, pinch or +/- to zoom.

## Files
- js/world.js: scenery and base
- js/camera.js: isometric camera and input
- js/ui.js: menus and settings
- js/main.js: renderer, lights, loading and loop
