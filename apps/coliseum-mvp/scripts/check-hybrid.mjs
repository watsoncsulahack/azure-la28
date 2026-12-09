import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import * as THREE from '../dist/vendor/three.module.js';
import {buildVenue,checkModel} from '../dist/model.js';
import {readNativeData} from './native-data.mjs';
import {findSurface,moveAgent} from '../dist/navigation.js';
import {bowlCoordinates,profileHeight,fitWeight,setEvidenceColors} from '../dist/hybrid-model.js';
import {createSurfaceIndex,sampleSurfaceIndex} from '../dist/surface-index.js';
const spec=JSON.parse(await readFile(new URL('../dist/data/venue.json',import.meta.url))),fit=JSON.parse(await readFile(new URL('../dist/data/hybrid-fit.json',import.meta.url)));
assert.equal(spec.revision,'0.4.0');assert.equal(spec.surfaceModel.defaultMode,'hybrid');
assert.equal(createHash('sha256').update(await readFile(new URL('../dist/data/hybrid-config.json',import.meta.url))).digest('hex'),fit.configSHA256);
assert.deepEqual(spec.parameters,fit.referenceParameters,'Source controls and prior XY parameters remain separate from fitted profiles');
assert.equal(fit.coordinateRegistration.independentControls,0);
assert.equal(fit.splitAudit.recordHoldoutTrainingOverlap,0);assert.equal(fit.splitAudit.spatialHoldoutTrainingOverlap,0);
const nativeData=await readNativeData(),model=buildVenue(spec,{nativeData,hybridFit:fit}),reference=buildVenue(spec,{mode:'reference'});
assert.equal(model.representation,'hybrid');assert.throws(()=>buildVenue(spec),/Hybrid fit/);
assert.equal(checkModel(model).physicalAcceptance.status,'NOT_VALIDATED');assert(checkModel(model).checks.every(c=>c.pass));
assert.equal(model.seatCount,reference.seatCount,'Visual instance count preserved, not validated capacity');
assert.equal(model.hybridChanges.movedSeatParts,0);assert.equal(model.hybridChanges.regularizedMeshes,spec.rowConstruction.rows+1);assert(model.hybridChanges.observedGroundTriangles>10000);
assert(!model.root.getObjectByName('park-ground'),'Old flat park hypothesis replaced by supported native ground');
assert(model.root.getObjectByName('arch-08'));assert(model.root.getObjectByName('tower-L7'));
let triangleCount=0;
model.root.traverse(mesh=>{if(!mesh.isMesh)return;for(const v of mesh.geometry.attributes.position.array)assert(Number.isFinite(v));for(const v of mesh.geometry.attributes.normal.array)assert(Number.isFinite(v));triangleCount+=(mesh.geometry.index?.count??mesh.geometry.attributes.position.count)/3*(mesh.count??1);if(mesh.name.startsWith('terrace-'))assert(mesh.geometry.groups.length<=2,'Evidence material ranges must not explode draw calls');});
for(const terrace of model.components.bowl.children.filter(m=>m.name.startsWith('terrace-'))){
 const referenceTerrace=reference.components.bowl.getObjectByName(terrace.name);
 assert.deepEqual(terrace.geometry.attributes.position.array,referenceTerrace.geometry.attributes.position.array,'Hybrid concrete must preserve level reference terraces');
}
let samples=0;const ray=new THREE.Raycaster();
for(let angle=155;angle<=305;angle+=17)for(let t=.08;t<1;t+=.137){
 const a=angle*Math.PI/180,x=THREE.MathUtils.lerp(92,154.3912,t)*Math.cos(a),z=THREE.MathUtils.lerp(44,108.6712,t)*Math.sin(a);
 const coordinate=bowlCoordinates(x,z,spec.parameters);assert(Math.abs(coordinate.t-t)<1e-6);
 assert(Number.isFinite(profileHeight(fit,angle,t)));assert(fitWeight(fit,angle)>=0&&fitWeight(fit,angle)<=1);
 ray.set(new THREE.Vector3(x,130,z),new THREE.Vector3(0,-1,0));
 const actual=ray.intersectObjects(model.walkables,false).find(hit=>hit.face.normal.y>.3)?.point.y??null;
 const sampled=findSurface(model,x,z);
 assert.equal(sampled===null,actual===null);if(actual!==null){assert(Math.abs(sampled-actual)<.0001,'Hybrid movement must sample the actual deformed triangles');samples++;}
}
assert(samples>40);
const fieldY=findSurface(model,-48,0),visitor=new THREE.Vector3(-48,fieldY,0);moveAgent(model,visitor,2,1);assert(visitor.x> -47&&visitor.z>.5);
const before=JSON.stringify(model.components.bowl.getObjectByName('terrace-060').geometry.attributes.position.array.slice(0,20));setEvidenceColors(model,true);setEvidenceColors(model,false);assert.equal(JSON.stringify(model.components.bowl.getObjectByName('terrace-060').geometry.attributes.position.array.slice(0,20)),before,'Evidence colors cannot alter geometry');
const fixtureMesh=new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0,0,0),new THREE.Vector3(0,0,1),new THREE.Vector3(1,0,0)]));const parent=new THREE.Group();parent.add(fixtureMesh);const index=createSurfaceIndex([fixtureMesh]);assert.equal(sampleSurfaceIndex(index,.2,.2),0);assert.equal(sampleSurfaceIndex(index,.8,.8),null,'Index must not fill triangle holes');parent.visible=false;assert.equal(sampleSurfaceIndex(index,.2,.2),null);
const report={...checkModel(model),checks:checkModel(model).checks,geometryChecks:{finiteGeometryAndNormals:true,sourceParametersUnchanged:true,fittedProfileCount:fit.profiles.length,movedSeatParts:model.hybridChanges.movedSeatParts,groundTriangles:model.hybridChanges.observedGroundTriangles,totalVisualTriangles:triangleCount,meshSamplerAgreementSamples:samples,evidenceTogglePreservesGeometry:true,unsupportedHolesAndVisibility:true},navigationChecks:{fieldMovement:true,actualDeformedTriangles:true,interpretation:'Exploration only; Inferred uniform terraces and reference floors are not verified walking surfaces.'}};
await writeFile(new URL('../dist/data/hybrid-validation.json',import.meta.url),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report.geometryChecks,null,2));
