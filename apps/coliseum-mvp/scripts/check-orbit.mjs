import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import * as THREE from '../dist/vendor/three.module.js';
import {OrbitControls} from '../dist/vendor/OrbitControls.js';
import {createOrbitCamera,fitOrbitCamera,zoomOrbitCamera,createMapCamera} from '../dist/cameras.js';
class Element extends EventTarget{
 constructor(width=1280,height=800){super();this.clientWidth=width;this.clientHeight=height;this.style={};this.document=new EventTarget();}
 getRootNode(){return this.document;}setPointerCapture(){}releasePointerCapture(){}
 getBoundingClientRect(){return {left:0,top:0,width:this.clientWidth,height:this.clientHeight};}
 emit(type,properties){const e=new Event(type,{cancelable:true});Object.assign(e,{pointerId:1,pointerType:'mouse',button:0,clientX:300,clientY:300,pageX:300,pageY:300,ctrlKey:false,shiftKey:false,metaKey:false,...properties});this.dispatchEvent(e);}
}
const results={};
for(const[w,h]of [[1440,900],[390,844],[844,390]]){
 const camera=createOrbitCamera(w,h);assert(camera.isPerspectiveCamera);
 camera.updateMatrixWorld();
 for(const x of [-158,158])for(const y of [0,55])for(const z of [-113,113]){
  const projected=new THREE.Vector3(x,y,z).project(camera);assert(Math.abs(projected.x)<1&&Math.abs(projected.y)<1&&Math.abs(projected.z)<1,'Stadium must fit the orbit view');
 }
 const low=new THREE.Vector3(70,0,0).project(camera),high=new THREE.Vector3(70,40,0).project(camera);
 assert(low.distanceTo(high)>.02,'Perspective orbit must show stadium height');
 const map=createMapCamera();assert(map.isOrthographicCamera);
 const old=camera.position.clone(),target=new THREE.Vector3(0,18,0);zoomOrbitCamera(camera,target,.7);assert(camera.position.distanceTo(target)<old.distanceTo(target));
 fitOrbitCamera(camera,w,h);assert(camera.position.distanceTo(old)<1e-7,'Reset restores the fitted view');
}
results.perspectiveFramingPortraitLandscapeAndDesktop=true;results.overheadMapRemainsOrthographic=true;
const element=new Element(),camera=createOrbitCamera(),controls=new OrbitControls(camera,element);controls.target.set(0,18,0);controls.update();
const start=camera.position.clone();element.emit('pointerdown',{});element.emit('pointermove',{clientX:390,clientY:340});element.emit('pointerup',{});
assert(camera.position.distanceTo(start)>20,'Mouse drag rotates the real OrbitControls camera');
const beforeZoom=camera.position.distanceTo(controls.target);element.emit('wheel',{deltaY:-120,deltaMode:0});assert(camera.position.distanceTo(controls.target)<beforeZoom);
const beforePan=controls.target.clone();element.emit('pointerdown',{button:2});element.emit('pointermove',{button:2,clientX:340,clientY:320});element.emit('pointerup',{button:2});assert(controls.target.distanceTo(beforePan)>1);
results.mouseRotateWheelZoomAndPan=true;
const beforeTouch=camera.position.clone();element.emit('pointerdown',{pointerType:'touch',pointerId:10,pageX:240,pageY:300});element.emit('pointermove',{pointerType:'touch',pointerId:10,pageX:300,pageY:340});element.emit('pointerup',{pointerType:'touch',pointerId:10});assert(camera.position.distanceTo(beforeTouch)>10);
const pinchDistance=camera.position.distanceTo(controls.target),pinchTarget=controls.target.clone();
element.emit('pointerdown',{pointerType:'touch',pointerId:11,pageX:200,pageY:300});element.emit('pointerdown',{pointerType:'touch',pointerId:12,pageX:300,pageY:300});
element.emit('pointermove',{pointerType:'touch',pointerId:12,pageX:390,pageY:320});
element.emit('pointerup',{pointerType:'touch',pointerId:12});element.emit('pointerup',{pointerType:'touch',pointerId:11});
assert(Math.abs(camera.position.distanceTo(controls.target)-pinchDistance)>10);assert(controls.target.distanceTo(pinchTarget)>1);
results.oneFingerRotateTwoFingerPinchPanAndRelease=true;
controls.enabled=false;const disabled=camera.position.clone();element.emit('pointerdown',{});element.emit('pointermove',{clientX:600,clientY:600});element.emit('pointerup',{});element.emit('wheel',{deltaY:-500,deltaMode:0});assert(camera.position.distanceTo(disabled)<1e-9);results.disabledControlsDoNotMoveCamera=true;
controls.dispose();
const html=await readFile(new URL('../dist/index.html',import.meta.url),'utf8');
for(const mode of ['orbit','first','map'])assert.equal((html.match(new RegExp(`<button data-mode="${mode}"`,'g'))??[]).length,1,'All three view controls must be present once');
assert(html.includes('<option value="hybrid">'));results.threeViewButtonsAndHybridChoicePresent=true;
const report={revision:'0.4.0',scope:'Node tests of actual Three.js cameras and OrbitControls using synthetic DOM pointer/wheel events. Browser rendering/layout and physical devices not verified.',checks:results,passed:true};
await writeFile(new URL('../dist/data/orbit-validation.json',import.meta.url),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
