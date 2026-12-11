import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {buildVenue} from '../dist/model.js';

const base=new URL('../dist/data/',import.meta.url);
const spec=JSON.parse(await readFile(new URL('venue.json',base),'utf8'));
const {seatingRows,seatingSummary}=buildVenue(spec,{mode:'reference'});
assert.match(spec.seatingPlan.chartSHA256,/^[a-f0-9]{64}$/);
assert.equal(Object.keys(seatingRows).length,105);
for(const band of seatingSummary.bowl)for(const block of band.sections){
  const rows=seatingRows[block.id];
  assert.equal(rows.length,block.renderedRows);
  assert.deepEqual(rows.map(r=>r.row),Array.from({length:block.rowRange[1]-block.rowRange[0]+1},(_,i)=>i+block.rowRange[0]));
  for(const [i,row] of rows.entries()){
    const [front,center,back]=row.depth;
    assert(front<center&&center<back&&row.runs.every(([a,b])=>a<b));
    if(i>0)assert.equal(front,rows[i-1].depth[2]);
  }
}
const layout={modelVersion:spec.viewerVersion,chartSHA256:spec.seatingPlan.chartSHA256,
  frame:'model-east-up-south-metres',scope:'Estimated bowl seat runs on the fitted 2D section plan. Depth is normalized from first to last tread of the numbered section. Not a survey.',sections:seatingRows};
// Keep one line per section, making the model-to-map artifact diffable.
const entries=Object.entries(layout.sections).map(([id,rows])=>`    ${JSON.stringify(id)}: ${JSON.stringify(rows)}`).join(',\n');
delete layout.sections;
const content=JSON.stringify(layout,null,2).trimEnd().slice(0,-2)+`,\n  "sections": {\n${entries}\n  }\n}\n`;
await writeFile(new URL('seating-rows.json',base),content);
console.log(`Exported ${Object.values(seatingRows).flat().length} actual model rows in ${Object.keys(seatingRows).length} sections.`);
