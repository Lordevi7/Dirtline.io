import { BODY_CHARACTER, BODY_BRANCHES, BODY_SERIES, masteryChallenges, worksUnlocked } from './body-career.js';
export const bodySummary=id=>{const s=BODY_CHARACTER[id]??BODY_CHARACTER.stock;return `Strengths: ${s.strengths} Weaknesses: ${s.weaknesses} Signature: ${s.ability||'None'}.`;};
export function addBodyWorkshop(card,id,actions,getProfile){
  const summary=document.createElement('p');summary.className='body-summary';summary.textContent=bodySummary(id);card.querySelector('p').after(summary);
  if(!BODY_BRANCHES[id])return {update(){}};
  const panel=document.createElement('div');panel.className='body-workshop';card.append(panel);
  const mastery=document.createElement('ol');mastery.className='mastery-list';panel.append(mastery);
  const builds=document.createElement('div');builds.className='body-builds';panel.append(builds);
  const branchButtons=[{id:null,name:'Factory',detail:'Original body balance',price:0},...BODY_BRANCHES[id]].map(spec=>{
    const b=document.createElement('button');b.type='button';b.title=spec.detail;b.addEventListener('click',()=>actions.build(id,spec.id));builds.append(b);return {b,spec};
  });
  const styles=document.createElement('div');styles.className='body-styles';panel.append(styles);
  const styleButtons=['livery','works'].map(key=>{const b=document.createElement('button');b.type='button';b.addEventListener('click',()=>actions.bodyStyle(id,key,!getProfile().bodyCareer[id][key]));styles.append(b);return {b,key};});
  const series=document.createElement('div');series.className='body-series';panel.append(series);
  const events=BODY_SERIES.filter(e=>e.body===id).map(event=>{const b=document.createElement('button');b.type='button';b.title=`2 laps · target P${event.goal}${event.clean?' · no contact / off-track / recovery':''} · body mastery`;b.addEventListener('click',()=>actions.series(event.id));series.append(b);return{b,event};});
  return {update(profile){
    const m=profile.bodyCareer[id],owned=profile.ownedBodies.includes(id),fitted=profile.body===id,challenges=masteryChallenges(profile,id);
    mastery.replaceChildren(...challenges.map(c=>{const li=document.createElement('li');li.classList.toggle('complete',c.progress>=c.target);li.textContent=`${c.progress>=c.target?'✓':'○'} ${c.label}: ${Math.min(c.target,c.progress)}/${c.target} · ${c.reward}`;return li;}));
    for(const {b,spec}of branchButtons){const unlocked=spec.id===null||m.branches.includes(spec.id);b.textContent=`${spec.name} · ${m.build===spec.id?'FITTED':unlocked?'FIT FREE':spec.price.toLocaleString()+' DC'}`;b.disabled=!owned||m.build===spec.id||!unlocked&&profile.credits<spec.price;}
    for(const {b,key}of styleButtons){const unlocked=key==='works'?worksUnlocked(profile,id):m.wins>=3;b.textContent=`${key==='works'?'Works version':id==='ravager'?'Championship livery':'Heritage livery'} · ${!unlocked?'LOCKED':m[key]?'ON':'OFF'}`;b.disabled=!owned||!unlocked;}
    for(const {b,event}of events){const ready=!event.duel||m.series.filter(s=>BODY_SERIES.find(e=>e.id===s&&!e.duel)).length>=2;b.textContent=`${m.series.includes(event.id)?'✓ ':''}${event.name}${!fitted?' · FIT BODY':!ready?' · CLEAR SERIES FIRST':''}`;b.disabled=!fitted||!ready;}
  }};
}
export function presentBodyUnlock({id,name,price}){
  let dialog=document.getElementById('body-award');
  if(!dialog){dialog=document.createElement('dialog');dialog.id='body-award';dialog.className='garage-dialog body-award';document.body.append(dialog);}
  dialog.replaceChildren();
  const heading=document.createElement('h2');heading.textContent=id==='ravager'?'SEASON 6 CHAMPION · RAVAGER RX UNLOCKED':`${name.toUpperCase()} UNLOCKED`;
  const text=document.createElement('p');text.textContent=bodySummary(id);
  const detail=document.createElement('p');detail.textContent=`Buy this body for ${price.toLocaleString('en-US')} DC in Upgrades > Car Body to equip it and begin its mastery challenges.`;
  const button=document.createElement('button');button.className='action action-primary';button.textContent='CONTINUE';button.addEventListener('click',()=>dialog.close());dialog.append(heading,text,detail,button);dialog.showModal();
}
