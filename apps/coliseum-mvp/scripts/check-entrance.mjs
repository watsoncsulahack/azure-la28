import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import * as THREE from '../dist/vendor/three.module.js';
import {buildVenue} from '../dist/model.js';
import {arcadeX,entranceLayout,terraceX,aisleZ,wingSeatLimit} from '../dist/entrance.js';
import {findSurface,moveAgent} from '../dist/navigation.js';
import {readNativeData} from './native-data.mjs';

const spec=JSON.parse(await readFile(new URL('../dist/data/venue.json',import.meta.url)));
const hybridFit=JSON.parse(await readFile(new URL('../dist/data/hybrid-fit.json',import.meta.url))),nativeData=await readNativeData();
const l=entranceLayout(spec),results={};let samples=0;
for(const mode of ['reference','hybrid']){
  const model=buildVenue(spec,{mode,hybridFit,nativeData}),entrance=model.components.peristyle;
  const surfaces=model.walkables.filter(m=>m.parent?.name==='entrance-stair-flights');
  function rayHeight(x,z){
    const r=new THREE.Raycaster(new THREE.Vector3(x,100,z),new THREE.Vector3(0,-1,0));
    return r.intersectObjects(surfaces,false).find(h=>h.face.normal.y>.9)?.point.y;
  }
  // Rendered treads and the navigation solver must agree in every aisle, in
  // both directions, including points beside rather than on the centreline.
  for(let step=0;step<l.stairSteps;step++)for(const aisle of [-2,-1,0,1,2]){
    const t=(step+.43)/l.stairSteps,z=aisleZ(l,t,aisle)+.25,x=terraceX(l,t,z);
    const expected=(step+1)/l.stairSteps*l.streetHeight,actual=rayHeight(x,z);
    assert(actual!==undefined&&Math.abs(actual-expected)<.00002,'Rendered stair treads have the intended rise');
    assert(Math.abs(findSurface(model,x,z,expected)-actual)<.025,'Navigation follows the visible steps');samples++;
  }
  // Terrace banks have their own coarse row rhythm; rail aisles must not
  // become ramps or duplicate geometry on top of the bank treads.
  for(let row=0;row<l.terraceRows;row++){
    const t=(row+.4)/l.terraceRows,z=(l.centralStairWidth/2+aisleZ(l,t,1)-l.sideStairWidth/2)/2;
    const expected=(row+1)*l.streetHeight/l.terraceRows;
    assert(Math.abs(rayHeight(terraceX(l,t,z),z)-expected)<.00002);
  }
  const stair=entrance.getObjectByName('east-field-to-plaza-stairs');
  const frontRay=new THREE.Raycaster(new THREE.Vector3(terraceX(l,.5,0)-.1,l.streetHeight*(.5+.5/l.stairSteps),0),new THREE.Vector3(1,0,0),0,1);
  assert(frontRay.intersectObject(stair,false).length>0,'Stair risers must face the approaching viewer');
  const position=stair.geometry.attributes.position,normal=stair.geometry.attributes.normal;
  for(let i=0;i<position.count;i++){
    assert(Number.isFinite(position.getY(i)));
    assert(Math.abs(normal.getY(i))>.999||Math.abs(normal.getY(i))<.00001,'Stairs have horizontal treads and upright risers');
  }
  const visitor=new THREE.Vector3(l.topX-l.terraceRun+.1,0,0);
  visitor.y=findSurface(model,visitor.x,visitor.z,0);
  const travelSteps=Math.ceil((l.wallX+8-visitor.x)/.12);
  for(let i=0;i<travelSteps;i++)moveAgent(model,visitor,.12,0);
  assert(visitor.x>l.wallX+5,'Central stairs, landing and open gate connect without collision');
  assert(Math.abs(visitor.y-l.streetHeight)<.03);
  for(let i=0;i<travelSteps;i++)moveAgent(model,visitor,-.12,0);
  assert(visitor.x<l.topX-l.terraceRun+.5,'Descending the central stair must remain possible');
  const face=entrance.getObjectByName('entrance-inscription-and-rings');face.updateWorldMatrix(true,true);
  const normalWorld=new THREE.Vector3(0,0,1).transformDirection(face.matrixWorld);
  assert(normalWorld.x>.999,'Inscription must face the exterior, not the field');
  for(const [name,text]of [['los-angeles','LOS ANGELES'],['memorial','MEMORIAL'],['coliseum','COLISEUM']]){
    const lettering=entrance.getObjectByName('entrance-lettering-'+name);
    assert.equal(lettering.userData.text,text);
    const bounds=new THREE.Box3().setFromObject(lettering);
    assert(bounds.min.y>l.streetHeight+l.centralOpeningHeight,'Letters must clear the arch opening');
    assert(bounds.max.z-bounds.min.z<l.centralBayWidth-1,'Letters must fit on the central facade');
    assert(bounds.min.x>l.wallX+l.depth/2,'Letters must stand proud of the outer wall');
  }
  assert.equal(entrance.getObjectByName('entrance-olympic-rings').children.length,5);
  const gate=entrance.getObjectByName('arch-gate-08');
  gate.updateWorldMatrix(true,true);
  const ray=new THREE.Raycaster(new THREE.Vector3(l.wallX+12,l.streetHeight+1,0),new THREE.Vector3(-1,0,0),0,24);
  assert.equal(ray.intersectObject(gate,true).length,0,'Open gate leaves must leave an actual visible passage');
  const arches=entrance.children.filter(o=>/^arch-\d+$/.test(o.name));
  assert.equal(arches.length,15);
  for(const arch of arches){
    const openingRay=new THREE.Raycaster(new THREE.Vector3(arch.position.x+9,l.streetHeight+1,arch.position.z),new THREE.Vector3(-1,0,0),0,18);
    assert.equal(openingRay.intersectObject(arch).length,0,'The arch masonry leaves a true opening through the wall');
  }
  for(const [side,sign] of [['north',-1],['south',1]]){
    const wing=entrance.getObjectByName(`peristyle-${side}-wing`);
    const rimPoint=l.wingStations.at(-1);
    const wall=wing.getObjectByName(`peristyle-${side}-wall-6`);
    const bounds=new THREE.Box3().setFromObject(wall);
    assert(bounds.containsPoint(new THREE.Vector3(rimPoint.x,spec.parameters.rimHeight-.01,sign*rimPoint.z)),'End wall reaches the rim at last-row height');
    const firstWall=new THREE.Box3().setFromObject(wing.getObjectByName(`peristyle-${side}-wall-1`));
    assert(firstWall.containsPoint(new THREE.Vector3(arcadeX(l,l.halfSpan),l.streetHeight+5,sign*l.halfSpan)),'End wall joins the outermost arch');
    assert(wing.getObjectByName(`peristyle-${side}-office`));
  }
  const backs=model.components.seats.getObjectByName('instanced-seat-backs'),matrix=new THREE.Matrix4(),v=new THREE.Vector3();
  for(let i=0;i<backs.count;i++){
    backs.getMatrixAt(i,matrix);v.setFromMatrixPosition(matrix);
    const t=(v.x-l.topX+l.curve*v.z*v.z+l.terraceRun)/l.terraceRun;
    if(t>=0&&t<=1)assert(Math.abs(v.z)>THREE.MathUtils.lerp(l.lowerHalfWidth,l.halfSpan,t),'Seats cannot occupy the new stair assembly');
    const limit=wingSeatLimit(l,v.z);
    if(limit!==null)assert(v.x<=limit+.00002,'Seat centers must clear the new wall returns');
  }
  for(const n of ['entrance-handrails','entrance-gates','entrance-flags','entrance-landings'])assert(entrance.getObjectByName(n));
  entrance.traverse(o=>{if(o.isMesh){assert.notEqual(o.userData.syntheticImagePixelsUsed,true);assert.equal(o.userData.physicalAcceptance,'NOT_VALIDATED');}});
  results[mode]={meshNavigationAgreement:true,constantRisers:true,connectedOpenCentralPassage:true,openArchMasonry:true,wingsConnectArcadeAndRim:true,exteriorLettering:true,letteringClearsArch:true,fiveOlympicRings:true,noSeatsInStairs:true,syntheticPixelsExcluded:true};
}
const report={viewerVersion:spec.viewerVersion,sourceImageIds:spec.entranceRefinement.sourceImageIds,geometrySamples:samples,results,physicalAccuracy:'NOT_VALIDATED',scope:'Node geometry and navigation checks'};
await writeFile(new URL('../dist/data/entrance-validation.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
