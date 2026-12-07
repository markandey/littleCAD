import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
import {imageDefaults} from './src/image-geometry.mjs';
const origin='https://formforge.test/littleCAD/',source=fs.readFileSync('dist/sw.js','utf8');
const html=fs.readFileSync('dist/index.html','utf8');
const appFile=html.match(/src="\.\/(app-[a-f0-9]{16}\.js)"/)[1];
const workerFile=source.match(/'(image-worker-[a-f0-9]{16}\.js)'/)[1];
class Storage{constructor(){this.data=new Map()}async open(name){if(!this.data.has(name))this.data.set(name,new Map());const store=this.data.get(name);return{put:async(key,response)=>store.set(String(key),response.clone()),match:async key=>store.get(String(key))?.clone()}}async delete(name){return this.data.delete(name)}async keys(){return [...this.data.keys()]}}
function worker(storage,server){const handlers={},state={skipped:false,claimed:false};const self={registration:{scope:origin},clients:{claim:async()=>state.claimed=true},skipWaiting:async()=>state.skipped=true,addEventListener:(type,fn)=>handlers[type]=fn};const fetch=async(request,options)=>{if(server.offline)throw Error('offline');if(server.stream)return server.stream(options.signal);const url=typeof request==='string'?request:request.url;const name=new URL(url).pathname.slice(new URL(origin).pathname.length);if(server.fail===name)return new Response('missing',{status:404});if(name===''||name==='index.html'){return new Response(server.login?'<html>Sign in required</html>':server.shell??html,{headers:{'Content-Type':'text/html'}})}const file='dist/'+name;const type=name.endsWith('.js')?(server.badScript?'text/html':'text/javascript'):name.endsWith('.webmanifest')?'application/manifest+json':name.endsWith('.svg')?'image/svg+xml':'image/png';return new Response(fs.readFileSync(file),{headers:{'Content-Type':type}})};vm.runInNewContext(source,{self,caches:storage,fetch,URL,Response,AbortController,setTimeout:(fn,ms)=>setTimeout(fn,server.timeout??ms),clearTimeout});return{...state,state,async emit(type,request){const waits=[];let response;const event={request,waitUntil:p=>waits.push(p),respondWith:p=>response=p};handlers[type](event);await Promise.all(waits);return response?await response:undefined},async status(){const waits=[];let result;handlers.message({data:{type:'FORMFORGE_OFFLINE_STATUS'},ports:[{postMessage:value=>result=value}],waitUntil:p=>waits.push(p)});await Promise.all(waits);return result}}}
const storage=new Storage(),server={offline:false,login:false};await storage.open('another-app-cache');await storage.open('formforge-pwa-old-version');const app=worker(storage,server);await app.emit('install');assert.equal(app.state.skipped,true);await app.emit('activate');assert.equal(app.state.claimed,true);assert.ok((await storage.keys()).includes('another-app-cache'));assert.ok(!(await storage.keys()).includes('formforge-pwa-old-version'));assert.equal((await app.status()).ready,true);
server.offline=true;const navigate=url=>({url,method:'GET',mode:'navigate'});let response=await app.emit('fetch',navigate(origin));assert.equal(response.status,200);assert.ok((await response.text()).includes('<meta name="application-name" content="littleCAD">'));response=await app.emit('fetch',navigate(origin+'index.html'));assert.equal(response.status,200);response=await app.emit('fetch',{url:origin+'icons/icon-192.png',method:'GET',mode:'same-origin'});assert.equal(response.headers.get('content-type'),'image/png');
server.offline=false;server.login=true;response=await app.emit('fetch',navigate(origin));assert.ok((await response.text()).includes('Sign in required'));server.offline=true;response=await app.emit('fetch',navigate(origin));assert.ok((await response.text()).includes('Parametric makers'));assert.equal(await app.emit('fetch',navigate(origin+'signin-with-chatgpt')),undefined);assert.equal(await app.emit('fetch',{url:'https://other.test/',method:'GET',mode:'navigate'}),undefined);assert.equal(await app.emit('fetch',{url:origin,method:'POST',mode:'same-origin'}),undefined);
const badStorage=new Storage();await badStorage.open('formforge-pwa-still-valid');const bad=worker(badStorage,{fail:'icons/icon-512.png'});await assert.rejects(()=>bad.emit('install'));assert.deepEqual(await badStorage.keys(),['formforge-pwa-still-valid']);assert.equal(bad.state.skipped,false);
const locked=worker(new Storage(),{login:true});await assert.rejects(()=>locked.emit('install'));assert.equal(locked.state.skipped,false);
// Both hashed scripts are available offline at the repository subpath.
for(const filename of [appFile,workerFile]){
 const script=await app.emit('fetch',{url:origin+filename,method:'GET',mode:'same-origin'});
 assert.equal(script.headers.get('content-type'),'text/javascript');
 assert.deepEqual(Buffer.from(await script.arrayBuffer()),fs.readFileSync('dist/'+filename));
}
const stale=worker(new Storage(),{shell:html.replace(appFile,'app-0000000000000000.js')});
await assert.rejects(()=>stale.emit('install'));
const wrongType=worker(new Storage(),{badScript:true});
await assert.rejects(()=>wrongType.emit('install'));

// Headers and an initial HTML chunk arrive, then the server stops sending data.
let cancelled=false;
const streaming=worker(storage,{timeout:20,stream:signal=>new Response(new ReadableStream({
 start(controller){
  controller.enqueue(new TextEncoder().encode('<html>Partial response'));
  signal.addEventListener('abort',()=>{cancelled=true;controller.error(signal.reason)},{once:true});
 },
}),{headers:{'Content-Type':'text/html'}})});
response=await streaming.emit('fetch',navigate(origin));
assert.equal(await response.text(),html);
assert.equal(cancelled,true);
assert.ok(html.length<200_000);
assert.ok(html.includes('id="retryStartup"'));
// Check the shipped worker on engines that predate Uint8Array.fromBase64.
let reply;
const workerScope=vm.createContext({
 WebAssembly,URL,TextEncoder,TextDecoder,performance,console,setTimeout,clearTimeout,
 WorkerGlobalScope:class{},location:{href:origin+workerFile},postMessage:message=>{reply=message},
});
vm.runInContext('self=globalThis; Uint8Array.fromBase64=undefined;',workerScope);
vm.runInContext(fs.readFileSync('dist/'+workerFile,'utf8'),workerScope);
const pixels=Array.from({length:144},(_,i)=>{const shade=(i%12)*23;return [shade,shade,shade,255]}).flat();
const rgba=vm.runInContext('Uint8ClampedArray',workerScope).from(pixels);
for(const mode of ['standard','hilbert','lithophane','relief','halftone','pixel']){
 await workerScope.onmessage({data:{id:mode,image:{width:12,height:12,rgba},params:{...imageDefaults,mode,base:1.2}}});
 assert.equal(reply.id,mode);
 assert.ok(reply.result?.stats.volume>0,reply.error);
}
const manifest=JSON.parse(fs.readFileSync('dist/manifest.webmanifest'));assert.equal(manifest.display,'standalone');assert.equal(manifest.start_url,'./');assert.equal(manifest.scope,'./');for(const icon of manifest.icons){const data=fs.readFileSync('dist/'+icon.src);const size=Number(icon.sizes.split('x')[0]);assert.equal(data.readUInt32BE(16),size);assert.equal(data.readUInt32BE(20),size)}assert.ok(manifest.icons.some(i=>i.purpose==='maskable'));assert.ok(!html.includes('Download offline app'));assert.ok(!html.includes('id="offline"'));assert.ok(html.includes('rel="manifest"'));assert.ok(html.includes('id="offlineNote"'));
console.log('PWA checks passed: stalled HTML recovery, subpath scripts, older-browser image worker, successful offline shell/assets, offline index navigation, readiness, private sign-in rejection, atomic failed installs, scoped cleanup, manifest/icons, and no offline download button.');
