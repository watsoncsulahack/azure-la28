import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {GLTFLoader} from '../dist/vendor/GLTFLoader.js';
import * as THREE from '../dist/vendor/three.module.js';
import {buildVenue} from '../dist/model.js';
import {readNativeData} from './native-data.mjs';
const spec=JSON.parse(await readFile(new URL('../dist/data/venue.json',import.meta.url)));
const nativeData=await readNativeData(),hybridFit=JSON.parse(await readFile(new URL('../dist/data/hybrid-fit.json',import.meta.url))),expected=buildVenue(spec,{mode:'native',nativeData}),expectedHybrid=buildVenue(spec,{mode:'hybrid',nativeData,hybridFit}),results={};
for(const mode of ['native','reference','hybrid']){
  const name=mode==='hybrid'?`coliseum-hybrid-${spec.viewerVersion??spec.revision}.glb`:mode==='native'?`coliseum-${spec.viewerVersion??spec.revision}.glb`:`coliseum-reference-${spec.viewerVersion??spec.revision}.glb`;
  const file=await readFile(new URL('../dist/'+name,import.meta.url));
  const gltf=await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),'');
  gltf.scene.updateMatrixWorld(true);
  for(const c of spec.components){const node=gltf.scene.getObjectByName(c.id);assert(node,`Imported ${mode} component ${c.id}`);assert.equal(node.userData.componentId,c.id);}
  if(mode!=='native'){
    const entrance=gltf.scene.getObjectByName('peristyle');
    for(const name of ['entrance-terraces','entrance-gates','entrance-flags','entrance-inscription-and-rings','peristyle-north-wing','peristyle-south-wing'])assert(entrance.getObjectByName(name),'Entrance subassemblies must survive export');
    assert.equal(entrance.getObjectByName('entrance-olympic-rings').children.length,5);
    assert.equal(entrance.getObjectByName('entrance-lettering-los-angeles').userData.text,'LOS ANGELES');
    const stair=entrance.getObjectByName('east-field-to-plaza-stairs');assert.equal(stair.userData.rows,spec.entranceRefinement.parameters.stairSteps);
    const expectedModel=mode==='hybrid'?expectedHybrid:buildVenue(spec,{mode:'reference'});
    const seatGroup=gltf.scene.getObjectByName('seats');
    assert.deepEqual(seatGroup.userData.seatingSummary,expectedModel.seatingSummary);
    assert.equal(seatGroup.getObjectByName('instanced-seat-backs').count,expectedModel.seatCount);
    const expectedEntrance=expectedModel.components.peristyle;
    const a=new THREE.Box3().setFromObject(entrance),b=new THREE.Box3().setFromObject(expectedEntrance);
    assert(a.min.distanceTo(b.min)<.0001&&a.max.distanceTo(b.max)<.0001,'Entrance scale and placement must survive export/import');
  }
  let triangles=0;
  if(mode==='native'){
    assert.equal(gltf.scene.getObjectByName(spec.id).userData.nativeHorizontalCRS,nativeData.metadata.horizontalCRS);
    assert.deepEqual(gltf.scene.getObjectByName(spec.id).userData.threejsToNative,nativeData.metadata.frame.threejs_to_utm_matrix_row_major);
    gltf.scene.traverse(n=>{if(n.isMesh)triangles+=(n.geometry.index?.count??n.geometry.attributes.position.count)/3;});
    assert.equal(triangles,expected.triangleCount,'Every supported triangle must survive export/import');
    for(const id of ['field','bowl','tower','context']){
      const a=new THREE.Box3().setFromObject(expected.components[id]),b=new THREE.Box3().setFromObject(gltf.scene.getObjectByName(id));
      assert(a.min.distanceTo(b.min)<.00005&&a.max.distanceTo(b.max)<.00005,'Bounds and metre scale must survive export/import');
    }
    assert(!gltf.scene.getObjectByName('native-inspection-points'),'Inspection-only held-out points excluded from surface GLB');
  }else if(mode==='hybrid'){
    const root=gltf.scene.getObjectByName(spec.id);assert.equal(root.userData.representation,'experimental-hybrid');
    assert.deepEqual(root.userData.threejsToNative,hybridFit.sourceFrame.threejs_to_utm_matrix_row_major);
    assert.equal(root.userData.fitConfigSHA256,hybridFit.configSHA256);
    assert.equal(root.userData.fitArtifactSHA256,createHash('sha256').update(await readFile(new URL('../dist/data/hybrid-fit.json',import.meta.url))).digest('hex'));
    for(const id of ['field','bowl','tower','context']){
      const a=new THREE.Box3().setFromObject(expectedHybrid.components[id]),b=new THREE.Box3().setFromObject(gltf.scene.getObjectByName(id));
      assert(a.min.distanceTo(b.min)<.0001&&a.max.distanceTo(b.max)<.0001,'Hybrid scale and fitted bounds retained');
    }
    assert(gltf.scene.getObjectByName('hybrid-observed-ground'));
    assert(!gltf.scene.getObjectByName('exterior-stairs-2'),'Omitted pilot connector must stay omitted');
    let instances=0;gltf.scene.getObjectByName('seats').traverse(n=>{if(n.isInstancedMesh)instances+=n.count;});assert.equal(instances,expectedHybrid.seatCount*2);
  }else{
    const field=gltf.scene.getObjectByName('field-envelope'),b=new THREE.Box3().setFromObject(field);
    assert(Math.abs(b.max.x-b.min.x-spec.parameters.fieldLength)<.005);
    assert(Math.abs(b.max.z-b.min.z-spec.parameters.fieldWidth)<.005);
    let instances=0;gltf.scene.getObjectByName('seats').traverse(n=>{if(n.isInstancedMesh)instances+=n.count;});assert(instances>0);
  }
  results[mode]={componentIdentity:true,meterScale:true,coordinateMetadata:mode!=='reference',triangles:mode==='native'?triangles:undefined};
}
const path=new URL('../dist/data/validation.json',import.meta.url),report=JSON.parse(await readFile(path));report.exportImportChecks=results;
await writeFile(path,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(results,null,2));
