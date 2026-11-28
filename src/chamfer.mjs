import {pickedGeometry} from './picked-edges.mjs';
import {Vector3,BoxGeometry} from 'three';
import {ConvexGeometry} from 'three/addons/geometries/ConvexGeometry.js';

export function chamferLimit(size,edges){
  return Math.min(size.x/2,size.y/2,size.z/(edges==='all'?2:1));
}

// Cross-sections are built in box-local millimeters. Each rim section
// offsets the rounded outline inward, including around a single rounded corner.
function roundedChamfer(size,rounding,edges,d){
  const [w,h,z]=size.toArray().map(n=>n/2);
  const {mode,corner='all'}=rounding;
  const r=Math.min(rounding.radius,mode==='xy'?Math.min(w,h):mode==='xz'?Math.min(w,z):mode==='yz'?Math.min(h,z):Math.min(w,h,z));
  const top=edges!=='bottom',bottom=edges!=='top';
  const heights=new Set([-z,z]);
  if(top)heights.add(z-d);
  if(bottom)heights.add(-z+d);
  if(mode!=='xy'){
    for(let j=0;j<=12;j++){
      const height=z-r+r*Math.sin(j*Math.PI/24);
      heights.add(height);heights.add(-height);
    }
  }
  const points=[];
  for(const height of heights){
    const inset=Math.max(0,top?height-z+d:0,bottom?-height-z+d:0);
    const rise=Math.max(0,Math.abs(height)-(z-r));
    const arc=Math.sqrt(Math.max(0,r*r-rise*rise));
    for(const [i,[sx,sy]] of [[1,1],[-1,1],[-1,-1],[1,-1]].entries()){
      let x=w-inset,y=h-inset,radius=0;
      const side=mode==='xz'?sx:sy;
      const faceCorner=height>=0?(side>0?0:1):(side>0?3:2);
      if(mode==='all'){
        x=Math.min(x,w-r+arc);y=Math.min(y,h-r+arc);
        radius=Math.max(0,Math.min(arc,r-inset));
      }else if(mode==='xy'){
        if(corner==='all'||corner===String(i))radius=Math.max(0,r-inset);
      }else if(corner==='all'||corner===String(faceCorner)){
        if(mode==='xz')x=Math.min(x,w-r+arc);
        else y=Math.min(y,h-r+arc);
      }
      // The diagonal cut also bevels vertical edges in All edges mode.
      const limit=w+h-d-inset;
      const outline=[];
      for(let j=0;j<=(radius?12:0);j++){
        const angle=j*Math.PI/24;
        outline.push([x-radius+radius*Math.cos(angle),y-radius+radius*Math.sin(angle)]);
      }
      outline.unshift([x,0]);outline.push([0,y]);
      for(let j=0;j<outline.length;j++){
        const [a,b]=outline[j];
        if(edges!=='all'||a+b<=limit)points.push(new Vector3(sx*a,sy*b,height));
        if(edges==='all'&&j){
          const [u,v]=outline[j-1],start=u+v-limit,end=a+b-limit;
          if(start*end<0){
            const t=start/(start-end);
            points.push(new Vector3(sx*(u+t*(a-u)),sy*(v+t*(b-v)),height));
          }
        }
      }
    }
  }
  return new ConvexGeometry(points);
}

// Generate the convex hull in physical dimensions so a resized box still has 45° bevels.
export function chamferGeometry(mesh,edges,distance){
  mesh.geometry.computeBoundingBox();
  const bounds=mesh.geometry.boundingBox,center=bounds.getCenter(new Vector3());
  const scale=mesh.getWorldScale(new Vector3());
  scale.set(Math.abs(scale.x),Math.abs(scale.y),Math.abs(scale.z));
  const size=bounds.getSize(new Vector3()).multiply(scale);
  const [w,h,z]=size.toArray().map(v=>v/2);
  const limit=chamferLimit(size,edges);
  const d=distance<limit?distance:limit*.99999;
  let geometry;
  if(mesh.userData.rounding?.mode==='picked'){
    const r=mesh.userData.rounding;
    geometry=pickedGeometry(size,r.corner,r.radius,{edges,distance:d});
  }else if(mesh.userData.rounding)geometry=roundedChamfer(size,mesh.userData.rounding,edges,d);
  else if(d===0)geometry=new BoxGeometry(size.x,size.y,size.z);
  else{
    const points=[];
    for(const i of [-1,1])for(const j of [-1,1])for(const k of [-1,1]){
      const point=(x,y,height)=>points.push(new Vector3(i*x,j*y,k*height));
      if(edges==='all'){
        point(w,h-d,z-d);point(w-d,h,z-d);point(w-d,h-d,z);
      }else if((edges==='top')===(k===1)){
        point(w,h,z-d);point(w-d,h-d,z);
      }else point(w,h,z);
    }
    geometry=new ConvexGeometry(points);
  }
  geometry.scale(1/scale.x,1/scale.y,1/scale.z);
  geometry.translate(center.x,center.y,center.z);
  return {geometry,distance:d};
}
