import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {SVGRenderer} from 'three/addons/renderers/SVGRenderer.js';
import {toCreasedNormals} from 'three/addons/utils/BufferGeometryUtils.js';

export function preparePreviewGeometry(geometry){
 // Keep curved surfaces smooth while giving caps and walls separate normals.
 return geometry.index ? toCreasedNormals(geometry,T.MathUtils.degToRad(40)) : geometry;
}

export function createGeneratorPreview(host){
 let renderer;try{renderer=new T.WebGLRenderer({antialias:true,alpha:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2))}catch{renderer=new SVGRenderer()}
 host.append(renderer.domElement);renderer.domElement.style.touchAction='none';renderer.domElement.setAttribute('aria-label','Shape preview. Drag to orbit and scroll to zoom.');
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(38,1,.01,10000);camera.up.set(0,0,1);camera.position.set(1,-1.4,1.1);scene.add(new T.HemisphereLight(0xffffff,0x777777,2));const light=new T.DirectionalLight(0xffffff,3);light.position.set(2,-3,5);scene.add(light);
 const controls=new OrbitControls(camera,renderer.domElement);controls.enablePan=false;let mesh;
 const render=()=>renderer.render(scene,camera);controls.addEventListener('change',render);
 const resize=()=>{const width=host.clientWidth||400,height=host.clientHeight||240;renderer.setSize(width,height);camera.aspect=width/height;camera.updateProjectionMatrix();render()};const observer=new ResizeObserver(resize);observer.observe(host);
 function empty(){if(mesh){scene.remove(mesh);mesh.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});mesh=null}}
 function showParts(parts){
  empty();
  mesh=new T.Group();
  for(const part of parts){
   const material=part.plane
    ? new T.MeshBasicMaterial({color:part.color,transparent:true,opacity:.22,depthWrite:false,side:T.DoubleSide})
    : new T.MeshStandardMaterial({color:part.color||0xeaaa67,roughness:.65});
   // SVGRenderer shades per face and does not use vertex normals.
   const geometry=renderer.isWebGLRenderer&&!part.plane ? preparePreviewGeometry(part.geometry) : part.geometry;
   if(geometry!==part.geometry)part.geometry.dispose();
   mesh.add(new T.Mesh(geometry,material));
  }
  scene.add(mesh);
  const bounds=new T.Box3().setFromObject(mesh),size=bounds.getSize(new T.Vector3()),direction=camera.position.clone().sub(controls.target).normalize();
  controls.target.copy(bounds.getCenter(new T.Vector3()));
  resize();
  const distance=Math.max(.1,size.length()/2/Math.sin(Math.atan(Math.tan(T.MathUtils.degToRad(19))*Math.min(1,camera.aspect)))*1.15);
  camera.position.copy(controls.target).addScaledVector(direction,distance);
  camera.far=Math.max(1000,distance*10);
  camera.updateProjectionMatrix();
  controls.update();
  render();
 }
 function axisDrag(axis){camera.updateMatrixWorld(true);const p=controls.target.clone(),q=p.clone();q[axis]+=1;p.project(camera);q.project(camera);const x=(q.x-p.x)*host.clientWidth/2,y=-(q.y-p.y)*host.clientHeight/2,len=x*x+y*y;if(len<1e-6)return null;return {x:x/len,y:y/len}}
 return {clear(){empty();render()},show(geometry){showParts([{geometry}])},showParts,axisDrag,setOrbitEnabled(value){controls.enabled=value},dispose(){observer.disconnect();controls.dispose();empty();renderer.dispose?.();host.replaceChildren()}};
}
