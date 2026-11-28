/* littleCAD caches only its own application shell and public app assets. */
const CACHE='formforge-pwa-__CACHE_VERSION__';
const PREFIX='formforge-pwa-';
const ROOT=new URL('./',self.registration.scope).href;
const ASSETS=['manifest.webmanifest','icons/icon-192.png','icons/icon-512.png','icons/maskable-512.png','icons/apple-touch-icon.png','icons/favicon.svg'].map(path=>new URL(path,ROOT).href);
const SHELL_MARKER='<meta name="application-name" content="littleCAD">';
async function isShell(response){return response.ok&&!response.redirected&&(response.headers.get('content-type')||'').includes('text/html')&&(await response.clone().text()).includes(SHELL_MARKER)}
async function isAsset(response,url){
 if(!response.ok||response.redirected)return false;
 if(url.endsWith('.webmanifest')){try{return (await response.clone().json()).short_name==='littleCAD'}catch{return false}}
 return (response.headers.get('content-type')||'').startsWith('image/');
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
 try{
  const cache=await caches.open(CACHE),shell=await fetch(ROOT,{cache:'reload',credentials:'same-origin'});
  if(!await isShell(shell))throw Error('The design app must load successfully online before offline setup.');
  await cache.put(ROOT,shell);
  for(const url of ASSETS){const response=await fetch(url,{cache:'reload',credentials:'same-origin'});if(!await isAsset(response,url))throw Error('An app asset is not available yet.');await cache.put(url,response)}
  await self.skipWaiting();
 }catch(error){await caches.delete(CACHE);throw error}
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith(PREFIX)&&key!==CACHE)await caches.delete(key);
 await self.clients.claim();
})()));
async function navigate(request){
 try{
  // Installation owns the versioned offline copy. Stream online navigations
  // directly, including sign-in responses, without waiting on storage.
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),4000);
  try{return await fetch(request,{signal:controller.signal})}
  finally{clearTimeout(timer)}
 }catch(error){const cache=await caches.open(CACHE),shell=await cache.match(ROOT);if(shell)return shell;return new Response('littleCAD needs one successful online visit before it can open offline.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}})}
}
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==new URL(ROOT).origin)return;
 const rootPath=new URL(ROOT).pathname;
 if(request.mode==='navigate'&&(url.pathname===rootPath||url.pathname===rootPath+'index.html')){event.respondWith(navigate(request));return}
 const assetUrl=url.origin+url.pathname;
 if(ASSETS.includes(assetUrl))event.respondWith((async()=>{const cache=await caches.open(CACHE);return await cache.match(assetUrl)||fetch(request)})());
});
self.addEventListener('message',event=>{
 if(event.data?.type!=='FORMFORGE_OFFLINE_STATUS'||!event.ports?.[0])return;
 const reply=(async()=>{const cache=await caches.open(CACHE);event.ports[0].postMessage({type:'FORMFORGE_OFFLINE_STATUS',ready:!!await cache.match(ROOT),version:CACHE})})();
 event.waitUntil(reply);
});
