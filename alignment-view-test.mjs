import assert from 'node:assert/strict';
import {PerspectiveCamera,Vector3} from 'three';
import {alignmentView} from './src/alignment-view.mjs';
import {themes} from './src/studio-ui.mjs';
const view=position=>{const camera=new PerspectiveCamera();camera.up.set(0,0,1);camera.position.set(...position);camera.lookAt(0,0,0);return alignmentView(camera.quaternion)};
const front=view([0,-10,0]),back=view([0,10,0]),top=view([0,-.00001,10]),right=view([10,0,0]);
assert.deepEqual(front.faces.map(f=>f.name),['Front']);assert.deepEqual(back.faces.map(f=>f.name),['Back']);assert.deepEqual(right.faces.map(f=>f.name),['Right']);assert.ok(top.faces.some(f=>f.name==='Top'));
assert.ok(front.rails[0].points[0].x<front.rails[0].points[2].x);assert.ok(back.rails[0].points[0].x>back.rails[0].points[2].x);assert.ok(top.rails.find(r=>r.axis==='z').endOn);
for(const position of [[2,-3,4],[-2,3,4],[2,3,-4],[-2,-3,-4]]){const result=view(position);assert.equal(result.faces.length,3);for(const rail of result.rails)for(const p of rail.points){assert.ok(p.x>0&&p.x<260&&p.y>0&&p.y<220)}}
const luminance=color=>{let c;if(color.startsWith('rgba(')){const [r,g,b,a]=color.slice(5,-1).split(',').map(Number);c=[r,g,b].map(n=>n*a/255)}else{if(color.length===4)color='#'+[...color.slice(1)].map(c=>c+c).join('');c=color.slice(1).match(/../g).map(n=>parseInt(n,16)/255)}c=c.map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4);return .2126*c[0]+.7152*c[1]+.0722*c[2]};
const contrast=(a,b)=>{const l=[luminance(a),luminance(b)].sort((a,b)=>b-a);return (l[0]+.05)/(l[1]+.05)};
assert.equal(Object.keys(themes).length,14);for(const theme of Object.values(themes)){assert.ok(contrast(theme.text,theme.panel)>=4.5,theme.name+' text');assert.ok(contrast(theme.ink,theme.accent)>=4.5,theme.name+' accent')}
console.log('Camera orientation, front/back reversal, end-on axes, orbit quadrants and 14 theme contrasts passed.');
