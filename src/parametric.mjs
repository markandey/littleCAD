import * as T from 'three';
import {sketchDefinition} from './sketch-geometry.mjs';
import {stencilSection} from './stencil.mjs';
import {utilityDefinitions} from './utility-generators.mjs';
import {characterDefinitions} from './character-generators.mjs';
let kernel,fonts;
export function initializeGenerators(module,fontMap){kernel=module;fonts=fontMap}
// Maker extension contract:
// Add a definition here (or spread an imported definition collection) with
// name/icon/category/intro, defaults(segments), and UI fields as
// [key, label, 'length'|'int'|'select'|'text', optionalSelectOptions].
// A future screw maker supplies validate(params) and build(params,kernel,own).
// validate returns normalized params; build returns a positive-volume Manifold.
// Track every WASM object with own() so the common pipeline disposes it.
// Set curved:true for resolution editing. The shared pipeline validates curve
// segments, centers geometry, records parameters, and supports STL/booleans.
// No UI or mesh-dispatch changes are needed for a registered custom maker.
const patternFields=[['pattern','Wall pattern','select',{none:'Solid walls',hexagon:'Honeycomb hexagons',circle:'Round holes',square:'Square holes',diamond:'Diamond holes',slot:'Vertical rounded slots'}],['holeWidth','Hole width','length'],['gap','Web spacing','length'],['rim','Solid border','length'],['faces','Patterned walls','select',{all:'All walls',front:'Front only',back:'Back only',left:'Left only',right:'Right only'}],['segments','Curve segments','int']];
export const generatorDefinitions={
 sketch:sketchDefinition,
 text:{name:'3D text',icon:'Aa',category:'Essentials',intro:'Create solid lettering for raised labels or engraving.',hint:'Bundled Latin fonts support letters, numbers and punctuation. Newlines create additional lines.',defaults:segments=>({text:'Hello',font:'bold',size:14,thickness:3,segments,stencil:false,bridgeWidth:1.2,bridgeDirection:'auto'}),fields:[['text','Text','text'],['font','Font','select',{regular:'Roboto regular',bold:'Roboto bold'}],['size','Font size','length'],['thickness','Text depth','length'],['stencil','Keep centers connected','boolean'],['bridgeWidth','Bridge width','length'],['bridgeDirection','Bridge direction','select',{auto:'Auto · shortest cut',left:'Left',right:'Right',top:'Top',bottom:'Bottom'}],['segments','Curve segments','int']]},
 box:{name:'Box container',icon:'▱',category:'Containers',intro:'Open-top rectangular box. Edit wall and base thickness independently.',defaults:segments=>({width:80,depth:60,height:45,wall:2,base:2,pattern:'none',holeWidth:8,gap:3,rim:6,faces:'all',segments}),fields:[['width','Outer width','length'],['depth','Outer depth','length'],['height','Outer height','length'],['wall','Wall thickness','length'],['base','Base thickness','length'],...patternFields]},
 cup:{name:'Cup / mug',icon:'∪',category:'Containers',intro:'Open-top cylindrical cup without a handle. Edit wall and base thickness independently.',defaults:segments=>({diameter:80,height:90,wall:2.4,base:3,pattern:'none',holeWidth:8,gap:3,rim:6,faces:'all',segments}),fields:[['diameter','Outer diameter','length'],['height','Outer height','length'],['wall','Wall thickness','length'],['base','Base thickness','length'],...patternFields.filter(f=>f[0]!=='faces')]},
 ...utilityDefinitions,
 ...characterDefinitions
};
export const generatorNames=Object.fromEntries(Object.entries(generatorDefinitions).map(([key,d])=>[key,d.name]));
export function generatorDefaults(kind,segments=128){const definition=generatorDefinitions[kind];if(!definition)throw Error('Choose a registered parametric maker.');return definition.defaults(segments)}
export function validateGenerator(kind,data){
 if(!generatorDefinitions[kind])throw Error('Choose a registered parametric maker.');const p={...generatorDefaults(kind),...data};
 const length=(key,min,max)=>{p[key]=Number(p[key]);if(!Number.isFinite(p[key])||p[key]<min||p[key]>max)throw Error(key+' must be between '+min+' and '+max+' mm.')};
 p.segments=Number(p.segments);if(!Number.isInteger(p.segments)||p.segments<8||p.segments>512)throw Error('Curve segments must be a whole number from 8 to 512.');
 if(generatorDefinitions[kind].validate)return generatorDefinitions[kind].validate(p);
 if(kind==='text'){p.stencil=p.stencil===true;if(p.stencil){length('bridgeWidth',.2,20);if(!['auto','left','right','top','bottom'].includes(p.bridgeDirection))throw Error('Choose a bridge direction.');}p.text=String(p.text).normalize('NFC').replace(/\r\n?/g,'\n').replace(/[^\S\n\t ]/gu,' ');if(!p.text.trim()||p.text.length>80)throw Error('Enter 1–80 characters of text.');if(p.text.split('\n').length>4)throw Error('Use at most four lines of text.');length('size',1,200);length('thickness',.2,100);if(!['regular','bold'].includes(p.font))throw Error('Choose a supported font.');return p}
 length('height',3,1000);length('wall',.4,100);length('base',.4,100);if(p.base>=p.height)throw Error('Base thickness must be smaller than the container height.');
 if(kind==='box'){length('width',3,1000);length('depth',3,1000);if(p.wall*2>=Math.min(p.width,p.depth))throw Error('Wall thickness leaves no room inside the box.')}
 else{length('diameter',3,1000);if(p.wall*2>=p.diameter)throw Error('Wall thickness leaves no room inside the cup.')}
 if(!['none','hexagon','circle','square','diamond','slot'].includes(p.pattern))throw Error('Choose a supported wall pattern.');
 if(p.pattern!=='none'){length('holeWidth',1,100);length('gap',.4,100);length('rim',p.wall,200);if(!['all','front','back','left','right'].includes(p.faces))throw Error('Choose the patterned walls.');if(kind==='cup'&&p.holeWidth>=(p.diameter-2*p.wall)*.8)throw Error('Reduce hole width relative to the cup diameter.')}
 return p;
}
function holeOutline(pattern,width,segments){
 let points=[],height=width;
 if(pattern==='hexagon'){const r=width/Math.sqrt(3);height=r*2;for(let i=0;i<6;i++){const a=Math.PI/6+i*Math.PI/3;points.push([r*Math.cos(a),r*Math.sin(a)])}}
 else if(pattern==='circle'){for(let i=0;i<segments;i++){const a=i*Math.PI*2/segments;points.push([width/2*Math.cos(a),width/2*Math.sin(a)])}}
 else if(pattern==='slot'){height=width*2;const r=width/2,c=(height-width)/2,n=Math.max(6,Math.ceil(segments/2));for(let i=0;i<=n;i++){const a=Math.PI*i/n;points.push([r*Math.cos(a),c+r*Math.sin(a)])}for(let i=0;i<=n;i++){const a=Math.PI+Math.PI*i/n;points.push([r*Math.cos(a),-c+r*Math.sin(a)])}}
 else if(pattern==='diamond')points=[[0,-width/2],[width/2,0],[0,width/2],[-width/2,0]];
 else points=[[-width/2,-width/2],[width/2,-width/2],[width/2,width/2],[-width/2,width/2]];
 return {points,height};
}
function textShapes(p){
 const font=fonts?.[p.font];if(!font)throw Error('The offline fonts are still loading. Try again.');
 const missing=[...new Set([...p.text].filter(c=>!/[\s]/u.test(c)&&!font.charToGlyphIndex(c)))];if(missing.length)throw Error('This offline Latin font does not contain: '+missing.join(' '));
 const path=new T.ShapePath();p.text.replace(/\t/g,'    ').split('\n').forEach((line,i)=>{let x=0,previous;for(const character of line){const glyph=font.charToGlyph(character);if(previous)x+=font.getKerningValue(previous,glyph)*p.size/font.unitsPerEm;for(const c of glyph.getPath(x,i*p.size*1.3,p.size).commands){if(c.type==='M')path.moveTo(c.x,-c.y);else if(c.type==='L')path.lineTo(c.x,-c.y);else if(c.type==='Q')path.quadraticCurveTo(c.x1,-c.y1,c.x,-c.y);else if(c.type==='C')path.bezierCurveTo(c.x1,-c.y1,c.x2,-c.y2,c.x,-c.y);else if(c.type==='Z')path.currentPath.closePath()}x+=glyph.advanceWidth*p.size/font.unitsPerEm;previous=glyph}});
 const shapes=path.toShapes();if(!shapes.length)throw Error('The text has no printable outlines.');
 return shapes;
}
function textGeometry(p){
 return new T.ExtrudeGeometry(textShapes(p),{depth:p.thickness,bevelEnabled:false,curveSegments:Math.max(4,Math.min(64,Math.round(p.segments/8))),steps:1});
}
export function buildParametricGeometry(kind,data){
 if(!kernel)throw Error('The offline geometry engine is still loading. Try again.');
 const p=validateGenerator(kind,data),{Manifold,CrossSection,Mesh}=kernel,owned=[];const own=x=>(owned.push(x),x);let solid,holeCount=0,stencilBridges=0;
 try{
  if(generatorDefinitions[kind].build){solid=generatorDefinitions[kind].build(p,kernel,own)}else if(kind==='text'){
   if(p.stencil){const result=stencilSection(textShapes(p),p,CrossSection,own);stencilBridges=result.bridges;solid=own(result.section.extrude(p.thickness));}else{
   const g=textGeometry(p),pos=g.attributes.position.array,index=g.index?.array||Uint32Array.from({length:g.attributes.position.count},(_,i)=>i);const mesh=new Mesh({numProp:3,vertProperties:new Float32Array(pos),triVerts:new Uint32Array(index)});mesh.merge();solid=own(new Manifold(mesh));g.dispose();}
  }else{
   const outer=kind==='box'?own(own(Manifold.cube([p.width,p.depth,p.height])).translate([-p.width/2,-p.depth/2,0])):own(Manifold.cylinder(p.height,p.diameter/2,p.diameter/2,p.segments));
   const inner=kind==='box'?own(own(Manifold.cube([p.width-2*p.wall,p.depth-2*p.wall,p.height-p.base+1])).translate([-p.width/2+p.wall,-p.depth/2+p.wall,p.base])):own(own(Manifold.cylinder(p.height-p.base+1,p.diameter/2-p.wall,p.diameter/2-p.wall,p.segments)).translate([0,0,p.base]));
   solid=own(outer.subtract(inner));
   if(p.pattern!=='none'){
    const outline=holeOutline(p.pattern,p.holeWidth,Math.max(12,Math.min(128,Math.round(p.segments/4))));const h=outline.height,low=p.base+p.rim+h/2,high=p.height-p.rim-h/2;
    if(low>high)throw Error('No wall holes fit vertically. Increase height or reduce the hole size or solid border.');
    const pitchX=p.holeWidth+p.gap,pitchY=p.pattern==='hexagon'?pitchX*Math.sqrt(3)/2:h+p.gap,rows=Math.floor((high-low)/pitchY)+1,zStart=(low+high-(rows-1)*pitchY)/2;
    const poses=[];
    if(kind==='box'){
     const faces=[['front',p.width,p.depth,0],['back',p.width,p.depth,180],['left',p.depth,p.width,-90],['right',p.depth,p.width,90]].filter(f=>p.faces==='all'||p.faces===f[0]);
     for(let row=0;row<rows;row++)for(const [name,length,span,angle] of faces){const limit=length/2-p.rim-p.holeWidth/2,offset=(p.pattern==='hexagon'||p.pattern==='circle')&&row%2?pitchX/2:0;for(let col=Math.ceil((-limit-offset)/pitchX);col<=Math.floor((limit-offset)/pitchX);col++){const x=col*pitchX+offset,z=zStart+row*pitchY;poses.push({angle,position:name==='front'?[x,-span/2+p.wall/2,z]:name==='back'?[-x,span/2-p.wall/2,z]:name==='left'?[-span/2+p.wall/2,-x,z]:[span/2-p.wall/2,x,z]})}}
    }else{
     const innerR=p.diameter/2-p.wall;const minAngle=2*Math.asin(p.holeWidth/(2*innerR))+p.gap/innerR,columns=Math.floor(2*Math.PI/minAngle);
     if(columns<3)throw Error('Fewer than three wall openings fit. Reduce hole width or spacing.');
     for(let row=0;row<rows;row++)for(let col=0;col<columns;col++){const a=(col+((p.pattern==='hexagon'||p.pattern==='circle')&&row%2?.5:0))*2*Math.PI/columns,r=p.diameter/2-p.wall/2;poses.push({angle:a*180/Math.PI+90,position:[r*Math.cos(a),r*Math.sin(a),zStart+row*pitchY]})}
    }
    if(!poses.length)throw Error('No holes fit on the chosen walls. Reduce hole size or solid border.');if(poses.length>400)throw Error('This pattern needs '+poses.length+' openings. Increase hole size or spacing to stay at 400 or fewer.');
    holeCount=poses.length;const cutDepth=p.wall+4+(kind==='cup'?p.holeWidth*p.holeWidth/(p.diameter-2*p.wall):0),section=own(new CrossSection([outline.points]));const cutter=own(own(section.extrude(cutDepth)).translate([0,0,-cutDepth/2]));
    const cutters=poses.map(pose=>own(own(cutter.rotate([90,0,pose.angle])).translate(pose.position)));solid=own(Manifold.difference([solid,...cutters]));
   }
  }
  const status=solid.status();if(status!=='NoError'||solid.numTri()===0||solid.volume()<=0)throw Error('The generated mesh could not be closed ('+status+'). Adjust the dimensions or pattern.');
  const mesh=solid.getMesh(),positions=new Float32Array(mesh.numVert*3);for(let i=0;i<mesh.numVert;i++)for(let a=0;a<3;a++)positions[i*3+a]=mesh.vertProperties[i*mesh.numProp+a];
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.BufferAttribute(positions,3));geometry.setIndex(new T.BufferAttribute(new Uint32Array(mesh.triVerts),1));geometry.computeVertexNormals();geometry.computeBoundingBox();const center=geometry.boundingBox.getCenter(new T.Vector3());geometry.translate(-center.x,-center.y,-center.z);geometry.computeBoundingBox();
  return {geometry,params:p,center,stats:{closed:true,stencilBridges,openings:holeCount,volumeMm3:solid.volume(),triangles:solid.numTri(),liquidRetaining:kind!=='text'&&p.pattern==='none'}};
 }finally{for(const x of owned.reverse())x.delete()}
}
export function parametricCurves(meta){if(!meta)return [];return generatorDefinitions[meta.kind]?.curved||meta.kind==='cup'||meta.kind==='text'||['circle','slot'].includes(meta.params.pattern)?[meta.params.segments]:[]}
export function regenerateParametric(o,segments){const meta=o.userData.parametric;if(!meta)return false;const next=buildParametricGeometry(meta.kind,{...meta.params,segments});o.geometry.computeBoundingBox();const size=o.geometry.boundingBox.getSize(new T.Vector3()),nextSize=next.geometry.boundingBox.getSize(new T.Vector3());next.geometry.scale(size.x/nextSize.x,size.y/nextSize.y,size.z/nextSize.z);o.geometry.dispose();o.geometry=next.geometry;o.userData.parametric={kind:meta.kind,params:next.params,stats:next.stats};return true}

// Keep combinations involving generated parts in the same closed-solid kernel.
export function combineGeneratedMeshes(solids,holes,kind,rebuildGroup){
 if(!kernel)throw Error('The offline geometry engine is still loading. Try again.');const {Manifold,Mesh}=kernel,owned=[];const own=x=>(owned.push(x),x);
 const convert=o=>{
  if(o.userData.sources?.length && rebuildGroup){
   const geometry=rebuildGroup(o);
   const rebuilt=new T.Mesh(geometry);
   try{return convert(rebuilt)}finally{geometry.dispose();rebuilt.material.dispose()}
  }
  o.updateWorldMatrix(true,false);const p=o.geometry.attributes.position,positions=new Float32Array(p.count*3);for(let i=0;i<p.count;i++)for(let a=0;a<3;a++)positions[i*3+a]=p.array[i*p.itemSize+a];const indices=o.geometry.index?new Uint32Array(o.geometry.index.array):Uint32Array.from({length:p.count},(_,i)=>i);const mesh=new Mesh({numProp:3,vertProperties:positions,triVerts:indices});mesh.merge();const local=own(new Manifold(mesh));if(local.status()!=='NoError')throw Error('One selected shape is not a closed solid. Adjust it or use Bundle.');return own(local.transform(o.matrixWorld.toArray()))};
 try{
  const input=(solids.length?solids:holes).map(convert);let result=own(kind==='intersection'?Manifold.intersection(input):Manifold.union(input));if(solids.length&&holes.length)result=own(Manifold.difference([result,...holes.map(convert)]));
  if(result.status()!=='NoError'||result.numTri()===0||result.volume()<1e-7)throw Error(kind==='intersection'?'No shared volume. Move the shapes so they overlap, or choose Bundle or Union.':'The holes remove the entire solid. Move or resize them, or choose Bundle.');
  const mesh=result.getMesh(),positions=new Float32Array(mesh.numVert*3);for(let i=0;i<mesh.numVert;i++)for(let a=0;a<3;a++)positions[i*3+a]=mesh.vertProperties[i*mesh.numProp+a];const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.BufferAttribute(positions,3));geometry.setIndex(new T.BufferAttribute(new Uint32Array(mesh.triVerts),1));geometry.computeVertexNormals();return geometry;
 }finally{owned.reverse().forEach(o=>o.delete())}
}

export function previewTextStencil(data){
 if(!kernel)throw Error('Loading fonts…');
 const p=validateGenerator('text',data),owned=[],own=x=>(owned.push(x),x);
 try{const result=stencilSection(textShapes(p),p,kernel.CrossSection,own);return {polygons:result.section.toPolygons(),bridges:result.bridges};}
 finally{for(const x of owned.reverse())x.delete()}
}
