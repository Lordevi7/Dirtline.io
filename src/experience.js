import { normalizeEndurance } from './endurance.js';
export const LIGHTING_THEMES = [
  { id: 'workshop', name: 'Workshop', key: '#fff7ea', fill: '#c7e7f5', accent: '#91d9eb' },
  { id: 'ice', name: 'Ice blue', key: '#c9e6ff', fill: '#5c9cff', accent: '#50cfff' },
  { id: 'sunset', name: 'Sunset amber', key: '#ffd0a0', fill: '#ff8052', accent: '#ffba5d' },
  { id: 'neon', name: 'Night violet', key: '#e9d6ff', fill: '#985cff', accent: '#bc80ff' },
];
export const GARAGE_BANNERS = [{id:'factory',name:'Factory wall'}, {id:'team',name:'Your team banner'}, {id:'checker',name:'Checkered race banner'}, {id:'champion',name:'Champion banner (earn a trophy)'}];
export const GARAGE_DECOR = [{id:'none',name:'Workshop essentials'}, {id:'race-day',name:'Race day / flags and tyre stacks'}, {id:'lounge',name:'Drivers lounge / seats and greenery'}];
export const DEFAULT_GARAGE_STYLE = Object.freeze({ lighting:'workshop', brightness:100, banner:'factory', decor:'none', trophies:true });
export function normalizeGarageStyle(raw) {
  return {lighting:LIGHTING_THEMES.some(t=>t.id===raw?.lighting)?raw.lighting:'workshop',
    brightness:Number.isFinite(raw?.brightness)?Math.max(60,Math.min(140,Math.round(raw.brightness))):100,
    banner:GARAGE_BANNERS.some(t=>t.id===raw?.banner)?raw.banner:'factory',decor:GARAGE_DECOR.some(t=>t.id===raw?.decor)?raw.decor:'none',trophies:typeof raw?.trophies==='boolean'?raw.trophies:true};
}
export function normalizeExperience(raw) {
  return {garageStyle:normalizeGarageStyle(raw?.garageStyle),enduranceRecords:normalizeEndurance(raw?.enduranceRecords),garageTrophies:[...new Set((Array.isArray(raw?.garageTrophies)?raw.garageTrophies:[]).filter(id=>typeof id==='string'&&/^(season-[1-6]|ridge-6|flood-9|coast-12)$/.test(id)))]};
}
export function garageAwards(profile, events) {
  const awards=[];
  for(let season=1;season<=6;season++){
    const rounds=events.map((event,index)=>({event,index})).filter(({event})=>event.season===season);
    if(profile.garageTrophies?.includes('season-'+season)||profile.claimedMilestones.includes('season-'+season)||rounds.length===10&&rounds.every(({event,index})=>profile.records[index]?.rank<=event.goal))awards.push({id:'season-'+season,name:'SEASON '+season,color:'#e6c86b'});
  }
  for(const [id,record] of Object.entries(profile.enduranceRecords))if(record.wins>0||profile.garageTrophies?.includes(id))awards.push({id,name:id==='ridge-6'?'RIDGE ENDURO':id==='flood-9'?'FLOODPLAIN 9':'COAST MARATHON',color:'#b9d9e8'});
  return awards;
}
export function setGarageStyle(profile, patch, events) {
  if(!patch||typeof patch!=='object'||Array.isArray(patch))return false;
  const keys=Object.keys(patch);if(!keys.length||keys.some(key=>!Object.hasOwn(DEFAULT_GARAGE_STYLE,key)))return false;
  if(Object.hasOwn(patch,'lighting')&&!LIGHTING_THEMES.some(t=>t.id===patch.lighting)||Object.hasOwn(patch,'banner')&&!GARAGE_BANNERS.some(t=>t.id===patch.banner)||Object.hasOwn(patch,'decor')&&!GARAGE_DECOR.some(t=>t.id===patch.decor)||Object.hasOwn(patch,'trophies')&&typeof patch.trophies!=='boolean'||Object.hasOwn(patch,'brightness')&&(!Number.isFinite(patch.brightness)||patch.brightness<60||patch.brightness>140))return false;
  if(patch.banner==='champion'&&!garageAwards(profile,events).length)return false;
  profile.garageStyle=normalizeGarageStyle({...profile.garageStyle,...patch});return true;
}
