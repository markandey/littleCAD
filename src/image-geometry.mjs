// Offline image-to-solid conversion. The worker and tests share this exact code.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const finite=(v,lo,hi,label)=>{v=Number(v);if(!Number.isFinite(v)||v<lo||v>hi)throw Error(label+' must be '+lo+'–'+hi+'.');return v};
export const imageDefaults={mode:'standard',width:100,depth:3,base:0,contrast:0,brightness:0,invert:false,threshold:.5,smoothing:1,resolution:48,nozzle:.4,iteration:4,hilbertStyle:'thickness',minLine:.8,maxLine:2,minThickness:.8,maxThickness:3.2,curve:0,dotShape:'circle',spacing:.2,vector:true};
export function imageParams(data){
 const p={...imageDefaults,...data};
 if(!['standard','hilbert','lithophane','relief','halftone','pixel'].includes(p.mode))throw Error('Choose a conversion mode.');
 for(const [key,lo,hi,label] of [['width',.1,2000,'Width'],['depth',.1,1000,'Depth'],['base',0,50,'Base thickness'],['contrast',-100,100,'Contrast'],['brightness',-100,100,'Brightness'],['threshold',0,1,'Threshold'],['smoothing',0,8,'Smoothing'],['resolution',8,128,'Resolution'],['nozzle',.1,2,'Nozzle'],['iteration',1,6,'Hilbert iterations'],['minLine',.1,50,'Minimum line'],['maxLine',.1,50,'Maximum line'],['minThickness',.1,50,'Minimum thickness'],['maxThickness',.1,50,'Maximum thickness'],['curve',0,150,'Curve angle'],['spacing',0,.9,'Spacing']])p[key]=finite(p[key],lo,hi,label);
 p.resolution=Math.round(p.resolution);p.smoothing=Math.round(p.smoothing);p.iteration=Math.round(p.iteration);
 if(p.minLine>p.maxLine||p.minThickness>p.maxThickness)throw Error('Minimum dimensions must not exceed maximum dimensions.');
 if(['hilbert','halftone','pixel'].includes(p.mode)&&p.base<.1)throw Error('Use a base at least 0.1 mm thick to hold the image features together.');
 if(!['thickness','height','density'].includes(p.hilbertStyle)||!['circle','square'].includes(p.dotShape))throw Error('Choose a supported pattern.');
 return p;
}
function luminance(image,p,nx,ny){
 const {width:w,height:h,rgba}=image;
 if(!rgba||rgba.length!==w*h*4)throw Error('Image pixels are missing.');
 const out=new Float32Array(nx*ny),contrast=p.contrast===100?8:1+p.contrast/100* .95;
 for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
  const sx=Math.min(w-1,Math.floor((x+.5)*w/nx)),sy=Math.min(h-1,Math.floor((ny-y-.5)*h/ny)),i=(sy*w+sx)*4,a=rgba[i+3]/255;
  const light=(.2126*rgba[i]+.7152*rgba[i+1]+.0722*rgba[i+2])/255*a+1-a;
  let d=1-clamp((light-.5)*contrast+.5+p.brightness/100,0,1);
  out[y*nx+x]=p.invert?1-d:d;
 }
 for(let pass=0;pass<p.smoothing;pass++){
  const copy=out.slice();
  for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){let sum=0,n=0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const xx=x+dx,yy=y+dy;if(xx>=0&&xx<nx&&yy>=0&&yy<ny){sum+=copy[yy*nx+xx];n++}}out[y*nx+x]=sum/n}
 }return out;
}
const rect=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
function circle(x,y,r,n=16){return Array.from({length:n},(_,i)=>[x+r*Math.cos(i*2*Math.PI/n),y+r*Math.sin(i*2*Math.PI/n)])}
function capsule(a,b,w){
 const angle=Math.atan2(b[1]-a[1],b[0]-a[0]),r=w/2,points=[];
 for(let i=0;i<=6;i++){const t=angle-Math.PI/2+i*Math.PI/6;points.push([b[0]+r*Math.cos(t),b[1]+r*Math.sin(t)])}
 for(let i=0;i<=6;i++){const t=angle+Math.PI/2+i*Math.PI/6;points.push([a[0]+r*Math.cos(t),a[1]+r*Math.sin(t)])}
 return points;
}
export function hilbertPoint(order,index){
 let x=0,y=0,t=index;for(let s=1;s<2**order;s*=2){const rx=1&(t>>1),ry=1&(t^rx);if(!ry){if(rx){x=s-1-x;y=s-1-y}[x,y]=[y,x]}x+=s*rx;y+=s*ry;t>>=2}return [x,y]
}
function heightMesh(k,own,p,W,H,nx,ny,values){
 const pos=[],tri=[],stride=nx+1,N=(nx+1)*(ny+1),angle=p.mode==='lithophane'?p.curve*Math.PI/180:0,R=angle?W/angle:Infinity;
 const thickness=(x,y)=>{const d=values[Math.min(ny-1,y)*nx+Math.min(nx-1,x)];return p.base+(p.mode==='lithophane'?p.minThickness+d*(p.maxThickness-p.minThickness):.1+d*p.depth)};
 if(angle&&R<=p.base+p.maxThickness)throw Error('Reduce curve angle or thickness for this width.');
 for(let layer=0;layer<2;layer++)for(let y=0;y<=ny;y++)for(let x=0;x<=nx;x++){
  const xx=x/nx*W-W/2,yy=y/ny*H-H/2,z=layer?thickness(x,y):0;
  if(angle){const t=xx/R;pos.push((R-z)*Math.sin(t),yy,R-(R-z)*Math.cos(t))}else pos.push(xx,yy,z);
 }
 for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){const a=y*stride+x,b=a+1,c=a+stride,d=c+1;tri.push(a,c,b,b,c,d,a+N,b+N,c+N,b+N,d+N,c+N)}
 const edge=[];for(let x=0;x<nx;x++)edge.push(x);for(let y=0;y<ny;y++)edge.push(y*stride+nx);for(let x=nx;x>0;x--)edge.push(ny*stride+x);for(let y=ny;y>0;y--)edge.push(y*stride);
 for(let i=0;i<edge.length;i++){const a=edge[i],b=edge[(i+1)%edge.length];tri.push(a+N,a,b,a+N,b,b+N)}
 return own(new k.Manifold(new k.Mesh({numProp:3,vertProperties:new Float32Array(pos),triVerts:new Uint32Array(tri)})));
}
export function convertImage(kernel,image,data,vectorArt=null){
 const p=imageParams(data),{Manifold:M,CrossSection:C}=kernel,owned=[],own=x=>(owned.push(x),x),warnings=[];
 const vector=p.mode==='standard'&&p.vector&&vectorArt;
 const W=p.width,H=W*(vector?vectorArt.height/vectorArt.width:(image.aspect||image.height/image.width));
 if(!Number.isFinite(H)||H<.1||H>2000)throw Error('The aspect ratio produces an unsupported height. Adjust the width.');
 const resolution=Math.min(p.resolution,['halftone','pixel'].includes(p.mode)?64:128),nx=Math.max(1,Math.round(resolution*Math.min(1,W/H))),ny=Math.max(1,Math.round(resolution*Math.min(1,H/W)));
 const values=vector?null:luminance(image,p,nx,ny),dx=W/nx,dy=H/ny;
 if(resolution!==p.resolution)warnings.push('Dot and pixel modes use at most 64 samples on the longest side.');
 const base=p.base?own(own(M.cube([W,H,p.base])).translate([-W/2,-H/2,0])):null;
 const pieces=base?[base]:[],layers=new Map();
 let smallest=Infinity,detail=0;
 function add(poly,height){if(height<=0)return;const key=Math.round(height*1000)/1000;if(!layers.has(key))layers.set(key,[]);layers.get(key).push(poly)}
 function extrudeSection(section,height,z){if(section.isEmpty())return;const m=own(section.extrude(height));pieces.push(z?own(m.translate([0,0,z])):m)}
 try{
  let solid;
  if(vector){
   const a=vectorArt,f=W/a.width,polys=a.polygons.map(r=>r.map(([x,y])=>[(x-a.minX)*f-W/2,H/2-(y-a.minY)*f]).reverse());
   const section=own(new C(polys,'NonZero')),eroded=own(section.offset(-p.nozzle/2,'Round')),opened=own(eroded.offset(p.nozzle/2,'Round'));
   extrudeSection(section,p.depth+(p.base?.01:0),Math.max(0,p.base-.01));
   detail=polys.length;if(eroded.isEmpty()||opened.area()<section.area()*.98)warnings.push('Some SVG outlines may be narrower than the nozzle diameter. Check small details in your slicer.');
  }else if(p.mode==='lithophane'||p.mode==='relief'){
   solid=heightMesh(kernel,own,p,W,H,nx,ny,values);smallest=Math.min(dx,dy);detail=nx*ny;
   if((p.mode==='lithophane'?p.minThickness:p.base+.1)<p.nozzle*2)warnings.push('Minimum material thickness is below two nozzle diameters.');
  }else if(p.mode==='standard'){
   // Merge runs first; Clipper unions overlapping and adjacent raster cells.
   for(let y=0;y<ny;y++){let start=-1;for(let x=0;x<=nx;x++){const on=x<nx&&values[y*nx+x]>=p.threshold;if(on&&start<0)start=x;if(!on&&start>=0){add(rect(start*dx-W/2,y*dy-H/2,(x-start)*dx,dy),p.depth);start=-1;detail++}}}
   smallest=Math.min(dx,dy);
   if(!detail)throw Error('No pixels pass the threshold. Lower it or invert the image.');
  }else if(p.mode==='hilbert'){
   const order=Math.min(p.iteration,p.hilbertStyle==='height'?5:6),n=2**order,total=n*n,step=Math.min(W,H)/n;
   if(order!==p.iteration)warnings.push('Height variation uses at most five iterations for responsiveness.');
   const sample=(x,y)=>values[Math.min(ny-1,Math.floor((y+.5)*ny/n))*nx+Math.min(nx-1,Math.floor((x+.5)*nx/n))];
   const path=Array.from({length:total},(_,i)=>{const [x,y]=hilbertPoint(order,i);return {pt:[(x+.5)*W/n-W/2,(y+.5)*H/n-H/2],d:sample(x,y)}});
   let i=0;while(i<path.length-1){const a=path[i];let skip=1;
    if(p.hilbertStyle==='density'){const limit=1+Math.floor((1-a.d)*7);while(skip<limit&&i+skip+1<path.length&&Math.abs(path[i+skip].d-a.d)<.12&&Math.abs(path[i+skip+1].d-a.d)<.12)skip++}
    const j=Math.min(path.length-1,i+skip),b=path[j],d=(a.d+b.d)/2;
    const w=p.hilbertStyle==='thickness'?p.minLine+(p.maxLine-p.minLine)*d:p.minLine,h=p.hilbertStyle==='height'?Math.max(.1,Math.round(d*7+1)/8*p.depth):p.depth;
    const width=Math.min(w,step*.92);smallest=Math.min(smallest,width);add(capsule(a.pt,b.pt,width),h);detail++;i=j}
   if(p.maxLine>step*.92)warnings.push('Line width was capped to preserve space between curve tracks.');
  }else{
   for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
    const d=values[y*nx+x],cx=(x+.5)*dx-W/2,cy=(y+.5)*dy-H/2;
    if(p.mode==='halftone'){const size=Math.min(dx,dy)*(1-p.spacing)*Math.sqrt(d);if(size<.04)continue;smallest=Math.min(smallest,size);add(p.dotShape==='square'?rect(cx-size/2,cy-size/2,size,size):circle(cx,cy,size/2),p.depth)}
    else{const w=dx*(1-p.spacing),h=dy*(1-p.spacing);smallest=Math.min(smallest,w,h);add(rect(cx-w/2,cy-h/2,w,h),Math.max(.1,Math.round(d*15+1)/16*p.depth))}
    detail++;
   }
  }
  if(!solid){
   for(const [height,polys] of layers){const section=own(new C(polys,'NonZero'));extrudeSection(section,height+(p.base?.015:0),Math.max(0,p.base-.015))}
   if(!pieces.length)throw Error('No printable geometry was generated.');
   solid=pieces.length===1?pieces[0]:own(M.union(pieces));
  }
  if(solid.status()!=='NoError'||solid.isEmpty()||solid.volume()<=0)throw Error('The conversion did not produce a valid closed solid. Adjust resolution or spacing.');
  if(Number.isFinite(smallest)&&smallest<p.nozzle)warnings.push('Some details are narrower than the selected nozzle. Increase size or reduce resolution.');
  if(p.base>0&&p.base<p.nozzle*2)warnings.push('Base is thinner than two nozzle diameters.');
  if(p.mode==='standard'&&!p.base)warnings.push('Separate outlines may print as independent pieces.');
  const mesh=solid.getMesh(),positions=new Float32Array(mesh.numVert*3),indices=new Uint32Array(mesh.triVerts);
  for(let i=0;i<mesh.numVert;i++)for(let j=0;j<3;j++)positions[i*3+j]=mesh.vertProperties[i*mesh.numProp+j];
  // Verify the actual exported triangle mesh, not just the construction result.
  const raw=new kernel.Mesh({numProp:3,vertProperties:positions,triVerts:indices});raw.merge();const check=own(new M(raw));
  if(check.status()!=='NoError'||check.isEmpty())throw Error('Mesh validation failed.');
  const bounds=solid.boundingBox(),size=bounds.max.map((v,i)=>v-bounds.min[i]),center=bounds.max.map((v,i)=>(v+bounds.min[i])/2);
  for(let i=0;i<positions.length;i++)positions[i]-=center[i%3];
  return {positions,indices,params:p,stats:{size,detail,triangles:indices.length/3,volume:solid.volume(),warnings,smallest:Number.isFinite(smallest)?smallest:null}};
 }finally{owned.reverse().forEach(o=>o.delete())}
}
