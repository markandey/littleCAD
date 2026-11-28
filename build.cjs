const esbuild=require('esbuild'),fs=require('fs');
const imageWorker=esbuild.buildSync({entryPoints:['src/image-worker.mjs'],bundle:true,platform:'browser',loader:{'.wasm':'binary'},external:['node:*'],define:{'import.meta.url':'"formforge-embedded"'},minify:true,format:'iife',write:false,legalComments:'inline'}).outputFiles[0].text;
esbuild.buildSync({entryPoints:['src/app.js'],bundle:true,platform:'browser',loader:{'.wasm':'binary','.woff':'binary'},external:['node:*'],define:{'import.meta.url':'"formforge-embedded"','__IMAGE_WORKER_SOURCE__':JSON.stringify(imageWorker)},minify:true,format:'iife',outfile:'dist/app.js',legalComments:'inline'});const js=fs.readFileSync('dist/app.js','utf8').replace(/<\/script/gi,'<\\/script');fs.writeFileSync('dist/index.html',fs.readFileSync('template.html','utf8').replace('/*APP*/',()=>js));fs.unlinkSync('dist/app.js');

const licenses=["three","three-bvh-csg","three-mesh-bvh","manifold-3d","opentype.js","@fontsource/roboto"].map(p=>fs.readFileSync("node_modules/"+p+"/LICENSE","utf8")).join("\n\n");fs.appendFileSync("dist/index.html","\n<!-- Third party licenses\n"+licenses.replace(/--/g,"—")+"\n-->");

// Version the complete shell and PWA assets together for atomic offline updates.
const path=require('path'),crypto=require('crypto');
function copyPublic(directory,target){fs.mkdirSync(target,{recursive:true});for(const name of fs.readdirSync(directory)){if(name==='sw-template.js')continue;const source=path.join(directory,name),destination=path.join(target,name);if(fs.statSync(source).isDirectory())copyPublic(source,destination);else fs.copyFileSync(source,destination)}}
copyPublic('public','dist');
const hash=crypto.createHash('sha256');hash.update(fs.readFileSync('dist/index.html'));hash.update(fs.readFileSync('public/sw-template.js'));
function hashAssets(directory){for(const name of fs.readdirSync(directory).sort()){const file=path.join(directory,name);if(fs.statSync(file).isDirectory())hashAssets(file);else if(name!=='sw.js'&&name!=='index.html')hash.update(fs.readFileSync(file))}}
hashAssets('dist');fs.writeFileSync('dist/sw.js',fs.readFileSync('public/sw-template.js','utf8').replace('__CACHE_VERSION__',hash.digest('hex').slice(0,16)));
