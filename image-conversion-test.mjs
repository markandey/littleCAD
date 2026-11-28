import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import * as T from 'three';
import {STLExporter} from 'three/addons/exporters/STLExporter.js';
import {convertImage,hilbertPoint,imageDefaults} from './src/image-geometry.mjs';
import {serializeObject,deserializeObject,booleanGeometry,disposeModel} from './src/model.mjs';
import {initializeGenerators} from './src/parametric.mjs';
const k=await Module();k.setup();initializeGenerators(k,{});
const width=24,height=16,rgba=new Uint8ClampedArray(width*height*4);
for(let y=0;y<height;y++)for(let x=0;x<width;x++){const i=(y*width+x)*4;rgba.set([Math.round(x/(width-1)*255),Math.round(y/(height-1)*255),90,255],i)}
const image={width,height,rgba},base={...imageDefaults,width:60,base:1.2,resolution:24,smoothing:1,iteration:3};
function check(result,label){
 const {positions,indices,stats}=result;assert(positions.length>0&&indices.length>0,label);assert(positions.every(Number.isFinite));assert(stats.volume>0);
 const raw=new k.Mesh({numProp:3,vertProperties:positions,triVerts:indices});raw.merge();const solid=new k.Manifold(raw);assert.equal(solid.status(),'NoError',label);assert(solid.volume()>0);solid.delete();
 const edges=new Map();for(let i=0;i<indices.length;i+=3)for(let j=0;j<3;j++){const a=indices[i+j],b=indices[i+(j+1)%3],key=a<b?a+':'+b:b+':'+a;edges.set(key,(edges.get(key)||0)+1)}
 assert([...edges.values()].every(n=>n===2),label+' closed topology');
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(positions,3));g.setIndex(new T.BufferAttribute(indices,1));g.computeVertexNormals();g.computeBoundingBox();
 const o=new T.Mesh(g);o.userData={recipePart:true,imageConversion:{source:{format:'png',url:'data:image/png;base64,TEST'},params:result.params}};
 const restored=deserializeObject(serializeObject(o));assert.equal(restored.userData.imageConversion.params.mode,result.params.mode);
 const exported=new STLExporter().parse(restored,{binary:true});assert.equal(exported.getUint32(80,true),indices.length/3);
 const cutter=new T.Mesh(new T.BoxGeometry(10,10,10));cutter.userData={hole:true};const sliced=booleanGeometry([restored,cutter],'union',true);assert(sliced.index.count>0);sliced.dispose();
 disposeModel(cutter);disposeModel(restored);disposeModel(o);console.log(label,stats.triangles,'triangles',stats.size.map(n=>n.toFixed(2)).join(' × '));
}
for(const mode of ['standard','hilbert','lithophane','relief','halftone','pixel'])check(convertImage(k,image,{...base,mode}),mode);
for(const hilbertStyle of ['height','density'])check(convertImage(k,image,{...base,mode:'hilbert',hilbertStyle}),hilbertStyle);
check(convertImage(k,image,{...base,mode:'lithophane',curve:90}), 'curved lithophane');
check(convertImage(k,image,{...base,mode:'halftone',dotShape:'square'}),'square halftone');
check(convertImage(k,image,{...base,mode:'pixel',spacing:0}),'zero-spacing pixel blocks');
const art={minX:0,minY:0,width:10,height:10,polygons:[[[0,0],[10,0],[10,10],[0,10]],[[3,3],[3,7],[7,7],[7,3]]]};
const exact=convertImage(k,image,{...base,mode:'standard',width:20,base:0,depth:3,vector:true},art);assert(Math.abs(exact.stats.volume-(400-64)*3)<.01);check(exact,'exact SVG with hole');
for(let o=1;o<=5;o++){const points=Array.from({length:4**o},(_,i)=>hilbertPoint(o,i));assert.equal(new Set(points.map(p=>p.join(','))).size,points.length);for(let i=1;i<points.length;i++)assert.equal(Math.abs(points[i][0]-points[i-1][0])+Math.abs(points[i][1]-points[i-1][1]),1)}
assert.throws(()=>convertImage(k,image,{...base,mode:'halftone',base:0}),/base/);
console.log('All six modes plus variants, manifold topology, Boolean subtraction, STL and editable save roundtrips passed.');
