import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {buildVenue} from '../dist/model.js';
import {readNativeData} from './native-data.mjs';
import {createSurfaceIndex,sampleSurfaceIndex} from '../dist/surface-index.js';
import {sampleNative} from '../dist/native-surface.js';
const dataDir=new URL('../dist/data/',import.meta.url),out=new URL('../../../analysis/coliseum-model/mvp-0.4.0/',import.meta.url);
const spec=JSON.parse(await readFile(new URL('venue.json',dataDir))),fit=JSON.parse(await readFile(new URL('hybrid-fit.json',dataDir)));
const native=await readNativeData(),reference=buildVenue(spec,{mode:'reference'}),hybrid=buildVenue(spec,{mode:'hybrid',hybridFit:fit,nativeData:native});
const surfaces=model=>[...model.components.bowl.children.filter(m=>m.isMesh),model.components.field.getObjectByName('field-envelope')];
const refIndex=createSurfaceIndex(surfaces(reference)),hybridIndex=createSurfaceIndex(surfaces(hybrid));
for(const[name,expected]of Object.entries(fit.validation.benchmarkAssets))assert.equal(createHash('sha256').update(await readFile(new URL(name,out))).digest('hex'),expected);
const h=await readFile(new URL('benchmark-heights.i16',out)),f=await readFile(new URL('benchmark-flags.u8',out));
const benchmark={metadata:{grid:fit.validation.benchmarkGrid},heights:new Int16Array(h.buffer.slice(h.byteOffset,h.byteOffset+h.length)),flags:new Uint8Array(f)};
const stats=values=>{
 if(!values.length)return{count:0};
 const sorted=[...values].sort((a,b)=>a-b),absolute=values.map(Math.abs).sort((a,b)=>a-b),quantile=q=>absolute[Math.min(absolute.length-1,Math.floor(q*absolute.length))];
 return{count:values.length,signedMedianM:sorted[Math.floor(sorted.length/2)],medianAbsoluteM:quantile(.5),rmseM:Math.sqrt(values.reduce((s,v)=>s+v*v,0)/values.length),p95AbsoluteM:quantile(.95),maxAbsoluteM:absolute.at(-1)};
};
const report={revision:spec.revision,scope:'Conditional candidate-frame visible-envelope comparison. Same-survey spatial/record holdouts; not independent physical accuracy.',
 alignment:fit.coordinateRegistration,residualDefinition:'Rendered upward surface height minus withheld native first-return height, metres.',
 candidateScope:'Reference and hybrid bowl terrace/rim surfaces plus field envelope; decorative chairs/markings excluded. Semantic matching to actual slab surfaces remains unverified.',
 nativeBaseline:'Training-only 1m surface under the same spatial/record split. It abstains where withheld regions leave missing support. Current full native preview is separately preserved for viewing.',
 sources:fit.sourceHashes,split:fit.validation.pointSplit,groups:{},independentPhysicalChecks:0,physicalAcceptance:'NOT_VALIDATED'};
for(const[label,group]of Object.entries(fit.validation.groups)){
 const bytes=await readFile(new URL(group.file,out));assert.equal(createHash('sha256').update(bytes).digest('hex'),group.sha256);
 const points=new Float32Array(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length));
 const errors={reference:[],nativeTrainingSurface:[],hybrid:[]},missing={reference:0,nativeTrainingSurface:0,hybrid:0},common={reference:[],hybrid:[],nativeTrainingSurface:[]};
 for(let i=0;i<points.length;i+=3){
  const[x,y,z]=points.subarray(i,i+3),a=sampleSurfaceIndex(refIndex,x,z,y),b=sampleNative(benchmark,x,z),c=sampleSurfaceIndex(hybridIndex,x,z,y);
  for(const[key,value]of Object.entries({reference:a,nativeTrainingSurface:b,hybrid:c})){
   if(value===null)missing[key]++;else errors[key].push(value-y);
  }
  if(a!==null&&c!==null){common.reference.push(a-y);common.hybrid.push(c-y);}
  if(a!==null&&b!==null&&c!==null)common.nativeTrainingSurface.push(b-y);
 }
 const candidates=Object.fromEntries(Object.keys(errors).map(key=>[key,{...stats(errors[key]),unsupportedSamples:missing[key],coverageFraction:errors[key].length/group.sampleCount}]));
 report.groups[label]={sampleCount:group.sampleCount,availableSourceReturns:group.availableReturns,candidates,
  commonReferenceHybrid:{reference:stats(common.reference),hybrid:stats(common.hybrid)},
  interpretation:label==='excludedFixtureReturns'?'Documented fixture-box exceptions retained for reporting; not used for fitting.':label.startsWith('spatial')?'Entire regions withheld from every fitting stage and training-only baseline.':'Record holdouts outside buffered spatial exclusions.'};
}
report.summary={spatialBowl:report.groups.spatialBowl.commonReferenceHybrid,recordBowl:report.groups.recordBowl.commonReferenceHybrid,spatialField:report.groups.spatialField.commonReferenceHybrid,
 warning:'Coverage and residuals must be read together. Native abstention is missing evidence, not a failed measurement. A lower scan residual does not establish verified rows, floors or routes.'};
await writeFile(new URL('comparison.json',out),JSON.stringify(report,null,2)+'\n');
await writeFile(new URL('hybrid-comparison.json',dataDir),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report.summary,null,2));
