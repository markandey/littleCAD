import {cloneSketch,sketchPrimitive,samplePath,sketchBounds,transformSketch,smoothNode,splitSketchSegment,sketchSection} from './sketch-geometry.mjs';
import {buildParametricGeometry} from './parametric.mjs';
import {createGeneratorPreview} from './generator-preview.mjs';
const NS='http://www.w3.org/2000/svg';
const svgElement=(tag,attrs={})=>{const el=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);return el};
const clone=cloneSketch;
const drawingIcons={
 select:'<path d="m5 3 14 9-7 1-3 7Z"/>',
 nodes:'<path d="m6 17 6-10 6 10"/><circle cx="6" cy="17" r="2"/><circle cx="12" cy="7" r="2"/><circle cx="18" cy="17" r="2"/>',
 rectangle:'<rect x="4" y="6" width="16" height="12" rx="1"/>',
 circle:'<ellipse cx="12" cy="12" rx="8" ry="6"/>',
 triangle:'<path d="m12 4 9 15H3Z"/>',
 line:'<path d="m5 17 6-9 8 4"/><circle cx="5" cy="17" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
 curve:'<path d="M4 17c5 0 4-10 10-10 3 0 4 2 6 2"/><circle cx="4" cy="17" r="1.5"/><circle cx="20" cy="9" r="1.5"/>',
 pan:'<path d="M8 13V5a1.5 1.5 0 0 1 3 0v6-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v5-2a1.5 1.5 0 0 1 3 0v6a6 6 0 0 1-6 6h-2c-2 0-3-1-4-2l-4-5a1.6 1.6 0 0 1 2-2Z"/>'
};
const controlIcons={
 skFit:'<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/><rect x="9" y="9" width="6" height="6" rx="1"/>',
 skZoomIn:'<use href="#lc-zoomIn"/>',
 skZoomOut:'<use href="#lc-zoomOut"/>',
 skUndo:'<use href="#lc-undo"/>',
 skRedo:'<use href="#lc-redo"/>',
 skFinish:'<path d="m5 12 4 4L19 6"/>',
 skClosePath:'<path d="m5 17 7-11 7 11Z"/><circle cx="5" cy="17" r="1.5"/>',
 skCancelPath:'<path d="m6 6 12 12M18 6 6 18"/>',
 skAll:'<rect x="5" y="5" width="14" height="14" rx="2" stroke-dasharray="2 3"/><path d="m9 12 2 2 4-4"/>',
 skDuplicate:'<use href="#lc-duplicate"/>',
 skDelete:'<use href="#lc-delete"/>',
 skSeparate:'<rect x="3" y="5" width="7" height="14" rx="1"/><rect x="14" y="5" width="7" height="14" rx="1"/>',
 skSmooth:'<path d="M4 17c8 0 3-10 16-10"/>',
 skCorner:'<path d="M5 18V6h14"/><circle cx="5" cy="6" r="1.5"/>',
 skSplit:'<path d="M4 12h5m6 0h5"/><circle cx="12" cy="12" r="3"/>',
 skRemovePoint:'<circle cx="12" cy="12" r="7"/><path d="M9 12h6"/>',
 skInsert:'<use href="#lc-box"/>'
};
const operationIcons={
 union:'<path d="M4 4h10v6h6v10H10v-6H4Z"/>',
 subtract:'<path d="M4 4h10v6h-4v4H4Z"/><path d="M15 16h5"/>',
 intersect:'<path d="M4 14V4h10m6 6v10H10"/><rect x="10" y="10" width="4" height="4" rx=".5" fill="currentColor" stroke="none"/>'
};
export function setupSketchEditor({ensureKernel,onCommit}){
 const tile=document.createElement('button');tile.className='shape maker-tile';tile.id='openSketch';tile.title='Sketch · draw and extrude';tile.innerHTML='<svg aria-hidden="true" viewBox="0 0 40 40"><path d="M6 29V10h20v19Z M13 25l4-9L30 3l7 7-13 13-11 2Z" fill="none"/></svg><span>Sketch</span><span class="maker-gear" aria-hidden="true"><svg class="gear-icon" viewBox="0 0 24 24"><use href="#lc-gear"/></svg></span>';document.getElementById('shapes').insertBefore(tile,document.getElementById('importRecipe'));
 const dialog=document.createElement('dialog');dialog.id='sketchDialog';dialog.setAttribute('aria-labelledby','sketchTitle');
 dialog.innerHTML=`<header class="sketch-header"><div><h2 id="sketchTitle">Sketch & extrude</h2><span>Draw in millimeters · keep every point editable</span></div><button id="skClose" aria-label="Close sketch editor">×</button></header>
 <div class="sketch-toolbar" role="toolbar" aria-label="Sketch drawing tools">${[['select','Select'],['nodes','Edit points'],['rectangle','Rectangle'],['circle','Circle / ellipse'],['triangle','Triangle'],['line','Line / segments'],['curve','Curve'],['pan','Pan']].map(([v,l])=>`<button data-tool="${v}" aria-pressed="false">${l}</button>`).join('')}<button id="skFit">Fit</button><button id="skZoomIn" aria-label="Zoom in sketch">+</button><button id="skZoomOut" aria-label="Zoom out sketch">−</button><button id="skUndo" title="Undo · Ctrl/⌘ Z">Undo</button><button id="skRedo" title="Redo · Ctrl/⌘ Shift Z">Redo</button></div>
 <div class="sketch-body"><section class="sketch-drawing"><div class="sketch-options"><label><input id="skSnap" type="checkbox" checked> Snap</label><label>Grid <select id="skGrid"><option value=".5">0.5 mm</option><option value="1" selected>1 mm</option><option value="5">5 mm</option><option value="10">10 mm</option></select></label><button id="skFinish">Finish line</button><button id="skClosePath">Close path</button><button id="skCancelPath" hidden>Cancel path</button><span id="skCoordinates"></span></div><svg id="skCanvas" role="img" aria-label="2D sketch canvas. Choose a drawing tool, then draw on the grid." tabindex="0" viewBox="-80 -60 160 120"></svg><p id="skHint" class="sketch-hint"></p></section>
 <aside class="sketch-properties"><section><h3>Sketch shapes</h3><div id="skLayers"></div><div class="sketch-buttons"><button id="skAll">Select all</button><button id="skDuplicate">Duplicate</button><button id="skDelete">Delete</button></div></section>
 <section><h3>Combine selection</h3><div class="sketch-buttons"><button data-op="union">Union</button><button data-op="subtract">Subtract</button><button data-op="intersect">Intersect</button><button id="skSeparate">Separate</button></div><p class="sketch-hint">Subtract keeps the first selected shape and cuts away the others. Separate restores the original paths.</p></section>
 <section id="skTransform"><h3>Selection · mm</h3><label class="sketch-name">Shape name<input id="skName" maxlength="60"></label><div class="sketch-fields">${[['x','Left X'],['y','Top Y'],['width','Width'],['height','Height'],['rotate','Rotate by °']].map(([k,l])=>`<label>${l}<input id="sk-${k}" type="number" step=".1" value="0"></label>`).join('')}<label>Line width<input id="sk-stroke" type="number" min=".2" max="100" step=".1" value="2"></label></div></section>
 <section id="skNode"><h3>Selected point</h3><div class="sketch-fields"><label>X · mm<input id="skPointX" type="number" step=".1"></label><label>Y · mm<input id="skPointY" type="number" step=".1"></label></div><div class="sketch-buttons"><button id="skSmooth">Smooth</button><button id="skCorner">Corner</button><button id="skSplit">Split segment</button><button id="skRemovePoint">Delete point</button></div><p class="sketch-hint">Drag a point to move it. Drag its handles to bend the curve. Alt keeps handles independent.</p></section>
 <section><h3>Extrusion preview</h3><div id="skPreview"></div><div class="sketch-fields"><label>Depth · mm<input id="skDepth" type="number" min=".2" max="500" step=".1" value="10"></label><label>Curve detail<select id="skDetail"><option value="32">32 · Draft</option><option value="64" selected>64 · Standard</option><option value="128">128 · Fine</option></select></label></div><p class="sketch-hint">Drag the 3D preview to orbit. Open lines become solid strokes; closed paths become filled shapes.</p></section></aside></div>
 <footer class="sketch-footer"><p id="skStatus" role="status">Choose a tool to begin.</p><button id="skInsert" class="primary">Extrude to workplane</button></footer>`;
 const properties=dialog.querySelector('.sketch-properties');properties.prepend(properties.lastElementChild);document.body.append(dialog);const $=id=>dialog.querySelector('#'+id),canvas=$('skCanvas');
 const insertLabel=document.createElement('span');
 insertLabel.textContent=$('skInsert').textContent;
 $('skInsert').replaceChildren(insertLabel);
 for(const button of dialog.querySelectorAll('button')){
  const glyph=drawingIcons[button.dataset.tool]||operationIcons[button.dataset.op]||controlIcons[button.id];
  if(!glyph)continue;
  if(button.id==='skZoomIn'||button.id==='skZoomOut')button.textContent='';
  button.insertAdjacentHTML('afterbegin',`<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${glyph}</svg>`);
 }
 let doc=[],selected=[],nodeIndex=-1,tool='select',drawing=null,drag=null,undo=[],redo=[],target=null,preview=null,kernel=null,timer,revision=0,busy=false,view={x:-80,y:-60,w:160,h:120},space=false,newDraft=null;
 const getSelected=()=>selected.map(id=>doc.find(s=>s.id===id)).filter(Boolean),current=()=>getSelected().length===1?getSelected()[0]:null;
 const state=()=>({doc:clone(doc),depth:$('skDepth').value,detail:$('skDetail').value});
 function checkpoint(){undo.push(state());if(undo.length>60)undo.shift();redo=[]}
 function restore(s){doc=clone(s.doc);$('skDepth').value=s.depth;$('skDetail').value=s.detail;selected=[];nodeIndex=-1;drawing=null;changed()}
 function history(back){if(drawing){if(back){drawing.nodes.pop();if(!drawing.nodes.length)drawing=null;sync();render()}return}const from=back?undo:redo,to=back?redo:undo;if(!from.length)return;to.push(state());restore(from.pop())}
 function mutate(fn){checkpoint();try{fn();changed()}catch(e){const s=undo.pop();doc=s.doc;$('skStatus').textContent=e.message;render()}}
 const status=message=>$('skStatus').textContent=message;
 function pathData(s){const n=s.nodes;if(!n?.length)return '';let d=`M${n[0].x},${n[0].y}`;for(let i=0;i<(s.closed?n.length:n.length-1);i++){const a=n[i],b=n[(i+1)%n.length];d+=a.out||b.in?` C${(a.out||[a.x,a.y]).join(',')} ${(b.in||[b.x,b.y]).join(',')} ${b.x},${b.y}`:` L${b.x},${b.y}`}return d+(s.closed?' Z':'')}
 function shapePath(s){if(!s.children)return pathData(s);if(!kernel)return '';const owned=[],own=x=>(owned.push(x),x);try{return sketchSection(s,kernel,own,64).toPolygons().map(poly=>'M'+poly.map(([x,y])=>`${x},${-y}`).join(' L')+' Z').join(' ')}finally{owned.reverse().forEach(o=>o.delete())}}
 const unit=()=>1/(canvas.getScreenCTM()?.a||1);
 function render(){
  canvas.setAttribute('viewBox',`${view.x} ${view.y} ${view.w} ${view.h}`);canvas.replaceChildren();const u=unit(),grid=Number($('skGrid').value),spacing=Math.max(grid,Math.pow(10,Math.floor(Math.log10(view.w/30))));const defs=svgElement('defs'),pattern=svgElement('pattern',{id:'sketch-grid',width:spacing,height:spacing,patternUnits:'userSpaceOnUse'});pattern.append(svgElement('path',{d:`M${spacing} 0H0V${spacing}`,fill:'none',stroke:'currentColor','stroke-opacity':'.16','stroke-width':u}));defs.append(pattern);canvas.append(defs,svgElement('rect',{x:view.x,y:view.y,width:view.w,height:view.h,fill:'url(#sketch-grid)'}));canvas.append(svgElement('path',{d:`M${view.x} 0H${view.x+view.w}M0 ${view.y}V${view.y+view.h}`,stroke:'currentColor','stroke-opacity':'.3','stroke-width':u}));
  for(const s of [...doc,...(drawing?[drawing]:[])]){const active=selected.includes(s.id),p=svgElement('path',{d:shapePath(s),fill:s.closed||s.children?(active?'#4089db55':'#bd8c6344'):'none',stroke:active?'#247de0':'#8b6248','stroke-width':!s.closed&&!s.children?s.stroke:1.7*u,'stroke-linejoin':'round','stroke-linecap':'round','fill-rule':'evenodd','data-shape':s.id});canvas.append(p);if(!s.closed&&!s.children)canvas.append(svgElement('path',{d:pathData(s),fill:'none',stroke:'transparent','stroke-width':Math.max(s.stroke,12*u),'data-shape':s.id}));}
  const s=current();if(tool==='nodes'&&s?.nodes){s.nodes.forEach((n,i)=>{if(i===nodeIndex)for(const which of ['in','out'])if(n[which]){canvas.append(svgElement('line',{x1:n.x,y1:n.y,x2:n[which][0],y2:n[which][1],stroke:'#a24bd4','stroke-width':u}));canvas.append(svgElement('circle',{cx:n[which][0],cy:n[which][1],r:5*u,fill:'#fff',stroke:'#a24bd4','stroke-width':1.5*u,'data-node':i,'data-handle':which}))}canvas.append(svgElement('circle',{cx:n.x,cy:n.y,r:6*u,fill:i===nodeIndex?'#247de0':'#fff',stroke:'#247de0','stroke-width':1.6*u,'data-node':i}));})}
  if(drawing?.nodes.length){const a=drawing.nodes[0];canvas.append(svgElement('circle',{cx:a.x,cy:a.y,r:6*u,fill:'#fff',stroke:'#247de0','stroke-width':2*u,'data-close':'true'}))}
 }
 function sync(){
  const s=current(),items=getSelected(),b=sketchBounds(items);$('skLayers').replaceChildren();doc.forEach((s,i)=>{const label=document.createElement('label'),input=document.createElement('input');input.type='checkbox';input.checked=selected.includes(s.id);input.setAttribute('aria-label','Select sketch '+s.name+' '+(i+1));input.onchange=()=>{selected=input.checked?[...selected,s.id]:selected.filter(id=>id!==s.id);nodeIndex=-1;sync();render()};label.append(input,document.createTextNode(s.name+(s.children?' · '+s.children.length+' paths':'')));$('skLayers').append(label)});
  $('skTransform').hidden=!items.length;$('skName').value=s?.name||'Multiple shapes';$('skName').disabled=!s;$('skNode').hidden=!(tool==='nodes'&&s?.nodes&&nodeIndex>=0);for(const key of ['x','y','width','height'])$('sk-'+key).value=Math.round(b[key]*1000)/1000;$('sk-rotate').value=0;$('sk-stroke').disabled=!s?.nodes||s.closed;$('sk-stroke').value=s?.stroke||2;
  if(s?.nodes?.[nodeIndex]){$('skPointX').value=s.nodes[nodeIndex].x;$('skPointY').value=s.nodes[nodeIndex].y}
  $('skUndo').disabled=!undo.length&&!drawing;$('skRedo').disabled=!redo.length;$('skDuplicate').disabled=$('skDelete').disabled=!items.length;$('skSeparate').disabled=!s?.children;dialog.querySelectorAll('[data-op]').forEach(b=>b.disabled=items.length<2);$('skCancelPath').hidden=!drawing;$('skInsert').disabled=busy||!!drawing||!doc.length;$('skFinish').disabled=!drawing||drawing.nodes.length<2;$('skClosePath').disabled=drawing?drawing.nodes.length<3:!s?.nodes||s.closed||s.nodes.length<3;
  dialog.querySelectorAll('[data-tool]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tool===tool));
  $('skHint').textContent=drawing?'Click for more points. Click the first point or Close path to fill it; Finish line keeps it open.':tool==='nodes'&&current()?.children?'Use Separate to edit the original paths, then combine them again.':tool==='nodes'?'Select a shape, then drag its points. Select a point and choose Smooth to reveal curve handles.':tool==='line'||tool==='curve'?'Click to place points. Finish as an open line or close into a filled shape. Shift constrains each segment.':tool==='select'?'Drag to move. Shift-click or use the shape list for multiple selection. Scroll to zoom; Space-drag to pan.':tool==='pan'?'Drag to pan the drawing. Scroll to zoom.':'Drag on the grid to draw. Hold Shift for equal width and height.';
 }
 function changed(){sync();render();schedulePreview()}
 function schedulePreview(){clearTimeout(timer);const rev=++revision;$('skInsert').disabled=true;timer=setTimeout(async()=>{if(!dialog.open)return;try{kernel=await ensureKernel();if(rev!==revision)return;const result=buildParametricGeometry('sketch',{document:clone(doc),depth:Number($('skDepth').value),segments:Number($('skDetail').value)});if(rev!==revision){result.geometry.dispose();return}preview.show(result.geometry);status(doc.length+' sketch shapes · '+result.stats.triangles.toLocaleString()+' triangles · ready to extrude');$('skInsert').disabled=busy||!!drawing;render()}catch(e){if(rev===revision){preview?.clear();status(e.message)}}},200)}
 function setTool(next){if(drawing){status('Finish or cancel the current path first.');return}tool=next;nodeIndex=-1;sync();render()}
 function finish(closed){if(!drawing){const s=current();if(s?.nodes&&!s.closed&&s.nodes.length>=3)mutate(()=>s.closed=true);return}if(drawing.nodes.length<(closed?3:2))return;checkpoint();drawing.closed=closed;doc.push(drawing);selected=[drawing.id];drawing=null;tool='nodes';nodeIndex=0;changed()}
 function point(e,snap=true){const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(canvas.getScreenCTM().inverse());if(snap&&$('skSnap').checked&&!e.altKey){const g=Number($('skGrid').value);p.x=Math.round(p.x/g)*g;p.y=Math.round(p.y/g)*g}return [p.x,p.y]}
 canvas.addEventListener('pointerdown',e=>{
  if(e.button!==0&&e.button!==1)return;e.preventDefault();canvas.focus();const p=point(e);canvas.setPointerCapture(e.pointerId);
  if(tool==='pan'||space||e.button===1){drag={type:'pan',client:[e.clientX,e.clientY],view:{...view}};return}
  if(tool==='line'||tool==='curve'){
   if(drawing&&drawing.nodes.length>=3&&Math.hypot(p[0]-drawing.nodes[0].x,p[1]-drawing.nodes[0].y)<unit()*10){finish(true);return}
   if(!drawing)drawing={id:crypto.randomUUID(),name:tool==='curve'?'Curve':'Line',nodes:[],closed:false,stroke:2};
   const prev=drawing.nodes.at(-1);if(e.shiftKey&&prev){if(Math.abs(p[0]-prev.x)>Math.abs(p[1]-prev.y))p[1]=prev.y;else p[0]=prev.x}if(!prev||Math.hypot(p[0]-prev.x,p[1]-prev.y)>.001){drawing.nodes.push({x:p[0],y:p[1]});if(tool==='curve'&&drawing.nodes.length>2)smoothNode(drawing,drawing.nodes.length-2)}sync();render();return;
  }
  if(['rectangle','circle','triangle'].includes(tool)){drag={type:'primitive',start:p};drawing=sketchPrimitive(tool,p[0],p[1],.1,.1);render();return}
  const node=e.target.dataset.node,s=current();if(tool==='nodes'&&node!==undefined&&s?.nodes){nodeIndex=Number(node);checkpoint();drag={type:'node',start:p,original:clone(s.nodes[nodeIndex]),handle:e.target.dataset.handle};sync();render();return}
  const id=e.target.dataset.shape;if(id){if(e.shiftKey){selected=selected.includes(id)?selected.filter(v=>v!==id):[...selected,id];sync();render();return}if(!selected.includes(id)){selected=[id];nodeIndex=-1}checkpoint();drag={type:'move',start:p,original:clone(getSelected())};sync();render()}else{selected=[];nodeIndex=-1;sync();render()}
 });
 canvas.addEventListener('pointermove',e=>{
  const p=point(e);$('skCoordinates').textContent=`X ${p[0].toFixed(1)} · Y ${p[1].toFixed(1)} mm`;if(!drag)return;
  if(drag.type==='pan'){const factor=unit();view.x=drag.view.x-(e.clientX-drag.client[0])*factor;view.y=drag.view.y-(e.clientY-drag.client[1])*factor;render();return}
  if(drag.type==='primitive'){let dx=p[0]-drag.start[0],dy=p[1]-drag.start[1];if(e.shiftKey){const m=Math.max(Math.abs(dx),Math.abs(dy));dx=Math.sign(dx||1)*m;dy=Math.sign(dy||1)*m}const id=drawing.id;drawing=sketchPrimitive(tool,Math.min(drag.start[0],drag.start[0]+dx),Math.min(drag.start[1],drag.start[1]+dy),Math.abs(dx),Math.abs(dy));drawing.id=id;render();return}
  const s=current();if(drag.type==='node'&&s){const n=s.nodes[nodeIndex],old=drag.original;if(drag.handle){n[drag.handle]=p;const other=drag.handle==='in'?'out':'in';if(n[other]&&!e.altKey){const len=Math.hypot(old[other][0]-old.x,old[other][1]-old.y),d=Math.hypot(p[0]-n.x,p[1]-n.y)||1;n[other]=[n.x-(p[0]-n.x)/d*len,n.y-(p[1]-n.y)/d*len]}}else{const dx=p[0]-drag.start[0],dy=p[1]-drag.start[1];s.nodes[nodeIndex]={...clone(old),x:old.x+dx,y:old.y+dy};for(const k of ['in','out'])if(old[k])s.nodes[nodeIndex][k]=[old[k][0]+dx,old[k][1]+dy]}}
  if(drag.type==='move'){const dx=p[0]-drag.start[0],dy=p[1]-drag.start[1];for(const original of drag.original){const updated=clone(original);transformSketch(updated,(x,y)=>[x+dx,y+dy]);doc[doc.findIndex(s=>s.id===updated.id)]=updated}}
  render();
 });
 canvas.addEventListener('pointerup',e=>{if(!drag)return;const d=drag;drag=null;if(d.type==='primitive'){const b=sketchBounds([drawing]);if(b.width>.1&&b.height>.1){checkpoint();doc.push(drawing);selected=[drawing.id];tool='select'}drawing=null}if(d.type!=='pan')changed();if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId)});
 canvas.addEventListener('pointercancel',()=>{if(drag?.type==='primitive')drawing=null;else if(drag&&drag.type!=='pan'&&undo.length){doc=undo.pop().doc}drag=null;changed()});
 canvas.addEventListener('wheel',e=>{e.preventDefault();const p=point(e,false),factor=Math.exp(Math.max(-.3,Math.min(.3,e.deltaY*.001))),w=Math.max(10,Math.min(4000,view.w*factor)),ratio=w/view.w;view={x:p[0]-(p[0]-view.x)*ratio,y:p[1]-(p[1]-view.y)*ratio,w,h:view.h*ratio};render()},{passive:false});
 function fit(){const b=sketchBounds(doc),aspect=(canvas.clientWidth||700)/(canvas.clientHeight||500),w=Math.max(doc.length?40:160,b.width*1.3,b.height*1.3*aspect);view={x:b.x+b.width/2-w/2,y:b.y+b.height/2-w/aspect/2,w,h:w/aspect};render()}
 dialog.querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>setTool(b.dataset.tool));$('skFit').onclick=fit;for(const [id,factor] of [['skZoomIn',.8],['skZoomOut',1.25]])$(id).onclick=()=>{const w=Math.max(10,Math.min(4000,view.w*factor)),h=view.h*w/view.w;view={x:view.x+(view.w-w)/2,y:view.y+(view.h-h)/2,w,h};render()};$('skUndo').onclick=()=>history(true);$('skRedo').onclick=()=>history(false);$('skFinish').onclick=()=>finish(false);$('skClosePath').onclick=()=>finish(true);$('skCancelPath').onclick=()=>{drawing=null;changed()};$('skGrid').onchange=render;
 $('skAll').onclick=()=>{selected=doc.map(s=>s.id);sync();render()};$('skDelete').onclick=()=>mutate(()=>{doc=doc.filter(s=>!selected.includes(s.id));selected=[];nodeIndex=-1});$('skDuplicate').onclick=()=>mutate(()=>{const copies=clone(getSelected());copies.forEach(s=>{const reidentify=n=>{n.id=crypto.randomUUID();n.children?.forEach(reidentify)};reidentify(s);s.name+=' copy';transformSketch(s,(x,y)=>[x+5,y+5])});doc.push(...copies);selected=copies.map(s=>s.id)});
 dialog.querySelectorAll('[data-op]').forEach(b=>b.onclick=async()=>{try{kernel=await ensureKernel();const children=clone(getSelected());if(children.length<2)return;const combined={id:crypto.randomUUID(),name:b.textContent,operation:b.dataset.op,children};const owned=[],own=x=>(owned.push(x),x);try{if(sketchSection(combined,kernel,own).area()<1e-6)throw Error('No filled result. Move shapes so they overlap, or choose another operation.')}finally{owned.reverse().forEach(o=>o.delete())}mutate(()=>{doc=doc.filter(s=>!selected.includes(s.id));doc.push(combined);selected=[combined.id];nodeIndex=-1})}catch(e){status(e.message)}});
 $('skSeparate').onclick=()=>{const s=current();if(s?.children)mutate(()=>{doc.splice(doc.indexOf(s),1,...s.children);selected=s.children.map(c=>c.id)})};
 for(const key of ['x','y','width','height','rotate'])$('sk-'+key).onchange=()=>{const v=Number($('sk-'+key).value),items=getSelected(),b=sketchBounds(items);if(!Number.isFinite(v)||(['width','height'].includes(key)&&v<=0)){sync();return}mutate(()=>items.forEach(s=>transformSketch(s,(x,y)=>{if(key==='x')return[x+v-b.x,y];if(key==='y')return[x,y+v-b.y];if(key==='width')return[b.x+(x-b.x)*v/(b.width||1),y];if(key==='height')return[x,b.y+(y-b.y)*v/(b.height||1)];const a=v*Math.PI/180,cx=b.x+b.width/2,cy=b.y+b.height/2;return[cx+(x-cx)*Math.cos(a)-(y-cy)*Math.sin(a),cy+(x-cx)*Math.sin(a)+(y-cy)*Math.cos(a)]})))};
 $('skName').onchange=()=>{const s=current(),name=$('skName').value.trim();if(s&&name)mutate(()=>s.name=name);else sync()};$('sk-stroke').onchange=()=>{const s=current(),v=Number($('sk-stroke').value);if(s&&v>=.2&&v<=100)mutate(()=>s.stroke=v);else sync()};
 const editNode=fn=>{const s=current();if(s?.nodes?.[nodeIndex])mutate(()=>fn(s,nodeIndex))};
 $('skSmooth').onclick=()=>editNode(smoothNode);$('skCorner').onclick=()=>editNode((s,i)=>{delete s.nodes[i].in;delete s.nodes[i].out});$('skSplit').onclick=()=>editNode((s,i)=>{nodeIndex=splitSketchSegment(s,i)});$('skRemovePoint').onclick=()=>editNode((s,i)=>{if(s.nodes.length<=(s.closed?3:2))throw Error('Keep at least '+(s.closed?3:2)+' points.');s.nodes.splice(i,1);nodeIndex=Math.min(i,s.nodes.length-1)});
 for(const [id,key] of [['skPointX','x'],['skPointY','y']])$(id).onchange=()=>{const v=Number($(id).value);if(Number.isFinite(v))editNode((s,i)=>{const n=s.nodes[i],delta=v-n[key],axis=key==='x'?0:1;n[key]=v;for(const h of ['in','out'])if(n[h])n[h][axis]+=delta})};
 let beforeOptions=null;for(const id of ['skDepth','skDetail']){$(id).addEventListener('focus',()=>beforeOptions=state());$(id).onchange=()=>{if(beforeOptions){undo.push(beforeOptions);redo=[];beforeOptions=state()}sync();schedulePreview()}}
 dialog.addEventListener('keydown',e=>{e.stopPropagation();if(e.target.matches('input,select,textarea'))return;if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();history(!e.shiftKey)}else if(e.key===' '){e.preventDefault();space=true}else if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();const step=Number($('skGrid').value)*(e.shiftKey?10:1),dx=e.key==='ArrowRight'?step:e.key==='ArrowLeft'?-step:0,dy=e.key==='ArrowDown'?step:e.key==='ArrowUp'?-step:0;const s=current();if(tool==='nodes'&&s?.nodes?.[nodeIndex])editNode((shape,i)=>{const n=shape.nodes[i];n.x+=dx;n.y+=dy;for(const h of ['in','out'])if(n[h]){n[h][0]+=dx;n[h][1]+=dy}});else if(selected.length)mutate(()=>getSelected().forEach(shape=>transformSketch(shape,(x,y)=>[x+dx,y+dy])))}else if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();if(tool==='nodes'&&nodeIndex>=0)$('skRemovePoint').click();else $('skDelete').click()}else if(e.key==='Escape'&&drawing){e.preventDefault();drawing=null;changed()}else if(e.key==='Enter'&&drawing){e.preventDefault();finish(false)}});dialog.addEventListener('keyup',e=>{if(e.key===' ')space=false});
 $('skClose').onclick=()=>{if(!busy)dialog.close()};dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});dialog.addEventListener('close',()=>{if(!target)newDraft=state();clearTimeout(timer);revision++;preview?.dispose();preview=null;space=false;drag=null;drawing=null});
 $('skInsert').onclick=async()=>{if(busy||drawing)return;busy=true;$('skInsert').disabled=true;$('skClose').disabled=true;try{await ensureKernel();const p={document:clone(doc),depth:Number($('skDepth').value),segments:Number($('skDetail').value)},r=buildParametricGeometry('sketch',p);await onCommit(r,target);doc=[];selected=[];dialog.close()}catch(e){status(e.message)}finally{busy=false;$('skClose').disabled=false;$('skInsert').disabled=false}};
 async function open(object=null){target=object;if(object){doc=clone(object.userData.parametric.params.document);$('skDepth').value=object.userData.parametric.params.depth;const segments=object.userData.parametric.params.segments;if(![...$('skDetail').options].some(o=>Number(o.value)===segments))$('skDetail').add(new Option(segments+' · Custom',segments));$('skDetail').value=segments}else{doc=clone(newDraft?.doc||[]);$('skDepth').value=newDraft?.depth||10;$('skDetail').value=newDraft?.detail||64}selected=[];nodeIndex=-1;tool='select';undo=[];redo=[];drawing=null;insertLabel.textContent=object?'Update extruded sketch':'Extrude to workplane';dialog.showModal();preview=createGeneratorPreview($('skPreview'));sync();fit();schedulePreview();try{kernel=await ensureKernel();render()}catch(e){status(e.message)}}
 tile.onclick=()=>open();return {open};
}
