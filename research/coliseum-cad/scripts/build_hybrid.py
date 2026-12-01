#!/usr/bin/env python3
"""CAD exchange supplement from actual hybrid meshes; original R001 unchanged.
Requires prior: node apps/coliseum-mvp/scripts/export-hybrid-cad-input.mjs
"""
from pathlib import Path
import hashlib,json,os,sys,uuid
ROOT=Path(__file__).resolve().parents[3];os.environ.setdefault('XDG_CACHE_HOME',str(ROOT/'work/hybrid/cad-cache'))
import numpy as np
import ifcopenshell
import ifcopenshell.api.project,ifcopenshell.api.root,ifcopenshell.api.unit,ifcopenshell.api.context
import ifcopenshell.api.aggregate,ifcopenshell.api.spatial,ifcopenshell.api.geometry,ifcopenshell.api.pset
import ezdxf

def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()

def build():
 data=json.loads((ROOT/'work/hybrid/cad-input.json').read_text());fit=json.loads((ROOT/'apps/coliseum-mvp/dist/data/hybrid-fit.json').read_text())
 out=ROOT/'research/coliseum-cad/hybrid-0.4.0';out.mkdir(exist_ok=True)
 model=ifcopenshell.api.project.create_file(version='IFC4')
 def entity(cls,label,key):
  e=ifcopenshell.api.root.create_entity(model,ifc_class=cls,name=label);e.GlobalId=ifcopenshell.guid.compress(uuid.uuid5(uuid.NAMESPACE_URL,'coliseum-hybrid-0.4/'+key).hex);return e
 project=entity('IfcProject','Experimental Coliseum hybrid 0.4.0','project');project.Description='Mixed scan fit and reference estimates; not for construction, structural or accessibility acceptance.'
 ifcopenshell.api.unit.assign_unit(model,units=[model.createIfcSIUnit(UnitType='LENGTHUNIT',Name='METRE')])
 context=ifcopenshell.api.context.add_context(model,context_type='Model');body=ifcopenshell.api.context.add_context(model,context_type='Model',context_identifier='Body',target_view='MODEL_VIEW',parent=context)
 site=entity('IfcSite','Provisional candidate native display frame','site');ifcopenshell.api.aggregate.assign_object(model,products=[site],relating_object=project)
 sys.path.insert(0,'/usr/lib/freecad-python3/lib');import FreeCAD as App,Mesh
 doc=App.newDocument('Coliseum_Hybrid_040');checks=[];triangle_count=0
 expected={}
 for component in data['components']:
  key=component['id'];obj=entity('IfcBuildingElementProxy',key+' | experimental mixed evidence',key)
  obj.ObjectType='EXPERIMENTAL_HYBRID_COMPONENT'
  ifcopenshell.api.spatial.assign_container(model,products=[obj],relating_structure=site)
  props=ifcopenshell.api.pset.add_pset(model,product=obj,name='Coliseum_Hybrid_Evidence')
  ifcopenshell.api.pset.edit_pset(model,pset=props,properties={'StableId':key,'EvidenceClasses':';'.join(component['evidenceClasses']),'FitConfigSHA256':data['fitConfigSHA256'],'PhysicalAccuracyVerified':False,'WalkabilityVerified':False,'NativeFrame':'See manifest.json; CAD X=Three X, Y=-Three Z, Z=Three Y','SeatInventoryVerified':False})
  group=doc.addObject('App::DocumentObjectGroup',key.title());group.Label=key+' | mixed evidence'
  group.addProperty('App::PropertyString','StableId','Provenance');group.StableId=key
  if not component['faces']:continue
  vertices=np.asarray(component['vertices'],float);faces=np.asarray(component['faces'],dtype=np.int64)
  # Collapse exactly repeated vertices only; no metric rounding or hole closure.
  unique,inverse=np.unique(vertices,axis=0,return_inverse=True);faces=inverse[faces];expected[key]=(unique,faces)
  coords=model.createIfcCartesianPointList3D(CoordList=unique.tolist())
  item=model.createIfcTriangulatedFaceSet(Coordinates=coords,Closed=False,CoordIndex=(faces+1).tolist())
  rep=model.createIfcShapeRepresentation(ContextOfItems=body,RepresentationIdentifier='Body',RepresentationType='Tessellation',Items=[item]);ifcopenshell.api.geometry.assign_representation(model,product=obj,representation=rep)
  feature=doc.addObject('Mesh::Feature',key.title()+'Mesh');feature.Label=key+' | fitted/inferred mesh'
  feature.Mesh=Mesh.Mesh([tuple(tuple(float(c)for c in point)for point in facet)for facet in unique[faces]*1000]);group.addObject(feature)
  feature.addProperty('App::PropertyString','EvidenceClasses','Provenance');feature.EvidenceClasses=';'.join(component['evidenceClasses'])
  triangle_count+=len(faces);checks.append({'component':key,'triangles':len(faces),'vertices':len(unique)})
 model.write(str(out/'coliseum-hybrid-0.4.0.ifc'));doc.recompute();cad=out/'coliseum-hybrid-0.4.0.FCStd'
 if cad.exists():cad.unlink()
 doc.saveAs(str(cad));App.closeDocument(doc.Name)
 reopened=ifcopenshell.open(str(out/'coliseum-hybrid-0.4.0.ifc'));assert sum(len(s.CoordIndex)for s in reopened.by_type('IfcTriangulatedFaceSet'))==triangle_count
 reopened_cad=App.openDocument(str(cad))
 for key,(vertices,faces)in expected.items():
  feature=reopened_cad.getObject(key.title()+'Mesh');assert feature.Mesh.CountFacets==len(faces)
  points,indices=feature.Mesh.Topology;v=np.array([[p.x,p.y,p.z]for p in points])/1000;f=np.asarray(indices)
  assert np.max(abs(v[f]-vertices[faces]))<.0002,'FreeCAD facet coordinates/units changed'
 App.closeDocument(reopened_cad.Name)
 drawing=ezdxf.new('R2018');drawing.units=ezdxf.units.M;space=drawing.modelspace()
 for name,color in [('FITTED_ENVELOPES',5),('REFERENCE_ENVELOPES',8),('WITHHELD_RETURNS',3),('NOTES',7)]:drawing.layers.new(name,dxfattribs={'color':color})
 for angle in [180,210,240,270,300]:
  profile=next(p for p in fit['profiles']if p['angleDegrees']==angle);a=np.radians(angle);t=np.linspace(0,1,161)
  x=(92+(154.3912-92)*t)*np.cos(a);y=-(44+(108.6712-44)*t)*np.sin(a);h=np.polynomial.polynomial.polyval(t,profile['coefficients'])
  space.add_polyline3d(np.column_stack([x,y,h]).tolist(),dxfattribs={'layer':'FITTED_ENVELOPES'})
  space.add_polyline3d(np.column_stack([x,y,t*35.2552]).tolist(),dxfattribs={'layer':'REFERENCE_ENVELOPES'})
 points=np.fromfile(ROOT/'analysis/coliseum-model/mvp-0.4.0/spatialBowl.f32',dtype='<f4').reshape(-1,3)
 for x,h,z in points[::4]:space.add_point((float(x),float(-z),float(h)),dxfattribs={'layer':'WITHHELD_RETURNS'})
 space.add_text('EXPERIMENTAL PROFILE COMPARISON | metres | provisional frame | rows/floors/routes UNVERIFIED',dxfattribs={'height':2,'insert':(-180,150,0),'layer':'NOTES'})
 drawing.saveas(out/'coliseum-hybrid-sections-0.4.0.dxf');dxf=ezdxf.readfile(out/'coliseum-hybrid-sections-0.4.0.dxf');assert dxf.units==ezdxf.units.M and not dxf.audit().has_errors
 manifest={'revision':'0.4.0','generator':'scripts/build_hybrid.py + apps/coliseum-mvp/scripts/export-hybrid-cad-input.mjs','sourceFitSHA256':sha(ROOT/'apps/coliseum-mvp/dist/data/hybrid-fit.json'),'fitConfigSHA256':data['fitConfigSHA256'],'nativeSourceHashes':data['sourceHashes'],'coordinateConvention':'IFC/DXF metres, FCStd internal mm. CAD X=Three X,Y=-Three Z,Z=Three Y.','frame':data['frame'],'componentChecks':checks,'trianglesWithoutDecorativeSeatInstances':triangle_count,'ifcReopened':True,'freeCADReopenedAllFacetCoordinatesChecked':True,'dxfReopenedAudited':True,'dxfContent':'Five continuous fitted/reference envelopes and withheld returns, not a dimensioned as-built plan.','limitations':fit['limitations']+data['omissions'],'physicalAcceptance':'NOT_VALIDATED','artifacts':{}}
 for path in sorted(out.iterdir()):
  if path.suffix in ['.ifc','.FCStd','.dxf']:manifest['artifacts'][path.name]={'bytes':path.stat().st_size,'sha256':sha(path)}
 (out/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n');print(json.dumps({'triangles':triangle_count,'reopenChecks':True,'artifacts':manifest['artifacts']},indent=2))

if __name__=='__main__':build()
