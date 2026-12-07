/* littleCAD caches only its own application shell and public app assets. */
const CACHE='formforge-pwa-__CACHE_VERSION__';
const PREFIX='formforge-pwa-';
const ROOT=new URL('./',self.registration.scope).href;
const APP='__APP_FILE__';
const ASSETS=[APP,'__IMAGE_WORKER_FILE__','manifest.webmanifest','icons/icon-192.png','icons/icon-512.png','icons/maskable-512.png','icons/apple-touch-icon.png','icons/favicon.svg'].map(path=>new URL(path,ROOT).href);
const SHELL_MARKER='<meta name="application-name" content="littleCAD">';
async function isShell(response){return response.ok&&!response.redirected&&(response.headers.get('content-type')||'').includes('text/html')&&hasAppScript(await response.clone().text())}
function hasAppScript(html){return html.includes(SHELL_MARKER)&&html.includes('src="./'+APP+'"')}
async function isAsset(response,url){
 if(!response.ok||response.redirected)return false;
 if(url.endsWith('.webmanifest')){try{return (await response.clone().json()).short_name==='littleCAD'}catch{return false}}
 const type=response.headers.get('content-type')||'';
 return url.endsWith('.js')?/^(?:text|application)\/(?:java|ecma)script\b/i.test(type):type.startsWith('image/');
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
 try{
  const cache=await caches.open(CACHE),shell=await fetch(ROOT,{cache:'reload',credentials:'same-origin'});
  if(!await isShell(shell))throw Error('The design app must load successfully online before offline setup.');
  await cache.put(ROOT,shell);
  await Promise.allSettled(ASSETS.map(async url=>{
   const response=await fetch(url,{cache:'reload',credentials:'same-origin'});
   if(!await isAsset(response,url))throw Error('An app asset is not available yet.');
   await cache.put(url,response);
  })).then(results=>{
   const failed=results.find(result=>result.status==='rejected');
   if(failed)throw failed.reason;
  });
  await self.skipWaiting();
 }catch(error){await caches.delete(CACHE);throw error}
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith(PREFIX)&&key!==CACHE)await caches.delete(key);
 await self.clients.claim();
})()));
async function navigate(request){
 const controller=new AbortController();
 let timer;
 try{
  const deadline=new Promise((_,reject)=>{
   timer=setTimeout(()=>{
    controller.abort();
    reject(Error('The app shell did not finish downloading.'));
   },4000);
  });
  const online=(async()=>{
   const response=await fetch(request,{signal:controller.signal});
   // A successful response can send headers and then stall mid-download.
   if(response.ok&&!response.redirected&&(response.headers.get('content-type')||'').includes('text/html')){
    await response.clone().arrayBuffer();
   }
   return response;
  })();
  return await Promise.race([online,deadline]);
 }catch(error){
  const cache=await caches.open(CACHE),shell=await cache.match(ROOT);
  if(shell)return shell;
  return new Response('littleCAD needs one successful online visit before it can open offline.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
 }finally{clearTimeout(timer)}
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
