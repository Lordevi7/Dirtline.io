import { COMPETITIVE_EVENTS, COMPETITIVE_MAPS } from './competitive-events.js';
import { DRAG, dragPrompt } from './drag-race.js';
import { setCircuitPhoto } from './race-photos.js';

function dragMapPreview(distance=402) {
  const map=COMPETITIVE_MAPS.find(map=>map.drag),start=map.points[0][0],end=map.points.at(-1)[0];
  const x=s=>24+(s-start)/(end-start)*592,finish=x(distance);
  return `<figure class="drag-map-preview" aria-label="Straight ${distance} meter drag strip map">
    <figcaption>DIRTLINE DRAGWAY <span>STRAIGHT STRIP / NO LAPS</span></figcaption>
    <svg viewBox="0 0 640 126" role="img" aria-label="Two straight parallel lanes from burnout and start to the ${distance} meter finish and shutdown area">
      <path d="M24 42H616V90H24Z" fill="#24353d" stroke="#758c91"/>
      <path d="M24 66H616" stroke="#b7c9c9" stroke-dasharray="8 7"/>
      <path d="M${x(0)} 38V94" stroke="#f5f5e7" stroke-width="3"/>
      <path d="M${finish} 38V94" stroke="#dcff52" stroke-width="4"/>
      <path d="M${finish+5} 43H615V89H${finish+5}Z" fill="#7d969e" opacity=".12"/>
      <g fill="#dce8e4" font-family="sans-serif" font-size="12" font-weight="700">
        <text x="${x(0)-8}" y="25">START</text>
        <text x="${finish}" y="25" text-anchor="middle" fill="#dcff52">${distance} M FINISH</text>
        <text x="${(finish+616)/2}" y="112" text-anchor="middle">SHUTDOWN</text>
        <text x="24" y="112">BURNOUT</text>
      </g>
    </svg>
  </figure>`;
}

export function renderDragMenu(host,profile,start,save) {
  const selected=host.dataset.dragEvent;
  const event=COMPETITIVE_EVENTS[selected];
  if(!event || event.mode!=='drag') {
    host.innerHTML=`<div class="drag-distances" aria-label="Choose drag race distance">
      ${['drag201','drag402'].map(id=>{const e=COMPETITIVE_EVENTS[id];return `<button type="button" class="drag-distance" data-drag-distance="${id}"><span>HEAD TO HEAD</span><strong>${e.distance}<small> METERS</small></strong><b>Entry ${e.entryFee} DC</b><span>Winner ${e.prize} DC →</span></button>`;}).join('')}
      </div>${dragMapPreview()}`;
    for (const button of host.querySelectorAll('[data-drag-distance]')) {
      setCircuitPhoto(button, button.dataset.dragDistance);
      button.onclick = () => {
        host.dataset.dragEvent = button.dataset.dragDistance;
        renderDragMenu(host, profile, start, save);
        host.querySelector('h3').focus();
      };
    }
    return;
  }
  const record=profile.competitive.records[event.distance];
  host.innerHTML=`<button type="button" class="drag-back">← CHOOSE DISTANCE</button>
    <div class="drag-event-layout"><div class="drag-event-main">
      <span class="drag-kicker">DIRTLINE DRAGWAY / TWO LANES</span>
      <h3 tabindex="-1">${event.distance}<small> M DRAG RACE</small></h3>
      <p>A straight sprint. Heat your tires, stage your car, and launch on green.</p>
      <div class="drag-money"><div>ENTRY FEE<strong>${event.entryFee} DC</strong></div><div>WINNER PAYOUT<strong>${event.prize} DC</strong></div></div>
      <p>Winning profit: ${event.prize-event.entryFee} DC · Balance: ${profile.credits.toLocaleString()} DC</p>
      <p class="drag-record">PERSONAL BEST: ${record?`${record.elapsed.toFixed(3)} s / ${record.speed.toFixed(1)} km/h`:'—'}</p>
      <button type="button" class="action action-primary" data-drag-start ${profile.credits<event.entryFee?'disabled':''}>START RACE · ${event.entryFee} DC</button>
      <p role="status">${profile.credits<event.entryFee?'Not enough DC to enter this race.':'Entry is charged when you start. Each retry is a new paid attempt.'}</p>
    </div><aside class="drag-rules" aria-label="Rules and regulations">${dragMapPreview(event.distance)}<h4>RULES & REGULATIONS</h4><ol>
      <li><b>Heat the tires.</b> In the burnout box, hold W + Space (throttle + brake) for 2 seconds with the clutch released. Fill the tire heat meter before staging.</li>
      <li><b>Park at the start.</b> Use W to creep forward, S to reverse, and Space to brake. Follow the alignment prompts and hold still in the marked staging box for 1 second. Lane guidance is automatic.</li>
      <li><b>Wait for green.</b> Both drivers must stage. Five red lights appear above the line, then all turn green together after a hidden, random 2–6 second wait. Hold Space, or rev with Shift (clutch) held.</li>
      <li><b>False starts disqualify.</b> Crossing the starting beam before green, including during preparation, immediately loses the race. Backing out of staging before green resets the start sequence.</li>
      <li><b>Race ${event.distance} meters.</b> Release the brake and clutch and accelerate on green. Automatic or manual shifting is available. First legal finish wins; reaction time counts toward the result.</li>
      <li><b>Fees and prizes.</b> Entry costs ${event.entryFee} DC. The winner receives ${event.prize} DC total; losing, quitting, or disqualification forfeits entry. No refunds; retries cost another ${event.entryFee} DC.</li>
      <li><b>Timing and records.</b> Reaction time runs from green to the starting beam; elapsed time runs from start to finish. Disqualified runs and wins by opponent disqualification cannot set records. Weekly bonuses are listed separately.</li>
      <li><b>Pause and recovery.</b> Pause freezes the start timer. Recovery is disabled for drag races.</li>
    </ol></aside></div>`;
  host.querySelector('.drag-back').onclick=()=>{
    delete host.dataset.dragEvent;renderDragMenu(host,profile,start,save);host.querySelector('[data-drag-distance]').focus();
  };
  host.querySelector('[data-drag-start]').onclick=eventClick=>{
    eventClick.currentTarget.disabled=true;save();start(event.id,0);
  };
}

export function createDragHUD() {
  const panel=document.createElement('section');panel.id='drag-hud';panel.hidden=true;
  panel.innerHTML=`<div class="drag-light-row" aria-label="Five starting lights">${'<i></i>'.repeat(5)}</div>
    <strong data-drag-phase></strong><span data-drag-prompt></span>
    <div class="drag-heat"><span>TIRE HEAT</span><meter min="0" max="2" value="0" aria-label="Tire heat"></meter><b></b></div>
    <div class="drag-staged-indicators"><span data-player-staged>YOU: NOT STAGED</span><span data-rival-staged>RIVAL: NOT STAGED</span></div>`;
  document.getElementById('race-hud').append(panel);
  return {update(race) {
    panel.hidden=!race.drag || race.drag.phase==='results';
    if(panel.hidden)return;
    panel.dataset.phase=race.drag.phase;
    panel.toggleAttribute('data-launched', race.drag.phase === 'racing' && race.time - race.drag.greenAt >= 1);
    const [title,prompt]=dragPrompt(race);
    panel.querySelector('[data-drag-phase]').textContent=title;
    panel.querySelector('[data-drag-prompt]').textContent=prompt;
    panel.querySelector('meter').value=race.player.burnoutSeconds;
    panel.querySelector('.drag-heat b').textContent=Math.round(race.player.burnoutSeconds/DRAG.burnout*100)+'%';
    for(const [selector,car] of [['[data-player-staged]',race.player],['[data-rival-staged]',race.cars.find(c=>c!==race.player)]]){
      const lamp=panel.querySelector(selector),staged=car.dragStage==='staged';
      lamp.textContent=(car===race.player?'YOU: ':'RIVAL: ')+(staged?'STAGED':'NOT STAGED');lamp.dataset.ready=String(staged);
    }
  }};
}
