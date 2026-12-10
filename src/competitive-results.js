import { syncWeek, localWeek, WEEKLY_GOALS } from './competitive-state.js';
import { championshipStandings } from './competitive-builds.js';
import { competitiveEvent } from './competitive-events.js';
export function chargeDragEntry(profile,event,race) {
  if (event?.mode!=='drag' || !race.drag || race.drag.entryPaid) return false;
  if (profile.credits<event.entryFee) return false;
  profile.credits-=event.entryFee;race.drag.entryPaid=true;return true;
}
export function snapshotResultContext(p,race,mode,date=new Date()) {
  syncWeek(p,date);
  race.resultContext={id:globalThis.crypto.randomUUID(),mode,engine:race.player.tune.powertrain.id,week:localWeek(date)};
}
export function completedResult(race,order) {
  return {...race.resultContext,completed:race.player.finished&&race.player.finishTime!==null&&!race.player.falseStart,
    rank:order.indexOf(race.player)+1,nitroUsed:race.player.nitroUsed,
    qualifying:race.stage==='qualifying',metrics:{time:race.player.finishTime,elapsed:race.player.elapsed,reaction:race.player.reaction,speed:race.player.finishSpeed},
    event:race.competitive?.id,walkover:Boolean(race.player.winByDisqualification),series:race.championshipId,seriesRun:race.seriesRun,round:race.seriesRound,order:order.map(c=>c.index)};
}
export function applyCompletedResult(p,r,date=new Date()) {
  const c=p.competitive;
  if(!r?.id||!r.completed||r.qualifying||!Number.isInteger(r.rank)||r.rank<1||r.rank>6||c.applied.includes(r.id))return null;
  if(r.mode==='championship'){
    const s=c.championships[r.series];
    if(!s?.active||s.id!==r.seriesRun||s.results.length!==r.round||r.round>=competitiveEvent(r.series)?.maps.length||r.order?.length!==6||new Set(r.order).size!==6||r.order.some(i=>!Number.isInteger(i)||i<0||i>5)||r.order.indexOf(0)+1!==r.rank)return null;
  }
  c.applied.push(r.id);c.applied=c.applied.slice(-4096);
  let credits=0;const messages=[];
  const competitive=['race','elimination','drag','rallycross','championship'].includes(r.mode);
  const w=syncWeek(p,date);
  if(competitive&&!r.walkover&&r.week===localWeek(date)&&r.week===w.week){
    if(r.engine==='inline'&&r.rank===1)w.inline=Math.min(2,w.inline+1);
    if(!r.nitroUsed)w.noNitro=Math.min(3,w.noNitro+1);
    w.finishes=Math.min(5,w.finishes+1);
    for(const g of WEEKLY_GOALS)if(w[g.id]>=g.target&&!w.paid.includes(g.id)){w.paid.push(g.id);credits+=g.reward;messages.push(g.label+' / +'+g.reward+' DC');}
  }
  if(r.mode==='drag'){
    const event=competitiveEvent(r.event);
    if(r.rank===1){credits+=event?.prize??0;messages.push('Race prize / +'+(event?.prize??0)+' DC');}
    const d=r.event==='drag201'?'201':'402',m=r.metrics;
    if(!r.walkover&&m.elapsed>0&&Number.isFinite(m.elapsed)&&(!c.records[d]||m.elapsed<c.records[d].elapsed)){c.records[d]={elapsed:m.elapsed,reaction:m.reaction,speed:m.speed};messages.push('New '+d+' m personal best');}
  }
  if(r.mode==='rallycross')credits+=[600,400,250][r.rank-1]??0;
  if(r.mode==='championship'){
    const s=c.championships[r.series];
    if(!s?.active||s.id!==r.seriesRun||s.results.length!==r.round||r.order?.length!==6||new Set(r.order).size!==6)return {credits:0,messages};
    s.results.push([...r.order]);credits+=95+(6-r.rank)*24;
    if(s.results.length===competitiveEvent(r.series).maps.length){s.active=false;const rank=championshipStandings(s).findIndex(x=>x.driver===0)+1,prize=[3000,2000,1000][rank-1]??0;credits+=Math.max(0,prize-s.paid);s.paid=Math.max(s.paid,prize);messages.push('Series complete / P'+rank);}
  }
  p.credits=Math.min(9999999,p.credits+credits);
  return {credits,messages};
}
