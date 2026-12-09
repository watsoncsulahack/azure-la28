# Geometry and evidence release assessment — MVP 0.3.0

Updated 2026-11-28 (Los Angeles). This supersedes the initial PR4 assessment that native points were unavailable and 0.3 only added GIS annotations.

The default model now uses **native USGS observations**, with the earlier procedural reconstruction preserved as an explicit comparison mode. The interactive game architecture, original dimension inputs, stable identities and export pipeline remain. **Independent physical accuracy and accessible-route readiness remain unvalidated.**

## Changes to the attempted 0.3

The initial PR4 added 10 municipal centerlines, 20 historic ramp markers and a 2008 bounds rectangle, while retaining all 0.2 stadium geometry and its old GLB download. It did not use the native point files.

This iteration decodes both complete native tiles directly, verifies their recorded SHA-256 hashes, generates compact source-backed surfaces, makes those surfaces the default, and provides genuine native/reference 0.3 GLBs. It does not depend on an ignored NPZ cache. Native source files are committed on main; their receipts and full acquisition catalog remain authoritative provenance records.

| Area | Current implementation | Evidence/status |
| --- | --- | --- |
| Field, bowl, visible roofs and terrain | 1 m median height surface; 422,060 supported triangles | Derived from native first returns; generalized visible surfaces, not architectural floors |
| Reference geometry | Original procedural bowl, published scalar controls, estimated seats/stairs/tower floors | Preserved; source transcription and internal consistency only |
| Native navigation | Exact rendered-triangle sampler plus a declared preview mask | Inspection movement; no real-world traversability/gradient acceptance |
| Missing/occluded geometry | Holes retained; discontinuous triangles omitted | Explicitly unobserved, never counted as passing |
| GIS context | Original 10 centerlines, 20 ramp records, 2008 bounds rectangle; projection is reproducible | Historical annotations only; excluded from navigation |
| Geographic frame | Reversible native-coordinate display transform | Native measurements retain their CRS; correspondence to the old schematic origin/orientation remains provisional |
| IFC/FreeCAD/GLB | Full-resolution open observed surfaces; CAD-derived GLB from reopened FCStd | Unit, facet and frame checks; no inferred solids |
| DXF | Labelled 4 m LOD with complete underlying 1 m support | Simplification error separately quantified |
| Game controls | First-person and map retained; representation selector, scan layer, correct downloads, resilient loading | Browser/controller tests; map-reset event bubbling bug fixed |

## Reproducible source and processing record

[Source inventory](../mvp-0.3.0/source-inventory.json), [traceability matrix](../mvp-0.3.0/component-traceability.csv), [reference mesh inventory](../mvp-0.3.0/reference-inventory/component-traceability.csv), [discrepancy register](../mvp-0.3.0/discrepancy-register.csv) and [artifact hashes](../mvp-0.3.0/artifact-checksums.json) identify inputs, processing choices and exceptions. Full source metadata, receipts and original files remain under `research/coliseum-geospatial/evidence/`.

Both tiles contain **29,118,711 records**. The native builder filters first returns, class 1/2, LAS withheld=0, inside a padded cell-centered window. It retains **3,553,448 eligible returns** and reserves every fifth native record before filtering. The display grid spans X −270…270 m, Z −230…230 m in the candidate local frame. This is a bounded viewer window, not all full-tile coverage or a surveyed venue boundary.

At least three training returns support each node; heights are medians in centered 1 m cells. No empty-node interpolation occurs. Triangles require all three supported nodes and no more than 2 m height spread. The diagonal, encoded heights, gap policy and sampler are shared by rendering/navigation/export and checked across Python/JavaScript. These thresholds, display partitions and preview masks are **engineering choices**, not surveyed dimensions or feature tolerances.

Native horizontal CRS is EPSG:6340, NAD83(2011)/UTM zone 11N; height is NAVD88/EPSG:5703, Geoid18 per project metadata, in metres. Display Y subtracts the existing field reference height of 42.55 m. No vertical datum conversion occurs. The candidate center/orientation derives from a historic courtyard. Its metric conversion and reversible matrix do not establish current surveyed architectural control, true-north alignment, or independent uncertainty bounds.

The county stadium/courtyard records remain principally **2008 roof-line context**, despite the distribution's 2020 name. They do not justify reshaping a modern wall/tower footprint. The DEM's previously reported approximately **+11.25 m field discrepancy** remains a blocker to using it for field elevation. Neither dataset overwrites the direct native observations or published source controls.

## Geometry validation: distinguish the evidence classes

1. **Verified source transcription:** 13 previously audited numeric controls remain unchanged and are checked against the prior source-conversion audit. Historic approximate measurements retain their original classification; converted digits do not imply accuracy.
2. **Verified internal consistency:** the 12 reference-generator controls still pass. Native tests verify source/asset hashes, finite geometry, absence of invented seats/floors, holes/cliffs, 182 rendered-mesh/sampler comparisons, 119 preview-sampler comparisons, movement and export/import consistency. These tests do not locate the physical stadium independently.
3. **Survey-derived generalization diagnostics:** held-out native records test the surface against returns excluded from its medians. They share the survey, flight processing, local frame and spatial correlation. They are not external checkpoints.
4. **Independently validated physical geometry:** **no accepted site controls or component-level physical acceptance tests were added**. SR-3D-10 remains `NOT_VALIDATED`; the original 0.30 m target and pending CR-3D-001 remain unchanged.

| Same-survey diagnostic zone | Supported held-out returns | Return coverage | Median absolute vertical residual | RMSE | P95 absolute | Maximum absolute |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Whole display window | 604,934 / 708,059 | 85.44% | 0.014 m | 1.710 m | 0.799 m | 43.893 m |
| Field interior analysis box | 19,751 / 20,065 | 98.44% | 0.006 m | 0.105 m | 0.022 m | 4.512 m |
| Bowl analysis zone | 122,427 / 127,818 | 95.78% | 0.027 m | 1.174 m | 0.184 m | 24.299 m |

Residual is **rendered median-surface height minus held-out native return height**. Unsupported returns are excluded from residual calculations and separately counted: **103,125** in the whole window. Projected triangle area coverage is **84.96%** (211,030 / 248,400 m²); this area metric differs from density-weighted return coverage. Large residuals remain reported: multiple layers, discontinuities, vegetation, fixtures and generalization need further inspection, not automatic deletion to satisfy a tolerance.

A separate provisional-frame comparison uses the **same 4,536 supported held-out bowl records** for both representations. Reference navigation-surface RMSE is 8.113 m; observed-surface RMSE is 1.485 m. P95 absolute residual decreases from 17.194 m to 0.188 m, while the observed maximum remains 17.306 m. Observed support covers 97.57% of 4,649 eligible reference records. This demonstrates improved agreement with the acquired scan on that conditional sample; it is **not an independently measured physical-accuracy claim**. Its sample and scope differ from the earlier 7.25 m diagnostic, so those values are not interchangeable.

Field-area definitions (G-01), historic bowl endpoints (G-02), actual row/tread geometry, permanent versus temporary features, and reference registration remain unresolved. The green field and other native color partitions are schematic analysis zones; they are not measured physical outlines. No published control was adjusted to force a match.

## Executed verification and deliverables

- Clean rebuild directly from both complete LAZ files reproduced all six native data/metadata files byte for byte; processing versions and hashes are recorded in [reproducibility.json](../mvp-0.3.0/reproducibility.json).
- Existing reference geometry, navigation, input-controller and orthographic-camera checks; GIS ID/count/non-navigation checks.
- Native raw/derived integrity, 13 preserved audited controls, gap/discontinuity/mask tests, exact sampler/ray comparisons and observed-surface movement.
- Both current viewer GLBs exported and reimported: stable component IDs, metre scale, native frame metadata and all 422,060 observed triangles retained. Reference seating instances preserved.
- Headless Chromium desktop/mobile rendering, two simultaneous touch contacts for move/look, geometry modes, bookmarks, downloads, loading-failure paths and portrait/landscape views. Software WebGL is not physical-phone or hardware frame-rate acceptance. [Browser result](../../../apps/coliseum-mvp/dist/data/browser-validation.json).
- IFC4 and native FreeCAD reopened, all full-resolution facet coordinates checked, CAD-derived GLB reimported. DXF reopened/audited. Its 4 m simplification has RMSE 0.163 m, P95 absolute 0.288 m, maximum 2.15 m against 1 m grid nodes; these are LOD errors, not physical accuracy. [CAD package](../../../research/coliseum-cad/observed-0.3.0/README.md).
- [Native validation](../../../apps/coliseum-mvp/dist/data/validation.json), [reference validation](../../../apps/coliseum-mvp/dist/data/reference-validation.json), consolidated manifest and portable source ZIP rebuilt.

## Readiness and next iteration

The model is ready for source inspection, generalized exterior-surface comparison and application prototyping that explicitly tolerates incomplete observations. It is **not ready to certify accessible wayfinding, pedestrian connectivity, stair/ramp dimensions or quantitative crowd-flow geometry**.

Priority work:

1. Obtain current identifiable horizontal controls and a NAVD88 benchmark. Withhold controls for validation; separate horizontal pose, vertical datum and geometry-shape residuals.
2. Inspect the large residuals and classify seat tops, permanent slabs, temporary equipment, vegetation and multi-layer surfaces. Add station-specific profiles and occlusion masks before fitting architectural rows or walls.
3. Resolve the official field-area boundary and matching historic/current outer-bowl endpoints. Preserve documentary controls until definitions match.
4. Acquire surveyed entrances, clear widths, ramps, stairs, barriers and indoor level connectivity for pedestrian/accessibility use. Inventory markers and preview movement are insufficient.
5. Establish evidence-supported feature tolerances and review CR-3D-001 through the existing requirement-change process. Perform real-device testing and, if needed, add tiled surface loading beyond the current viewer window.

The detailed implementation/rebuild instructions are in the [MVP README](../../../apps/coliseum-mvp/README.md).
