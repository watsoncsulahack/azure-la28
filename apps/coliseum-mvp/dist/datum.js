import * as THREE from './vendor/three.module.js';

// The viewer and native survey keep their original Y-up working coordinates.
// Project coordinates use a right-handed east/north/up frame in metres.
export const toProjectXYZ=([x,y,z],streetY)=>[x,z===0?0:-z,y-streetY];

export function attachDatum(model){
  const {spec,root,components}=model,p=spec.parameters;
  const streetY=p.streetHeight;
  const wallAngle=225*Math.PI/180;
  const surfacePoint=(mesh,x,z)=>{
    const ray=new THREE.Raycaster(new THREE.Vector3(x,100,z),new THREE.Vector3(0,-1,0));
    const hit=ray.intersectObject(mesh,false)[0];
    if(!hit)throw Error(`No surface for datum point on ${mesh.name}`);
    return hit.point.toArray();
  };
  const planeOrigin=[0,streetY,0];
  const control=(id,label,viewerXYZ,surface=null)=>({id,label,viewerXYZ,surface,projectXYZ:toProjectXYZ(viewerXYZ,streetY)});
  const points=[
    control('D0','Floor datum origin',planeOrigin),
    control('D1','Midfield turf',surfacePoint(components.field.getObjectByName('football-playing-surface'),0,0),'football-playing-surface'),
    control('D2','North rim coping',surfacePoint(components.bowl.getObjectByName('rim-coping'),0,-p.bowlWidth/2+2),'rim-coping'),
    control('D3','Northwest exterior wall top',surfacePoint(components.context.getObjectByName('bowl-exterior-shell'),(p.bowlLength/2-1.15)*Math.cos(wallAngle),(p.bowlWidth/2-1.15)*Math.sin(wallAngle)),'bowl-exterior-shell')
  ];
  const data={units:'metres',plane:'XY',elevationZ:0,reference:spec.floorDatum.reference,scope:spec.floorDatum.scope,
    axes:{x:'schematic east',y:'schematic north',z:'up'},viewerOrigin:planeOrigin,
    coordinateRule:'Project XYZ = [viewer X, -viewer Z, viewer Y - streetHeight]; GLB world XYZ = [project X, project Z, -project Y]',points};
  const group=new THREE.Group();group.name='floor-datum-XY-Z0';group.position.set(...planeOrigin);group.userData=data;root.add(group);
  for(const point of points){
    const node=new THREE.Object3D();node.name=`${point.id} - ${point.label}`;
    node.position.set(point.viewerXYZ[0],point.projectXYZ[2],point.viewerXYZ[2]);node.userData=point;group.add(node);
  }
  model.datum=data;
}

// glTF is Y-up. Export actual geometry about the datum (world Y=0), so a
// Z-up importer placing +Y glTF up on +Z gets the project's XY datum plane.
export function placeExportOnDatum(model){
  if(!model.datum)return;
  const streetY=model.datum.viewerOrigin[1];
  model.root.position.y=-streetY;
  const source=model.root.userData.threejsToNative;
  if(source){
    const matrix=new THREE.Matrix4().set(...source.flat()).multiply(new THREE.Matrix4().makeTranslation(0,streetY,0));
    const rowMajor=matrix.transpose().toArray();
    model.root.userData.threejsToNative=source.map((_,i)=>rowMajor.slice(4*i,4*i+4));
  }
  model.root.userData.exportFrame={origin:'floor-datum-XY-Z0',up:'+Y',coordinateRule:model.datum.coordinateRule};
  model.root.updateMatrixWorld(true);
}

// A non-walkable viewer overlay. Exported datum nodes are empty construction
// references, so neither this grid nor these screen annotations enter the GLB.
export function createDatumOverlay(datum){
  const group=new THREE.Group();
  const y=datum.viewerOrigin[1],vertices=[];
  for(let x=-80;x<=80;x+=10)vertices.push(x,y,-40,x,y,40);
  for(let z=-40;z<=40;z+=10)vertices.push(-80,y,z,80,y,z);
  const lines=(points,color,opacity=1)=>{
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
    const line=new THREE.LineSegments(geo,new THREE.LineBasicMaterial({color,transparent:opacity<1,opacity}));
    group.add(line);
  };
  lines(vertices,'#7cf3ff',.58);
  lines([0,y,0,80,y,0],'#ffb456'); // +X east
  lines([0,y,0,0,y,-40],'#7cf3ff'); // +Y north
  lines(datum.points.filter(p=>p.surface).flatMap(({viewerXYZ:[x,h,z]})=>[x,y,z,x,h,z]),'#dffcff',.75);
  const markers=new THREE.BufferGeometry().setFromPoints(datum.points.map(p=>new THREE.Vector3(...p.viewerXYZ)));
  group.add(new THREE.Points(markers,new THREE.PointsMaterial({color:'#fff2a4',size:8,sizeAttenuation:false,depthTest:false})));
  group.visible=false;
  return group;
}
