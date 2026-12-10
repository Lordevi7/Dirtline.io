import { COMPETITIVE_EVENTS, COMPETITIVE_MAPS, championshipTargets } from './competitive-events.js';
import { buildSnapshot, buildValue, championshipEligibility, championshipStandings, performanceRatio } from './competitive-builds.js';
import { weeklyGoals } from './competitive-state.js';
import { renderDragMenu } from './drag-ui.js';
import { renderEngineSeriesMenu } from './engine-series-ui.js';
import dragRaceArt from './assets/race-drag.webp';
import rallycrossArt from './assets/race-rallycross.webp';
import budgetArt from './assets/race-budget.webp';
import engineSeriesArt from './assets/race-engines.webp';
import weeklyArt from './assets/race-weekly.webp';
import { setCircuitPhoto } from './race-photos.js';

const eventPhotos = {
  drag: { src: dragRaceArt, alt: 'Two cars launch from the dragway lights', summary: '201 or 402 metres · Head-to-head' },
  rallycross: { src: rallycrossArt, alt: 'An orange Ravager leads over the dirt crest at Quarry Cross', compact: 'ASPHALT × DIRT', summary: '4 laps · Mixed surface rallycross' },
  budget: { src: budgetArt, alt: 'Three stock cars climb a right-hand bend at Orchard Circuit', compact: 'THREE ROUNDS', summary: '3 rounds · 25,000 DC build limit' },
  engines: { src: engineSeriesArt, alt: 'A burgundy fastback races past the camera at Temple of Speed', compact: 'ROTARY / V / W / INLINE / FLAT', summary: '5 engine families · 5 races per series' },
  weekly: { src: weeklyArt, alt: 'Four cars run together on the dirt at Harbor Cross', compact: 'THIS WEEK', summary: '3 weekly goals · 3,500 DC in rewards' },
};

export function createCompetitiveUI(profile,start,save) {
  const rail=document.getElementById('race-choices'),host=document.getElementById('career-pane'),screens=[];
  const events=[{id:'drag',name:'Drag Race',mode:'drag',reward:'201 m / 402 m • Two lanes, one winner'},...Object.values(COMPETITIVE_EVENTS).filter(e=>e.mode!=='drag'&&!e.engine),{id:'engines',name:'Engine Series',mode:'engine-series',reward:'5 engine championships / 5 races each / 3 laps'},{id:'weekly',name:'Weekly Challenges',mode:'weekly',reward:'Three concurrent goals / 3,500 DC each week'}];
  for(const [i,event] of events.entries()){
    const card=document.createElement('article');card.className='division-card competitive-card';
    const photo = eventPhotos[event.id];
    card.innerHTML = `<button type="button" class="division-choice" data-division="${event.id}" aria-controls="competitive-${event.id}" aria-expanded="false">
      <span class="division-index">${String(i + 4).padStart(2, '0')} <span>SOLO EVENT</span></span>
      <span class="division-image ${event.id === 'drag' ? 'drag-race-art' : 'competitive-art'}">
        <img class="race-card-art" src="${photo.src}" alt="${photo.alt}" width="${event.id === 'drag' ? 1536 : 1120}" height="${event.id === 'drag' ? 1024 : 660}">
        ${photo.compact ? `<span class="compact-event-art" aria-hidden="true">${photo.compact}</span>` : ''}
      </span>
      <span class="division-name"><strong>${event.name}<span aria-hidden="true">↗</span></strong><span class="division-type">${photo.summary}</span></span>
    </button><p>${event.reward}</p><span class="division-tag">VIEW EVENT →</span>`;
    rail.append(card);
    const screen=document.createElement('section');screen.id='competitive-'+event.id;screen.className='race-division competitive-entry';screen.dataset.competitiveDivision=event.id;screen.hidden=true;
    screen.innerHTML=`<h2>${event.name}</h2><p>${event.reward}</p><div data-event-content></div>`;host.append(screen);screens.push({event,screen});
  }
  rail.addEventListener('focusin',e=>e.target.closest('.division-card')?.scrollIntoView({block:'nearest',inline:'nearest'}));
  function refresh(){
    for(const {event,screen} of screens){
      const content=screen.querySelector('[data-event-content]');content.replaceChildren();
      if(event.id==='drag'){renderDragMenu(content,profile,start,save);continue;}
      if(event.id==='engines'){renderEngineSeriesMenu(content,profile,start,save);continue;}
      if(event.mode==='weekly'){
        const intro=document.createElement('p');intro.textContent='Resets Monday in your local calendar. Completed competitive solo races count, including championship rounds. Rewards are paid automatically.';content.append(intro);
        for(const g of weeklyGoals(profile)){const p=document.createElement('p');p.textContent=`${g.label}: ${g.progress}/${g.target} · ${g.reward.toLocaleString()} DC${g.paid?' · PAID':''}`;content.append(p);}
        const b=document.createElement('button');b.className='action';b.textContent='RACE ON QUARRY CROSS';b.onclick=()=>start('rallycross',0);content.append(b);continue;
      }
      const state=event.mode==='championship'?profile.competitive.championships[event.id]:null;
      const build=state?.active?state.build:buildSnapshot(profile),value=buildValue(build),eligible=event.mode==='championship'?championshipEligibility(profile,event.id,build):{eligible:true,reasons:[]};
      const summary=document.createElement('p');summary.textContent=(state?.active?'LOCKED BUILD: ':'ENTRY BUILD: ')+`${build.engineType} / ${build.body} / ${build.tyre} · ${Number.isFinite(value.total)?value.total.toLocaleString()+' DC':'Unpriced package'}`;content.append(summary);
      const breakdown=document.createElement('details'),label=document.createElement('summary');label.textContent='Build valuation breakdown';breakdown.append(label);
      for(const item of value.items){const p=document.createElement('p');p.textContent=`${item.label}: ${item.value??'No defined price'}${item.value===undefined?'':' DC'}`;breakdown.append(p);}content.append(breakdown);
      const info=document.createElement('p');info.textContent=event.mode==='rallycross'?'Six drivers / four laps on a single continuous circuit. Results wait for all finishers.'
        :'Six drivers / two laps per round. Points: 10 / 8 / 6 / 4 / 2 / 1. Ties: wins, then final round position. Your entry build is restored every round.';content.append(info);
      if(event.mode==='championship'){
        const round=state?.active?state.results.length:0,[low,high]=championshipTargets(event.id,round);
        const p=document.createElement('p');p.textContent=`Round ${round+1}/3 · opponents target ${low*100}–${high*100}% of your locked performance · driving skill improves each round.`;
        if(state?.active){const ratios=state.opponents[round].map(b=>performanceRatio(b,state.build)*100);p.textContent+=` Saved equipment: ${Math.min(...ratios).toFixed(0)}–${Math.max(...ratios).toFixed(0)}%. Legal equipment limits apply.`;}content.append(p);
        if(state?.results.length){const p=document.createElement('p');p.textContent='Standings: '+championshipStandings(state).map((s,i)=>`${i+1}. ${s.driver===0?'You':'Rival '+s.driver} ${s.points} pts (${s.wins} wins)`).join(' / ');content.append(p);}
      }
      const select=document.createElement('select');select.setAttribute('aria-label',event.name+' map');
      for(const id of event.maps){const option=document.createElement('option');option.value=id;option.textContent=COMPETITIVE_MAPS.find(m=>m.id===id).name;select.append(option);}content.append(select);
      if(event.mode==='championship'){select.value=event.maps[state?.active?state.results.length:0];select.disabled=true;}
      const preview = document.createElement('figure');
      preview.className = 'event-course-photo';
      const caption = document.createElement('figcaption');
      preview.append(caption);
      const updatePreview = () => {
        setCircuitPhoto(preview, select.value);
        caption.textContent = select.selectedOptions[0].textContent;
      };
      updatePreview();
      select.addEventListener('change', updatePreview);
      content.prepend(preview);
      const status=document.createElement('p');status.textContent=state?.active?'Series saved. Interrupted rounds restart without points.':eligible.eligible?'READY TO ENTER':eligible.reasons.join(' / ');content.append(status);
      const button=document.createElement('button');button.className='action action-primary';button.disabled=!state?.active&&!eligible.eligible;button.textContent=state?.active?'CONTINUE ROUND '+(state.results.length+1):'ENTER '+event.name.toUpperCase();button.onclick=()=>{save();start(event.id,event.maps.indexOf(select.value));};content.append(button);
    }
  }
  refresh();return {refresh};
}
