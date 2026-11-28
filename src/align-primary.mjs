import {Box3,Vector3} from 'three';

export function alignToPrimary(objects,primary,axis,edge,offset=0){
  const bounds=new Box3();
  function coordinate(object){
    bounds.setFromObject(object,true);
    if(edge===0)return bounds.min[axis];
    if(edge===2)return bounds.max[axis];
    return (bounds.min[axis]+bounds.max[axis])/2;
  }
  const target=coordinate(primary)+offset;
  for(const object of objects){
    if(object===primary)continue;
    const position=object.getWorldPosition(new Vector3());
    position[axis]+=target-coordinate(object);
    if(object.parent)object.parent.worldToLocal(position);
    object.position.copy(position);
    object.updateMatrixWorld(true);
  }
}
