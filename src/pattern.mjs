// Offsets in world millimeters. The original occupies the first position.
export function patternOffsets({mode,count,cols,rows,axis,spacing,gap,radius,sweep,direction},capacity) {
  const total=mode==='grid'?cols*rows:count;
  if(mode==='grid' && ![cols,rows].every(n=>Number.isInteger(n)&&n>=1)) throw Error('Enter whole row and column counts.');
  if(!Number.isInteger(total)||total<2||total-1>capacity) throw Error('Choose between 2 and '+(capacity+1)+' total instances.');
  if(mode==='circle'){
    if(!(radius>0 && Number.isFinite(radius) && Math.abs(sweep)>0 && Math.abs(sweep)<=360)) throw Error('Enter a positive radius and a sweep up to 360°.');
  }else if((mode==='line'||cols>1)&&(!spacing||!Number.isFinite(spacing)) || mode==='grid'&&rows>1&&(!gap||!Number.isFinite(gap))) throw Error('Enter a nonzero spacing.');
  return Array.from({length:total-1},(_,index)=>{
    const i=index+1;
    if(mode==='grid')return [cols===1?0:i%cols*spacing,rows===1?0:Math.floor(i/cols)*gap,0];
    if(mode==='line')return ['X','Y','Z'].map(a=>a===axis?i*spacing:0);
    const a=direction+i*sweep*Math.PI/180/(Math.abs(sweep)===360?total:total-1);
    return [radius*(Math.cos(a)-Math.cos(direction)),radius*(Math.sin(a)-Math.sin(direction)),0];
  });
}
