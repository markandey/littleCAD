import {parametricCurves,regenerateParametric,combineGeneratedMeshes} from './parametric.mjs';
import {primitiveInfo,curvedTypes,checkedSegments,regeneratePrimitive} from './shapes.mjs';
import * as T from 'three';
import {Brush,Evaluator,ADDITION,SUBTRACTION,INTERSECTION} from 'three-bvh-csg';
export const groupLabels={bundle:'Bundle',union:'Union',intersection:'Intersection'};
export function groupName(sources,kind){
 const solids=sources.filter(source=>!source.data?.hole),parts=solids.length?solids:sources;
 const names=parts.map(source=>String(source.data?.name??'').trim()||'Shape');
 if(!names.length)return groupLabels[kind]+' group';
 if(kind==='union'&&solids.length===1&&sources.length>1)return names[0]+' with cutouts';
 const headline=names.slice(0,2).join(' + ');
 return names.length>2?headline+' (+'+(names.length-2)+')':headline;
}

export function effectiveHole(o){for(let p=o;p;p=p.parent)if(p.userData.hole)return true;return false}
export function leafMeshes(list){const result=[];const visit=o=>{if(!o.visible)return;if(o.isMesh)result.push(o);else o.children.forEach(visit)};list.forEach(visit);return result}
let meshPreview='facets';
export function setMeshPreview(list,style){meshPreview=style;list.forEach(refreshMaterial)}
// Models cast onto the workplane but do not receive shadow maps: self-shadow
// precision artifacts can look like physical grooves on otherwise flat CAD faces.
export function refreshMaterial(o){o.traverse(m=>{if(!m.isMesh)return;m.material?.dispose();const hole=effectiveHole(m);m.material=new T.MeshStandardMaterial({color:m.userData.color||'#9bb875',roughness:.65,metalness:.08,transparent:hole,opacity:hole?.28:1,depthWrite:!hole,side:T.DoubleSide,flatShading:meshPreview!=='smooth',wireframe:meshPreview==='wireframe'});m.castShadow=!hole;m.receiveShadow=false})}
export function disposeModel(o){o.traverse(m=>{m.geometry?.dispose();m.material?.dispose()})}
export function serializeObject(o){o.updateWorldMatrix(true,true);const result={matrix:o.matrixWorld.toArray(),data:structuredClone(o.userData),visible:o.visible};if(o.isMesh)result.geometry=new T.BufferGeometry().copy(o.geometry).toJSON();else result.children=o.children.map(serializeObject);return result}
export function deserializeObject(d){let o;if(d.geometry){const g=d.geometry.data?new T.BufferGeometryLoader().parse(d.geometry):new T.ObjectLoader().parseGeometries([d.geometry])[d.geometry.uuid];if(!g)throw Error('Unsupported project geometry.');o=new T.Mesh(g)}else if(Array.isArray(d.children))o=new T.Group();else throw Error('Invalid project object.');o.userData=structuredClone(d.data||{});
const kind=o.userData.groupType||'union';
if(o.userData.sources&&o.userData.autoGroupName===undefined&&o.userData.name===groupLabels[kind]+' group'){
 o.userData.name=groupName(o.userData.sources,kind);o.userData.autoGroupName=true;
}
primitiveInfo(o);o.visible=d.visible!==false;new T.Matrix4().fromArray(d.matrix).decompose(o.position,o.quaternion,o.scale);o.updateMatrixWorld(true);if(d.children)for(const child of d.children)o.attach(deserializeObject(child));refreshMaterial(o);return o}
function brush(o){o.updateWorldMatrix(true,false);const g=new T.BufferGeometry().copy(o.geometry).applyMatrix4(o.matrixWorld);g.clearGroups();if(!g.getAttribute('normal'))g.computeVertexNormals();if(!g.getAttribute('uv'))g.setAttribute('uv',new T.BufferAttribute(new Float32Array(g.getAttribute('position').count*2),2));const b=new Brush(g);b.updateMatrixWorld(true);return b}
export function meshVolume(g){const p=g.attributes.position,index=g.index;let volume=0;const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();for(let i=0;i<(index?index.count:p.count);i+=3){a.fromBufferAttribute(p,index?index.getX(i):i);b.fromBufferAttribute(p,index?index.getX(i+1):i+1);c.fromBufferAttribute(p,index?index.getX(i+2):i+2);volume+=a.dot(b.cross(c))/6}return Math.abs(volume)}
export function booleanGeometry(list,kind='union',closedKernel=false){
 if(!['union','intersection'].includes(kind))throw Error('Choose Union or Intersection for a boolean operation.');
 const meshes=leafMeshes(list),solids=meshes.filter(o=>!effectiveHole(o)),holes=meshes.filter(effectiveHole);
 if(closedKernel || meshes.some(o=>o.userData.parametric || o.userData.recipePart)){
   return combineGeneratedMeshes(solids,holes,kind,group=>{
     const parts=groupSources(group);
     try{return booleanGeometry(parts,group.userData.groupType==='intersection'?'intersection':'union',true)}
     finally{parts.forEach(disposeModel)}
   });
 }
 const inputs=solids.length?solids:holes;
 if(!inputs.length)throw Error('Select shapes containing geometry.');
 const evaluator=new Evaluator();evaluator.useGroups=false;evaluator.attributes=['position','normal'];evaluator.useCDTClipping=true;
 let result=brush(inputs[0]);
 const evaluate=(o,op)=>{const cutter=brush(o),previous=result;try{result=evaluator.evaluate(result,cutter,op);result.updateMatrixWorld(true)}finally{cutter.geometry.dispose();if(previous!==result)previous.geometry.dispose()}};
 try{
  for(const o of inputs.slice(1)){evaluate(o,kind==='intersection'?INTERSECTION:ADDITION);if(!result.geometry.attributes.position.count)break}
  if(solids.length)for(const hole of holes){if(!result.geometry.attributes.position.count)break;evaluate(hole,SUBTRACTION)}
  const g=new T.BufferGeometry().copy(result.geometry).applyMatrix4(result.matrixWorld);
  if(!g.attributes.position.count||meshVolume(g)<1e-7){g.dispose();throw Error(kind==='intersection'?'No shared volume. Move the shapes so they overlap, or choose Bundle or Union.':'The holes remove the entire solid. Move or resize them, or choose Bundle.')}
  if(!Array.from(g.attributes.position.array).every(Number.isFinite)){g.dispose();throw Error('This operation produced invalid geometry. Try Bundle or adjust the overlapping faces.')}
  return g;
 }finally{result.geometry.dispose()}
}
export function groupSources(o){if(!o.userData.sources)throw Error('This shape has no source group.');o.updateWorldMatrix(true,true);const delta=o.matrixWorld.clone().multiply(new T.Matrix4().fromArray(o.userData.sourceMatrix).invert());return o.userData.sources.map(d=>{const p=deserializeObject(d);p.applyMatrix4(delta);p.updateMatrixWorld(true);return p})}
export function buildGroup(list,kind='union'){
 if(!groupLabels[kind])throw Error('Unknown group type.');
 const sources=list.map(serializeObject),meshes=leafMeshes(list);if(!meshes.length)throw Error('Select shapes containing geometry.');
 const allHoles=meshes.every(effectiveHole);let o;
 if(kind==='bundle'){
  const bounds=new T.Box3();list.forEach(part=>bounds.union(new T.Box3().setFromObject(part)));o=new T.Group();bounds.getCenter(o.position);o.updateMatrixWorld(true);sources.forEach(d=>o.attach(deserializeObject(d)));
 }else{const g=booleanGeometry(list,kind);g.computeBoundingBox();const center=g.boundingBox.getCenter(new T.Vector3());g.translate(-center.x,-center.y,-center.z);o=new T.Mesh(g);o.position.copy(center)}
 o.updateMatrixWorld(true);o.userData={name:groupName(sources,kind),autoGroupName:true,groupType:kind,hole:allHoles,color:list.find(x=>!effectiveHole(x))?.userData.color||list[0].userData.color||'#9bb875',sources,sourceMatrix:o.matrixWorld.toArray()};refreshMaterial(o);return o;
}
export function exportableSolids(list){return leafMeshes(list).filter(o=>!effectiveHole(o))}

function serializedCurves(d){
 if(d.data?.parametric)return parametricCurves(d.data.parametric);
 if(d.data?.sources)return d.data.sources.flatMap(serializedCurves);
 if(d.children)return d.children.flatMap(serializedCurves);
 if(!d.geometry)return [];
 if(d.data?.primitiveType)return curvedTypes.has(d.data.primitiveType)?[d.data.segments||128]:[];
 const o=deserializeObject(d),info=primitiveInfo(o);d.data=structuredClone(o.userData);disposeModel(o);return info&&curvedTypes.has(info.type)?[info.segments]:[];
}
export function curveSegments(o){
 if(o.userData.parametric)return parametricCurves(o.userData.parametric);
 if(o.userData.sources)return o.userData.sources.flatMap(serializedCurves);
 if(!o.isMesh)return o.children.flatMap(curveSegments);
 const info=primitiveInfo(o);return info&&curvedTypes.has(info.type)?[info.segments]:[];
}
export function retessellate(o,value,{cap=false}={}){
 const segments=checkedSegments(value);
 if(o.userData.sources){
  o.updateWorldMatrix(true,true);const world=o.matrixWorld.clone(),inverse=world.clone().invert();
  const sources=groupSources(o);let replacements=[];
  try{
   for(const part of sources){part.applyMatrix4(inverse);part.updateMatrixWorld(true);replacements.push(retessellate(part,segments,{cap}))}
   const result=buildGroup(replacements,o.userData.groupType||'union');result.applyMatrix4(world);result.updateMatrixWorld(true);result.userData.name=o.userData.name;result.userData.autoGroupName=o.userData.autoGroupName;result.userData.hole=o.userData.hole;if(o.isMesh){result.userData.color=o.userData.color;result.traverse(m=>{if(m.isMesh)m.userData.color=o.userData.color})}refreshMaterial(result);return result;
  }finally{sources.forEach(disposeModel);replacements.forEach(disposeModel)}
 }
 const result=deserializeObject(serializeObject(o));const existing=curveSegments(result);const detail=cap&&existing.length?Math.min(segments,...existing):segments;if(result.userData.parametric)regenerateParametric(result,detail);else regeneratePrimitive(result,detail);refreshMaterial(result);return result;
}
