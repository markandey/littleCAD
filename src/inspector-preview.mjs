import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {SVGRenderer} from 'three/addons/renderers/SVGRenderer.js';
export function setupInspectorPreview({scene,objects,pick,helper}){
 const host=document.getElementById('inspectorPreviewCanvas');
 let renderer,controls,camera,active=false;
 const ray=new T.Raycaster(),point=new T.Vector2();
 function resize(){if(!renderer||!host.clientWidth)return;renderer.setSize(host.clientWidth,host.clientHeight);camera.aspect=host.clientWidth/host.clientHeight;camera.updateProjectionMatrix()}
 function fit(){if(!renderer)return;resize();const bounds=new T.Box3();objects().filter(o=>o.visible).forEach(o=>bounds.expandByObject(o));if(bounds.isEmpty())bounds.set(new T.Vector3(-40,-40,0),new T.Vector3(40,40,40));const radius=bounds.getSize(new T.Vector3()).length()/2;const direction=camera.position.clone().sub(controls.target).normalize();bounds.getCenter(controls.target);const halfFov=Math.atan(Math.tan(T.MathUtils.degToRad(camera.fov/2))*Math.min(1,camera.aspect));const distance=Math.max(30,radius/Math.sin(halfFov)*1.25);camera.position.copy(controls.target).addScaledVector(direction,distance);camera.far=Math.max(10000,distance*10);camera.updateProjectionMatrix();controls.update()}
 function init(){
  try{renderer=new T.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2))}catch{renderer=new SVGRenderer()}
  host.append(renderer.domElement);renderer.domElement.style.touchAction='none';
  renderer.domElement.setAttribute('aria-label','Live model preview. Drag to orbit, pinch to zoom, tap to select.');
  camera=new T.PerspectiveCamera(40,1,.1,10000);camera.up.set(0,0,1);camera.position.set(220,-270,230);
  controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;
  let start=null,moved=false;const pointers=new Set();
  renderer.domElement.addEventListener('pointerdown',e=>{pointers.add(e.pointerId);if(pointers.size===1){start={x:e.clientX,y:e.clientY};moved=false}else moved=true});
  renderer.domElement.addEventListener('pointermove',e=>{if(start&&Math.hypot(e.clientX-start.x,e.clientY-start.y)>5)moved=true});
  renderer.domElement.addEventListener('pointercancel',e=>{pointers.delete(e.pointerId);start=null;moved=true});
  renderer.domElement.addEventListener('pointerup',e=>{
   pointers.delete(e.pointerId);if(!start||moved||pointers.size||e.button!==0)return;
   const rect=renderer.domElement.getBoundingClientRect();point.set((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2);
   scene.updateMatrixWorld(true);camera.updateMatrixWorld();ray.setFromCamera(point,camera);
   const roots=objects().filter(o=>o.visible),hit=ray.intersectObjects(roots,true).find(h=>{for(let o=h.object;o;o=o.parent)if(!o.visible)return false;return true});
   if(hit){let o=hit.object;while(o.parent&&!roots.includes(o))o=o.parent;pick(o,e.shiftKey)}
   start=null;
  });
  new ResizeObserver(resize).observe(host);document.getElementById('inspectorPreviewFit').onclick=fit;
 }
 return {setActive(value){if(value===active)return;active=value;if(active){if(!renderer)init();fit()}},update(){if(!active||!renderer)return;controls.update();// TransformControls resets its visibility during matrix updates, so temporarily
 // remove its helper from this render instead of only hiding it. Selection outlines stay.
 const parent=helper.parent;helper.removeFromParent();try{renderer.render(scene,camera)}finally{if(parent)parent.add(helper)}}};
}
