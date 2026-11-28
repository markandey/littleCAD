import * as T from 'three';
import {parseSVGArtwork} from './svg-import.mjs';
import {imageDefaults} from './image-geometry.mjs';
import {createGeneratorPreview} from './generator-preview.mjs';
import {analyzeImage,smartImageParams,smartDefaults} from './image-smart.mjs';

const modes=[['standard','Standard Extrusion'],['hilbert','Hilbert Art'],['lithophane','Lithophane'],['relief','Bas Relief'],['halftone','Halftone'],['pixel','Pixel Art']];
const modeHint={standard:'Extrude a silhouette. SVG vector contours retain exact filled paths and strokes; turn off vector contours to use threshold and smoothing.',hilbert:'A single continuous Hilbert path changes its thickness, height or sampling density with image tone.',lithophane:'Dark pixels become thicker and transmit less light. Curve angle 0° makes a flat panel.',relief:'Dark pixels rise above a continuous backing as a smooth heightmap.',halftone:'Dark pixels become larger dots; choose circles or squares.',pixel:'Each pixel becomes a block whose height follows image tone.'};
const number=(key,label,min,max,step,scope='all')=>`<label data-modes="${scope}">${label}<input data-param="${key}" type="number" min="${min}" max="${max}" step="${step}"></label>`;
const choice=(key,label,items,scope='all')=>`<label data-modes="${scope}">${label}<select data-param="${key}">${items.map(([v,l])=>`<option value="${v}">${l}</option>`).join('')}</select></label>`;
function dataURL(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('Could not read the image.'));reader.readAsDataURL(file)})}
function decodeSVG(url){const [head,...tail]=url.split(',');const body=tail.join(',');return head.includes(';base64')?new TextDecoder().decode(Uint8Array.from(atob(body),c=>c.charCodeAt(0))):decodeURIComponent(body)}
function safeSVG(source){
 if(source.length>2*1024*1024||/<!DOCTYPE|<!ENTITY/i.test(source))throw Error('Choose an SVG under 2 MB without document entities.');
 const doc=new DOMParser().parseFromString(source,'image/svg+xml');
 if(doc.querySelector('parsererror')||doc.documentElement.localName!=='svg'||doc.querySelectorAll('*').length>3000)throw Error('Choose a valid, simplified SVG.');
 if(doc.querySelector('script,foreignObject,iframe,object,embed,animate,animateTransform')||/@import|<\?xml-stylesheet/i.test(source))throw Error('Active SVG content is not supported.');
 for(const e of doc.querySelectorAll('*'))for(const a of e.attributes){if(/^on/i.test(a.name)||(/(?:^|:)href$/i.test(a.name)&&!a.value.startsWith('#')))throw Error('SVG must use only local vector artwork, without external links.')}
 // CSS rules may contain local paint servers, but never external URLs.
 for(const match of source.matchAll(/url\s*\(\s*([^)]*)\)/gi))if(!match[1].trim().replace(/^['"]|['"]$/g,'').startsWith('#'))throw Error('External SVG resources are not supported.');
 const root=doc.documentElement,view=(root.getAttribute('viewBox')||'').trim().split(/[\s,]+/).map(Number);
 if(view.length===4&&view.every(Number.isFinite)&&view[2]>0&&view[3]>0&&(!root.hasAttribute('width')||!root.hasAttribute('height')||root.getAttribute('width').includes('%')||root.getAttribute('height').includes('%'))){root.setAttribute('width',String(view[2]));root.setAttribute('height',String(view[3]))}
 if(!root.namespaceURI)return new XMLSerializer().serializeToString(root).replace(/^<svg\b/,'<svg xmlns="http://www.w3.org/2000/svg"');
 return new XMLSerializer().serializeToString(root);
}
function decodeImage(src){return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>{const w=img.naturalWidth,h=img.naturalHeight;if(!w||!h)return reject(Error('The image has no dimensions.'));const factor=Math.min(1,512/Math.max(w,h)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(w*factor));canvas.height=Math.max(1,Math.round(h*factor));const ctx=canvas.getContext('2d',{willReadFrequently:true});try{ctx.drawImage(img,0,0,canvas.width,canvas.height);const rgba=ctx.getImageData(0,0,canvas.width,canvas.height).data;resolve({width:canvas.width,height:canvas.height,rgba,preview:canvas.toDataURL('image/png'),aspect:h/w})}catch(e){reject(Error('Could not decode the image pixels.'))}};img.onerror=()=>reject(Error('This image could not be decoded. Choose PNG, JPEG, WebP or SVG.'));img.src=src})}
export function setupImageImport({ensureKernel,onImport,getSelection}){
 const button=document.createElement('button');button.className='shape';button.id='importSVG';button.title='Image to 3D · SVG, PNG, JPEG or WebP';
 button.innerHTML='<svg aria-hidden="true" viewBox="0 0 40 40"><rect x="5" y="5" width="30" height="27" rx="3" fill="none"/><circle cx="14" cy="13" r="3"/><path d="m6 28 9-10 6 5 6-9 8 10" fill="none"/></svg><span>Image to 3D</span>';
 document.getElementById('shapes').append(button);
 const card=document.createElement('section');card.id='imageEditCard';card.className='inspector-card';card.hidden=true;card.innerHTML='<h3>Image to 3D</h3><p class="hint" id="imageEditInfo"></p><button id="imageEdit">Edit image conversion</button>';document.getElementById('singleTransforms').before(card);
 const dialog=document.createElement('dialog');dialog.id='svgImportDialog';dialog.setAttribute('aria-labelledby','imageTitle');
 dialog.innerHTML=`<div class="share-heading"><h2 id="imageTitle">Image to 3D</h2><button id="svgClose" aria-label="Close Image to 3D">×</button></div>
 <p class="hint">Import SVG, PNG, JPEG, JPG or WebP. All processing stays on your device.</p><button id="svgChoose">Choose image</button><input id="svgFile" type="file" accept=".svg,.png,.jpeg,.jpg,.webp,image/svg+xml,image/png,image/jpeg,image/webp" hidden><span id="svgFilename" class="hint"></span>
 <details><summary>Or paste SVG code</summary><textarea id="svgCode" aria-label="SVG code" rows="3"></textarea><button id="svgRead">Load SVG</button></details>
 <div class="image-preview-grid"><section><h3>Original image</h3><div class="image-stage"><img id="imageOriginal" alt="Original image" hidden><span id="imagePlaceholder">Choose an image to begin</span></div></section><section><h3>Live 3D preview</h3><div id="imageModelPreview" class="image-stage"></div></section></div>
 <label>Conversion mode<select data-param="mode">${modes.map(([v,l])=>`<option value="${v}">${l}</option>`).join('')}</select></label><p id="imageModeHint" class="hint"></p>
 <div class="fields image-fields">
 ${number('width','Width · mm',.1,2000,.1)}<label>Height · mm (aspect locked)<input id="imageHeight" readonly></label>
 ${number('nozzle','Printer nozzle · mm',.1,2,.05)}
 ${choice('hilbertStyle','Variation',[['thickness','Line thickness'],['height','Extrusion height'],['density','Adaptive curve density']],'hilbert')}
 ${number('curve','Curve angle · degrees (0 = flat)',0,150,5,'lithophane')}
 ${choice('dotShape','Dot shape',[['circle','Circle'],['square','Square']],'halftone')}
 <label class="image-check"><input data-param="invert" type="checkbox"> Invert brightness</label>
 <label id="imageVectorControl" data-modes="standard" class="image-check"><input data-param="vector" type="checkbox"> Exact SVG vector contours</label>
 </div>
 <section class="image-smart-panel"><div class="image-smart-heading"><h3>Smart settings</h3><button id="imageReset" type="button" class="smallbtn">Reset</button></div><p id="imageAnalysis" class="hint">Choose an image to get local recommendations.</p>
 <div class="image-presets" role="group" aria-label="Print quality">${[['quick','Quick Print'],['balanced','Balanced'],['fine','Fine Detail'],['custom','Custom']].map(([v,l])=>`<button type="button" data-image-preset="${v}" aria-pressed="false">${l}</button>`).join('')}</div>
 <div id="imageKnobs" class="image-knobs">${[['detail','Detail','Fewer','More'],['thickness','Thickness','Thin','Thick'],['depth','Depth','Shallow','Deep'],['smoothness','Smoothness','Sharp','Smooth'],['contrast','Contrast','Soft','Strong']].map(([key,title,min,max])=>`<label><span>${title}<output data-knob-value="${key}">50</output></span><input type="range" aria-label="${title}" data-knob="${key}" min="0" max="100" value="50"><span class="image-knob-ends"><small>${min}</small><small>${max}</small></span></label>`).join('')}</div>
 <p id="imageRecommended" class="hint"></p></section>
 <details id="imageAdvanced"><summary>Advanced settings</summary><p class="hint">Fine-tune exact values. Editing these switches to Custom.</p><div class="fields image-fields">
 ${number('depth','Extrusion / relief depth · mm',.1,1000,.1,'standard hilbert relief halftone pixel')}
 ${number('base','Base thickness · mm',0,50,.1)}
 ${number('contrast','Contrast',-100,100,5)}${number('brightness','Brightness',-100,100,5)}
 ${number('resolution','Resolution · longest side',8,128,1,'standard relief lithophane halftone pixel hilbert')}
 ${number('smoothing','Smoothing passes',0,8,1,'standard relief lithophane halftone pixel hilbert')}
 ${number('threshold','Threshold · 0–1',0,1,.05,'standard')}
 ${number('iteration','Hilbert iterations',1,6,1,'hilbert')}
 ${number('minLine','Minimum line · mm',.1,50,.1,'hilbert')}${number('maxLine','Maximum line · mm',.1,50,.1,'hilbert')}
 ${number('minThickness','Minimum thickness · mm',.1,50,.1,'lithophane')}${number('maxThickness','Maximum thickness · mm',.1,50,.1,'lithophane')}
 ${number('spacing','Spacing · fraction of cell',0,.9,.05,'halftone pixel')}
 </div></details><p id="imageStats" class="hint" role="status" aria-live="polite"></p><ul id="imageWarnings" class="hint"></ul><p id="svgError" class="generator-error" role="alert"></p><div class="switches image-actions"><button id="imageCancel">Cancel</button><button id="svgInsert" class="primary" disabled>Add to workplane</button></div>`;
 document.body.append(dialog);
 const el=id=>dialog.querySelector('#'+id),controls=[...dialog.querySelectorAll('[data-param]')],get=key=>controls.find(c=>c.dataset.param===key);
 let source=null,pixels=null,vectorArt=null,preview=null,geometry=null,result=null,worker=null,workerURL=null,inFlight=false,timer,revision=0,loadRevision=0,edit=null,analysis=null,preset='balanced',knobs={...smartDefaults};
 function readParams(){return Object.fromEntries(controls.map(c=>[c.dataset.param,c.type==='checkbox'?c.checked:c.type==='number'?Number(c.value):c.value]))}
 function setParams(params){for(const c of controls){const v=params[c.dataset.param];if(c.type==='checkbox')c.checked=!!v;else c.value=v}}
 function smartUI(){const p=readParams(),exact=source?.format==='svg'&&p.mode==='standard'&&p.vector;
  for(const b of dialog.querySelectorAll('[data-image-preset]'))b.setAttribute('aria-pressed',String(b.dataset.imagePreset===preset));
  el('imageKnobs').hidden=preset==='custom';for(const input of dialog.querySelectorAll('[data-knob]')){const key=input.dataset.knob;input.value=knobs[key];input.disabled=!source||(exact&&['detail','smoothness','contrast'].includes(key));dialog.querySelector(`[data-knob-value="${key}"]`).textContent=knobs[key]}
  el('imageAnalysis').textContent=analysis?`${analysis.complexity>.65?'High':analysis.complexity>.25?'Moderate':'Low'} detail · ${analysis.span<.25?'Low':analysis.span<.65?'Moderate':'High'} contrast · analysed on device`:'Choose an image to get local recommendations.';
  el('imageRecommended').textContent=!source?'':preset==='custom'?'Manual settings · exact values below.':exact?'Exact SVG paths preserved. Thickness controls optional backing; depth controls extrusion.':p.mode==='hilbert'?`Recommended: ${p.iteration} iterations · ${p.minLine}–${p.maxLine} mm lines · ${p.depth} mm depth`:p.mode==='lithophane'?`Recommended: ${p.resolution} samples · ${p.minThickness}–${p.maxThickness} mm thickness`:`Recommended: ${p.resolution} samples · ${p.depth} mm depth · ${p.base} mm base`;
 }
 function recommend(){if(analysis&&preset!=='custom'){const p=readParams();if(p.width>0&&p.nozzle>=.1&&p.nozzle<=2)setParams(smartImageParams(p,analysis,preset,knobs))}smartUI()}
 function choosePreset(next){preset=next;if(next!=='custom'){knobs={...smartDefaults};el('imageAdvanced').open=false;recommend()}else{el('imageAdvanced').open=true;smartUI()}refresh()}
 function update(){const o=getSelection();card.hidden=!o?.userData.imageConversion;if(!card.hidden)card.querySelector('#imageEditInfo').textContent=modes.find(([k])=>k===o.userData.imageConversion.params.mode)?.[1]||'Editable image conversion'}
 function visibility(){const p=readParams(),exact=source?.format==='svg'&&p.mode==='standard'&&p.vector;el('imageModeHint').textContent=modeHint[p.mode];for(const label of dialog.querySelectorAll('[data-modes]')){const scopes=label.dataset.modes;label.hidden=scopes!=='all'&&!scopes.split(' ').includes(p.mode)}
  el('imageVectorControl').hidden=source?.format!=='svg'||p.mode!=='standard';
  for(const key of ['contrast','brightness','invert','resolution','smoothing','threshold'])get(key).disabled=!!exact;
  get('maxLine').disabled=p.hilbertStyle!=='thickness';el('imageHeight').value=pixels&&p.width?(p.width*(exact&&vectorArt?vectorArt.height/vectorArt.width:pixels.aspect)).toFixed(2):'';smartUI();
 }
 function stopWorker(){worker?.terminate();worker=null;inFlight=false;if(workerURL)URL.revokeObjectURL(workerURL);workerURL=null}
 function discard(){geometry?.dispose();geometry=null;result=null;el('svgInsert').disabled=true}
 function getWorker(){if(worker)return worker;workerURL=URL.createObjectURL(new Blob([__IMAGE_WORKER_SOURCE__],{type:'text/javascript'}));worker=new Worker(workerURL);worker.onmessage=({data})=>{inFlight=false;if(data.id!==revision||!dialog.open)return;if(data.error){el('svgError').textContent=data.error;el('imageStats').textContent='';return}result=data.result;geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.BufferAttribute(result.positions,3));geometry.setIndex(new T.BufferAttribute(result.indices,1));geometry.computeVertexNormals();geometry.computeBoundingBox();preview.show(geometry.clone());el('imageStats').textContent='Watertight mesh · '+result.stats.triangles.toLocaleString()+' triangles · '+result.stats.size.map(v=>v.toFixed(2)).join(' × ')+' mm';el('imageWarnings').replaceChildren(...result.stats.warnings.map(w=>{const li=document.createElement('li');li.textContent=w;return li}));el('svgInsert').disabled=false};worker.onerror=()=>{stopWorker();el('svgError').textContent='The geometry worker could not start. Reopen the wizard.';el('imageStats').textContent=''};return worker}
 function refresh(){clearTimeout(timer);const id=++revision;discard();visibility();el('svgError').textContent='';el('imageWarnings').replaceChildren();if(!pixels||!source){el('imageStats').textContent='';return}el('imageStats').textContent='Generating and checking geometry…';timer=setTimeout(async()=>{try{
  const p=readParams();let art=null;if(source.format==='svg'&&p.mode==='standard'&&p.vector){if(!vectorArt){const k=await ensureKernel();if(id!==revision||!dialog.open)return;vectorArt=parseSVGArtwork(decodeSVG(source.url),k)}art=vectorArt;visibility()}
  if(id!==revision||!dialog.open)return;if(inFlight)stopWorker();inFlight=true;getWorker().postMessage({id,image:{width:pixels.width,height:pixels.height,rgba:pixels.rgba,aspect:pixels.aspect},params:p,vectorArt:art});
 }catch(e){if(id===revision){el('svgError').textContent=e.message;el('imageStats').textContent=''}}},180)}
 async function loadSource(next){const id=++loadRevision;revision++;clearTimeout(timer);stopWorker();discard();preview?.clear();source=null;pixels=null;vectorArt=null;analysis=null;smartUI();el('imageOriginal').hidden=true;el('imagePlaceholder').hidden=false;el('svgError').textContent='';el('imageStats').textContent='Reading image…';try{
  if(typeof next.url!=='string'||!/^data:image\/(svg\+xml|png|jpeg|webp)[;,]/i.test(next.url)||next.url.length>12*1024*1024)throw Error('The saved image is not a supported local image.');
  const renderURL=next.format==='svg'?'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(safeSVG(decodeSVG(next.url))):next.url;
  const decoded=await decodeImage(renderURL);if(id!==loadRevision||!dialog.open)return;source=next;pixels=decoded;analysis=analyzeImage(decoded);analysis.aspect=decoded.aspect;el('imageOriginal').src=decoded.preview;el('imageOriginal').hidden=false;el('imagePlaceholder').hidden=true;el('svgFilename').textContent=next.name;recommend();refresh()
 }catch(e){if(id===loadRevision){el('svgError').textContent=e.message;el('imageStats').textContent=''}}}
 function open(o=null){edit=o;source=null;pixels=null;vectorArt=null;analysis=null;preset=o?.userData.imageConversion?.smart?.preset|| (o?'custom':'balanced');knobs={...smartDefaults,...o?.userData.imageConversion?.smart?.knobs};el('imageAdvanced').open=preset==='custom';el('svgFilename').textContent='';el('svgCode').value='';el('svgError').textContent='';el('imageStats').textContent='';el('imageWarnings').replaceChildren();el('imageOriginal').hidden=true;el('imagePlaceholder').hidden=false;setParams(o?.userData.imageConversion?.params||imageDefaults);el('svgInsert').textContent=o?'Update shape':'Add to workplane';dialog.showModal();preview=createGeneratorPreview(el('imageModelPreview'));visibility();if(o?.userData.imageConversion)loadSource(o.userData.imageConversion.source)}
 button.onclick=()=>open();card.querySelector('#imageEdit').onclick=()=>{const o=getSelection();if(o?.userData.imageConversion)open(o)};
 el('svgChoose').onclick=()=>el('svgFile').click();
 el('svgFile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;const extension=f.name.split('.').pop().toLowerCase(),format=extension==='svg'?'svg':extension==='jpg'?'jpeg':extension;if(!['svg','png','jpeg','webp'].includes(format)||f.size>(format==='svg'?2:8)*1024*1024){el('svgError').textContent='Choose a supported image under '+(format==='svg'?2:8)+' MB.';return}try{const url=await dataURL(new Blob([f],{type:'image/'+(format==='svg'?'svg+xml':format)}));if(!dialog.open)return;get('vector').checked=format==='svg';loadSource({format,name:f.name.replace(/\.[^.]+$/,''),url})}catch(e){el('svgError').textContent=e.message}};
 el('svgRead').onclick=()=>{get('vector').checked=true;loadSource({format:'svg',name:'SVG artwork',url:'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(el('svgCode').value)})};
 for(const b of dialog.querySelectorAll('[data-image-preset]'))b.onclick=()=>choosePreset(b.dataset.imagePreset);
 for(const input of dialog.querySelectorAll('[data-knob]'))input.oninput=()=>{knobs[input.dataset.knob]=Number(input.value);recommend();refresh()};
 el('imageReset').onclick=()=>choosePreset('balanced');
 controls.forEach(c=>c.addEventListener(c.tagName==='SELECT'||c.type==='checkbox'?'change':'input',()=>{if(c.closest('#imageAdvanced')){preset='custom';smartUI()}if(c.dataset.param==='mode'&&['hilbert','halftone','pixel','relief'].includes(c.value)&&Number(get('base').value)<.1)get('base').value=1.2;if(['width','nozzle','invert','mode','hilbertStyle','vector'].includes(c.dataset.param))recommend();refresh()}));
 el('svgInsert').onclick=()=>{if(!geometry||!result||!source)return;try{onImport(geometry.clone(),source.name,{source:{...source},params:{...result.params},stats:result.stats,smart:{preset,knobs:{...knobs}}},edit);dialog.close()}catch(e){el('svgError').textContent=e.message}};
 el('svgClose').onclick=el('imageCancel').onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>{revision++;loadRevision++;clearTimeout(timer);stopWorker();discard();preview?.dispose();preview=null;source=null;pixels=null;vectorArt=null;edit=null;el('imageOriginal').removeAttribute('src')});
 return {update};
}
