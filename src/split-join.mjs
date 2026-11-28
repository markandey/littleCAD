import * as T from 'three';

// All calculations are in world millimeters, independent of display units.
export function splitSolid(kernel,geometry,options){
 const {Manifold:M,Mesh}=kernel,owned=[],own=x=>(owned.push(x),x);
 const {axis='x',position,connector='round',count=2,diameter=5,depth=6,clearance=.2,chamfer=.5}=options;
 const ai=['x','y','z'].indexOf(axis),other=[0,1,2].filter(i=>i!==ai);
 if(ai<0||!Number.isFinite(position)||!['none','round','square'].includes(connector))throw Error('Choose a valid cutting plane.');
 if(connector!=='none'&&(!Number.isInteger(count)||count<1||count>8||![diameter,depth,clearance,chamfer].every(Number.isFinite)||diameter<.5||depth<.5||clearance<0||chamfer<0||chamfer>=Math.min(depth,diameter/2)))throw Error('Enter valid connector dimensions, clearance and tip chamfer (smaller than radius and depth).');
 const p=geometry.attributes.position,points=new Float32Array(p.count*3);
 for(let i=0;i<p.count;i++){points[i*3]=p.getX(i);points[i*3+1]=p.getY(i);points[i*3+2]=p.getZ(i)}
 const mesh=new Mesh({numProp:3,vertProperties:points,triVerts:geometry.index?new Uint32Array(geometry.index.array):Uint32Array.from({length:p.count},(_,i)=>i)});mesh.merge();
 const result=[];
 try{
  const source=own(new M(mesh));
  if(source.status()!=='NoError'||source.isEmpty())throw Error('Split requires a closed solid. Repair or combine the model first.');
  const normal=[0,0,0];normal[ai]=1;
  let [positive,negative]=source.splitByPlane(normal,position);own(positive);own(negative);
  if(positive.isEmpty()||negative.isEmpty()||Math.min(positive.volume(),negative.volume())<1e-7)throw Error('Move the cutting plane inside the solid.');
  const centers=[];
  if(connector!=='none'){
   const a=negative.boundingBox(),b=positive.boundingBox(),margin=.6,embed=Math.min(depth,Math.max(1,diameter*.6)),w=diameter+2*clearance;
   const radius=(connector==='square'?Math.SQRT2:1)/2;
   const orient=(shape)=>{if(ai===0)return own(shape.rotate([0,90,0]));if(ai===1)return own(shape.rotate([-90,0,0]));return shape};
   const make=(width,length,start,center,tip=width)=>{
    let v=own(M.cylinder(length,width*radius,tip*radius,connector==='square'?4:32,false));
    if(connector==='square')v=own(v.rotate([0,0,45]));
    v=orient(v);const t=[0,0,0];t[ai]=start;other.forEach((i,j)=>t[i]=center[j]);return own(v.translate(t));
   };
   const lo=other.map(i=>Math.max(a.min[i],b.min[i])+w*radius+margin),hi=other.map(i=>Math.min(a.max[i],b.max[i])-w*radius-margin);
   if(lo.some((v,i)=>v>hi[i]))throw Error('The shared cut is too small for these connectors. Reduce the peg size or choose None.');
   const candidates=[];
   // Search evenly across the shared bounding box; only accept fully supported locations.
   for(let i=0;i<=8;i++)for(let j=0;j<=8;j++)candidates.push([lo[0]+(hi[0]-lo[0])*i/8,lo[1]+(hi[1]-lo[1])*j/8]);
   const mid=lo.map((v,i)=>(v+hi[i])/2),dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
   const spacing=w*(connector==='square'?Math.SQRT2:1)+2*margin;
   while(centers.length<count&&candidates.length){
    candidates.sort((a,b)=>centers.length?Math.min(...centers.map(c=>dist(b,c)))-Math.min(...centers.map(c=>dist(a,c))):dist(a,mid)-dist(b,mid));
    const c=candidates.shift();if(centers.some(p=>dist(c,p)<spacing))continue;
    const envelope=make(w+2*margin,embed+depth+clearance+2*margin,position-embed-margin,c);
    const overlap=own(M.intersection([source,envelope]));
    if(overlap.volume()<envelope.volume()*.9999)continue;
    centers.push(c);
   }
   if(centers.length!==count)throw Error('Only '+centers.length+' supported connector locations found. Reduce count, diameter or depth, or move the cut.');
   const pegs=[],sockets=[];
   for(const c of centers){
    pegs.push(make(diameter,embed+depth-chamfer,position-embed,c));
    if(chamfer)pegs.push(make(diameter,chamfer+.02,position+depth-chamfer-.02,c,diameter-2*chamfer));
    sockets.push(make(w,depth+clearance+.06,position-.06,c));
   }
   negative=own(M.union([negative,...pegs]));positive=own(M.difference([positive,...sockets]));
  }
  for(const solid of [negative,positive]){
   if(solid.status()!=='NoError'||solid.isEmpty())throw Error('The split did not produce two valid solids.');
   const m=solid.getMesh(),positions=new Float32Array(m.numVert*3);
   for(let i=0;i<m.numVert;i++)for(let j=0;j<3;j++)positions[i*3+j]=m.vertProperties[i*m.numProp+j];
   const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(positions,3));g.setIndex(new T.BufferAttribute(new Uint32Array(m.triVerts),1));g.computeVertexNormals();g.computeBoundingBox();result.push(g);
  }
  return {geometries:result,centers,axis,position};
 }catch(error){result.forEach(g=>g.dispose());throw error}finally{owned.reverse().forEach(m=>m.delete())}
}
