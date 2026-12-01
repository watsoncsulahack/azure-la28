import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import * as THREE from '../dist/vendor/three.module.js';
import {GLTFLoader} from '../dist/vendor/GLTFLoader.js';
import {buildVenue} from '../dist/model.js';
import {readNativeData} from './native-data.mjs';
const base=new URL('../../../research/coliseum-cad/observed-0.3.0/',import.meta.url);
const manifest=JSON.parse(await readFile(new URL('manifest.json',base)));
for(const[name,asset]of Object.entries(manifest.artifacts)){
  const file=await readFile(new URL(name,base));assert.equal(file.length,asset.bytes);assert.equal(createHash('sha256').update(file).digest('hex'),asset.sha256);
}
const native=await readNativeData(),spec=JSON.parse(await readFile(new URL('../dist/data/venue.json',import.meta.url)));
const metadataBytes=await readFile(new URL('../dist/data/native-surface.json',import.meta.url));
assert.equal(createHash('sha256').update(metadataBytes).digest('hex'),manifest.sourceMetadataSHA256);
const expected=buildVenue(spec,{mode:'native',nativeData:native});
const bytes=await readFile(new URL('coliseum-observed-0.3.0.glb',base));
const gltf=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
gltf.scene.updateMatrixWorld(true);
const mesh=gltf.scene.getObjectByName('native-visible-surface');
assert.equal(mesh.userData.componentId,'native-visible-surface');
assert.equal(mesh.userData.sourceFreeCADSHA256,manifest.artifacts['coliseum-observed-0.3.0.FCStd'].sha256);
assert.deepEqual(mesh.userData.threejsToNative,native.metadata.frame.threejs_to_utm_matrix_row_major);
const triangles=mesh.geometry.index.count/3;assert.equal(triangles,expected.triangleCount);
const a=new THREE.Box3().setFromObject(mesh),b=new THREE.Box3().setFromObject(expected.root);
assert(a.min.distanceTo(b.min)<.0001&&a.max.distanceTo(b.max)<.0001,'CAD mm to GLB metre/Y-up roundtrip must retain source extents');
const report={artifactChecksums:true,sourceMetadataChecksum:true,cadGLBReimport:true,nativeFrameRetained:true,
  fullResolutionTriangleCount:triangles,cadToGLBMetreScaleAndAxisMapping:true,freeCADFacetCoordinatesChecked:manifest.ifcAndFreeCAD.allReopenedFacetCoordinatesChecked,
  ifcAndFreeCADReopenChecks:manifest.ifcAndFreeCAD.reopenChecks,dxfReopenAudit:manifest.dxf.reopenAudit,
  dxfSimplificationM:manifest.dxf.lodDifferenceAgainst1mGrid,physicalAcceptance:'NOT_VALIDATED'};
await writeFile(new URL('cad-validation.json',base),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
