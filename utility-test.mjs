import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import * as T from 'three';
import {initializeGenerators,generatorDefaults,buildParametricGeometry} from './src/parametric.mjs';
import {utilityDefinitions} from './src/utility-generators.mjs';
import {serializeObject,deserializeObject,retessellate} from './src/model.mjs';
const k=await Module();k.setup();initializeGenerators(k,{});
for(const kind of Object.keys(utilityDefinitions))for(const segments of [32,64]){
 const r=buildParametricGeometry(kind,generatorDefaults(kind,segments)),g=r.geometry;
 const edges=new Map();for(let i=0;i<g.index.count;i+=3)for(let j=0;j<3;j++){const a=g.index.getX(i+j),b=g.index.getX(i+(j+1)%3),key=[a,b].sort((a,b)=>a-b).join(':');edges.set(key,(edges.get(key)||0)+1)}
 assert([...edges.values()].every(n=>n===2),kind+' must be watertight');
 const mesh=new T.Mesh(g);mesh.userData={parametric:{kind,params:r.params,stats:r.stats}};const restored=deserializeObject(serializeObject(mesh));assert.equal(restored.userData.parametric.kind,kind);assert(r.stats.volumeMm3>0);console.log(kind,segments,r.stats.triangles);g.dispose();restored.geometry.dispose();
}
console.log('20 closed-mesh and save/restore scenarios passed');
