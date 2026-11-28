# Native observed surfaces — MVP 0.3.0

These are generalized **open surfaces**, derived from the same 422,060 supported 1 m triangles as the default MVP. They are not architectural solids, verified walking floors or a construction specification. The original [R001 reference](../README.md) is preserved.

| Artifact | Content |
| --- | --- |
| `coliseum-observed-0.3.0.ifc` | IFC4 open triangulated geographic element, metre units, source properties; no inferred walls or storeys |
| `coliseum-observed-0.3.0.FCStd` | Reopenable native FreeCAD mesh, internal millimetres, provenance properties |
| `coliseum-observed-0.3.0.glb` | Metre/Y-up export from the **reopened FreeCAD mesh**, separate from the viewer's semantically partitioned GLB |
| `coliseum-observed-4m-0.3.0.dxf` | Explicit 4 m drawing LOD, metre units; each coarse cell requires complete underlying 1 m support |
| `manifest.json` | Hashes, frame, units, coverage limits and executed reopen checks |

CAD coordinates: X=Three.js X, Y=−Three.js Z, Z=Three.js Y. `manifest.json` includes the reversible transformation to native EPSG:6340 XY and NAVD88 height. The historic candidate frame's correspondence to the reference model remains provisional. No vertical datum conversion is performed.

The IFC and reopened FreeCAD triangle coordinates are checked against the viewer's source grid. The IFC is marked `Closed=False`. CAD-derived GLB uses the reopened FreeCAD facets. The DXF is reopened/audited; its coarser surface differs from supported 1 m grid nodes by RMSE **0.163 m**, P95 absolute **0.288 m**, maximum **2.15 m**. These numbers describe simplification only. Use the 1 m files for detailed comparison; no artifact establishes physical tolerance compliance.

From repository root, with the evidence/CAD Python dependencies and FreeCAD installed:

```sh
python research/coliseum-cad/scripts/build_observed_surfaces.py
```

The script uses `/usr/lib/freecad-python3/lib` in this Linux environment. Original native-source hashes are retained in the manifest. Geometry is reproducible; IFC/DXF/FCStd container timestamps and resulting file hashes may change on rebuild. USGS public-domain source attribution and all model limitations apply. Hidden surfaces, event configuration, vertical walls, individual seats and walkability remain unresolved.
