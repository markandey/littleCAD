// Two reviewed, disjoint banks keep every pairing a readable project name.
export const firstWords=Object.freeze(['Rocket','Orbit','Lunar','Solar','Cosmic','Nova','Comet','Meteor','Stellar','Aurora','Sky','Cloud','River','Ocean','Forest','Cedar','Maple','Willow','Aspen','Coral','Copper','Silver','Amber','Jade','Quartz']);
export const lastWords=Object.freeze(['Box','Cup','Tray','Holder','Stand','Case','Frame','Mount','Bracket','Clip','Hook','Shelf','Rack','Base','Panel','Tile','Ring','Cap','Cover','Vase','Planter','Organizer','Pendant','Coaster','Token']);
export const nameWords=Object.freeze([...firstWords,...lastWords]);
const ordinals=['First','Second','Third','Fourth','Fifth','Sixth','Seventh','Eighth','Ninth','Tenth','Eleventh','Twelfth','Thirteenth','Fourteenth','Fifteenth','Sixteenth','Seventeenth','Eighteenth','Nineteenth','Twentieth'];
export const cleanTitle=value=>String(value??'').normalize('NFKC').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,80);
export const titleKey=value=>cleanTitle(value).toLocaleLowerCase('en-US');
export function ordinal(index){if(index<=20)return ordinals[index-1];const tail=index%100;return index+(tail>=11&&tail<=13?'th':index%10===1?'st':index%10===2?'nd':index%10===3?'rd':'th')}
export function uniqueTitle(requested,taken=[]){const title=cleanTitle(requested)||'Rocket Box',keys=new Set(taken.map(titleKey));if(!keys.has(titleKey(title)))return title;const prefix=new RegExp('^(?:'+ordinals.join('|')+'|[0-9]+(?:st|nd|rd|th))\\s+','i');const base=title.replace(prefix,'');let i=1;while(keys.has(titleKey(ordinal(i)+' '+base)))i++;return ordinal(i)+' '+base}
export function generateProjectName(taken=[],random=()=>{const value=new Uint32Array(1);globalThis.crypto.getRandomValues(value);return value[0]/4294967296}){const a=firstWords[Math.min(24,Math.floor(random()*25))],b=lastWords[Math.min(24,Math.floor(random()*25))];return uniqueTitle(a+' '+b,taken)}
