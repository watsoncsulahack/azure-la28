# Coliseum MVP 0.4.0 — experimental hybrid and 3D orbit

The viewer now opens in a **perspective 3D orbit** around the **Experimental hybrid** model. Drag to rotate, wheel/pinch to zoom, and right-drag/two-finger pan to move the target. First-person exploration and the overhead orthographic map remain separate view choices.

**Geometry** switches between the hybrid, native LiDAR surfaces, and the preserved reference reconstruction **without resetting the orbit camera**. **Evidence colors** distinguishes scan-fitted surfaces, observed exterior ground, and retained/inferred architecture. **Compare** shows spatial and individual-return holdouts, coverage and measured cross-section plots.

## What the hybrid actually combines

- Seventeen cubic vertical profiles fitted to native USGS first-return medians across a north/west pilot, 150–310° in the reference ellipse convention. A robust field plane is fitted separately.
- Existing reference component identities, plan coordinates, 80 schematic bands, estimated seats, arches, tower and documentary controls. Seats follow the fitted envelope; they are not a surveyed inventory.
- Supported native exterior ground replaces the flat park/drive/path hypotheses. Affected north/west reference exterior stair links are omitted. Other circulation and the field-to-bowl transition remain explicit engineering inferences.
- Horizontal pose and boundary definitions remain provisional. No accepted surveyed control or new ICP pose was fabricated. The native EPSG:6340/NAVD88 frame is preserved.

This is a fit to a **visible seating envelope**, not a verified floor slab, individual row geometry or accessible route network. SR-3D-10 remains NOT_VALIDATED. The source-reported dimensions in `venue.json` and the original CAD R001 are preserved.

## Run

From the complete repository root:

```sh
python -m http.server 8080 --directory apps/coliseum-mvp/dist
```

Open http://localhost:8080. Select **3D orbit**, **First-person**, or **Overhead map**. The map and compass use the provisional local orientation. Inspect the hybrid in normal and evidence colors, then change Geometry from the same camera position. Movement speeds are exploration controls, not pedestrian simulation assumptions.

## Rebuild and compare

Use Python with the [geospatial dependencies](../../research/coliseum-geospatial/evidence/requirements.txt), and Node 20+. The original two LAZ files are committed under [native sources](../../research/coliseum-geospatial/evidence/raw/native/README.md).

```sh
python apps/coliseum-mvp/scripts/build-hybrid.py
node apps/coliseum-mvp/scripts/compare-hybrid.mjs
python apps/coliseum-mvp/scripts/plot-hybrid.py
npm --prefix apps/coliseum-mvp ci
npm --prefix apps/coliseum-mvp run check
npm --prefix apps/coliseum-mvp run export
node apps/coliseum-mvp/scripts/export-hybrid-cad-input.mjs
python research/coliseum-cad/scripts/build_hybrid.py
npm --prefix apps/coliseum-mvp run report
npm --prefix apps/coliseum-mvp run package
```

`build-hybrid.py` verifies the original LAZ hashes. It fully decodes the files when its scratch cache is missing or invalid; reuse requires both source/frame signatures and the cache's own SHA-256. Remove `work/hybrid/raw-first-returns.npz` to force fresh decoding. Geometry inputs, fitting configuration, source hashes, tool versions, masks, coefficients and training support are recorded separately.

Every fifth native record is withheld. Five complete angular wedges, their training buffers, and a field strip are additionally withheld from **every fitting stage and the training-only native benchmark**. A profile with inadequate radial support borrows supported neighbours and records that inference. The west display analysis box is excluded from fitting; its returns remain an explicit exception group.

The full native preview is preserved unchanged. The comparison's training-only native surface is a different diagnostic baseline: it legitimately leaves holes in withheld wedges. Coverage and residuals are reported together. Neither same-survey test establishes independent absolute accuracy.

## Executed checks and limits

- Original 13 audited source conversions and 12 reference-generator checks; existing first-person, controller and orthographic-map checks.
- Hybrid finite geometry/normals, 63 real ray/mesh versus navigation-sampler checks, source/config integrity, no filled index holes, and evidence colors preserving geometry.
- Actual Three.js perspective framing and OrbitControls mouse drag, wheel zoom, right-drag pan, one-finger rotation, two-finger pinch/pan, release and disabled-control isolation tested in Node at desktop/portrait/landscape sizes.
- All three current GLBs exported/reimported with stable component IDs, metre scale and frame metadata. IFC/FreeCAD reopened and facet coordinates checked; sectional DXF reopened/audited.
- **New browser rendering/layout and physical-device checks were not run in this managed session:** its required browser-control tool is unavailable. `browser-validation.json` records this limit; `browser-validation-0.3.0.json` preserves earlier results for that version only. The current browser regression script is provided for a suitable QA environment.

The [0.4 assessment](../../analysis/coliseum-model/mvp-0.4.0/README.md), [comparison](dist/data/hybrid-comparison.json), [traceability](../../analysis/coliseum-model/mvp-0.4.0/component-traceability.csv), and [CAD supplement](../../research/coliseum-cad/hybrid-0.4.0/README.md) document scope, residuals, omissions and next evidence needs.

## Architecture and artifacts

`venue.json` preserves documentary parameters and selects the default representation. `hybrid-config.json` contains engineering choices; `hybrid-fit.json` contains derived coefficients and provenance. The reference generator in `model.js` remains; `hybrid-model.js` adapts it and adds observed ground. `surface-index.js` indexes actual upward triangles for consistent deformed-mesh navigation. `cameras.js` supplies perspective orbit and orthographic map cameras.

Current GLBs: `coliseum-hybrid-0.4.0.glb`, `coliseum-0.4.0.glb` (native), and `coliseum-reference-0.4.0.glb`. Older GLBs remain in repository history/current checkout; the portable source ZIP packages current exports. Raw LAZ and CAD files are not duplicated inside the runtime ZIP. A full source rebuild requires the complete repository.

Research basis: this is a bounded adaptation of [combined Scan-to-BIM/Scan-vs-BIM](https://doi.org/10.1016/j.autcon.2014.05.014), [hybrid primitives and meshes](https://doi.org/10.1007/s11263-012-0517-8), and [curved-building fitting](https://arxiv.org/abs/2003.09934). It does not reproduce those algorithms or import their reported accuracy. Three.js is MIT licensed; USGS elevation data are public domain with attribution. Research documents retain their publishers' rights.
