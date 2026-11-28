import {pickedGeometry} from './picked-edges.mjs';
import {BoxGeometry, ExtrudeGeometry, Shape, Vector3} from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

const planes={xy:['x','y','z'],xz:['x','z','y'],yz:['y','z','x']};
export function radiusLimit(size,mode){
  const axes=planes[mode]?.slice(0,2) || ['x','y','z'];
  return Math.min(...axes.map(axis=>size[axis]))/2;
}
export function roundBox(mesh,mode,requested,corner='all'){
  mesh.geometry.computeBoundingBox();
  const bounds=mesh.geometry.boundingBox;
  const center=bounds.getCenter(new Vector3());
  const scale=mesh.getWorldScale(new Vector3());
  scale.set(Math.abs(scale.x),Math.abs(scale.y),Math.abs(scale.z));
  const size=bounds.getSize(new Vector3()).multiply(scale);
  const radius=Math.min(requested,radiusLimit(size,mode));
  let geometry;
  if(mode==='none'||!radius){
    geometry=new BoxGeometry(size.x,size.y,size.z);
    delete mesh.userData.rounding;
  }else{
    if(mode==='picked'){
      geometry=pickedGeometry(size,corner,radius);
    }else if(mode==='all'){
      geometry=new RoundedBoxGeometry(size.x,size.y,size.z,6,radius);
      // At the limiting radius the straight strips collapse to zero width.
      if(radius===radiusLimit(size,mode)){
        const vertices=geometry.getAttribute('position'),indices=[];
        const a=new Vector3(),b=new Vector3(),c=new Vector3();
        for(let i=0;i<vertices.count;i+=3){
          a.fromBufferAttribute(vertices,i);
          b.fromBufferAttribute(vertices,i+1).sub(a);
          c.fromBufferAttribute(vertices,i+2).sub(a);
          if(b.cross(c).lengthSq()>0)indices.push(i,i+1,i+2);
        }
        geometry.clearGroups();
        geometry.setIndex(indices);
      }
    }else{
      const [u,v,depth]=planes[mode], outline=new Shape();
      const w=size[u]/2,h=size[v]/2;
      const corners=[[1,1],[-1,1],[-1,-1],[1,-1]];
      let previous;
      corners.forEach(([x,y],i)=>{
        const r=corner==='all'||corner===String(i)?radius:0;
        for(let j=0;j<=(r?12:0);j++){
          const angle=(i+j/12)*Math.PI/2;
          const px=x*(w-r)+r*Math.cos(angle),py=y*(h-r)+r*Math.sin(angle);
          if(previous&&Math.hypot(px-previous[0],py-previous[1])<1e-10)continue;
          if(previous)outline.lineTo(px,py);else outline.moveTo(px,py);
          previous=[px,py];
        }
      });
      outline.closePath();
      geometry=new ExtrudeGeometry(outline,{depth:size[depth],bevelEnabled:false});
      geometry.translate(0,0,-size[depth]/2);
      if(mode==='xz')geometry.rotateX(Math.PI/2);
      if(mode==='yz'){geometry.rotateX(Math.PI/2);geometry.rotateZ(Math.PI/2)}
    }
    mesh.userData.rounding={mode,radius,corner};
  }
  geometry.scale(1/scale.x,1/scale.y,1/scale.z);
  geometry.translate(center.x,center.y,center.z);
  mesh.geometry.dispose();
  mesh.geometry=geometry;
}
