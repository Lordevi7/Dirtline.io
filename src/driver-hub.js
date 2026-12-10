import * as THREE from 'three';
import { CAR_BODIES, bodySpec, bodyUnlocked } from './bodies.js';
import { disposeCarView, makeCarView } from './car.js';
import { MILESTONES, SPONSORS, milestoneState } from './driver-progress.js';
import { EVENTS, formatCredits, PALETTES, vehicleTune } from './profile.js';
import { element } from './hud.js';
import { reflections } from './world.js';
import { createRivalryDesk } from './rivalry-desk.js';
import { addBodyWorkshop, bodySummary, presentBodyUnlock } from './body-workshop.js';
import { bodyAppearance, bodyLoadout } from './body-career.js';

export function createDriverHub(art, actions) {
  const dialog=element('driver-hub'),office=element('career-office');
  const status=element('driver-hub-status'),careerStatus=element('career-office-status');
  const canvas=element('body-preview'),thumbnail=element('body-shop-thumb');
  const rivalryDesk = createRivalryDesk(actions);
  let profile,selectedBody='stock',preview,view,modelKey='',thumbKey='';
  let rotation=-.65,drag;
  function studio() {
    if(preview)return preview;
    const renderer=new THREE.WebGLRenderer({canvas:document.createElement('canvas'),antialias:true,alpha:false});
    renderer.setPixelRatio(1);renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.95;
    const scene=new THREE.Scene();scene.background=new THREE.Color('#111e20');
    scene.environment=reflections(renderer);scene.environmentIntensity=.75;
    scene.add(new THREE.HemisphereLight(0xd8f3ff,0x445044,1.7));
    const key=new THREE.DirectionalLight(0xffffff,2.3);key.position.set(-4,7,-5);scene.add(key);
    const fill=new THREE.DirectionalLight(0xa4caff,.8);fill.position.set(5,3,4);scene.add(fill);
    const camera=new THREE.PerspectiveCamera(35,1,.1,60);
    preview={renderer,scene,camera};return preview;
  }
  function renderModel(target,body,angle,large=false) {
    if(!profile)return;
    const spec=bodySpec(body),palette=body===profile.body?profile.palette:spec.factoryPalette??profile.palette;
    const key=[body,palette,profile.number,profile.equipped.aero,JSON.stringify(profile.livery),JSON.stringify(bodyAppearance(profile,body))].join('/');
    const stage=studio();
    if(!view||modelKey!==key) {
      if(view)disposeCarView(view,art);
      view=makeCarView({...PALETTES[palette],number:profile.number,body,livery:profile.livery,...bodyAppearance(profile,body)},art,vehicleTune({...profile.equipped,tyre:profile.tyre,body,...(body===profile.body?bodyLoadout(profile):{})},profile.engineType));
      for(const pipe of view.exhaustFlames)for(const flame of [...pipe.fire,...pipe.nitro])flame.visible=false;
      for(const panel of view.grimePanels)panel.visible=false;
      stage.scene.add(view.root);modelKey=key;
    }
    const ratio=Math.min(2,window.devicePixelRatio||1.5);
    const width=Math.max(120,Math.round((target.clientWidth||(large?700:144))*ratio));
    const height=Math.max(80,Math.round((target.clientHeight||(large?280:96))*ratio));
    if(target.width!==width)target.width=width;if(target.height!==height)target.height=height;
    stage.renderer.setSize(width,height,false);
    stage.camera.aspect=width/height;stage.camera.updateProjectionMatrix();
    const fitWide=large&&body==='ravager'&&target.clientWidth<500?Math.max(1.05,1.3/stage.camera.aspect):1;
    const distance=Math.max(large?6.1:7.6,4.1/stage.camera.aspect)*fitWide;
    stage.camera.position.set(Math.sin(angle)*distance,2.65,-Math.cos(angle)*distance);stage.camera.lookAt(0,.78,0);
    stage.renderer.render(stage.scene,stage.camera);
    const context=target.getContext('2d');context.clearRect(0,0,width,height);
    context.drawImage(stage.renderer.domElement,0,0,width,height);
  }
  function updateThumbnail(force=false) {
    if(!profile)return;
    const key=[profile.body,profile.palette,profile.number,profile.equipped.aero,JSON.stringify(profile.livery),thumbnail.clientWidth,thumbnail.clientHeight].join('/');
    element('body-shop-current').textContent=bodySpec(profile.body).name;
    if(element('upgrades-pane').hidden)return;
    if(!force&&thumbKey===key)return;
    try{renderModel(thumbnail,profile.body,-.72);thumbKey=key;}catch{thumbKey='';}
  }
  function drawPreview(rebuild=false) {
    if(!dialog.open||!profile)return;
    try{if(rebuild)modelKey='';renderModel(canvas,selectedBody,rotation,true);element('body-preview-name').textContent=bodySpec(selectedBody).name;}
    catch{element('body-preview-name').textContent=bodySpec(selectedBody).name+' - preview unavailable';}
  }
  canvas.addEventListener('pointerdown',event=>{if(event.button!==0)return;drag={x:event.clientX,angle:rotation};canvas.setPointerCapture(event.pointerId);});
  canvas.addEventListener('pointermove',event=>{if(drag){rotation=drag.angle+(event.clientX-drag.x)*.014;drawPreview();}});
  canvas.addEventListener('lostpointercapture',()=>{drag=null;});
  element('body-turn-left').addEventListener('click',()=>{rotation-=.5;drawPreview();});
  element('body-turn-right').addEventListener('click',()=>{rotation+=.5;drawPreview();});
  window.addEventListener('resize',()=>{updateThumbnail(true);drawPreview();});
  window.addEventListener('garagepanechange',()=>updateThumbnail());
  for(const button of document.querySelectorAll('[data-open-hub="bodies"]'))button.addEventListener('click',()=>{
    selectedBody=profile.body;status.textContent='';dialog.showModal();drawPreview(true);update(profile);
  });
  dialog.querySelector('[data-hub-close]').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>{if(view){disposeCarView(view,art);view=null;modelKey='';}});
  function careerTab(name) {
    for(const button of office.querySelectorAll('[data-career-tab]'))button.setAttribute('aria-pressed',String(button.dataset.careerTab===name));
    for(const section of office.querySelectorAll('[data-career-section]'))section.hidden=section.dataset.careerSection!==name;
  }
  for(const button of document.querySelectorAll('[data-open-career]'))button.addEventListener('click',()=>{
    careerStatus.textContent='';careerTab(button.dataset.openCareer);office.showModal();update(profile);
  });
  for(const button of office.querySelectorAll('[data-career-tab]'))button.addEventListener('click',()=>{careerStatus.textContent='';careerTab(button.dataset.careerTab);});
  office.querySelector('[data-career-close]').addEventListener('click',()=>office.close());
  const workshops=[];
  const bodyCards = CAR_BODIES.map(body => {
    const card = document.createElement('article'); card.className = 'driver-card'; card.dataset.body = body.id;
    card.innerHTML = `<h3>${body.name}</h3><p>${body.detail}</p><small></small><div class="driver-card-actions"><button type="button" data-preview>PREVIEW</button><button type="button" data-equip></button></div>`;
    card.querySelector('[data-preview]').addEventListener('click', () => { selectedBody = body.id; drawPreview(true); canvas.scrollIntoView({ block: 'nearest' }); });
    card.querySelector('[data-equip]').addEventListener('click', () => {
      const owned = profile.ownedBodies.includes(body.id);
      if (actions.body(body.id)) { selectedBody = body.id; status.textContent = `${body.name} ${owned ? 'fitted' : `purchased and fitted for ${formatCredits(body.price)}`}. ${bodySummary(body.id)}`; drawPreview(true); }
    });
    workshops.push(addBodyWorkshop(card,body.id,actions,()=>profile));
    element('body-cards').append(card); return card;
  });
  const milestones = MILESTONES.map(milestone => {
    const card = document.createElement('article'); card.className = 'driver-card'; card.dataset.milestone = milestone.id;
    card.innerHTML = `<h3>${milestone.name}</h3><p>${formatCredits(milestone.credits)}${milestone.body ? ` + unlock ${bodySpec(milestone.body).name} for purchase (${formatCredits(bodySpec(milestone.body).price)})` : ''}</p><progress max="${milestone.target}"></progress><small></small><button type="button">CLAIM REWARD</button>`;
    card.querySelector('button').addEventListener('click', () => {
      const reward = actions.claim(milestone.id);
      if(reward?.bodyUnlocked)presentBodyUnlock(bodySpec(reward.bodyUnlocked));
      if (reward) careerStatus.textContent = `${formatCredits(reward.credits)} claimed${reward.bodyUnlocked ? ` · ${bodySpec(reward.bodyUnlocked).name} unlocked for purchase in Car Body for ${formatCredits(bodySpec(reward.bodyUnlocked).price)}` : ''}. Saved to your profile.`;
    });
    element('milestone-cards').append(card); return card;
  });
  const sponsors = SPONSORS.map(sponsor => {
    const card = document.createElement('article'); card.className = 'driver-card'; card.dataset.contract = sponsor.id;
    card.innerHTML = `<h3>${sponsor.name}</h3><p>${sponsor.detail}</p><strong>${formatCredits(sponsor.credits)}</strong><progress max="${sponsor.target}"></progress><small></small><button type="button">ACCEPT CONTRACT</button>`;
    card.querySelector('button').addEventListener('click', () => {
      const id = profile.activeContract === sponsor.id ? null : sponsor.id;
      if (actions.contract(id)) careerStatus.textContent = id ? `${sponsor.name} active. Progress counts from your next solo race.` : 'Contract paused. Its progress is saved.';
    });
    element('sponsor-cards').append(card); return card;
  });
  function update(next) {
    profile = next;
    rivalryDesk.update(profile);
    workshops.forEach(workshop=>workshop.update(profile));
    element('driver-hub-wallet').textContent = formatCredits(profile.credits);
    element('career-office-wallet').textContent = formatCredits(profile.credits);
    updateThumbnail();
    const ready = MILESTONES.filter(m => { const s = milestoneState(profile, m, EVENTS); return s.ready && !s.claimed; }).length;
    for (const node of document.querySelectorAll('[data-milestone-count]')) node.textContent = ready ? `${ready} REWARD${ready > 1 ? 'S' : ''} READY` : 'Season & star rewards';
    bodyCards.forEach((card, index) => {
      const body = CAR_BODIES[index], owned = profile.ownedBodies.includes(body.id), fitted = profile.body === body.id;
      const unlocked = bodyUnlocked(profile, body.id), season = body.milestoneId?.split('-')[1];
      card.dataset.fitted = String(fitted); card.querySelector('small').textContent = fitted ? 'FITTED / DISTINCT CAR' : owned ? 'OWNED · FREE TO REFIT' : !unlocked ? `CLAIM SEASON ${season} MILESTONE TO UNLOCK · ${formatCredits(body.price)}` : profile.credits < body.price ? `UNLOCKED · ${formatCredits(body.price)} · NEED ${formatCredits(body.price - profile.credits)} MORE` : `UNLOCKED · ${formatCredits(body.price)}`;
      const button = card.querySelector('[data-equip]'); button.textContent = fitted ? 'FITTED' : owned ? 'EQUIP' : !unlocked ? `LOCKED · SEASON ${season}` : `BUY · ${formatCredits(body.price)}`; button.disabled = fitted || !owned && (!unlocked || profile.credits < body.price);
    });
    milestones.forEach((card, index) => {
      const milestone = MILESTONES[index], state = milestoneState(profile, milestone, EVENTS);
      card.querySelector('progress').value = state.value; card.querySelector('progress').setAttribute('aria-label', milestone.name);
      card.querySelector('small').textContent = `${state.value} / ${state.target} ${milestone.season ? 'EVENTS CLEARED' : 'STARS'}${state.claimed ? ' · CLAIMED' : ''}`;
      const button = card.querySelector('button'); button.disabled = !state.ready || state.claimed; button.textContent = state.claimed ? 'CLAIMED' : state.ready ? 'CLAIM REWARD' : 'IN PROGRESS';
    });
    sponsors.forEach((card, index) => {
      const sponsor = SPONSORS[index], complete = profile.completedContracts.includes(sponsor.id), active = profile.activeContract === sponsor.id;
      card.dataset.fitted = String(active); card.querySelector('progress').value = profile.contracts[sponsor.id]; card.querySelector('progress').setAttribute('aria-label', sponsor.name);
      card.querySelector('small').textContent = `${profile.contracts[sponsor.id]} / ${sponsor.target}${complete ? ' · PAID' : active ? ' · ACTIVE' : ' · AVAILABLE'}`;
      const button = card.querySelector('button'); button.disabled = complete; button.textContent = complete ? 'COMPLETED' : active ? 'PAUSE CONTRACT' : 'ACCEPT CONTRACT';
    });
    const active = SPONSORS.find(s => s.id === profile.activeContract);
    element('active-sponsor').textContent = active ? `${active.name} · ${profile.contracts[active.id]}/${active.target} · ${formatCredits(active.credits)}` : 'Choose a contract';
    if (dialog.open) drawPreview();
  }
  return { update, close(){dialog.close();office.close();} };
}
