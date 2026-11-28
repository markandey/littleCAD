import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import * as T from 'three';
import {STLExporter} from 'three/addons/exporters/STLExporter.js';
import {STLLoader} from 'three/addons/loaders/STLLoader.js';
import {initializeGenerators,generatorDefaults,generatorDefinitions,buildParametricGeometry,validateGenerator} from './src/parametric.mjs';
import {buildGroup,serializeObject,deserializeObject,retessellate,curveSegments} from './src/model.mjs';
const engine=await Module();engine.setup();initializeGenerators(engine,{});
function assertClosed(g){const count=new Map(),p=g.attributes.position,idx=g.index;for(let i=0;i<idx.count;i+=3){const v=[0,1,2].map(j=>idx.getX(i+j));for(let j=0;j<3;j++){const edge=[v[j],v[(j+1)%3]].sort((a,b)=>a-b).join(':');count.set(edge,(count.get(edge)||0)+1)}}assert.ok([...count.values()].every(x=>x===2),'Every indexed edge must join two triangles');assert.ok([...p.array].every(Number.isFinite));}
let checks=0;
for(const kind of ['human','dinosaur']){
 assert.ok(generatorDefinitions[kind].fields.length>3);
 const defaults=generatorDefaults(kind,32),result=buildParametricGeometry(kind,defaults);assertClosed(result.geometry);assert.ok(result.stats.volumeMm3>0);assert.equal(result.stats.closed,true);checks++;
 const figure=new T.Mesh(result.geometry);figure.position.z=-result.geometry.boundingBox.min.z;figure.userData={name:kind,parametric:{kind,params:result.params,stats:result.stats}};figure.updateMatrixWorld(true);
 const kernelMesh=new engine.Mesh({numProp:3,vertProperties:new Float32Array(result.geometry.attributes.position.array),triVerts:new Uint32Array(result.geometry.index.array)});const solid=new engine.Manifold(kernelMesh);assert.equal(solid.status(),'NoError');const components=solid.decompose();assert.equal(components.length,1,'Character parts must be fused into one body');components.forEach(x=>x.delete());solid.delete();checks++;
 if(kind==='human')assert.ok(Math.abs(result.geometry.boundingBox.max.z-result.geometry.boundingBox.min.z-defaults.height)<1e-4);
 const variant=buildParametricGeometry(kind,{...defaults,...(kind==='human'?{height:100,pose:'outstretched',build:'sturdy'}:{neckLength:60,tailLength:60,build:'slender'})});assertClosed(variant.geometry);assert.notEqual(variant.stats.volumeMm3,result.stats.volumeMm3);checks++;
 const restored=deserializeObject(serializeObject(figure));assert.equal(restored.userData.parametric.kind,kind);assertClosed(restored.geometry);const fine=retessellate(figure,48);assert.deepEqual(curveSegments(fine),[48]);assertClosed(fine.geometry);checks++;
 const base=new T.Mesh(new T.BoxGeometry(kind==='human'?45:160,kind==='human'?35:60,5));base.position.z=2;const group=buildGroup([figure,base],'union');assertClosed(group.geometry);checks++;
 const cutter=new T.Mesh(new T.CylinderGeometry(2,2,500,16).rotateX(Math.PI/2));cutter.position.z=figure.position.z;cutter.userData.hole=true;const drilled=buildGroup([figure,cutter],'union');assertClosed(drilled.geometry);checks++;
 const output=new T.Group();output.add(restored);const stl=new STLExporter().parse(output,{binary:true});assert.equal(stl.byteLength,84+stl.getUint32(80,true)*50);const reread=new STLLoader().parse(stl.buffer);assert.ok(reread.attributes.position.count>0);checks++;
 console.log(kind,result.stats.triangles,variant.stats.triangles);
}
assert.throws(()=>validateGenerator('human',{height:1}),/height/);assert.throws(()=>validateGenerator('dinosaur',{tailLength:1000}),/tailLength/);
console.log(checks+' character scenarios passed: closed manifold single bodies, parameters, precise human height, serialization, resolution, base union, holes and STL roundtrip.');

// Prove a new registry maker requires no dispatch edits.
generatorDefinitions.extensionProbe={name:'Extension probe',curved:true,defaults:segments=>({radius:5,segments}),fields:[['radius','Radius','length']],validate:p=>{if(p.radius<=0)throw Error('Positive radius required');return p},build:(p,{Manifold},own)=>own(Manifold.sphere(p.radius,p.segments))};
const extension=buildParametricGeometry('extensionProbe',{radius:7,segments:16});assertClosed(extension.geometry);assert.ok(extension.stats.volumeMm3>0);delete generatorDefinitions.extensionProbe;console.log('Registry extension callback validation/build passed without dispatch changes.');
