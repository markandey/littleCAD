import Module from 'manifold-3d';
import wasmBinary from 'manifold-3d/manifold.wasm';
import {convertImage} from './image-geometry.mjs';
let loading;
self.onmessage=async({data})=>{
 const {id,image,params,vectorArt}=data;
 try{
  if(!loading)loading=Module({wasmBinary,locateFile:()=> 'embedded-manifold.wasm'}).then(m=>{m.setup();return m});
  const result=convertImage(await loading,image,params,vectorArt);
  self.postMessage({id,result},[result.positions.buffer,result.indices.buffer]);
 }catch(error){self.postMessage({id,error:error.message||String(error)})}
};
