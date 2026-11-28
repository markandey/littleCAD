import * as T from 'three';
import {createTransformGlyph} from './transform-glyphs.mjs';
// The overlay chooses an operation; TransformControls still performs every drag.
// This preserves the existing snapping session, history, and numeric inspector.
export function setupUnifiedControls({viewport,controls,getCamera,isAvailable,scene}){
 const layer=document.createElement('div');layer.id='unifiedHandles';layer.hidden=true;viewport.append(layer);
 const sculptures=new T.Group();sculptures.name="Transform control glyphs";sculptures.visible=false;scene.add(sculptures);
 let enabled=false,active=null,hovered=null,mouse=null;
 viewport.addEventListener('pointermove',e=>{const r=viewport.getBoundingClientRect();mouse={x:e.clientX-r.left,y:e.clientY-r.top}} ,{capture:true});
 viewport.addEventListener('pointerleave',()=>{mouse=null;hovered=null});
 const gizmo=controls.getHelper().children.find(child=>child.isTransformControlsGizmo);
 for(const mesh of gizmo.gizmo.translate.children)mesh.material=mesh.material.clone();
 const originalUpdate=gizmo.updateMatrixWorld;
 gizmo.updateMatrixWorld=function(force){originalUpdate.call(this,force);if(!enabled)return;
  const focus=active||hovered,axis=focus?.axis||controls.axis;
  for(const mesh of this.gizmo.translate.children){
   if(controls.dragging&&axis&&!axis.includes(mesh.name))mesh.visible=false;
   if(focus||axis){if(focus||!axis.includes(mesh.name))mesh.material.opacity*=.22}
   else mesh.material.opacity*=.72;
  }
 };
 const handles=[];
 function pointer(event,button=event.button){const r=controls.domElement.getBoundingClientRect();return {x:(event.clientX-r.left)/r.width*2-1,y:1-(event.clientY-r.top)/r.height*2,button}}
 function reset(){active=null;if(enabled){controls.setMode('translate');controls.axis=null}handles.forEach(h=>h.button.classList.remove('dragging'))}
 controls.addEventListener('dragging-changed',event=>{if(!event.value&&active)reset()});
 function add(mode,axis,label,color){
  const button=document.createElement('button');button.type='button';button.className='unified-handle '+mode;button.title=label;button.setAttribute('aria-label',label);button.style.setProperty('--handle-color',color);layer.append(button);
  const glyph=createTransformGlyph(mode,axis,color);sculptures.add(glyph);
  const handle={mode,axis,button,glyph,baseColor:new T.Color(color)};
  button.addEventListener('pointerenter',()=>{hovered=handle});
  button.addEventListener('pointerleave',()=>{if(hovered===handle)hovered=null});handles.push(handle);
  button.addEventListener('pointerdown',event=>{
   if(event.button!==0||!enabled||!controls.object||!isAvailable())return;
   event.preventDefault();event.stopPropagation();controls.domElement.focus({preventScroll:true});controls.enabled=true;
   active=handle;button.classList.add('dragging');controls.setMode(mode);controls.axis=axis;
   controls.object.updateWorldMatrix(true,true);controls.camera.updateMatrixWorld();controls.getHelper().updateMatrixWorld(true);
   controls.pointerDown(pointer(event));
   if(!controls.dragging)reset();
  });
 }
 for(const [axis,color] of [['X','#dd4747'],['Y','#299b4d'],['Z','#426bdf']]){
  add('scale',axis,'Resize '+axis+' · drag along axis',color);
  add('rotate',axis,'Rotate around '+axis+' · drag curved arrow',color);
 }
 add('translate','XYZ','Move freely in the viewing plane','#777777');
 add('scale','XYZ','Resize uniformly · keep proportions','#777777');
 window.addEventListener('pointermove',event=>{if(!active||!controls.dragging)return;event.preventDefault();event.stopImmediatePropagation();controls.pointerMove(pointer(event,-1))},{capture:true,passive:false});
 function finish(event){if(!active)return;event.preventDefault();event.stopImmediatePropagation();controls.pointerUp({button:0});reset()}
 window.addEventListener('pointerup',finish,{capture:true});window.addEventListener('pointercancel',finish,{capture:true});
 function project(v,camera){const p=v.clone().project(camera);return {x:(p.x+1)*viewport.clientWidth/2,y:(1-p.y)*viewport.clientHeight/2,z:p.z}}
 return {
  setEnabled(value){if(controls.dragging)controls.pointerUp(null);enabled=value;hovered=null;controls.showXY=controls.showYZ=controls.showXZ=true;reset();controls.setSpace(value?'local':'world');layer.hidden=!value;sculptures.visible=value},
  get active(){return Boolean(active)},
  get labels(){if(!enabled)return null;const h=active||hovered;return {axis:h?.axis||controls.axis||'',mode:h?.mode||controls.mode,anchor:h?{x:parseFloat(h.button.style.left),y:parseFloat(h.button.style.top)}:null}},
  withoutGlyphs(callback){const visible=sculptures.visible;sculptures.visible=false;try{return callback()}finally{sculptures.visible=visible}},
  update(){
   const camera=getCamera(),object=controls.object,show=enabled&&object&&isAvailable();layer.hidden=!show;sculptures.visible=Boolean(show);if(!show)return;
   // OrbitControls changes the camera before rendering. Refresh its inverse now
   // so DOM grips and the rendered axes use the very same camera pose.
   camera.updateMatrixWorld();
   object.updateWorldMatrix(true,false);const origin=object.getWorldPosition(new T.Vector3()),q=object.getWorldQuaternion(new T.Quaternion());
   const screen=project(origin,camera);if(screen.z < -1 || screen.z>1){layer.hidden=true;sculptures.visible=false;return}
   const factor=camera.isOrthographicCamera?(camera.top-camera.bottom)/camera.zoom:origin.distanceTo(camera.position)*Math.min(1.9*Math.tan(Math.PI*camera.fov/360)/camera.zoom,7);
   const length=factor*controls.size/4;
   const nearCenter=mouse&&Math.hypot(mouse.x-screen.x,mouse.y-screen.y)<60;
   controls.showXY=controls.showYZ=controls.showXZ=Boolean(nearCenter||controls.dragging);
   const occupied=[];
   // Reserve both move arrowheads and the neutral center grips.
   for(const axis of ['X','Y','Z'])for(const sign of [-1,1]){
    const d=new T.Vector3(axis==='X'?1:0,axis==='Y'?1:0,axis==='Z'?1:0).applyQuaternion(q);
    occupied.push(project(origin.clone().addScaledVector(d,length*.55*sign),camera));
   }
   occupied.push({x:screen.x-21,y:screen.y+40},{x:screen.x+21,y:screen.y+40});
   for(const h of handles){
    h.button.hidden=controls.dragging&&active!==h;h.glyph.visible=!h.button.hidden;
    if(h.button.hidden)continue;
    const focus=active||hovered,engaged=focus||controls.axis;
    h.glyph.userData.material.transparent=true;
    h.glyph.userData.material.opacity=focus===h?1:engaged?.23:.72;
    h.glyph.userData.material.color.copy(focus===h?gizmo.materialLib.active.color:h.baseColor);
    let x,y,worldAnchor;
    if(h.axis==='XYZ'){x=screen.x+(h.mode==='translate'?-21:21);y=screen.y+40;worldAnchor=new T.Vector3(x/viewport.clientWidth*2-1,1-y/viewport.clientHeight*2,screen.z).unproject(camera)}
    else{
     const direction=new T.Vector3(h.axis==='X'?1:0,h.axis==='Y'?1:0,h.axis==='Z'?1:0).applyQuaternion(q);
     const end=project(origin.clone().addScaledVector(direction,length),camera),dx=end.x-screen.x,dy=end.y-screen.y,n=Math.hypot(dx,dy);
     // Edge-on axes cannot provide a reliable single-axis drag.
     if(n<60){h.button.hidden=true;h.glyph.visible=false;continue}
     // Anchor both grips to the 3D axis, never to a sideways screen offset.
     // Projecting the actual anchor also preserves perspective foreshortening.
     // Native move arrows occupy 0.50–0.60 of the gizmo length.
     // Reserve their tip, then space resize and rotate along the projected ray.
     const tip=project(origin.clone().addScaledVector(direction,length*.6),camera);
     const tipDistance=Math.hypot(tip.x-screen.x,tip.y-screen.y);
     const spacing=Math.max(44,n*.30);let target=tipDistance+spacing*(h.mode==='scale'?1:2);
     let anchor;
     // Slide outward only along this axis until targets no longer collide.
     for(let attempt=0;attempt<8;attempt++){
      let low=.6,high=4;
      for(let i=0;i<22;i++){const mid=(low+high)/2,p=project(origin.clone().addScaledVector(direction,length*mid),camera);if(Math.hypot(p.x-screen.x,p.y-screen.y)<target)low=mid;else high=mid}
      worldAnchor=origin.clone().addScaledVector(direction,length*(low+high)/2);anchor=project(worldAnchor,camera);
      if(!occupied.some(p=>Math.abs(p.x-anchor.x)<38&&Math.abs(p.y-anchor.y)<38))break;
      target+=40;
     }
     x=anchor.x;y=anchor.y;occupied.push({x,y});
    }
    h.glyph.position.copy(worldAnchor);h.glyph.quaternion.copy(q);h.glyph.scale.setScalar(length*.14);
    h.button.style.left=x+'px';h.button.style.top=y+'px';
   }
  }
 };
}
