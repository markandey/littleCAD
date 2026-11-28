import * as T from 'three';
const factorFor=units=>units==='in'?25.4:1;
export function niceStepAtLeast(value){const safe=Math.max(1e-7,value),power=10**Math.floor(Math.log10(safe)),scaled=safe/power;return (scaled<=1+1e-9?1:scaled<=2+1e-9?2:scaled<=5+1e-9?5:10)*power}
export function gridPlan({pixelsPerMm,widthMm,depthMm,units='mm',currentStep=0,maxLines=Infinity}){
 const px=Math.max(.000001,pixelsPerMm),factor=factorFor(units),minimum=Math.max(14/px,(widthMm+depthMm)/Math.max(1,maxLines-4));
 const heldPixels=currentStep*px,heldCount=(widthMm+depthMm)/currentStep+4;
 const minor=currentStep>0&&heldPixels>=9&&heldPixels<=32&&heldCount<=maxLines?currentStep:niceStepAtLeast(minimum/factor)*factor;
 return {minor,major:minor*5,estimatedLines:Math.ceil(widthMm/minor)+Math.ceil(depthMm/minor)+2};
}
export function gridVertices(width,depth,step,major=false){
 const vertices=[];const emit=(index,vertical)=>{if(!major&&index%5===0)return;const p=index*step;if(vertical)vertices.push(p,-depth/2,-.02,p,depth/2,-.02);else vertices.push(-width/2,p,-.02,width/2,p,-.02)};
 for(let i=Math.ceil(-width/2/step);i<=Math.floor(width/2/step);i++)emit(i,true);
 for(let i=Math.ceil(-depth/2/step);i<=Math.floor(depth/2/step);i++)emit(i,false);
 return vertices;
}
const fragmentGrid=`
varying vec2 vForgeGridXY;
uniform float uForgeGridVisible;
uniform float uForgeGridStep;
uniform vec3 uForgeMinorColor;
uniform vec3 uForgeMajorColor;
float forgeGridLine(vec2 point,float spacing){
 vec2 footprint=max(fwidth(point),vec2(0.00001));
 vec2 distanceToLine=abs(fract(point/spacing-0.5)-0.5)*spacing;
 vec2 coverage=vec2(1.0)-smoothstep(vec2(0.25),vec2(1.05),distanceToLine/footprint);
 // Suppress frequencies too small to resolve, independently for each axis.
 coverage*=vec2(1.0)-smoothstep(vec2(spacing*0.12),vec2(spacing*0.4),footprint);
 return max(coverage.x,coverage.y);
}
`;
export function installGridShader(material,uniforms){
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,uniforms);
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 vForgeGridXY;').replace('#include <begin_vertex>','#include <begin_vertex>\nvForgeGridXY=position.xy;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\n'+fragmentGrid).replace('#include <color_fragment>',`#include <color_fragment>
   float forgeMinor=forgeGridLine(vForgeGridXY,uForgeGridStep);
   float forgeMajor=forgeGridLine(vForgeGridXY,uForgeGridStep*5.0);
   float forgeCoverage=max(forgeMinor*0.45,forgeMajor*0.70)*uForgeGridVisible;
   vec3 forgeInk=mix(uForgeMinorColor,uForgeMajorColor,forgeMajor);
   diffuseColor.rgb=mix(diffuseColor.rgb,forgeInk,forgeCoverage);
  `);
 };
 material.customProgramCacheKey=()=> 'formforge-analytical-grid-v2';material.needsUpdate=true;
}
export class AdaptiveWorkplaneGrid{
 constructor(floor,scene,fallback=false){
  this.floor=floor;this.scene=scene;this.fallback=fallback;this.lines=[];this.minor=0;this.visible=true;this.direction=new T.Vector3();this.focus=new T.Vector3();
  this.uniforms={uForgeGridVisible:{value:1},uForgeGridStep:{value:10},uForgeMinorColor:{value:new T.Color('#4e6670')},uForgeMajorColor:{value:new T.Color('#294651')}};
  if(!fallback)installGridShader(floor.material,this.uniforms);
 }
 configure(width,depth,units){this.width=width;this.depth=depth;this.units=units;this.minor=0}
 setVisible(value){this.visible=value;this.uniforms.uForgeGridVisible.value=value?1:0;this.lines.forEach(line=>line.visible=value)}
 clearLines(){this.lines.forEach(line=>{this.scene.remove(line);line.geometry.dispose();line.material.dispose()});this.lines=[]}
 update(camera,target,height){
  if(!this.width||!this.visible)return false;
  this.focus.set(T.MathUtils.clamp(target.x,-this.width/2,this.width/2),T.MathUtils.clamp(target.y,-this.depth/2,this.depth/2),0);
  const distance=Math.max(.1,camera.position.distanceTo(this.focus));
  camera.getWorldDirection(this.direction);const foreshorten=Math.max(.05,Math.abs(this.direction.z));
  const scale=camera.isOrthographicCamera?height*camera.zoom/(camera.top-camera.bottom):height/(2*Math.tan(T.MathUtils.degToRad(camera.getEffectiveFOV())/2)*distance);
  const plan=gridPlan({pixelsPerMm:scale*foreshorten,widthMm:this.width,depthMm:this.depth,units:this.units,currentStep:this.minor,maxLines:this.fallback?280:Infinity});
  if(Math.abs(plan.minor-this.minor)<1e-8)return false;
  this.minor=plan.minor;this.uniforms.uForgeGridStep.value=plan.minor;
  if(this.fallback){
   this.clearLines();
   for(const [step,major,color,opacity,order] of [[plan.minor,false,0x6c818a,.58,-2],[plan.major,true,0x3f5964,.78,-1]]){
    const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(gridVertices(this.width,this.depth,step,major),3));
    const line=new T.LineSegments(geometry,new T.LineBasicMaterial({color,transparent:true,opacity,depthWrite:false}));line.renderOrder=order;line.visible=this.visible;this.scene.add(line);this.lines.push(line);
   }
  }
  return true;
 }
 get renderedLineCount(){return this.lines.reduce((total,line)=>total+line.geometry.attributes.position.count/2,0)}
}
