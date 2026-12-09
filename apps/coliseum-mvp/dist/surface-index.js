import * as THREE from './vendor/three.module.js';

// Index actual upward-facing triangles, preserving holes and mesh visibility.
// Used for deformed geometry: no flat-surface descriptor can silently survive a fit.
export function createSurfaceIndex(meshes,{cellSize=4}={}){
  const bins=new Map(),triangles=[];const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
  for(const mesh of meshes){
    mesh.updateWorldMatrix(true,false);
    const p=mesh.geometry.attributes.position,indices=mesh.geometry.index;
    for(let k=0;k<(indices?.count??p.count);k+=3){
      const ids=[0,1,2].map(j=>indices?indices.getX(k+j):k+j);
      a.fromBufferAttribute(p,ids[0]).applyMatrix4(mesh.matrixWorld);b.fromBufferAttribute(p,ids[1]).applyMatrix4(mesh.matrixWorld);c.fromBufferAttribute(p,ids[2]).applyMatrix4(mesh.matrixWorld);
      const ux=b.x-a.x,uy=b.y-a.y,uz=b.z-a.z,vx=c.x-a.x,vy=c.y-a.y,vz=c.z-a.z;
      const ny=uz*vx-ux*vz,length=Math.hypot(uy*vz-uz*vy,ny,ux*vy-uy*vx);
      if(ny<1e-8||ny/length<.3)continue;
      const triangle={mesh,a:a.clone(),b:b.clone(),c:c.clone(),den:(b.z-c.z)*(a.x-c.x)+(c.x-b.x)*(a.z-c.z)};
      if(Math.abs(triangle.den)<1e-9)continue;
      const id=triangles.length;triangles.push(triangle);
      for(let iz=Math.floor(Math.min(a.z,b.z,c.z)/cellSize);iz<=Math.floor(Math.max(a.z,b.z,c.z)/cellSize);iz++)
        for(let ix=Math.floor(Math.min(a.x,b.x,c.x)/cellSize);ix<=Math.floor(Math.max(a.x,b.x,c.x)/cellSize);ix++){
          const key=ix+','+iz;if(!bins.has(key))bins.set(key,[]);bins.get(key).push(id);
        }
    }
  }
  return {bins,triangles,cellSize};
}

export function sampleSurfaceIndex(index,x,z,preferredY=null,{reachable=false,up=.62,down=.72}={}){
  const ids=index.bins.get(Math.floor(x/index.cellSize)+','+Math.floor(z/index.cellSize))??[];
  let best=null,score=Infinity;
  for(const id of ids){
    const {a,b,c,den,mesh}=index.triangles[id];if(!mesh.visible||!mesh.parent?.visible)continue;
    const u=((b.z-c.z)*(x-c.x)+(c.x-b.x)*(z-c.z))/den;
    const v=((c.z-a.z)*(x-c.x)+(a.x-c.x)*(z-c.z))/den,w=1-u-v;
    if(u< -1e-7||v< -1e-7||w< -1e-7)continue;
    const y=u*a.y+v*b.y+w*c.y;
    if(reachable&&(y>preferredY+up||y<preferredY-down))continue;
    const s=reachable||preferredY===null?-y:Math.abs(y-preferredY);
    if(s<score){score=s;best=y;}
  }
  return best;
}
