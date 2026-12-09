import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import * as THREE from '../dist/vendor/three.module.js';
import {buildVenue} from '../dist/model.js';
import {readNativeData} from './native-data.mjs';
const spec=JSON.parse(await readFile(new URL('../dist/data/venue.json',import.meta.url)));
const hybridFit=JSON.parse(await readFile(new URL('../dist/data/hybrid-fit.json',import.meta.url)));
const seatingReference=JSON.parse(await readFile(new URL('../dist/data/seating-reference.json',import.meta.url)));
const nativeData=await readNativeData();
let seatsChecked=0,rowsChecked=0,seatingSummary;
for(const mode of ['reference','hybrid']){
 const model=buildVenue(spec,{mode,hybridFit,nativeData}),step=spec.parameters.rimHeight/spec.rowConstruction.rows;
 for(const terrace of model.components.bowl.children.filter(m=>m.name.startsWith('terrace-'))){
  const row=Number(terrace.name.slice(8)),g=terrace.geometry,p=g.attributes.position,n=g.attributes.normal;
  for(let i=0;i<p.count;i++)if(n.getY(i)>.9)assert(Math.abs(p.getY(i)-row*step)<.00001,'Concrete treads must remain level around every row');
  rowsChecked++;
 }
 const backs=model.components.seats.getObjectByName('instanced-seat-backs'),pans=model.components.seats.getObjectByName('instanced-seat-pans');
 const summary=model.seatingSummary;
 if(seatingSummary)assert.deepEqual(summary,seatingSummary,'Architectural modes share one seating layout');
 seatingSummary=summary;
 assert.equal(summary.permanentSeatCount,76119);
 assert.equal(summary.renderedSeats,backs.count);
 assert.equal(summary.renderedSeats,pans.count);
 assert.equal(summary.bowl.reduce((sum,band)=>sum+band.renderedSeats,0),summary.bowlSeatCount);
 assert.equal(summary.club.renderedSeats,summary.renderedSeats-summary.bowlSeatCount);
 assert.equal(summary.club.sections.length,12);
 assert.equal(summary.club.renderedSeats,summary.club.publishedSeats);
 for(const [i,band]of summary.bowl.entries()){
  assert.deepEqual(band.sections.map(section=>section.id),spec.seatingPlan.bowlBands[i].blocks.map(([id])=>id));
  const {sectionIds,additionalFootballMapSectionIds}=seatingReference.bowlLevels[i];
  assert.deepEqual(band.sections.map(({id})=>id).sort(),[...sectionIds,...additionalFootballMapSectionIds].sort());
  assert(band.sections.every(section=>section.renderedSeats>0));
  for(const section of band.sections){
   assert.deepEqual(section.rowRange,spec.seatingPlan.sectionRows[section.id]);
   // The modeled Peristyle wing takes up the space available for row 14 of 300A.
   const clippedRows=Number(section.id==='300A');
   assert.equal(section.renderedRows,section.rowRange[1]-section.rowRange[0]+1-clippedRows,section.id+' rendered row count');
  }
 }
 const bm=new THREE.Matrix4(),pm=new THREE.Matrix4(),b=new THREE.Vector3(),p=new THREE.Vector3();
 for(let i=0;i<backs.count;i++){
  backs.getMatrixAt(i,bm);pans.getMatrixAt(i,pm);b.setFromMatrixPosition(bm);p.setFromMatrixPosition(pm);
  const inward=new THREE.Vector3(-b.x,0,-b.z).normalize(),forward=p.clone().sub(b);forward.y=0;
  assert(forward.normalize().dot(inward)>.75,'Every seat pan must extend toward the field from its backrest');
  const up=new THREE.Vector3(0,1,0).transformDirection(bm);assert(up.y>.99,'Backrests must be upright');
  const panUp=new THREE.Vector3(0,1,0).transformDirection(pm);assert(panUp.y>.99999,'Seat pans must be horizontal');
  if(i<summary.bowlSeatCount){
   const row=Math.round((p.y-.41)/step);
   assert(Math.abs(p.y-row*step-.41)<.00001,'Bowl seats must sit at a consistent height above each tread');
   assert(spec.seatingPlan.bowlBands.some(({rows:[start,end]})=>row>start&&row<=end),'Cross aisles must remain clear');
   assert([19,20].some(inches=>Math.abs(Math.hypot(pm.elements[0],pm.elements[2])*.45-inches*.0254)<.00001),'Bowl seats use the sourced width classes');
  }else{
   const tread=model.components.tower.children.find(n=>n.name.startsWith('club-seating-tread-')&&Math.abs(p.z+.05-n.position.z+.17)<.61&&Math.abs(p.y-.41-n.position.y-.17)<.0001);
   assert(tread,'Every club seat sits with its row above a terrace tread');
   assert(Math.abs(Math.hypot(pm.elements[0],pm.elements[2])*.45-.5334)<.00001);
  }
  seatsChecked++;
 }
 const field=model.components.field,children=field.children;
 assert.equal(children.filter(n=>n.name.startsWith('yard-line-')).length,21);
 assert.equal(children.filter(n=>n.name.startsWith('hash-')).length,160);
 assert.equal(children.filter(n=>n.name.startsWith('sideline-tick-')).length,160);
 assert.equal(children.filter(n=>n.name.startsWith('end-line-')).length,2);
 // Marking XY plan and orientation are invariant when hybrid field Y is fitted.
 const hash=field.getObjectByName('hash-1-1');assert(Math.abs(hash.position.z-12.192)<1e-8,'NCAA hashes must sit 40 feet from each sideline');
 const tick=field.getObjectByName('sideline-tick-1-1');assert(Math.abs(tick.geometry.parameters.depth-.6096)<1e-8);
 const centers=children.filter(n=>n.name.startsWith('yard-line-')).map(n=>n.position.x).sort((a,b)=>a-b);
 for(let i=1;i<centers.length;i++)assert(Math.abs(centers[i]-centers[i-1]-4.572)<1e-8);
 assert(field.getObjectByName('yard-number-50-1-0-a'));
}
const report={viewerVersion:spec.viewerVersion,rowsChecked,seatsChecked,seatingSummary,checks:{levelConcreteRows:true,constantRowRise:true,footballMapSections:true,clearCrossAisles:true,clubSeatsOnTreads:true,fieldFacingUprightSeats:true,horizontalSeatPans:true,consistentSeatMountHeight:true,fiveYardLines:true,oneYardSidelineTicks:true,collegeHashSpacing:true,yardNumerals:true}};
await writeFile(new URL('../dist/data/stadium-details-validation.json',import.meta.url),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
