import {alignmentView} from './alignment-view.mjs';
export const themes={
 peach:{name:'Creator Theme',bg:'#fff3e9',panel:'#fffaf5',raised:'#f8dfce',input:'#ffffff',text:'#513328',muted:'#80594b',line:'#be9885',accent:'#af4927',ink:'#ffffff',canvas:'#f6e8dd',floor:'#c7b3a3',danger:'#a51d36'},
 bamboo:{name:'Bamboo',bg:'#191d1c',panel:'#252a28',raised:'#343b37',input:'#161a18',text:'#f4f6f4',muted:'#b1bcb4',line:'#56635a',accent:'#44d467',ink:'#09200e',canvas:'#e5e8e6',floor:'#afb9b2',danger:'#ffb6a6'},
 creality:{name:'Crealix',bg:'#181c22',panel:'#242a32',raised:'#303944',input:'#161b21',text:'#eff4fb',muted:'#afbccb',line:'#526171',accent:'#65adff',ink:'#081b31',canvas:'#e4eaf0',floor:'#aab8c4',danger:'#ffb5a7'},
 prusa:{name:'Prusha',bg:'#242221',panel:'#302d2a',raised:'#413d39',input:'#211f1d',text:'#fff6ef',muted:'#cdbfb4',line:'#685d54',accent:'#ff934d',ink:'#291409',canvas:'#ece8e4',floor:'#bdb4ab',danger:'#ffb4a5'},
 cosmic:{name:'Cosmic violet',bg:'#17152d',panel:'#211e3c',raised:'#332c55',input:'#15132a',text:'#f2edff',muted:'#bcb3da',line:'#625184',accent:'#e1b1ff',ink:'#29143c',canvas:'#e6e0f2',floor:'#b0a5c5',danger:'#ffb59e'},
 ocean:{name:'Ocean explorer',bg:'#092b3a',panel:'#10394a',raised:'#194c60',input:'#082635',text:'#e8fbff',muted:'#a5cdd8',line:'#447a8c',accent:'#79eddf',ink:'#083e3b',canvas:'#d7ebef',floor:'#a2bdc5',danger:'#ffb59e'},
 candy:{name:'Candy workshop',bg:'#fff2f6',panel:'#fffafd',raised:'#f6dce9',input:'#fff',text:'#48263c',muted:'#79566d',line:'#bc91a9',accent:'#b72e76',ink:'#fff',canvas:'#f4e8f0',floor:'#c8b3c3',danger:'#a51d36'},
 mint:{name:'Mint macaron',bg:'#edfbf3',panel:'#f9fffb',raised:'#d7eee1',input:'#ffffff',text:'#224b3b',muted:'#4b7564',line:'#88b49f',accent:'#197756',ink:'#ffffff',canvas:'#e0eee7',floor:'#a5bfb1',danger:'#a51d36'},
 lavender:{name:'Lavender cloud',bg:'#f4f0ff',panel:'#fcfaff',raised:'#e5dcf5',input:'#ffffff',text:'#423159',muted:'#726184',line:'#b09ac8',accent:'#7b42aa',ink:'#ffffff',canvas:'#eae3f3',floor:'#b9accb',danger:'#a51d36'},
 sky:{name:'Blueberry milk',bg:'#edf5ff',panel:'#f9fcff',raised:'#d7e6f8',input:'#ffffff',text:'#2d4263',muted:'#586e8d',line:'#91abce',accent:'#2e64ac',ink:'#ffffff',canvas:'#e0eaf4',floor:'#a6b8cd',danger:'#a51d36'},
 lemon:{name:'Lemon fizz',bg:'#fffbe8',panel:'#fffef6',raised:'#f0e8bf',input:'#ffffff',text:'#51451e',muted:'#7a6c3e',line:'#b9a968',accent:'#816400',ink:'#ffffff',canvas:'#f2efd9',floor:'#beb99b',danger:'#a51d36'},
 rose:{name:'Strawberry cream',bg:'#fff0ed',panel:'#fffaf8',raised:'#f7dcd6',input:'#ffffff',text:'#58342f',muted:'#865e56',line:'#c49b91',accent:'#b43d48',ink:'#ffffff',canvas:'#f5e4e0',floor:'#c8aaa4',danger:'#a51d36'},
 glass:{name:'Liquid Glass',bg:'#efefef',panel:'rgba(252,252,252,.82)',raised:'rgba(240,240,240,.82)',input:'rgba(255,255,255,.93)',text:'#262626',muted:'#555555',line:'#aaaaaa',accent:'#424242',ink:'#ffffff',canvas:'#e5e5e5',floor:'#c7c7c7',danger:'#a92745'},
 crayon:{name:'Crayon Box',bg:'#ffffff',panel:'#ffffff',raised:'#ffffff',input:'#ffffff',text:'#24232a',muted:'#57545e',line:'#cbc9d0',accent:'#5435b2',ink:'#ffffff',canvas:'#ffffff',floor:'#f2f2f2',danger:'#ae2547'}
};
export function setupStudioUI({onTheme,onAlign,onMode,onMobilePage=()=>{}}){
 const visualViewport=window.visualViewport;
 if(visualViewport){
   const updateDialogViewport=()=>{
     document.documentElement.style.setProperty('--modal-viewport-height',`${visualViewport.height}px`);
     document.documentElement.style.setProperty('--modal-viewport-top',`${visualViewport.offsetTop}px`);
   };
   visualViewport.addEventListener('resize',updateDialogViewport);
   visualViewport.addEventListener('scroll',updateDialogViewport);
   updateDialogViewport();
 }
 const $=id=>document.getElementById(id);let preferences={};try{preferences=JSON.parse(localStorage.getItem('formforge-ui')||'{}')}catch{}
 const save=()=>{try{localStorage.setItem('formforge-ui',JSON.stringify(preferences))}catch{}};
 const phone=window.matchMedia('(max-width:600px)');
 const library=$('shapeLibrary');
 function updateLibraryDisclosure(){library.open=phone.matches || !preferences.shapeLibraryCollapsed}
 library.addEventListener('toggle',()=>{
   if(phone.matches){if(!library.open)library.open=true;return}
   preferences.shapeLibraryCollapsed=!library.open;
   save();
 });
 phone.addEventListener('change',updateLibraryDisclosure);
 updateLibraryDisclosure();
 const compactMenu=window.matchMedia('(width < 1000px)');
 const more=$('morePanel');
 const mobileControls=[$('projectMenu'),$('openShare'),$('saveStatus')];
 const controlHomes=mobileControls.map(control=>{const anchor=document.createComment('toolbar-control');control.before(anchor);return anchor});
 function updateMobileControls(){
   more.classList.toggle('all-controls',phone.matches);
   mobileControls.forEach((control,index)=>{if(phone.matches)more.append(control);else controlHomes[index].after(control)});
   $('projectToggle').hidden=phone.matches;
   $('projectMenu').hidden=true;
   $('projectToggle').setAttribute('aria-expanded','false');
   updateMoreMenu();
 }
 phone.addEventListener('change',updateMobileControls);

 function updateMoreMenu(){
   if(more.hidePopover && more.matches(':popover-open'))more.hidePopover();
   more.toggleAttribute('popover',compactMenu.matches && !!more.showPopover);
   $('moreToggle').hidden=!compactMenu.matches || !more.showPopover;
 }
 compactMenu.addEventListener('change',updateMoreMenu);
 updateMobileControls();
 more.addEventListener('click',event=>{
   if(more.hidePopover && event.target.closest('button') && more.matches(':popover-open'))more.hidePopover();
 });
 const themeSelect=$('themeSelect');for(const [key,theme] of Object.entries(themes)){const option=document.createElement('option');option.value=key;option.textContent=theme.name;themeSelect.append(option)}
 function theme(key){if(!Object.hasOwn(themes,key))key='peach';const t=themes[key];for(const [name,value] of Object.entries(t))if(name!=='name')document.documentElement.style.setProperty('--'+name,value);document.documentElement.dataset.theme=key;themeSelect.value=key;document.querySelector('meta[name="theme-color"]').content=t.bg;onTheme(t);preferences.theme=key;save()}
 themeSelect.onchange=()=>theme(themeSelect.value);theme(preferences.theme);
 // The highlight tracks the pointer; a press creates a short elastic liquid lens.
 // Keep precision handles, docking controls and panel edge anchors stationary.
 const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
 function glassButton(event){
   if(document.documentElement.dataset.theme!=='glass'||reducedMotion.matches)return null;
   const button=event.target.closest('button');
   if(!button||button.disabled||button.closest('#unifiedHandles,#selectionTool'))return null;
   if(button.closest('#viewport')&&!button.closest('.viewbar'))return null;
   return button;
 }
 function glassPoint(button,event){
   const rect=button.getBoundingClientRect(),x=event.clientX-rect.left,y=event.clientY-rect.top;
   button.style.setProperty('--glass-x',`${Math.max(0,Math.min(100,x/Math.max(1,rect.width)*100))}%`);
   button.style.setProperty('--glass-y',`${Math.max(0,Math.min(100,y/Math.max(1,rect.height)*100))}%`);
   return {x,y};
 }
 document.addEventListener('pointermove',event=>{
   if(event.pointerType!=='mouse'&&event.pointerType!=='pen')return;
   const button=glassButton(event);if(button)glassPoint(button,event);
 },{passive:true});
 document.addEventListener('pointerdown',event=>{
   if(event.button!==0)return;
   const button=glassButton(event);if(!button)return;
   const {x,y}=glassPoint(button,event),drop=document.createElement('span');
   button.querySelector('.glass-drop')?.remove();
   drop.className='glass-drop';drop.setAttribute('aria-hidden','true');drop.style.left=`${x}px`;drop.style.top=`${y}px`;
   button.append(drop);drop.addEventListener('animationend',()=>drop.remove(),{once:true});setTimeout(()=>drop.remove(),900);
 },{passive:true});
 let mobilePage='canvas';
 const mobileTabs=[...document.querySelectorAll('[data-mobile-page]')];
 function selectMobilePage(page){mobilePage=page;updatePanels()}
 mobileTabs.forEach(button=>button.onclick=()=>selectMobilePage(button.dataset.mobilePage));
 $('measure').addEventListener('click',()=>{if(phone.matches&&mobilePage!=='canvas')selectMobilePage('canvas')});
 function browseShapes(){
   if(phone.matches)selectMobilePage('shapes');
   else if($('leftPanelToggle').getAttribute('aria-expanded')==='false')$('leftPanelToggle').click();
   $('shapeLibrary').open=true;
   $('shapes').querySelector('button')?.focus();
 }
 const sides=['left','right'];
 const keyFor=side=>(phone.matches?'phone-':'')+side+'Collapsed';
 function updatePanels(){
   document.body.dataset.mobilePage=phone.matches?mobilePage:'canvas';
   onMobilePage(phone.matches?mobilePage:'canvas');
   mobileTabs.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.mobilePage===mobilePage)));
   $('viewport').inert=phone.matches && mobilePage!=='canvas';
   for(const side of sides){
     const collapsed=phone.matches?mobilePage!==(side==='left'?'shapes':'inspector'):(preferences[keyFor(side)]??false);
     const button=$(side+'PanelToggle');
     document.querySelector('.layout').classList.toggle(side+'-collapsed',collapsed);
     button.textContent=side==='left'?(collapsed?'›':'‹'):(collapsed?'‹':'›');
     button.title=(collapsed?'Show ':'Hide ')+(side==='left'?'shape library':'object inspector');
     button.setAttribute('aria-label',button.title);
     button.setAttribute('aria-expanded',String(!collapsed));
   }
 }
 for(const side of sides){
   const button=$(side+'PanelToggle');
   button.onclick=()=>{
     if(phone.matches){selectMobilePage(mobilePage===(side==='left'?'shapes':'inspector')?'canvas':side==='left'?'shapes':'inspector');return}
     const closing=button.getAttribute('aria-expanded')==='true';
     preferences[keyFor(side)]=closing;
     if(phone.matches && !closing)preferences[keyFor(side==='left'?'right':'left')]=true;
     updatePanels();
     save();
   };
 }
 phone.addEventListener('change',updatePanels);
 updatePanels();
 const short={x:['Left','Center X','Right'],y:['Front','Center Y','Back'],z:['Bottom','Center Z','Top']};
 $('alignment').innerHTML='<svg class="align-cube" viewBox="0 0 260 220" aria-label="Alignment cube synchronized with camera"><g class="cube-faces"></g><g class="cube-rails"></g></svg><p class="hint align-view-note">Matches your camera view</p>';
 const svg=$('alignment').querySelector('svg');const rails={x:[0,1,2],y:[0,1,2],z:[0,1,2]},dots={},axisLines={},axisTexts={};
 const node=(tag,attrs={})=>{const n=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n};
 const activate=(axis,index)=>{onAlign(axis,index);$('alignmentFeedback').textContent='Aligned '+short[axis][index]+' on world '+axis.toUpperCase()+'.'};
 for(const [axis,points] of Object.entries(rails)){axisLines[axis]=node('path',{class:'rail axis-'+axis});axisTexts[axis]=node('text',{class:'axis-label axis-'+axis});axisTexts[axis].textContent=axis.toUpperCase();svg.querySelector('.cube-rails').append(axisLines[axis],axisTexts[axis]);dots[axis]=[];points.forEach((_,index)=>{const x=0,y=0;const dot=document.createElementNS('http://www.w3.org/2000/svg','circle');dot.setAttribute('cx',x);dot.setAttribute('cy',y);dot.setAttribute('r',7);dot.setAttribute('tabindex','0');dot.setAttribute('role','button');dot.setAttribute('aria-label','Align '+short[axis][index]);dot.classList.add('align-dot','axis-'+axis);const title=document.createElementNS('http://www.w3.org/2000/svg','title');title.textContent=short[axis][index]+' · world '+axis.toUpperCase();dot.append(title);dot.onclick=()=>{if(dot.getAttribute('aria-disabled')!=='true')activate(axis,index)};dot.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();dot.onclick()}};dots[axis].push(dot);svg.querySelector('.cube-rails').append(dot);});}
 document.querySelectorAll('#selectionModes button').forEach(button=>button.onclick=()=>onMode(button.dataset.mode));
 let lastOrientation='';
 return {browseShapes,updateAlignment(quaternion){const key=quaternion.toArray().map(v=>v.toFixed(5)).join(',');if(key===lastOrientation)return;lastOrientation=key;const view=alignmentView(quaternion),group=svg.querySelector('.cube-faces');group.replaceChildren();for(const face of view.faces){const polygon=node('polygon',{points:face.points.map(p=>p.x+','+p.y).join(' '),class:'cube-face axis-'+face.axis});const center=face.points.reduce((sum,p)=>({x:sum.x+p.x/4,y:sum.y+p.y/4}),{x:0,y:0});const label=node('text',{x:center.x,y:center.y+3,class:'face-label'});label.textContent=face.name;group.append(polygon,label)}const endOn=[];for(const rail of view.rails){const {axis,points}=rail;axisLines[axis].setAttribute('d','M'+points[0].x+' '+points[0].y+'L'+points[2].x+' '+points[2].y);axisLines[axis].style.display=rail.endOn?'none':'';axisTexts[axis].style.display=rail.endOn?'none':'';axisTexts[axis].setAttribute('x',points[2].x+9);axisTexts[axis].setAttribute('y',points[2].y-8);dots[axis].forEach((dot,index)=>{dot.setAttribute('cx',points[index].x);dot.setAttribute('cy',points[index].y);dot.style.display=rail.endOn?'none':''});if(rail.endOn)endOn.push(axis.toUpperCase())}svg.nextElementSibling.textContent=endOn.length?endOn.join('/')+' points into the screen · orbit to reveal its alignment dots.':'Matches your camera view · orbit to see other faces.'},setMode(mode){for(const button of document.querySelectorAll('#selectionModes button')){button.classList.toggle('active',button.dataset.mode===mode);button.setAttribute('aria-pressed',String(button.dataset.mode===mode))}},selection(count,primary){
   const ready=count>=2 && Boolean(primary);
   for(const dot of $('alignment').querySelectorAll('.align-dot')){
     dot.setAttribute('aria-disabled',String(!ready));
     dot.setAttribute('tabindex',ready?'0':'-1');
   }
   $('alignmentFeedback').textContent=count<2?'Select two or more shapes to align their edges or centers.':
     primary?'Choose a dot to align the other shapes to '+primary.userData.name+'.':
     'Choose a primary object above or click a selected shape. It will stay in place.';
 }};
}
