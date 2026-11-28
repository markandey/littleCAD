import assert from 'node:assert/strict';
import {PerspectiveCamera,Vector3} from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {navigationButtons,isNavigationGesture,nudgeDelta} from './src/navigation.mjs';
const control=new OrbitControls(new PerspectiveCamera());control.domElement={getRootNode:()=>({}),clientHeight:600,clientWidth:800,getBoundingClientRect:()=>({left:0,top:0,width:800,height:600})};control.object.position.set(100,-100,100);control.object.up.set(0,0,1);control.update();
let checks=0;
for(const [button,ctrlKey,metaKey,shiftKey,expected] of [[2,false,false,false,'orbit'],[2,false,false,true,'pan'],[1,false,false,false,'pan'],[1,false,false,true,'pan'],[1,true,false,false,'pan'],[0,true,false,false,'orbit'],[0,false,true,false,'orbit'],[0,true,false,true,'pan'],[0,false,true,true,'pan'],[0,false,false,false,'select'],[0,false,false,true,'select']]){
 const event={button,ctrlKey,metaKey,shiftKey,clientX:100,clientY:100};control.mouseButtons=navigationButtons(event);control._onMouseDown(event);
 const before=control.object.position.clone(),target=control.target.clone();if(expected!=='select')control._onMouseMove({...event,clientX:130,clientY:115});
 const moved=control.object.position.distanceTo(before)>1e-6,panned=control.target.distanceTo(target)>1e-6;
 assert.equal(moved,expected!=='select',JSON.stringify(event));assert.equal(panned,expected==='pan',JSON.stringify(event));assert.equal(Boolean(isNavigationGesture(event)),expected!=='select');checks++;
}
assert.deepEqual(nudgeDelta({key:'ArrowUp'},.25),[0,.25,0]);assert.deepEqual(nudgeDelta({key:'ArrowDown',ctrlKey:true,shiftKey:true},.5),[0,0,-5]);assert.deepEqual(nudgeDelta({key:'ArrowRight',shiftKey:true},1),[10,0,0]);assert.equal(nudgeDelta({key:'ArrowLeft',ctrlKey:true},1),null);
console.log(`${checks} navigation gestures passed against OrbitControls; nudge and modifier checks passed.`);
