import {Vector3} from 'three';
import {projectPixel} from './snapping-engine.mjs';

const basis=[new Vector3(1,0,0),new Vector3(0,1,0),new Vector3(0,0,1)];
const svgNode=name=>document.createElementNS('http://www.w3.org/2000/svg',name);

export class SnapCues{
  constructor(viewport){
    this.viewport=viewport;
    this.svg=svgNode('svg');
    this.svg.setAttribute('class','snap-cues');
    this.svg.setAttribute('aria-hidden','true');
    viewport.append(this.svg);
    this.faces=new Map();
  }
  clear(){
    this.svg.replaceChildren();
    this.faces.clear();
    delete this.viewport.dataset.snapHandles;
  }
  update(session,result){
    const dynamic=svgNode('g'),active=new Set(),handles=new Set();
    const {camera,viewport}=session;
    const project=p=>projectPixel(p,camera,viewport);
    function mark(point,style){
      const p=project(point),circle=svgNode('circle');
      for(const [k,v] of Object.entries({cx:p.x,cy:p.y,r:style==='anchor'?7:5,class:style}))circle.setAttribute(k,v);
      dynamic.append(circle);
    }
    for(const match of result.matches){
      const axis=match.axisIndex;
      const normal=match.constraintNormal||session.directions[axis]||basis[2];
      if(session.mode==='rotate'){handles.add(session.axis);continue}
      if(match.cue==='size')handles.add('XYZ'[axis]);
      if(match.cue==='face'&&match.reference){
        const ref=match.reference,key=match.id;
        active.add(key);
        let group=this.faces.get(key);
        if(!group){
          group=svgNode('g');group.setAttribute('class','snap-face-flash');
          this.faces.set(key,group);this.svg.append(group);
          // The contacted face and its two camera-facing neighbors show depth.
          const axes=basis.map(v=>v.clone().applyQuaternion(ref.quaternion));
          const ranges=axes.map(v=>session.extent(ref,v));
          const view=camera.getWorldPosition(new Vector3()).sub(ref.center);
          const main=axes.reduce((best,v,i)=>Math.abs(v.dot(normal))>Math.abs(axes[best].dot(normal))?i:best,0);
          axes.forEach((dir,i)=>{
            const sign=i===main?(match.side==='min'?-1:1)*Math.sign(dir.dot(normal)):Math.sign(dir.dot(view));
            const polygon=svgNode('polygon');
            const points=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>{
              const p=new Vector3();
              for(let j=0;j<3;j++){
                const positive=(j===i?sign:j===(i+1)%3?a:b)>0;
                p.addScaledVector(axes[j],positive?ranges[j].max:ranges[j].min);
              }
              const pixel=project(p);return pixel.x+','+pixel.y;
            });
            polygon.setAttribute('points',points.join(' '));
            polygon.setAttribute('opacity',i===main?'0.55':'0.2');group.append(polygon);
          });
        }
      }else if(match.cue==='center'||match.cue==='boundary'){
        const start=project(match.source),end=project(match.target);
        let dx=end.x-start.x,dy=end.y-start.y,len=Math.hypot(dx,dy);
        if(len<3){
          const tangent=Math.abs(normal.x)>.8?basis[1]:basis[0];
          const q=project(match.target.clone().add(tangent));
          dx=q.x-end.x;dy=q.y-end.y;len=Math.hypot(dx,dy);
          if(len<.001){dx=0;dy=1;len=1}
        }
        const line=svgNode('line');
        for(const [k,v] of Object.entries({x1:start.x-24*dx/len,y1:start.y-24*dy/len,x2:end.x+24*dx/len,y2:end.y+24*dy/len,class:match.cue}))line.setAttribute(k,v);
        dynamic.append(line);
      }else if(match.cue==='floor'||match.cue==='anchor')mark(match.target,match.cue);
    }
    for(const [key,node] of this.faces)if(!active.has(key)){node.remove();this.faces.delete(key)}
    this.dynamic?.remove();this.dynamic=dynamic;this.svg.append(dynamic);
    for(const axis of result.gridAxes||[])handles.add('XYZ'[axis]);
    this.viewport.dataset.snapHandles=[...handles].join(' ');
  }
}
