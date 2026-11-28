# Coliseum MVP 0.3.0

The default model now uses actual USGS 2023–2024 native LiDAR observations. Switch **Geometry** between **LiDAR surfaces** and the preserved **Reference reconstruction**. The original published dimensions and 0.2 procedural architecture remain intact.

This is an engineering inspection and exploration prototype. The observed model generalizes visible field, bowl, roofs and terrain into a 1 m height surface. It is not an as-built floor/seat inventory, a watertight architectural model, or a verified pedestrian/accessibility network.

## What changed

- Both complete native LAZ tiles are decoded and checksum-verified by `scripts/build-native-surfaces.py`. They remain in [the repository](../../research/coliseum-geospatial/evidence/raw/native/README.md).
- The default model contains **422,060 source-derived triangles**, spanning local X −270…270 m and Z −230…230 m. **84.96%** of the projected display window has supported triangles; missing and discontinuous areas remain holes.
- Optional sampled scan points retain actual returns, including held-out records for inspection. Colors/group boundaries are schematic analysis zones, not measured architectural outlines.
- Fixed the existing event bubbling bug that reset map zoom on unrelated clicks.
- First-person joystick/swipe, keyboard exploration, overhead orthographic map, place bookmarks and downloads work with both representations. In native mode, exploration uses the rendered triangles and a conservative preview mask. Missing surfaces stop movement; tower interior jumps and invented architectural seats/floors are absent.
- Historical GIS remains optional, visual-only context: 10 road centerlines, 20 ramp inventory points, one 2008 bounds rectangle. `build-gis-overlay.py` now reproduces their projection from the committed extracts. Failure to load GIS does not prevent native viewing. Missing/corrupt native assets produce a clearly labelled reference fallback.
- Downloads now provide actual current 0.3 GLBs. [Observed CAD](../../research/coliseum-cad/observed-0.3.0/) includes IFC4, native FreeCAD, CAD-derived GLB and a labelled 4 m DXF surface. The original R001 architectural files remain available separately.

## Run

No installation is required to view the committed application. From the repository root:

```sh
python -m http.server 8080 --directory apps/coliseum-mvp/dist
```

Open http://localhost:8080. First-person uses WASD/drag or joystick/swipe; Shift/Fast changes exploration speed. Map supports pan, pinch, zoom and inspection bookmarks. Speeds are exploration controls, not pedestrian simulation assumptions. The map's north arrow identifies the **provisional local frame**, not a surveyed true-north bearing.

## Rebuild and verify

Node 20+ and Python with `numpy`, `scipy`, `laspy[lazrs]`, and `pyproj` are required for a full rebuild. Use the complete repository for raw-source rebuilding; the source ZIP contains the runtime assets, not a second copy of the LAZ tiles.

```sh
python apps/coliseum-mvp/scripts/build-native-surfaces.py
python apps/coliseum-mvp/scripts/build-gis-overlay.py
npm --prefix apps/coliseum-mvp ci
npm --prefix apps/coliseum-mvp run check
npm --prefix apps/coliseum-mvp run export
npm --prefix apps/coliseum-mvp run check:evidence
# With the HTTP server running; set CHROMIUM_PATH if using system Chromium:
npm --prefix apps/coliseum-mvp run check:browser
# Optional native CAD rebuild also requires the CAD dependencies and FreeCAD:
python research/coliseum-cad/scripts/build_observed_surfaces.py
npm --prefix apps/coliseum-mvp run check:cad
node apps/coliseum-mvp/scripts/build-release-report.mjs
npm --prefix apps/coliseum-mvp run package
```

For Playwright, install Chromium with `npx playwright install chromium` inside this app, or set `CHROMIUM_PATH=/path/to/chromium`. The executed cloud checks used headless Chromium with software WebGL. Physical-phone behavior and hardware frame rates remain unverified.

`npm run check` verifies the 13 previously audited source transcriptions, 12 reference-generator controls, existing navigation/controllers, GIS records, native source/asset hashes, supported triangles, gaps and sampler agreement. Export tests reimport both GLBs. Browser tests exercise both representations, downloads, bookmarks, keyboard input, two simultaneous mobile touch contacts, portrait/landscape views and loading failures.

## Evidence and coordinate conventions

[Release assessment](../../analysis/coliseum-model/evidence-iteration/mvp-0.3.0-release-assessment.md), [source inventory](../../analysis/coliseum-model/mvp-0.3.0/source-inventory.json), [traceability](../../analysis/coliseum-model/mvp-0.3.0/component-traceability.csv), and [discrepancies](../../analysis/coliseum-model/mvp-0.3.0/discrepancy-register.csv) document the changes and limits.

Native XY uses EPSG:6340, native height uses NAVD88/EPSG:5703, with Geoid18 per project metadata. `native-surface.json` records a reversible metre-based display transform: Three.js X east-like, Y up, Z south-like. No vertical conversion occurs. The transform's correspondence to the reference model's chosen center and orientation remains provisional; no surveyed controls were added. The historic county origin does not establish modern architectural registration. CAD uses X=Three X, Y=−Three Z, Z=Three Y; FreeCAD internally uses millimetres.

The surface uses class 1/2 first returns with LAS withheld=0, and at least three training returns per 1 m cell. Every fifth native record is held out before filtering. Heights are medians at cell centers; empty cells are not interpolated. A triangle requires three supported nodes and ≤2 m height spread. These are documented engineering resampling/filter choices, not physical tolerance criteria. First-return surfaces may contain temporary equipment, vegetation and seats; permanence and event configuration are not inferred from the survey alone.

Held-out returns share the same survey and local frame. Their residuals measure generalization, **not independent absolute positional accuracy**. Large residuals and missing coverage remain reported. The original **SR-3D-10 target of 0.30 m remains provisional and NOT_VALIDATED**; its pending change proposal was not approved or substituted. Field-area and historic bowl-boundary definitions remain unresolved. The county stadium geometry is principally 2008 roof/courtyard context, and the DEM's field discrepancy prevents its use as the field elevation.

## Architecture and artifacts

- `dist/data/venue.json`: preserved reference dimensions/evidence, identities and representation selection.
- `dist/data/native-surface.json` + binary grids: source hashes, CRS/frame, processing choices, coverage and same-survey diagnostics.
- `dist/model.js`: representation dispatch and preserved reference generator. `dist/native-surface.js`: native decoding, triangulation, display groups and shared sampling.
- `dist/navigation.js`: existing swept movement plus the native observation sampler. Preview masks do not certify walking floors, gradients or accessible routes.
- `dist/app.js`, joystick, look and camera modules: existing interaction architecture; explicit geometry selector and optional evidence layers.
- `dist/coliseum-0.3.0.glb`: observed surfaces with stable group IDs and reversible native transform metadata. `dist/coliseum-reference-0.3.0.glb`: original reference geometry, including instanced seats. The historical `coliseum-0.2.0.glb` is retained.
- `dist/data/validation.json`, `reference-validation.json`, `browser-validation.json`: separate native, reference and browser evidence. `dist/data/manifest.json`: consolidated provenance.
- `dist/coliseum-mvp-source.zip`: portable runtime and source snapshot; raw sources/CAD remain in the full repository.

Stable group IDs remain `field`, `bowl`, `seats`, `circulation`, `tower`, `peristyle`, `context`, `displays`. In native mode these are display partitions; `seats` and `circulation` contain no invented inventory. In reference mode they retain their earlier architectural meanings and assumptions.

0.3.0 adds native observed surfaces and comparison modes to the initial PR4 GIS work. 0.2.0 introduced touch exploration, the orthographic map, schematic circulation and reusable exports. Three.js is MIT licensed (`dist/vendor/LICENSE`); USGS elevation data are public domain with attribution. Research publications retain their publishers' rights. This is an independent educational prototype.
