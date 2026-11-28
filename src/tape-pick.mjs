import {EdgesGeometry,Vector3,Vector4,Matrix4,Vector2,Raycaster} from 'three';

const cache=new WeakMap();
const visibilityRay=new Raycaster();

// Measure projected pixel distances, then undo perspective interpolation so
// the chosen point lies on the actual 3D segment under the pointer.
export function snapTapeEdge(meshes,camera,width,height,x,y){
  const clip=new Matrix4(), a=new Vector4(), b=new Vector4();
  const candidates=[];
  for(const mesh of meshes){
    let vertices=cache.get(mesh.geometry);
    if(!vertices){
      const edges=new EdgesGeometry(mesh.geometry,15);
      vertices=edges.attributes.position.array;
      cache.set(mesh.geometry,vertices);
      edges.dispose();
    }
    clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(mesh.matrixWorld);
    for(let i=0;i<vertices.length;i+=6){
      a.set(vertices[i],vertices[i+1],vertices[i+2],1).applyMatrix4(clip);
      b.set(vertices[i+3],vertices[i+4],vertices[i+5],1).applyMatrix4(clip);
      if(a.w<=0||b.w<=0)continue;
      const ax=(a.x/a.w+1)*width/2,ay=(1-a.y/a.w)*height/2;
      const bx=(b.x/b.w+1)*width/2,by=(1-b.y/b.w)*height/2;
      if(x<Math.min(ax,bx)-10||x>Math.max(ax,bx)+10||y<Math.min(ay,by)-10||y>Math.max(ay,by)+10)continue;
      const dx=bx-ax,dy=by-ay,length=dx*dx+dy*dy;
      const t=length?Math.min(1,Math.max(0,((x-ax)*dx+(y-ay)*dy)/length)):0;
      for(const u of [0,1,t]){
        const corner=u===0||u===1;
        const distance=Math.hypot(ax+u*dx-x,ay+u*dy-y);
        if(distance>(corner?7:10))continue;
        const start=new Vector3().fromArray(vertices,i).applyMatrix4(mesh.matrixWorld);
        const end=new Vector3().fromArray(vertices,i+3).applyMatrix4(mesh.matrixWorld);
        const point=start.clone().lerp(end,u*a.w/((1-u)*b.w+u*a.w));
        const ndc=point.clone().project(camera);
        if(Math.abs(ndc.z)>1)continue;
        candidates.push({point,start,end,kind:corner?'Vertex':'Edge',rank:distance-(corner?8:0),ndc});
      }
    }
  }
  candidates.sort((p,q)=>p.rank-q.rank||p.ndc.z-q.ndc.z);
  for(const candidate of candidates){
    visibilityRay.setFromCamera(new Vector2(candidate.ndc.x,candidate.ndc.y),camera);
    const depth=visibilityRay.ray.origin.distanceTo(candidate.point);
    visibilityRay.far=Math.max(0,depth-Math.max(.001,depth*1e-5));
    if(!visibilityRay.intersectObjects(meshes,false).length)return candidate;
  }
  return null;
}
