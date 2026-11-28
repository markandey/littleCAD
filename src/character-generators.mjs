import * as T from 'three';

// A maker is registered as data + a closed-solid builder. New designs can add
// their own fields and builder without changing the mesh/export pipeline.
export const characterDefinitions={
 human:{curved:true,build:(p,kernel,own)=>buildCharacterSolid('human',p,kernel,own),validate:p=>validateCharacter('human',p),name:'Human figure',icon:'♙',category:'Characters',intro:'A stylized solid human with flat feet. Choose proportions and a pose, then combine it with other shapes.',hint:'One fused, closed mesh. Outstretched arms may need print supports.',defaults:segments=>({height:70,build:'standard',pose:'relaxed',segments:Math.min(64,segments)}),fields:[['height','Overall height','length'],['build','Body proportions','select',{slim:'Slim',standard:'Standard',sturdy:'Sturdy'}],['pose','Arm pose','select',{relaxed:'Relaxed',outstretched:'Arms outstretched'}],['segments','Curve segments','int']]},
 dinosaur:{curved:true,build:(p,kernel,own)=>buildCharacterSolid('dinosaur',p,kernel,own),validate:p=>validateCharacter('dinosaur',p),name:'Long-neck dinosaur',icon:'🦕',category:'Characters',intro:'A friendly four-legged dinosaur with an adjustable body, long neck and tapered tail. Feet rest on the workplane.',hint:'One fused, closed mesh. The neck and tail may need print supports.',defaults:segments=>({height:30,bodyLength:48,neckLength:28,tailLength:40,build:'rounded',segments:Math.min(64,segments)}),fields:[['height','Body height','length'],['bodyLength','Body length','length'],['neckLength','Neck rise','length'],['tailLength','Tail length','length'],['build','Body proportions','select',{rounded:'Rounded',slender:'Slender'}],['segments','Curve segments','int']]}
};
export function validateCharacter(kind,p){
 const length=(key,min,max)=>{p[key]=Number(p[key]);if(!Number.isFinite(p[key])||p[key]<min||p[key]>max)throw Error(key+' must be between '+min+' and '+max+' mm.')};
 if(kind==='human'){length('height',20,500);if(!['slim','standard','sturdy'].includes(p.build))throw Error('Choose supported body proportions.');if(!['relaxed','outstretched'].includes(p.pose))throw Error('Choose a supported arm pose.')}
 else{length('height',10,300);length('bodyLength',p.height*.8,p.height*4);length('neckLength',p.height*.3,p.height*3);length('tailLength',p.height*.5,p.height*4);if(!['rounded','slender'].includes(p.build))throw Error('Choose supported body proportions.')}
 return p;
}
export function buildCharacterSolid(kind,p,kernel,own){
 const {Manifold}=kernel,parts=[],n=p.segments;
 const ellipsoid=(position,radii)=>{const o=own(own(own(Manifold.sphere(1,n)).scale(radii)).translate(position));parts.push(o);return o};
 const block=(position,size)=>{const o=own(own(Manifold.cube(size,true)).translate(position));parts.push(o);return o};
 const link=(a,b,r1,r2=r1,round=true)=>{const va=new T.Vector3(...a),vb=new T.Vector3(...b),delta=vb.clone().sub(va),rotation=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),delta.clone().normalize()),matrix=new T.Matrix4().compose(va,rotation,new T.Vector3(1,1,1));const o=own(own(Manifold.cylinder(delta.length(),r1,r2,n)).transform(matrix.toArray()));parts.push(o);if(round){ellipsoid(a,[r1,r1,r1]);ellipsoid(b,[r2,r2,r2])}return o};
 if(kind==='human'){
  // Build at 100 units then scale the union to its requested exact height.
  const width={slim:.84,standard:1,sturdy:1.2}[p.build];
  ellipsoid([0,0,56],[13*width,8*width,19]);
  ellipsoid([0,0,39],[11*width,7*width,8]);
  link([0,0,68],[0,0,80],4.5,4.5);
  ellipsoid([0,0,88],[10,9,12]);
  // A small rounded nose gives the figure a readable front (-Y).
  ellipsoid([0,-8,88],[2.6,3.2,3]);
  for(const side of [-1,1]){
   link([side*7*width,0,40],[side*8*width,0,8],4.3*width,3.5*width);
   block([side*8*width,-2,4],[8*width,14,8]);
   const shoulder=[side*11*width,0,66],elbow=p.pose==='relaxed'?[side*16*width,0,51]:[side*27*width,0,66],hand=p.pose==='relaxed'?[side*16*width,-1,37]:[side*42*width,0,66];
   link(shoulder,elbow,3.6*width,3.2*width);link(elbow,hand,3.2*width,2.8*width);ellipsoid(hand,[3.5*width,3.3*width,4]);
  }
  return own(own(Manifold.union(parts)).scale(p.height/100));
 }
 const h=p.height,l=p.bodyLength,w=h*(p.build==='slender'?.26:.34),legRadius=h*.105;
 ellipsoid([0,0,h*.69],[l*.5,w,h*.31]);
 for(const x of [-l*.28,l*.28])for(const side of [-1,1]){
  const y=side*w*.65;link([x,y,h*.66],[x,y,h*.15],legRadius,legRadius*.85);block([x,y,h*.08],[h*.24,h*.25,h*.16]);
 }
 const root=[l*.32,0,h*.84],tip=[l*.53,0,h+p.neckLength];
 link(root,tip,h*.14,h*.11);ellipsoid([tip[0]+h*.09,0,tip[2]],[h*.25,h*.17,h*.17]);ellipsoid([tip[0]+h*.24,0,tip[2]-h*.025],[h*.19,h*.14,h*.1]);
 // Raised eye bumps are fused to the head, so the whole character stays solid.
 for(const side of [-1,1])ellipsoid([tip[0]+h*.11,side*h*.15,tip[2]+h*.05],[h*.045,h*.045,h*.045]);
 link([-l*.34,0,h*.7],[-l*.5-p.tailLength,0,h*.18],h*.18,Math.max(.5,h*.015),false);
 return own(Manifold.union(parts));
}
