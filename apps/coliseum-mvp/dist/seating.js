const radians=Math.PI/180;
const interpolate=(a,b,t)=>a+(b-a)*t;
const aisleHalfWidth=.68;

export function prepareSeating(plan) {
  const wide=plan.seatWidthInches['20'];
  return plan.bowlBands.map(band=>{
    const blocks=band.blocks.map(([id,innerStart,innerEnd,outerStart,outerEnd])=>{
      const number=Number.parseInt(id,10);
      const width=(wide.some(([first,last])=>number>=first&&number<=last)?20:19)*.0254;
      const rowRange=plan.sectionRows?.[id]??[1,band.rows[1]-band.rows[0]];
      return {id,width,rowRange,innerStart:innerStart*radians,innerEnd:innerEnd*radians,
        outerStart:outerStart*radians,outerEnd:outerEnd*radians,count:0,renderedRows:0,positionSum:[0,0,0]};
    });
    const edges=blocks.flatMap(block=>[[block.innerStart,block.outerStart],[block.innerEnd,block.outerEnd]]);
    const boundaries=[...new Map(edges.map(edge=>[edge.join('/'),edge])).values()];
    const breaks=blocks.slice(1).flatMap((block,i)=>{
      const previous=blocks[i];
      return block.innerStart-previous.innerEnd>.3?[[previous,block]]:[];
    });
    return {...band,blocks,boundaries,breaks};
  });
}

export function sectionBounds(block,t) {
  return [interpolate(block.innerStart,block.outerStart,t),interpolate(block.innerEnd,block.outerEnd,t)];
}

export function isBowlOpening(band,angle,progress) {
  return band.breaks.some(([before,after])=>{
    const [,start]=sectionBounds(before,progress);
    const [end]=sectionBounds(after,progress);
    return angle>start&&angle<end;
  });
}

export function angleRate(rx,rz,angle) {
  return Math.hypot(rx*Math.sin(angle),rz*Math.cos(angle));
}

export function addBowlRowSeats(transforms,band,row,rx,rz,y,t,excluded) {
  for(const block of band.blocks){
    if(row<block.rowRange[0]||row>block.rowRange[1])continue;
    const [start,end]=sectionBounds(block,t);
    // Arc length, rather than angular spacing, sets the pitch along the ellipse.
    const segments=Math.max(12,Math.ceil((end-start)*rx/.5));
    const samples=[0];
    for(let i=1;i<=segments;i++){
      const a=start+(end-start)*i/segments;
      samples.push(samples[i-1]+angleRate(rx,rz,a-(end-start)/(2*segments))*(end-start)/segments);
    }
    const arcLength=samples.at(-1);
    const pitch=block.width+.035;
    const count=Math.floor((arcLength-2*aisleHalfWidth)/pitch);
    const first=transforms.length;
    let segment=1;
    for(let i=0;i<count;i++){
      // Start at the aisle so adding a seat does not shift the entire row.
      const distance=aisleHalfWidth+(i+.5)*pitch;
      while(samples[segment]<distance)segment++;
      const fraction=(distance-samples[segment-1])/(samples[segment]-samples[segment-1]);
      const angle=start+(end-start)*(segment-1+fraction)/segments;
      if(excluded(angle))continue;
      const x=rx*Math.cos(angle),z=rz*Math.sin(angle);
      transforms.push({x,y:y+.67,z,a:Math.atan2(x/rx**2,z/rz**2),width:block.width});
      block.count++;
      block.positionSum[0]+=x;
      block.positionSum[1]+=y;
      block.positionSum[2]+=z;
    }
    if(transforms.length>first)block.renderedRows++;
  }
}

export function addBowlAisles(vertices,band,r0,r1,y,t0,t1,excluded) {
  if(!band)return;
  const edge=(r,angle,sign)=>[
    r[0]*Math.cos(angle+sign*aisleHalfWidth/angleRate(...r,angle)),
    y,
    r[1]*Math.sin(angle+sign*aisleHalfWidth/angleRate(...r,angle))
  ];
  for(const [inner,outer] of band.boundaries){
    const a=interpolate(inner,outer,t0),b=interpolate(inner,outer,t1);
    if(excluded(b))continue;
    const v0=edge(r0,a,-1), v1=edge(r0,a,1), v2=edge(r1,b,1), v3=edge(r1,b,-1);
    vertices.push(...v0,...v1,...v2,...v0,...v2,...v3);
  }
}

export function summarizeBowlSeating(bands) {
  return bands.map(band=>({level:band.level,publishedSeats:band.publishedSeats,
    renderedSeats:band.blocks.reduce((count,block)=>count+block.count,0),
    sections:band.blocks.map(({id,count,width,rowRange,renderedRows,positionSum})=>({id,rowRange,renderedRows,renderedSeats:count,nominalWidthInches:Math.round(width/.0254),
      target:count?positionSum.map(value=>Math.round(value/count*100)/100):null}))}));
}
