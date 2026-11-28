import * as T from 'three';
export const curvedTypes=new Set(['Circle','Cylinder','Cone','Sphere','Torus']);
export function checkedSegments(value){const n=Number(value);if(!Number.isInteger(n)||n<8||n>512)throw Error('Curve segments must be a whole number from 8 to 512.');return n}
export function primitiveGeometry(type,segments=128,legacy=false){let g;const n=checkedSegments(segments);switch(type){case'Polygon':g=polygonGeometry(6);break;case'Box':case'Rectangle':g=new T.BoxGeometry(20,20,type==='Rectangle'?2:20);break;case'Sphere':g=new T.SphereGeometry(10,n,legacy?24:Math.max(4,Math.round(n/2)));break;case'Cylinder':case'Circle':case'Cone':case'Pyramid':g=new T.CylinderGeometry(type==='Cone'||type==='Pyramid'?0:10,10,type==='Circle'?2:20,type==='Pyramid'?4:n);g.rotateX(Math.PI/2);break;case'Torus':g=new T.TorusGeometry(10,3,legacy?16:Math.max(8,Math.round(n/4)),n);break;case'Wedge':g=new T.CylinderGeometry(10,10,20,3);g.rotateX(Math.PI/2);break;default:throw Error('Unknown shape type.')}return g}
let legacyShapes;
export function primitiveInfo(o){
 if(o.userData.primitiveType)return {type:o.userData.primitiveType,segments:o.userData.segments||128};
 if(!o.isMesh||o.userData.importedSTL||o.userData.sources||o.userData.parametric)return null;
 // Older projects stored raw meshes. Recognize only an exact primitive vertex layout,
 // rather than guessing from a name the user may have changed.
 if(!legacyShapes)legacyShapes=['Box','Rectangle','Cylinder','Circle','Cone','Pyramid','Sphere','Torus','Wedge'].map(type=>{const segments=type==='Sphere'?40:type==='Torus'?64:48;const g=primitiveGeometry(type,segments,true);return {type,segments,g}});
 const values=o.geometry.attributes.position?.array;if(!values)return null;
 for(const sample of legacyShapes){const p=sample.g.attributes.position.array;if(p.length!==values.length)continue;let equal=true;for(let i=0;i<p.length;i++)if(Math.abs(p[i]-values[i])>1e-6){equal=false;break}if(equal){o.userData.primitiveType=sample.type;if(curvedTypes.has(sample.type))o.userData.segments=sample.segments;return {type:sample.type,segments:sample.segments}}}
 return null;
}
export function regeneratePrimitive(o,segments){const info=primitiveInfo(o);if(!info||!curvedTypes.has(info.type))return false;const g=primitiveGeometry(info.type,segments);o.geometry.computeBoundingBox();g.computeBoundingBox();const old=o.geometry.boundingBox,newBounds=g.boundingBox;const oldSize=old.getSize(new T.Vector3()),newSize=newBounds.getSize(new T.Vector3());const oldCenter=old.getCenter(new T.Vector3()),newCenter=newBounds.getCenter(new T.Vector3());g.translate(-newCenter.x,-newCenter.y,-newCenter.z);g.scale(oldSize.x/newSize.x,oldSize.y/newSize.y,oldSize.z/newSize.z);g.translate(oldCenter.x,oldCenter.y,oldCenter.z);o.geometry.dispose();o.geometry=g;o.userData.segments=segments;return true}


export function checkedSides(value){
 const n=Number(value);
 if(!Number.isInteger(n)||n<3||n>32)throw Error('Use a whole number from 3 to 32 sides.');
 return n;
}
export function polygonGeometry(sides=6){
 const g=new T.CylinderGeometry(10,10,20,checkedSides(sides),1,false);
 g.rotateX(Math.PI/2);
 g.computeBoundingBox();
 const center=g.boundingBox.getCenter(new T.Vector3());
 g.translate(-center.x,-center.y,-center.z);
 return g;
}
export function changePolygonSides(o,value){
 const sides=checkedSides(value);
 if(o.userData.primitiveType!=='Polygon')return false;
 const g=polygonGeometry(sides);
 o.geometry.computeBoundingBox();g.computeBoundingBox();
 const old=o.geometry.boundingBox, size=old.getSize(new T.Vector3()), center=old.getCenter(new T.Vector3());
 const next=g.boundingBox.getSize(new T.Vector3());
 g.scale(size.x/next.x,size.y/next.y,size.z/next.z);
 g.translate(center.x,center.y,center.z);
 o.geometry.dispose();o.geometry=g;o.userData.sides=sides;
 return true;
}
