import {setupSketchEditor} from './sketch-editor.mjs';
import {setupSplitJoin} from './split-join-ui.mjs';
import {createGeneratorPreview} from './generator-preview.mjs';
import {setupImageImport} from './image-import-ui.mjs';
import {setupTransformToolbar} from './transform-toolbar.mjs';
import {setupUnifiedControls} from './unified-controls.mjs';
import {arrangementPlan,applyArrangement} from './arrange-selection.mjs';
import {setupInspectorPreview} from './inspector-preview.mjs';
import {setupSharing} from './sharing.mjs';
import {boxEdges} from './picked-edges.mjs';
import {chamferGeometry,chamferLimit} from './chamfer.mjs';
import {patternOffsets} from './pattern.mjs';
import {placeClear} from './placement.mjs';
import {alignToPrimary} from './align-primary.mjs';
import {constrainTape} from './tape-axis.mjs';
import {snapTapeEdge} from './tape-pick.mjs';
import {installAiHandoff} from './ai-handoff.mjs';
import {importRecipe,chatPrompt} from './recipe.mjs';
import {importSTL,maxFileBytes} from './stl-import.mjs';
import {createSelectionOutline} from './selection-outline.mjs';
import {createHandleValues} from './handle-values.mjs';
import {SmartTransformSnapping} from './snap-controller.mjs';
import {setupStudioUI} from './studio-ui.mjs';
import {printerPresets,getPrinterPreset} from './printer-presets.mjs';
import {ProjectLibrary} from './project-library.mjs';
import {captureProjectPreview,previewImportedProject,validateProject} from './project-previews.mjs';
import {setupPWA} from './pwa.mjs';
import {ensureGenerators} from './generators-runtime.mjs';
import {generatorDefaults,generatorNames,generatorDefinitions,buildParametricGeometry,previewTextStencil} from './parametric.mjs';
import {AdaptiveWorkplaneGrid} from './adaptive-grid.mjs';
import {roundBox,radiusLimit} from './box-rounding.mjs';
import {primitiveInfo,primitiveGeometry,checkedSegments,checkedSides,changePolygonSides} from './shapes.mjs';
import {defaults,normalizeSettings,unitFactor,toDisplay,toMillimeters,gridPoints} from './workspace.mjs';
import {navigationButtons,isNavigationGesture,nudgeDelta} from './navigation.mjs';
import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {TransformControls} from 'three/addons/controls/TransformControls.js';
import {SVGRenderer} from 'three/addons/renderers/SVGRenderer.js';
import {STLExporter} from 'three/addons/exporters/STLExporter.js';
import {dimensionScale,minDimensionMm,maxDimensionMm} from './inspector-dimensions.mjs';
import {groupLabels,leafMeshes,refreshMaterial,disposeModel,serializeObject,deserializeObject,booleanGeometry,groupSources,buildGroup,exportableSolids,curveSegments,retessellate,setMeshPreview} from './model.mjs';
const $=s=>document.getElementById(s), axes=['x','y','z'], deg=180/Math.PI;
let settings=defaults(),projectLibrary,studioUI,smartSnapping,splitUI,imageUI;
const display=value=>toDisplay(value,settings.units),millimeters=value=>toMillimeters(value,settings.units);
const formatted=value=>Number(display(value).toFixed(settings.units==='in'?5:3)).toString();
const scene=new T.Scene(); scene.background=new T.Color('#dce3e4');
const viewport=$('viewport');let renderer,compatibility=false;try{renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})}catch(e){compatibility=true;renderer=new SVGRenderer();renderer.setPixelRatio=()=>{};renderer.shadowMap={};renderer.setQuality('high');$('compatibilityHelp').hidden=false}renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;viewport.prepend(renderer.domElement);
const perspective=new T.PerspectiveCamera(40,1,.1,10000),ortho=new T.OrthographicCamera(-100,100,100,-100,.1,10000);let camera=perspective;camera.up.set(0,0,1);ortho.up.copy(camera.up);camera.position.set(220,-270,230);
let orbit=new OrbitControls(camera,renderer.domElement);orbit.target.set(0,0,12);orbit.enableDamping=true;orbit.screenSpacePanning=true;orbit.mouseButtons={LEFT:null,MIDDLE:T.MOUSE.PAN,RIGHT:T.MOUSE.ROTATE};
scene.add(new T.HemisphereLight(0xffffff,0x6b7560,2.8));const light=new T.DirectionalLight(0xfff7df,3);light.position.set(-80,-120,240);light.castShadow=true;light.shadow.mapSize.set(2048,2048);light.shadow.camera.left=-160;light.shadow.camera.right=160;light.shadow.camera.top=160;light.shadow.camera.bottom=-160;light.shadow.normalBias=.05;scene.add(light);if(compatibility){scene.add(new T.AmbientLight(0xffffff,1.2));light.intensity=.8}
const floor=new T.Mesh(new T.PlaneGeometry(256,256),new T.MeshStandardMaterial({color:0xa6b2b7,roughness:1,side:T.DoubleSide}));floor.position.z=-.04;floor.renderOrder=-3;floor.receiveShadow=true;scene.add(floor);
const workplaneGrid=new AdaptiveWorkplaneGrid(floor,scene,compatibility);
const border=new T.LineSegments(new T.EdgesGeometry(new T.PlaneGeometry(256,256)),new T.LineBasicMaterial({color:0x748b92}));scene.add(border);
const pivot=new T.Group();scene.add(pivot);let objects=[],selected=[],selectionRevision=0,primary=null,boxes=[],history=[],future=[],measuring=false,tapeAnchor=null,tapeHover=null,dragStart=null;
let transform=new TransformControls(camera,renderer.domElement);scene.add(transform.getHelper());transform.setSize(.8);transform.setTranslationSnap(1);transform.setRotationSnap(null);transform.addEventListener('dragging-changed',e=>{orbit.enabled=!e.value;if(e.value){closePattern();checkpoint();smartSnapping?.begin()}else{smartSnapping?.end();if(transform.getMode()==='scale'){refreshRoundedSize();updateBoxes()}updateInspector();persist();}});transform.addEventListener('objectChange',()=>{smartSnapping?.update();updateBoxes();updateInspector();});
const handleValues=createHandleValues(viewport,transform);
// Capture before OrbitControls and TransformControls receive a pointer event.
const inspectorHasFocus=()=>$('rightPanel').contains(document.activeElement);
renderer.domElement.setAttribute('tabindex','0');
const syncInspectorFocus=()=>{transform.enabled=!measuring&&!inspectorHasFocus()};
$('rightPanel').addEventListener('focusin',syncInspectorFocus);
$('rightPanel').addEventListener('focusout',()=>queueMicrotask(syncInspectorFocus));
$('rightPanel').addEventListener('pointerdown',event=>{
 const control=event.target.closest('input,select,textarea,button,a,summary,[tabindex]');if(!control||control===$('rightPanel'))$('rightPanel').focus({preventScroll:true});
});
let navigationGesture=false;
renderer.domElement.addEventListener('pointerdown',event=>{
  renderer.domElement.focus({preventScroll:true});syncInspectorFocus();
  navigationGesture=isNavigationGesture(event);
  orbit.mouseButtons=navigationButtons(event);
  if(navigationGesture)transform.enabled=false;
},{capture:true});
window.addEventListener('pointerup',syncInspectorFocus,true);
renderer.domElement.addEventListener('contextmenu',e=>e.preventDefault());
let preferredGroup='union',combining=false,editingResolution=false;
const colors=['#9bb875','#d4a475','#90b6b0','#c0a1c2','#d1c07d'];
function toast(s){$('toast').textContent=s;$('toast').style.display='block';clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('toast').style.display='none',3500)}
function appearance(o){refreshMaterial(o)}
function primitive(type){return primitiveGeometry(type,settings.defaultSegments)}
function addShape(type){checkpoint();let o=new T.Mesh(primitive(type),new T.MeshStandardMaterial());o.userData={name:type,primitiveType:type,segments:settings.defaultSegments,hole:false,color:colors[objects.length%colors.length]};if(type==='Polygon')o.userData.sides=6;o.geometry.computeBoundingBox();o.position.set(0,0,-o.geometry.boundingBox.min.z);appearance(o);placeClear([o],objects,settings);objects.push(o);scene.add(o);select([o]);persist();toast(type+' added to workplane')}
const icons={Box:'<use href="#lc-box"/>',Cylinder:'<ellipse cx="20" cy="10" rx="12" ry="5"/><path d="M8 10v22c0 7 24 7 24 0V10"/>',Sphere:'<circle cx="20" cy="20" r="15"/><ellipse cx="20" cy="20" rx="7" ry="15"/><path d="M5 20h30"/>',Polygon:'<path d="m20 3 14 8v16l-14 10-14-10V11Z M6 11l14 9 14-9 M20 20v17"/>',Cone:'<path d="m20 4-15 29q15 10 30 0Z"/>',Torus:'<use href="#lc-torus"/>',Pyramid:'<path d="m20 4-16 27 16 7 16-7Z M20 4v34"/>',Circle:'<ellipse cx="20" cy="22" rx="16" ry="9"/>',Rectangle:'<path d="m3 24 20-14 15 7-20 15Z"/>',Wedge:'<path d="m6 31 26-24 4 25Z M6 31l9 5 21-4"/>'};for(const [type,icon] of Object.entries(icons)){let b=document.createElement('button');b.className='shape';const libraryIcon=type==='Box'||type==='Torus';b.innerHTML=(libraryIcon?'<svg aria-hidden="true" class="library-icon" viewBox="0 0 24 24">':'<svg aria-hidden="true" viewBox="0 0 40 40">')+icon+'</svg>'+type;b.onclick=()=>addShape(type);$('shapes').append(b)}
$('shapes').append(...document.querySelectorAll('#shapes [data-generator]'),$('importRecipe'),$('importSTL'));
const aiHandoff=installAiHandoff($,chatPrompt);
$('buildRecipe').onclick=async()=>{
  const button=$('buildRecipe'),project=projectLibrary?.active?.id;
  button.disabled=true;
  $('recipeStatus').textContent='Building model…';
  try {
    const engine=await ensureGenerators();
    if (!$('recipeDialog').open) return;
    if(projectLibrary?.busy||project!==projectLibrary?.active?.id)throw Error('Open the target project and try again.');
    const mesh=importRecipe($('recipeInput').value,engine);
    mesh.userData.color=colors[objects.length%colors.length];
    appearance(mesh);placeClear([mesh],objects,settings);checkpoint();objects.push(mesh);scene.add(mesh);select([mesh]);fit();persist();
    aiHandoff.reset();
    $('recipeDialog').close();toast('JSON model added to the workplane.');
  } catch(error){$('recipeStatus').textContent=error.message;}
  finally{button.disabled=false;}
};
$('importSTL').onclick=()=>$('stlFile').click();
$('stlFile').onchange=async event=>{
  const file=event.target.files[0];
  event.target.value='';
  if(!file)return;
  const project=projectLibrary?.active?.id;
  $('importSTL').disabled=true;
  try{
    if(file.size>maxFileBytes)throw Error('Choose an STL smaller than 64 MiB.');
    const bytes=await file.arrayBuffer();
    if(project!==projectLibrary?.active?.id||projectLibrary?.busy)throw Error('The active project changed. Choose the file again.');
    const mesh=importSTL(bytes,file.name);
    mesh.userData.color=colors[objects.length%colors.length];
    appearance(mesh);
    placeClear([mesh],objects,settings);
    checkpoint();
    objects.push(mesh);
    scene.add(mesh);
    select([mesh]);
    fit();
    persist();
    toast('STL added to the workplane in millimeters.');
  }catch(error){toast(error.message)}
  finally{$('importSTL').disabled=false}
};
function release(){transform.detach();for(const o of selected)scene.attach(o);pivot.position.set(0,0,0);pivot.rotation.set(0,0,0);pivot.scale.set(1,1,1);pivot.updateMatrixWorld(true)}
function select(list){
 const next=list.filter(o=>objects.includes(o)&&o.visible);
 const changed=next.length!==selected.length||next.some((o,i)=>o!==selected[i]);
 if(changed){
  selectionRevision++;
  $('curvePanel').open=false;
  $('arrangePanel').open=false;
  $('curveFeedback').textContent='';
  $('curveResolution').value='';
  clearDimensionFeedback();
 }
 resetGap();pickingEdges=false;$('roundCard').open=false;closeChamfer();closePattern();patternDirection=0;release();selected=next;if(selected.length<2 || !selected.includes(primary))primary=null;updatePrimaryPicker();if(selected.length){if(selected.length===1){scene.updateMatrixWorld(true);pivot.position.copy(selected[0].position);pivot.quaternion.copy(selected[0].quaternion)}else{const b=new T.Box3();selected.forEach(o=>b.union(new T.Box3().setFromObject(o)));b.getCenter(pivot.position)}pivot.updateMatrixWorld(true);selected.forEach(o=>pivot.attach(o));if(selected.length===1)transform.attach(pivot)}if(selected.length===1&&selected[0].userData.sources)preferredGroup=selected[0].userData.groupType||'union';updateBoxes();updateInspector();if(changed)updateCurveUI(true);renderList();if(studioUI)positionSelectionTool();}
function updatePrimaryPicker(){
  const picker=$('primaryObject');
  $('alignSection').hidden=selected.length<2;
  picker.replaceChildren(new Option('Choose a selected shape',''));
  if(selected.length<2)return;
  selected.forEach((object,index)=>picker.add(new Option((index+1)+'. '+object.userData.name,object.uuid)));
  picker.value=primary?.uuid || '';
}
function choosePrimary(object){
  resetGap();
  primary=selected.includes(object)?object:null;
  $('primaryObject').value=primary?.uuid || '';
  updateBoxes();
  updateInspector();
}
$('primaryObject').onchange=e=>choosePrimary(selected.find(object=>object.uuid===e.target.value));
function pickObject(o,extend){
  if(!extend && selected.length>1 && selected.includes(o)){choosePrimary(o);return;}
  select(extend?(selected.includes(o)?selected.filter(x=>x!==o):[...selected,o]):[o]);
}
function updateBoxes(){boxes.forEach(b=>{scene.remove(b);b.geometry.dispose();b.material.dispose()});boxes=selected.map(o=>{let b=createSelectionOutline(o,compatibility,selected.length===1?transform.getMode():undefined);if(o===primary)b.material.color.setHex(0xe28717);scene.add(b);return b})}
function renderList(){
 $('sceneActions').hidden=!objects.length;
 $('noObjects').hidden=!!objects.length;
 $('showall').disabled=objects.every(o=>o.visible);
 $('selectall').disabled=objects.every(o=>!o.visible);
 updateViewportHint();
 $('count').textContent='('+objects.length+')';$('objects').innerHTML='';objects.forEach(o=>{const row=document.createElement('div');row.className='item'+(selected.includes(o)?' selected':'')+(!o.visible?' hidden':'');const dot=document.createElement('span');dot.className='dot';dot.style.background=o.userData.hole?'#88959a':o.userData.color;const name=document.createElement('span');name.className='name';name.textContent=o.userData.name+(o.userData.hole?' ◌':'');name.title=o.userData.name;name.onclick=e=>{if(!o.visible){checkpoint();o.visible=true}pickObject(o,e.shiftKey)};const eye=document.createElement('button');eye.type='button';eye.className='visibility-toggle';eye.title=(o.visible?'Hide ':'Show ')+o.userData.name;eye.setAttribute('aria-label',eye.title);eye.innerHTML='<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><use href="#'+(o.visible?'lc-eye':'lc-eye-off')+'"/></svg>';eye.onclick=()=>{checkpoint();o.visible=!o.visible;select(selected.filter(x=>x.visible));persist()};const check=document.createElement('input');check.type='checkbox';check.checked=selected.includes(o);check.setAttribute('aria-label','Select '+o.userData.name);check.onchange=()=>{if(!o.visible){checkpoint();o.visible=true}select(check.checked?[...selected.filter(x=>x!==o),o]:selected.filter(x=>x!==o))};row.append(check,dot,name,eye);$('objects').append(row)})}
function clearDimensionFeedback(){
 const feedback=$('dimensionFeedback');
 feedback.hidden=true;
 feedback.textContent='';
 document.querySelectorAll('#dims [aria-invalid]').forEach(input=>input.removeAttribute('aria-invalid'));
}
for(const [id,labels] of [['dims',['Width X','Depth Y','Height Z']],['pos',['X','Y','Z']],['rot',['X','Y','Z']]]) axes.forEach((axis,i)=>{
 const field=document.createElement('div');field.className='field';
 field.innerHTML='<label for="'+id+axis+'">'+labels[i]+'</label><input id="'+id+axis+'" type="number" step="'+(id==='dims'?'any':id==='rot'?'1':'.1')+'">';
 $(id).append(field);
 const input=$(id+axis);
 let edited=false,revision;
 if(id==='dims'){
  input.setAttribute('aria-describedby','dimensionFeedback');
  input.onfocus=()=>{edited=false;revision=selectionRevision};
  input.oninput=()=>{edited=true;clearDimensionFeedback()};
  const commit=()=>{
   if(!edited||revision!==selectionRevision||selected.length!==1)return;
   edited=false;
   const size=selectionSize(),entry=input.value.trim();
   const target=entry===formatted(maxDimensionMm)?maxDimensionMm:entry===''?NaN:millimeters(entry);
   const ratio=dimensionScale(size,axis,target,$('lockRatio').checked);
   if(ratio===null){
    const feedback=$('dimensionFeedback');
    feedback.textContent='Enter a dimension from '+formatted(minDimensionMm)+' to '+formatted(maxDimensionMm)+' '+settings.units+'.'+($('lockRatio').checked?' All dimensions must fit that range when proportions are locked.':'');
    feedback.hidden=false;
    input.setAttribute('aria-invalid','true');
   }else if(input.value!==formatted(size[axis]))editNumeric(id,axis,target,true,ratio);
   input.value=formatted(selectionSize()[axis]);
  };
  input.onblur=commit;
  input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();commit()}};
  return;
 }
 const commit=()=>{if(input.value.trim()==='')return;const value=Number(input.value);if(!Number.isFinite(value))return;if(editNumeric(id,axis,id==='rot'?value:millimeters(value),!edited))edited=true};
 input.oninput=commit;input.onchange=commit;input.onfocus=()=>edited=false;input.onblur=()=>{edited=false;updateInspector()};
});

function selectionSize(){scene.updateMatrixWorld(true);const b=new T.Box3(),inverse=pivot.matrixWorld.clone().invert();leafMeshes(selected).forEach(o=>{o.geometry.computeBoundingBox();b.union(o.geometry.boundingBox.clone().applyMatrix4(inverse.clone().multiply(o.matrixWorld)))});return b.getSize(new T.Vector3()).multiply(pivot.scale)}
let bevelPreview=null,bevelSource=null;
function clearBevelPreview(){
  if(!bevelPreview)return;
  bevelSource.material.visible=true;
  scene.remove(bevelPreview);
  bevelPreview.geometry.dispose();bevelPreview.material.dispose();
  bevelPreview=bevelSource=null;
}
function closeChamfer(){
  $('chamferCard').open=false;
  clearBevelPreview();
}
function previewChamfer(){
  clearBevelPreview();
  const mesh=selected[0],card=$('chamferCard');
  if(!card.open||card.hidden||!mesh)return;
  const edges=$('chamferEdges').value,field=$('chamferDistance');
  const distance=millimeters(field.valueAsNumber),limit=chamferLimit(selectionSize(),edges);
  const valid=Number.isFinite(distance)&&distance>=0&&distance<limit;
  $('chamferApply').disabled=!valid;
  $('chamferHint').textContent=!valid?'Enter a distance below '+formatted(limit)+' '+settings.units+'.':distance===0?'Apply to remove the chamfer.':'';
  if(!valid||!$('chamferPreview').checked)return;
  let geometry;
  if(distance===0&&mesh.userData.rounding){
    const temp=new T.Mesh(mesh.geometry.clone());
    mesh.getWorldScale(temp.scale);
    const {mode,radius,corner}=mesh.userData.rounding;
    roundBox(temp,mode,radius,corner);
    geometry=temp.geometry;temp.material.dispose();
  }else geometry=chamferGeometry(mesh,edges,distance).geometry;
  const material=mesh.material.clone();
  const normals=geometry.attributes.normal;
  const colors=[],base=material.color.clone(),accent=new T.Color(0xe7a952);
  const normal=new T.Vector3();
  for(let i=0;i<normals.count;i++){
    normal.fromBufferAttribute(normals,i);
    const sloped=[normal.x,normal.y,normal.z].filter(v=>Math.abs(v)>1e-7).length>1;
    colors.push(...(distance>0&&sloped?accent:base).toArray());
  }
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  material.vertexColors=true;material.color.set(0xffffff);
  bevelPreview=new T.Mesh(geometry,material);
  mesh.updateWorldMatrix(true,false);
  bevelPreview.matrixAutoUpdate=false;bevelPreview.matrix.copy(mesh.matrixWorld);
  scene.add(bevelPreview);bevelSource=mesh;mesh.material.visible=false;
}
$('chamferCard').ontoggle=()=>{
  if(!$('chamferCard').open){clearBevelPreview();return}
  if(!selected[0])return;
  closePattern();
  const saved=selected[0].userData.chamfer;
  $('chamferEdges').value=saved?.edges||'top';
  $('chamferDistance').value=display(saved?.distance??Math.min(2,chamferLimit(selectionSize(),'top')/2));
  previewChamfer();
};
$('chamferCard').oninput=previewChamfer;
$('chamferCancel').onclick=closeChamfer;
function setChamfer(mesh,edges,distance){
  if(!distance&&mesh.userData.rounding){
    const r=mesh.userData.rounding;
    delete mesh.userData.chamfer;
    roundBox(mesh,r.mode,r.radius,r.corner);
    return;
  }
  const result=chamferGeometry(mesh,edges,distance);
  mesh.geometry.dispose();mesh.geometry=result.geometry;

  if(distance)mesh.userData.chamfer={edges,distance:result.distance};
  else delete mesh.userData.chamfer;
}
$('chamferApply').onclick=()=>{
  const mesh=selected[0],edges=$('chamferEdges').value,distance=millimeters($('chamferDistance').valueAsNumber);
  closeChamfer();mutate(()=>setChamfer(mesh,edges,distance));
};
let pickingEdges=false,draftRadius=2;
const svgElement=tag=>document.createElementNS('http://www.w3.org/2000/svg',tag);
const edgePicker=svgElement('svg');
edgePicker.id='edgePicker';edgePicker.style.display='none';viewport.append(edgePicker);
function toggleEdge(name){
  const mesh=selected[0],r=mesh?.userData.rounding;
  if(!mesh||draftRadius<=0)return;
  const chosen=new Set(r?.mode==='picked'?r.corner:[]);
  if(chosen.has(name))chosen.delete(name);else chosen.add(name);
  mutate(()=>setRounding(mesh,chosen.size?'picked':'none',draftRadius,[...chosen]));
}
const edgeHandles=boxEdges.map(edge=>{
  const group=svgElement('g'),guide=svgElement('line'),target=svgElement('line');
  guide.setAttribute('class','edge-guide');target.setAttribute('class','edge-target');
  group.setAttribute('role','button');group.setAttribute('tabindex','0');
  group.setAttribute('aria-label','Round '+edge.name+' edge');
  group.onclick=e=>{e.stopPropagation();toggleEdge(edge.name)};
  group.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();toggleEdge(edge.name)}};
  group.append(guide,target);edgePicker.append(group);
  return {group,guide,target,edge};
});
let lastEdgeProjection="";
function drawEdgeHandles(){
  const mesh=selected[0],active=$('roundCard').open&&$('roundMode').value==='picked'&&selected.length===1;
  edgePicker.style.display=active?'block':'none';
  if(!active){lastEdgeProjection='';return}
  mesh.geometry.boundingBox||mesh.geometry.computeBoundingBox();
  const bounds=mesh.geometry.boundingBox;
  mesh.updateWorldMatrix(true,false);camera.updateMatrixWorld();
  const chosen=mesh.userData.rounding?.mode==='picked'?mesh.userData.rounding.corner:[];
  const key=[mesh.geometry.uuid,mesh.matrixWorld.elements,camera.matrixWorld.elements,camera.projectionMatrix.elements,viewport.clientWidth,viewport.clientHeight,chosen].join('|');
  if(key===lastEdgeProjection)return;
  lastEdgeProjection=key;
  for(const handle of edgeHandles){
    const {edge,group,guide,target}=handle;
    const on=chosen.includes(edge.name);
    group.setAttribute('aria-pressed',on);
    guide.setAttribute('stroke',on?'#ed8520':'#49709b');guide.setAttribute('stroke-width',on?'4':'1.5');
    let depth=0;
    for(const end of [0,1]){
      const point=new T.Vector3();
      for(const [axis,positive] of [[edge.axis,end],[edge.u,edge.su>0],[edge.v,edge.sv>0]])point.setComponent(axis,(positive?bounds.max:bounds.min).getComponent(axis));
      point.applyMatrix4(mesh.matrixWorld).project(camera);depth+=point.z;
      for(const line of [guide,target]){
        line.setAttribute('x'+(end+1),(point.x+1)*viewport.clientWidth/2);
        line.setAttribute('y'+(end+1),(1-point.y)*viewport.clientHeight/2);
      }
    }
    handle.depth=depth;
  }
  const ordered=[...edgeHandles].sort((a,b)=>b.depth-a.depth);
  ordered.forEach(({group},i)=>{if(edgePicker.children[i]!==group)edgePicker.insertBefore(group,edgePicker.children[i]||null)});
}
function updateRoundUI(){
  const mesh=selected.length===1?selected[0]:null;
  const editable=mesh&&['Box','Rectangle'].includes(primitiveInfo(mesh)?.type);
  $('roundCard').hidden=!editable;
  $('chamferCard').hidden=!editable;
  if(!editable)return;
  const rounding=mesh.userData.rounding;
  const mode=pickingEdges?'picked':rounding?.mode||'none', planar=['xy','xz','yz'].includes(mode);
  $('edgePickHelp').hidden=mode!=='picked';
  $('roundMode').value=mode;
  $('roundCornerRow').hidden=!planar;
  $('roundRadiusRow').hidden=mode==='none';
  if(planar && $('roundCorner').dataset.plane!==mode){
    const [u,v]=mode.toUpperCase();
    $('roundCorner').replaceChildren(new Option('All four corners','all'),...['++','-+','--','+-'].map(([a,b],i)=>new Option(a+u+' / '+b+v,String(i))));
    $('roundCorner').dataset.plane=mode;
  }
  $('roundCorner').value=rounding?.corner||'all';
  $('roundRadius').max=display(radiusLimit(selectionSize(),mode));
  if(mode==='picked'&&rounding?.mode==='picked')draftRadius=rounding.radius;
  $('roundRadius').value=formatted(mode==='picked'?draftRadius:rounding?.radius||0);
}
function applyRound(){
  const mesh=selected[0], mode=$('roundMode').value;
  pickingEdges=mode==='picked';
  if(pickingEdges){
    draftRadius=mesh.userData.rounding?.radius||Math.min(2,radiusLimit(selectionSize(),mode)/2);
    updateRoundUI();return;
  }
  const radius=mesh.userData.rounding?.radius??Math.min(2,radiusLimit(selectionSize(),mode)/2);
  mutate(()=>setRounding(mesh,mode,radius,$('roundCorner').value||'all'));
}
$('roundMode').onchange=$('roundCorner').onchange=applyRound;
$('roundRadius').onchange=()=>{
  const field=$('roundRadius');
  if(!field.value||!field.reportValidity()){updateRoundUI();return}
  if($('roundMode').value==='picked'){
    const mesh=selected[0],r=mesh.userData.rounding;
    draftRadius=millimeters(+field.value);
    if(r?.mode==='picked')mutate(()=>setRounding(mesh,'picked',draftRadius,r.corner));
    return;
  }
  mutate(()=>setRounding(selected[0],$('roundMode').value,millimeters(+field.value),$('roundCorner').value||'all'));
};
function setRounding(mesh,mode,radius,corner){
  roundBox(mesh,mode,radius,corner);
  const c=mesh.userData.chamfer;
  if(c)setChamfer(mesh,c.edges,c.distance);
}
function refreshRoundedSize(){
  const mesh=selected.length===1?selected[0]:null,r=mesh?.userData.rounding;
  if(r)roundBox(mesh,r.mode,r.radius,r.corner);
  const c=mesh?.userData.chamfer;if(c)setChamfer(mesh,c.edges,c.distance);
}
function updateInspector(){imageUI?.update();splitUI?.update();updatePolygonUI();updateArrangeUI();if($("patternPanel").open)refreshPattern();$("patternPanel").hidden=selected.length!==1;updateRoundUI();if($('chamferCard').open)previewChamfer();studioUI?.selection(selected.length,primary);$('singleTransforms').hidden=selected.length!==1;$('empty').hidden=!!selected.length;$('inspector').hidden=!selected.length;$('status').textContent=(selected.length?(selected.length+' selected · '):'')+objects.length+(objects.length===1?' object':' objects');updateGroupUI();updateCurveUI();updateParametricUI();['duplicate','delete'].forEach(id=>$(id).disabled=!selected.length);if(!selected.length)return;scene.updateMatrixWorld(true);const size=selectionSize();handleValues.setValues(size,pivot.position,pivot.rotation,formatted,settings.units);const name=selected.length===1?selected[0].userData.name:selected.length+' shapes';if(document.activeElement!==$('objectName'))$('objectName').value=name;$('objectName').disabled=selected.length!==1;for(const a of axes){for(const [id,v] of [['dims',size[a]],['pos',pivot.position[a]],['rot',pivot.rotation[a]*deg]])if(document.activeElement!==$(id+a))$(id+a).value=id==='rot'?Number(v.toFixed(3)):formatted(v)}for(const [id,active] of [['solid',selected.every(o=>!o.userData.hole)],['hole',selected.every(o=>o.userData.hole)]]){$(id).classList.toggle('active',active);$(id).setAttribute('aria-pressed',String(active));}$('color').value=selected[0].userData.color;$('stats').textContent=leafMeshes(selected).reduce((n,o)=>n+(o.geometry.index?o.geometry.index.count:o.geometry.attributes.position.count)/3,0).toLocaleString()+' triangles';}
function editNumeric(id,a,v,record=true,ratio=null){if(!selected.length||!Number.isFinite(v)||(id==='dims'&&ratio===null))return;const current=id==='dims'?selectionSize()[a]:id==='pos'?pivot.position[a]:pivot.rotation[a]*deg;if(Math.abs(current-v)<1e-9)return false;if(record)checkpoint();if(id==='dims'){if($('lockRatio').checked)pivot.scale.multiplyScalar(ratio);else pivot.scale[a]*=ratio;refreshRoundedSize()}else if(id==='pos')pivot.position[a]=v;else pivot.rotation[a]=v/deg;scene.updateMatrixWorld(true);updateBoxes();updateInspector();persist();return true}
function snapshot(){return {version:1,title:$('title').value,settings:{...settings},objects:objects.map(serializeObject)}}
function load(data,{save=true}={}){clearTape();if(data.version!==1||!Array.isArray(data.objects)||data.objects.length>1000)throw Error('Invalid littleCAD project');const nextSettings=normalizeSettings(data.settings);setMeshPreview([],nextSettings.meshView);const loaded=data.objects.map(deserializeObject);select([]);settings=nextSettings;rebuildWorkplane();syncWorkspaceUI();objects.forEach(o=>{scene.remove(o);disposeModel(o)});objects=loaded;if(!objects.length)studioUI?.expandShapeLibrary();uniqueLoadedGroupNames();objects.forEach(o=>scene.add(o));setProjectTitle(data.title||'Untitled design');renderList();updateInspector();if(save)persist()}
function uniqueGroupName(base,used){
 let name=base;
 for(let suffix=2;used.has(name);suffix++)name=base+' ('+suffix+')';
 used.add(name);
 return name;
}
function uniqueLoadedGroupNames(){
 const used=new Set(objects.filter(o=>!o.userData.autoGroupName).map(o=>o.userData.name));
 for(const o of objects)if(o.userData.autoGroupName)o.userData.name=uniqueGroupName(o.userData.name,used);
}
function checkpoint(){history.push(JSON.stringify(snapshot()));if(history.length>40)history.shift();future=[];updateHistory()}
function updateHistory(){$('undo').disabled=!history.length;$('redo').disabled=!future.length}
function undo(){if(!history.length)return;future.push(JSON.stringify(snapshot()));load(JSON.parse(history.pop()));updateHistory()}
function redo(){if(!future.length)return;history.push(JSON.stringify(snapshot()));load(JSON.parse(future.pop()));updateHistory()}
function persist(){projectLibrary?.scheduleSave()}

function mutate(fn){if(!selected.length)return;checkpoint();fn();scene.updateMatrixWorld(true);updateBoxes();updateInspector();renderList();persist()}
function drop(){mutate(()=>{const b=new T.Box3();selected.forEach(o=>b.union(new T.Box3().setFromObject(o)));pivot.position.z-=b.min.z})}
let gapPlan=null;
function resetGap(){
  gapPlan=null;
  $('alignGap').hidden=true;
}
function syncGapInput(){
  if(!gapPlan)return;
  $('gapDistance').step=settings.units==='in'?'0.01':'1';
  $('gapDistance').value=formatted(gapPlan.offset);
}
function align(axis,edge){
  if(selected.length<2 || !primary)return;
  checkpoint();
  alignToPrimary(selected,primary,axis,edge);
  gapPlan={axis,edge,offset:0,editing:false};
  const side={x:['left','center','right'],y:['front','center','back'],z:['bottom','center','top']}[axis][edge];
  $('gapDirection').textContent='From the '+side+' of '+primary.userData.name+' along world '+axis.toUpperCase()+'.';
  syncGapInput();
  $('alignGap').hidden=false;
  updateBoxes();updateInspector();persist();
}
$('gapDistance').oninput=e=>{
  const offset=millimeters(e.target.valueAsNumber);
  if(!gapPlan||!primary||!Number.isFinite(offset)||gapPlan.offset===offset)return;
  if(!gapPlan.editing){checkpoint();gapPlan.editing=true}
  alignToPrimary(selected,primary,gapPlan.axis,gapPlan.edge,offset);
  gapPlan.offset=offset;
  updateBoxes();updateInspector();persist();
  $('alignmentFeedback').textContent='Aligned with offset '+formatted(offset)+' '+settings.units+'.';
};
$('gapDistance').onblur=()=>{
  if(gapPlan){gapPlan.editing=false;syncGapInput()}
};
function groupMessage(message,error=false){$('groupFeedback').textContent=message;$('groupFeedback').classList.toggle('error',error);toast(message)}
function updateGroupUI(){
 const canUngroup=selected.length===1 && Boolean(selected[0].userData.sources?.length);
 $('groupCard').hidden=selected.length<2 && !canUngroup;
 $('inspectorUngroup').hidden=!canUngroup;
 $('inspectorUngroup').disabled=!canUngroup || combining;
 document.querySelectorAll('[data-group-type]').forEach(b=>{b.classList.toggle('active',b.dataset.groupType===preferredGroup);b.setAttribute('aria-pressed',b.dataset.groupType===preferredGroup);b.disabled=combining});
 $('groupDescription').textContent={bundle:'Keep parts and their colors together. No fusion or hole cutting.',union:'Fuse solids and subtract holes. Separate solids can remain disconnected.',intersection:'Keep only the volume shared by the solids, then subtract holes.'}[preferredGroup];
 $('groupSelection').textContent=selected.length===1&&selected[0].userData.sources?'Selected group: '+groupLabels[selected[0].userData.groupType||'union']+' · choose a type to change it.':selected.length+' shapes selected.';
 $('applyGroup').disabled=combining;$('applyGroup').textContent=combining?'Working…':selected.length===1&&selected[0].userData.sources?'Apply group type':'Combine selected shapes';
}
function chooseGroup(kind){preferredGroup=kind;updateGroupUI()}
document.querySelectorAll('[data-group-type]').forEach(b=>b.onclick=()=>chooseGroup(b.dataset.groupType));$('applyGroup').onclick=()=>combine();
async function combine(kind=preferredGroup){
 if(combining||editingResolution)return;
 if(selected.length<2&&!(selected.length===1&&selected[0].userData.sources)){groupMessage('Select at least two shapes using the checkboxes in Scene objects, then choose a group type.',true);return}
 if(!groupLabels[kind])kind=preferredGroup;
 const list=[...selected],changing=list.length===1;let inputs;
 try{inputs=changing?groupSources(list[0]):list.map(o=>deserializeObject(serializeObject(o)))}catch(e){groupMessage('Could not read the group: '+e.message,true);return}
 const preserveHole=changing&&list[0].userData.hole;
 combining=true;updateGroupUI();groupMessage('Creating '+groupLabels[kind]+'…');await new Promise(r=>setTimeout(r,30));
 try{
  if(leafMeshes(inputs).some(o=>o.userData.parametric || o.userData.recipePart))await ensureGenerators();
  if(list.length!==selected.length||list.some((o,i)=>o!==selected[i]||!objects.includes(o)))throw Error('Selection changed. Select the shapes again and retry.');
  const o=buildGroup(inputs,kind);
  if(changing){o.userData.name=list[0].userData.name;o.userData.autoGroupName=list[0].userData.autoGroupName;o.userData.hole=preserveHole;appearance(o)}
  else o.userData.name=uniqueGroupName(o.userData.name,new Set(objects.filter(part=>!list.includes(part)).map(part=>part.userData.name)));
  checkpoint();select([]);list.forEach(old=>{scene.remove(old);objects.splice(objects.indexOf(old),1);disposeModel(old)});scene.add(o);objects.push(o);select([o]);persist();
  groupMessage(kind==='bundle'?'Bundled. Parts and hole markers are preserved.':kind==='intersection'?'Intersection created from the shared volume.':'Union created. Solid parts fused and holes subtracted.');
 }catch(e){console.error(e);groupMessage(e.message+' Your original shapes are unchanged.',true)}finally{inputs.forEach(disposeModel);combining=false;updateGroupUI()}
}
function separate(){if(selected.length!==1||!selected[0].userData.sources)return;const o=selected[0];let parts;try{parts=groupSources(o)}catch(e){groupMessage('Could not ungroup: '+e.message,true);return}checkpoint();select([]);scene.remove(o);objects.splice(objects.indexOf(o),1);disposeModel(o);parts.forEach(p=>{scene.add(p);objects.push(p)});select(parts);persist();groupMessage('Ungrouped. Original parts restored at their current position.')}
let arrangeUnits='mm';
function updateArrangeUI(){
 if(arrangeUnits!==settings.units){const factor=arrangeUnits==='in'?25.4:1;for(const id of ['arrangeGapX','arrangeGapY','arrangeRadius'])$(id).value=formatted(+$(id).value*factor);arrangeUnits=settings.units}

 const count=selected.length,panel=$('arrangePanel');panel.hidden=count<2;
 const circle=$('arrangeMode').value==='circle';$('arrangeGrid').hidden=circle;$('arrangeCircle').hidden=!circle;
 $('arrangeColumns').max=String(Math.max(1,count));
 $('arrangeSummary').textContent=count<2?'Select two or more objects.':count+' objects · '+(circle?'even spacing around circle':Math.ceil(count/Math.max(1,+$('arrangeColumns').value))+' rows')+' · centered on selection · selection order';
}
$('arrangeMode').onchange=updateArrangeUI;$('arrangeColumns').oninput=updateArrangeUI;
$('arrangePanel').addEventListener('toggle',()=>{
 if(!$('arrangePanel').open)return;
 $('arrangeColumns').value=Math.min(selected.length,Math.max(1,+$('arrangeColumns').value));
 $('arrangeFeedback').textContent='';updateArrangeUI();
});
$('applyArrangement').onclick=()=>{
 try{
  const list=[...selected],plan=arrangementPlan(list,{mode:$('arrangeMode').value,columns:+$('arrangeColumns').value,gapX:millimeters(+$('arrangeGapX').value),gapY:millimeters(+$('arrangeGapY').value),radius:millimeters(+$('arrangeRadius').value),startAngle:+$('arrangeAngle').value});
  checkpoint();select([]);applyArrangement(plan);select(list);persist();
  $('arrangeFeedback').textContent='Arranged '+list.length+' objects. Undo restores their previous positions.';
  toast('Selection arranged in a '+$('arrangeMode').value+'.');
 }catch(error){$('arrangeFeedback').textContent=error.message}
};
const patternPanel=$('patternPanel'), ghosts=new T.Group();
scene.add(ghosts);
const patternGuideMaterial=new T.LineDashedMaterial({color:0xc6733c,dashSize:2,gapSize:1});
const ghostMaterial=new T.MeshBasicMaterial({color:0xe18443,transparent:true,opacity:.36,depthWrite:false});
let patternMode='circle', patternDirection=0, pickingCenter=false;
function closePattern(){
  $('patternPanel').open=false;
  pickingCenter=false;
  ghosts.clear();
}
function refreshPattern(){
  ghosts.clear();
  if(!patternPanel.open||selected.length!==1)return [];
  const source=selected[0],circle=patternMode==='circle',grid=patternMode==='grid';
  for(const btn of patternPanel.querySelectorAll('[data-pattern]'))btn.setAttribute('aria-pressed',btn.dataset.pattern===patternMode);
  for(const [id,show] of Object.entries({ptCount:!grid,ptCols:grid,ptRows:grid,ptGap:grid,ptAxis:!circle&&!grid,ptSpacing:!circle,ptRadius:circle,ptSweep:circle}))$(id).parentElement.hidden=!show;
  $('ptPick').hidden=!circle;
  $('ptPick').textContent=pickingCenter?'Click a point on the workplane':'Pick center on workplane';
  $('ptSpacingLabel').textContent=grid?'Column spacing · mm':'Spacing · mm';
  const number=id=>$(id).valueAsNumber;
  try{
    const offsets=patternOffsets({mode:patternMode,count:number('ptCount'),cols:number('ptCols'),rows:number('ptRows'),axis:$('ptAxis').value,spacing:number('ptSpacing'),gap:number('ptGap'),radius:number('ptRadius'),sweep:number('ptSweep'),direction:patternDirection},1000-objects.length);
    if($('ptPreview').checked){
      source.updateWorldMatrix(true,true);
      if(circle){
        const center=new T.Box3().setFromObject(source).getCenter(new T.Vector3());
        const radius=number('ptRadius'), sweep=number('ptSweep')*Math.PI/180;
        center.x-=radius*Math.cos(patternDirection);
        center.y-=radius*Math.sin(patternDirection);
        const points=Array.from({length:97},(_,i)=>{
          const angle=patternDirection+sweep*i/96;
          return new T.Vector3(center.x+radius*Math.cos(angle),center.y+radius*Math.sin(angle),center.z);
        });
        const guide=new T.Line(new T.BufferGeometry().setFromPoints(points),patternGuideMaterial);
        guide.computeLineDistances();
        ghosts.add(guide);
      }
      source.traverse(mesh=>{
        if(!mesh.isMesh)return;
        if(compatibility){
          for(const offset of offsets){
            const ghost=new T.Mesh(mesh.geometry,ghostMaterial);
            ghost.matrixAutoUpdate=false;
            ghost.matrix.makeTranslation(...offset).multiply(mesh.matrixWorld);
            ghosts.add(ghost);
          }
          return;
        }
        const instances=new T.InstancedMesh(mesh.geometry,ghostMaterial,offsets.length);
        const matrix=new T.Matrix4();
        offsets.forEach((offset,i)=>instances.setMatrixAt(i,matrix.makeTranslation(...offset).multiply(mesh.matrixWorld)));
        ghosts.add(instances);
      });
    }
    const label=offsets.length===1?'1 copy':offsets.length+' copies';
    $('ptMessage').textContent='1 original + '+label;
    $('ptApply').textContent='Add '+label;
    $('ptApply').disabled=pickingCenter;
    return offsets;
  }catch(error){$('ptMessage').textContent=error.message;$('ptApply').disabled=true;$('ptApply').textContent='Add copies';return []}
}
ghosts.addEventListener('childremoved',({child})=>{if(child.isLine)child.geometry.dispose();else child.dispose?.()});
patternPanel.ontoggle=()=>{if(patternPanel.open)closeChamfer();pickingCenter=false;refreshPattern()};
patternPanel.oninput=refreshPattern;
patternPanel.querySelectorAll('[data-pattern]').forEach(btn=>btn.onclick=()=>{patternMode=btn.dataset.pattern;pickingCenter=false;refreshPattern()});
$('ptPick').onclick=()=>{pickingCenter=!pickingCenter;refreshPattern()};
$('ptCancel').onclick=closePattern;
$('ptApply').onclick=()=>{
  const offsets=refreshPattern();
  if(!offsets.length||pickingCenter)return;
  const source=serializeObject(selected[0]);
  const copies=offsets.map((offset,index)=>{
    const copy=deserializeObject(source);
    copy.position.add(new T.Vector3(...offset));
    copy.userData.name+=' copy '+(index+1);
    return copy;
  });
  checkpoint();
  copies.forEach(copy=>{scene.add(copy);objects.push(copy)});
  select(copies);persist();
};
function duplicate(){if(!selected.length)return;checkpoint();const list=selected.map(o=>{const n=deserializeObject(serializeObject(o));n.userData.name+=' copy';return n});placeClear(list,objects,settings);list.forEach(o=>{scene.add(o);objects.push(o)});select(list);persist()}
function remove(){if(!selected.length)return;checkpoint();const list=[...selected];select([]);list.forEach(o=>{scene.remove(o);objects.splice(objects.indexOf(o),1);disposeModel(o)});renderList();updateInspector();persist()}
function download(content,name,type='application/octet-stream'){const url=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)}
function syncProjectLabel(){
  const name=$('title').value.trim()||'Untitled design';
  $('projectMenuName').textContent=name;
  $('projectMenuName').parentElement.title=name+' · Project menu';
}
function setProjectTitle(value){$('title').value=value;syncProjectLabel()}
$('title').addEventListener('input',syncProjectLabel);
const projectToggle=$('projectToggle'),projectMenu=$('projectMenu');
function closeProjectMenu(){
  projectMenu.hidden=true;
  projectToggle.setAttribute('aria-expanded','false');
}
function placeProjectMenu(){
  if(projectMenu.hidden || projectMenu.parentElement.classList.contains('all-controls'))return;
  const rect=projectToggle.getBoundingClientRect();
  const top=rect.bottom+4;
  projectMenu.style.top=top+'px';
  projectMenu.style.left=Math.max(8,Math.min(rect.left,document.documentElement.clientWidth-projectMenu.offsetWidth-8))+'px';
  projectMenu.style.setProperty('--menu-room',Math.max(0,window.innerHeight-top-8)+'px');
}
projectToggle.onclick=()=>{
  if(!projectMenu.hidden){closeProjectMenu();return}
  projectMenu.hidden=false;
  projectToggle.setAttribute('aria-expanded','true');
  placeProjectMenu();
};
document.addEventListener('pointerdown',event=>{
  if(!projectMenu.hidden&&!projectToggle.contains(event.target)&&!projectMenu.contains(event.target))closeProjectMenu();
},true);
document.addEventListener('focusin',event=>{
  if(!projectMenu.hidden&&!projectToggle.contains(event.target)&&!projectMenu.contains(event.target))closeProjectMenu();
});
document.addEventListener('keydown',event=>{
  if(!projectMenu.hidden && event.key==='Escape'){
    event.preventDefault();event.stopImmediatePropagation();closeProjectMenu();projectToggle.focus();
  }
},true);
projectMenu.addEventListener('click',event=>{
  if(event.target.closest('button,a'))closeProjectMenu();
});
window.addEventListener('resize',placeProjectMenu);
projectToggle.closest('header').addEventListener('scroll',placeProjectMenu);
function showAbout(){
  const dialog=$('aboutPage');
  if(location.hash==='#about'&&!dialog.open){
    closeProjectMenu();
    dialog.showModal();
  }else if(location.hash!=='#about'&&dialog.open)dialog.close();
}
$('aboutBack').onclick=()=>$('aboutPage').close();
$('aboutPage').addEventListener('close',()=>{
  if(location.hash==='#about')window.history.replaceState(null,'',location.pathname+location.search);
});
window.addEventListener('hashchange',showAbout);
showAbout();
function fileName(){return ($('title').value||'design').replace(/[^\w -]/g,'_')}
function exportSTL(){
  if(!exportableSolids(objects).length){toast('Add a visible solid before exporting.');return}
  $('stlExportStatus').textContent='';
  $('stlExportDialog').showModal();
}
$('stlDownload').onclick=async()=>{
  const quality=document.querySelector('input[name="stlQuality"]:checked').value;
  const group=new T.Group(),button=$('stlDownload'),dialog=$('stlExportDialog');
  button.disabled=true;$('stlDetail').disabled=true;
  $('stlExportStatus').textContent='Preparing STL…';
  const sources=objects.filter(o=>o.visible).map(serializeObject);
  const name=fileName();
  try{
    if(quality!=='full')await ensureGenerators();
    await new Promise(resolve=>setTimeout(resolve,0));
    if(!dialog.open)return;
    for(const data of sources){
      const source=deserializeObject(data);
      if(quality==='full'){group.add(source);continue}
      try{group.add(retessellate(source,Number(quality),{cap:true}))}
      finally{disposeModel(source)}
    }
    group.updateMatrixWorld(true);
    const output=new T.Group();
    for(const mesh of exportableSolids(group.children))output.add(deserializeObject(serializeObject(mesh)));
    try{
      output.updateMatrixWorld(true);
      const result=new STLExporter().parse(output,{binary:true});
      download(result,name+(quality==='full'?'':quality==='64'?'-medium':'-smallest')+'.stl');
      dialog.close();
      toast('STL exported · '+(result.byteLength/1000000).toFixed(2)+' MB · '+result.getUint32(80,true).toLocaleString()+' triangles');
    }finally{output.children.forEach(disposeModel)}
  }catch(error){
    $('stlExportStatus').textContent='Could not export: '+error.message;
  }finally{
    group.children.forEach(disposeModel);
    button.disabled=false;$('stlDetail').disabled=false;
  }
};

const raycaster=new T.Raycaster(),pointer=new T.Vector2();function intersections(e){const r=renderer.domElement.getBoundingClientRect();pointer.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);raycaster.setFromCamera(pointer,camera);return raycaster.intersectObjects(objects.filter(o=>o.visible),true)}
for(const type of ['pointerdown','pointerup']){
  renderer.domElement.addEventListener(type,e=>{
    if(!pickingCenter||e.button!==0||isNavigationGesture(e))return;
    e.stopImmediatePropagation();
    if(type==='pointerdown')return;
    intersections(e);
    const point=raycaster.ray.intersectPlane(tapePlane,new T.Vector3());
    if(!point)return;
    const origin=new T.Box3().setFromObject(selected[0]).getCenter(new T.Vector3());
    const dx=origin.x-point.x,dy=origin.y-point.y;
    patternDirection=Math.atan2(dy,dx);
    $('ptRadius').value=Math.hypot(dx,dy);
    pickingCenter=false;refreshPattern();
  },true);
}
renderer.domElement.addEventListener('pointerdown',e=>{dragStart={x:e.clientX,y:e.clientY}});
renderer.domElement.addEventListener('pointerup',e=>{if(navigationGesture||e.ctrlKey||e.metaKey||e.button!==0||!dragStart||Math.hypot(e.clientX-dragStart.x,e.clientY-dragStart.y)>4||(!measuring&&transform.axis))return;
  if(measuring){
    const hit=pickTape(e,e.shiftKey);
    if(hit){
      if(tapeAnchor){
        tapeOverlay.style.display='block';
        const view=createTapeView();
        dimensions.push({first:tapeAnchor,target:hit,view});
        drawDimension(view,tapeAnchor,hit,true);
        tapeAnchor=null;
      }else tapeAnchor=hit;
      pendingTapeMove=lastTapeMove=tapeHover=null;
      drawTape();
    }
    return;
  }
  const hits=intersections(e);if(hits.length){let o=hits[0].object;while(o.parent&&!objects.includes(o))o=o.parent;pickObject(o,e.shiftKey)}else if(!e.shiftKey)select([])});
const tapePlane=new T.Plane(new T.Vector3(0,0,1),0);
function pickTape(e,shift){
  const rect=renderer.domElement.getBoundingClientRect(), x=e.clientX-rect.left,y=e.clientY-rect.top;
  const meshes=leafMeshes(objects);
  scene.updateMatrixWorld(true);camera.updateMatrixWorld();
  const snap=snapTapeEdge(meshes,camera,rect.width,rect.height,x,y);
  if(shift&&tapeAnchor){
    pointer.set(x/rect.width*2-1,1-y/rect.height*2);
    raycaster.setFromCamera(pointer,camera);
    return constrainTape(tapeAnchor.point,raycaster.ray,camera,rect.width,rect.height,{x,y},snap,tapeHover?.axis);
  }
  if(snap)return snap;
  const hits=intersections(e);
  if(hits.length)return {point:hits[0].point,kind:'Surface'};
  const point=raycaster.ray.intersectPlane(tapePlane,new T.Vector3());
  return point?{point,kind:'Workplane'}:null;
}
let pendingTapeMove=null,lastTapeMove=null,tapeShift=false;
function tapeModifier(e){
  if(e.key!=='Shift')return;
  tapeShift=e.type==='keydown';
  if(measuring&&tapeAnchor)pendingTapeMove=lastTapeMove;
}
window.addEventListener('keydown',tapeModifier);
window.addEventListener('keyup',tapeModifier);
window.addEventListener('blur',()=>{tapeShift=false;pendingTapeMove=lastTapeMove=null;tapeHover=null});
renderer.domElement.addEventListener('pointermove',e=>{
  if(measuring&&!e.buttons){tapeShift=e.shiftKey;pendingTapeMove=lastTapeMove=e}
});
renderer.domElement.addEventListener('pointerleave',()=>{lastTapeMove=pendingTapeMove=null;tapeHover=null});
const tapeOverlay=$('tapeOverlay');
const dimensions=[];
const templateGroup=tapeOverlay.firstElementChild.cloneNode(true);
function tapeView(group,label){
  const parts=Object.fromEntries([...group.children].map(el=>[el.dataset.tape,el]));
  return {group,label,...parts};
}
const liveTape=tapeView(tapeOverlay.firstElementChild,viewport.querySelector('.measurement'));
function createTapeView(){
  const group=templateGroup.cloneNode(true),label=document.createElement('div');
  label.className='measurement';
  tapeOverlay.insertBefore(group,liveTape.group);
  viewport.insertBefore(label,liveTape.label);
  return tapeView(group,label);
}
function clearTape(){
  tapeAnchor=tapeHover=lastTapeMove=pendingTapeMove=null;
  for(const {view} of dimensions){view.group.remove();view.label.remove()}
  dimensions.length=0;
  liveTape.label.style.display=tapeOverlay.style.display='none';
}
const previousTapeMatrix=new T.Matrix4(),currentTapeMatrix=new T.Matrix4();
let previousTapeLayout='';
function drawTape(){
  if(pendingTapeMove){tapeHover=pickTape(pendingTapeMove,tapeShift);pendingTapeMove=null}
  tapeOverlay.style.display=dimensions.length||tapeAnchor||tapeHover?'block':'none';
  if(dimensions.length){
    camera.updateMatrixWorld();
    currentTapeMatrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    const layout=[viewport.clientWidth,viewport.clientHeight,settings.units].join('/');
    if(layout!==previousTapeLayout||!previousTapeMatrix.equals(currentTapeMatrix)){
      for(const {first,target,view} of dimensions)drawDimension(view,first,target,true);
      previousTapeMatrix.copy(currentTapeMatrix);
      previousTapeLayout=layout;
    }
  }
  drawDimension(liveTape,tapeAnchor,tapeHover,false);
}
function drawDimension(view,first,target,finished){
  const w=viewport.clientWidth,h=viewport.clientHeight;
  const project=p=>{const v=p.clone().project(camera);return {x:(1+v.x)*w/2,y:(1-v.y)*h/2,z:v.z}};
  const a=first&&project(first.point),b=target&&project(target.point);
  const visible=(a||b)&&[a,b].every(p=>!p||Math.abs(p.z)<=1);
  view.group.style.display=visible?'':'none';
  const label=view.label;label.style.display=visible?'block':'none';
  if(!visible)return;
  const circle=(el,p)=>{el.style.display=p?'':'none';if(p){el.setAttribute('cx',p.x);el.setAttribute('cy',p.y)}};
  const xy=p=>p.x+' '+p.y;
  circle(view.start,a);circle(view.end,b);
  const edge=target?.start&&!finished?target:null;
  view.edge.setAttribute('d',edge?'M'+xy(project(edge.start))+'L'+xy(project(edge.end)):'');
  let arrows='',witness='',pos=b||a,message=first?'Start set · choose endpoint':target.kind;
  if(a&&b){
    const d=target.point.clone().sub(first.point),len=Math.hypot(b.x-a.x,b.y-a.y);
    const ux=len?(b.x-a.x)/len:1,uy=len?(b.y-a.y)/len:0;
    const offset=(p,t,n)=>({x:p.x+t*ux-n*uy,y:p.y+t*uy+n*ux});
    const p=offset(a,0,-16),q=offset(b,0,-16);
    const tip=Math.min(8,len*.35),wing=tip*.48;
    arrows='M'+xy(p)+'L'+xy(q);
    for(const [end,sign] of [[p,1],[q,-1]])arrows+='M'+xy(offset(end,sign*tip,wing))+'L'+xy(end)+'L'+xy(offset(end,sign*tip,-wing));
    witness='M'+xy(a)+'L'+xy(p)+'M'+xy(b)+'L'+xy(q);
    pos={x:(p.x+q.x)/2,y:(p.y+q.y)/2};
    message=formatted(d.length())+' '+settings.units+(!finished||target.axis?' · '+target.kind:'')+'<br>ΔX '+formatted(Math.abs(d.x))+' · ΔY '+formatted(Math.abs(d.y))+' · ΔZ '+formatted(Math.abs(d.z));
  }
  view.arrows.setAttribute('d',arrows);view.witness.setAttribute('d',witness);
  if(label.innerHTML!==message)label.innerHTML=message;
  label.style.left=Math.max(3,Math.min(w-label.offsetWidth-3,pos.x+10))+'px';
  label.style.top=Math.max(3,Math.min(h-label.offsetHeight-3,pos.y-label.offsetHeight-8))+'px';
}
function updateViewportHint(){
 const tip=$('emptyScene'),show=!objects.length&&!measuring;
 if(show&&tip.hidden)studioUI?.expandShapeLibrary();
 tip.hidden=!show;
 $('modeHint').hidden=!measuring;
}
function toggleMeasure(force){
 measuring=force??!measuring;
 for(const id of ['measure','viewportMeasure']){
  $(id).classList.toggle('active',measuring);
  $(id).setAttribute('aria-pressed',String(measuring));
 }
 transform.enabled=!measuring;
 transform.getHelper().visible=!measuring;
 renderer.domElement.style.cursor=measuring?'crosshair':'default';
 $('modeHint').textContent=measuring?'Click two points for each measurement. Shift locks an axis. Esc clears the measurements.':'';
 updateViewportHint();positionSelectionTool();
 if(!measuring)clearTape();
}
function resize(){const w=viewport.clientWidth,h=viewport.clientHeight;renderer.setSize(w,h);perspective.aspect=w/h;perspective.updateProjectionMatrix();const scale=120;ortho.left=-scale*w/h;ortho.right=scale*w/h;ortho.top=scale;ortho.bottom=-scale;ortho.updateProjectionMatrix()};new ResizeObserver(resize).observe(viewport);
function view(dir){const target=orbit.target.clone(),distance=Math.max(80,camera.position.distanceTo(target));camera.position.copy(target).add(new T.Vector3(...dir).normalize().multiplyScalar(distance));orbit.update()}
function fit(){const b=new T.Box3();(selected.length?selected:objects.filter(o=>o.visible)).forEach(o=>b.union(new T.Box3().setFromObject(o)));if(b.isEmpty()){orbit.target.set(0,0,0);camera.position.set(220,-270,230)}else{const s=b.getSize(new T.Vector3()).length();const direction=camera.position.clone().sub(orbit.target).normalize();b.getCenter(orbit.target);camera.position.copy(orbit.target).addScaledVector(direction,Math.max(45,s*1.7));if(camera===ortho){ortho.zoom=180/Math.max(30,s);ortho.updateProjectionMatrix()}}orbit.update()}
function mode(m){if(measuring)toggleMeasure(false);unifiedControls.setEnabled(m==='all');transform.setMode(m==='all'?'translate':m);updateBoxes();studioUI?.setMode(m);for(const [id,val] of [['move','translate'],['rotate','rotate'],['scale','scale']])$(id).classList.toggle('active',m===val)}
$('move').onclick=()=>mode('translate');$('rotate').onclick=()=>mode('rotate');$('scale').onclick=()=>mode('scale');$('undo').onclick=undo;$('redo').onclick=redo;$('duplicate').onclick=duplicate;$('delete').onclick=remove;$('inspectorUngroup').onclick=separate;$('drop').onclick=drop;$('center').onclick=()=>mutate(()=>{const b=new T.Box3();selected.forEach(o=>b.union(new T.Box3().setFromObject(o)));const c=b.getCenter(new T.Vector3());pivot.position.x-=c.x;pivot.position.y-=c.y});$('hole').onclick=()=>mutate(()=>selected.forEach(o=>{o.userData.hole=true;appearance(o)}));$('solid').onclick=()=>mutate(()=>selected.forEach(o=>{o.userData.hole=false;appearance(o)}));$('color').onchange=e=>mutate(()=>selected.forEach(o=>{o.traverse(m=>m.userData.color=e.target.value);appearance(o)}));$('objectName').onchange=e=>mutate(()=>{if(selected.length===1){selected[0].userData.name=e.target.value.trim()||'Shape';if(selected[0].userData.sources)selected[0].userData.autoGroupName=false}});$('showall').onclick=()=>{checkpoint();objects.forEach(o=>o.visible=true);renderList();persist()};$('selectall').onclick=()=>select(objects.filter(o=>o.visible));$('measure').onclick=$('viewportMeasure').onclick=()=>toggleMeasure();$('export').onclick=exportSTL;$('grid').onchange=e=>{settings.gridVisible=e.target.checked;workplaneGrid.setVisible(e.target.checked);updateGridLabel();persist()};$('snap').onchange=e=>{settings.snapMm=+e.target.value;transform.setTranslationSnap(settings.snapMm||null);persist()};$('home').onclick=homeView;$('fit').onclick=fit;document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>view({top:[0,-.001,1],front:[0,-1,0],right:[1,0,0]}[b.dataset.view]));$('zoomIn').onclick=()=>zoom(.8);$('zoomOut').onclick=()=>zoom(1.25);function zoom(f){if(camera===ortho){camera.zoom/=f;camera.updateProjectionMatrix()}else camera.position.sub(orbit.target).multiplyScalar(f).add(orbit.target)}
$('projection').onclick=()=>{const old=camera;camera=camera===perspective?ortho:perspective;camera.position.copy(old.position);camera.quaternion.copy(old.quaternion);orbit.object=camera;transform.camera=camera;$('projection').textContent=camera===ortho?'Perspective':'Ortho';$('projection').classList.toggle('active',camera===ortho);resize();orbit.update()};$('help').onclick=()=>$('guide').showModal();$('closeGuide').onclick=()=>$('guide').close();
function hideSelection(){if(!selected.length)return;checkpoint();const list=[...selected];select([]);list.forEach(o=>o.visible=false);renderList();persist()}
function editableFocus(){const el=document.activeElement;return el.matches('input:not([type=checkbox]):not([type=radio]),select,textarea')||el.isContentEditable||$('guide').open||$('workspaceDialog').open||$('generatorDialog').open||$('projectsDialog').open||projectLibrary?.busy||transform.dragging}
function handleShortcut(e){
  if(e.key==='Escape'&&$('navigationHelp').open){$('navigationHelp').open=false;$('navigationHelp').querySelector('summary').focus();return}
  if($('stlExportDialog').open)return;
  if($('shareDialog').open)return;
  if(e.key==="Escape" && $("chamferCard").open){closeChamfer();return}
  if(e.key==="Escape" && patternPanel.open){e.preventDefault();closePattern();return}
  if(editableFocus())return;
  const key=e.key.toLowerCase(),mod=e.ctrlKey||e.metaKey;
  // Do not override browser zoom, history, or operating-system shortcuts.
  if(mod){
    const actions={z:()=>e.shiftKey?redo():undo(),y:redo,d:duplicate,a:()=>select(objects.filter(o=>o.visible)),s:()=>projectLibrary?.saveNow(),b:()=>combine('bundle'),i:()=>combine('intersection'),g:()=>e.shiftKey?separate():combine('union'),h:()=>e.shiftKey?$('showall').click():hideSelection()};
    if(actions[key]){e.preventDefault();actions[key]();return}
  }
  const delta=nudgeDelta(e,$('snap').value);
  if(delta&&selected.length===1){e.preventDefault();mutate(()=>pivot.position.add(new T.Vector3(...delta)));return}
  if(mod||e.altKey)return;
  if(['+','=','Add','-','_','Subtract'].includes(e.key)){e.preventDefault();zoom(['+','=','Add'].includes(e.key)?.8:1.25);return}
  if(key==='delete'||key==='backspace'){e.preventDefault();remove()}
  if(key==='f'){e.preventDefault();fit()}
  if(key==='d'&&selected.length===1){e.preventDefault();drop()}
  if(key==='r'){e.preventDefault();toggleMeasure()}
  if(key==='h'){e.preventDefault();$('hole').click()}
  if(key==='s'){e.preventDefault();$('solid').click()}
  if(key==='l'&&selected.length>=2){e.preventDefault();if(document.querySelector('.layout').classList.contains('right-collapsed'))$('rightPanelToggle').click();$('alignment').scrollIntoView({block:'nearest'});((selected.length>1&&!primary?$('primaryObject'):null) || $('alignment').querySelector('.align-dot[tabindex="0"]:not([style*="display: none"])') || $('alignment')).focus();toast('Choose an alignment axis and edge in the inspector.')}
  if(key==='escape'){toggleMeasure(false);select([])}
}
document.addEventListener('keydown',handleShortcut);

window.addEventListener('blur',()=>{if(transform.dragging)transform.pointerUp(null);transform.setRotationSnap(null);transform.enabled=!measuring;navigationGesture=false});

function homeView(){const extent=Math.max(settings.widthMm,settings.depthMm);orbit.target.set(0,0,12);camera.position.set(extent*1.1,-extent*1.35,extent*1.15);camera.zoom=1;camera.updateProjectionMatrix();orbit.update()}
function rebuildWorkplane(){
 const {widthMm:w,depthMm:d}=settings;
 floor.geometry.dispose();floor.geometry=new T.PlaneGeometry(w,d);border.geometry.dispose();border.geometry=new T.EdgesGeometry(new T.PlaneGeometry(w,d));
 workplaneGrid.configure(w,d,settings.units);workplaneGrid.setVisible(settings.gridVisible);updateGridLabel();
 const extent=Math.max(w,d)*.8;Object.assign(light.shadow.camera,{left:-extent,right:extent,top:extent,bottom:-extent});light.shadow.camera.updateProjectionMatrix();light.position.set(-w*.4,-d*.6,Math.max(w,d)*1.2);
}
function updateGridLabel(){const value=workplaneGrid.minor;$('gridScale').textContent=settings.gridVisible&&value>0?formatted(value)+' '+settings.units:settings.gridVisible?'auto':'off';}
function syncWorkspaceUI(){
  syncGapInput();
 $('units').value=settings.units;$('meshView').value=settings.meshView;$('grid').checked=settings.gridVisible;updateGridLabel();
 document.querySelectorAll('[data-unit]').forEach(el=>el.textContent=settings.units);$('unitName').textContent=settings.units==='in'?'inches':'millimeters';
 const size=formatted(settings.widthMm)+' × '+formatted(settings.depthMm)+' '+settings.units;$('planeSize').textContent=size;$('planeLabel').textContent='WORKPLANE · '+size.toUpperCase();
 const options=settings.units==='in'?[0,.01,.025,.05,.1,.125,.25,.5,1]:[0,.1,.25,.5,1,2,5,10];$('snap').innerHTML='';
 for(const value of options){const option=document.createElement('option');option.value=toMillimeters(value,settings.units);option.textContent=value===0?'Off':value;$('snap').append(option)}
 if(!Array.from($('snap').options).some(o=>Math.abs(+o.value-settings.snapMm)<1e-8)){const option=document.createElement('option');option.value=settings.snapMm;option.textContent=formatted(settings.snapMm);$('snap').append(option)}
 const matching=Array.from($('snap').options).find(o=>Math.abs(+o.value-settings.snapMm)<1e-8);$('snap').value=matching?.value||'0';transform.setTranslationSnap(settings.snapMm||null);
 for(const axis of axes){
  $('pos'+axis).step=settings.units==='in'?.001:.1;
  $('dims'+axis).min=formatted(minDimensionMm);
  $('dims'+axis).max=formatted(maxDimensionMm);
 }
 setMeshPreview(objects,settings.meshView);if(measuring)drawTape();
}
$('units').onchange=e=>{document.activeElement.blur();checkpoint();settings.units=e.target.value;rebuildWorkplane();syncWorkspaceUI();updateInspector();persist();toast('Dimensions are now shown in '+(settings.units==='in'?'inches':'millimeters')+'. Physical model size is unchanged.')};
$('meshView').onchange=e=>{settings.meshView=e.target.value;setMeshPreview(objects,settings.meshView);persist()};
$('workspaceSettings').onclick=()=>{$('printerPreset').value=settings.printerId||'';updatePrinterInfo();$('planeWidth').value=formatted(settings.widthMm);$('planeDepth').value=formatted(settings.depthMm);$('planeWidth').step=$('planeDepth').step=settings.units==='in'?.01:.1;$('defaultSegments').value=settings.defaultSegments;$('workspaceError').textContent='';$('workspaceDialog').showModal()};
$('workspaceCancel').onclick=()=>$('workspaceDialog').close();
$('workspaceDefault').onclick=()=>{$('printerPreset').value='bambu-p1p';updatePrinterInfo();$('planeWidth').value=formatted(256);$('planeDepth').value=formatted(256)};
$('workspaceApply').onclick=()=>{try{const next=normalizeSettings({...settings,widthMm:getPrinterPreset($('printerPreset').value)?.widthMm??millimeters($('planeWidth').value),depthMm:getPrinterPreset($('printerPreset').value)?.depthMm??millimeters($('planeDepth').value),defaultSegments:checkedSegments($('defaultSegments').value),printerId:$('printerPreset').value,buildHeightMm:getPrinterPreset($('printerPreset').value)?.heightMm||null});checkpoint();settings=next;rebuildWorkplane();syncWorkspaceUI();updateInspector();homeView();$('workspaceDialog').close();persist();toast('Workplane updated. Objects keep their size and position.')}catch(e){$('workspaceError').textContent=e.message}};

function updateCurveUI(force=false){const values=selected.flatMap(curveSegments);$('curvePanel').hidden=!values.length;const unique=[...new Set(values)];$('curveSummary').textContent=values.length+' curved part'+(values.length===1?'':'s')+' · '+(unique.length===1?unique[0]+' segments':unique.join(', ')+' segments (mixed)');if(force||document.activeElement!==$('curveResolution')){$('curveResolution').value=unique.length===1?unique[0]:settings.defaultSegments}const busy=editingResolution||combining;
 $('applyResolution').disabled=busy;
 document.querySelectorAll('[data-resolution]').forEach(button=>button.disabled=busy);
}
async function applyResolution(){
 if(combining||editingResolution||!selected.length)return;
 let segments;
 try{segments=checkedSegments($('curveResolution').value)}
 catch(e){$('curveFeedback').textContent=e.message;return}
 const list=[...selected],replacements=[],revision=selectionRevision,wasOpen=$('curvePanel').open;
 editingResolution=true;updateCurveUI();$('curveFeedback').textContent='Rebuilding curved parts…';
 try{
  await new Promise(resolve=>setTimeout(resolve,30));
  await ensureGenerators();
  if(revision!==selectionRevision)return;
  for(const o of list)replacements.push(retessellate(o,segments));
  checkpoint();select([]);
  list.forEach(o=>{scene.remove(o);objects.splice(objects.indexOf(o),1);disposeModel(o)});
  replacements.forEach(o=>{scene.add(o);objects.push(o)});
  select(replacements);$('curvePanel').open=wasOpen;persist();
  toast('Curve resolution updated to '+segments+' segments.');
 }catch(e){
  replacements.filter(o=>!objects.includes(o)).forEach(disposeModel);
  if(revision===selectionRevision)$('curveFeedback').textContent=e.message+' Originals are unchanged.';
 }finally{editingResolution=false;updateCurveUI()}
}
$('applyResolution').onclick=applyResolution;document.querySelectorAll('[data-resolution]').forEach(b=>b.onclick=()=>{$('curveResolution').value=b.dataset.resolution;applyResolution()});

function specsFor(kind){return generatorDefinitions[kind].fields}
let generatorState=null,generatorBusy=false,generatorPreview=null,previewTimer,previewRevision=0;
function readGeneratorParams(){const p=generatorDefaults(generatorState.kind,settings.defaultSegments);for(const [key,,type] of specsFor(generatorState.kind)){const input=$('gen-'+key);p[key]=type==='boolean'?input.checked:type==='length'?millimeters(input.value):type==='int'?Number(input.value):input.value}return p}
function refreshGeneratorPreview(){clearTimeout(previewTimer);const revision=++previewRevision;previewTimer=setTimeout(async()=>{try{await ensureGenerators();if(revision!==previewRevision||!generatorPreview)return;const result=buildParametricGeometry(generatorState.kind,readGeneratorParams());generatorPreview.show(result.geometry);$('generatorPreviewStatus').textContent='Drag to orbit · scroll or pinch to zoom';$('generatorError').textContent=''}catch(e){if(revision===previewRevision&&$('generatorPreviewStatus'))$('generatorPreviewStatus').textContent=e.message}},220)}
$('generatorDialog').addEventListener('close',()=>{++previewRevision;clearTimeout(previewTimer);generatorPreview?.dispose();generatorPreview=null});
function updateParametricUI(){const meta=selected.length===1?selected[0].userData.parametric:null;$('parametricCard').hidden=!meta;if(!meta)return;$('parametricHeading').textContent=generatorNames[meta.kind];$('parametricStatus').textContent=generatorDefinitions[meta.kind]?.category==='Characters'?'Closed solid · flat feet · editable proportions. Combine with other shapes.':meta.kind==='sketch'?'Editable sketch · reopen to edit paths, curves, combinations and extrusion depth.':generatorDefinitions[meta.kind]?.category==='Utilities'?'Editable parametric solid · rebuild to change its dimensions.':meta.kind==='text'?(meta.params.stencil?'Stencil text · centers connected. Use Hole + Union for through-cuts.':'Closed mesh · raised text. Use Hole + Union to engrave.'):meta.stats?.openings?('Closed mesh · '+meta.stats.openings+' through-wall openings · not liquid-tight.'):'Closed mesh · solid walls and sealed base · open top.'}
function generatorPatternHint(){if(!generatorState)return;const kind=generatorState.kind;if(!$('gen-pattern')){$('generatorPatternHint').textContent=generatorDefinitions[kind].hint||'';return}const pattern=$('gen-pattern').value;for(const key of ['holeWidth','gap','rim','faces']){const input=$('gen-'+key);if(input)input.closest('.generator-field').hidden=pattern==='none'}$('generatorPatternHint').textContent=kind==='text'?'Bundled Latin fonts support letters, numbers and punctuation. Newlines create additional lines.':pattern==='none'?'Solid walls and a sealed base. Actual liquid resistance depends on your print.':'Through-wall openings let liquid through. '+(pattern==='slot'?'Slots are twice as tall as their width. ':'')+'Solid borders protect the base, corners and top rim. At most 400 openings per model.'}
function openGenerator(kind,object=null){if(combining||editingResolution||generatorBusy)return;generatorState={kind,object};const p={...generatorDefaults(kind,settings.defaultSegments),...(object?.userData.parametric.params||{})};$('generatorTitle').textContent=(object?'Edit ':'Add ')+generatorNames[kind];$('generatorIntro').textContent=generatorDefinitions[kind].intro+' Dimensions use '+settings.units+'.';$('generatorFields').innerHTML='';
 for(const [key,label,type,options] of specsFor(kind)){const field=document.createElement('div');field.className='generator-field'+(type==='text'?' wide':'');const name=document.createElement('label');name.htmlFor='gen-'+key;name.textContent=label+(type==='length'?' · '+settings.units:'');const input=document.createElement(type==='text'?'textarea':type==='select'?'select':'input');input.id='gen-'+key;
  if(type==='select')for(const [value,text] of Object.entries(options)){const option=document.createElement('option');option.value=value;option.textContent=text;input.append(option)}
  if(type==='length'||type==='int'){input.type='number';input.step=type==='int'?1:settings.units==='in'?.001:.1;if(type==='int'){input.min=key==='segments'?8:1;input.max=key==='segments'?512:40}}
  if(type==='boolean'){input.type='checkbox';input.checked=!!p[key]}
  if(type==='text')input.maxLength=80;input.value=type==='length'?formatted(p[key]):p[key];if(key==='pattern')input.onchange=generatorPatternHint;field.append(name,input);$('generatorFields').append(field);if(kind==='text')input.addEventListener('input',refreshStencilPreview);else input.addEventListener('input',refreshGeneratorPreview);
 }
 if(object){const scale=object.getWorldScale(new T.Vector3());if([scale.x,scale.y,scale.z].some(n=>Math.abs(n-1)>.0001))$('generatorIntro').textContent+=' Parameter values are before the existing resize; rebuilding keeps that resize.'} $('generatorError').textContent='';$('generatorApply').textContent=object?'Rebuild shape':'Add to workplane';generatorPatternHint();$('generatorDialog').showModal();if(kind==='text'){const preview=document.createElement('div');preview.id='stencilPreview';preview.className='wide';$('generatorFields').append(preview);refreshStencilPreview()}else{const wrap=document.createElement('div');wrap.className='wide generator-model-preview';const host=document.createElement('div');host.id='generatorPreviewCanvas';const status=document.createElement('p');status.id='generatorPreviewStatus';status.textContent='Generating preview…';wrap.append(host,status);$('generatorFields').prepend(wrap);generatorPreview?.dispose();generatorPreview=createGeneratorPreview(host);refreshGeneratorPreview()}
}
const gearOutline=Array.from({length:12},(_,i)=>[0,.19,.62,.81].map((f,j)=>{const a=(i+f)*Math.PI/6-Math.PI/2,r=j===1||j===2?10:8;return (12+r*Math.cos(a)).toFixed(2)+','+(12+r*Math.sin(a)).toFixed(2)})).flat().join(' ');
const utilityIcons={
 hook:'<path class="utility-face" d="M5 2h4v13a4 4 0 0 0 8 0v-3h4v3a8 8 0 0 1-16 0Z"/><circle cx="7" cy="5" r="1"/><path d="M9 2l2 1v11a4 4 0 0 0 6 3"/>',
 knob:'<path class="utility-face" d="M12 3a3 3 0 0 1 3 3 3 3 0 0 1 4 4 3 3 0 0 1 0 4 3 3 0 0 1-4 4 3 3 0 0 1-6 0 3 3 0 0 1-4-4 3 3 0 0 1 0-4 3 3 0 0 1 4-4 3 3 0 0 1 3-3Z"/><circle cx="12" cy="12" r="3"/><path d="M5 17v2a3 3 0 0 0 4 2m6 0a3 3 0 0 0 4-2v-2"/>',
 cableClip:'<path class="utility-face" d="M9 3a8 8 0 1 0 6 0v4a4 4 0 1 1-6 0Z"/><path d="M4 17H2v4h20v-4h-2"/><path d="M9 3h2m4 0h-2"/>',
 tray:'<path class="utility-face" d="m2 8 11-5 9 5-11 6Z"/><path class="utility-face" d="M2 8v7l9 6 11-6V8M11 14v7"/><path d="m6 6 9 5m2-6-11 5m8-7-11 5"/>',
 frame:'<path class="utility-face" fill-rule="evenodd" d="M3 3h17v17H3Zm4 4v9h9V7Z"/><path d="m20 3 2 2v17H5l-2-2M20 20l2 2M7 7l2 2v7"/>',
 hinge:'<rect class="utility-face" x="2" y="4" width="8" height="16" rx="1.5"/><rect class="utility-face" x="14" y="4" width="8" height="16" rx="1.5"/><rect x="10" y="2" width="4" height="20" rx="2"/><path d="M10 8h4m-4 8h4"/><circle cx="6" cy="8" r="1.3"/><circle cx="6" cy="16" r="1.3"/><circle cx="18" cy="8" r="1.3"/><circle cx="18" cy="16" r="1.3"/>',
 gear:'<polygon class="utility-face" points="'+gearOutline+'"/><circle cx="12" cy="12" r="3.5"/><circle cx="12" cy="12" r="6"/>',
 bolt:'<path class="utility-face" d="m6 5 3-3h6l3 3-3 3H9Z M6 5v4l3 3h6l3-3V5 M9 12v8l3 2 3-2v-8"/><path d="m9 14 6-2m-6 5 6-2m-6 5 6-2M9 8v4m6-4v4"/>',
 nut:'<path class="utility-face" fill-rule="evenodd" d="M3 8 7 3h10l4 5-4 5H7Zm5 0a4 2.5 0 1 0 8 0 4 2.5 0 1 0-8 0Z"/><path class="utility-face" d="M3 8v7l4 5h10l4-5V8M7 13v7m10-7v7"/><ellipse cx="12" cy="8" rx="4" ry="2.5"/>',
 funnel:'<path class="utility-face" d="M3 5c0-2 18-2 18 0l-7 10v6l-4 1v-7Z"/><ellipse cx="12" cy="5" rx="9" ry="3"/><ellipse cx="12" cy="5" rx="6" ry="1.5"/>'
};
const utilityFolder=document.createElement('details');utilityFolder.id='utilityFolder';utilityFolder.className='utility-folder';
utilityFolder.innerHTML='<summary><svg class="ui-icon" aria-hidden="true" viewBox="0 0 24 24"><use href="#lc-project"/></svg><span>More shapes</span><small>10</small></summary><div class="shapes utility-grid"></div>';
$('shapes').append(utilityFolder);
for(const [kind,art] of Object.entries(utilityIcons)){const button=document.createElement('button');button.className='shape maker-tile';button.dataset.generator=kind;button.title=generatorNames[kind]+' · Parametric';button.innerHTML='<svg class="library-icon utility-icon" aria-hidden="true" viewBox="0 0 24 24">'+art+'</svg><span>'+generatorNames[kind]+'</span><span class="maker-gear" aria-hidden="true"><svg class="gear-icon" aria-hidden="true" viewBox="0 0 24 24"><use href="#lc-gear"/></svg></span>';utilityFolder.querySelector('.utility-grid').append(button)}
for(const button of $('shapes').querySelectorAll('[data-generator]')){
  button.onclick=()=>openGenerator(button.dataset.generator);
}
$('editParametric').onclick=()=>{if(selected.length===1&&selected[0].userData.parametric)(selected[0].userData.parametric.kind==='sketch'?sketchEditor.open(selected[0]):openGenerator(selected[0].userData.parametric.kind,selected[0]))};$('generatorCancel').onclick=()=>{if(!generatorBusy)$('generatorDialog').close()};$('generatorDialog').addEventListener('cancel',e=>{if(generatorBusy)e.preventDefault()});
$('generatorApply').onclick=async()=>{
 if(generatorBusy||!generatorState)return;const {kind,object}=generatorState,p={...generatorDefaults(kind,settings.defaultSegments)};for(const [key,,type] of specsFor(kind)){const value=$('gen-'+key).value;p[key]=type==='boolean'?$('gen-'+key).checked:type==='length'?millimeters(value):type==='int'?Number(value):value}
 generatorBusy=true;$('generatorApply').disabled=$('generatorCancel').disabled=true;$('generatorError').textContent='Generating closed mesh…';
 try{
  await ensureGenerators();await new Promise(r=>setTimeout(r,30));const result=buildParametricGeometry(kind,p);let o;
  if(object){if(!objects.includes(object)){result.geometry.dispose();throw Error('The selected object changed. Select it again.')}o=deserializeObject(serializeObject(object));o.geometry.computeBoundingBox();const oldBottom=o.geometry.boundingBox.min.z,resultBottom=result.geometry.boundingBox.min.z;o.geometry.dispose();o.geometry=result.geometry;o.position.add(new T.Vector3(0,0,(oldBottom-resultBottom)*o.scale.z).applyQuaternion(o.quaternion));}
  else{o=new T.Mesh(result.geometry);o.position.set(0,0,-result.geometry.boundingBox.min.z);o.userData={name:kind==='text'?p.text.trim().replace(/\n/g,' ').slice(0,24):generatorNames[kind],hole:false,color:colors[objects.length%colors.length]}}
  if(object&&kind==='text'&&object.userData.name===object.userData.parametric.params.text.trim().replace(/\n/g,' ').slice(0,24))o.userData.name=p.text.trim().replace(/\n/g,' ').slice(0,24);o.userData.parametric={kind,params:result.params,stats:result.stats};appearance(o);if(!object)placeClear([o],objects,settings);checkpoint();select([]);if(object){scene.remove(object);objects.splice(objects.indexOf(object),1);disposeModel(object)}scene.add(o);objects.push(o);select([o]);persist();fit();$('generatorDialog').close();toast(generatorNames[kind]+' ready · closed mesh'+(result.stats.openings?' · '+result.stats.openings+' wall openings':''));
 }catch(e){console.error(e);$('generatorError').textContent=e.message||'Could not generate this shape. Adjust the parameters and try again.'}finally{generatorBusy=false;$('generatorApply').disabled=$('generatorCancel').disabled=false;$('generatorApply').textContent=object?'Rebuild shape':'Add to workplane'}
};

function init(){projectLibrary=new ProjectLibrary({
 snapshot,
 load:data=>load(data,{save:false}),
 title:setProjectTitle,
 empty:title=>({version:1,title,settings:defaults(),objects:[]}),
 validate:data=>{validateProject(data);normalizeSettings(data.settings)},
 capture:async()=>{if(!objects.length)return null;return unifiedControls.withoutGlyphs(()=>captureProjectPreview(renderer,scene,camera,[transform.getHelper(),...boxes,smartSnapping?.feedback.lines]))},
 preview:previewImportedProject,
 modelBusy:()=>combining||editingResolution||generatorBusy||transform.dragging,
 resetHistory:()=>{history=[];future=[];updateHistory()},
 fit,
 toast,
 exportFile:data=>download(JSON.stringify(data),(data.title||'design').replace(/[^\w -]/g,'_')+'.littlecad','application/json')
});return projectLibrary.boot()}
const customOption=document.createElement('option');customOption.value='';customOption.textContent='Custom workplane';$('printerPreset').append(customOption);for(const preset of printerPresets){const option=document.createElement('option');option.value=preset.id;option.textContent=preset.name+' · '+preset.widthMm+' × '+preset.depthMm+' mm';$('printerPreset').append(option)}
function updatePrinterInfo(){const preset=getPrinterPreset($('printerPreset').value),info=$('printerPresetInfo');info.textContent=preset?'Build volume: '+formatted(preset.widthMm)+' × '+formatted(preset.depthMm)+' × '+formatted(preset.heightMm)+' '+settings.units+'. '+preset.note+' Nominal plate; slicer exclusions can reduce usable space. ':'Enter your own width and depth.';if(preset){const source=document.createElement('a');source.href=preset.source;source.target='_blank';source.rel='noopener noreferrer';source.textContent='Manufacturer specs';info.append(source)}}
$('printerPreset').onchange=()=>{const preset=getPrinterPreset($('printerPreset').value);if(preset){$('planeWidth').value=formatted(preset.widthMm);$('planeDepth').value=formatted(preset.depthMm)}updatePrinterInfo()};for(const id of ['planeWidth','planeDepth'])$(id).addEventListener('input',()=>{$('printerPreset').value='';updatePrinterInfo()});
const transformToolbar=setupTransformToolbar(viewport,$('selectionTool'));
const unifiedControls=setupUnifiedControls({viewport,scene,controls:transform,getCamera:()=>camera,isAvailable:()=>selected.length===1&&!measuring&&!inspectorHasFocus()&&document.body.dataset.mobilePage!=='inspector'});
const inspectorPreview=setupInspectorPreview({scene,objects:()=>objects,pick:pickObject,helper:transform.getHelper()});
studioUI=setupStudioUI({onMobilePage:page=>inspectorPreview.setActive(page==='inspector'),onAlign:align,onMode:mode,onTheme:theme=>{scene.background.set(theme.canvas);floor.material.color.set(theme.floor)}});studioUI.setMode('translate');studioUI.selection(0);
function positionSelectionTool(){
 const toolbar=$('selectionTool'),single=selected.length===1;
 const focused=inspectorHasFocus()&&!measuring;
 $('selectionModes').hidden=!single||focused;
 toolbar.classList.toggle('measure-only',!single||focused);
 toolbar.hidden=transform.dragging;
 transformToolbar.update(!single||focused);
}
smartSnapping=new SmartTransformSnapping({controls:transform,pivot,scene,viewport,getSelected:()=>selected,getObjects:()=>objects,getCamera:()=>camera,getSettings:()=>settings,getLockRatio:()=>$('lockRatio').checked,onChange:()=>{updateBoxes();updateInspector()},format:formatted});
setupSharing();rebuildWorkplane();syncWorkspaceUI();homeView();init();updateHistory();resize();orbit.update();function animate(){requestAnimationFrame(animate);orbit.update();drawEdgeHandles();if(workplaneGrid.update(camera,orbit.target,viewport.clientHeight))updateGridLabel();boxes.forEach(b=>b.update());positionSelectionTool();studioUI.updateAlignment(camera.quaternion);if(measuring)drawTape();unifiedControls.update();const hideTransforms=inspectorHasFocus()||unifiedControls.active,helper=transform.getHelper(),helperParent=helper.parent;if(hideTransforms)helper.removeFromParent();try{renderer.render(scene,camera)}finally{if(hideTransforms&&helperParent)helperParent.add(helper)}unifiedControls.withoutGlyphs(()=>inspectorPreview.update());handleValues.update(camera,selected.length===1&&!measuring&&!hideTransforms,$('selectionTool'),unifiedControls.labels)}animate();
// Public local diagnostics for offline smoke tests; no network calls.
window.formforge={addShape,select,objects:()=>objects,snapshot,load,booleanGeometry,exportSTL,combine,undo,redo,selectionSize,renderer,scene,fit,workplaneGrid};

setupPWA();


function updatePolygonUI(){
 const o=selected.length===1?selected[0]:null;
 const active=o?.userData.primitiveType==='Polygon';
 $('polygonCard').hidden=!active;
 if(active&&document.activeElement!==$('polygonSides'))$('polygonSides').value=o.userData.sides||6;
}
function editPolygonSides(value){
 const o=selected.length===1?selected[0]:null;
 if(o?.userData.primitiveType!=='Polygon')return;
 try{
  const sides=checkedSides(value);
  $('polygonSides').setCustomValidity('');
  if(sides!==(o.userData.sides||6))mutate(()=>changePolygonSides(o,sides));
 }catch(e){$('polygonSides').setCustomValidity(e.message);$('polygonSides').reportValidity()}
}
$('polygonSides').onchange=e=>editPolygonSides(e.target.value);
document.querySelectorAll('[data-polygon-sides]').forEach(b=>b.onclick=()=>{editPolygonSides(b.dataset.polygonSides);$('polygonSides').value=b.dataset.polygonSides});

let stencilPreviewRevision=0;
async function refreshStencilPreview(){
 const revision=++stencilPreviewRevision;
 const enabled=$('gen-stencil')?.checked;
 for(const key of ['bridgeWidth','bridgeDirection'])if($('gen-'+key))$('gen-'+key).closest('.generator-field').hidden=!enabled;
 const target=$('stencilPreview');if(!target)return;
 target.textContent='Loading text preview…';
 try{
  await ensureGenerators();
  if(revision!==stencilPreviewRevision||generatorState?.kind!=='text')return;
  const p={};for(const [key,,type] of specsFor('text')){const el=$('gen-'+key);p[key]=type==='boolean'?el.checked:type==='length'?millimeters(el.value):type==='int'?Number(el.value):el.value}
  const {polygons,bridges}=previewTextStencil(p),points=polygons.flat();
  if(!points.length)throw Error('No text to preview.');
  const xs=points.map(v=>v[0]),ys=points.map(v=>-v[1]),x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y,pad=Math.max(1,h*.15);
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
  svg.setAttribute('viewBox',[x-pad,y-pad,w+pad*2,h+pad*2].join(' '));svg.setAttribute('aria-label','Text cutter preview');svg.setAttribute('role','img');svg.style.cssText='width:100%;height:100px;background:var(--input);border:1px solid var(--line);border-radius:6px';
  path.setAttribute('d',polygons.map(poly=>'M'+poly.map(v=>v[0]+','+(-v[1])).join('L')+'Z').join(''));path.setAttribute('fill','currentColor');path.setAttribute('fill-rule','evenodd');svg.append(path);
  const hint=document.createElement('p');hint.className='hint';hint.textContent=enabled?(bridges?bridges+' bridge'+(bridges===1?'':'s')+' · Gaps leave supporting material when used as Hole + Union.':'No enclosed centers in this text; no bridges needed.'):'Text cutter preview · Enable Keep centers connected for through-cut lettering.';
  target.replaceChildren(svg,hint);
 }catch(e){if(revision===stencilPreviewRevision)target.textContent=e.message}
}

imageUI=setupImageImport({ensureKernel:ensureGenerators,getSelection:()=>selected.length===1?selected[0]:null,onImport:(geometry,name,conversion,object)=>{
 let o;
 if(object){
  if(!objects.includes(object)){geometry.dispose();throw Error('The original object is no longer in this project.')}
  o=deserializeObject(serializeObject(object));o.geometry.computeBoundingBox();const bottom=o.geometry.boundingBox.min.z;o.geometry.dispose();o.geometry=geometry;
  o.position.add(new T.Vector3(0,0,(bottom-geometry.boundingBox.min.z)*o.scale.z).applyQuaternion(o.quaternion));
 }else{o=new T.Mesh(geometry);o.position.z=-geometry.boundingBox.min.z;o.userData={name,recipePart:true,color:colors[objects.length%colors.length],hole:false}}
 o.userData.imageConversion=conversion;o.userData.recipePart=true;if(conversion.source.format==='svg')o.userData.importedSVG=true;else delete o.userData.importedSVG;
 appearance(o);if(!object)placeClear([o],objects,settings);checkpoint();select([]);if(object){scene.remove(object);objects.splice(objects.indexOf(object),1);disposeModel(object)}objects.push(o);scene.add(o);select([o]);persist();fit();toast(object?'Image conversion updated.':'Image added as an editable 3D shape.');
}});
imageUI.update();

// Keep utility makers after every import tile, including the SVG importer.
$('shapes').append(utilityFolder);

const sketchEditor=setupSketchEditor({ensureKernel:ensureGenerators,onCommit:(result,object)=>{
 let o;if(object){if(!objects.includes(object)){result.geometry.dispose();throw Error('The original sketch is no longer in this project.')}o=deserializeObject(serializeObject(object));o.geometry.computeBoundingBox();const bottom=o.geometry.boundingBox.min.z;o.geometry.dispose();o.geometry=result.geometry;o.position.add(new T.Vector3(0,0,(bottom-result.geometry.boundingBox.min.z)*o.scale.z).applyQuaternion(o.quaternion));}
 else{o=new T.Mesh(result.geometry);o.position.set(0,0,-result.geometry.boundingBox.min.z);o.userData={name:'Extruded sketch',hole:false,color:colors[objects.length%colors.length]}}
 o.userData.parametric={kind:'sketch',params:result.params,stats:result.stats};appearance(o);if(!object)placeClear([o],objects,settings);checkpoint();select([]);if(object){scene.remove(object);objects.splice(objects.indexOf(object),1);disposeModel(object)}scene.add(o);objects.push(o);select([o]);persist();fit();toast('Extruded sketch ready · edit its original paths in the inspector.');
}});

function splitFamily(o){const id=o.userData.splitPart?.id;return id?objects.filter(p=>p.userData.splitPart?.id===id):[]}
function originalSplit(o){const family=splitFamily(o);return family.length===2&&new Set(family.map(p=>p.userData.splitPart.index)).size===2?family.find(p=>p.userData.splitOriginal)?.userData.splitOriginal:null}
splitUI=setupSplitJoin({
 getSelection:()=>selected.length===1?selected[0]:null,getSettings:()=>settings,ensureKernel:ensureGenerators,
 sourceGeometry(o){
  if(!objects.includes(o)||o.userData.hole)throw Error('Select a solid object.');
  o.updateWorldMatrix(true,true);
  if(o.isMesh)return new T.BufferGeometry().copy(o.geometry).applyMatrix4(o.matrixWorld);
  return booleanGeometry([o],'union',true);
 },
 onCommit(o,geometries,options,arrange){
  if(!objects.includes(o)||selected.length!==1||selected[0]!==o){geometries.forEach(g=>g.dispose());throw Error('The selection changed. Reopen Split & Join.')}
  const original=serializeObject(o),id=crypto.randomUUID(),name=o.userData.name||'Solid',color=o.userData.color||'#9bb875';
  const parts=geometries.map((g,index)=>{const center=g.boundingBox?.getCenter(new T.Vector3())||new T.Box3().setFromBufferAttribute(g.attributes.position).getCenter(new T.Vector3());g.translate(-center.x,-center.y,-center.z);const p=new T.Mesh(g);p.position.copy(center);p.userData={name:name+' · '+(index?'B':'A'),color,hole:false,splitPart:{id,index,options}};if(!index)p.userData.splitOriginal=original;appearance(p);return p});
  checkpoint();select([]);scene.remove(o);objects.splice(objects.indexOf(o),1);disposeModel(o);
  for(const p of parts){if(arrange){const bounds=new T.Box3().setFromObject(p);p.position.z-=bounds.min.z;p.position.x=0;p.position.y=0;placeClear([p],objects,settings)}scene.add(p);objects.push(p)}
  select(parts);fit();select([parts[0]]);persist();toast('Split complete · two editable pieces. Select either to export its STL.');
 },
 onExport(o){const copy=deserializeObject(serializeObject(o));try{copy.updateMatrixWorld(true);const stl=new STLExporter().parse(copy,{binary:true});download(stl,(o.userData.name||'split-piece').replace(/[^\w -]/g,'_')+'.stl');toast('Piece exported as STL')}finally{disposeModel(copy)}},
 canRestore:o=>Boolean(originalSplit(o)),
 onRestore(o){const original=originalSplit(o);if(!original)return;const restored=deserializeObject(original),family=splitFamily(o);checkpoint();select([]);for(const p of family){scene.remove(p);objects.splice(objects.indexOf(p),1);disposeModel(p)}scene.add(restored);objects.push(restored);select([restored]);persist();fit();toast('Original solid restored. Undo restores the split pieces.')}
});
splitUI.update();

document.getElementById('startupNotice')?.remove();
