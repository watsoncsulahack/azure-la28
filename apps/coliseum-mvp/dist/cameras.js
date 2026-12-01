import * as THREE from './vendor/three.module.js';

export function createMapCamera(){
  const camera=new THREE.OrthographicCamera(-200,200,200,-200,.1,1500);
  camera.up.set(0,0,-1);camera.position.set(0,600,0);camera.lookAt(0,0,0);
  return camera;
}

export function resizeMapCamera(camera,width,height,grounds=false){
  const aspect=width/height,spanX=grounds?555:390,spanZ=grounds?455:300;
  const halfHeight=Math.max(spanZ/2,spanX/(2*aspect));
  camera.left=-halfHeight*aspect;camera.right=halfHeight*aspect;camera.top=halfHeight;camera.bottom=-halfHeight;camera.updateProjectionMatrix();
}

export function createOrbitCamera(width=1280,height=800){
  const camera=new THREE.PerspectiveCamera(46,width/height,.2,4000);
  fitOrbitCamera(camera,width,height);return camera;
}

export function fitOrbitCamera(camera,width,height,{grounds=false,target=new THREE.Vector3(0,18,0),preserveDirection=false}={}){
  const direction=preserveDirection?camera.position.clone().sub(target).normalize():new THREE.Vector3(-1.2,.95,-1.35).normalize();
  camera.aspect=width/height;
  const vertical=THREE.MathUtils.degToRad(camera.fov),horizontal=2*Math.atan(Math.tan(vertical/2)*camera.aspect);
  const radius=grounds?330:185,distance=radius/Math.sin(Math.min(vertical,horizontal)/2)*1.08;
  camera.position.copy(target).addScaledVector(direction,distance);camera.lookAt(target);camera.updateProjectionMatrix();
  return {target:target.clone(),distance,radius};
}

export function zoomOrbitCamera(camera,target,factor,minDistance=18,maxDistance=2400){
  const direction=camera.position.clone().sub(target),distance=THREE.MathUtils.clamp(direction.length()*factor,minDistance,maxDistance);
  camera.position.copy(target).addScaledVector(direction.normalize(),distance);camera.updateMatrixWorld();
}
