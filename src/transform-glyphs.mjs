import * as T from 'three';
// Small scene-space sculptures: no texture, billboard, or background plate.
export function createTransformGlyph(mode,axis,color){
 const group=new T.Group();
 const material=new T.MeshBasicMaterial({color,depthTest:false,depthWrite:false});
 function mesh(geometry,position=new T.Vector3(),direction){const m=new T.Mesh(geometry,material);m.position.copy(position);if(direction)m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),direction);m.renderOrder=10000;group.add(m);return m}
 function rod(a,b,r=.035){const d=b.clone().sub(a);mesh(new T.CylinderGeometry(r,r,d.length(),8),a.clone().add(b).multiplyScalar(.5),d.normalize())}
 function arrow(direction){rod(direction.clone().multiplyScalar(-.52),direction.clone().multiplyScalar(.52));for(const sign of [-1,1])mesh(new T.ConeGeometry(.13,.28,10),direction.clone().multiplyScalar(sign*.62),direction.clone().multiplyScalar(sign))}
 if(mode==='rotate'){
  const arc=Math.PI*1.55,r=.59;
  mesh(new T.TorusGeometry(r,.065,8,32,arc));
  const tangent=new T.Vector3(-Math.sin(arc),Math.cos(arc),0);
  mesh(new T.ConeGeometry(.17,.35,12),new T.Vector3(r*Math.cos(arc),r*Math.sin(arc),0).addScaledVector(tangent,.08),tangent);
  // Ring plane is perpendicular to its rotation axis.
  if(axis==='X')group.rotation.y=Math.PI/2;
  if(axis==='Y')group.rotation.x=-Math.PI/2;
 }else{
  if(mode==='scale'){
   // Open cube with an actual diagonal expansion arrow through its center.
   for(let a=0;a<3;a++)for(const s of [-1,1])for(const t of [-1,1]){
    const p=new T.Vector3(),q=new T.Vector3();p.setComponent(a,-.44);q.setComponent(a,.44);
    p.setComponent((a+1)%3,s*.44);q.setComponent((a+1)%3,s*.44);p.setComponent((a+2)%3,t*.44);q.setComponent((a+2)%3,t*.44);rod(p,q,.022);
   }
   arrow(new T.Vector3(1,1,1).normalize());
  }else for(const direction of [new T.Vector3(1,0,0),new T.Vector3(0,1,0),new T.Vector3(0,0,1)])arrow(direction);
 }
 const root=new T.Group();root.add(group);root.userData.material=material;return root;
}
