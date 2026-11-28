import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import {analyzeImage,smartImageParams,smartDefaults} from './src/image-smart.mjs';
import {convertImage,imageParams,imageDefaults} from './src/image-geometry.mjs';
const make=(fn,w=40,h=30)=>{const rgba=new Uint8ClampedArray(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const v=fn(x,y);rgba.set([v,v,v,255],(y*w+x)*4)}return {width:w,height:h,rgba}};
const smooth=make((x,y)=>Math.round(x/39*255)),busy=make((x,y)=>(x+y)%2?0:255),portrait=make((x,y)=>x<20?40:220);
const a=analyzeImage(smooth),b=analyzeImage(busy),c=analyzeImage(portrait);
assert(b.complexity>a.complexity);assert(c.threshold>.35&&c.threshold<.65);assert.equal(a.aspect,.75);
const base={...imageDefaults,width:70,vector:false,nozzle:.4};
assert(smartImageParams(base,b).resolution>smartImageParams(base,a).resolution);
assert(smartImageParams(base,c,'quick').resolution<smartImageParams(base,c,'fine').resolution);
assert(smartImageParams({...base,width:10,nozzle:1},b).resolution<smartImageParams(base,b).resolution);
const hilbert={...base,mode:'hilbert'};assert(smartImageParams(hilbert,c,'balanced',{...smartDefaults,detail:100}).iteration>smartImageParams(hilbert,c,'balanced',{...smartDefaults,detail:0}).iteration);
assert(smartImageParams(hilbert,c,'balanced',{...smartDefaults,thickness:100}).minLine>=smartImageParams(hilbert,c,'balanced',{...smartDefaults,thickness:0}).minLine);
const k=await Module();k.setup();
for(const mode of ['standard','hilbert','lithophane','relief','halftone','pixel']){
 for(const preset of ['quick','balanced','fine']){const p=smartImageParams({...base,mode},c,preset);imageParams(p);const r=convertImage(k,portrait,p);assert(r.stats.volume>0&&r.stats.triangles>0,mode+' '+preset);assert(r.positions.every(Number.isFinite));}
}
for(const mode of ['standard','hilbert','lithophane','relief','halftone','pixel'])for(const v of [0,100])imageParams(smartImageParams({...base,mode},b,'fine',Object.fromEntries(Object.keys(smartDefaults).map(k=>[k,v]))));
console.log('Smart image analysis, nozzle scaling, presets, slider extremes and 18 manifold mode/preset combinations passed.');
