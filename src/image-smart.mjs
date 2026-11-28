// Small, deterministic local analysis; no network or model inference.
import {imageDefaults} from './image-geometry.mjs';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const round=(v,d=2)=>Number(v.toFixed(d));
export const smartDefaults={detail:50,thickness:50,depth:50,smoothness:50,contrast:50};
export function analyzeImage({width:w,height:h,rgba}){
 const cols=Math.min(128,w),rows=Math.min(128,h),gray=new Float32Array(cols*rows),hist=new Uint32Array(256);
 let mean=0;
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
  const i=(Math.floor((y+.5)*h/rows)*w+Math.floor((x+.5)*w/cols))*4,a=rgba[i+3]/255;
  const v=(.2126*rgba[i]+.7152*rgba[i+1]+.0722*rgba[i+2])/255*a+1-a;
  gray[y*cols+x]=v;hist[Math.round(v*255)]++;mean+=v;
 }
 mean/=gray.length;let edges=0,total=0;for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
  const i=y*cols+x;for(const j of [x+1<cols?i+1:-1,y+1<rows?i+cols:-1])if(j>=0){edges+=Math.abs(gray[i]-gray[j])>.10;total++}
 }
 const quantile=q=>{let n=0;for(let i=0;i<256;i++){n+=hist[i];if(n>=gray.length*q)return i/255}return 1};
 const low=quantile(.05),high=quantile(.95),span=high-low;let best=-1,threshold=.5,count=0,sum=0;
 const sumAll=hist.reduce((s,n,i)=>s+n*i,0);
 for(let i=0;i<255;i++){count+=hist[i];sum+=hist[i]*i;const rem=gray.length-count;if(!count||!rem)continue;const m1=sum/count,m2=(sumAll-sum)/rem,between=count*rem*(m1-m2)**2;if(between>best){best=between;threshold=(m1+m2)/510}}
 return {complexity:clamp(edges/Math.max(1,total)*2.5,0,1),span,mean,threshold:span<.08?.5:clamp(1-threshold,.12,.88),aspect:h/w};
}
export function smartImageParams(base,analysis,preset='balanced',knobs=smartDefaults){
 const p={...imageDefaults,...base},a=analysis||{complexity:.35,span:.7,mean:.5,threshold:.5,aspect:1},q={quick:.65,balanced:1,fine:1.45}[preset]||1;
 const k={...smartDefaults,...knobs},factor=v=>2**((v-50)/50),n=clamp(Number(p.nozzle)||.4,.1,2),w=clamp(Number(p.width)||100,.1,2000),h=w*a.aspect;
 const maxSide=Math.max(w,h),minSide=Math.min(w,h);
 const target=(28+70*a.complexity)*q*factor(k.detail),cap=['halftone','pixel'].includes(p.mode)?64:128;
 p.resolution=Math.round(clamp(Math.min(target,maxSide/(n*1.5)),8,cap));
 p.smoothing=Math.round(clamp((a.complexity>.45?1:2)+(k.smoothness-50)/12,0,8));
 p.contrast=Math.round(clamp((.72-a.span)*95+(k.contrast-50)*1.4,-100,100));
 p.threshold=round(clamp(p.invert?1-a.threshold:a.threshold,.05,.95));
 p.depth=round(clamp(3*factor(k.depth),.1,1000));
 p.base=['hilbert','halftone','pixel','relief'].includes(p.mode)?round(clamp(Math.max(.8,n*2)*factor(k.thickness),.1,50)):p.mode==='standard'?round(Math.max(0,(k.thickness-50)/25)*n*2):0;
 p.iteration=Math.round(clamp(Math.min(Math.log2(Math.max(2,minSide/(2*n))),Math.log2(Math.max(2,target))-.8),1,p.hilbertStyle==='height'?5:6));
 const track=minSide/(2**p.iteration),line=clamp(n*factor(k.thickness),.1,50);
 p.minLine=round(clamp(Math.min(line,track*.65),.1,50));p.maxLine=round(clamp(Math.max(p.minLine,Math.min(line*2.4,track*.88)),.1,50));
 p.minThickness=round(clamp(Math.max(n*2,.8)*factor(k.thickness),.1,50));p.maxThickness=round(clamp(p.minThickness+2.4*factor(k.depth),p.minThickness,50));
 p.spacing=round(clamp(.24-(k.thickness-50)/160,.03,.6));
 return p;
}
