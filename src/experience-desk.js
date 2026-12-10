import { ENDURANCE_EVENTS } from './endurance.js';
import { EVENTS, formatCredits, ownsTyre, TYRE_COMPOUNDS } from './profile.js';
import { DEFAULT_GARAGE_STYLE, GARAGE_BANNERS, GARAGE_DECOR, garageAwards, LIGHTING_THEMES } from './experience.js';
import { element, formatTime } from './hud.js';
import { COURSES } from './courses.js';
import { setCircuitPhoto } from './race-photos.js';
export function createExperienceDesk(actions){
  const garage=element('garage-style-dialog'),status=element('garage-style-status');let profile;
  for(const node of document.querySelectorAll('[data-open-workshop]'))node.addEventListener('click',()=>garage.showModal());
  garage.querySelector('[data-experience-close]').addEventListener('click',()=>garage.close());
  const compounds=element('endurance-compound');compounds.addEventListener('change',()=>actions.tyre(compounds.value));
  const controls=[['lighting','garage-lighting',LIGHTING_THEMES],['banner','garage-banner',GARAGE_BANNERS],['decor','garage-decor',GARAGE_DECOR]].map(([key,id,items])=>{
    const select=element(id);select.replaceChildren(...items.map(item=>new Option(item.name,item.id)));select.addEventListener('change',()=>{if(actions.garageStyle({[key]:select.value}))status.textContent='Workshop updated.';});return{key,select};
  });
  element('garage-brightness').addEventListener('input',event=>actions.garageStyle({brightness:Number(event.target.value)}));
  element('garage-trophies').addEventListener('change',event=>actions.garageStyle({trophies:event.target.checked}));
  element('garage-style-reset').addEventListener('click',()=>{if(actions.garageStyle({...DEFAULT_GARAGE_STYLE}))status.textContent='Factory workshop restored. Your trophies remain unlocked.';});
  element('garage-inspect').addEventListener('click',()=>{garage.close();actions.inspectGarage(true);element('garage-inspect-exit').focus({preventScroll:true});});
  element('garage-inspect-exit').addEventListener('click',()=>actions.inspectGarage(false));
  window.addEventListener('keydown',event=>{if(event.code==='Escape'&&document.body.classList.contains('garage-inspecting'))actions.inspectGarage(false);});
  const cards=ENDURANCE_EVENTS.map(event=>{
    const card=document.createElement('article');card.className='driver-card endurance-card';card.dataset.endurance=event.id;
    const heading=document.createElement('h3');heading.textContent=event.name;
    const detail=document.createElement('p');detail.textContent=event.detail;
    const spec=document.createElement('strong');spec.textContent=event.laps+' LAPS / '+Math.round(event.wearPerLap*100)+'% BASE WEAR PER LAP';
    const course=document.createElement('span');course.className='endurance-course';course.textContent=COURSES[event.course].name.toUpperCase();
    setCircuitPhoto(card, COURSES[event.course].seed);
    const meta=document.createElement('small');
    const purse=document.createElement('span');purse.textContent='FINISH PURSE '+formatCredits(event.purse)+' + POSITION BONUS';
    const record=document.createElement('span');meta.append(purse,record);
    const button=document.createElement('button');button.type='button';button.textContent='ENTER / '+event.laps+' LAPS';button.addEventListener('click',()=>actions.endurance(event.id));
    card.append(course,heading,detail,spec,meta,button);element('endurance-cards').append(card);return{event,record};
  });
  return{update(next,saved=true){
    profile=next;const available=Object.keys(TYRE_COMPOUNDS).filter(id=>ownsTyre(profile,id));
    compounds.replaceChildren(...available.map(id=>new Option(TYRE_COMPOUNDS[id].name,id)));compounds.value=profile.tyre;
    for(const{event,record}of cards){const r=profile.enduranceRecords[event.id];record.textContent=r.finishes?r.finishes+' finishes / '+r.wins+' wins / best P'+r.rank+' / '+formatTime(r.time):'NO FINISH YET';}
    for(const{key,select}of controls){select.value=profile.garageStyle[key];if(key==='banner')for(const option of select.options)option.disabled=option.value==='champion'&&!garageAwards(profile,EVENTS).length;}
    element('garage-brightness').value=profile.garageStyle.brightness;element('garage-brightness-value').textContent=profile.garageStyle.brightness+'%';element('garage-trophies').checked=profile.garageStyle.trophies;
    element('garage-awards').textContent=garageAwards(profile,EVENTS).length+' '+(garageAwards(profile,EVENTS).length===1?'trophy':'trophies')+' earned / clear Career seasons or win in Endurance Masters. Earned trophies survive Career resets.';
    element('garage-style-save').textContent=saved?'Workshop saved in this browser.':'Browser saving unavailable / session only.';
  }};
}
