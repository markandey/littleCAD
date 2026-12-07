import assert from 'node:assert/strict';
import {indexedDB} from 'fake-indexeddb';
import {ProjectRepository} from './src/project-store.mjs';
import {printerPresets} from './src/printer-presets.mjs';
import {normalizeSettings} from './src/workspace.mjs';
const repository=new ProjectRepository(indexedDB,'trash-test');
const data={version:1,title:'Rocket Box',objects:[]};
const original=await repository.save({id:'one',data});
await repository.setDeleted('one');assert.equal((await repository.list()).length,0);assert.equal((await repository.list({deleted:true})).length,1);assert.equal(await repository.activeId(),null);
await assert.rejects(repository.save({id:'one',data,expectedRevision:original.revision}),/Trash/);
const next=await repository.save({id:'two',data});assert.equal(next.title,'First Rocket Box');
await repository.setDeleted('one',false);assert.equal((await repository.list()).length,2);assert.equal((await repository.get('one')).data.title,'Rocket Box');assert.equal((await repository.list({deleted:true})).length,0);
assert.equal(printerPresets.length,20);assert.equal(new Set(printerPresets.map(p=>p.id)).size,20);
for(const preset of printerPresets){assert.ok(preset.heightMm>0);assert.match(preset.source,/^https:/);const settings=normalizeSettings({printerId:preset.id,widthMm:preset.widthMm,depthMm:preset.depthMm});assert.equal(settings.buildHeightMm,preset.heightMm)}
assert.equal(normalizeSettings({printerId:'bambu-p1p',widthMm:300}).printerId,'');
console.log('Trash/restore, stale-tab resurrection prevention, reserved duplicate titles and all 20 printer settings passed.');

const {dimensionScale,minDimensionMm,maxDimensionMm}=await import('./src/inspector-dimensions.mjs');
const part={x:20,y:40,z:80};
for(const invalid of [-5,0,NaN,Infinity,1e9,minDimensionMm/2])assert.equal(dimensionScale(part,'x',invalid,false),null);
assert.equal(dimensionScale(part,'x',84.435,false),84.435/20);
assert.equal(dimensionScale(part,'x',maxDimensionMm,false),500);
assert.equal(dimensionScale(part,'x',maxDimensionMm,true),null);
assert.equal(dimensionScale({...part,x:0},'x',20,false),null);
assert.equal(dimensionScale(part,'x',minDimensionMm,true),minDimensionMm/20);
assert.equal(dimensionScale(part,'z',minDimensionMm,true),null);
console.log('Dimension boundaries and locked proportions passed.');
