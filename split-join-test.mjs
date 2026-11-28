import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import * as T from 'three';
import {splitSolid} from './src/split-join.mjs';
import {serializeObject,deserializeObject,meshVolume,disposeModel} from './src/model.mjs';
const k=await Module();k.setup();
const box=new T.BoxGeometry(40,50,60);
const opts={position:0,count:2,diameter:5,depth:6,clearance:.2,chamfer:.5};
function closed(g){const m=new k.Mesh({numProp:3,vertProperties:new Float32Array(g.attributes.position.array),triVerts:new Uint32Array(g.index.array)});m.merge();const s=new k.Manifold(m);assert.equal(s.status(),'NoError');return s}
for(const axis of ['x','y','z'])for(const connector of ['none','round','square']){
 const r=splitSolid(k,box,{...opts,axis,connector});assert.equal(r.geometries.length,2);assert.equal(r.centers.length,connector==='none'?0:2);
 const [a,b]=r.geometries.map(closed),overlap=k.Manifold.intersection([a,b]);
 assert(overlap.volume()<1e-5,'assembled pieces must not collide');
 assert(a.volume()>0&&b.volume()>0);
 if(connector==='none')assert(Math.abs(a.volume()+b.volume()-120000)<.001);
 else assert(a.boundingBox().max['xyz'.indexOf(axis)]>5.9);
 const mesh=new T.Mesh(r.geometries[0]);mesh.userData={splitPart:{id:'test',index:0,options:opts}};const restored=deserializeObject(serializeObject(mesh));assert.equal(restored.userData.splitPart.id,'test');assert(meshVolume(restored.geometry)>0);disposeModel(restored);
 overlap.delete();a.delete();b.delete();r.geometries.forEach(g=>g.dispose());
}
assert.throws(()=>splitSolid(k,box,{...opts,axis:'x',position:100,connector:'none'}),/inside/);
const thin=new T.BoxGeometry(40,40,2);
assert.throws(()=>splitSolid(k,thin,{...opts,axis:'x',connector:'round'}),/too small|supported/);
box.dispose();thin.dispose();
console.log('Nine axis/connector combinations, collision checks, closed meshes, save/restore and invalid cut checks passed.');
