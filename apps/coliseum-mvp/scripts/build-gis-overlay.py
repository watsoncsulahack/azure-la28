#!/usr/bin/env python3
"""Regenerate optional historical annotations from the committed municipal extracts.

The original PR4 rectangle metadata is retained as a legacy diagnostic boundary;
it is never fitted to, or used for, the native visible-surface geometry.
"""
import hashlib
import json
import math
from datetime import datetime, timezone
from pathlib import Path

from pyproj import Transformer

ROOT = Path(__file__).resolve().parents[3]
DATA = ROOT / 'apps/coliseum-mvp/dist/data'


def build():
    path = DATA / 'geospatial-evidence.json'
    evidence = json.loads(path.read_text())
    frame = json.loads((ROOT / 'research/coliseum-geospatial/evidence/reports/candidate-registration.json').read_text())
    project = Transformer.from_crs(4326, 6340, always_xy=True)
    c, s = math.cos(frame['grid_rotation_radians']), math.sin(frame['grid_rotation_radians'])
    e0, n0 = frame['origin_epsg6340_m']
    def local(e, n):
        e, n = e - e0, n - n0
        return [round(c * e + s * n, 3), round(s * e - c * n, 3)]
    def convert(lonlat): return local(*project.transform(*lonlat))
    paths = ['research/coliseum-geospatial/data/curb_ramps_aoi.geojson', 'research/coliseum-geospatial/data/street_segments_aoi.geojson']
    ramps, roads = [json.loads((ROOT / p).read_text())['features'] for p in paths]
    evidence['curbRamps'] = []
    for f in ramps:
        p, xy = f['properties'], f['geometry']['coordinates']
        evidence['curbRamps'].append({'sourceId': p['OBJECTID'], 'hasRamp': p['HASRAMP'],
            'createdYear': datetime.fromtimestamp(p['CRTN_DT'] / 1000, timezone.utc).year,
            'lonLat': xy, 'localXZ': convert(xy)})
    evidence['streetSegments'] = []
    for f in roads:
        p, geometry = f['properties'], f['geometry']
        lines = [geometry['coordinates']] if geometry['type'] == 'LineString' else geometry['coordinates']
        evidence['streetSegments'].append({'sourceId': p['OBJECTID'], 'name': p['ST_NAME'], 'venue': p['VENUE_NAME'],
            'surface': p['SURFACE_TYPE'], 'claimedWidthRaw': p['ST_Width'], 'sourceGeometryType': geometry['type'],
            'localPaths': [[convert(xy) for xy in line] for line in lines]})
    a, b, c1, d = evidence['referenceFootprintBounds']['utmBBox']
    evidence['referenceFootprintBounds']['localCorners'] = [local(a, b), local(c1, b), local(c1, d), local(a, d)]
    manifest = evidence['manifest']
    manifest['stage'] = 'OPTIONAL_HISTORICAL_GIS_CONTEXT'
    manifest['surveyVintage'] = 'Municipal records include 2017 ramp creation dates; county stadium rectangle 2008. Not the LiDAR survey vintage.'
    manifest['provenance']['nativeTilesAcquired'] = 'Both complete native LAZ tiles committed on main; native-surface.json documents separately generated observations.'
    manifest['provenance']['sourceSHA256'] = {p: hashlib.sha256((ROOT / p).read_bytes()).hexdigest() for p in paths}
    manifest['coordinates']['method'] = 'pyproj EPSG:4326 to EPSG:6340, followed by inverse reversible candidate frame. GIS vertical positions remain nominal display offsets.'
    manifest['coordinates']['horizontalOperationNominalAccuracyM'] = project.accuracy
    manifest['coordinates'].pop('affineMPerDegree', None)
    manifest['warnings'] = [w for w in manifest['warnings'] if 'not embedded' not in w]
    context_warning = 'Native visible surfaces are a separate representation. This optional historical GIS context adds no navigation geometry.'
    manifest['warnings'] = [w for w in manifest['warnings'] if w != context_warning] + [context_warning]
    manifest['generator'] = 'scripts/build-gis-overlay.py'
    path.write_text(json.dumps(evidence, indent=2) + '\n')
    print(json.dumps({'ramps': len(ramps), 'roads': len(roads), 'nominalOperationAccuracyM': project.accuracy}))


if __name__ == '__main__':
    build()
