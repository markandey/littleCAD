export function setupPWA(){
 const note=document.getElementById('offlineNote');let ready=false,registration;
 const render=()=>{
   note.textContent=ready
     ? (navigator.onLine?'Works locally and offline.':'You’re offline.')+' Your designs stay on this device.'
     : 'Works locally. Open once online to enable offline access.';
 };

 render();
 if(!('serviceWorker' in navigator)||!window.isSecureContext){note.textContent='Works locally. Offline access needs HTTPS and a supported browser.';return}
 const check=async()=>{const active=registration?.active||navigator.serviceWorker.controller;if(!active)return;const channel=new MessageChannel();const timeout=setTimeout(()=>{channel.port1.close()},5000);channel.port1.onmessage=event=>{clearTimeout(timeout);channel.port1.close();if(event.data?.type==='FORMFORGE_OFFLINE_STATUS'){ready=event.data.ready;render()}};active.postMessage({type:'FORMFORGE_OFFLINE_STATUS'},[channel.port2])};
 const register=async()=>{try{registration=await navigator.serviceWorker.register(new URL('./sw.js',document.baseURI),{scope:new URL('./',document.baseURI).pathname,updateViaCache:'none'});await navigator.serviceWorker.ready;await check()}catch{note.textContent='Works locally. Connect once to finish offline setup.'}};
 if(document.readyState==='complete')register();else window.addEventListener('load',register,{once:true});
 navigator.serviceWorker.addEventListener('controllerchange',check);
 window.addEventListener('online',()=>{render();if(registration)registration.update().then(check).catch(()=>{});else register()});
 window.addEventListener('offline',render);
}
