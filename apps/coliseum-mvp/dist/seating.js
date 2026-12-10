const TAU=2*Math.PI;
const radians=Math.PI/180;
const aisleHalfWidth=.68;

const ellipsePoint=([rx,rz],angle)=>[rx*Math.cos(angle),rz*Math.sin(angle)];

export function prepareSeating(plan,radiiAtRow) {
  const wide=plan.seatWidthInches['20'];
  return plan.bowlBands.map(band=>{
    const inner=radiiAtRow(band.rows[0]),outer=radiiAtRow(band.rows[1]);
    const edges=new Map();
    function edge(a,b){
      const key=`${a}/${b}`;
      if(!edges.has(key)){
        const [x,z]=ellipsePoint(inner,a*radians),[ox,oz]=ellipsePoint(outer,b*radians);
        edges.set(key,{x,z,dx:ox-x,dz:oz-z});
      }
      return edges.get(key);
    }
    const blocks=band.blocks.map(([id,a,b,c,d])=>{
      const number=Number.parseInt(id,10);
      const width=(wide.some(([first,last])=>number>=first&&number<=last)?20:19)*.0254;
      return {id,width,rowRange:plan.sectionRows[id],start:edge(a,c),end:edge(b,d),count:0,renderedRows:0,positionSum:[0,0,0]};
    });
    const breaks=blocks.slice(1).flatMap((block,i)=>{
      const end=blocks[i].end;
      return end===block.start?[]:[[end,block.start]];
    });
    return {...band,blocks,boundaries:[...edges.values()],breaks};
  });
}

// Intersect a straight plan line with a row ellipse. Positive offset is toward
// increasing angles, so the two aisle edges are parallel and equally spaced.
export function boundaryAngle({x,z,dx,dz},[rx,rz],offset=0){
  const length=Math.hypot(dx,dz);
  const u=(x-offset*dz/length)/rx,v=(z+offset*dx/length)/rz;
  const a=dx/rx,b=dz/rz,A=a*a+b*b,B=u*a+v*b,C=u*u+v*v-1;
  const t=(-B+Math.sqrt(B*B-A*C))/A;
  return (Math.atan2(v+t*b,u+t*a)+TAU)%TAU;
}

export function occupiedArcs(band,radii,northOrSouthCut){
  const end=TAU-northOrSouthCut;
  let start=northOrSouthCut;
  const arcs=[];
  for(const gap of band?.breaks??[]){
    const [a,b]=gap.map(edge=>boundaryAngle(edge,radii));
    arcs.push([start,a]);start=b;
  }
  arcs.push([start,end]);
  return arcs;
}

const angleRate=([rx,rz],angle)=>Math.hypot(rx*Math.sin(angle),rz*Math.cos(angle));

export function addBowlRowSeats(transforms,band,row,radii,y,arcs) {
  for(const block of band.blocks){
    if(row<block.rowRange[0]||row>block.rowRange[1])continue;
    const a=boundaryAngle(block.start,radii,aisleHalfWidth),b=boundaryAngle(block.end,radii,-aisleHalfWidth);
    const pitch=block.width+.035;
    const first=transforms.length;
    for(const [lo,hi] of arcs){
      const start=Math.max(a,lo),end=Math.min(b,hi);
      if(end<=start)continue;
      // Center the constant-pitch run in the available arc instead of leaving
      // every row's unused space at the same edge of a section.
      const segments=Math.max(12,Math.ceil((end-start)*radii[0]/.5));
      const da=(end-start)/segments,samples=[0];
      for(let i=1;i<=segments;i++)samples.push(samples[i-1]+angleRate(radii,start+(i-.5)*da)*da);
      const arcLength=samples.at(-1),count=Math.floor(arcLength/pitch);
      let segment=1;
      for(let i=0;i<count;i++){
        const distance=(arcLength-(count-1)*pitch)/2+i*pitch;
        while(samples[segment]<distance)segment++;
        const fraction=(distance-samples[segment-1])/(samples[segment]-samples[segment-1]);
        const [x,z]=ellipsePoint(radii,start+(segment-1+fraction)*da);
        transforms.push({x,y:y+.67,z,a:Math.atan2(x/radii[0]**2,z/radii[1]**2),width:block.width});
        block.count++;
        block.positionSum[0]+=x;
        block.positionSum[1]+=y;
        block.positionSum[2]+=z;
      }
    }
    if(transforms.length>first)block.renderedRows++;
  }
}

export function addBowlAisles(vertices,band,r0,r1,y,arcs0,arcs1) {
  const clipped=(r,arcs,edge)=>{
    const start=boundaryAngle(edge,r,-aisleHalfWidth),end=boundaryAngle(edge,r,aisleHalfWidth);
    return arcs.map(([a,b])=>[Math.max(a,start),Math.min(b,end)]);
  };
  const point=(r,angle)=>{const [x,z]=ellipsePoint(r,angle);return [x,y,z];};
  for(const edge of band.boundaries){
    const inner=clipped(r0,arcs0,edge),outer=clipped(r1,arcs1,edge);
    for(let i=0;i<inner.length;i++){
      const [a,b]=inner[i],[c,d]=outer[i];
      if(b<=a||d<=c)continue;
      const v0=point(r0,a),v1=point(r0,b),v2=point(r1,d),v3=point(r1,c);
      vertices.push(...v0,...v1,...v2,...v0,...v2,...v3);
    }
  }
}

export function summarizeBowlSeating(bands) {
  return bands.map(band=>({level:band.level,publishedSeats:band.publishedSeats,
    renderedSeats:band.blocks.reduce((count,block)=>count+block.count,0),
    sections:band.blocks.map(({id,count,width,rowRange,renderedRows,positionSum})=>({id,rowRange,renderedRows,renderedSeats:count,nominalWidthInches:Math.round(width/.0254),
      target:count?positionSum.map(value=>Math.round(value/count*100)/100):null}))}));
}
