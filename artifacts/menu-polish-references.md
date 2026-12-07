# Pixel engine references

The engine artwork in `src/engine-art.js` is original canvas pixel art; no
external image, GIF, or sprite is bundled with the game.

- [Four-stroke engine with airflows, Wikimedia Commons](https://commons.wikimedia.org/wiki/File:4-Stroke-Engine-with-airflows.gif): reference for intake, compression, power, exhaust, valve timing, and connecting-rod motion. The animation is a mechanical reference, not a pixel-art asset.
- [Lospec pixel art tutorials](https://lospec.com/pixel-art-tutorials): reference for pixel clusters, limited palettes, shading, and sprite animation.

The search connector returned errors. Direct page reads succeeded; engine-specific
pixel sprite search did not return a usable asset. The five exterior engine sprites were drawn in code with a shared palette.
Only their pulleys and accessory wheels animate; the complete housings stay fixed.

The latest revision builds separate shaped castings, curved intake and exhaust
pipes, rocker covers, fasteners, turbos and belt drives for each engine layout.
A small software rasterizer draws these forms into 128 x 96 opaque pixel sprites
using fixed five-tone material palettes. The shop, fitted engine and upgrade card
share cached sprite frames through `src/engine-sprites.js`.

All six upgrade illustrations now use the same renderer and material palettes in
`src/pixel-art-renderer.js`, with their own assemblies in `src/part-art.js`:
suspension and brakes, final-drive gearbox, wing and diffuser, turbo, twin nitro
bottles, and supercharger. Gear spokes, airflow glints, impeller blades and the
pressure gauge animate within fixed silhouettes. No generated assets are used.

The built-in imagegen tool was attempted for a polished transparent engine atlas,
but returned `403: Image generation is not enabled for this group`. No image was
generated and no API fallback was used. The final art is entirely local code.
