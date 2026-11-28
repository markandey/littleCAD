import assert from 'node:assert/strict';
import * as T from 'three';
import {polygonGeometry,changePolygonSides,checkedSides} from './src/shapes.mjs';
import {serializeObject,deserializeObject,curveSegments,retessellate,meshVolume} from './src/model.mjs';
for(const sides of [3,5,6,8,32]){
 const o=new T.Mesh(polygonGeometry(sides));o.userData={primitiveType:'Polygon',sides};
 assert.equal(o.geometry.index.count/3,4*sides);
 assert.ok(meshVolume(o.geometry)>0);
 o.position.set(12,-8,10);o.rotation.set(.2,.3,.5);o.scale.set(2,3,4);
 const bounds=()=>{o.geometry.computeBoundingBox();return o.geometry.boundingBox.getSize(new T.Vector3()).toArray()};
 const before=bounds(),matrix=o.matrix.clone();o.updateMatrix();const transform=o.matrix.toArray();
 changePolygonSides(o,5);
 bounds().forEach((x,i)=>assert.ok(Math.abs(x-before[i])<1e-5));
 o.updateMatrix();assert.deepEqual(o.matrix.toArray(),transform);
 const restored=deserializeObject(serializeObject(o));assert.equal(restored.userData.sides,5);
 assert.deepEqual(curveSegments(restored),[]);
 for(const detail of [32,64,128]){
  const exported=retessellate(restored,detail,{cap:true});
  assert.equal(exported.userData.sides,5);
  assert.equal(exported.geometry.index.count/3,20);
 }
}
for(const value of [2,33,5.5,NaN])assert.throws(()=>checkedSides(value));
console.log('Polygon side counts, resizing, project roundtrip and export quality passed.');
