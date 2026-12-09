import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const repo=new URL('../../../',import.meta.url),dist=new URL('../dist/',import.meta.url);
const read=async path=>JSON.parse(await readFile(new URL(path,repo)));
const spec=await read('apps/coliseum-mvp/dist/data/venue.json');
if(spec.revision!=='0.3.0')throw Error('This is the archived 0.3 reporter. Use npm run report for the current hybrid iteration.');
const native=await read('apps/coliseum-mvp/dist/data/native-surface.json');
const validation=await read('apps/coliseum-mvp/dist/data/validation.json');
const browser=await read('apps/coliseum-mvp/dist/data/browser-validation.json');
const cad=await read('research/coliseum-cad/observed-0.3.0/manifest.json');
const out=new URL('analysis/coliseum-model/mvp-0.3.0/',repo);await mkdir(out,{recursive:true});
const sources=[];
for(const source of native.sources){
  const receipt=await read(source.receipt);
  sources.push({...source,url:receipt.url,retrievedUTC:receipt.retrieved_utc,lastModified:receipt.last_modified,
    acquisitionPeriod:native.acquisitionPeriod,license:native.license,originalUnits:'metres',
    coverage:'Original complete native tile; exact bounds and datum in existing native-binary-headers.json.',
    use:'First-return class 1/2, LAS withheld=0 observations inside the documented display window.',
    independentSiteAccuracyM:null});
}
const inventory={revision:spec.revision,sources,
  displayWindow:{xM:[-270,270],zM:[-230,230],horizontalFrame:native.frame,verticalCRS:native.verticalCRS},
  sourceDensity:{eligibleFirstReturns:native.validation.eligibleFirstReturnsInWindow,
    collectionCellAreaM2:native.grid.nx*native.grid.nz*native.grid.stepM**2,
    meanEligibleFirstReturnsPerM2:native.validation.eligibleFirstReturnsInWindow/(native.grid.nx*native.grid.nz),
    limitation:'First-return class 1/2 density in a cell-centred collection window, including overlap; not pulse density or accuracy.'},
  derivedAssets:native.assets,
  otherEvidence:{county:'research/coliseum-geospatial/evidence/reports/building-assessment.json; stadium record is 2008 roof-line/courtyard context, not current wall geometry.',
    terrain:'DEM discrepancy retained: field interpolated ground is about 11.25m above direct field returns; not used to set field elevation.',
    municipal:'apps/coliseum-mvp/dist/data/geospatial-evidence.json; optional historical visual annotations with source IDs/hashes; no navigation input.',
    completeAcquisitionCatalog:'research/coliseum-geospatial/evidence/source-inventory.json'},
  transformation:'Native XY/H -> reversible candidate display frame -> 1m training medians -> supported triangles. No vertical datum conversion, gap filling, or surveyed control adjustment.',
  physicalAcceptance:'NOT_VALIDATED'};
await writeFile(new URL('source-inventory.json',out),JSON.stringify(inventory,null,2)+'\n');
const quote=v=>'"'+String(v??'').replaceAll('"','""')+'"';
const csv=(rows,keys)=>[keys,...rows.map(row=>keys.map(k=>row[k]))].map(row=>row.map(quote).join(',')).join('\n')+'\n';
const rows=[];
for(const c of spec.components){
  const bounds=validation.componentBounds[c.id];
  rows.push({component:c.id,representation:'native',source:'USGS CA_LosAngeles_1_B23; both SHA-256 source files in source-inventory.json',
    inputs:'native-surface.json + native-heights.i16 + native-flags.u8',
    expectedGeometry:bounds?JSON.stringify(bounds):'No surface assigned; unobserved architectural feature',
    evidenceClass:bounds?'SURVEY_DERIVED_GENERALIZED_OBSERVATION':'UNOBSERVED_NOT_INFERRED',
    verified:'Source integrity, repeatable extraction, finite geometry, sampler and export consistency',
    physicalValidation:'NOT_VALIDATED',limitation:'Display-zone partition is schematic. Not a measured feature boundary; seats/fixtures/roofs may be included.'});
  rows.push({component:c.id,representation:'reference',source:c.measurementIds.join(';'),
    inputs:'venue.json parameters and parameterEvidence; original model.js generator retained',expectedGeometry:c.label,
    evidenceClass:c.evidenceClass,verified:'Selected source-transcription and internal controls only',
    physicalValidation:'NOT_VALIDATED',limitation:'Assumptions '+c.assumptionIds.join(';')+'; see reference-inventory/component-traceability.csv for every reference mesh.'});
}
for(const[key,value,reason]of [
  ['stepM',1,'Engineering resampling choice; not source precision or accepted tolerance'],
  ['minTrainingReturns',3,'Engineering support threshold; no classification/physical-accuracy acceptance'],
  ['maxTriangleHeightSpreadM',2,'Engineering discontinuity filter; does not prove walls or walkability'],
  ['trainingSplit','80% native records','Every fifth record held out before filtering; correlated same survey'],
  ['heightScaleM',.01,'Encoding precision; not physical accuracy'],
  ['scanVoxelM',native.scanVoxelM.join(';'),'Engineering display subsampling; retain one actual return per voxel'],
  ['explorationMask','interior height/zone heuristic or ground-majority cells','Engineering preview constraint; no route/gradient certification'],
  ['analysisZones','observationZone()','Estimated semantic partitions used only for colors/groups'],
  ['originRotationHeight','native-surface.json frame','Provisional historical frame correspondence; no surveyed control acceptance']]){
  rows.push({component:'algorithm/'+key,representation:'native',source:key==='originRotationHeight'?'candidate-registration.json':'Engineering inference',
    inputs:'build-native-surfaces.py / native-surface.js',expectedGeometry:value,evidenceClass:'DECLARED_ENGINEERING_CHOICE',
    verified:'Reproducibility/internal implementation only',physicalValidation:'NOT_VALIDATED',limitation:reason});
}
await writeFile(new URL('component-traceability.csv',out),csv(rows,Object.keys(rows[0])));
const manifest={...spec,sourceNativeMetadata:'native-surface.json',sourceInventory:'https://github.com/watsoncsulahack/azure-la28/blob/feature/coliseum-mvp-0.3.0-evidence-overlay/analysis/coliseum-model/mvp-0.3.0/source-inventory.json',
  nativeSources:sources,observationMetadata:native,validationFiles:['validation.json','reference-validation.json','browser-validation.json'],
  nativeGLB:`coliseum-${spec.revision}.glb`,referenceGLB:`coliseum-reference-${spec.revision}.glb`,
  cadPackage:'research/coliseum-cad/observed-0.3.0',cadChecks:cad.ifcAndFreeCAD,browserChecks:browser,
  physicalAcceptance:'NOT_VALIDATED',geometryTraceability:'analysis/coliseum-model/mvp-0.3.0/component-traceability.csv'};
await writeFile(new URL('data/manifest.json',dist),JSON.stringify(manifest,null,2)+'\n');
const files=['coliseum-0.3.0.glb','coliseum-reference-0.3.0.glb','data/native-surface.json','data/venue.json','data/validation.json','data/reference-validation.json','data/browser-validation.json'];
const checksums={};for(const name of files){const data=await readFile(new URL(name,dist));checksums[name]={bytes:data.length,sha256:createHash('sha256').update(data).digest('hex')};}
await writeFile(new URL('artifact-checksums.json',out),JSON.stringify(checksums,null,2)+'\n');
console.log(JSON.stringify({sourceFiles:sources.length,traceabilityRows:rows.length,artifactChecksums:Object.keys(checksums).length}));
