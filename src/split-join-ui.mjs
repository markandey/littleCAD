import * as T from 'three';
import {splitSolid} from './split-join.mjs';
import {createGeneratorPreview} from './generator-preview.mjs';

export function setupSplitJoin({getSelection,getSettings,sourceGeometry,ensureKernel,onCommit,onExport,onRestore,canRestore}){
 const card=document.createElement('details');card.className='inspector-card';card.id='splitJoinCard';card.hidden=true;
 card.innerHTML='<summary>Split &amp; Join</summary><p class="hint">Cut a solid into two printable pieces with matching pegs and sockets.</p><button id="splitOpen" class="primary">Split selected solid</button><button id="splitExport" hidden>Export this piece (STL)</button><button id="splitRestore" hidden>Restore original solid</button>';
 document.getElementById('singleTransforms').before(card);
 const dialog=document.createElement('dialog');dialog.id='splitDialog';dialog.setAttribute('aria-labelledby','splitTitle');
 dialog.innerHTML=`<div class="share-heading"><h2 id="splitTitle">Split &amp; Join</h2><button id="splitClose" aria-label="Close Split &amp; Join">×</button></div>
 <p class="hint">Choose a world axis and slide the cutting plane. Drag the preview to orbit. Dimensions are in millimeters.</p>
 <div id="splitPreview"></div><div class="switches"><button id="splitAssembled" aria-pressed="true">Assembled</button><button id="splitExploded" aria-pressed="false">Exploded</button><button id="splitDrag" aria-pressed="false">Drag plane</button></div>
 <div class="fields split-fields"><label>Cut axis<select id="splitAxis"><option value="x">X · left / right</option><option value="y">Y · front / back</option><option value="z">Z · bottom / top</option></select></label><label>Cut position · mm<input id="splitPosition" type="number" step=".1"></label></div>
 <input id="splitSlider" type="range" aria-label="Cut position"><button id="splitFit">Suggest cut for printer</button>
 <label>Connectors<select id="splitConnector"><option value="round">Round pegs</option><option value="square">Square pegs</option><option value="none">None · plain cut</option></select></label>
 <div id="splitConnectorFields" class="fields split-fields"><label>Peg count<input id="splitCount" type="number" min="1" max="8" step="1" value="2"></label><label>Diameter / width · mm<input id="splitDiameter" type="number" min=".5" step=".1" value="5"></label><label>Peg depth · mm<input id="splitDepth" type="number" min=".5" step=".1" value="6"></label><label>Clearance per side · mm<input id="splitClearance" type="number" min="0" step=".05" value=".2"></label><label>Tip chamfer · mm<input id="splitChamfer" type="number" min="0" step=".1" value=".5"></label></div>
 <p class="hint">Pegs are placed automatically where both pieces have enough material. Reduce connector size or count if the fit check fails.</p><label><input id="splitArrange" type="checkbox" checked> Arrange pieces separately on the workplane</label>
 <p id="splitStatus" class="hint" role="status" aria-live="polite"></p><div class="switches"><button id="splitCancel">Cancel</button><button id="splitApply" class="primary" disabled>Split into pieces</button></div>`;
 document.body.append(dialog);
 const $=id=>dialog.querySelector('#'+id),by=id=>card.querySelector('#'+id);
 let source=null,geometry=null,kernel=null,preview=null,result=null,timer=null,revision=0,exploded=false,dragMode=false,drag=null;
 const clearResult=()=>{result?.geometries.forEach(g=>g.dispose());result=null;$('splitApply').disabled=true};
 function update(){const o=getSelection();card.hidden=!o||o.userData.hole;by('splitExport').hidden=!o?.userData.splitPart;by('splitRestore').hidden=!o||!canRestore(o)}
 function options(){return {axis:$('splitAxis').value,position:Number($('splitPosition').value),connector:$('splitConnector').value,count:Number($('splitCount').value),diameter:Number($('splitDiameter').value),depth:Number($('splitDepth').value),clearance:Number($('splitClearance').value),chamfer:Number($('splitChamfer').value)}}
 function plane(){const b=geometry.boundingBox,s=b.getSize(new T.Vector3()),c=b.getCenter(new T.Vector3()),a=$('splitAxis').value,others=a==='x'?['z','y']:['x',a==='y'?'z':'y'];const pos=Number($('splitPosition').value);if(Number.isFinite(pos))c[a]=pos;const g=new T.PlaneGeometry(s[others[0]]*1.12,s[others[1]]*1.12);if(a==='x')g.rotateY(Math.PI/2);if(a==='y')g.rotateX(-Math.PI/2);g.translate(c.x,c.y,c.z);return g}
 function show(){if(!preview||!geometry)return;const a=$('splitAxis').value,b=geometry.boundingBox,spacing=Math.max(12,b.getSize(new T.Vector3())[a]*.18,($('splitConnector').value==='none'?0:Number($('splitDepth').value)||0)*2+4),parts=result?result.geometries.map((g,i)=>{const c=g.clone(),v=new T.Vector3();if(exploded)v[a]=(i?1:-1)*spacing/2;c.translate(v.x,v.y,v.z);return {geometry:c,color:i?0xe7a76b:0x729cb4}}):[{geometry:geometry.clone(),color:0x9bb875}];if(!exploded)parts.push({geometry:plane(),color:0x4182c4,plane:true});preview.showParts(parts)}
 function refresh(){
  clearTimeout(timer);clearResult();const ticket=++revision;
  if(!geometry||!kernel)return;
  $('splitStatus').textContent='Checking the cut and connector fit…';show();
  timer=setTimeout(()=>{if(ticket!==revision||!dialog.open)return;try{result=splitSolid(kernel,geometry,options());const s=getSettings(),limits=[s.widthMm,s.depthMm,s.buildHeightMm||Infinity],sizes=result.geometries.map(g=>g.boundingBox.getSize(new T.Vector3()));const fits=sizes.every(v=>[v.x,v.y,v.z].every((n,i)=>n<=limits[i]+.001));$('splitStatus').textContent='Two valid solids · '+result.centers.length+' matching connectors. '+(fits?'Both pieces fit the current printer dimensions.':'One or both pieces exceed the current printer dimensions; split again or rotate before printing.');$('splitApply').disabled=false;show()}catch(e){$('splitStatus').textContent=e.message;show()}},120);
 }
 function axis(reset=true){if(!geometry)return;const a=$('splitAxis').value,b=geometry.boundingBox,min=b.min[a],max=b.max[a],pad=Math.min(.1,(max-min)/10);$('splitSlider').min=$('splitPosition').min=min+pad;$('splitSlider').max=$('splitPosition').max=max-pad;$('splitSlider').step='any';if(reset)$('splitPosition').value=Number(((min+max)/2).toFixed(4));$('splitSlider').value=$('splitPosition').value;refresh()}
 $('splitAxis').onchange=()=>axis();$('splitSlider').oninput=()=>{$('splitPosition').value=Number(Number($('splitSlider').value).toFixed(4));refresh()};$('splitPosition').oninput=()=>{$('splitSlider').value=$('splitPosition').value;refresh()};
 $('splitConnector').onchange=()=>{$('splitConnectorFields').hidden=$('splitConnector').value==='none';refresh()};
 for(const id of ['splitCount','splitDiameter','splitDepth','splitClearance','splitChamfer'])$(id).oninput=refresh;
 function setDrag(value){dragMode=value;drag=null;$('splitDrag').setAttribute('aria-pressed',String(value));$('splitPreview').style.cursor=value?'grab':'';preview?.setOrbitEnabled(!value)}
 function view(value){exploded=value;if(value)setDrag(false);$('splitAssembled').setAttribute('aria-pressed',String(!value));$('splitExploded').setAttribute('aria-pressed',String(value));show()}
 $('splitAssembled').onclick=()=>view(false);$('splitExploded').onclick=()=>view(true);
 $('splitDrag').onclick=()=>{const next=!dragMode;if(next)view(false);setDrag(next)};
 const host=$('splitPreview');
 host.addEventListener('pointerdown',event=>{if(!dragMode||!preview||event.button!==0)return;event.preventDefault();event.stopPropagation();const vector=preview.axisDrag($('splitAxis').value);if(!vector){$('splitStatus').textContent='Orbit the preview so the cut axis is visible, then drag the plane.';return}drag={id:event.pointerId,x:event.clientX,y:event.clientY,position:Number($('splitPosition').value),vector};host.setPointerCapture(event.pointerId);host.style.cursor='grabbing'},true);
 host.addEventListener('pointermove',event=>{if(!drag||event.pointerId!==drag.id)return;event.preventDefault();const p=drag.position+(event.clientX-drag.x)*drag.vector.x+(event.clientY-drag.y)*drag.vector.y;$('splitPosition').value=Math.min(Number($('splitSlider').max),Math.max(Number($('splitSlider').min),p)).toFixed(3);$('splitSlider').value=$('splitPosition').value;refresh()},true);
 for(const type of ['pointerup','pointercancel','lostpointercapture'])host.addEventListener(type,()=>{drag=null;host.style.cursor=dragMode?'grab':''});
 $('splitFit').onclick=()=>{if(!geometry)return;const s=getSettings(),size=geometry.boundingBox.getSize(new T.Vector3()),limits={x:s.widthMm,y:s.depthMm,z:s.buildHeightMm||Infinity};$('splitAxis').value=['x','y','z'].sort((a,b)=>size[b]/limits[b]-size[a]/limits[a])[0];axis()};
 by('splitOpen').onclick=async()=>{const o=getSelection();if(!o)return;source=o;$('splitStatus').textContent='Loading geometry…';$('splitApply').disabled=true;dialog.showModal();try{const k=await ensureKernel();if(!dialog.open||source!==o)return;kernel=k;geometry=sourceGeometry(o);geometry.computeBoundingBox();preview=createGeneratorPreview($('splitPreview'));exploded=false;view(false);axis()}catch(e){$('splitStatus').textContent=e.message}};
 $('splitApply').onclick=()=>{if(!result||!source)return;try{onCommit(source,result.geometries.map(g=>g.clone()),options(),$('splitArrange').checked);dialog.close()}catch(e){$('splitStatus').textContent=e.message}};
 $('splitClose').onclick=$('splitCancel').onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>{revision++;clearTimeout(timer);clearResult();setDrag(false);geometry?.dispose();geometry=null;preview?.dispose();preview=null;source=null});
 by('splitExport').onclick=()=>{const o=getSelection();if(o)onExport(o)};
 by('splitRestore').onclick=()=>{const o=getSelection();if(o)onRestore(o)};
 return {update};
}
