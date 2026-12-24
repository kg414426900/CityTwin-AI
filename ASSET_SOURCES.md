# Asset & Texture Sources

All visual assets in **CityTwin AI (Phase 1)** are **100% original and procedurally generated** at runtime using Three.js geometry and HTML5 Canvas PBR textures. No third-party 3D models, copyrighted textures, or screenshots are bundled or fetched from external asset stores.

| Asset Category | Source / Method | License | Location |
| :--- | :--- | :--- | :--- |
| Asphalt, Lane Markings, Crosswalks, Stop Bars | Procedural HTML5 Canvas textures (`CanvasTexture`) | Original (MIT-compatible with this project) | `frontend/src/scene/textures.ts` |
| Building Curtain Wall Glass & Window Emissive Maps | Procedural HTML5 Canvas textures | Original (MIT-compatible with this project) | `frontend/src/scene/textures.ts` |
| Concrete Sidewalks & Plaza Paving | Procedural HTML5 Canvas textures | Original (MIT-compatible with this project) | `frontend/src/scene/textures.ts` |
| 4-Way Intersection Geometry & Curbs | Procedural Three.js primitives (`BoxGeometry`, `PlaneGeometry`, `CylinderGeometry`) | Original | `frontend/src/scene/IntersectionScene.tsx` |
| Urban Corner Buildings & Rooftop Mechanical Units | Procedural Three.js multi-part geometry | Original | `frontend/src/scene/CityBuildings.tsx` |
| Traffic Signal Mast Arms, Street Lamps, Trees, Bollards | Procedural Three.js multi-part geometry | Original | `frontend/src/scene/StreetProps.tsx` |
| Showcase Static Cars & Transit Bus | Procedural Three.js multi-part geometry | Original | `frontend/src/scene/PreviewVehicles.tsx` |
| UI Icons | `lucide-react` | ISC License | npm package |
| Fonts | `Inter` and `JetBrains Mono` (Google Fonts, with system sans/mono fallbacks) | SIL Open Font License 1.1 | `frontend/index.html` |

If external `.glb`/`.gltf` models are introduced in future phases, each model's author, source URL, and license (e.g., CC0 / CC-BY 4.0) must be logged in this file before committing.
