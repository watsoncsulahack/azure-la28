# Coliseum viewer 0.4.6

Open **Help → Floor datum and reference points** to see the signed elevations and turn on the datum grid in 3D orbit. The nominal street/entrance concourse defines the **XY plane at Z = 0**. X is schematic east, Y schematic north and Z up, all in metres. The origin is directly above midfield.

| Datum point | Reference model Z | Hybrid model Z |
| --- | ---: | ---: |
| D0 · Floor origin | 0.00 m | 0.00 m |
| D1 · Midfield turf | −12.37 m | −12.38 m |
| D2 · North rim coping | +22.83 m | +22.83 m |
| D3 · Northwest exterior wall top | +21.73 m | +21.73 m |

These are model elevations, not surveyed benchmarks. The 40 ft 9 in field-to-street dimension (M011) sets the datum relative to the nominal field envelope. D1 is on the modeled turf above that envelope, and the hybrid turf also follows the fitted scan plane. The architectural GLBs use standard glTF Y-up with the floor at Y=0, and include `floor-datum-XY-Z0` and four named reference nodes. In a Z-up frame, use `(X, Y, Z) = (glTF X, −glTF Z, glTF Y)`. The hybrid export retains a corrected transform back to native coordinates; the native LiDAR GLB itself is unchanged. Earlier CAD deliverables remain archived and are not this revision.
The east façade follows the annotated aerial with a continuous curved 15-arch arcade, stepped wall returns tying into the bowl rim, outer pylons and two lower office wings. The central passage retains its open gate and steeper red stair. The architectural reference and hybrid representations both include the updated geometry.

Use **Entrance** and **Stairs** in the viewer, or open `?view=entrance` / `?view=terraces`. These details are reusable geometry nested beneath `peristyle`; the other seven top-level component groups remain available. Both architectural modes include the refinement; the native LiDAR comparison remains observation-only.

New dimensions are manually interpreted from original, uncalibrated photographs, with repeated-feature and constant-rise architectural constraints. AI-cleaned derivatives are excluded from measurements. No camera calibration, photogrammetric reconstruction or independent physical validation is claimed. Exact rail/gate design, pole inventory and flag graphics remain estimates. `dist/data/entrance-refinement.json` records sources and the assembly; `entrance-validation.json` checks 640 stair mesh/navigation samples, ascent/descent, the open central passage and exterior lettering placement. The DejaVu Sans outline subset retains its license in `dist/vendor/DEJAVU-LICENSE.txt`.

The architectural models render 67,302 estimated seats, including 1,116 club seats in C401–C412. The 100, 200 and 300 levels follow 105 seating blocks from the USC football map; the Concept3D index cross-checks the numbered IDs. Treads stay level and retain the bowl’s curve. Straight section/aisle lines in plan, precise cut endpoints, and centered seat runs remove the old per-row boundary drift. Upper blocks beside the Peristyle were adjusted locally for wall clearance without changing their order or numbers. Open **Help → Seating layout**, select a section and choose **View section** to inspect it.

The [seating reference](dist/data/seating-reference.json) records **76,119 permanent seats** from the technical guide, promoter guide totals by level, and source differences. The 100, 200 and 300 levels provide up to 43, 25 and 25 seating rows respectively, with two additional treads for cross aisles. Section-specific row ranges follow the [public football section listings](https://stadiumseatingcharts.com/la-memorial-coliseum/sections/). Row positions, aisle widths and seat spacing are model estimates. The [Coliseum ADA page](https://www.lacoliseum.com/ada-information/) identifies street-level access and services; it does not supply survey heights or a complete seat inventory. Use that page, not this model, for accessibility information.

The original 0.4.0 scan envelope was applied directly to terraces, producing dips and humps. The viewer now retains constant row rise instead of treating visible seat/fixture elevations as concrete slab elevations. Native LiDAR surfaces, the original profile coefficients and the archived 0.4.0 comparison remain available. Those original residual metrics do not validate the current regularized rows. Field plane and exterior observed ground remain scan-derived.

## Component construction

The root contains eight groups: `context`, `field`, `bowl`, `seats`, `circulation`, `tower`, `peristyle` and `displays`. `model.js` constructs the reference using boxes, extruded arch profiles, cylinders and annular terrace meshes. Two instanced meshes reuse the seat back and seat pan/support geometry. `hybrid-model.js` keeps structural rows uniform, fits the field to the measured plane and substitutes native exterior ground. `surface-index.js` indexes actual upward triangles for navigation. `app.js` manages representation selection, cameras, controls and dialogs. The help panel explains all eight groups.

The football rectangle is 120 × 53⅓ yards, including two 10-yard end zones. Five-yard lines, one-yard sideline ticks, NCAA hashes 40 feet from each sideline, yard numerals and directional indicators are separate exportable geometry. Seat assemblies use local -Z as their front and rotate toward the inward ellipse normal.

This is a visual reconstruction. Foundations, reinforcement, hidden beams, structural connections and accessible routes are not established. All original physical-accuracy limitations remain.

## Checks and downloads

Run `npm run check` from this directory. Evidence checks require the full upstream research tree at its original relative location. `npm run export` regenerates and reimports all three 0.4.6 GLBs. `stadium-details-validation.json` records geometry checks, modeled seating totals and datum coordinates for both architectural modes.

With the local HTTP viewer running, `npm run check:datum-browser` checks the datum overlay, section selection and GLB download in headless Chromium. It is not a full touch or screenshot test.

The viewer download button serves the current 0.4.6 GLB for the selected representation. The source ZIP contains the matching runtime and scripts. The `Compare` panel explicitly labels the original scan-fit study as archived 0.4.0 results.

## Original 0.4.0 research notes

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
