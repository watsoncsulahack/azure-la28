#!/usr/bin/env python3
"""Rebuild viewer observations directly from the two checked-in, unmodified LAZ tiles.

Requires numpy, scipy, laspy[lazrs]. No download, vertical conversion, inferred
floor, gap filling, building extrusion or architectural boundary fitting occurs.
"""
import hashlib
import json
from pathlib import Path

import laspy
import numpy as np
from scipy.stats import binned_statistic

ROOT = Path(__file__).resolve().parents[3]
EVIDENCE = ROOT / 'research/coliseum-geospatial/evidence'
OUT = ROOT / 'apps/coliseum-mvp/dist/data'
FRAME = json.loads((EVIDENCE / 'reports/candidate-registration.json').read_text())
EXPECTED = {line.split()[1]: line.split()[0] for line in
            (EVIDENCE / 'raw/native/SHA256SUMS').read_text().splitlines() if line.strip()}
X0, Z0, STEP, NX, NZ = -270, -230, 1, 541, 461
N = NX * NZ
NO_DATA, MIN_POINTS, MAX_EDGE = -32768, 3, 2.0


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def stats(values):
    a = np.asarray(values)
    if not len(a):
        return {'count': 0}
    return {'count': int(len(a)), 'signedMedianM': float(np.median(a)),
            'medianAbsoluteM': float(np.median(abs(a))),
            'rmseM': float(np.sqrt(np.mean(a * a))),
            'p95AbsoluteM': float(np.percentile(abs(a), 95)),
            'maxAbsoluteM': float(max(abs(a)))}


def build():
    chunks, sources, decoded = [], [], 0
    angle = FRAME['grid_rotation_radians']
    c, s = np.cos(angle), np.sin(angle)
    e0, n0 = FRAME['origin_epsg6340_m']
    h0 = FRAME['field_reference_z_m']
    for name, expected in sorted(EXPECTED.items()):
        path = EVIDENCE / 'raw/native' / name
        sha = digest(path)
        if sha != expected:
            raise ValueError(f'Source checksum mismatch: {name}')
        with laspy.open(path) as reader:
            sources.append({'file': str(path.relative_to(ROOT)), 'sha256': sha,
                            'bytes': path.stat().st_size, 'points': reader.header.point_count,
                            'receipt': str(path.with_suffix('.laz.receipt.json').relative_to(ROOT)),
                            'crs': str(reader.header.parse_crs())})
            for points in reader.chunk_iterator(1_000_000):
                # Split BEFORE any spatial filtering; hold out every fifth native
                # record. These returns share the survey and are not external control.
                held = (np.arange(len(points), dtype=np.int64) + decoded) % 5 == 0
                decoded += len(points)
                good = ((points.return_number == 1) & (points.withheld == 0) &
                        np.isin(points.classification, [1, 2]))
                e, n = np.asarray(points.x)[good] - e0, np.asarray(points.y)[good] - n0
                x, z = c * e + s * n, s * e - c * n
                inside = ((x >= X0 - .5) & (x < X0 + NX - .5) &
                          (z >= Z0 - .5) & (z < Z0 + NZ - .5))
                chunks.append(np.column_stack([x[inside], np.asarray(points.z)[good][inside] - h0,
                                               z[inside], np.asarray(points.classification)[good][inside],
                                               held[good][inside]]))
        print(f'Decoded and verified {name}', flush=True)
    points = np.concatenate(chunks)
    del chunks
    ix = np.floor(points[:, 0] - X0 + .5).astype(int)
    iz = np.floor(points[:, 2] - Z0 + .5).astype(int)
    cells = iz * NX + ix
    training = points[:, 4] == 0
    count = np.bincount(cells[training], minlength=N)
    heights = binned_statistic(cells[training], points[training, 1], statistic='median',
                               bins=np.arange(N + 1) - .5).statistic
    valid = (count >= MIN_POINTS) & np.isfinite(heights)
    encoded = np.full(N, NO_DATA, dtype='<i2')
    encoded[valid] = np.rint(heights[valid] * 100).astype('<i2')
    heights = encoded.astype(float) / 100
    ground = np.bincount(cells[training & (points[:, 3] == 2)], minlength=N)
    xx, zz = np.meshgrid(np.arange(NX) + X0, np.arange(NZ) + Z0)
    xx, zz = xx.ravel(), zz.ravel()
    inside_bowl = (xx / 166) ** 2 + (zz / 116) ** 2 < 1
    tower = (abs(xx) < 110) & (zz > 65)
    # An EXPLORATION mask, never a pedestrian/accessible-route classification.
    preview = valid & ((inside_bowl & ~tower & (heights < 37)) |
                       ((ground >= MIN_POINTS) & (ground >= count * .5)))
    flags = valid.astype('u1') | (preview.astype('u1') << 1)
    support = np.minimum(count, 255).astype('u1')
    # Match native-surface.js exactly: diagonal (10,01), no bridge across a
    # missing node or a >2m triangle-height spread. Quantized heights are tested.
    a = np.arange(N).reshape(NZ, NX)[:-1, :-1].ravel()
    triangles = np.concatenate([np.column_stack([a, a + NX, a + 1]),
                                np.column_stack([a + 1, a + NX, a + NX + 1])])
    tv = valid[triangles].all(axis=1) & (np.ptp(encoded[triangles].astype(np.int32), axis=1) <= round(MAX_EDGE * 100))
    visible = triangles[tv]
    # Held-out return heights compared with the ACTUAL rendered triangles.
    test = points[~training]
    gx, gz = test[:, 0] - X0, test[:, 2] - Z0
    cx, cz = np.floor(gx).astype(int), np.floor(gz).astype(int)
    inner = (cx >= 0) & (cx < NX - 1) & (cz >= 0) & (cz < NZ - 1)
    test, gx, gz, cx, cz = test[inner], gx[inner], gz[inner], cx[inner], cz[inner]
    tx, tz, base = gx - cx, gz - cz, cz * NX + cx
    first = tx + tz <= 1
    tri = np.column_stack([np.where(first, base, base + 1), base + NX,
                           np.where(first, base + 1, base + NX + 1)])
    supported = valid[tri].all(axis=1) & (np.ptp(encoded[tri].astype(np.int32), axis=1) <= round(MAX_EDGE * 100))
    predicted = np.where(first, heights[base] + (heights[base + 1] - heights[base]) * tx +
                         (heights[base + NX] - heights[base]) * tz,
                         heights[base + NX + 1] + (heights[base + NX] - heights[base + NX + 1]) * (1 - tx) +
                         (heights[base + 1] - heights[base + NX + 1]) * (1 - tz))
    x, z = test[:, 0], test[:, 2]
    field = (abs(x) < 70) & (abs(z) < 25)
    bowl = ((x / 166) ** 2 + (z / 116) ** 2 < 1) & ~field & ~((abs(x) < 110) & (z > 65))
    report = {'scope': 'Same-survey withheld-return vertical generalization diagnostics, not independent absolute accuracy.',
              'split': 'Every fifth native record withheld before filtering; remaining records train 1m-cell medians.',
              'decodedNativeRecords': decoded, 'eligibleFirstReturnsInWindow': len(points),
              'observedNodes': int(valid.sum()), 'totalNodes': N,
              'renderedTriangles': len(visible), 'renderedProjectedAreaM2': len(visible) / 2,
              'windowAreaM2': (NX - 1) * (NZ - 1),
              'projectedCoverageFraction': len(visible) / (2 * (NX - 1) * (NZ - 1)),
              'eligibleWithheldReturns': len(test), 'unsupportedWithheldReturns': int((~supported).sum()),
              'unsupportedPolicy': 'Excluded from residual statistics; never counted as passing.',
              'residualConvention': 'Predicted generalized surface height minus native return height, metres.',
              'zones': {}}
    for label, zone in [('all', np.ones(len(test), bool)), ('fieldInterior', field), ('bowlAnalysisZone', bowl)]:
        report['zones'][label] = {**stats((predicted - test[:, 1])[supported & zone]),
                                 'eligibleReturns': int(zone.sum()),
                                 'coverageFraction': float((supported & zone).sum() / max(1, zone.sum()))}
    # Retain a deterministic bounded sample of WITHHELD bowl returns for
    # diagnostics against the actual old generator/navigation implementation.
    # Float32 display coordinates introduce sub-millimetre encoding effects.
    comparison_zone = bowl & ((x / 92) ** 2 + (z / 44) ** 2 >= 1) & (x < 110) & (z < 55)
    comparison = test[comparison_zone, :3]
    comparison = comparison[::max(1, int(np.ceil(len(comparison) / 5000)))].astype('<f4')
    # Voxel subsample: retain actual measured points, not voxel centroids. Point
    # selection includes held-out returns for INSPECTION ONLY, not triangulation.
    vox = np.floor(points[:, :3] / [1.5, .75, 1.5]).astype(np.int32)
    _, keep = np.unique(vox, axis=0, return_index=True)
    scan = points[np.sort(keep), :3].astype('<f4')
    OUT.mkdir(parents=True, exist_ok=True)
    files = {'heights': ('native-heights.i16', encoded), 'flags': ('native-flags.u8', flags),
             'support': ('native-support.u8', support), 'scan': ('native-scan.f32', scan),
             'validationPoints': ('native-withheld.f32', comparison)}
    assets = {}
    for key, (name, array) in files.items():
        path = OUT / name
        array.tofile(path)
        assets[key] = {'file': name, 'bytes': path.stat().st_size, 'sha256': digest(path)}
    metadata = {'schemaVersion': 1, 'id': 'native-visible-surface', 'revision': '0.3.0',
                'generator': 'scripts/build-native-surfaces.py', 'sources': sources,
                'acquisitionPeriod': '2023-01-08 / 2024-01-07',
                'license': 'USGS public-domain elevation data; preserve source attribution and receipts.',
                'horizontalCRS': 'EPSG:6340 NAD83(2011) / UTM zone 11N',
                'verticalCRS': 'EPSG:5703 NAVD88 height; Geoid18 per project metadata',
                'frame': {**FRAME, 'usage': 'Reversible display transform of native measurements. Correspondence to the schematic reference reconstruction remains provisional.'},
                'grid': {'minX': X0, 'minZ': Z0, 'stepM': STEP, 'nx': NX, 'nz': NZ,
                         'heightScaleM': .01, 'noData': NO_DATA, 'minTrainingReturns': MIN_POINTS,
                         'maxTriangleHeightSpreadM': MAX_EDGE, 'endian': 'little',
                         'flags': {'1': 'observed training median', '2': 'exploration preview; not walkability'},
                         'nodeSupport': 'First-return count clipped at 255; class 1 or 2, withheld=0.',
                         'resampling': 'Median at cell centre; no gap fill. Coordinates rounded to 1m grid; heights encoded at 0.01m, not an accuracy claim.'},
                'comparisonPointCount': len(comparison),
                'scanPointCount': len(scan), 'scanVoxelM': [1.5, .75, 1.5], 'assets': assets,
                'analysisZones': 'Field, bowl, tower and peristyle groups are schematic display partitions; they do not establish physical feature boundaries.',
                'limitations': ['2.5D visible surface includes seat/fixture/vegetation tops and roofs; vertical walls and multi-level interiors are incomplete.',
                                'Missing or discontinuous triangles remain holes; exterior ground and interior bowl preview masks do not certify traversability.',
                                'Published field/bowl boundary definitions remain unresolved; original reference dimensions are preserved.',
                                'Source density, 1m resampling and correlated held-out returns do not establish SR-3D-10 compliance.',
                                'County 2008 roof/courtyard and municipal inventory overlays are historical context, not current footprints or accessible routes.'],
                'validation': report}
    (OUT / 'native-surface.json').write_text(json.dumps(metadata, indent=2) + '\n')
    print(json.dumps(report, indent=2))


if __name__ == '__main__':
    build()
