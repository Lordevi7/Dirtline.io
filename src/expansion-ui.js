import { SOLO_MODES } from './solo-modes.js';
import { BODY_CHARACTER } from './body-career.js';
import { objectiveProgress } from './career-objectives.js';
import { branchContractLabel, branchTargetTime, careerBranch } from './career-branches.js';
const el=id=>document.getElementById(id);
const clock=t=>t===null?'—':`${Math.floor(t/60)}:${(t%60).toFixed(3).padStart(6,'0')}`;
const valueLabel=(id,value)=>value===null||value===undefined?'No record':id==='drift'?`${Math.floor(value).toLocaleString()} pts`:id==='elimination'?`P${value}`:clock(value);
export function updateModeChoice(profile,course){
  const select=el('solo-mode');if(!select)return;
  const id=select.value,spec=SOLO_MODES[id],record=profile.soloRecords?.[id]?.[course];
  el('solo-mode-detail').textContent=spec?`${spec.detail} ${spec.targets}. Records and medals only · NO DC PAYOUTS.`:'Three laps against five rivals. Uses your fitted car.';
  el('solo-mode-record').textContent=spec?`BEST: ${valueLabel(id,record?.best)} · ${(record?.medal||'no medal').toUpperCase()}${id==='ghost'&&record?.setup?' · '+record.setup:''}`:'';
  el('quick-goal').hidden=Boolean(spec);el('quick-record').hidden=Boolean(spec);
  el('race-modifier').closest('label').hidden=Boolean(spec);
  el('start-race').querySelector('span').textContent=spec?`START ${spec.name.toUpperCase()}`:'START RACE';
}
export function updateExpansionHUD(race){
  const s=race.solo,p=race.player;
  const branch = careerBranch(race.careerBranch);
  const branchRecord = branch && race.branchContractPaid;
  const contractProgress = !branch ? '' : branch.contract === 'clean' ? `${p.cleanLaps || 0}/1 clean laps`
    : branch.contract === 'noNitro' ? p.nitroUsed ? 'NITRO USED' : 'NITRO UNUSED'
    : branch.contract === 'podium' ? 'FINISH TOP 3' : `${Math.max(0, branchTargetTime(branch) - race.time).toFixed(1)}s TO TARGET`;
  const objective=el('objective-live');objective.textContent=branch ? `${branchContractLabel(branch)} · ${contractProgress}${branchRecord ? ' · bonus earned' : ` · +${branch.contractBonus} DC`}` : race.stage==='qualifying'?'':objectiveProgress(race);objective.hidden=!objective.textContent;
  const mode=el('mode-live');mode.hidden=!s;
  if(s){
    const name=SOLO_MODES[s.id].name.toUpperCase();
    let text=s.id==='drift'?`${Math.max(0,90-race.time).toFixed(1)}s · ${Math.floor(s.score).toLocaleString()} BANKED · +${Math.floor(s.chain)} CHAIN · ${s.multiplier.toFixed(2)}×`
      :s.id==='ghost'?`LAP ${Math.min(3,p.lap+1)}/3 · ${p.ghostLapValid&&!s.invalid?'VALID':'INVALID'} · BEST ${clock(s.bestLap)} · ${s.ghost?'GHOST '+clock(s.ghost.time):'NO STORED GHOST'}`
      :s.id==='elimination'?`${s.remaining} REMAIN · NEXT OUT ${Math.max(0,s.nextElimination-race.time).toFixed(1)}s`
      :`${Math.max(0,Math.round(s.distance-p.progress))}m TO ESCAPE · BUSTED ${Math.round(s.bust*100)}% · PRESSURE ${Math.round(s.pressure*100)}%`;
    mode.querySelector('strong').textContent=name;mode.querySelector('span').textContent=text;
    mode.querySelector('small').textContent=s.warning||s.message||'RECORDS & MEDALS ONLY';
    const meter=mode.querySelector('progress');meter.hidden=s.id!=='pursuit';meter.value=s.bust;
    el('race-goal').parentElement.hidden=true;
    el('race-lap').closest('.stat').hidden=s.id!=='ghost';
  }else el('race-lap').closest('.stat').hidden=false;
  if(race.competitive){
    const event=race.competitive;mode.hidden=false;mode.querySelector('strong').textContent=event.name.toUpperCase();
    mode.querySelector('span').textContent=p.finished?'FINISHED / WAITING FOR REMAINING DRIVERS':event.mode==='drag'?`${Math.min(event.distance,Math.max(0,event.distance-p.progress-2.5)).toFixed(0)} m TO FINISH`:event.mode==='rallycross'?`LAP ${Math.min(race.laps,p.lap+1)} / ${race.laps} · ${race.track.course.name}`:`${race.seriesRound===event.maps.length-1?'FINALE':'ROUND '+(race.seriesRound+1)} / ${event.maps.length} · ${race.track.course.name}`;
    mode.querySelector('small').textContent=p.falseStart?'FALSE START / RACE LOST':event.reward;
    mode.querySelector('progress').hidden=true;el('race-goal').parentElement.hidden=true;
  }
  const button=el('body-ability'),spec=BODY_CHARACTER[p.tune.body];
  button.hidden=Boolean(!spec?.ability||p.tune.boostDisabled);
  if(!button.hidden){const a=p.ability;button.disabled=Boolean(p.finished||a?.cooldown>0||race.stage==='qualifying');
    button.textContent=`F · ${spec.ability} · ${a?.active>0?'ACTIVE '+a.active.toFixed(1)+'s':a?.cooldown>0?'READY IN '+Math.ceil(a.cooldown)+'s':'READY'}`;
  }
}
export function showSoloResult(race,result){
  const s=race.solo;
  el('result-title').textContent=s.message;
  el('result-course').querySelector('b').textContent=`${SOLO_MODES[s.id].name.toUpperCase()} · ${race.track.course.name}`;
  el('result-summary').textContent=`${valueLabel(s.id,result?.value??null)} · ${(result?.medal||'no medal').toUpperCase()} · RECORDS AND MEDALS ONLY`;
  el('result-stars').hidden=true;el('result-reward').hidden=true;el('next-career').hidden=true;el('feature-race').hidden=true;
  el('result-extra').textContent=`${result?.newBest?'NEW PERSONAL BEST! · ':''}Best: ${valueLabel(s.id,result?.record.best??null)}${s.id==='ghost'?' · '+s.setup:''} · No credit payout.`;
  el('result-extra').hidden=false;
  const rows=el('result-list').querySelectorAll('tr');
  if(s.id==='elimination'){
    const order=[...race.cars].sort((a,b)=>(a.finishRank??1)-(b.finishRank??1));
    rows.forEach((row,i)=>{row.lastElementChild.textContent=order[i]?.eliminated?'ELIMINATED':s.done&&order[i]===race.player?'LAST CAR STANDING':'STILL RUNNING';});
  }else if(s.id==='pursuit')rows.forEach((row,i)=>{row.lastElementChild.textContent=i===0&&s.escaped?'ESCAPED':row.classList.contains('player')?'BUSTED':'POLICE';});
}
