import {BufferGeometry, Float32BufferAttribute, Mesh, Vector3} from 'three';

import {disposeModel, serializeObject} from './model.mjs';

export const chatPrompt = `Using my description or attached photo, design a simplified monochrome 3D-printable model for littleCAD. Return one valid JSON object. Use this exact structure:
{"version":1,"name":"Washer","units":"mm","steps":[{"op":"place","id":"disc","shape":"cylinder","xyz":[0,0,0],"size":[24,24,3]},{"op":"place","id":"bore","shape":"cylinder","xyz":[8,8,-1],"size":[8,8,5]},{"op":"subtract","id":"washer","base":"disc","tool":"bore"}],"output":"washer"}
Use up to 30 primitive placements. Each step has a unique string id. Supported shapes: box, roundedBox, cylinder, cone, sphere, triangularPrism. xyz is the minimum corner of the bounding box. size is [width X, depth Y, height Z] in millimeters. Z is up. Cylinders and cones point along Z. triangularPrism is a right triangle in XY, with vertices at [0,0], [width,0], [0,depth], extruded along Z. For roundedBox include cornerRadiusXY in mm. Shapes are axis-aligned. For union or intersection use {"op":"union","id":"result","inputs":["a","b"]}. Refer only to earlier ids. Set output to the final solid's id. Use raised or recessed details for a single-color print. Overlap touching pieces slightly and extend cutters through the intended faces. Estimate missing dimensions from the photo.
My object: [describe the object, desired dimensions, or attach a photo]`;

function triple(value, label) {
  if (!Array.isArray(value) || value.length !== 3 || !value.every(Number.isFinite))
    throw Error(label + ' must contain three finite numbers.');
  return value;
}

function place(step, kernel, own) {
  const {Manifold, CrossSection} = kernel;
  const [w,d,h] = triple(step.size, 'size');
  const xyz = triple(step.xyz, 'xyz');
  if (Math.min(w,d,h) <= 0) throw Error('All dimensions must be positive.');
  let solid;
  switch (step.shape) {
    case 'box': solid = own(Manifold.cube(step.size)); break;
    case 'roundedBox': {
      const r = step.cornerRadiusXY;
      if (!Number.isFinite(r) || r <= 0 || r > Math.min(w,d)/2)
        throw Error('cornerRadiusXY must be positive and fit the footprint.');
      const ring = [];
      for (const [i,c] of [[w-r,d-r],[r,d-r],[r,r],[w-r,r]].entries()) {
        for (let j=0; j<=8; j++) {
          const angle=(i+j/8)*Math.PI/2;
          ring.push([c[0]+r*Math.cos(angle),c[1]+r*Math.sin(angle)]);
        }
      }
      solid = own(own(new CrossSection([ring])).extrude(h));
      break;
    }
    case 'triangularPrism':
      solid = own(own(new CrossSection([[[0,0],[w,0],[0,d]]])).extrude(h)); break;
    case 'sphere':
      solid = own(own(own(Manifold.sphere(1,48)).scale([w/2,d/2,h/2])).translate([w/2,d/2,h/2])); break;
    case 'cone':
    case 'cylinder':
      solid = own(own(own(Manifold.cylinder(h,1,step.shape==='cone'?0:1,48)).scale([w/2,d/2,1])).translate([w/2,d/2,0])); break;
    default: throw Error('Unsupported shape "'+step.shape+'". See the chat prompt for supported shapes.');
  }
  return own(solid.translate(xyz));
}

function recipeMesh(solid, step) {
  const data=solid.getMesh(), geo=new BufferGeometry();
  geo.setAttribute('position',new Float32BufferAttribute(data.vertProperties,3));
  geo.setIndex(Array.from(data.triVerts));geo.computeVertexNormals();geo.computeBoundingBox();
  const center=geo.boundingBox.getCenter(new Vector3());
  geo.translate(-center.x,-center.y,-center.z);
  const mesh=new Mesh(geo);mesh.position.copy(center);
  mesh.userData={name:step.id,hole:false,recipePart:true};
  if(step.op==='place' && ['box','roundedBox'].includes(step.shape)){
    mesh.userData.primitiveType='Box';
    if(step.shape==='roundedBox')mesh.userData.rounding={mode:'xy',radius:step.cornerRadiusXY,corner:'all'};
  }
  return mesh;
}

export function importRecipe(text,kernel) {
  let doc;
  try { doc=JSON.parse(text.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i,'$1')); }
  catch { throw Error('Paste a complete JSON object. Check for missing commas or brackets.'); }
  if(doc?.version!==1 || doc.units!=='mm' || !Array.isArray(doc.steps) || !doc.steps.length)
    throw Error('Use version 1, units "mm", and a nonempty steps array.');
  const values=new Map(), owned=[];
  const own=obj=>{owned.push(obj);return obj};
  const ref=id=>{if(!values.has(id))throw Error('Unknown shape ID "'+id+'".');return values.get(id)};
  try {
    for(const [i,s] of doc.steps.entries()) {
      try {
        if(typeof s?.id!=='string'||!s.id.trim()||values.has(s.id))throw Error('Give this step a unique ID.');
        let solid;
        if(s.op==='place')solid=place(s,kernel,own);
        else if(s.op==='subtract')solid=own(ref(s.base).subtract(ref(s.tool)));
        else if(s.op==='union'||s.op==='intersection') {
          if(!Array.isArray(s.inputs)||s.inputs.length<2)throw Error('Supply at least two input IDs.');
          solid=own(kernel.Manifold[s.op](s.inputs.map(ref)));
        } else throw Error('Unsupported operation "'+s.op+'".');
        if(solid.status()!=='NoError'||solid.isEmpty())throw Error('Operation produced no valid solid.');
        values.set(s.id,solid);
      } catch(e){throw Error('Step '+(i+1)+' ('+(s?.id??'?')+'): '+e.message);}
    }
    const steps=new Map(doc.steps.map(step=>[step.id,step]));
    function editablePart(id) {
      const mesh=recipeMesh(ref(id),steps.get(id));
      const step=steps.get(id);
      if(step.op==='place')return mesh;
      const subtraction=step.op==='subtract';
      const inputIds=subtraction?[step.base,step.tool]:step.inputs;
      mesh.updateMatrixWorld(true);
      mesh.userData.groupType=subtraction?'union':step.op;
      mesh.userData.sourceMatrix=mesh.matrixWorld.toArray();
      mesh.userData.sources=inputIds.map((input,index)=>{
        const part=editablePart(input);
        try{
          part.userData.hole=subtraction && index===1;
          return serializeObject(part);
        }finally{disposeModel(part);}
      });
      return mesh;
    }
    const mesh=editablePart(doc.output);
    if(typeof doc.name==='string' && doc.name.trim())mesh.userData.name=doc.name;
    return mesh;
  } finally {for(const item of owned.reverse())item.delete();}
}
