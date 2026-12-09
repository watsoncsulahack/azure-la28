import * as THREE from './vendor/three.module.js';

// Browser and Node share the same decoder, triangulation and exploration sampler.
export function decodeNativeSurface(metadata, assets){
  const g=metadata.grid, n=g.nx*g.nz;
  const view=new DataView(assets.heights),heights=new Int16Array(n);
  if(view.byteLength!==n*2||assets.flags.byteLength!==n||assets.support.byteLength!==n)throw Error('Native grid asset size mismatch');
  for(let i=0;i<n;i++)heights[i]=view.getInt16(i*2,true);
  const scanView=assets.scan?new DataView(assets.scan):null,scan=scanView?new Float32Array(scanView.byteLength/4):null;
  if(scanView){if(scan.length!==metadata.scanPointCount*3)throw Error('Native scan asset size mismatch');for(let i=0;i<scan.length;i++)scan[i]=scanView.getFloat32(i*4,true);}
  return {metadata,heights,flags:new Uint8Array(assets.flags),support:new Uint8Array(assets.support),scan};
}

export async function loadNativeSurface(url=new URL('./data/native-surface.json',import.meta.url)){
  const json=await fetch(url);if(!json.ok)throw Error('Native surface metadata unavailable');
  const metadata=await json.json(),assets={};
  await Promise.all(Object.entries(metadata.assets).map(async([key,asset])=>{
    const response=await fetch(new URL(asset.file,url));if(!response.ok)throw Error(`Native ${key} asset unavailable`);
    assets[key]=await response.arrayBuffer();
    if(assets[key].byteLength!==asset.bytes)throw Error(`Native ${key} asset is incomplete`);
    if(globalThis.crypto?.subtle){
      const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',assets[key])),n=>n.toString(16).padStart(2,'0')).join('');
      if(hash!==asset.sha256)throw Error(`Native ${key} checksum mismatch`);
    }
  }));
  return decodeNativeSurface(metadata,assets);
}

export function triangleSupported(data,indices,explore=false){
  const {heights:h,flags,metadata:{grid:g}}=data;
  const required=explore?3:1;
  if(indices.some(i=>(flags[i]&required)!==required||h[i]===g.noData))return false;
  const ys=indices.map(i=>h[i]);
  return Math.max(...ys)-Math.min(...ys)<=Math.round(g.maxTriangleHeightSpreadM/g.heightScaleM);
}

export function sampleNative(data,x,z,{explore=false}={}){
  const g=data.metadata.grid,gx=(x-g.minX)/g.stepM,gz=(z-g.minZ)/g.stepM;
  const ix=Math.floor(gx),iz=Math.floor(gz);
  if(ix<0||iz<0||ix>=g.nx-1||iz>=g.nz-1)return null;
  const a=iz*g.nx+ix,tx=gx-ix,tz=gz-iz,first=tx+tz<=1;
  const ids=first?[a,a+g.nx,a+1]:[a+1,a+g.nx,a+g.nx+1];
  if(!triangleSupported(data,ids,explore))return null;
  const h=i=>data.heights[i]*g.heightScaleM;
  return first?h(a)+(h(a+1)-h(a))*tx+(h(a+g.nx)-h(a))*tz:
    h(a+g.nx+1)+(h(a+g.nx)-h(a+g.nx+1))*(1-tx)+(h(a+1)-h(a+g.nx+1))*(1-tz);
}

// These zones only organize observations. They are NOT measured component outlines.
export function observationZone(x,z){
  if(Math.abs(x)<100&&z>66&&z<124)return 'tower';
  if(x>119&&x<177&&Math.abs(z)<63)return 'peristyle';
  if(x< -143&&x> -169&&Math.abs(z)<25)return 'displays';
  if((x/90)**2+(z/41)**2<1)return 'field';
  if((x/169)**2+(z/119)**2<1)return 'bowl';
  return 'context';
}

export function buildObservedVenue(spec,data,{includeScan=false,surfaceFilter=null}={}){
  if(!data)throw Error('Native observations are required for the LiDAR surface model');
  const root=new THREE.Group();root.name=spec.id;
  root.userData={venueId:spec.id,revision:spec.revision,units:'meters',generatorVersion:'0.3.0',
    representation:'native-visible-surface',registrationStatus:'PROVISIONAL',
    nativeHorizontalCRS:data.metadata.horizontalCRS,nativeVerticalCRS:data.metadata.verticalCRS,
    threejsToNative:data.metadata.frame.threejs_to_utm_matrix_row_major,
    sourceHashes:data.metadata.sources.map(s=>s.sha256),gridSpacingM:data.metadata.grid.stepM,
    limitation:'Generalized observed surfaces; no inferred walking floors, row inventory or accessible routes.'};
  const components={},buckets={},walkables=[];
  const colors={field:'#537e68',bowl:'#ab6b64',tower:'#a9b6bb',peristyle:'#d4c5a4',displays:'#577082',context:'#9aa69c',seats:'#ab6b64',circulation:'#9aa69c'};
  for(const entry of spec.components){
    const group=new THREE.Group();group.name=entry.id;
    group.userData={componentId:entry.id,label:entry.label,evidenceClass:'native LiDAR visible-surface observation; schematic zone assignment',
      semanticBoundaryVerified:false,architecturalDetailVerified:false};
    components[entry.id]=group;root.add(group);buckets[entry.id]={positions:[],indices:[],nodes:new Map()};
  }
  const g=data.metadata.grid;
  let triangleCount=0;
  function add(ids){
    if(!triangleSupported(data,ids))return;
    if(surfaceFilter&&!surfaceFilter(ids))return;
    const x=ids.reduce((v,i)=>v+g.minX+i%g.nx*g.stepM,0)/3;
    const z=ids.reduce((v,i)=>v+g.minZ+Math.floor(i/g.nx)*g.stepM,0)/3;
    const b=buckets[observationZone(x,z)];
    for(const i of ids){
      if(!b.nodes.has(i)){
        b.nodes.set(i,b.positions.length/3);
        b.positions.push(g.minX+i%g.nx*g.stepM,data.heights[i]*g.heightScaleM,g.minZ+Math.floor(i/g.nx)*g.stepM);
      }
      b.indices.push(b.nodes.get(i));
    }
    triangleCount++;
  }
  for(let z=0;z<g.nz-1;z++)for(let x=0;x<g.nx-1;x++){
    const a=z*g.nx+x;add([a,a+g.nx,a+1]);add([a+1,a+g.nx,a+g.nx+1]);
  }
  for(const [id,b]of Object.entries(buckets)){
    if(!b.indices.length)continue;
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(b.positions,3));geometry.setIndex(b.indices);geometry.computeVertexNormals();geometry.computeBoundingBox();
    const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:colors[id],roughness:1,side:THREE.DoubleSide}));
    mesh.name=`observed-${id}-surface`;mesh.receiveShadow=true;
    mesh.userData={source:'USGS CA_LosAngeles_1_B23',gridStepM:g.stepM,interpretation:'Observed height medians; zone boundaries schematic'};
    components[id].add(mesh);walkables.push(mesh);
  }
  let scan=null;
  if(includeScan&&data.scan){
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(data.scan,3));
    scan=new THREE.Points(geometry,new THREE.PointsMaterial({color:'#263f50',size:.25,sizeAttenuation:true}));
    scan.name='native-inspection-points';scan.visible=false;scan.userData={interpretation:'Actual voxel-selected returns; includes held-out records for inspection only'};root.add(scan);
  }
  root.updateMatrixWorld(true);
  return {root,components,walkables,navigationWalkables:walkables,navigationSurfaces:[],colliders:[],anchors:{},
    landmarks:[],seatCount:null,spec,nativeSurface:data,scan,triangleCount,representation:'native'};
}

export function checkObservedVenue(model){
  const bounds=Object.fromEntries(Object.entries(model.components).map(([id,c])=>{
    const b=new THREE.Box3().setFromObject(c);return [id,b.isEmpty()?null:{min:b.min.toArray(),max:b.max.toArray()}];
  }));
  return {revision:model.spec.revision,generatorVersion:'0.3.0',representation:'native-visible-surface',units:'meters',
    scope:'Source-backed generalized visible surfaces. Native source coordinates preserved by a reversible display frame.',
    checks:[{id:'rendered-observed-triangles',actual:model.triangleCount,expected:model.nativeSurface.metadata.validation.renderedTriangles,pass:model.triangleCount===model.nativeSurface.metadata.validation.renderedTriangles}],
    componentBounds:bounds,sameSurveyDiagnostics:model.nativeSurface.metadata.validation,
    independentPhysicalChecks:0,physicalAccuracy:'UNVERIFIED',
    physicalAcceptance:{status:'NOT_VALIDATED',targetStatus:'provisional engineering target',requirementId:'SR-3D-10',featureTolerancesApproved:false},
    targetPhysicalToleranceM:model.spec.targetPhysicalToleranceM,limitations:model.nativeSurface.metadata.limitations};
}
