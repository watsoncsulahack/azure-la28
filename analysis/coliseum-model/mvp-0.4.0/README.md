# MVP 0.4 — hybrid reconstruction and perspective orbit

This iteration combines native observations with the earlier parametric reconstruction. It adds a third-person **perspective orbit**, retaining first-person exploration and the overhead orthographic map. The opening view is the experimental hybrid in 3D orbit; changing geometry preserves that camera position.

The hybrid is a **bounded vertical-profile pilot**, not a complete as-built reconstruction. Reference XY, component IDs and source-control values are preserved. Horizontal pose and physical boundary definitions remain provisional; no surveyed registration or ICP pose is invented. Native CRS and NAVD88 height remain unchanged.

## Fitting workflow executed

1. Verify and decode both original native LAZ files: 29,118,711 records. Usable class 1/2 returns are inspected; first returns with LAS withheld=0 form the visible-envelope subset. Original raw attributes remain preserved in the LAZ files.
2. Reserve every fifth native record, five complete angular wedges with buffers, and a central-field strip. All fitting and the diagnostic native grid exclude spatial holdouts/buffers. Overlap audits must remain zero.
3. Fit a robust field plane and seventeen cubic bowl profiles at 10° stations across 150–310° in the reference ellipse convention. Profile fitting uses radial-bin medians and Huber reweighting. A poorly supported west/display profile borrows neighbouring supported profiles and records the inference.
4. Apply vertical corrections to the existing bands/coping and reposition estimated seat instances. Field dimensions and the original football configuration remain as reference controls. Transition blends, risers, rows, chairs, shell adjustments and inferred circulation remain labelled.
5. Replace flat exterior park/drive/path hypotheses with supported native exterior ground. Omit the affected north/west exterior stair links; no verified replacement route is inferred.
6. Compare actual rendered upward triangles with withheld returns. Keep coverage, fixture exclusions, boundary-blend residuals, maxima and missing support visible.

The original 80 bands are still schematic. Fit targets are visible seating envelopes, potentially including seat tops and fixtures, **not surveyed floor slabs**. Field-to-bowl transition geometry is an engineering inference. The modern tower, arches, cauldron details, other bowl regions and retained circulation retain their prior evidence/assumption classifications.

## Comparison

See [full results](comparison.json) and the [section figure](../../../apps/coliseum-mvp/dist/data/hybrid-profiles.png). Errors are vertical rendered-surface height minus native first-return height in the fixed provisional frame.

| Test | Reference RMSE | Hybrid RMSE | Interpretation |
| --- | ---: | ---: | --- |
| Spatial bowl holdout, 5,480 returns | 6.628 m | 0.880 m | Five complete angular wedges excluded from every fit stage |
| Individual bowl-return holdout, 5,787 returns | 6.746 m | 2.304 m | Includes inferred transition regions near pilot boundaries |
| Core individual bowl returns (separately sampled) | 6.441 m | 0.374 m | Fully fitted part, outside blend regions |
| Boundary-blend returns (separately sampled) | 8.420 m | 6.077 m | Inferred transition back to the reference; remaining discrepancy |
| Spatial field strip, 5,412 returns | 0.0414 m | 0.0388 m | Modest field-plane improvement; no datum acceptance |

The spatial bowl median absolute residual is 0.343 m, P95 2.041 m, maximum 3.516 m. Reference and hybrid support all sampled returns in that declared analysis domain. These results apply only to the selected pilot and target surfaces, not the entire stadium.

The training-only native grid correctly has **zero support** inside the withheld angular wedges and field strip. Its missing predictions are not failed measurements and are never counted as passing. On individual bowl-return holdouts outside the spatial buffers it has approximately 95.5% support and RMSE 0.118 m, closer to local observations than the regularized hybrid. Thus the hybrid improves generalization relative to the old reference while trading some scan fidelity for architectural structure, complete hypotheses and boundary blending. The core/blend groups in the full report identify where remaining errors occur.

These are **same-survey generalization diagnostics**, not independent physical accuracy. Model/frame errors and source uncertainties are not independently resolved. SR-3D-10 remains NOT_VALIDATED; its original requirement and pending change proposal are preserved.

## Views and evidence

- **3D orbit:** perspective rotation, pan and zoom around the stadium; mouse or touch. Reset restores a framed stadium view. No avatar is introduced.
- **First-person:** existing keyboard/joystick/swipe exploration, sampling actual deformed triangles; movement is inspection, not certified traversability.
- **Overhead map:** existing orthographic map retained.
- **Evidence colors:** blue denotes fitted surface hypotheses, green observed exterior ground, gold reference/inferred details, risers, blend regions and fixture-box inference. These categories are not numerical confidence levels.
- **Compare:** both spatial and individual-return tests with support fractions and a cross-section figure. All three geometry choices retain the camera pose.

## Verification and artifacts

The original 13 audited source conversions and 12 reference-generator checks remain. Hybrid geometry/normals, source/config checks, 63 ray-versus-navigation comparisons, holes/visibility and evidence toggling are checked. Actual Three.js cameras and OrbitControls receive synthetic mouse/touch/wheel events in Node, covering rotation, pan, pinch, disabled controls and desktop/portrait/landscape framing.

All three current GLBs are exported and reimported with stable IDs, metre scale and frame/fit metadata. The [CAD supplement](../../../research/coliseum-cad/hybrid-0.4.0/README.md) includes mixed-evidence IFC/FreeCAD meshes and fitted/reference DXF sections. Its original R001 and observed 0.3 packages remain unchanged.

**Current browser rendering/layout and physical-device QA were not run:** this managed Sites session lacks its required browser-control tool. The new camera/control unit tests do not establish actual browser/device behavior. `browser-validation.json` records this limit and preserves prior 0.3 results separately.

Generated inventories, traceability, artifact hashes and fit diagnostics accompany this report. Scratch decoded caches require source/frame signatures and their own checksum; a clean source rebuild does not require a cache. Full instructions are in the [MVP README](../../../apps/coliseum-mvp/README.md).

## Research adaptation and remaining work

This implementation adapts the ideas of [combined Scan-to-BIM/Scan-vs-BIM](https://doi.org/10.1016/j.autcon.2014.05.014), [hybrid primitives and mesh patches](https://doi.org/10.1007/s11263-012-0517-8), and [curved-building fitting from airborne data](https://arxiv.org/abs/2003.09934). It uses a deliberately simpler local polynomial fit; it does not implement those papers' algorithms or inherit their reported accuracy. A [2025 stadium study](https://doi.org/10.1186/s43065-025-00140-4) provides a ground-scan/field-measurement precedent, with different observability from our airborne sources.

Priority evidence remains current surveyed controls and a NAVD88 benchmark; matching field/bowl boundary definitions; permanent-versus-temporary feature classification; actual slabs, risers, clear widths, gradients and indoor connectivity. Next fitting work should address pilot-boundary transitions and expand only where observations support it, with independent controls and feature-specific tolerances.
