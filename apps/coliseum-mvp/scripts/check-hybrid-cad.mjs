import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const root=new URL('../../../',import.meta.url),base=new URL('research/coliseum-cad/hybrid-0.4.0/',root);
const m=JSON.parse(await readFile(new URL('manifest.json',base)));
assert.equal(m.physicalAcceptance,'NOT_VALIDATED');assert(m.ifcReopened&&m.freeCADReopenedAllFacetCoordinatesChecked&&m.dxfReopenedAudited);
assert.equal(m.sourceFitSHA256,createHash('sha256').update(await readFile(new URL('apps/coliseum-mvp/dist/data/hybrid-fit.json',root))).digest('hex'));
for(const[name,asset]of Object.entries(m.artifacts)){const bytes=await readFile(new URL(name,base));assert.equal(bytes.length,asset.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),asset.sha256);}
assert.equal(m.componentChecks.length,7,'Decorative seat inventory is omitted from CAD, with its identity retained in metadata');
console.log(JSON.stringify({cadArtifactHashes:true,sourceFitHash:true,reopenChecks:true,triangles:m.trianglesWithoutDecorativeSeatInstances,physicalAcceptance:m.physicalAcceptance}));
