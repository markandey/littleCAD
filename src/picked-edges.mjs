import {Vector3} from 'three';
import {ConvexGeometry} from 'three/addons/geometries/ConvexGeometry.js';

export const boxEdges=[];
for(let axis=0;axis<3;axis++){
  const u=(axis+1)%3,v=(axis+2)%3;
  for(const su of [-1,1])for(const sv of [-1,1]){
    const sides=[['left','right'],['front','back'],['bottom','top']];
    const name=sides[u][+(su>0)]+' '+sides[v][+(sv>0)];
    boxEdges.push({axis,u,v,su,sv,name});
  }
}

// Trim the convex box with tangent planes along each chosen quarter circle.
// Adjacent fillets and chamfers then share the same boundary at their junction.
export function pickedGeometry(size,names,radius,chamfer){
  const half=size.toArray().map(x=>x/2);
  let faces=[];
  for(let axis=0;axis<3;axis++)for(const sign of [-1,1]){
    const face=[];
    for(const [a,b] of [[-1,-1],[-1,1],[1,1],[1,-1]]){
      const p=new Vector3();
      p.setComponent(axis,sign*half[axis]);
      p.setComponent((axis+1)%3,a*half[(axis+1)%3]);
      p.setComponent((axis+2)%3,b*half[(axis+2)%3]);face.push(p);
    }
    faces.push(face);
  }
  const tolerance=Math.max(...half)*1e-10;
  function clip(normal,limit){
    const next=[],cap=[];
    for(const face of faces){
      const polygon=[];
      for(let i=0;i<face.length;i++){
        const a=face[i],b=face[(i+1)%face.length];
        const da=normal.dot(a)-limit,db=normal.dot(b)-limit;
        if(da<=0)polygon.push(a);
        if((da>0)!==(db>0)){
          const p=a.clone().lerp(b,da/(da-db));polygon.push(p);
          if(!cap.some(q=>q.distanceTo(p)<=tolerance))cap.push(p);
        }
      }
      if(polygon.length>=3)next.push(polygon);
    }
    if(cap.length>=3){
      const center=cap.reduce((s,p)=>s.add(p),new Vector3()).divideScalar(cap.length);
      const x=cap[0].clone().sub(center).normalize(),y=normal.clone().cross(x);
      const angle=p=>Math.atan2(y.dot(p.clone().sub(center)),x.dot(p.clone().sub(center)));
      next.push(cap.sort((a,b)=>angle(a)-angle(b)));
    }
    faces=next;
  }
  for(const {axis,u,v,su,sv,name} of boxEdges){
    if(names.includes(name)){
      for(let j=1;j<12;j++){
        const a=Math.cos(j*Math.PI/24),b=Math.sin(j*Math.PI/24);
        const n=new Vector3().setComponent(u,su*a).setComponent(v,sv*b);
        clip(n,a*(half[u]-radius)+b*(half[v]-radius)+radius);
      }
    }
    if(chamfer?.distance){
      const zSign=u===2?su:sv;
      if(chamfer.edges==='all'||(axis!==2 && (chamfer.edges==='top')===(zSign>0))){
        clip(new Vector3().setComponent(u,su).setComponent(v,sv),half[u]+half[v]-chamfer.distance);
      }
    }
  }
  return new ConvexGeometry(faces.flat());
}
