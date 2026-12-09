# Experimental hybrid CAD supplement — 0.4.0

These files exchange the actual mixed-evidence hybrid geometry. They do not replace R001 or the observed 0.3 surface supplement.

- **IFC4:** component IDs and evidence properties retained; tessellated components are marked open (`Closed=False`) rather than claiming solid-volume validity.
- **FreeCAD:** native mesh components, internally millimetres; reopened facet coordinates checked against the source mesh.
- **DXF:** five fitted/reference cross-section envelopes and withheld native returns, in metres. This is a comparison drawing, not a dimensioned as-built plan or row inventory.

CAD axes are X=Three.js X, Y=−Three.js Z, Z=Three.js Y. The manifest retains the reversible native EPSG:6340/NAVD88 frame, original source hashes, fit/config hashes, units, omissions and executed reopen/audit results. Reference XY alignment remains provisional.

Decorative instanced chairs are excluded from this CAD supplement; `seats` remains a metadata identity. The viewer GLB retains those explicitly estimated visual instances. No artifact certifies actual floor slabs, walking surfaces, accessible routes, structural behavior or SR-3D-10 physical accuracy.

Rebuild from repository root after fitting:

```sh
node apps/coliseum-mvp/scripts/export-hybrid-cad-input.mjs
python research/coliseum-cad/scripts/build_hybrid.py
```

Requires CAD Python dependencies and FreeCAD; the supplied Linux script uses `/usr/lib/freecad-python3/lib`. Geometry is reproducible; container timestamps can change binary checksums. The manifest records the delivered file checksums. USGS public-domain attribution and all reference-document rights remain applicable.
