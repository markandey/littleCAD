import {Box3} from 'three';

// Work in translation coordinates: (0,0) is the incoming object's intended position.
export function placeClear(incoming,existing,{widthMm,depthMm}){
  const bounds=new Box3();
  for(const object of incoming)bounds.expandByObject(object);
  if(bounds.isEmpty())return;
  const gap=2;
  const obstacles=existing.map(object=>new Box3().setFromObject(object)).filter(box=>!box.isEmpty()).map(box=>({
    left:box.min.x-gap-bounds.max.x,right:box.max.x+gap-bounds.min.x,
    bottom:box.min.y-gap-bounds.max.y,top:box.max.y+gap-bounds.min.y
  })).sort((a,b)=>a.bottom-b.bottom);
  function nearest(left,right,bottom,top){
    if(left>right||bottom>top)return;
    const clamp=(value,min,max)=>Math.max(min,Math.min(value,max));
    const xs=new Set([clamp(0,left,right)]);
    for(const box of obstacles){
      if(box.left>=left&&box.left<=right)xs.add(box.left);
      if(box.right>=left&&box.right<=right)xs.add(box.right);
    }
    let best,score=Infinity;
    for(const x of [...xs].sort((a,b)=>Math.abs(a)-Math.abs(b)||b-a)){
      if(x*x>=score)break;
      let start=bottom;
      function consider(end){
        if(start>end)return;
        const y=clamp(0,start,end),distance=x*x+y*y;
        if(distance<score){best={x,y};score=distance}
      }
      for(const box of obstacles){
        if(box.bottom>top)break;
        if(x<=box.left||x>=box.right||box.top<=start)continue;
        consider(box.bottom);
        start=Math.max(start,box.top);
        if(start>top)break;
      }
      consider(top);
    }
    return best;
  }
  const spot=nearest(-widthMm/2-bounds.min.x,widthMm/2-bounds.max.x,
    -depthMm/2-bounds.min.y,depthMm/2-bounds.max.y)??nearest(-Infinity,Infinity,-Infinity,Infinity);
  for(const object of incoming){object.position.x+=spot.x;object.position.y+=spot.y}
}
