import * as THREE from './vendor/three.module.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';
import {buildObservedVenue,checkObservedVenue} from './native-surface.js?v=0.4.5';
import {buildHybridVenue,checkHybridVenue} from './hybrid-model.js?v=0.4.6';
import {arcadeX,buildEntranceDetails,entranceLayout,terraceX,wingSeatLimit} from './entrance.js?v=0.4.3';
import {addBowlAisles,addBowlRowSeats,occupiedArcs,prepareSeating,summarizeBowlSeating} from './seating.js?v=0.4.6';
import {createSurfaceIndex} from './surface-index.js?v=0.4.6';
import {attachDatum} from './datum.js?v=0.4.6';

export const GENERATOR_VERSION = '0.4.6';
export const REFERENCE_GENERATOR_VERSION = '0.4.6';
const TAU = Math.PI * 2;
const lerp = THREE.MathUtils.lerp;
const radial = (rx, rz, a, y) => [rx * Math.cos(a), y, rz * Math.sin(a)];

export function buildVenue(spec,options={}) {
  const mode=options.mode??spec.surfaceModel?.defaultMode??'reference';
  if(mode==='hybrid'){
    if(!options.hybridFit||!options.nativeData)throw Error('Hybrid fit and native observations are required');
    return buildHybridVenue(spec,options.hybridFit,options.nativeData,{...options,referenceModel:buildReferenceVenue(spec)});
  }
  if(mode==='native')return buildObservedVenue(spec,options.nativeData,options);
  if(mode!=='reference')throw Error('Unknown geometry representation: '+mode);
  const model=buildReferenceVenue(spec);
  model.surfaceIndex=createSurfaceIndex(model.walkables);
  attachDatum(model);
  return model;
}

function buildReferenceVenue(spec) {
  const p = spec.parameters;
  const entrance=entranceLayout(spec);
  const root = new THREE.Group();
  root.name = spec.id;
  root.userData = {venueId: spec.id, revision: spec.revision, units: 'meters', generatorVersion: REFERENCE_GENERATOR_VERSION, representation:'reference-reconstruction'};
  const components = {};
  const walkables = [];
  const navigationSurfaces = [];
  const colliders = [];
  const anchors = {};
  const materials = {};
  function material(name, color, more = {}) {
    return materials[name] ||= new THREE.MeshStandardMaterial({color, roughness:.84, ...more});
  }
  const concrete = material('concrete', '#c3c1b6');
  const stone = material('stone', '#d6ccad');
  const darkStone = material('stone-shadow', '#a49f8d');
  const slab = material('slab', '#e0d9c5');
  const asphalt = material('paving', '#969d9e');
  const grass = material('grass', '#768978');
  const turf = material('turf', '#426a4c');
  const stripe = material('turf-stripe', '#3b6247');
  const paint = material('paint', '#e7e4d5');
  const cardinal = material('cardinal', '#852f39');
  const seatMat = material('seats', '#a2464c');
  const gold = material('gold', '#d4ae57', {metalness:.25,roughness:.5});
  const glass = material('glass', '#4c6977', {metalness:.35,roughness:.3});
  const dark = material('dark', '#253e49');
  function component(id) {
    const group = new THREE.Group(); group.name = id;
    group.userData = {componentId:id,...spec.components.find(c=>c.id===id)};
    components[id] = group; root.add(group); return group;
  }
  const context = component('context');
  const field = component('field');
  const bowl = component('bowl');
  const seats = component('seats');
  const circulation = component('circulation');
  const tower = component('tower');
  const peristyle = component('peristyle');
  const displays = component('displays');
  function box(parent,name,size,pos,mat,walk=false,solid=false) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size),mat);
    mesh.name=name; mesh.position.set(...pos); mesh.castShadow=true;mesh.receiveShadow=true;
    parent.add(mesh); if(walk){walkables.push(mesh);navigationSurfaces.push({type:'rectangle',mesh,height:pos[1]+size[1]/2,minX:pos[0]-size[0]/2,maxX:pos[0]+size[0]/2,minZ:pos[2]-size[2]/2,maxZ:pos[2]+size[2]/2});}
    if(solid)colliders.push(new THREE.Box3().setFromObject(mesh));
    return mesh;
  }
  function cylinder(parent,name,rt,rb,h,pos,mat,n=12) {
    const mesh=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,n),mat);
    mesh.name=name;mesh.position.set(...pos);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
  }
  function ring(parent,name,ri,ro,y,h,mat,{start=0,end=TAU,segments=192,skip=null,walk=false,arcs=null}={}) {
    const vertices=[];
    const tri=(a,b,c)=>{
      const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[c[0]-a[0],c[1]-a[1],c[2]-a[2]];
      const cross=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
      if(cross[0]**2+cross[1]**2+cross[2]**2>1e-14)vertices.push(...a,...b,...c);
    };
    if(arcs){
      // Use the same angular grid on both edges of every ellipse. Insert exact
      // cut endpoints, rather than dropping whole facets at the section line.
      const da=TAU/segments;
      const stations=([a,b])=>[a,...Array.from({length:Math.max(0,Math.ceil(b/da)-Math.floor(a/da)-1)},(_,i)=>(Math.floor(a/da)+i+1)*da),b];
      const lower=([x,,z])=>[x,y-h,z];
      for(const [inside,outside] of arcs){
        const as=stations(inside),bs=stations(outside);
        const inner=as.map(a=>radial(...ri,a,y)),outer=bs.map(b=>radial(...ro,b,y));
        let i=0,j=0;
        while(i+1<as.length||j+1<bs.length){
          const a=inner[i],b=outer[j];
          // Merge the angular samples into a triangle strip along the tread.
          if(j+1===bs.length||(i+1<as.length&&as[i+1]<=bs[j+1])){
            const next=inner[++i];tri(a,next,b);
            if(h>0){tri(lower(a),lower(b),lower(next));tri(a,lower(a),lower(next));tri(a,lower(next),next);}
          }else{
            const next=outer[++j];tri(a,next,b);
            if(h>0){tri(lower(a),lower(b),lower(next));tri(b,next,lower(next));tri(b,lower(next),lower(b));}
          }
        }
        if(h>0){
          const a=inner[0],b=outer[0],c=inner.at(-1),d=outer.at(-1);
          tri(a,b,lower(b));tri(a,lower(b),lower(a));tri(c,lower(c),lower(d));tri(c,lower(d),d);
        }
      }
    }else{
      const included=Array.from({length:segments},(_,j)=>!skip?.(lerp(start,end,(j+.5)/segments)));
      const fullCircle=end-start===TAU;
      for(let j=0;j<segments;j++) {
        const a=lerp(start,end,j/segments),b=lerp(start,end,(j+1)/segments);
        if(!included[j])continue;
        const ia=radial(...ri,a,y),ib=radial(...ri,b,y),oa=radial(...ro,a,y),ob=radial(...ro,b,y);
        tri(ia,ib,ob);tri(ia,ob,oa);
        if(h>0){
          const iab=radial(...ri,a,y-h),ibb=radial(...ri,b,y-h),oab=radial(...ro,a,y-h),obb=radial(...ro,b,y-h);
          tri(ia,iab,ibb);tri(ia,ibb,ib);tri(oa,ob,obb);tri(oa,obb,oab);
          tri(iab,oab,obb);tri(iab,obb,ibb);
          if(!included[j-1]&&!(j===0&&fullCircle&&included.at(-1))){tri(ia,oa,oab);tri(ia,oab,iab);}
          if(!included[j+1]&&!(j===segments-1&&fullCircle&&included[0])){tri(ib,ibb,obb);tri(ib,obb,ob);}
        }
      }
    }
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geo.computeVertexNormals();
    const mesh=new THREE.Mesh(geo,mat);mesh.name=name;mesh.receiveShadow=true;mesh.castShadow=h>0;parent.add(mesh);
    if(walk){walkables.push(mesh);if(!arcs)navigationSurfaces.push({type:'ring',mesh,inner:ri,outer:ro,height:y,skip,start,end,segments});}return mesh;
  }
  // Schematic preview stairs, not surveyed physical routes.
  function stairs(name,start,end,width){
    const dx=end[0]-start[0],dz=end[2]-start[2],length=Math.hypot(dx,dz),ux=dx/length,uz=dz/length;
    const count=Math.ceil(Math.abs(end[1]-start[1])/.21),verts=[];
    const point=(t,side,y)=>[lerp(start[0],end[0],t)-uz*side,y,lerp(start[2],end[2],t)+ux*side];
    const quad=(a,b,c,d)=>verts.push(...a,...b,...c,...a,...c,...d);
    for(let i=0;i<count;i++){
      const t0=i/count,t1=(i+1)/count,y=lerp(start[1],end[1],t1),prev=lerp(start[1],end[1],t0);
      quad(point(t0,width/2,y),point(t1,width/2,y),point(t1,-width/2,y),point(t0,-width/2,y));
      quad(point(t0,-width/2,prev),point(t0,width/2,prev),point(t0,width/2,y),point(t0,-width/2,y));
    }
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));geo.computeVertexNormals();
    const mesh=new THREE.Mesh(geo,slab);mesh.name=name;mesh.receiveShadow=true;mesh.castShadow=true;mesh.userData={assumptionId:'A009',purpose:'schematic exploration connector'};circulation.add(mesh);walkables.push(mesh);
    navigationSurfaces.push({type:'stairs',mesh,start,end,width,length,ux,uz,count,minHeight:Math.min(start[1],end[1]),maxHeight:Math.max(start[1],end[1])});
  }
  const outer=[p.bowlLength/2,p.bowlWidth/2];
  const inner=[p.innerBowlLength/2,p.innerBowlWidth/2];
  const terraceCount=spec.seatingPlan.bowlBands.at(-1).rows[1];
  const step=p.rimHeight/terraceCount;
  const gap=a=>Math.cos(a)>Math.cos(p.peristyleOpeningHalfAngle);
  const rimGap=a=>Math.cos(a)>Math.cos(entrance.joinAngle);
  const entranceCut=(a,rx,rz)=>{
    const x=rx*Math.cos(a),z=rz*Math.sin(a);
    if(Math.abs(z)>entrance.halfSpan){
      const limit=wingSeatLimit(entrance,z);
      return limit!==null&&x>limit;
    }
    const t=Math.max(0,(Math.abs(z)-entrance.lowerHalfWidth)/(entrance.halfSpan-entrance.lowerHalfWidth));
    return x>=terraceX(entrance,t,z)-.3;
  };
  const exteriorStairAngles=[Math.PI/2,Math.PI,3*Math.PI/2];
  const stairGap=a=>exteriorStairAngles.some(b=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)))<.045);
  // Earth is cut away inside the bowl: field-level geometry stays visible below street level.
  ring(context,'park-ground',[outer[0]+3,outer[1]+3],[420,335],p.streetHeight,.8,grass,{walk:true});
  ring(circulation,'outer-promenade',[outer[0],outer[1]],[outer[0]+13,outer[1]+13],p.streetHeight+.025,.15,asphalt,{walk:true});
  const rimExtent={start:entrance.joinAngle,end:TAU-entrance.joinAngle};
  ring(context,'bowl-exterior-shell',[outer[0]-2.3,outer[1]-2.3],outer,p.rimHeight-1.1,p.rimHeight-p.streetHeight-1.1,stone,{...rimExtent,skip:stairGap});
  ring(bowl,'rim-coping',[outer[0]-4,outer[1]-4],outer,p.rimHeight,.45,slab,{...rimExtent,walk:true});
  // An ellipse is a provisional interpolation of the stated field envelope, not a traced as-built outline.
  ring(field,'field-envelope',[0,0],[p.fieldLength/2,p.fieldWidth/2],0,.25,turf,{walk:true});
  ring(circulation,'field-service-apron',[p.fieldLength/2,p.fieldWidth/2],inner,.03,.25,asphalt,{walk:true});
  // College football: 120 x 53 1/3 yards, with a 100-yard playing area.
  const fl=p.footballLength,fw=p.footballWidth,yard=fl/120,end=10*yard;
  box(field,'football-playing-surface',[fl,.04,fw],[0,.035,0],turf,true);
  for(let i=0;i<20;i++)if(i%2===0)box(field,`turf-band-${i}`,[5*yard,.012,fw],[-50*yard+(i+.5)*5*yard,.061,0],stripe);
  for(const sign of [-1,1])box(field,`end-zone-${sign}`,[end,.025,fw],[sign*(fl/2-end/2),.075,0],cardinal);
  function line(name,x,z,w,d){return box(field,name,[w,.018,d],[x,.095,z],paint);}
  const paintWidth=.1016,hashZ=fw/2-40*.3048,tickLength=2*.3048;
  line('sideline-north',0,-fw/2,fl,paintWidth);line('sideline-south',0,fw/2,fl,paintWidth);
  for(const sign of [-1,1])line(`end-line-${sign}`,sign*fl/2,0,paintWidth,fw);
  for(let i=0;i<=20;i++)line(`yard-line-${i}`,-50*yard+i*5*yard,0,paintWidth,fw);
  for(let i=1;i<100;i++){
    const x=-50*yard+i*yard;
    // Full-width five-yard lines already cross both hash and sideline positions.
    if(i%5===0)continue;
    for(const sign of [-1,1]){
      line(`hash-${i}-${sign}`,x,sign*hashZ,paintWidth,tickLength);
      line(`sideline-tick-${i}-${sign}`,x,sign*(fw/2-tickLength/2),paintWidth,tickLength);
    }
  }
  // Vector yard numerals stay crisp in orbit and survive texture-free GLB export.
  const glyphs={0:'abcedf',1:'bc',2:'abged',3:'abgcd',4:'fgbc',5:'afgcd'};
  const segments={a:[0,-.84,.82,.12],g:[0,0,.82,.12],d:[0,.84,.82,.12],
    f:[-.44,-.42,.12,.78],b:[.44,-.42,.12,.78],e:[-.44,.42,.12,.78],c:[.44,.42,.12,.78]};
  for(let distance=10;distance<=90;distance+=10)for(const side of [-1,1]){
    const value=String(Math.min(distance,100-distance)),x=(distance-50)*yard;
    const z=side*(fw/2-9*.9144-1.8288/2),angle=side<0?Math.PI:0;
    for(let digit=0;digit<2;digit++)for(const seg of glyphs[value[digit]]){
      const [sx,sz,w,d]=segments[seg],lx=(digit-.5)*1.16+sx;
      const mark=line(`yard-number-${distance}-${side}-${digit}-${seg}`,x+lx*Math.cos(angle)+sz*Math.sin(angle),z-lx*Math.sin(angle)+sz*Math.cos(angle),w,d);
      mark.rotation.y=angle;
    }
    // Direction indicators point toward the nearer goal line, except at midfield.
    if(distance!==50){
      const direction=distance<50?-1:1,cx=x+direction*1.9;
      const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute([
        cx+direction*.48,.108,z,cx-direction*.28,.108,z-.32,cx-direction*.28,.108,z+.32
      ],3));geometry.computeVertexNormals();
      const arrow=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:paint.color,roughness:.84,side:THREE.DoubleSide}));arrow.name=`yard-direction-${distance}-${side}`;field.add(arrow);
    }
  }
  for(const sign of [-1,1]){
    const x=sign*(fl/2+.6);
    cylinder(field,`goalpost-base-${sign}`,.12,.12,3,[x,1.5,0],gold);
    box(field,`goalpost-crossbar-${sign}`,[.15,.15,5.64],[x,3.05,0],gold);
    for(const z of [-2.82,2.82])cylinder(field,`goalpost-upright-${sign}-${z}`,.07,.07,5.5,[x,5.8,z],gold);
  }
  // The official map supplies section boundaries. The row heights and individual placements remain estimated.
  const radiiAtRow=row=>inner.map((r,i)=>lerp(r,outer[i]-3.8,row/terraceCount));
  const seatingBands=prepareSeating(spec.seatingPlan,radiiAtRow);
  // Find the last point inside the Peristyle clearance on each radius. This
  // leaves one clean cut, rather than isolated facets between the wing steps.
  const entranceAngle=r=>{
    const start=p.peristyleOpeningHalfAngle,step=.002;
    for(let a=entrance.joinAngle+.2;a>=start;a-=step){
      if(!entranceCut(a,...r))continue;
      let lo=a,hi=a+step;
      for(let i=0;i<20;i++){
        const mid=(lo+hi)/2;
        if(entranceCut(mid,...r))lo=mid;else hi=mid;
      }
      return hi;
    }
    return start;
  };
  // Carry larger wall clearances into neighboring rows. This avoids a kink
  // where a stepped wall return starts, without moving any part into the wall.
  const rowCuts=Array.from({length:terraceCount+1},(_,row)=>entranceAngle(radiiAtRow(row)));
  for(let row=0;row<terraceCount;row++){
    const cut=entranceAngle(radiiAtRow(row+.72));
    rowCuts[row]=Math.max(rowCuts[row],cut);rowCuts[row+1]=Math.max(rowCuts[row+1],cut);
  }
  const maxCutChange=.012; // radians per tread, model clearance, not survey evidence
  for(let i=1;i<rowCuts.length;i++)rowCuts[i]=Math.max(rowCuts[i],rowCuts[i-1]-maxCutChange);
  for(let i=rowCuts.length-2;i>=0;i--)rowCuts[i]=Math.max(rowCuts[i],rowCuts[i+1]-maxCutChange);
  const aisleVertices=[];
  const seatTransforms=[];const dummy=new THREE.Object3D();
  for(let row=0;row<terraceCount;row++) {
    const r0=radiiAtRow(row),r1=radiiAtRow(row+1),rs=radiiAtRow(row+.72);
    const y=(row+1)*step;
    const band=seatingBands.find(({rows})=>row>=rows[0]&&row<rows[1]);
    const cut0=rowCuts[row],cut1=rowCuts[row+1];
    const arcs0=occupiedArcs(band,r0,cut0),arcs1=occupiedArcs(band,r1,cut1);
    const arcs=arcs0.map((a,i)=>[a,arcs1[i]]),segments=384;
    ring(bowl,`terrace-${String(row+1).padStart(3,'0')}`,r0,r1,y,step,concrete,{segments,arcs,walk:true});
    if(band){
      const clearance=Math.max(cut0,cut1);
      addBowlRowSeats(seatTransforms,band,row-band.rows[0]+1,rs,y,occupiedArcs(band,rs,clearance));
      addBowlAisles(aisleVertices,band,r0,r1,y+.006,arcs0,arcs1);
    }else{
      ring(circulation,`bowl-cross-aisle-${row+1}`,r0,r1,y+.006,0,slab,{segments,arcs});
    }
  }
  const bowlSeatCount=seatTransforms.length;
  const clubSeats=spec.seatingPlan.clubLevel;
  const clubSections=[];
  const firstClub=clubSeats.sectionRange[0],lastClub=clubSeats.sectionRange[1];
  const blockWidth=(p.towerLength-12)/(lastClub-firstClub+1);
  const clubWidth=clubSeats.widthInches*.0254;
  const clubRows=clubSeats.estimatedRows;
  const clubRowCapacity=Math.floor((blockWidth-1)/(clubWidth+.035));
  const clubFloor=p.streetHeight+spec.towerLevels.find(level=>level.id==='tower-L4').aboveStreet;
  const clubFront=p.towerZ-p.towerDepth/2;
  const clubSectionCount=lastClub-firstClub+1;
  for(let section=firstClub;section<=lastClub;section++){
    const start=p.towerLength/2-6-(section-firstClub+1)*blockWidth;
    const first=seatTransforms.length;
    const baseCount=Math.floor(clubSeats.publishedClubSeats/clubSectionCount);
    const remainder=clubSeats.publishedClubSeats%clubSectionCount;
    const target=Math.min(clubRows*clubRowCapacity,baseCount+Number(section-firstClub<remainder));
    for(let row=0;row<clubRows;row++){
      const count=Math.floor(target/clubRows)+Number(row<target%clubRows);
      for(let i=0;i<count;i++){
        const x=start+.5+(i+.5)*(blockWidth-1)/count;
        seatTransforms.push({x,y:clubFloor+.67+row*.24,z:clubFront-6.25+row*1.2,a:0,width:clubWidth});
      }
    }
    clubSections.push({id:`C${section}`,renderedSeats:seatTransforms.length-first,nominalWidthInches:clubSeats.widthInches,
      target:[start+blockWidth/2,clubFloor+.72,clubFront-2.65]});
  }
  const seatingSummary={
    permanentSeatCount:spec.seatingPlan.permanentSeatCount,
    bowl: summarizeBowlSeating(seatingBands),bowlSeatCount,
    club:{publishedSeats:clubSeats.publishedClubSeats,renderedSeats:seatTransforms.length-bowlSeatCount,sections:clubSections},
    renderedSeats:seatTransforms.length,evidence:spec.seatingPlan.evidence
  };
  seats.userData={...seats.userData,seatingSummary};
  const backs=new THREE.InstancedMesh(new THREE.BoxGeometry(.45,.52,.075),seatMat,seatTransforms.length);
  const panGeometry=mergeGeometries([
    new THREE.BoxGeometry(.45,.075,.38),
    new THREE.BoxGeometry(.09,.37,.10).translate(0,-.2225,.08)
  ]);
  const pans=new THREE.InstancedMesh(panGeometry,seatMat,seatTransforms.length);
  backs.name='instanced-seat-backs';pans.name='instanced-seat-pans';
  backs.userData={seatPart:'upright backrest',localFacingAxis:'-Z'};pans.userData={seatPart:'horizontal seat pan with pedestal support',localFacingAxis:'-Z'};
  for(let i=0;i<seatTransforms.length;i++){
    const s=seatTransforms[i];dummy.position.set(s.x,s.y,s.z);dummy.rotation.set(.10,s.a,0,'YXZ');dummy.scale.set(s.width/.45,1,1);dummy.updateMatrix();backs.setMatrixAt(i,dummy.matrix);
    dummy.rotation.set(0,s.a,0);dummy.translateZ(-.17);dummy.position.y-=.26;dummy.updateMatrix();pans.setMatrixAt(i,dummy.matrix);
  }
  backs.instanceMatrix.needsUpdate=true;pans.instanceMatrix.needsUpdate=true;backs.receiveShadow=true;pans.receiveShadow=true;seats.add(backs,pans);
  // Street-level reference ring follows the interpolated bowl at its matching height.
  const streetT=p.streetHeight/p.rimHeight;
  const streetRx=lerp(...[inner[0],outer[0]-3.8,streetT]);
  const streetRz=lerp(...[inner[1],outer[1]-3.8,streetT]);
  ring(circulation,'street-reference-walk',[streetRx-.8,streetRz-.8],[streetRx+1.7,streetRz+1.7],p.streetHeight+.10,.16,slab,{skip:a=>gap(a)||entranceCut(a,streetRx+1.7,streetRz+1.7),walk:true});
  // Peristyle terrace connects the east opening to the surrounding street-level landscape.
  // Entrance terrace and stairs are built together below the historic arches.
  for(const [i,a]of exteriorStairAngles.entries())stairs(`exterior-stairs-${i+1}`,radial(outer[0]+37,outer[1]+37,a,p.streetHeight+.04),radial(outer[0]-.2,outer[1]-.2,a,p.rimHeight),5);
  const aisleGeo=new THREE.BufferGeometry();aisleGeo.setAttribute('position',new THREE.Float32BufferAttribute(aisleVertices,3));aisleGeo.computeVertexNormals();
  const aisles=new THREE.Mesh(aisleGeo,slab);aisles.name='bowl-exploration-aisles';aisles.receiveShadow=true;circulation.add(aisles);
  // Schematic context paths; physical layout remains unverified.
  ring(circulation,'outer-grounds-loop',[outer[0]+24,outer[1]+24],[outer[0]+32,outer[1]+32],p.streetHeight+.045,.15,asphalt,{walk:true});
  box(circulation,'east-approach-plaza',[65,.12,124],[194,p.streetHeight,0],stone,true);
  box(circulation,'north-approach-path',[9,.12,65],[0,p.streetHeight,-168],slab,true);
  box(circulation,'south-approach-path',[9,.12,65],[0,p.streetHeight,168],slab,true);
  box(circulation,'west-approach-path',[70,.12,9],[-210,p.streetHeight,0],slab,true);
  box(context,'north-context-drive',[510,.12,15],[0,p.streetHeight-.02,-213],asphalt,true);
  box(context,'south-context-drive',[510,.12,15],[0,p.streetHeight-.02,213],asphalt,true);
  box(context,'west-context-drive',[15,.12,441],[-255,p.streetHeight-.02,0],asphalt,true);
  box(context,'east-context-drive',[15,.12,441],[255,p.streetHeight-.02,0],asphalt,true);
  // Each arch and cornice follows the same plan curve at its edges.
  let z=-p.peristyleSpan/2;
  const smallWidth=(p.peristyleSpan-entrance.centralBayWidth)/14;
  const wallThickness=p.peristyleDepth;
  const bays=[];
  function curveBay(geometry,centerZ,centerX){
    const positions=geometry.attributes.position;
    for(let i=0;i<positions.count;i++){
      const z=centerZ-positions.getX(i);
      positions.setZ(i,positions.getZ(i)+arcadeX(entrance,z)-centerX);
    }
    geometry.computeVertexNormals();
    return geometry;
  }
  for(let i=0;i<15;i++) {
    const bay=i===7?entrance.centralBayWidth:smallWidth;
    const cz=z+bay/2;z+=bay;
    const h=i===7?entrance.centralTowerHeight:p.smallArchHeight;
    const opening=i===7?entrance.centralOpeningWidth:bay-p.archPierWidth;
    const radius=opening/2,centerY=(i===7?entrance.centralOpeningHeight:entrance.smallOpeningHeight)-radius;
    const shape=new THREE.Shape();
    shape.moveTo(-bay/2,0);shape.lineTo(-radius,0);shape.lineTo(-radius,centerY);
    shape.absarc(0,centerY,radius,Math.PI,0,true);shape.lineTo(radius,0);shape.lineTo(bay/2,0);
    shape.lineTo(bay/2,h);shape.lineTo(-bay/2,h);shape.closePath();
    const px=arcadeX(entrance,cz);
    const geo=curveBay(new THREE.ExtrudeGeometry(shape,{depth:wallThickness,bevelEnabled:false,curveSegments:14}).translate(0,0,-wallThickness/2),cz,px);
    const mesh=new THREE.Mesh(geo,stone);mesh.name=`arch-${String(i+1).padStart(2,'0')}`;mesh.rotation.y=Math.PI/2;
    mesh.position.set(px,p.streetHeight,cz);mesh.castShadow=true;mesh.receiveShadow=true;peristyle.add(mesh);
    mesh.userData={evidenceClass:'PHOTO_GUIDED_ESTIMATE',sourceImageIds:spec.entranceRefinement.sourceImageIds,physicalAcceptance:'NOT_VALIDATED',syntheticImagePixelsUsed:false};
    bays.push({index:i,z:cz,x:px,width:bay,opening});
    for(const [minZ,maxZ] of [[cz-bay/2,cz-radius],[cz+radius,cz+bay/2]]){
      const minX=Math.min(arcadeX(entrance,minZ),arcadeX(entrance,maxZ))-wallThickness/2;
      const maxX=Math.max(arcadeX(entrance,minZ),arcadeX(entrance,maxZ))+wallThickness/2;
      colliders.push(new THREE.Box3(new THREE.Vector3(minX,p.streetHeight,minZ),new THREE.Vector3(maxX,p.streetHeight+h,maxZ)));
    }
    const cornice=box(peristyle,`arch-cornice-${i}`,[bay,.55,wallThickness+1],[px,p.streetHeight+h+.25,cz],slab);
    curveBay(cornice.geometry,cz,px);
    cornice.rotation.y=Math.PI/2;
  }
  const cauldronTop=p.streetHeight+p.cauldronAboveStreet;
  const centralTop=p.streetHeight+entrance.centralTowerHeight;
  const columnBase=centralTop+1.05;
  box(peristyle,'cauldron-plinth',[3.5,.5,3.5],[p.peristyleX,centralTop+.75,0],stone);
  cylinder(peristyle,'cauldron-pedestal',.58,1.0,cauldronTop-columnBase-1.1,[p.peristyleX,(columnBase+cauldronTop-1.1)/2,0],stone,16);
  cylinder(peristyle,'olympic-cauldron',.85,.65,1.1,[p.peristyleX,cauldronTop-.55,0],dark,24);
  buildEntranceDetails(spec,{peristyle,circulation,box,cylinder,walkables,navigationSurfaces,colliders,bays,stone,slab,cardinal,dark});
  // Modern south tower: seven plan levels; floor heights and footprint are estimates.
  const tx=p.towerLength,td=p.towerDepth,tz=p.towerZ,base=p.streetHeight,top=base+p.towerAboveStreet;
  box(tower,'tower-rear-wall',[tx,p.towerAboveStreet-1,1.8],[0,(base+top-1)/2,tz+td/2],stone,false,true);
  box(tower,'tower-west-core',[8,p.towerAboveStreet-1,td],[-tx/2+4,(base+top-1)/2,tz],stone,false,true);
  box(tower,'tower-east-core',[8,p.towerAboveStreet-1,td],[tx/2-4,(base+top-1)/2,tz],stone,false,true);
  const levels=spec.towerLevels;
  for(let row=0;row<clubRows;row++){
    box(tower,`club-seating-tread-${row+1}`,[tx-10,.34,1.2],
      [0,clubFloor+row*.24-.17,clubFront-6.2+row*1.2],slab,true);
  }
  for(let i=0;i<levels.length;i++){
    const y=base+levels[i].aboveStreet;
    const floor=box(tower,levels[i].id,[tx,.45,td],[0,y-.225,tz],slab,true);
    floor.userData={levelId:levels[i].id,label:levels[i].label,evidence:'estimated elevation; level identity from S01 plans'};
    const next=i===levels.length-1?top-.8:base+levels[i+1].aboveStreet;
    const gh=Math.max(.2,next-y-.55);
    box(tower,`glazed-front-${i}`,[tx-16,gh,.25],[0,y+gh/2+.2,tz-td/2+.6],glass,false,true);
    box(tower,`balcony-${i}`,[tx-5,.35,3],[0,y-.1,tz-td/2-1.0],slab,true);
    for(let x=-tx/2+12;x<tx/2-7;x+=8)box(tower,`mullion-${i}-${x}`,[.22,gh,.45],[x,y+gh/2+.2,tz-td/2+.4],stone);
  }
  box(tower,'tower-roof',[tx+8,.8,td+8],[0,top-.4,tz-1.8],slab);
  // Exterior buttresses and landscape are deliberately simple contextual geometry.
  for(let i=0;i<60;i++){
    const a=i/60*TAU;if(rimGap(a)||stairGap(a))continue;
    const x=outer[0]*Math.cos(a),zz=outer[1]*Math.sin(a);
    const pier=box(context,`perimeter-pier-${i}`,[1.5,p.rimHeight-p.streetHeight-2,2],[x,(p.rimHeight+p.streetHeight-2)/2,zz],darkStone);
    pier.rotation.y=-Math.atan2(zz/outer[1]**2,x/outer[0]**2);
  }
  for(let i=0;i<48;i++){
    const a=i/48*TAU;const r=i%2?1.22:1.32;
    const x=(outer[0]+20)*r*Math.cos(a),zz=(outer[1]+18)*r*Math.sin(a);
    cylinder(context,`tree-trunk-${i}`,.25,.37,6.8,[x,p.streetHeight+3.4,zz],darkStone,7);
    const crown=new THREE.Mesh(new THREE.IcosahedronGeometry(4.2,1),material('tree', '#486957'));
    crown.scale.set(1,1.3,1);crown.position.set(x,p.streetHeight+8.2,zz);crown.castShadow=true;context.add(crown);
  }
  const westScreenWidth=p.westScreenWidth,westScreenHeight=p.westScreenHeight;
  box(displays,'west-display-frame',[1.5,westScreenHeight+1,westScreenWidth+1],[-143,29,0],stone);
  box(displays,'west-display-face',[.18,westScreenHeight,westScreenWidth],[-142.1,29,0],dark);
  for(const zz of [-17,17])box(displays,`west-display-support-${zz}`,[1.1,17,1.1],[-143,14.5,zz],darkStone);
  anchors.field=new THREE.Vector3(0,0,0);
  anchors.street=new THREE.Vector3(0,p.streetHeight,0);
  anchors.lastRow=new THREE.Vector3(0,p.rimHeight,0);
  anchors.towerTop=new THREE.Vector3(0,top,tz);
  anchors.cauldronTop=new THREE.Vector3(p.peristyleX,cauldronTop,0);
  root.updateMatrixWorld(true);
  const landmarks=[
    {name:'The peristyle',position:[p.peristyleX,cauldronTop+1,0]},
    {name:'Scholarship Club Tower',position:[0,top+3,tz]},
    {name:'The field',position:[0,2,0]}
  ];
  return {root,components,walkables,navigationSurfaces,navigationWalkables:walkables,colliders,anchors,landmarks,seatCount:seatTransforms.length,seatingSummary,spec};
}

export function checkModel(model) {
  if(model.hybridFit)return checkHybridVenue(model);
  if(model.nativeSurface)return checkObservedVenue(model);
  const {components:c,anchors:a,spec}=model;
  const bounds=id=>new THREE.Box3().setFromObject(c[id]);
  const allBounds=Object.fromEntries(Object.keys(c).map(id=>{const b=bounds(id);return [id,{min:b.min.toArray(),max:b.max.toArray()}]}));
  const fieldMesh=c.field.getObjectByName('field-envelope');fieldMesh.geometry.computeBoundingBox();
  const fb=fieldMesh.geometry.boundingBox;
  const span=(mesh,axis)=>{mesh.geometry.computeBoundingBox();return mesh.geometry.boundingBox.max[axis]-mesh.geometry.boundingBox.min[axis];};
  const p=spec.parameters;
  const checks=[
    ['field-envelope-length','M017',fb.max.x-fb.min.x,p.fieldLength],
    ['field-envelope-max-width','M018',fb.max.z-fb.min.z,p.fieldWidth],
    ['football-length','M020',span(c.field.getObjectByName('football-playing-surface'),'x'),p.footballLength],
    ['football-width','M021',span(c.field.getObjectByName('football-playing-surface'),'z'),p.footballWidth],
    ['field-to-street','M011',a.street.y-a.field.y,p.streetHeight],
    ['field-to-last-row','M012',allBounds.bowl.max[1],p.rimHeight],
    ['street-to-last-row','M013',allBounds.bowl.max[1]-a.street.y,22.8346],
    ['tower-above-street','M014',allBounds.tower.max[1]-a.street.y,p.towerAboveStreet],
    ['cauldron-above-street','M015',allBounds.peristyle.max[1]-a.street.y,p.cauldronAboveStreet],
    ['peristyle-arch-count','M016',c.peristyle.children.filter(n=>/^arch-\d+$/.test(n.name)).length,15],
    ['west-screen-width','M072',span(c.displays.getObjectByName('west-display-face'),'z'),p.westScreenWidth],
    ['west-screen-height','M073',span(c.displays.getObjectByName('west-display-face'),'y'),p.westScreenHeight]
  ];
  return {revision:spec.revision,generatorVersion:REFERENCE_GENERATOR_VERSION,units:'meters',targetPhysicalToleranceM:.30,
    scope:'Generated geometry checked against chosen published controls. These are source-consistency checks, not independent measurements of the venue.',
    physicalAccuracy:'UNVERIFIED: the full model is not certified within 0.30 m of the physical venue.',
    physicalAcceptance:{status:'NOT_VALIDATED',targetStatus:'provisional engineering target',
      requirementId:'SR-3D-10',featureTolerancesApproved:false,
      note:'Implementation tolerances below test generator arithmetic, not physical positional accuracy.'},
    notValidatedChecks:[{id:'historic-provisional-envelope-length',measurementId:'M158',
      actual:allBounds.bowl.max[0]-allBounds.bowl.min[0],expected:p.bowlLength,status:'BOUNDARY_UNRESOLVED',
      reason:'Partial bowl group excludes the east opening; historic approximate overall ellipse endpoints are not equivalent. No pass/fail tolerance assigned.'},
      {id:'field-varying-width',measurementId:'M019',status:'BOUNDARY_UNRESOLVED',
        reason:'Guide minimum 222 ft has no established station or corresponding modeled boundary.'}],
    checks:checks.map(([id,measurementId,actual,expected])=>({id,measurementId,actual,expected,error:Math.abs(actual-expected),implementationTolerance:id==='peristyle-arch-count'?0:.005,pass:Math.abs(actual-expected)<.005})),
    componentBounds:allBounds,estimatedGeometry:spec.assumptions,independentPhysicalChecks:0};
}
