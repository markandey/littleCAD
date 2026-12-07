const esbuild=require('esbuild'),fs=require('fs'),path=require('path'),crypto=require('crypto');

const bundleOptions={
 bundle:true,platform:'browser',target:'es2022',loader:{'.wasm':'binary','.woff':'binary'},
 external:['node:*'],minify:true,format:'iife',write:false,legalComments:'inline',
};
function buildAsset(name,entry,defines={}){
 const bytes=esbuild.buildSync({...bundleOptions,entryPoints:[entry],define:{'import.meta.url':'"formforge-embedded"',...defines}}).outputFiles[0].contents;
 const hash=crypto.createHash('sha256').update(bytes).digest('hex').slice(0,16);
 const filename=name+'-'+hash+'.js';
 fs.writeFileSync(path.join('dist',filename),bytes);
 return filename;
}

fs.mkdirSync('dist',{recursive:true});
for(const file of fs.readdirSync('dist')){
 if(/^(app|image-worker)-[a-f0-9]{16}\.js$/.test(file))fs.unlinkSync(path.join('dist',file));
}
const imageWorker=buildAsset('image-worker','src/image-worker.mjs');
const app=buildAsset('app','src/app.js',{__IMAGE_WORKER_PATH__:JSON.stringify('./'+imageWorker)});
fs.writeFileSync('dist/index.html',fs.readFileSync('template.html','utf8').replace('__APP_FILE__',app));

const licenses=["three","three-bvh-csg","three-mesh-bvh","manifold-3d","opentype.js","@fontsource/roboto"].map(p=>fs.readFileSync("node_modules/"+p+"/LICENSE","utf8")).join("\n\n");fs.appendFileSync("dist/index.html","\n<!-- Third party licenses\n"+licenses.replace(/--/g,"—")+"\n-->");

// Version the complete shell and PWA assets together for atomic offline updates.
function copyPublic(directory,target){fs.mkdirSync(target,{recursive:true});for(const name of fs.readdirSync(directory)){if(name==='sw-template.js')continue;const source=path.join(directory,name),destination=path.join(target,name);if(fs.statSync(source).isDirectory())copyPublic(source,destination);else fs.copyFileSync(source,destination)}}
copyPublic('public','dist');
const hash=crypto.createHash('sha256');hash.update(fs.readFileSync('dist/index.html'));hash.update(fs.readFileSync('public/sw-template.js'));
function hashAssets(directory){for(const name of fs.readdirSync(directory).sort()){const file=path.join(directory,name);if(fs.statSync(file).isDirectory())hashAssets(file);else if(name!=='sw.js'&&name!=='index.html')hash.update(fs.readFileSync(file))}}
hashAssets('dist');fs.writeFileSync('dist/sw.js',fs.readFileSync('public/sw-template.js','utf8').replace('__APP_FILE__',app).replace('__IMAGE_WORKER_FILE__',imageWorker).replace('__CACHE_VERSION__',hash.digest('hex').slice(0,16)));
