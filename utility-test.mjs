import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import * as T from 'three';
import {initializeGenerators,generatorDefaults,buildParametricGeometry} from './src/parametric.mjs';
import {utilityDefinitions} from './src/utility-generators.mjs';
import {serializeObject,deserializeObject,retessellate} from './src/model.mjs';
import {preparePreviewGeometry} from './src/generator-preview.mjs';
const k=await Module();k.setup();initializeGenerators(k,{});
for(const kind of Object.keys(utilityDefinitions))for(const segments of [32,64]){
 const r=buildParametricGeometry(kind,generatorDefaults(kind,segments)),g=r.geometry;
 const edges=new Map();for(let i=0;i<g.index.count;i+=3)for(let j=0;j<3;j++){const a=g.index.getX(i+j),b=g.index.getX(i+(j+1)%3),key=[a,b].sort((a,b)=>a-b).join(':');edges.set(key,(edges.get(key)||0)+1)}
 assert([...edges.values()].every(n=>n===2),kind+' must be watertight');
 const mesh=new T.Mesh(g);mesh.userData={parametric:{kind,params:r.params,stats:r.stats}};const restored=deserializeObject(serializeObject(mesh));assert.equal(restored.userData.parametric.kind,kind);assert(r.stats.volumeMm3>0);console.log(kind,segments,r.stats.triangles);g.dispose();restored.geometry.dispose();
}
console.log('20 closed-mesh and save/restore scenarios passed');

for(const kind of ['knob','hinge','tray']){
 const {geometry}=buildParametricGeometry(kind,generatorDefaults(kind,64));
 const preview=preparePreviewGeometry(geometry);
 const {position,normal}=preview.attributes;
 assert.equal(position.count,geometry.index.count);
 const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
 const face=new T.Vector3(),shaded=new T.Vector3();
 let flatFaces=0,smoothedCorners=0;
 for(let i=0;i<position.count;i+=3){
  a.fromBufferAttribute(position,i);
  b.fromBufferAttribute(position,i+1).sub(a);
  c.fromBufferAttribute(position,i+2).sub(a);
  face.crossVectors(b,c).normalize();
  if(face.lengthSq()===0)continue;
  if(Math.abs(face.z)>0.99999)flatFaces++;
  for(let j=i;j<i+3;j++){
   const agreement=shaded.fromBufferAttribute(normal,j).dot(face);
   if(Math.abs(face.z)>0.99999)assert.ok(agreement>(kind==='hinge'?0.999:0.99999),kind+' must show flat horizontal faces');
   if(agreement<0.9999)smoothedCorners++;
  }
 }
 assert.ok(flatFaces>0);
 if(kind==='tray')assert.equal(smoothedCorners,0,'Tray walls and dividers must have flat faces');
 else assert.ok(smoothedCorners>0,kind+' must retain smooth curved surfaces');
 preview.dispose();
 geometry.dispose();
}
console.log('Knob, hinge and divided tray preview shading passed.');
