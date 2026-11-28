// Editable cubic paths and non-destructive 2D boolean expressions.
export const cloneSketch=value=>JSON.parse(JSON.stringify(value));
export function samplePath(shape,segments=64){
 const nodes=shape.nodes,points=[];if(!nodes?.length)return points;
 const count=shape.closed?nodes.length:nodes.length-1;
 for(let i=0;i<count;i++){const a=nodes[i],b=nodes[(i+1)%nodes.length],c=a.out||[a.x,a.y],d=b.in||[b.x,b.y],steps=a.out||b.in?Math.max(4,Math.ceil(segments/4)):1;
  for(let j=0;j<steps;j++){const t=j/steps,u=1-t;points.push([u*u*u*a.x+3*u*u*t*c[0]+3*u*t*t*d[0]+t*t*t*b.x,u*u*u*a.y+3*u*u*t*c[1]+3*u*t*t*d[1]+t*t*t*b.y])}
 }
 if(!shape.closed){const n=nodes.at(-1);points.push([n.x,n.y])}return points;
}
export function transformSketch(shape,fn){if(shape.children)shape.children.forEach(s=>transformSketch(s,fn));else for(const n of shape.nodes){[n.x,n.y]=fn(n.x,n.y);if(n.in)n.in=fn(...n.in);if(n.out)n.out=fn(...n.out)}}
export function sketchBounds(shapes){const points=[];const add=s=>s.children?s.children.forEach(add):points.push(...samplePath(s,64));shapes.forEach(add);if(!points.length)return {x:0,y:0,width:1,height:1};const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);return {x:Math.min(...xs),y:Math.min(...ys),width:Math.max(...xs)-Math.min(...xs),height:Math.max(...ys)-Math.min(...ys)}}
export function sketchPrimitive(kind,x,y,w,h){
 const node=(x,y)=>({x,y});let nodes;
 if(kind==='circle'){const k=.5522847498,cx=x+w/2,cy=y+h/2,rx=w/2,ry=h/2;nodes=[{x:cx+rx,y:cy,in:[cx+rx,cy-k*ry],out:[cx+rx,cy+k*ry]},{x:cx,y:cy+ry,in:[cx+k*rx,cy+ry],out:[cx-k*rx,cy+ry]},{x:cx-rx,y:cy,in:[cx-rx,cy+k*ry],out:[cx-rx,cy-k*ry]},{x:cx,y:cy-ry,in:[cx-k*rx,cy-ry],out:[cx+k*rx,cy-ry]}]}
 else if(kind==='triangle')nodes=[node(x+w/2,y),node(x+w,y+h),node(x,y+h)];
 else nodes=[node(x,y),node(x+w,y),node(x+w,y+h),node(x,y+h)];
 return {id:crypto.randomUUID(),name:kind==='circle'?'Circle':kind==='triangle'?'Triangle':'Rectangle',nodes,closed:true,stroke:2};
}
export function smoothNode(shape,index){const n=shape.nodes[index],prev=shape.nodes[(index-1+shape.nodes.length)%shape.nodes.length],next=shape.nodes[(index+1)%shape.nodes.length];const dx=next.x-prev.x,dy=next.y-prev.y,len=Math.hypot(dx,dy)||1;const a=Math.hypot(n.x-prev.x,n.y-prev.y)/3,b=Math.hypot(next.x-n.x,next.y-n.y)/3;n.in=[n.x-dx/len*a,n.y-dy/len*a];n.out=[n.x+dx/len*b,n.y+dy/len*b]}
export function splitSketchSegment(shape,index){const a=shape.nodes[index],b=shape.nodes[(index+1)%shape.nodes.length];if(!b||(!shape.closed&&index===shape.nodes.length-1))throw Error('Select a point with a following segment.');const mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2],p=[a.x,a.y],q=[b.x,b.y];let n;if(a.out||b.in){const ab=mid(p,a.out||p),bc=mid(a.out||p,b.in||q),cd=mid(b.in||q,q),abc=mid(ab,bc),bcd=mid(bc,cd),m=mid(abc,bcd);a.out=ab;b.in=cd;n={x:m[0],y:m[1],in:abc,out:bcd}}else{const m=mid(p,q);n={x:m[0],y:m[1]}}shape.nodes.splice(index+1,0,n);return index+1}
export function validateSketch(p){
 if(!Number.isFinite(p.depth)||p.depth<.2||p.depth>500)throw Error('Extrusion depth must be between 0.2 and 500 mm.');
 if(!Array.isArray(p.document)||!p.document.length||p.document.length>100)throw Error('Draw 1–100 sketch shapes first.');let total=0;
 const check=(s,level=0)=>{if(level>16)throw Error('Too many nested combinations.');if(s.children){if(!['union','subtract','intersect'].includes(s.operation)||s.children.length<2)throw Error('Invalid sketch combination.');s.children.forEach(c=>check(c,level+1));return}
 if(!Array.isArray(s.nodes)||s.nodes.length<(s.closed?3:2))throw Error('Close a shape with at least three points, or finish a line with two.');total+=s.nodes.length;if(total>2000)throw Error('Use at most 2,000 sketch points.');if(!s.closed&&(!Number.isFinite(s.stroke)||s.stroke<.2||s.stroke>100))throw Error('Line width must be between 0.2 and 100 mm.');for(const n of s.nodes)for(const v of [n.x,n.y,...(n.in||[]),...(n.out||[])])if(!Number.isFinite(v)||Math.abs(v)>10000)throw Error('Sketch points must stay within 10,000 mm.');};p.document.forEach(s=>check(s));return p;
}
export function sketchSection(shape,kernel,own,segments=64){
 const C=kernel.CrossSection;
 if(shape.children){const sections=shape.children.map(s=>sketchSection(s,kernel,own,segments));return own(shape.operation==='subtract'?C.difference(sections):shape.operation==='intersect'?C.intersection(sections):C.union(sections))}
 const points=samplePath(shape,segments).map(([x,y])=>[x,-y]);
 if(shape.closed)return own(new C([points],'EvenOdd'));
 const r=shape.stroke/2,parts=[];
 for(let i=0;i<points.length;i++){const a=points[i];parts.push(own(own(C.circle(r,Math.max(12,Math.min(32,segments)))).translate(a)));if(!i)continue;const b=points[i-1],len=Math.hypot(a[0]-b[0],a[1]-b[1]);if(len<1e-7)continue;const dx=-(a[1]-b[1])/len*r,dy=(a[0]-b[0])/len*r;parts.push(own(new C([[[a[0]+dx,a[1]+dy],[b[0]+dx,b[1]+dy],[b[0]-dx,b[1]-dy],[a[0]-dx,a[1]-dy]]],'EvenOdd')))}
 return own(C.union(parts));
}
export const sketchDefinition={name:'Extruded sketch',category:'Sketch',curved:true,defaults:segments=>({document:[],depth:10,segments}),fields:[],validate:validateSketch,build:(p,k,own)=>{const section=own(k.CrossSection.union(p.document.map(s=>sketchSection(s,k,own,p.segments))));if(section.area()<1e-6)throw Error('The sketch has no filled area. Check overlaps and cutouts.');return own(section.extrude(p.depth))}};
