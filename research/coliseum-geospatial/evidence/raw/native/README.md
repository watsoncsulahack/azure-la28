# Original Coliseum native LAZ files

Both original USGS tiles are stored here as complete binary Git files. Each is below GitHub's 100 MiB per-file limit. A normal clone includes the complete files.

| Tile / file | Bytes | Decoded points | Direct download |
| --- | ---: | ---: | --- |
| [USGS_LPC_CA_LosAngeles_B23_11SLT038000376400.laz](USGS_LPC_CA_LosAngeles_B23_11SLT038000376400.laz) | 64,160,267 | 14,070,854 | [Download LAZ](https://raw.githubusercontent.com/watsoncsulahack/azure-la28/main/research/coliseum-geospatial/evidence/raw/native/USGS_LPC_CA_LosAngeles_B23_11SLT038000376400.laz) |
| [USGS_LPC_CA_LosAngeles_B23_11SLT038100376400.laz](USGS_LPC_CA_LosAngeles_B23_11SLT038100376400.laz) | 63,589,240 | 15,047,857 | [Download LAZ](https://raw.githubusercontent.com/watsoncsulahack/azure-la28/main/research/coliseum-geospatial/evidence/raw/native/USGS_LPC_CA_LosAngeles_B23_11SLT038100376400.laz) |

Total: **127,749,507 bytes; 29,118,711 decoded points**. The Coliseum study-area crop contains 8,111,643 points; these full tiles also include surrounding terrain and buildings.

Dataset: **USGS CA_LosAngeles_1_B23**, acquired 2023-01-08 through 2024-01-07. Native encoding is LAS 1.4, point format 6, compressed as LAZ. Embedded CRS is **EPSG:6340** (NAD83(2011) / UTM zone 11N) plus **EPSG:5703** (NAVD88 height / Geoid18), in metres. Coordinate scales are 0.01 m; they do not establish physical accuracy.

## Use with ChatGPT

Give ChatGPT this README and the direct download links above. A session with Python execution, file/network access and `laspy[lazrs]` plus `pyproj` can load the binaries. GitHub repository search or text retrieval alone may not decode LAZ. The [native headers](../../reports/native-binary-headers.json), [source inventory](../../source-inventory.json) and [inspection report](../../NATIVE_LAZ_FOLLOWUP.md) are readable without decoding the point cloud.

For a Python session with a local clone, install `laspy[lazrs]` and `pyproj`, then run from the repository root:

```python
from pathlib import Path
import laspy

folder = Path("research/coliseum-geospatial/evidence/raw/native")
for path in sorted(folder.glob("*.laz")):
    with laspy.open(path) as reader:
        print(path.name, reader.header.point_count, reader.header.parse_crs())
        points = reader.read_points(5)
        print(list(zip(points.x, points.y, points.z)))
```

For full processing, use `reader.chunk_iterator(...)` to avoid loading all points at once. Preserve native coordinates, classifications, return numbers and withheld flags. These files do not establish walking-surface connectivity or an accepted geographic registration for the Three.js model.

## Integrity and provenance

[SHA256SUMS](SHA256SUMS) contains the recorded original SHA-256 values. From this directory, verify with:

```sh
sha256sum -c SHA256SUMS
```

The adjacent `.receipt.json` files preserve the original USGS download URLs, HTTP metadata and acquisition times. GitHub hosts byte-identical copies; no filtering, reprojection, resampling or recompression was applied. USGS source attribution and metadata limitations continue to apply. These US federal elevation data are public domain; retain attribution when reusing them.

The other bulk EPT, DEM and document caches remain excluded from Git. This explicit exception publishes only these two native LAZ files, their receipts and this index. Model geometry and accuracy requirements are unchanged.
