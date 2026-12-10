import { CHAMPIONSHIPS, COMPETITIVE_EVENTS, COMPETITIVE_MAPS, ENGINE_SERIES } from './competitive-events.js';
import { championshipEligibility, championshipStandings } from './competitive-builds.js';
import { ENGINES } from './engines.js';
import { Circuit } from './track.js';
import { circuitDiagram, circuitRoute } from './circuit-art.js';
import { circuitPhoto, setCircuitPhoto } from './race-photos.js';

const tracks=new Map();
const trackFor=id=>{
  if(!tracks.has(id))tracks.set(id,new Circuit(COMPETITIVE_MAPS.find(map=>map.id===id)));
  return tracks.get(id);
};

export function renderEngineSeriesMenu(host,profile,start,save) {
  const selected=ENGINE_SERIES.includes(host.dataset.selectedEngineSeries)?host.dataset.selectedEngineSeries:'inline';
  const event=COMPETITIVE_EVENTS[selected],state=profile.competitive.championships[selected];
  const round=state.active?state.results.length:0,track=trackFor(event.maps[round]);
  const unlocked=profile.ownedEngines.includes(selected);
  const eligibility=state.active?championshipEligibility(profile,selected,state.build):championshipEligibility(profile,selected);
  const {path,start:line}=circuitRoute(track,640,290,28);
  const standings=state.results.length?championshipStandings(state):[];
  host.innerHTML=`<p class="engine-series-intro">Fit the matching engine to enter. Your build and standings save between rounds.</p>
    <div class="engine-series-choices" role="group" aria-label="Choose an engine series">
      ${ENGINE_SERIES.map(id=>{
        const series=CHAMPIONSHIPS[id],record=profile.competitive.championships[id],owned=profile.ownedEngines.includes(id);
        return `<button type="button" data-engine-series="${id}" aria-pressed="${id===selected}" style="--series-color:${ENGINES[id].color}">
          <span>${owned?'ENGINE UNLOCKED':'ENGINE LOCKED'}</span><strong>${series.name}</strong>
          <small>${record.active?`CONTINUE / ROUND ${record.results.length+1} OF 5`:owned?'5 RACES / 3 LAPS EACH':`UNLOCK / ${ENGINES[id].price.toLocaleString()} DC`}</small></button>`;
      }).join('')}
    </div>
    <div class="engine-series-layout" style="--series-color:${ENGINES[selected].color}">
      <div class="engine-series-main">
        <span class="engine-series-kicker">${state.active?'SAVED CHAMPIONSHIP':'ENGINE CHAMPIONSHIP'} / ${round===4?'FINALE':'ROUND '+(round+1)} OF 5</span>
        <h3 tabindex="-1">${event.name}</h3>
        <p class="engine-series-build">${state.active?`LOCKED BUILD / ${ENGINES[state.build.engineType].name} / ${state.build.body} / ${state.build.tyre}`:`REQUIRED ENGINE / ${ENGINES[selected].name}`}</p>
        <p role="status" data-series-status>${!unlocked?`Unlock the ${ENGINES[selected].name} engine in the garage to enter this series.`:!eligibility.eligible?eligibility.reasons.join(' / '):state.active?'Progress saved. Continue with your championship build.':'Engine unlocked and fitted. Ready to enter.'}</p>
        <button type="button" class="action action-primary" data-series-start ${eligibility.eligible?'':'disabled'}>${state.active?'CONTINUE '+(round===4?'FINALE':'ROUND '+(round+1)):'ENTER '+event.name.toUpperCase()}</button>
        <p>Six drivers score 10 / 8 / 6 / 4 / 2 / 1 points. Most points after five races wins; ties use wins, then finale position. Rivals use the same engine family and get faster each round.</p>
        <p>${event.reward}. Interrupted rounds restart without awarding points.</p>
        ${standings.length?`<div class="engine-series-standings"><h4>${state.active?'CURRENT STANDINGS':'PREVIOUS RUN'}</h4><ol>${standings.map(row=>`<li${row.driver===0?' class="series-player"':''}><span>${row.driver===0?'You':'Rival '+row.driver}</span><b>${row.points} PTS</b><small>${row.wins} WINS</small></li>`).join('')}</ol></div>`:''}
      </div>
      <aside class="engine-series-route" aria-label="${event.name} race schedule">
        <figure class="engine-series-preview"><figcaption>${round===4?'SERIES FINALE':'NEXT CIRCUIT'}<b>${track.course.name}</b><span>3 LAPS / ${(track.length/1000).toFixed(2)} KM PER LAP</span></figcaption>
          <svg viewBox="0 0 640 290" role="img" aria-label="${track.course.name} circuit layout"><path d="${path}" class="series-road"/><path d="${path}" class="series-route-line"/><circle cx="${line[0]}" cy="${line[1]}" r="6"/></svg>
          ${track.course.subtitle !== track.course.name ? `<p>${track.course.subtitle}</p>` : ''}</figure>
        <ol class="engine-series-schedule">${event.maps.map((id,index)=>{
          const course=trackFor(id),done=state.active&&index<round;
          return `<li${index===round?' aria-current="step"':''}><span class="series-round-number">${done?'DONE':String(index+1).padStart(2,'0')}</span><img class="round-photo" src="${circuitPhoto(id)}" alt="" width="82" height="46">${circuitDiagram(course)}<div><strong>${course.course.name}</strong><small>${index===4?'FINALE / ':''}3 LAPS${done?' / P'+(state.results[index].indexOf(0)+1):''}</small></div></li>`;
        }).join('')}</ol>
      </aside>
    </div>`;
  setCircuitPhoto(host.querySelector('.engine-series-preview'), track.course.id);
  for(const button of host.querySelectorAll('[data-engine-series]'))button.onclick=()=>{
    host.dataset.selectedEngineSeries=button.dataset.engineSeries;renderEngineSeriesMenu(host,profile,start,save);
    host.querySelector(`[data-engine-series="${button.dataset.engineSeries}"]`).focus({preventScroll:true});
  };
  host.querySelector('[data-series-start]').onclick=()=>{save();start(event.id,round);};
}
