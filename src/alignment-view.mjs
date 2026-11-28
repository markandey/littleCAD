import {Vector3,Quaternion} from 'three';
const faces=[{name:'Right',axis:'x',sign:1,points:[[1,-1,-1],[1,1,-1],[1,1,1],[1,-1,1]]},{name:'Left',axis:'x',sign:-1,points:[[-1,-1,-1],[-1,-1,1],[-1,1,1],[-1,1,-1]]},{name:'Back',axis:'y',sign:1,points:[[-1,1,-1],[-1,1,1],[1,1,1],[1,1,-1]]},{name:'Front',axis:'y',sign:-1,points:[[-1,-1,-1],[1,-1,-1],[1,-1,1],[-1,-1,1]]},{name:'Top',axis:'z',sign:1,points:[[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]]},{name:'Bottom',axis:'z',sign:-1,points:[[-1,-1,-1],[-1,1,-1],[1,1,-1],[1,-1,-1]]}];
// Use the camera's actual world quaternion, not a fixed isometric drawing.
// Orthographic projection keeps the orientation readable at every camera zoom.
export function alignmentView(quaternion){
 const inverse=new Quaternion().copy(quaternion).invert();
 const project=point=>{const p=new Vector3(...point).applyQuaternion(inverse);return {x:130+p.x*40,y:105-p.y*40,depth:p.z}};
 const visible=faces.map(face=>{const normal=new Vector3();normal[face.axis]=face.sign;normal.applyQuaternion(inverse);const points=face.points.map(project);return {...face,visible:normal.z>.03,points,depth:points.reduce((sum,p)=>sum+p.depth,0)/4}}).filter(f=>f.visible).sort((a,b)=>a.depth-b.depth);
 const rails=['x','y','z'].map(axis=>{const points=[-1,0,1].map(value=>{const p=axis==='x'?[value,-1.6,-1.35]:axis==='y'?[1.6,value,-1.35]:[-1.6,-1.35,value];return project(p)});return {axis,points,endOn:Math.hypot(points[2].x-points[0].x,points[2].y-points[0].y)<24}});
 return {faces:visible,rails};
}
