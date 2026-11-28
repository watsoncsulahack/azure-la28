import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import * as THREE from '../dist/vendor/three.module.js';
import {buildVenue,checkModel} from '../dist/model.js';
import {sampleNative} from '../dist/native-surface.js';
import {findSurface,moveAgent} from '../dist/navigation.js';
import {readNativeData} from './native-data.mjs';

const spec=JSON.parse(await readFile(new URL('../dist/data/venue.json',import.meta.url)));
const data=await readNativeData(),model=buildVenue(spec,{mode:'native',nativeData:data});
for(const source of data.metadata.sources){
  const bytes=await readFile(new URL('../../../'+source.file,import.meta.url));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),source.sha256,'Native source must match the derived release provenance');
}
const transcription=JSON.parse(await readFile(new URL('../../../analysis/coliseum-model/evidence-iteration/transcription-validation.json',import.meta.url)));
for(const row of transcription.source_transcription_checks){
  // Preserve previously audited conversions, including approximate historic values.
  const actual=row.parameter==='derivedStreetToLastRow'?spec.parameters.rimHeight-spec.parameters.streetHeight:spec.parameters[row.parameter];
  assert.equal(actual,row.input_m,`Preserved source control ${row.parameter}`);
}
assert.equal(model.representation,'native','Native observations remain available as an unchanged comparison mode');
assert.throws(()=>buildVenue(spec,{mode:'native'}),/Native observations/,'Missing evidence must not silently synthesize a surface');
const report=checkModel(model);
assert(report.checks.every(c=>c.pass));
assert.equal(report.independentPhysicalChecks,0);
assert.equal(report.physicalAcceptance.status,'NOT_VALIDATED');
assert.equal(report.physicalAcceptance.featureTolerancesApproved,false);
assert.equal(Object.keys(model.components).length,spec.components.length);
assert.equal(model.components.seats.children.length,0,'Do not invent a seat inventory in observed mode');
assert.equal(model.components.circulation.children.length,0,'Do not add hypothetical circulation connections');
assert.equal(model.colliders.length,0,'No invented interior wall constraints');
let meshes=0;
model.root.traverse(o=>{if(!o.isMesh)return;meshes++;for(const n of o.geometry.attributes.position.array)assert(Number.isFinite(n));for(const n of o.geometry.attributes.normal.array)assert(Number.isFinite(n));});
// Synthetic cells exercise the exact rendered diagonal, holes, cliffs and masks.
const fixture={metadata:{grid:{minX:0,minZ:0,stepM:1,nx:2,nz:2,heightScaleM:.01,noData:-32768,maxTriangleHeightSpreadM:2}},
  heights:new Int16Array([0,100,50,150]),flags:new Uint8Array([3,3,3,3])};
assert(Math.abs(sampleNative(fixture,.2,.3)-.35)<1e-9);
assert(Math.abs(sampleNative(fixture,.8,.7)-1.15)<1e-9);
assert.equal(sampleNative(fixture,-.1,.3),null);
fixture.flags[0]=0;
assert.equal(sampleNative(fixture,.2,.3),null,'Unsupported corner must leave a hole');
assert.notEqual(sampleNative(fixture,.8,.7),null,'A missing node must not delete a supported neighbouring triangle');
fixture.flags[0]=1;
assert.notEqual(sampleNative(fixture,.2,.3),null);
assert.equal(sampleNative(fixture,.2,.3,{explore:true}),null,'Visible roofs/trees cannot become preview floors by raycasting');
fixture.flags[0]=3;fixture.heights[0]= -2000;
assert.equal(sampleNative(fixture,.2,.3),null,'Do not bridge a height discontinuity');
// Test the sampler against real ray/triangle intersections, over multiple zones.
let compared=0,explorable=0;
const ray=new THREE.Raycaster();
for(let z=-180.37;z<180;z+=27.1)for(let x=-230.29;x<230;x+=31.3){
  const sampled=sampleNative(data,x,z);
  ray.set(new THREE.Vector3(x,150,z),new THREE.Vector3(0,-1,0));
  const actual=ray.intersectObjects(model.walkables,false)[0]?.point.y??null;
  assert.equal(actual===null,sampled===null,'Holes must match the rendered mesh');
  if(sampled!==null){assert(Math.abs(actual-sampled)<.00005,'Sampler and rendered triangles must agree');compared++;}
  const nav=findSurface(model,x,z);
  if(nav!==null){assert(Math.abs(nav-sampled)<1e-8);explorable++;}
}
assert(compared>100&&explorable>30);
const start=findSurface(model,-48,0);assert.notEqual(start,null,'Field bookmark must be supported');
const visitor=new THREE.Vector3(-48,start,0);moveAgent(model,visitor,2,1);
assert(visitor.distanceTo(new THREE.Vector3(-48,start,0))>1,'First-person must move on actual observations');
// Same retained WITHHELD records, current observed triangles vs old reference
// surfaces. Frame correspondence is provisional; this is a shape diagnostic.
const reference=buildVenue(spec,{mode:'reference'}),ref=[],native=[];
let eligible=0;
for(let i=0;i<data.validationPoints.length;i+=3){
  const[x,y,z]=data.validationPoints.subarray(i,i+3);
  const old=findSurface(reference,x,z,y),observed=sampleNative(data,x,z);
  if(old===null)continue;eligible++;
  if(observed===null)continue;
  ref.push(old-y);native.push(observed-y);
}
function stats(a){const abs=a.map(Math.abs).sort((a,b)=>a-b),sorted=[...a].sort((a,b)=>a-b);return{count:a.length,signedMedianM:sorted[Math.floor(a.length/2)],medianAbsoluteM:abs[Math.floor(a.length/2)],rmseM:Math.sqrt(a.reduce((s,v)=>s+v*v,0)/a.length),p95AbsoluteM:abs[Math.floor(a.length*.95)],maxAbsoluteM:abs.at(-1)};}
assert(native.length>1000);
report.referenceComparison={scope:'Conditional provisional-frame shape diagnostic against actual reference navigation surfaces, on identical supported same-survey withheld records. No physical acceptance test.',
  eligibleReferenceReturns:eligible,comparedReturns:native.length,observedCoverageFraction:native.length/eligible,
  referenceResidual:stats(ref),observedResidual:stats(native)};
report.geometryChecks={finiteMeshes:true,meshes,triangleCount:model.triangleCount,preservedSourceTranscriptions:transcription.source_transcription_checks.length,rawSourceChecksums:true,meshSamplerAgreementSamples:compared,
  previewSamplerAgreementSamples:explorable,unsupportedGapsPreserved:true,heightCliffsOmitted:true,noSyntheticSeatsOrFloors:true,assetChecksums:true};
report.navigationChecks={observedFieldMovement:true,maskRejectsUnsupportedSurfaces:true,sameRenderedTriangles:true,
  classification:'exploration preview only; no pedestrian or accessibility acceptance'};
report.referenceReport='reference-validation.json';
report.browserVerification='Run scripts/check-browser.mjs against a local HTTP server; see browser-validation.json.';
await writeFile(new URL('../dist/data/validation.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({geometry:report.geometryChecks,comparison:report.referenceComparison,physicalAcceptance:report.physicalAcceptance},null,2));
