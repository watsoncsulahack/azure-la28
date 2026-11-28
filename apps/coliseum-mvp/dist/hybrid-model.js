import * as THREE from './vendor/three.module.js';
import {buildObservedVenue} from './native-surface.js?v=0.4.0';
import {createSurfaceIndex} from './surface-index.js?v=0.4.0';

const clamp=THREE.MathUtils.clamp,lerp=THREE.MathUtils.lerp;
export function bowlCoordinates(x,z,p){
  let lo=-.45,hi=1.5;
  for(let i=0;i<26;i++){
    const t=(lo+hi)/2,rx=lerp(p.innerBowlLength/2,p.bowlLength/2-3.8,t),rz=lerp(p.innerBowlWidth/2,p.bowlWidth/2-3.8,t);
    if((x/rx)**2+(z/rz)**2>1)lo=t;else hi=t;
  }
  const t=(lo+hi)/2,rx=lerp(p.innerBowlLength/2,p.bowlLength/2-3.8,t),rz=lerp(p.innerBowlWidth/2,p.bowlWidth/2-3.8,t);
  return {t,angle:(Math.atan2(z/rz,x/rx)*180/Math.PI+360)%360};
}
export function fitWeight(fit,angle){
  const [lo,hi]=fit.config.pilotDegrees,b=fit.config.boundaryBlendDegrees;
  const s=clamp(Math.min((angle-lo)/b,(hi-angle)/b),0,1);return s*s*(3-2*s);
}
export function profileHeight(fit,angle,t){
  t=clamp(t,...fit.config.profileEvaluationRange);
  const profiles=fit.profiles,step=fit.config.profileStationStepDegrees;
  const u=clamp((angle-profiles[0].angleDegrees)/step,0,profiles.length-1),i=Math.min(profiles.length-2,Math.floor(u)),f=u-i;
  const value=c=>c.reduce((sum,v,k)=>sum+v*t**k,0);
  return lerp(value(profiles[i].coefficients),value(profiles[i+1].coefficients),f);
}
export function fieldHeight(fit,x,z){const[a,b,c]=fit.fieldPlane.coefficientsAX_BZ_C;return a*x+b*z+c;}

function transformY(mesh,fn){
  mesh.updateWorldMatrix(true,false);const inverse=mesh.matrixWorld.clone().invert(),p=mesh.geometry.attributes.position,v=new THREE.Vector3();
  for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld);v.y=fn(v.x,v.y,v.z);v.applyMatrix4(inverse);p.setXYZ(i,v.x,v.y,v.z);}
  p.needsUpdate=true;mesh.geometry.computeVertexNormals();mesh.geometry.computeBoundingBox();mesh.geometry.computeBoundingSphere();
}

export function buildHybridVenue(spec,fit,nativeData,{includeScan=false,referenceModel}={}){
  if(!fit||!nativeData||!referenceModel)throw Error('Hybrid fit, native observations and reference model are required');
  const model=referenceModel,p=spec.parameters,step=p.rimHeight/p.visualRows;
  const materials=new Map();let fittedMeshes=0,movedInstances=0;
  function evidence(mesh,kind,{mixed=false}={}){
    mesh.userData={...mesh.userData,evidenceClass:kind,physicalAcceptance:'NOT_VALIDATED'};
    const originals=Array.isArray(mesh.material)?mesh.material:[mesh.material];
    const gold=new THREE.MeshStandardMaterial({color:'#c49442',roughness:.9,side:THREE.DoubleSide});
    const blue=new THREE.MeshStandardMaterial({color:'#367fa8',roughness:.9,side:THREE.DoubleSide});
    const green=new THREE.MeshStandardMaterial({color:'#53866e',roughness:.9,side:THREE.DoubleSide});
    if(mixed){
      // Fitted top faces and inferred risers remain distinct in evidence view.
      const geom=mesh.geometry,n=geom.attributes.normal,pos=geom.attributes.position,top=[],inferred=[];
      mesh.updateWorldMatrix(true,false);const centre=new THREE.Vector3();
      for(let i=0;i<n.count;i+=3){
        centre.set(0,0,0);for(let j=0;j<3;j++)centre.add(new THREE.Vector3().fromBufferAttribute(pos,i+j));centre.multiplyScalar(1/3).applyMatrix4(mesh.matrixWorld);
        const {angle}=bowlCoordinates(centre.x,centre.z,p);
        const excluded=fit.config.trainingExclusions.some(ex=>{const[x0,z0,x1,z1]=ex.boundsXZ;return centre.x>=x0&&centre.x<=x1&&centre.z>=z0&&centre.z<=z1;});
        const destination=n.getY(i)>.3&&fitWeight(fit,angle)>.9999&&!excluded?top:inferred;destination.push(i,i+1,i+2);
      }
      // Two contiguous material ranges avoid thousands of per-face draw calls.
      const order=inferred.concat(top);
      for(const[name,attribute]of Object.entries(geom.attributes)){
        const array=new attribute.array.constructor(attribute.array.length);
        for(let i=0;i<order.length;i++)for(let j=0;j<attribute.itemSize;j++)array[i*attribute.itemSize+j]=attribute.array[order[i]*attribute.itemSize+j];
        geom.setAttribute(name,new THREE.BufferAttribute(array,attribute.itemSize));
      }
      geom.clearGroups();if(inferred.length)geom.addGroup(0,inferred.length,0);if(top.length)geom.addGroup(inferred.length,top.length,1);
      const original=originals[0];materials.set(mesh,{normal:[original,original],evidence:[gold,blue]});mesh.material=[original,original];
    }else materials.set(mesh,{normal:mesh.material,evidence:kind==='OBSERVED_NATIVE_SURFACE'?green:kind.startsWith('SCAN_FIT')?blue:gold});
  }
  for(const group of Object.values(model.components))group.traverse(o=>{if(o.isMesh)evidence(o,'REFERENCE_ESTIMATE_OR_DOCUMENTARY_CONTROL');});
  const omitted=[];
  const remove=mesh=>{if(!mesh)return;omitted.push(mesh.name);mesh.removeFromParent();model.walkables=model.walkables.filter(m=>m!==mesh);};
  // Native ground replaces the old flat surrounding park/drive/path hypotheses.
  for(const name of ['park-ground','north-context-drive','south-context-drive','east-context-drive','west-context-drive'])remove(model.components.context.getObjectByName(name));
  for(const name of ['outer-grounds-loop','east-approach-plaza','north-approach-path','south-approach-path','west-approach-path','exterior-stairs-2','exterior-stairs-3'])remove(model.components.circulation.getObjectByName(name));
  const rowTop=(x,z,t,old)=>{const{angle}=bowlCoordinates(x,z,p);return lerp(old,profileHeight(fit,angle,t),fitWeight(fit,angle));};
  for(const mesh of model.components.bowl.children){
    const match=/^terrace-(\d+)$/.exec(mesh.name);
    if(match){
      const row=Number(match[1]),t=row/p.visualRows,old=row*step;
      transformY(mesh,(x,y,z)=>{
        const{angle}=bowlCoordinates(x,z,p),weight=fitWeight(fit,angle);
        const top=profileHeight(fit,angle,t),prev=profileHeight(fit,angle,t-1/p.visualRows);
        return lerp(y,top+(y-old)*(Math.max(.02,top-prev)+.05)/(step+.05),weight);
      });fittedMeshes++;evidence(mesh,'SCAN_FIT_TOP_WITH_INFERRED_BANDS',{mixed:true});
    }else if(mesh.name==='rim-coping'){
      transformY(mesh,(x,y,z)=>{const{angle,t}=bowlCoordinates(x,z,p);return y+fitWeight(fit,angle)*(profileHeight(fit,angle,t)-p.rimHeight);});
      evidence(mesh,'SCAN_FIT_TOP_WITH_INFERRED_COPING',{mixed:true});fittedMeshes++;
    }
  }
  // Source-reported football dimensions are retained; field markings remain a
  // reference configuration laid on the fitted visible field plane.
  model.components.field.traverse(mesh=>{if(mesh.isMesh){transformY(mesh,(x,y,z)=>y+fieldHeight(fit,x,z));evidence(mesh,mesh.name==='field-envelope'?'SCAN_FIT_VISIBLE_FIELD_PLANE':'REFERENCE_FOOTBALL_CONFIGURATION');}});
  const apron=model.components.circulation.getObjectByName('field-service-apron');
  transformY(apron,(x,y,z)=>{
    const {angle}=bowlCoordinates(x,z,p),ri=Math.hypot(x/(p.innerBowlLength/2),z/(p.innerBowlWidth/2)),rf=Math.hypot(x/(p.fieldLength/2),z/(p.fieldWidth/2));
    const u=clamp((rf-1)/Math.max(1e-6,rf-ri),0,1),base=fieldHeight(fit,x,z);
    return y+base+fitWeight(fit,angle)*u*(profileHeight(fit,angle,0)-base);
  });evidence(apron,'INFERRED_FIELD_TO_BOWL_TRANSITION');
  const aisles=model.components.circulation.getObjectByName('bowl-exploration-aisles');
  transformY(aisles,(x,y,z)=>{const row=Math.round((y-.015)/step);return rowTop(x,z,row/p.visualRows,row*step)+(y-row*step);});
  evidence(aisles,'INFERRED_AISLES_FOLLOWING_FITTED_ENVELOPE');
  const streetRing=model.components.circulation.getObjectByName('street-reference-walk');
  transformY(streetRing,(x,y,z)=>rowTop(x,z,p.streetHeight/p.rimHeight,p.streetHeight)+(y-p.streetHeight));
  const shell=model.components.context.getObjectByName('bowl-exterior-shell');
  transformY(shell,(x,y,z)=>{const{angle,t}=bowlCoordinates(x,z,p),top=p.rimHeight-1.1;return y+fitWeight(fit,angle)*clamp((y-p.streetHeight)/(top-p.streetHeight),0,1)*(profileHeight(fit,angle,t)-1.1-top);});
  evidence(shell,'INFERRED_SHELL_FOLLOWING_FITTED_TOP');
  for(const mesh of model.components.context.children.filter(m=>m.name.startsWith('perimeter-pier-'))){
    transformY(mesh,(x,y,z)=>{const{angle,t}=bowlCoordinates(x,z,p);return y+fitWeight(fit,angle)*clamp((y-p.streetHeight)/(p.rimHeight-2-p.streetHeight),0,1)*(profileHeight(fit,angle,t)-p.rimHeight);});
  }
  for(const mesh of model.components.seats.children){
    const matrix=new THREE.Matrix4(),pos=new THREE.Vector3(),rotation=new THREE.Quaternion(),scale=new THREE.Vector3(),offset=mesh.name.includes('backs')?.31:.11;
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix);matrix.decompose(pos,rotation,scale);const old=pos.y-offset,row=Math.round(old/step);
      const next=rowTop(pos.x,pos.z,row/p.visualRows,row*step)+offset;if(Math.abs(next-pos.y)>.001)movedInstances++;
      pos.y=next;matrix.compose(pos,rotation,scale);mesh.setMatrixAt(i,matrix);
    }
    mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingBox();mesh.computeBoundingSphere();evidence(mesh,'ESTIMATED_SEAT_INSTANCES_ON_FITTED_ENVELOPE');
  }
  const observed=buildObservedVenue(spec,nativeData,{includeScan,surfaceFilter:ids=>ids.every(i=>{
    const g=nativeData.metadata.grid,x=g.minX+i%g.nx*g.stepM,z=g.minZ+Math.floor(i/g.nx)*g.stepM;
    return (nativeData.flags[i]&3)===3&&(x/(p.bowlLength/2+2))**2+(z/(p.bowlWidth/2+2))**2>1;
  })});
  for(const mesh of [...observed.components.context.children]){mesh.removeFromParent();mesh.name='hybrid-observed-ground';model.components.context.add(mesh);model.walkables.push(mesh);evidence(mesh,'OBSERVED_NATIVE_SURFACE');}
  if(observed.scan){observed.scan.removeFromParent();model.root.add(observed.scan);model.scan=observed.scan;}
  model.root.userData={...model.root.userData,revision:spec.revision,generatorVersion:'0.4.0',representation:'experimental-hybrid',registrationStatus:'PROVISIONAL',
    threejsToNative:fit.sourceFrame.threejs_to_utm_matrix_row_major,sourceHashes:fit.sourceHashes,fitConfigSHA256:fit.configSHA256,
    limitations:fit.limitations,omittedReferenceConnectors:omitted};
  for(const [id,group]of Object.entries(model.components))group.userData={...group.userData,hybridScope:id==='bowl'?'Fitted vertical envelope with inferred schematic bands':'Mixed evidence; inspect child evidenceClass properties'};
  model.root.updateMatrixWorld(true);model.surfaceIndex=createSurfaceIndex(model.walkables);
  model.navigationWalkables=model.walkables;model.navigationSurfaces=[];model.hybridFit=fit;model.representation='hybrid';model.evidenceMaterials=materials;
  model.hybridChanges={fittedMeshes,movedSeatParts:movedInstances,observedGroundTriangles:observed.triangleCount,omittedReferenceConnectors:omitted};
  return model;
}

export function setEvidenceColors(model,visible){
  for(const[mesh,options]of model.evidenceMaterials??[])mesh.material=visible?options.evidence:options.normal;
}

export function checkHybridVenue(model){
  const bounds=Object.fromEntries(Object.entries(model.components).map(([id,c])=>{const b=new THREE.Box3().setFromObject(c);return[id,b.isEmpty()?null:{min:b.min.toArray(),max:b.max.toArray()}];}));
  return {revision:model.spec.revision,generatorVersion:'0.4.0',representation:'experimental-hybrid',scope:model.hybridFit.config.scope,
    physicalAcceptance:{status:'NOT_VALIDATED',targetStatus:'provisional engineering target',requirementId:'SR-3D-10',featureTolerancesApproved:false},
    independentPhysicalChecks:0,targetPhysicalToleranceM:model.spec.targetPhysicalToleranceM,
    changes:model.hybridChanges,componentBounds:bounds,registration:model.hybridFit.coordinateRegistration,
    checks:[{id:'fitted-reference-bowl-bands',actual:model.hybridChanges.fittedMeshes,expected:81,pass:model.hybridChanges.fittedMeshes===81}],
    limitations:model.hybridFit.limitations};
}
