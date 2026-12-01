#!/usr/bin/env python3
"""Exchange the SAME 1m observed surface as the MVP; leave R001 solids untouched.

IFC4 and FCStd are open triangle meshes. DXF is an explicitly coarser 4m surface
for manageable drawing exchange; every underlying 1m triangle must be supported.
No architectural solids, inferred walls, dimensions or walkable floors are added.
"""
import hashlib
import json
import os
import struct
import sys
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
os.environ.setdefault('XDG_CACHE_HOME', str(ROOT / 'work/cad-cache'))
import ezdxf
import ifcopenshell
import ifcopenshell.api.aggregate
import ifcopenshell.api.context
import ifcopenshell.api.geometry
import ifcopenshell.api.project
import ifcopenshell.api.pset
import ifcopenshell.api.root
import ifcopenshell.api.spatial
import ifcopenshell.api.unit
import numpy as np

DATA = ROOT / 'apps/coliseum-mvp/dist/data'
OUT = ROOT / 'research/coliseum-cad/observed-0.3.0'


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def build():
    meta = json.loads((DATA / 'native-surface.json').read_text())
    for a in meta['assets'].values():
        if digest(DATA / a['file']) != a['sha256']:
            raise ValueError('Observed asset checksum mismatch')
    g = meta['grid']
    nx, nz = g['nx'], g['nz']
    h = np.fromfile(DATA / meta['assets']['heights']['file'], dtype='<i2').astype(np.int32)
    flags = np.fromfile(DATA / meta['assets']['flags']['file'], dtype='u1')
    xx, zz = np.meshgrid(np.arange(nx) * g['stepM'] + g['minX'], np.arange(nz) * g['stepM'] + g['minZ'])
    # CAD [east-like, north-like, up], in metres. FCStd stores internal mm.
    vertices = np.column_stack([xx.ravel(), -zz.ravel(), h * g['heightScaleM']])
    a = np.arange(nx * nz).reshape(nz, nx)[:-1, :-1].ravel()
    faces = np.concatenate([np.column_stack([a, a + nx, a + 1]), np.column_stack([a + 1, a + nx, a + nx + 1])])
    good = ((flags[faces] & 1) != 0).all(axis=1) & (np.ptp(h[faces], axis=1) <= round(g['maxTriangleHeightSpreadM'] / g['heightScaleM']))
    faces = faces[good]
    assert len(faces) == meta['validation']['renderedTriangles']
    used, inverse = np.unique(faces, return_inverse=True)
    v, f = vertices[used], inverse.reshape(-1, 3)
    OUT.mkdir(parents=True, exist_ok=True)

    model = ifcopenshell.api.project.create_file(version='IFC4')
    def entity(cls, name, key):
        e = ifcopenshell.api.root.create_entity(model, ifc_class=cls, name=name)
        e.GlobalId = ifcopenshell.guid.compress(uuid.uuid5(uuid.NAMESPACE_URL, 'coliseum-native-0.3/' + key).hex)
        return e
    project = entity('IfcProject', 'Coliseum native visible surfaces 0.3.0', 'project')
    project.Description = 'Generalized observed surface, not architectural solids or a certified physical/accessibility model. See manifest.json.'
    metre = model.createIfcSIUnit(UnitType='LENGTHUNIT', Name='METRE')
    ifcopenshell.api.unit.assign_unit(model, units=[metre])
    context = ifcopenshell.api.context.add_context(model, context_type='Model')
    context.Precision = 1e-5
    body = ifcopenshell.api.context.add_context(model, context_type='Model', context_identifier='Body', target_view='MODEL_VIEW', parent=context)
    site = entity('IfcSite', 'Observed Coliseum study window; local reversible frame', 'site')
    ifcopenshell.api.aggregate.assign_object(model, products=[site], relating_object=project)
    obj = entity('IfcGeographicElement', 'Observed visible surface; 1m medians; gaps retained', 'visible-surface')
    obj.PredefinedType = 'USERDEFINED'
    obj.ObjectType = 'USGS generalized visible surface; not bare earth'
    # Explicit open tessellation; do not ask IFC to infer a closed volume.
    coords = model.createIfcCartesianPointList3D(CoordList=v.tolist())
    item = model.createIfcTriangulatedFaceSet(Coordinates=coords, Closed=False, CoordIndex=(f + 1).tolist())
    representation = model.createIfcShapeRepresentation(ContextOfItems=body, RepresentationIdentifier='Body', RepresentationType='Tessellation', Items=[item])
    ifcopenshell.api.geometry.assign_representation(model, product=obj, representation=representation)
    ifcopenshell.api.geometry.edit_object_placement(model, product=obj, matrix=np.eye(4), is_si=True)
    ifcopenshell.api.spatial.assign_container(model, products=[obj], relating_structure=site)
    props = ifcopenshell.api.pset.add_pset(model, product=obj, name='Coliseum_Observation')
    ifcopenshell.api.pset.edit_pset(model, pset=props, properties={
        'StableId': 'native-visible-surface', 'SourceDataset': 'USGS CA_LosAngeles_1_B23',
        'GridSpacingMetres': g['stepM'], 'SurfaceDefinition': 'First-return class 1/2 training medians, open 2.5D surface',
        'PhysicalAccuracyVerified': False, 'WalkabilityVerified': False,
        'CoordinateFrame': 'CAD X=Three X; CAD Y=-Three Z; CAD Z=Three Y. Candidate frame correspondence provisional.',
        'MetadataSHA256': digest(DATA / 'native-surface.json')})
    model.write(str(OUT / 'coliseum-observed-0.3.0.ifc'))
    reopened = ifcopenshell.open(str(OUT / 'coliseum-observed-0.3.0.ifc'))
    tess = reopened.by_type('IfcTriangulatedFaceSet')[0]
    assert not tess.Closed and len(tess.CoordIndex) == len(f)
    assert np.max(abs(np.asarray(tess.Coordinates.CoordList) - v)) < 1e-7
    assert np.array_equal(np.asarray(tess.CoordIndex) - 1, f)

    sys.path.insert(0, '/usr/lib/freecad-python3/lib')
    import FreeCAD as App
    import Mesh
    doc = App.newDocument('Coliseum_Observed_030')
    feature = doc.addObject('Mesh::Feature', 'NativeVisibleSurface')
    feature.Label = 'Observed 1m visible surface | no filled gaps or inferred floors'
    feature.Mesh = Mesh.Mesh([tuple(tuple(float(c) for c in point) for point in facet)
                             for facet in (v[f] * 1000)])
    for name, value in [('StableId', 'native-visible-surface'), ('SourceMetadataSHA256', digest(DATA / 'native-surface.json')),
                        ('CoordinateFrame', 'Internal mm; X=Three X, Y=-Three Z, Z=Three Y. See manifest for native transform.'),
                        ('PhysicalAcceptance', 'NOT_VALIDATED; exploration is not a verified route network')]:
        feature.addProperty('App::PropertyString', name, 'Observation provenance')
        setattr(feature, name, value)
    doc.recompute()
    cadpath = OUT / 'coliseum-observed-0.3.0.FCStd'
    if cadpath.exists(): cadpath.unlink()  # Replace only this generated artifact; avoid FC backup accumulation.
    doc.saveAs(str(cadpath)); App.closeDocument(doc.Name)
    reopened_cad = App.openDocument(str(cadpath))
    mesh = reopened_cad.getObject('NativeVisibleSurface').Mesh
    assert mesh.CountFacets == len(f)
    fc_points, fc_faces = mesh.Topology
    fc_points = np.array([[p.x, p.y, p.z] for p in fc_points]) / 1000
    assert np.max(abs(fc_points.min(axis=0) - v.min(axis=0))) < .0001
    assert np.max(abs(fc_points.max(axis=0) - v.max(axis=0))) < .0001
    fc_faces = np.asarray(fc_faces, dtype='<u4')
    assert np.max(abs(fc_points[fc_faces] - v[f])) < .0001
    App.closeDocument(reopened_cad.Name)

    # Reopened native CAD mesh -> metre/Y-up GLB, independently of Three.js.
    positions = np.column_stack([fc_points[:, 0], fc_points[:, 2], -fc_points[:, 1]]).astype('<f4')
    normals = np.zeros_like(positions)
    tri = positions[fc_faces]
    face_normals = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    for col in range(3): np.add.at(normals, fc_faces[:, col], face_normals)
    length = np.linalg.norm(normals, axis=1)
    normals[length > 0] /= length[length > 0, None]
    binary, views, accessors = bytearray(), [], []
    def accessor(array, kind, component, target, bounds=False):
        while len(binary) % 4: binary.append(0)
        offset = len(binary); binary.extend(array.tobytes())
        views.append({'buffer': 0, 'byteOffset': offset, 'byteLength': array.nbytes, 'target': target})
        record = {'bufferView': len(views) - 1, 'componentType': component, 'count': len(array), 'type': kind}
        if bounds: record.update(min=array.min(axis=0).tolist(), max=array.max(axis=0).tolist())
        accessors.append(record)
        return len(accessors) - 1
    pa = accessor(positions, 'VEC3', 5126, 34962, True)
    na = accessor(normals.astype('<f4'), 'VEC3', 5126, 34962)
    ia = accessor(fc_faces.ravel(), 'SCALAR', 5125, 34963)
    gltf = {'asset': {'version': '2.0', 'generator': 'Reopened FreeCAD observed mesh 0.3.0'}, 'scene': 0,
            'scenes': [{'nodes': [0]}], 'nodes': [{'name': 'native-visible-surface', 'mesh': 0,
                'extras': {'componentId': 'native-visible-surface', 'units': 'metres', 'physicalAcceptance': 'NOT_VALIDATED',
                           'sourceFreeCADSHA256': digest(cadpath), 'threejsToNative': meta['frame']['threejs_to_utm_matrix_row_major']}}],
            'meshes': [{'primitives': [{'attributes': {'POSITION': pa, 'NORMAL': na}, 'indices': ia, 'material': 0}]}],
            'materials': [{'doubleSided': True, 'pbrMetallicRoughness': {'baseColorFactor': [.45, .55, .6, 1], 'metallicFactor': 0, 'roughnessFactor': 1}}],
            'buffers': [{'byteLength': len(binary)}], 'bufferViews': views, 'accessors': accessors}
    js = json.dumps(gltf, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    binary += b'\0' * (-len(binary) % 4)
    with (OUT / 'coliseum-observed-0.3.0.glb').open('wb') as stream:
        stream.write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(binary)))
        stream.write(struct.pack('<I4s', len(js), b'JSON')); stream.write(js)
        stream.write(struct.pack('<I4s', len(binary), b'BIN\0')); stream.write(binary)

    drawing = ezdxf.new('R2018'); drawing.units = ezdxf.units.M
    drawing.layers.new('OBSERVED_SURFACE_4M', dxfattribs={'color': 8})
    drawing.layers.new('NOTES', dxfattribs={'color': 7})
    space = drawing.modelspace()
    cell_good = good.reshape(2, nz - 1, nx - 1).all(axis=0)
    coarse_faces = 0
    for z in range(0, nz - 4, 4):
        for x in range(0, nx - 4, 4):
            if not cell_good[z:z + 4, x:x + 4].all():
                continue
            a = z * nx + x
            for ids in [[a, a + 4 * nx, a + 4], [a + 4, a + 4 * nx, a + 4 * nx + 4]]:
                space.add_3dface(vertices[ids].tolist(), dxfattribs={'layer': 'OBSERVED_SURFACE_4M'})
                coarse_faces += 1
    space.add_text('USGS visible surface | 4m LOD | gaps retained | NOT FOR CONSTRUCTION', dxfattribs={'height': 3, 'insert': (-270, 245, 0), 'layer': 'NOTES'})
    dxfpath = OUT / 'coliseum-observed-4m-0.3.0.dxf'
    drawing.saveas(dxfpath)
    reopened_dxf = ezdxf.readfile(dxfpath)
    assert reopened_dxf.units == ezdxf.units.M
    assert len(reopened_dxf.modelspace().query('3DFACE')) == coarse_faces
    assert not reopened_dxf.audit().has_errors
    # Quantify the coarser surface's divergence from the supported 1m grid,
    # including internal grid nodes; this is LOD error, not physical accuracy.
    lod_errors = []
    for z in range(0, nz - 4, 4):
        for x in range(0, nx - 4, 4):
            if not cell_good[z:z + 4, x:x + 4].all(): continue
            a = z * nx + x
            for dz in range(5):
                for dx in range(5):
                    tx, tz = dx / 4, dz / 4
                    if tx + tz <= 1:
                        value = h[a] + (h[a + 4] - h[a]) * tx + (h[a + 4 * nx] - h[a]) * tz
                    else:
                        value = h[a + 4 * nx + 4] + (h[a + 4 * nx] - h[a + 4 * nx + 4]) * (1 - tx) + (h[a + 4] - h[a + 4 * nx + 4]) * (1 - tz)
                    lod_errors.append((value - h[a + dz * nx + dx]) * .01)
    errors = np.asarray(lod_errors)
    manifest = {'revision': '0.3.0', 'representation': 'Open generalized visible surfaces; R001 architectural reference unchanged.',
                'sourceMetadata': '../../../apps/coliseum-mvp/dist/data/native-surface.json',
                'sourceMetadataSHA256': digest(DATA / 'native-surface.json'),
                'sourceHashes': [s['sha256'] for s in meta['sources']],
                'coordinateConvention': 'CAD X=Three X, Y=-Three Z, Z=Three Y; IFC/DXF metres, FCStd internal millimetres.',
                'cadToNative': meta['frame']['cad_to_utm'], 'frame': meta['frame'],
                'ifcAndFreeCAD': {'gridSpacingM': 1, 'triangles': len(f), 'vertices': len(v), 'closed': False,
                                   'sameTrianglesAsViewer': True, 'reopenChecks': True, 'allReopenedFacetCoordinatesChecked': True,
                                   'cadDerivedGLB': 'coliseum-observed-0.3.0.glb'},
                'dxf': {'gridSpacingM': 4, 'triangles': coarse_faces, 'underlying1mSupportRequired': True,
                        'reopenAudit': True, 'lodDifferenceAgainst1mGrid': {'rmseM': float(np.sqrt(np.mean(errors ** 2))),
                         'p95AbsoluteM': float(np.percentile(abs(errors), 95)), 'maxAbsoluteM': float(max(abs(errors)))},
                        'purpose': 'Coarse drawing exchange and inspection only; use 1m IFC/FCStd/GLB for source surface detail.'},
                'physicalAcceptance': 'NOT_VALIDATED', 'limitations': meta['limitations'], 'artifacts': {}}
    for path in sorted(OUT.iterdir()):
        if path.suffix in ['.ifc', '.FCStd', '.dxf', '.glb']:
            manifest['artifacts'][path.name] = {'bytes': path.stat().st_size, 'sha256': digest(path)}
    (OUT / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
    print(json.dumps({k: manifest[k] for k in ['ifcAndFreeCAD', 'dxf', 'artifacts']}, indent=2))


if __name__ == '__main__':
    build()
