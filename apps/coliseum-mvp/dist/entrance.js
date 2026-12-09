import * as THREE from './vendor/three.module.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';
import {ENTRANCE_GLYPHS} from './entrance-glyphs.js?v=0.4.2';

// Photo-guided parameters are kept separate from the archived scan-fit inputs.
export function entranceLayout(spec) {
  const p=spec.parameters,d=spec.entranceRefinement.parameters;
  const halfSpan=p.peristyleSpan/2;
  const curve=.0028;
  const joinAngle=THREE.MathUtils.degToRad(d.rimJoinAngleDegrees??41.25);
  const joinX=(p.bowlLength/2-1.2)*Math.cos(joinAngle);
  const joinZ=(p.bowlWidth/2-1.2)*Math.sin(joinAngle);
  const wingSpan=joinZ-halfSpan;
  return {...d,streetHeight:p.streetHeight,wallX:p.peristyleX,depth:p.peristyleDepth,
    halfSpan,curve,topX:p.peristyleX-p.peristyleDepth/2-2,joinAngle,
    wingStations:[
      {x:p.peristyleX-curve*(halfSpan**2-(d.centralBayWidth/2)**2),z:halfSpan},
      {x:joinX-3.5,z:halfSpan+wingSpan*.22,height:18.8},
      {x:joinX+4.8,z:halfSpan+wingSpan*.27,height:18.8},
      {x:joinX+4.8,z:halfSpan+wingSpan*.55,height:16.1},
      {x:joinX-1.0,z:halfSpan+wingSpan*.63,height:16.1},
      {x:joinX-1.0,z:halfSpan+wingSpan*.84,height:22.1},
      {x:joinX,z:joinZ,height:p.rimHeight-p.streetHeight}
    ]};
}
export function arcadeX(layout,z) {
  return layout.wallX-layout.curve*Math.max(0,z*z-(layout.centralBayWidth/2)**2);
}
function wingX(layout,z) {
  const offset=Math.abs(z);
  const i=layout.wingStations.findIndex((station,index)=>index>0&&offset<=station.z);
  if(i<1||offset<layout.halfSpan)return null;
  const [a,b]=layout.wingStations.slice(i-1,i+1);
  return THREE.MathUtils.lerp(a.x,b.x,(offset-a.z)/(b.z-a.z));
}
export function wingSeatLimit(layout,z) {
  const offset=Math.abs(z);
  if(offset<layout.halfSpan)return null;
  const rim=layout.wingStations.at(-1);
  if(offset>rim.z+3)return null;
  // Clear the inner faces, the wider pylon foot and the seat assemblies.
  const x=wingX(layout,Math.min(offset,rim.z));
  return x-5.5+Math.max(0,offset-rim.z)*2;
}
export const terraceHalfWidth=(l,t)=>THREE.MathUtils.lerp(l.lowerHalfWidth,l.halfSpan,t);
export const terraceX=(l,t,z)=>l.topX-l.curve*z*z-l.terraceRun*(1-t);
export const aisleZ=(l,t,index)=>index===0?0:Math.sign(index)*THREE.MathUtils.lerp(Math.abs(index)*9,Math.abs(index)*21,t);
export function entranceHeightAt(l,x,z) {
  const t=(x-l.topX+l.curve*z*z+l.terraceRun)/l.terraceRun;
  if(t<0||t>1||Math.abs(z)>terraceHalfWidth(l,t))return null;
  const inAisle=[-2,-1,0,1,2].some(i=>Math.abs(z-aisleZ(l,t,i))<=(i===0?l.centralStairWidth/2:l.sideStairWidth/2));
  const rows=inAisle?l.stairSteps:l.terraceRows;
  return Math.ceil(Math.max(1e-9,t)*rows)/rows*l.streetHeight;
}

export function buildEntranceDetails(spec,{peristyle,box,cylinder,walkables,navigationSurfaces,colliders,bays,stone,slab,cardinal,dark}) {
  const l=entranceLayout(spec),p=spec.parameters;
  const sourceImageIds=spec.entranceRefinement.sourceImageIds;
  const mark=(o,extra={})=>{o.userData={...o.userData,evidenceClass:'PHOTO_GUIDED_ESTIMATE',sourceImageIds,
    physicalAcceptance:'NOT_VALIDATED',syntheticImagePixelsUsed:false,...extra};return o;};
  const group=(name,parent=peristyle)=>{const g=mark(new THREE.Group());g.name=name;parent.add(g);return g;};
  const metal=new THREE.MeshStandardMaterial({color:'#747b79',metalness:.65,roughness:.45});
  const gateMetal=new THREE.MeshStandardMaterial({color:'#303a37',metalness:.55,roughness:.55});
  const bronze=new THREE.MeshStandardMaterial({color:'#3e403b',metalness:.45,roughness:.5});
  const silver=new THREE.MeshStandardMaterial({color:'#cbd0cb',metalness:.65,roughness:.38});
  const trim=new THREE.MeshStandardMaterial({color:'#c8bea8',roughness:.87});
  const fabric=new THREE.MeshStandardMaterial({color:'#8e2439',roughness:.95,side:THREE.DoubleSide});
  const pale=new THREE.MeshStandardMaterial({color:'#e5ddd0',roughness:.95,side:THREE.DoubleSide});
  const gold=new THREE.MeshStandardMaterial({color:'#d8b36a',roughness:.8,side:THREE.DoubleSide});
  const mesh=(parent,name,geometry,material)=>{const m=mark(new THREE.Mesh(geometry,material));m.name=name;m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;};
  const segment=(a,b,r=.035)=>{
    const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b),delta=end.clone().sub(start);
    const g=new THREE.CylinderGeometry(r,r,delta.length(),7);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize()));
    g.translate(...start.add(end).multiplyScalar(.5).toArray());return g;
  };
  const rail=(parent,name,points,{height=.98,mid=true}={})=>{
    const geometries=[];
    for(let i=1;i<points.length;i++)for(const h of mid?[height,.5]:[height])
      geometries.push(segment([points[i-1][0],points[i-1][1]+h,points[i-1][2]],[points[i][0],points[i][1]+h,points[i][2]]));
    for(const a of points)geometries.push(segment(a,[a[0],a[1]+height,a[2]],.032));
    const m=mesh(parent,name,mergeGeometries(geometries),metal);geometries.forEach(g=>g.dispose());
    mark(m,{railHeightM:height});return m;
  };

  // Six pale terrace banks with finer, separately resolved stair flights.
  const terraces=group('entrance-terraces'),flights=group('entrance-stair-flights',terraces),rails=group('entrance-handrails',terraces);
  const boundaries=t=>{
    const w=terraceHalfWidth(l,t),a=aisleZ(l,t,1),b=aisleZ(l,t,2),h=l.sideStairWidth/2,c=l.centralStairWidth/2;
    return [[-w,-b-h],[-b+h,-a-h],[-a+h,-c],[c,a-h],[a+h,b-h],[b+h,w]];
  };
  function steppedMesh(name,rows,range,mat){
    const vertices=[];
    const quad=(a,b,c,d)=>vertices.push(...a,...b,...c,...a,...c,...d);
    for(let row=0;row<rows;row++){
      const t0=row/rows,t1=(row+1)/rows,y=t1*l.streetHeight,prev=t0*l.streetHeight;
      const r0=range(t0),r1=range(t1);
      // Curved treads are split across their width; no vertical envelope fitting.
      const strips=Math.max(1,Math.ceil(Math.max(r0[1]-r0[0],r1[1]-r1[0])/2));
      for(let j=0;j<strips;j++){
        const z00=THREE.MathUtils.lerp(...r0,j/strips),z01=THREE.MathUtils.lerp(...r0,(j+1)/strips);
        const z10=THREE.MathUtils.lerp(...r1,j/strips),z11=THREE.MathUtils.lerp(...r1,(j+1)/strips);
        const a=[terraceX(l,t0,z00),y,z00],b=[terraceX(l,t0,z01),y,z01],c=[terraceX(l,t1,z11),y,z11],d=[terraceX(l,t1,z10),y,z10];
        quad(a,b,c,d);quad([a[0],prev,a[2]],[b[0],prev,b[2]],b,a);
      }
    }
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geometry.computeVertexNormals();
    const m=mesh(flights,name,geometry,mat);mark(m,{rows,riseM:l.streetHeight/rows,construction:'constant-rise level treads with vertical risers'});walkables.push(m);return m;
  }
  for(let bank=0;bank<6;bank++)steppedMesh(`peristyle-terrace-bank-${bank+1}`,l.terraceRows,t=>boundaries(t)[bank],slab);
  let central;
  for(const index of [-2,-1,0,1,2]){
    const width=index===0?l.centralStairWidth:l.sideStairWidth;
    const m=steppedMesh(index===0?'east-field-to-plaza-stairs':`peristyle-side-stair-${index}`,l.stairSteps,t=>[aisleZ(l,t,index)-width/2,aisleZ(l,t,index)+width/2],index===0?cardinal:slab);
    if(index===0)central=m;
    for(const offset of index===0?[-width/2,-1,1,width/2]:[-width/2,width/2]){
      const points=[];
      for(let s=0;s<=l.stairSteps;s+=2){const t=s/l.stairSteps,z=aisleZ(l,t,index)+offset;points.push([terraceX(l,t,z),t*l.streetHeight,z]);}
      rail(rails,`stair-handrail-${index}-${offset}`,points);
    }
  }
  navigationSurfaces.push({type:'entrance',mesh:terraces,layout:l});
  // High concourse reaches both the arch thresholds and the east forecourt.
  const landing=group('entrance-landings');
  const verts=[],quad=(a,b,c,d)=>verts.push(...a,...b,...c,...a,...c,...d);
  // Build the landing in explicit evenly spaced strips, including the curved edge.
  for(let i=0;i<106;i++){
    const a=-l.halfSpan+2*l.halfSpan*i/106,b=-l.halfSpan+2*l.halfSpan*(i+1)/106;
    quad([terraceX(l,1,a),p.streetHeight,a],[terraceX(l,1,b),p.streetHeight,b],[166,p.streetHeight,b],[166,p.streetHeight,a]);
  }
  const landingGeo=new THREE.BufferGeometry();landingGeo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));landingGeo.computeVertexNormals();
  const concourse=mesh(landing,'peristyle-terrace',landingGeo,stone);walkables.push(concourse);
  navigationSurfaces.push({type:'entrance-landing',mesh:concourse,layout:l,maxX:166});
  for(let bank=0;bank<6;bank++){
    const [a,b]=boundaries(1)[bank],points=[];
    for(let j=0;j<=Math.ceil((b-a)/1.5);j++){
      const z=THREE.MathUtils.lerp(a,b,j/Math.ceil((b-a)/1.5));points.push([terraceX(l,1,z)+.16,p.streetHeight,z]);
    }
    rail(rails,`upper-landing-guardrail-${bank+1}`,points,{height:1.05});
  }
  // A bottom apron makes the central stair meet the field service apron.
  box(landing,'entrance-lower-landing',[8,.1,2*l.lowerHalfWidth],[l.topX-l.terraceRun-4,.0,0],stone,true);
  box(landing,'entrance-east-forecourt',[44,.12,112],[184,p.streetHeight-.06,0],stone,true);

  const facade=group('entrance-exterior-details');
  const front=new THREE.Group();front.name='entrance-inscription-and-rings';front.position.set(p.peristyleX+p.peristyleDepth/2+.08,p.streetHeight,0);front.rotation.y=Math.PI/2;facade.add(front);mark(front);
  function textLine(parent,name,text,y,maxWidth,height,mat=bronze){
    const tracking=.14,raw=[...text].reduce((s,c)=>s+ENTRANCE_GLYPHS[c].advance+tracking,0)-tracking;
    const scale=Math.min(height/.73,maxWidth/raw),geometries=[];let cursor=-raw/2;
    for(const char of text){
      const glyph=ENTRANCE_GLYPHS[char],path=new THREE.ShapePath();
      for(const [op,...v]of glyph.commands){
        if(op==='M')path.moveTo(v[0],v[1]);else if(op==='L')path.lineTo(v[0],v[1]);
        else if(op==='Q')path.quadraticCurveTo(...v);else if(op==='C')path.bezierCurveTo(...v);else path.currentPath.closePath();
      }
      const shapes=path.toShapes(false);
      if(shapes.length){const g=new THREE.ExtrudeGeometry(shapes,{depth:.065/scale,bevelEnabled:false,curveSegments:6});g.translate(cursor,0,0);g.scale(scale,scale,scale);g.translate(0,y,0);geometries.push(g);}
      cursor+=glyph.advance+tracking;
    }
    const m=mesh(parent,name,mergeGeometries(geometries),mat);geometries.forEach(g=>g.dispose());mark(m,{text,placement:'exterior east-facing facade',font:'DejaVu Sans outline approximation'});return m;
  }
  textLine(front,'entrance-lettering-los-angeles','LOS ANGELES',25.15,13.7,1.45);
  textLine(front,'entrance-lettering-memorial','MEMORIAL',23.25,11.7,1.45);
  textLine(front,'entrance-lettering-coliseum','COLISEUM',21.35,11.7,1.45);
  const rings=group('entrance-olympic-rings',front);
  for(const [i,[x,y]]of [[-1.62,19.85],[0,19.85],[1.62,19.85],[-.81,19.0],[.81,19.0]].entries()){
    const ring=mesh(rings,`facade-olympic-ring-${i+1}`,new THREE.TorusGeometry(.83,.075,8,48),silver);ring.position.set(x,y,.16+(i%2)*.035);
  }
  // Shallow side pilasters and stepped parapet clarify the central pylon.
  for(const sign of [-1,1]){
    box(facade,`central-pylon-pilaster-${sign}`,[p.peristyleDepth+.3,19.4,.38],[p.peristyleX,p.streetHeight+9.7,sign*(l.centralBayWidth/2-.4)],trim);
    box(facade,`central-parapet-step-${sign}`,[p.peristyleDepth+.35,.5,2.1],[p.peristyleX,p.streetHeight+l.centralTowerHeight+.2,sign*3.0],stone);
  }
  box(facade,'central-parapet-crown',[p.peristyleDepth+.45,.9,4.0],[p.peristyleX,p.streetHeight+l.centralTowerHeight+.4,0],stone);
  const wings=group('peristyle-end-pavilions');
  for(const sign of [-1,1]){
    const side=sign<0?'north':'south';
    const wing=group(`peristyle-${side}-wing`,wings);
    for(let i=1;i<l.wingStations.length;i++){
      const a=l.wingStations[i-1],b=l.wingStations[i];
      const dx=b.x-a.x,dz=sign*(b.z-a.z),length=Math.hypot(dx,dz);
      const centerX=(a.x+b.x)/2,centerZ=sign*(a.z+b.z)/2;
      const angle=Math.atan2(dx,dz);
      const thickness=i===1?3.8:2.8;
      const wall=box(wing,`peristyle-${side}-wall-${i}`,[thickness,b.height,length+thickness],[centerX,l.streetHeight+b.height/2,centerZ],stone);
      wall.rotation.y=angle;
      colliders.push(new THREE.Box3().setFromObject(wall));
      const cap=box(wing,`peristyle-${side}-coping-${i}`,[thickness+.35,.35,length+thickness+.15],[centerX,l.streetHeight+b.height+.175,centerZ],slab);
      cap.rotation.y=angle;
    }
    const end=l.wingStations.at(-1),middle=l.wingStations[2];
    box(wing,`peristyle-${side}-outer-pylon`,[5.5,end.height,5.4],[end.x,l.streetHeight+end.height/2,sign*(end.z-2)],stone,false,true);
    box(wing,`peristyle-${side}-outer-pylon-cap`,[5.9,.38,5.8],[end.x,l.streetHeight+end.height+.19,sign*(end.z-2)],slab);
    const officeX=Math.max(end.x,middle.x)+3,officeZ=sign*(end.z-3.3),officeHeight=6.2,officeDepth=13,officeWidth=13;
    box(wing,`peristyle-${side}-office`,[officeDepth,officeHeight,officeWidth],[officeX,l.streetHeight+officeHeight/2,officeZ],stone,false,true);
    box(wing,`peristyle-${side}-office-roof`,[officeDepth+.4,.42,officeWidth+.4],[officeX,l.streetHeight+officeHeight+.21,officeZ],slab);
    for(const offset of [-4.3,-2.15,0,2.15,4.3]){
      box(wing,`peristyle-${side}-office-window-${offset}`,[.12,2.3,1.65],[officeX+officeDepth/2+.04,l.streetHeight+3.15,officeZ+offset],dark);
    }
    if(sign>0)continue; // The historic clock is on the north pavilion.
    const clock=group(`peristyle-clock-${sign}`,wing);
    const clockWall=wing.getObjectByName('peristyle-north-wall-1');
    const normal=new THREE.Vector3(1,0,0).applyEuler(clockWall.rotation);
    if(normal.x>0)normal.negate();
    clock.position.copy(clockWall.position).addScaledVector(normal,1.97);
    clock.position.y=l.streetHeight+14.5;
    clock.rotation.y=Math.atan2(normal.x,normal.z);
    mesh(clock,`clock-bezel-${sign}`,new THREE.TorusGeometry(1.2,.045,6,48),bronze);
    for(let hour=1;hour<=12;hour++){
      const a=hour*Math.PI/6,m=new THREE.Mesh(new THREE.BoxGeometry(.055,.19,.045),bronze);m.name=`clock-tick-${sign}-${hour}`;m.position.set(Math.sin(a)*1.0,Math.cos(a)*1.0,0);m.rotation.z=-a;clock.add(m);
    }
    for(const [label,a,length]of [['hour',-Math.PI/3,.62],['minute',Math.PI*.9,.91]]){
      const hand=mesh(clock,`clock-${label}-${sign}`,new THREE.BoxGeometry(.07,length,.07),bronze);hand.position.set(Math.sin(a)*length/2,Math.cos(a)*length/2,.04);hand.rotation.z=-a;
    }
    mark(clock,{clockFace:'schematic fixed hands; dial treatment and pavilion dimensions estimated'});
  }
  box(facade,'peristyle-interior-screen-frame',[.4,4.2,7.7],[p.peristyleX-p.peristyleDepth/2-.18,p.streetHeight+21.4,0],trim);
  box(facade,'peristyle-interior-screen-face',[.08,3.8,7.3],[p.peristyleX-p.peristyleDepth/2-.42,p.streetHeight+21.4,0],dark);
  // Memorial plaques and circular medallions repeat at the real piers.
  for(const bay of bays){
    if(bay.index===7)continue;
    const z=bay.z+bay.width/2-.42,x=arcadeX(l,z);
    for(const sign of [-1,1]){
      box(facade,`pier-plaque-${bay.index}-${sign}`,[.07,.95,.48],[x+sign*(p.peristyleDepth/2+.055),p.streetHeight+2.7,z],bronze);
      const med=mesh(facade,`arch-medallion-${bay.index}-${sign}`,new THREE.TorusGeometry(.29,.045,6,24),trim);med.rotation.y=Math.PI/2;med.position.set(x+sign*(p.peristyleDepth/2+.05),p.streetHeight+l.smallOpeningHeight+1.0,z);
    }
  }

  const gates=group('entrance-gates');
  function gateLeaf(parent,name,width,height){
    const parts=[];
    for(let z=0;z<=width;z+=.19)parts.push(new THREE.BoxGeometry(.055,height,.04).translate(.03,height/2,z));
    for(const y of [.15,.72,height-.08])parts.push(new THREE.BoxGeometry(.09,.07,width).translate(.03,y,width/2));
    const m=mesh(parent,name,mergeGeometries(parts),gateMetal);parts.forEach(g=>g.dispose());return m;
  }
  for(const bay of bays){
    const g=group(`arch-gate-${String(bay.index+1).padStart(2,'0')}`,gates);
    const minZ=bay.z-bay.opening/2,maxZ=bay.z+bay.opening/2;
    const minX=arcadeX(l,minZ),maxX=arcadeX(l,maxZ);
    const width=Math.hypot(maxX-minX,bay.opening);
    g.position.set(minX+l.depth/2+.15,l.streetHeight,minZ);
    g.rotation.y=Math.atan2(maxX-minX,bay.opening);
    if(bay.index!==7){gateLeaf(g,'barred-gate-panel-'+bay.index,width,2.35);mark(g,{state:'closed schematic grille',placementEstimated:true});}
    else{
      // Two swung leaves keep the central inspection passage open.
      const a=group('central-gate-left-open',g),b=group('central-gate-right-open',g);
      a.rotation.y=Math.PI*.43;b.position.z=width;b.rotation.y=-Math.PI*.43+Math.PI;
      gateLeaf(a,'central-gate-leaf-left',width/2,2.6);gateLeaf(b,'central-gate-leaf-right',width/2,2.6);mark(g,{state:'open schematic leaves',openingWidthM:width});
    }
  }
  // Slender poles are fixed to the outer face; flag graphics are a neutral preview.
  const flags=group('entrance-flags');
  for(const bay of bays){
    if(bay.index===7)continue;
    const z=bay.z+bay.width/2-.4,x=arcadeX(l,z)+p.peristyleDepth/2+.35;
    const base=p.streetHeight+p.smallArchHeight-1.2,top=base+l.flagPoleHeight;
    cylinder(flags,`entrance-flagpole-${bay.index}`,.045,.075,l.flagPoleHeight,[x,(base+top)/2,z],metal,8);
    const ball=mesh(flags,`flagpole-finial-${bay.index}`,new THREE.SphereGeometry(.11,8,6),silver);ball.position.set(x,top+.09,z);
    const g=group(`entrance-flag-${bay.index}`,flags);g.position.set(x,top-.25,z);
    const geo=new THREE.PlaneGeometry(2.4,1.35,12,5),a=geo.attributes.position;
    for(let i=0;i<a.count;i++){const u=(a.getX(i)+1.2)/2.4;a.setXYZ(i,.15+Math.sin(u*7)*.22*u,a.getY(i)-.675,2.4*u);}
    geo.computeVertexNormals();mesh(g,'flag-cloth-'+bay.index,geo,fabric);
    // A slim contrasting hoist band avoids inventing event sponsor graphics.
    const stripe=new THREE.Mesh(new THREE.PlaneGeometry(.18,1.35),gold);stripe.rotation.y=Math.PI/2;stripe.position.set(.16,-.675,.09);g.add(stripe);mark(g,{flagDesign:'schematic cardinal cloth with gold hoist; not an asserted historical flag inventory'});
  }
  const lamps=group('entrance-globe-pillars');
  for(const z of [-9,9]){
    box(lamps,`forecourt-gate-pillar-${z}`,[1.05,3.5,1.05],[p.peristyleX+13,p.streetHeight+1.75,z],stone);
    const globe=mesh(lamps,`forecourt-globe-${z}`,new THREE.SphereGeometry(.42,14,10),pale);globe.position.set(p.peristyleX+13,p.streetHeight+3.98,z);
  }
  peristyle.traverse(o=>{if(o.isMesh&&!o.userData.evidenceClass)mark(o);});
  return {layout:l,centralStair:central};
}
