import * as T from 'three';
import {SVGLoader} from 'three/addons/loaders/SVGLoader.js';

export function parseSVGArtwork(source,kernel){
 if(source.length>2*1024*1024)throw Error('Choose an SVG smaller than 2 MB.');
 if(/<!DOCTYPE|<!ENTITY/i.test(source))throw Error('SVG document entities are not supported.');
 const doc=new DOMParser().parseFromString(source,'image/svg+xml');
 if(doc.querySelector('parsererror')||doc.documentElement.localName!=='svg')throw Error('Choose a valid SVG file.');
 if(doc.querySelectorAll('*').length>3000)throw Error('This SVG is too complex. Simplify its paths first.');
 if(doc.querySelector('text,image,foreignObject,use,clipPath,mask,script,filter,animate,animateTransform'))
  throw Error('Convert text and strokes/effects to paths and flatten clipping or masks before importing. Embedded images, scripts and linked symbols are not supported.');
 // Parse only; never attach source XML or render it as an image.
 const paths=new SVGLoader().parse(source).paths,owned=[],own=x=>(owned.push(x),x),parts=[];
 let vertices=0;
 try{
  for(const path of paths){
   const style=path.userData.style;
   if(style.display==='none'||style.visibility==='hidden'||Number(style.opacity)===0)continue;
   if(style.fill!=='none'&&Number(style.fillOpacity)!==0){
    for(const shape of path.toShapes()){
     const p=shape.extractPoints(16),rings=[p.shape,...p.holes].map(r=>r.map(v=>[v.x,v.y]));
     vertices+=rings.reduce((n,r)=>n+r.length,0);if(vertices>100000)throw Error('Too many SVG points. Simplify the artwork first.');
     parts.push(own(new kernel.CrossSection(rings,'EvenOdd')));
    }
   }
   if(style.stroke&&style.stroke!=='none'&&Number(style.strokeOpacity)!==0&&style.strokeWidth>0){
    for(const sub of path.subPaths){
     const g=SVGLoader.pointsToStroke(sub.getPoints(16),style,12);
     if(!g)continue;
     try{
      const p=g.attributes.position,triangles=[];
      vertices+=p.count;if(vertices>100000)throw Error('Too many stroke points. Convert or simplify the strokes first.');
      for(let i=0;i<p.count;i+=3){
       const tri=[0,1,2].map(j=>[p.getX(i+j),p.getY(i+j)]);
       const area=(tri[1][0]-tri[0][0])*(tri[2][1]-tri[0][1])-(tri[1][1]-tri[0][1])*(tri[2][0]-tri[0][0]);
       if(Math.abs(area)<1e-10)continue;if(area<0)tri.reverse();triangles.push(tri);
      }
      if(triangles.length)parts.push(own(new kernel.CrossSection(triangles,'Positive')));
     }finally{g.dispose()}
    }
   }
  }
  if(!parts.length)throw Error('No visible vector outlines found in this SVG.');
  const section=own(kernel.CrossSection.union(parts)),polygons=section.toPolygons(),points=polygons.flat();
  if(!points.length)throw Error('The SVG has no filled area to extrude.');
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),minX=Math.min(...xs),minY=Math.min(...ys),width=Math.max(...xs)-minX,height=Math.max(...ys)-minY;
  if(width<1e-6||height<1e-6)throw Error('The SVG needs a nonzero width and height.');
  return {polygons,minX,minY,width,height};
 }finally{for(const o of owned.reverse())o.delete()}
}
export function extrudeSVGArtwork(art,width,depth,kernel){
 if(!Number.isFinite(width)||width<.1||width>2000)throw Error('Width must be between 0.1 and 2000 mm.');
 if(!Number.isFinite(depth)||depth<.1||depth>1000)throw Error('Depth must be between 0.1 and 1000 mm.');
 const owned=[],own=x=>(owned.push(x),x);
 try{
  const section=own(new kernel.CrossSection(art.polygons,'NonZero'));
  const scaled=own(own(section.scale(width/art.width)).mirror([0,1]));
  const solid=own(scaled.extrude(depth));
  if(solid.status()!=='NoError'||solid.volume()<=0)throw Error('Could not build a closed solid from this artwork.');
  const mesh=solid.getMesh(),positions=new Float32Array(mesh.numVert*3);
  for(let i=0;i<mesh.numVert;i++)for(let a=0;a<3;a++)positions[i*3+a]=mesh.vertProperties[i*mesh.numProp+a];
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.BufferAttribute(positions,3));geometry.setIndex(new T.BufferAttribute(new Uint32Array(mesh.triVerts),1));geometry.computeVertexNormals();geometry.computeBoundingBox();
  const center=geometry.boundingBox.getCenter(new T.Vector3());geometry.translate(-center.x,-center.y,-center.z);geometry.computeBoundingBox();
  return geometry;
 }finally{for(const o of owned.reverse())o.delete()}
}

export function setupSVGImport({ensureKernel,onImport}){
 const button=document.createElement('button');button.className='shape';button.id='importSVG';button.title='Import SVG · extrude vector artwork';
 button.innerHTML='<svg aria-hidden="true" viewBox="0 0 40 40"><path d="m6 25 14-8 14 8-14 8Z M6 25v7l14 7 14-7v-7 M20 33v6" fill="none"/><path d="M20 2v17m-6-6 6 6 6-6" fill="none"/></svg><span>Import SVG</span>';
 document.getElementById('shapes').append(button);
 const dialog=document.createElement('dialog');dialog.id='svgImportDialog';dialog.style.cssText='width:560px;max-width:94vw;max-height:90dvh;overflow:auto';
 dialog.innerHTML='<div style="display:flex;justify-content:space-between;align-items:center"><h2>Import SVG as 3D</h2><button type="button" id="svgClose" aria-label="Close SVG import">×</button></div><p class="hint">Turn filled paths and strokes into a solid. Holes stay open; overlapping artwork merges. All colors become one shape.</p><button type="button" id="svgChoose">Choose SVG file</button><input type="file" id="svgFile" accept=".svg,image/svg+xml" hidden><p id="svgFilename" class="hint"></p><details><summary>Or paste SVG code</summary><textarea id="svgCode" aria-label="SVG code" style="width:100%;height:100px"></textarea><button type="button" id="svgRead">Preview SVG</button></details><div id="svgArtwork" style="margin:14px 0"></div><div class="fields" style="grid-template-columns:1fr 1fr"><div><label for="svgWidth">Width · mm</label><input id="svgWidth" type="number" min=".1" max="2000" step=".1" value="100"></div><div><label for="svgDepth">Extrusion depth · mm</label><input id="svgDepth" type="number" min=".1" max="1000" step=".1" value="3"></div></div><p id="svgSize" class="hint">Height follows the artwork proportions.</p><p class="hint">Convert text to paths in your SVG editor first. Raster images, clipping masks and filters are not supported.</p><p id="svgError" role="status" class="generator-error"></p><button type="button" id="svgInsert" class="primary" style="width:100%" disabled>Add to workplane</button>';
 document.body.append(dialog);
 const el=id=>dialog.querySelector('#'+id);let artwork=null,filename='SVG shape',revision=0,busy=false;
 const sizes=()=>{el('svgSize').textContent=artwork?'Size: '+Number(el('svgWidth').value)+' × '+(artwork.height/artwork.width*Number(el('svgWidth').value)).toFixed(2)+' × '+Number(el('svgDepth').value)+' mm':'Height follows the artwork proportions.'};
 const read=async(source,name)=>{
  const current=++revision;artwork=null;el('svgInsert').disabled=true;el('svgArtwork').replaceChildren();el('svgError').textContent='Reading SVG…';
  try{
   const kernel=await ensureKernel();if(current!==revision||!dialog.open)return;
   artwork=parseSVGArtwork(source,kernel);filename=name;el('svgFilename').textContent=name;
   const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path'),pad=Math.max(artwork.width,artwork.height)*.04;
   svg.setAttribute('viewBox',[artwork.minX-pad,artwork.minY-pad,artwork.width+2*pad,artwork.height+2*pad].join(' '));svg.setAttribute('role','img');svg.setAttribute('aria-label','SVG extrusion footprint');svg.style.cssText='width:100%;height:150px;background:var(--input);border:1px solid var(--line);border-radius:7px';
   path.setAttribute('d',artwork.polygons.map(p=>'M'+p.map(v=>v.join(',')).join('L')+'Z').join(''));path.setAttribute('fill','currentColor');path.setAttribute('fill-rule','nonzero');svg.append(path);el('svgArtwork').append(svg);
   el('svgError').textContent='';el('svgInsert').disabled=false;sizes();
  }catch(e){el('svgError').textContent=e.message}
 };
 button.onclick=()=>{artwork=null;revision++;el('svgInsert').disabled=true;el('svgCode').value='';el('svgArtwork').replaceChildren();el('svgFilename').textContent='';el('svgError').textContent='';sizes();dialog.showModal()};
 el('svgClose').onclick=()=>{if(!busy){revision++;dialog.close()}};
 dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();else revision++});
 el('svgChoose').onclick=()=>el('svgFile').click();
 el('svgFile').onchange=async e=>{const file=e.target.files[0];e.target.value='';if(!file)return;if(file.size>2*1024*1024){el('svgError').textContent='Choose an SVG smaller than 2 MB.';return}await read(await file.text(),file.name.replace(/\.svg$/i,''))};
 el('svgRead').onclick=()=>read(el('svgCode').value,'SVG shape');
 el('svgWidth').oninput=el('svgDepth').oninput=sizes;
 el('svgInsert').onclick=async()=>{
  if(!artwork||busy)return;busy=true;el('svgInsert').disabled=true;
  try{const kernel=await ensureKernel(),geometry=extrudeSVGArtwork(artwork,Number(el('svgWidth').value),Number(el('svgDepth').value),kernel);onImport(geometry,filename);dialog.close()}
  catch(e){el('svgError').textContent=e.message}
  finally{busy=false;el('svgInsert').disabled=!artwork}
 };
}
