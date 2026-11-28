import * as T from 'three';
// Plan world-space translations without changing geometry, rotation, or elevation.
export function arrangementPlan(objects,{mode='grid',columns=2,gapX=5,gapY=5,radius=50,startAngle=0}={}){
 if(objects.length<2)throw Error('Select two or more objects.');
 const bounds=objects.map(o=>{o.updateWorldMatrix(true,true);return new T.Box3().setFromObject(o)});
 if(bounds.some(b=>b.isEmpty()||![...b.min.toArray(),...b.max.toArray()].every(Number.isFinite)))throw Error('The selected objects need valid bounds.');
 const center=bounds.reduce((sum,b)=>sum.add(b.getCenter(new T.Vector3())),new T.Vector3()).divideScalar(objects.length);
 const sizes=bounds.map(b=>b.getSize(new T.Vector3()));
 let targets;
 if(mode==='grid'){
  if(!Number.isInteger(columns)||columns<1||columns>objects.length)throw Error('Columns must be a whole number from 1 to '+objects.length+'.');
  if(![gapX,gapY].every(v=>Number.isFinite(v)&&v>=0))throw Error('Enter nonnegative grid gaps.');
  const rows=Math.ceil(objects.length/columns),dx=Math.max(...sizes.map(s=>s.x))+gapX,dy=Math.max(...sizes.map(s=>s.y))+gapY;
  targets=objects.map((_,i)=>new T.Vector3(center.x+(i%columns-(columns-1)/2)*dx,center.y+(Math.floor(i/columns)-(rows-1)/2)*dy,0));
 }else if(mode==='circle'){
  if(!Number.isFinite(radius)||radius<=0||!Number.isFinite(startAngle))throw Error('Enter a positive radius and a valid start angle.');
  targets=objects.map((_,i)=>{const angle=T.MathUtils.degToRad(startAngle)+i*2*Math.PI/objects.length;return new T.Vector3(center.x+radius*Math.cos(angle),center.y+radius*Math.sin(angle),0)});
 }else throw Error('Choose Grid or Circle.');
 const targetCenter=targets.reduce((sum,p)=>sum.add(p),new T.Vector3()).divideScalar(targets.length);
 targets.forEach(target=>{target.x+=center.x-targetCenter.x;target.y+=center.y-targetCenter.y});
 return targets.map((target,i)=>{const current=bounds[i].getCenter(new T.Vector3());target.z=current.z;return {object:objects[i],delta:target.sub(current)}});
}
export function applyArrangement(plan){
 for(const {object,delta} of plan){object.updateWorldMatrix(true,false);const position=object.getWorldPosition(new T.Vector3()).add(delta);if(object.parent)object.parent.worldToLocal(position);object.position.copy(position);object.updateMatrixWorld(true)}
}
