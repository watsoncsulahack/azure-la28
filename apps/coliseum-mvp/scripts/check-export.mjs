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
    const datum=gltf.scene.getObjectByName('floor-datum-XY-Z0');
    assert.deepEqual(datum.userData,{name:datum.name,...expectedModel.datum});
    const worldOrigin=datum.getWorldPosition(new THREE.Vector3());assert(worldOrigin.length()<1e-8);
    for(const point of datum.userData.points){
      const node=datum.children.find(child=>child.userData.id===point.id),[east,north,up]=point.projectXYZ;
      assert(node,`Missing ${point.id} datum marker`);
      const world=node.getWorldPosition(new THREE.Vector3());
      assert(world.distanceTo(new THREE.Vector3(east,up,-north))<1e-7,'Exported points must use street-based elevations');
      if(point.surface){
        const surface=gltf.scene.getObjectByName(point.surface);
        const ray=new THREE.Raycaster(world.clone().add(new THREE.Vector3(0,1,0)),new THREE.Vector3(0,-1,0));
        assert(ray.intersectObject(surface,false)[0].point.distanceTo(world)<1e-5,'Datum marker must stay on its exported surface');
      }
    }
    const a=new THREE.Box3().setFromObject(entrance),b=new THREE.Box3().setFromObject(expectedEntrance).translate(new THREE.Vector3(0,-spec.parameters.streetHeight,0));
    assert(a.min.distanceTo(b.min)<.0001&&a.max.distanceTo(b.max)<.0001,'Entrance scale and datum placement must survive export/import');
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
    assert(!gltf.scene.getObjectByName('floor-datum-XY-Z0'),'Unmodified native survey does not adopt the architectural datum');
  }else if(mode==='hybrid'){
    const root=gltf.scene.getObjectByName(spec.id);assert.equal(root.userData.representation,'experimental-hybrid');
    const originalMatrix=new THREE.Matrix4().set(...hybridFit.sourceFrame.threejs_to_utm_matrix_row_major.flat());
    const exportMatrix=new THREE.Matrix4().set(...root.userData.threejsToNative.flat());
    const datumOrigin=new THREE.Vector3(0,spec.parameters.streetHeight,0);
    for(const point of [new THREE.Vector3(),new THREE.Vector3(10,3,-5)]){
      assert(point.clone().applyMatrix4(exportMatrix).distanceTo(point.clone().add(datumOrigin).applyMatrix4(originalMatrix))<1e-7,'Hybrid export must preserve native registration under the origin shift');
    }
    assert.equal(root.userData.fitConfigSHA256,hybridFit.configSHA256);
    assert.equal(root.userData.fitArtifactSHA256,createHash('sha256').update(await readFile(new URL('../dist/data/hybrid-fit.json',import.meta.url))).digest('hex'));
    for(const id of ['field','bowl','tower','context']){
      const a=new THREE.Box3().setFromObject(expectedHybrid.components[id]).translate(datumOrigin.clone().negate()),b=new THREE.Box3().setFromObject(gltf.scene.getObjectByName(id));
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
  results[mode]={componentIdentity:true,meterScale:true,coordinateMetadata:true,floorDatum:mode==='native'?'native frame unchanged':'street level at GLB Y=0; datum points reimported',triangles:mode==='native'?triangles:undefined};
}
const path=new URL('../dist/data/validation.json',import.meta.url),report=JSON.parse(await readFile(path));report.exportImportChecks=results;
await writeFile(path,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(results,null,2));
