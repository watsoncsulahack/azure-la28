import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {buildVenue} from '../dist/model.js';
import {placeExportOnDatum} from '../dist/datum.js';
import {GLTFExporter} from '../dist/vendor/GLTFExporter.js';
import {readNativeData} from './native-data.mjs';

// Browser FileReader equivalent for the texture-free binary exporter under Node.
globalThis.FileReader=class{
  readAsArrayBuffer(blob){blob.arrayBuffer().then(value=>{this.result=value;this.onloadend?.();}).catch(error=>this.onerror?.(error));}
  readAsDataURL(blob){blob.arrayBuffer().then(value=>{this.result=`data:${blob.type};base64,${Buffer.from(value).toString('base64')}`;this.onloadend?.();}).catch(error=>this.onerror?.(error));}
};
const spec=JSON.parse(await readFile(new URL('../dist/data/venue.json',import.meta.url)));
const fitBytes=await readFile(new URL('../dist/data/hybrid-fit.json',import.meta.url));
const nativeData=await readNativeData(),hybridFit=JSON.parse(fitBytes);
for(const mode of ['native','reference','hybrid']){
  const model=buildVenue(spec,{mode,nativeData,hybridFit});
  if(mode==='hybrid')model.root.userData.fitArtifactSHA256=createHash('sha256').update(fitBytes).digest('hex');
  placeExportOnDatum(model);
  // Scan/GIS inspection overlays are deliberately separate from the surface artifact.
  const glb=await new GLTFExporter().parseAsync(model.root,{binary:true,onlyVisible:false});
  const bytes=Buffer.from(glb);
  if(bytes.toString('utf8',0,4)!=='glTF')throw Error('Invalid GLB header');
  const jsonSize=bytes.readUInt32LE(12),gltf=JSON.parse(bytes.toString('utf8',20,20+jsonSize).trim());
  for(const c of spec.components)if(!gltf.nodes.some(n=>n.name===c.id))throw Error(`Missing exported component ${c.id}`);
  if(mode==='reference'&&!gltf.extensionsUsed?.includes('EXT_mesh_gpu_instancing'))throw Error('Reference seating instance transforms lost');
  const name=mode==='hybrid'?`coliseum-hybrid-${spec.viewerVersion??spec.revision}.glb`:mode==='native'?`coliseum-${spec.viewerVersion??spec.revision}.glb`:`coliseum-reference-${spec.viewerVersion??spec.revision}.glb`;
  const target=new URL(`../dist/${name}`,import.meta.url);await writeFile(target,bytes);
  console.log(JSON.stringify({file:name,representation:mode,bytes:bytes.length,nodes:gltf.nodes.length,componentIdentitiesPreserved:true}));
}
