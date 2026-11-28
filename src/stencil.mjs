// Work in each letter's own outline so bridges never cut a neighboring letter.
function interiorPoint(points){
 const ys=points.map(p=>p[1]),lo=Math.min(...ys),hi=Math.max(...ys);let best=null;
 for(let step=1;step<20;step++){
  const y=lo+(hi-lo)*step/20,xs=[];
  for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length];if((a[1]>y)!==(b[1]>y))xs.push(a[0]+(y-a[1])*(b[0]-a[0])/(b[1]-a[1]))}
  xs.sort((a,b)=>a-b);
  for(let i=0;i+1<xs.length;i+=2)if(!best||xs[i+1]-xs[i]>best.span)best={x:(xs[i]+xs[i+1])/2,y,span:xs[i+1]-xs[i]};
 }
 if(!best)throw Error('Could not place a bridge in this letter. Try another font.');
 return best;
}
export function stencilSection(shapes,p,CrossSection,own){
 const parts=[];let bridges=0;
 const divisions=Math.max(4,Math.min(64,Math.round(p.segments/8)));
 for(const shape of shapes){
  const points=shape.extractPoints(divisions);
  const outline=points.shape.map(v=>[v.x,v.y]),holes=points.holes.map(h=>h.map(v=>[v.x,v.y]));
  let section=own(new CrossSection([outline,...holes],'EvenOdd'));
  if(p.stencil){
   const xs=outline.map(v=>v[0]),ys=outline.map(v=>v[1]),pad=p.bridgeWidth+1;
   const minX=Math.min(...xs)-pad,maxX=Math.max(...xs)+pad,minY=Math.min(...ys)-pad,maxY=Math.max(...ys)+pad;
   for(const hole of holes){
    const {x,y}=interiorPoint(hole),r=p.bridgeWidth/2;
    const bounds={left:[minX,y-r,x+r,y+r],right:[x-r,y-r,maxX,y+r],top:[x-r,y-r,x+r,maxY],bottom:[x-r,minY,x+r,y+r]};
    const directions=p.bridgeDirection==='auto'?Object.keys(bounds):[p.bridgeDirection];
    let best;
    for(const direction of directions){
     const [x1,y1,x2,y2]=bounds[direction];
     const cut=own(new CrossSection([[[x1,y1],[x2,y1],[x2,y2],[x1,y2]]]));
     const score=own(section.intersect(cut)).area();
     if(!best||score<best.score)best={cut,score};
    }
    section=own(section.subtract(best.cut));bridges++;
   }
   if(section.isEmpty())throw Error('Bridge width removes a whole letter. Reduce the bridge width.');
   // Negative contours are enclosed islands in the cutter. Refuse an incomplete stencil.
   if(section.toPolygons().some(poly=>poly.reduce((a,v,i)=>{const w=poly[(i+1)%poly.length];return a+v[0]*w[1]-w[0]*v[1]},0)<-1e-7))throw Error('A letter center is still enclosed. Try another bridge direction or width.');
  }
  parts.push(section);
 }
 return {section:own(CrossSection.union(parts)),bridges};
}
