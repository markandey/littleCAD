import Module from 'manifold-3d';
import wasmBinary from 'manifold-3d/manifold.wasm';
import regular from '@fontsource/roboto/files/roboto-latin-400-normal.woff';
import bold from '@fontsource/roboto/files/roboto-latin-700-normal.woff';
import opentype from 'opentype.js';
import {initializeGenerators} from './parametric.mjs';
let loading;
const buffer=bytes=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
export function ensureGenerators(){if(!loading)loading=(async()=>{const module=await Module({wasmBinary,locateFile:()=> 'embedded-manifold.wasm'});module.setup();initializeGenerators(module,{regular:opentype.parse(buffer(regular)),bold:opentype.parse(buffer(bold))});return module})().catch(e=>{loading=null;throw e});return loading}
