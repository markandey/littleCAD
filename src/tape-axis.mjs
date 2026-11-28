import {Vector3} from 'three';

const directions=[new Vector3(1,0,0),new Vector3(0,1,0),new Vector3(0,0,1)];
const names=['X','Y','Z'];

// Rank the visible axes by pointer distance in pixels. Intersect the pointer
// ray with the chosen axis in closest-approach terms to retain perspective.
export function constrainTape(anchor,ray,camera,width,height,pixel,feature,previous){
  const origin=anchor.clone().project(camera);
  const viewDirection=camera.getWorldDirection(new Vector3());
  const displacement=ray.origin.clone().sub(anchor);
  const probe=Math.max(0.001,anchor.distanceTo(camera.position)*0.001);
  let best=null;
  directions.forEach((axis,i)=>{
    const alignment=ray.direction.dot(axis);
    const denominator=1-alignment*alignment;
    if(denominator<0.0025 || Math.abs(viewDirection.dot(axis))>0.9999)return;
    const end=anchor.clone().addScaledVector(axis,probe).project(camera);
    const dx=(end.x-origin.x)*width/2,dy=(origin.y-end.y)*height/2;
    const length=Math.hypot(dx,dy);
    if(length<1e-7)return;
    const mx=pixel.x-(origin.x+1)*width/2,my=pixel.y-(1-origin.y)*height/2;
    const score=Math.abs(dx*my-dy*mx)/length-(names[i]===previous?2:0);
    if(best && best.score<=score)return;
    const distance=(displacement.dot(axis)-alignment*displacement.dot(ray.direction))/denominator;
    const point=anchor.clone().addScaledVector(axis,distance);
    if(feature && (feature.kind==='Vertex'||feature.kind==='Edge')){
      const exact=anchor.clone().setComponent(i,feature.point.getComponent(i));
      const p=exact.clone().project(camera);
      if(Math.hypot((p.x+1)*width/2-pixel.x,(1-p.y)*height/2-pixel.y)<=10)point.copy(exact);
    }
    best={point,axis:names[i],kind:names[i]+' axis',score};
  });
  return best;
}
