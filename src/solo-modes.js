import { angleDelta, clamp, heading, wrap } from './math.js';

export const SOLO_MODES = {
  drift: { name: 'Drift Events', detail: 'Solo · 90 seconds · bank linked drifts above 30 km/h. Contact, recovery or off-track loses your chain.', targets: 'Bronze 1,500 / Silver 3,500 / Gold 6,000' },
  ghost: { name: 'Ghost Time Trial', detail: 'Solo · 3 laps · your best valid lap becomes a non-colliding ghost. Recovery or off-track invalidates only that lap.', targets: 'Bronze 120% / Silver 110% / Gold 100% of the standard lap target' },
  elimination: { name: 'Elimination', detail: 'Six cars · last place leaves at 60 seconds, then every 30 seconds. Survive to win.', targets: 'Bronze P3 / Silver P2 / Gold P1' },
  pursuit: { name: 'Police Pursuit', detail: 'Reach the marked escape checkpoint after 1.5 circuits. Follow roadblock gap warnings and avoid being pinned.', targets: 'Bronze escape / Silver fast escape / Gold fast, controlled escape' },
};
export const isSoloMode = id => Object.hasOwn(SOLO_MODES, id);
const finite = n => Number.isFinite(n) && n > 0 ? n : null;
export function normalizeSoloRecords(raw, courses) {
  return Object.fromEntries(Object.keys(SOLO_MODES).map(id => [id, Array.from({length:courses}, (_,i) => {
    const r = raw?.[id]?.[i]; if (!r || typeof r !== 'object') return null;
    return { best: id === 'drift' ? Math.max(0,Math.min(1e9,Number(r.best)||0)) : finite(r.best),
      medal: ['bronze','silver','gold'].includes(r.medal) ? r.medal : null,
      finishes: Math.max(0,Math.min(1e6,Number(r.finishes)||0)), completions: Math.max(0,Math.min(1e6,Number(r.completions)||0)),
      setup: typeof r.setup === 'string' ? r.setup.slice(0,180) : '', bestBust: finite(r.bestBust) ?? 0 };
  })]));
}
export const GHOST_SAMPLE_LIMIT = 1800;
export function setupLabel(profile) {
  return `${profile.body} / ${profile.engineType} / ${profile.tyre} / ${Object.entries(profile.equipped).map(([k,v])=>`${k}:${v}`).join(' ')} / ${profile.bodyCareer?.[profile.body]?.build || 'factory'}${profile.bodyCareer?.[profile.body]?.works ? ' / works' : ''}`;
}
export function soloRaceOptions(id, drivers) {
  return { laps: id === 'ghost' ? 3 : 1000000,
    drivers: ['drift','ghost'].includes(id) ? [drivers[0]] : drivers };
}
export function initSoloMode(race, id, setup = '') {
  if (!isSoloMode(id)) return null;
  const p = race.player;
  race.solo = { id, setup, done: false, score: 0, chain: 0, multiplier: 1, driftTime: 0, idle: 0,
    nextElimination: 60, remaining: race.cars.length, message: '', bestLap: null, bestGhost: null,
    samples: [], sampleInterval: 1/15, nextSample: 0, lap: 0, previousStarted: false,
    ghost: null, invalid: false, distance: race.track.length * 1.5, bust: 0, maxBust: 0,
    pressure: 0, escaped: false, nextBlock: 0,
    blocks: [.28,.54,.78,.94].map((fraction,i) => ({ progress: race.track.length * 1.5 * fraction,
      gap: i%2 ? -3.7 : 3.7, gapWidth: 4.8, hit: false })) };
  if (id === 'pursuit') {
    race.cars.slice(1).forEach((car,i)=> {
      const progress = -18-i*10, point = race.track.sample(progress, i%2 ? -2.8 : 2.8);
      Object.assign(car, {x:point.x,z:point.z,point,progress,furthest:progress,yaw:heading(point.tx,point.tz),police:true});
    });
  }
  race.cars.forEach((car, i) => { car.gridRank = [...race.cars].sort((a,b)=>b.progress-a.progress||a.index-b.index).indexOf(car); });
  return race.solo;
}
function end(race, message, rank = 1) {
  const s = race.solo; if (s.done) return;
  s.done = true; s.message = message;
  race.player.finishTime = race.time; race.player.finished = true; race.player.finishRank = rank;
}
export function soloStandings(race) {
  return [...race.cars].sort((a,b) => {
    if (a.eliminated || b.eliminated) return (a.eliminated ? a.finishRank : 0) - (b.eliminated ? b.finishRank : 0);
    return b.progress-a.progress || a.gridRank-b.gridRank;
  });
}
function recordPose(race, force = false, time = race.time-race.player.lastLapAt, pose = null) {
  const s=race.solo,p=race.player;
  if (!force && time < s.nextSample) return;
  if (s.samples.length >= GHOST_SAMPLE_LIMIT) {
    s.samples = s.samples.filter((_,i)=>i%2===0); s.sampleInterval *= 2;
  }
  s.samples.push([Math.max(0,time),...(pose ?? [p.x,p.point.y,p.z,p.yaw])]);
  s.nextSample=time+s.sampleInterval;
}
export function sampleGhost(ghost, seconds) {
  const samples=ghost?.samples; if (!samples?.length || seconds<0) return null;
  if (seconds > ghost.time) return null;
  let lo=0,hi=samples.length-1;
  while(lo+1<hi){const mid=(lo+hi)>>1;if(samples[mid][0]<=seconds)lo=mid;else hi=mid;}
  const a=samples[lo],b=samples[hi],t=clamp((seconds-a[0])/Math.max(.0001,b[0]-a[0]),0,1);
  return [a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t,a[3]+(b[3]-a[3])*t,a[4]+angleDelta(a[4],b[4])*t];
}
export function stepSoloMode(race, dt) {
  const s=race.solo,p=race.player; if(!s || s.done) return;
  const onTrack=Math.abs(p.point.lane)<=8.75;
  if(s.id==='drift') {
    const fault=!onTrack || p.recovery>0 || p.wallContact || p.contactCount !== (s.contacts??0)
      || (p.collisionSerial||0) !== (s.collisionSerial||0) || p.impact>.20;
    s.contacts=p.contactCount; s.collisionSerial=p.collisionSerial||0;
    const angle=Math.atan2(Math.abs(p.lateral),Math.max(1,p.speed));
    const drifting=!fault && p.speed*3.6>30 && angle>.12 && angle<1.22 && p.wrongWay<.2;
    if(fault){s.chain=0;s.driftTime=0;s.multiplier=1;s.idle=0;s.message='CHAIN LOST';}
    else if(drifting){
      s.idle=0;s.driftTime+=dt;s.multiplier=Math.min(3,1+Math.floor((s.driftTime+1e-7)/3)*.25);
      s.chain+=p.speed*3.6*angle*4*s.multiplier*dt;s.message='LINKING';
    } else {
      s.idle+=dt;
      if(s.idle>=1){s.score+=s.chain;s.chain=0;s.driftTime=0;s.multiplier=1;s.message='CHAIN BANKED';}
    }
    if(race.time>=90){if(!fault)s.score+=s.chain;s.chain=0;end(race,'DRIFT RUN COMPLETE');}
  } else if(s.id==='ghost') {
    if(!p.started) return;
    if(!s.previousStarted){s.previousStarted=true;recordPose(race,true,0);}
    if(!onTrack || p.recovery>0 || p.ghostLapValid===false) s.invalid=true;
    if(p.lap>s.lap){
      const valid=p.lastGhostLapValid && !s.invalid;
      const start=race.track.sample(0,p.point.lane);
      recordPose(race,true,p.lapSplit,[start.x,start.y,start.z,p.yaw]);
      if(valid && p.lapSplit>0 && (s.bestLap===null || p.lapSplit<s.bestLap)){
        s.bestLap=p.lapSplit;s.bestGhost={time:p.lapSplit,setup:s.setup,samples:s.samples.map(a=>[...a])};
        s.message='NEW VALID LAP';
      }else s.message=valid?'VALID LAP':'INVALID LAP · NEXT LAP IS ELIGIBLE';
      s.lap=p.lap;s.invalid=false;s.samples=[];s.sampleInterval=1/15;s.nextSample=0;
      recordPose(race,true,0,[start.x,start.y,start.z,p.yaw]);
    } else recordPose(race);
    if(p.finished) {s.done=true;s.message=s.bestLap===null?'NO VALID LAP · RETRY':'TIME TRIAL COMPLETE';}
  } else if(s.id==='elimination') {
    while(race.time+1e-7>=s.nextElimination && s.remaining>1){
      const active=race.cars.filter(c=>!c.eliminated).sort((a,b)=>b.progress-a.progress||a.gridRank-b.gridRank);
      const last=active.at(-1);last.eliminated=true;last.finished=true;last.finishRank=active.length;
      last.vx=last.vz=last.speed=0;s.remaining--;
      s.message=`${last.driver.name} ELIMINATED`;s.nextElimination+=30;
      if(last===p){end(race,'ELIMINATED',last.finishRank);break;}
      if(s.remaining===1){end(race,'LAST CAR STANDING',1);break;}
    }
  } else if(s.id==='pursuit') {
    s.pressure=clamp(p.progress/s.distance,0,1);
    const close=race.cars.some(c=>c.police && Math.hypot(p.x-c.x,p.z-c.z)<6.5);
    const pinned=Math.abs(p.speed)<3 && (close || p.wallContact || s.blockedUntil>race.time);
    s.bust=clamp(s.bust+(pinned?dt/7:-dt/11),0,1);s.maxBust=Math.max(s.maxBust,s.bust);
    const block=s.blocks.find(b=>b.progress>p.progress-4);
    s.warning=block && block.progress-p.progress<200 ? `ROADBLOCK ${Math.max(0,Math.round(block.progress-p.progress))}m · GAP ${block.gap>0?'RIGHT':'LEFT'}` : '';
    for(const b of s.blocks){
      if(Math.abs(p.progress-b.progress)<4.5 && p.speed>=0 && Math.abs(p.point.lane-b.gap)>(b.gapWidth/2-1.15)){
        if(!b.hit){b.hit=true;p.contactCount++;s.bust=clamp(s.bust+.18,0,1);}
        s.blockedUntil=race.time+.4;
        const progress=b.progress-4.2,point=race.track.sample(progress,p.point.lane);
        Object.assign(p,{x:point.x,z:point.z,point,progress});
        p.vx*=.05;p.vz*=.05;p.speed*=.05;p.lapValid=false;
        p.impact=.6;s.message='ROADBLOCK · REVERSE AND FIND THE GAP';
      }
    }
    if(s.bust>=1-1e-7) end(race,'BUSTED',6);
    else if(p.progress>=s.distance && onTrack && !p.recovery){s.escaped=true;end(race,'CHECKPOINT ESCAPE',1);}
  }
}
// Pursuers use the same drive/collision model. Some follow the rear quarter;
// others aim ahead to intercept. Reinforcements stage outside the player's view.
export function policeInput(race, car, dt) {
  const p=race.player,s=race.solo,pressure=s.pressure;
  const gap=p.progress-car.progress;
  if(gap>240 && Math.hypot(p.x-car.x,p.z-car.z)>160){
    const progress=p.progress+55+(car.index%3)*22,point=race.track.sample(progress,car.index%2?3.8:-3.8);
    Object.assign(car,{x:point.x,z:point.z,point,progress,furthest:progress,yaw:heading(point.tx,point.tz),vx:point.tx*18,vz:point.tz*18});
  }
  const lookAhead=car.index%2?6+pressure*18:Math.max(0,p.speed*.65);
  const aim=race.track.sample(p.point.s+lookAhead,clamp(p.point.lane+(car.index%2?1.4:-1.4),-6,6));
  const distance=wrap(p.point.s-car.point.s+race.track.length/2,race.track.length)-race.track.length/2;
  const target=Math.abs(distance)<70?aim:race.track.sample(car.point.s+12+Math.abs(car.speed)*.35,car.line);
  const steer=clamp(-angleDelta(car.yaw,heading(target.x-car.x,target.z-car.z))*2.7+car.lateral*.025,-1,1);
  const curve=Math.abs(race.track.sample(car.point.s+20+car.speed*.5).curve);
  const desired=Math.min(40+pressure*20,Math.sqrt(16/Math.max(.005,curve)));
  return {throttle:car.speed<desired?1:.15,brake:car.speed>desired+4?.5:0,steer,reverse:0,clutch:false,nitro:pressure>.7&&car.index===1&&Math.abs(steer)<.2&&car.nitroBurst===0};
}
const medalRank={bronze:1,silver:2,gold:3};
export function soloMedal(race) {
  const s=race.solo;
  if(s.id==='drift')return s.score>=6000?'gold':s.score>=3500?'silver':s.score>=1500?'bronze':null;
  if(s.id==='ghost'){const t=race.track.course.goalTime/3;return s.bestLap===null?null:s.bestLap<=t?'gold':s.bestLap<=t*1.1?'silver':s.bestLap<=t*1.2?'bronze':null;}
  if(s.id==='elimination')return ({1:'gold',2:'silver',3:'bronze'})[race.player.finishRank]??null;
  if(!s.escaped)return null;
  const target=race.track.course.goalTime*.5;
  return race.time<=target && s.maxBust<.35?'gold':race.time<=target*1.2?'silver':'bronze';
}
export function applySoloRecord(profile,race,course) {
  const s=race.solo;
  if(!s?.done || s.applied || !Number.isInteger(course) || !profile.soloRecords[s.id] || course<0 || course>=profile.soloRecords[s.id].length)return null;
  s.applied=true;
  const old=profile.soloRecords[s.id][course];
  const value=s.id==='drift'?Math.floor(s.score):s.id==='ghost'?s.bestLap:s.id==='elimination'?race.player.finishRank:s.escaped?race.time:null;
  const pb=value!==null && (!old || old.best===null || (s.id==='drift'?value>old.best:value<old.best));
  const medal=soloMedal(race),bestMedal=(medalRank[medal]||0)>(medalRank[old?.medal]||0)?medal:old?.medal??null;
  profile.soloRecords[s.id][course]={best:pb?value:old?.best??null,medal:bestMedal,finishes:(old?.finishes||0)+1,
    completions:(old?.completions||0)+(s.id==='pursuit'&&s.escaped?1:0),setup:pb?s.setup:old?.setup||'',bestBust:s.id==='pursuit'&&pb?s.maxBust:old?.bestBust||0};
  return {newBest:pb,value,medal,record:profile.soloRecords[s.id][course]};
}
