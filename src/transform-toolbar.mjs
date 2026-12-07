export function setupTransformToolbar(viewport,toolbar){
 let state={docked:true,x:16,y:80},drag=null;
 try{const saved=JSON.parse(localStorage.getItem('littlecad-transform-toolbar'));if(saved&&typeof saved.docked==='boolean'&&Number.isFinite(saved.x)&&Number.isFinite(saved.y))state=saved}catch{}
 const save=()=>{try{localStorage.setItem('littlecad-transform-toolbar',JSON.stringify(state))}catch{}};
 const icon=path=>'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">'+path+'</svg>';
 const grip=document.createElement('button');grip.className='transform-toolbar-grip';grip.setAttribute('aria-label','Move transform toolbar');grip.title='Drag to move toolbar · arrow keys to adjust';grip.dataset.tooltip='Move toolbar';grip.innerHTML=icon('<path d="M8 5h2m4 0h2M8 12h2m4 0h2M8 19h2m4 0h2"/>');toolbar.prepend(grip);
 const dock=document.createElement('button');dock.className='transform-toolbar-dock';dock.setAttribute('aria-label','Dock transform toolbar');dock.title='Dock beside camera controls';dock.dataset.tooltip='Dock toolbar';dock.innerHTML=icon('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18"/>');toolbar.append(dock);
 function update(forceDock=false){
  const r=viewport.getBoundingClientRect(),camera=viewport.querySelector('.viewbar').getBoundingClientRect(),w=toolbar.offsetWidth||215,h=toolbar.offsetHeight||42;
  let x=state.x,y=state.y;
  if(state.docked||forceDock){x=camera.right-r.left+10;y=camera.top-r.top;if(x+w>r.width-12){x=16;y=camera.bottom-r.top+12}}
  x=Math.max(8,Math.min(r.width-w-8,x));y=Math.max(8,Math.min(r.height-h-8,y));
  toolbar.style.left=x+'px';toolbar.style.top=y+'px';dock.setAttribute('aria-pressed',String(state.docked));
 }
 dock.onclick=()=>{state.docked=true;save();update()};
 grip.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();e.stopPropagation();const r=toolbar.getBoundingClientRect(),v=viewport.getBoundingClientRect();drag={dx:e.clientX-r.left,dy:e.clientY-r.top};state={docked:false,x:r.left-v.left,y:r.top-v.top};grip.setPointerCapture(e.pointerId)};
 grip.onpointermove=e=>{if(!drag)return;const v=viewport.getBoundingClientRect();state.x=e.clientX-v.left-drag.dx;state.y=e.clientY-v.top-drag.dy;update()};
 grip.onpointerup=grip.onpointercancel=()=>{if(!drag)return;drag=null;save()};
 grip.onkeydown=e=>{const d={ArrowLeft:[-10,0],ArrowRight:[10,0],ArrowUp:[0,-10],ArrowDown:[0,10]}[e.key];if(!d)return;e.preventDefault();state={docked:false,x:parseFloat(toolbar.style.left)+d[0],y:parseFloat(toolbar.style.top)+d[1]};update();save()};
 return {update};
}
