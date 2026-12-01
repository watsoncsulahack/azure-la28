import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {buildVenue} from '../dist/model.js';
import {readNativeData} from './native-data.mjs';
import * as THREE from '../dist/vendor/three.module.js';
const spec=JSON.parse(await readFile(new URL('../dist/data/venue.json',import.meta.url))),hybridFit=JSON.parse(await readFile(new URL('../dist/data/hybrid-fit.json',import.meta.url)));
const model=buildVenue(spec,{mode:'hybrid',hybridFit,nativeData:await readNativeData()}),components=[];
for(const[id,group]of Object.entries(model.components)){
 const vertices=[],faces=[],evidence=new Set();
 group.traverse(mesh=>{
  if(!mesh.isMesh||mesh.isInstancedMesh)return;
  const p=mesh.geometry.attributes.position,index=mesh.geometry.index,offset=vertices.length;const point=new THREE.Vector3();
  for(let i=0;i<p.count;i++){point.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld);vertices.push([point.x,-point.z,point.y]);}
  for(let i=0;i<(index?.count??p.count);i+=3)faces.push([0,1,2].map(j=>offset+(index?index.getX(i+j):i+j)));
  evidence.add(mesh.userData.evidenceClass??'REFERENCE_ESTIMATE');
 });
 components.push({id,vertices,faces,evidenceClasses:[...evidence]});
}
const folder=new URL('../../../work/hybrid/',import.meta.url);await mkdir(folder,{recursive:true});
await writeFile(new URL('cad-input.json',folder),JSON.stringify({revision:spec.revision,components,frame:hybridFit.sourceFrame,sourceHashes:hybridFit.sourceHashes,fitConfigSHA256:hybridFit.configSHA256,omissions:['Decorative instanced seats omitted; no verified seat inventory.'],physicalAcceptance:'NOT_VALIDATED'}));
console.log(JSON.stringify({components:components.length,triangles:components.reduce((s,c)=>s+c.faces.length,0),units:'CAD metres; X=Three X,Y=-Three Z,Z=Three Y'}));
