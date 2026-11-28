import assert from 'node:assert/strict';
import * as T from 'three';import {STLExporter} from 'three/addons/exporters/STLExporter.js';
import {primitiveGeometry,primitiveInfo,checkedSegments} from './src/shapes.mjs';
import {defaults,normalizeSettings,toDisplay,toMillimeters,gridPoints} from './src/workspace.mjs';
import {buildGroup,retessellate,curveSegments,serializeObject,deserializeObject,meshVolume,groupSources,setMeshPreview,refreshMaterial} from './src/model.mjs';
const close=(a,b,tolerance=.001)=>assert.ok(Math.abs(a-b)<tolerance,`${a} != ${b}`);
assert.deepEqual([defaults().widthMm,defaults().depthMm],[256,256]);close(toMillimeters(1,'in'),25.4);close(toDisplay(25.4,'in'),1);close(toMillimeters(toDisplay(256,'in'),'in'),256);assert.throws(()=>normalizeSettings({widthMm:0}));assert.throws(()=>checkedSegments(513));assert.throws(()=>checkedSegments(15.5));
const grid=gridPoints(300,200,1);for(let i=0;i<grid.length;i+=3){assert.ok(Math.abs(grid[i])<=150.00001);assert.ok(Math.abs(grid[i+1])<=100.00001)}
const mesh=(type,n=32)=>{const o=new T.Mesh(primitiveGeometry(type,n));o.userData={name:type,primitiveType:type,segments:n,color:'#9bb875',hole:false};return o};
let checks=0;
for(const type of ['Cylinder','Circle','Cone','Sphere','Torus']){
 const o=mesh(type,17);o.position.set(13,-7,23);o.scale.set(3,2,1.5);o.rotation.z=.4;o.updateMatrixWorld(true);const before=new T.Box3().setFromObject(o);const fine=retessellate(o,256);const after=new T.Box3().setFromObject(fine); // bbox of transformed triangles can differ for odd subdivisions; local bbox remains fixed.
 o.geometry.computeBoundingBox();fine.geometry.computeBoundingBox();close(o.geometry.boundingBox.min.distanceTo(fine.geometry.boundingBox.min),0);close(o.geometry.boundingBox.max.distanceTo(fine.geometry.boundingBox.max),0);assert.deepEqual(fine.position.toArray(),o.position.toArray());assert.ok(fine.geometry.attributes.position.count>o.geometry.attributes.position.count);assert.deepEqual(curveSegments(fine),[256]);
 const restored=deserializeObject(serializeObject(fine));assert.deepEqual(curveSegments(restored),[256]);checks++;
}
// Old raw-geometry projects remain editable, even after the user renamed a shape.
const old=new T.Mesh(primitiveGeometry('Cylinder',48,true));old.userData={name:'My custom spacer'};const serialized={geometry:new T.BufferGeometry().copy(old.geometry).toJSON(),matrix:new T.Matrix4().toArray(),data:old.userData};const migrated=deserializeObject(serialized);assert.equal(primitiveInfo(migrated).type,'Cylinder');assert.deepEqual(curveSegments(retessellate(migrated,128)),[128]);checks++;
const plate=new T.Mesh(new T.BoxGeometry(50,40,8));plate.position.z=4;plate.userData={color:'#9bb875'};const hole=mesh('Cylinder',24);hole.userData.hole=true;hole.position.z=4;
const group=buildGroup([plate,hole],'union');group.position.add(new T.Vector3(30,20,8));group.rotation.z=.4;group.scale.set(1.5,1.5,1.5);group.updateMatrixWorld(true);const fine=retessellate(group,256);assert.deepEqual(curveSegments(fine),[256]);assert.equal(groupSources(fine).length,2);const coarseBounds=new T.Box3().setFromObject(group),fineBounds=new T.Box3().setFromObject(fine);close(coarseBounds.min.distanceTo(fineBounds.min),0,.01);close(coarseBounds.max.distanceTo(fineBounds.max),0,.01);assert.ok(meshVolume(fine.geometry)>0);checks++;
const nested=buildGroup([buildGroup([mesh('Circle',32),mesh('Sphere',32)],'bundle'),plate],'bundle');const rebuilt=retessellate(nested,128);assert.deepEqual(curveSegments(rebuilt),[128,128]);checks++;
const cylinder=mesh('Cylinder',256);cylinder.updateMatrixWorld(true);const binary=new STLExporter().parse(cylinder,{binary:true});assert.equal(binary.getUint32(80,true),1024);assert.equal(binary.byteLength,84+1024*50);checks++;
setMeshPreview([cylinder],'wireframe');assert.equal(cylinder.material.wireframe,true);setMeshPreview([cylinder],'facets');assert.equal(cylinder.material.flatShading,true);assert.equal(cylinder.material.wireframe,false);setMeshPreview([cylinder],'smooth');assert.equal(cylinder.material.flatShading,false);checks++;
console.log(`${checks} curve-resolution scenarios passed, plus 256 mm defaults, rectangular grids, unit conversion and settings validation.`);
