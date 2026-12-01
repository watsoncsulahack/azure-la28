# Viewer 0.4.1 and licensed image reference checkpoint

The current viewer uses uniform inferred concrete terrace rows, upright inward-facing seat assemblies with pedestal supports, and college football markings. It retains a scan-fitted field plane, observed native exterior ground, the LiDAR/reference comparison modes and the original source dimensions. The 0.4.0 fitted bowl profiles, comparison plots and CAD artifacts remain archived research; their residual metrics do not validate the current regularized rows.

The release adds a [32-image reference dataset](../../../research/coliseum-image-references/README.md), a [methods and literature inventory](../methods-and-literature.md) including the four owner-supplied papers, and [third-party rights notices](../../../THIRD_PARTY_NOTICES.md). Source photographs retain their own licenses. No project-wide code license has been selected.

## Verification executed

- `npm --prefix apps/coliseum-mvp run check`: source/model controls, navigation, geospatial overlay, native integrity/surfaces, hybrid consistency, cameras/orbit and stadium details passed.
- Stadium-detail checks covered 160 terrace rows and 92,676 seat assemblies across reference and hybrid modes; five-yard lines, one-yard sideline ticks, NCAA hash spacing and yard numerals passed.
- `npm --prefix apps/coliseum-mvp run export`: all three current GLBs regenerated and reimported with component identities, metre scale and relevant frame metadata preserved.
- `python research/coliseum-image-references/v1/scripts/verify_dataset.py`: 32 unique images, 32 source revision records, CSV/JSON parity, component links and 119 file hashes passed.
- Separate licensing checks confirmed 5 CC0, 13 CC BY and 14 CC BY-SA photographs, each with a matching author credit, source URL and Creative Commons license link.
- `npm --prefix apps/coliseum-mvp run report` and `run package`: current validation/manifest checksums and portable source archive regenerated.

Browser rendering/layout and physical-device QA remain unverified in this session. Synthetic camera/control events and numerical geometry checks do not replace those checks. Independent physical acceptance remains `NOT_VALIDATED`.

## Next geometric work

The image dataset has not yet registered photo cameras or changed the jumbotron/peristyle geometry. The single modeled west display has documentary face dimensions and an estimated hard-coded pose; permanent display inventory and placement need comparison with modern images. Arch bays, crown shape, façade curvature and depth remain candidates for constrained image-guided fitting. Use source-backed dimensional anchors and held-out views; do not treat the estimated 105 m span as independent ground truth.
