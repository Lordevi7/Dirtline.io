import '@fontsource/barlow/latin-500.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-700.css';
import '@fontsource/barlow-condensed/latin-600-italic.css';
import '@fontsource/barlow-condensed/latin-700-italic.css';
import '@fontsource/barlow-condensed/latin-800-italic.css';
import '@fontsource/barlow-condensed/latin-900-italic.css';
import './design.css';
import './garage-update.css';
import './race-leagues.css';
import './driver-expansion.css';
import './experience.css';
import './legends-ui.css';
import './race-menu-polish.css';
import * as THREE from 'three';
import { renderMultiplayerFrame } from './gameLoop.js';
import { createBackgroundClock } from './background-clock.js';
import { createMultiplayerUI } from './multiplayer-ui.js';
import './multiplayer.css';
import { createAudio } from './audio.js';
import { createCarArt, disposeCarView, makeCarView, poseCar } from './car.js';
import { createCircuitScene } from './circuit-scene.js';
import { createRaceEffects } from './effects.js';
import { ENGINES, stagePowertrain } from './engines.js';
import { createGarageMenu } from './garage.js';
import { createGarageExtras } from './garage-extras.js';
import { advanceDailyRewards, claimDailyReward } from './daily-rewards.js';
import { FRAME_INTERVAL, GRAPHICS, graphicsScale, readGraphics, saveGraphics } from './graphics.js';
import { createHUD, element, formatTime } from './hud.js';
import { angleDelta, clamp, damp } from './math.js';
import { canUsePalette, careerReward, careerUnlocked, EVENTS, formatCredits, PALETTES, raceOpponents, loadProfile, resolvePlayerIdentity, saveProfile, scoreStars, setEngine, setPart, setTyre, timeGoal, vehicleTune } from './profile.js';
import { PLATFORM, gameplayStart, gameplayStop, showLobbyBanner, clearAllBanners, onAdState, isAdActive, canReward, requestRewardedAd } from './platform.js';
import { awardMultiplayer } from './multiplayer-build.js';
import { createLeaderboard, submitCareerScore } from './leaderboard.js';
import { DRIVERS, LAPS, PERFECT_START_WINDOW, STEP, makeRace, recover, standings, stepRace } from './race.js';
import { Circuit, COURSES } from './track.js';
import { enterPuristSpec, restorePuristSetup, puristEligibility, PURIST_LEAGUE, puristReward } from './purist.js';
import { aimSun, createGarage, reflections } from './world.js';
import { setBody } from './bodies.js';
import { applySponsorResult, claimMilestone, MILESTONES, milestoneState, selectContract } from './driver-progress.js';
import { createDriverHub } from './driver-hub.js';
import { applyReplayPoses, captureViews, createReplayRecorder } from './replay.js';
import { setLivery } from './livery.js';
import { enduranceEvent, enduranceReward } from './endurance.js';
import { garageAwards, setGarageStyle } from './experience.js';
import { createExperienceDesk } from './experience-desk.js';
import { createGarageStyling } from './garage-styling.js';
import { createPhotoMode } from './photo-mode.js';
import { applyRivalryResult, RIVALS, selectRivalChallenge } from './rivalry.js';
import { applyQuickRecord } from './quick-records.js';
import './driver-evolution.css';
import { CAREER_LAPS, objectiveChoice, objectiveProgress, objectiveComplete } from './career-objectives.js';
import { BODY_CHARACTER, BODY_REACTIONS, bodyAppearance, bodyLoadout, bodySeries, applyBodyResult, selectBodyBuild, worksUnlocked } from './body-career.js';
import { SOLO_MODES, isSoloMode, soloRaceOptions, initSoloMode, applySoloRecord, setupLabel } from './solo-modes.js';
import { createGhostStore } from './ghost-store.js';
import { createModeScene } from './mode-scene.js';
import { updateExpansionHUD, showSoloResult, updateModeChoice } from './expansion-ui.js';
import './career-map.css';
import { applyBranchReward, branchState, branchTargetTime, careerBranch } from './career-branches.js';
import './competitive.css';
import './desktop.css';
import './garage-layout.css';
import { frameGarageCar, GARAGE_ORBIT_MIN, GARAGE_ORBIT_MAX } from './garage-framing.js';
import { COMPETITIVE_MAPS, competitiveEvent, championshipOpponents } from './competitive-events.js';
import { buildTune, enterChampionship, matchBuild } from './competitive-builds.js';
import { snapshotResultContext, completedResult, applyCompletedResult, chargeDragEntry } from './competitive-results.js';
import { initCompetitiveRace, competitiveComplete } from './competitive-rules.js';
import { createCompetitiveUI } from './competitive-ui.js';
import { createDragHUD } from './drag-ui.js';
import { clearGameData } from './progression.js';

const canvas = element('scene');
const startButton = element('start-race');
const driveKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'ShiftRight']);
const clutchKey = (code) => code === 'ShiftLeft' || code === 'ShiftRight';

function bootError(message) {
  const error = element('startup-error');
  error.textContent = message;
  error.hidden = false;
  startButton.disabled = true;
  const screen = element('startup-screen');
  screen?.classList.add('startup-screen-error');
  const detail = element('startup-error-message');
  if (detail) { detail.textContent = message; detail.hidden = false; }
}

function revealGarage() {
  const screen = element('startup-screen');
  if (!screen || screen.dataset.revealing) return;
  screen.dataset.revealing = 'true';
  const imageLoads = Array.from(document.images, image => Promise.resolve().then(() => image.decode?.()));
  void Promise.allSettled([document.fonts?.ready ?? Promise.resolve(), ...imageLoads]).then(() => {
    if (!screen.isConnected) return;
    screen.classList.add('startup-screen-ready');
    window.setTimeout(() => {
      screen.classList.add('startup-screen-hidden');
      screen.addEventListener('transitionend', () => screen.remove(), { once: true });
      window.setTimeout(() => screen.remove(), 850);
    }, 1000);
  });
}

function isSoftwareRenderer(powerPreference) {
  const probe = document.createElement('canvas');
  probe.width = probe.height = 1;
  const gl = probe.getContext('webgl2', { antialias: false, powerPreference });
  if (!gl) return false;
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '';
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /swiftshader|llvmpipe|software|basic render/i.test(name);
}

function livery(profile) {
  const { paint, accent, ink } = PALETTES[profile.palette];
  return { paint, accent, ink, number: profile.number, body: profile.body, livery: profile.livery, ...bodyAppearance(profile) };
}

const appearanceKey = (profile) => `${profile.palette}/${profile.number}/${profile.equipped.aero}/${profile.body}/${JSON.stringify(profile.livery)}/${JSON.stringify(bodyAppearance(profile))}`;

function run(renderer, software, profile) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.98;
  const environment = reflections(renderer);
  const garage = createGarage(environment);
  const camera = new THREE.PerspectiveCamera(59, 1, 0.12, 1280);
  const art = createCarArt();
  advanceDailyRewards(profile);
  let graphicsQuality = readGraphics();
  let graphics = GRAPHICS[graphicsQuality];
  let tune = vehicleTune({ ...profile.equipped, tyre: profile.tyre, body: profile.body, ...bodyLoadout(profile) }, profile.engineType);
  let appearance = appearanceKey(profile);
  const views = DRIVERS.map((driver, index) => index === 0 ? makeCarView({ ...driver, ...livery(profile) }, art, tune) : makeCarView(driver, art));
  const tracks = COURSES.map((course) => new Circuit(course));
  const leaderboard = createLeaderboard(profile, tracks);
  const effects = createRaceEffects();
  const ghostStore = createGhostStore();
  let modeScene = null, abilityRequested = false;
  const audio = createAudio();
  onAdState(active => {
    clearDrivingInput();
    audio.setAdMuted(active);
    if (active) gameplayStop();
    else { lastFrame = undefined; accumulator = 0; }
  });
  const keys = new Set();
  const touchPointers = new Map();
  const clutchHeld = () => keys.has('ShiftLeft') || keys.has('ShiftRight');
  const look = new THREE.Vector3();
  const bufferSize = new THREE.Vector2();
  const chaseTarget = new THREE.Vector3();
  const garagePose = { x: 0, z: 0, yaw: 0, point: { y: 0 }, wheels: [0, 0, 0, 0], speed: 0, acceleration: 0, steer: 0, dirt: 0, braking: false };
  const countdownSeconds = 3.18;
  let garageScale = graphicsScale(graphicsQuality, window.devicePixelRatio, software);
  let raceScale = graphicsScale(graphicsQuality, window.devicePixelRatio, software, true);
  let selected = 0;
  let mode = 'garage';
  let pausedFrom = null;
  let race;
  let world;
  let worldNight = false;
  let width;
  let height;
  let countdown;
  let countdownLabel;
  let lastFrame;
  let frameDeadline;
  let nextDailyCheck = 0;
  let accumulator = 0;
  let nextHUD = 0;
  let lastLap = 0;
  let bannerEnd = 0;
  let yaw = 0;
  let garageYaw = 0.87;
  let desiredGarageYaw = garageYaw;
  const garageCarRect = { left: 0, right: 0, top: 0, bottom: 0 };
  let drag;
  let redraw = true;
  let nitroRequested = false;
  let launchRequested = false;
  let shiftRequested = 0;
  let multiplayerManual = false, multiplayerShift = 0, multiplayerShiftSequence = 0;
  let multiplayer;
  let cameraLean = 0;
  let qualifyingOrder = null;
  let contextLost = false;
  let worldQuality;
  let extras;
  let driverHub;
  let experienceDesk;
  let photo;
  let inspectingGarage = false;
  const garageStyling = createGarageStyling(garage);
  let recording = null;
  let replay = null;
  let resultCamera;
  let resultViews;
  let resultFlames;
  let raceContract = null;
  let pendingPlayerView = false;

  const competitiveTracks=new Map();
  const competitiveUI=createCompetitiveUI(profile,(id,index)=>startRace(index,null,'race',null,id),()=>saveProfile(profile));
  const dragHUD=createDragHUD();
  const ui = createHUD(tracks, (index) => {
    selected = index;
    ui.select(index);
    updateModeChoice(profile, selected);
  });
  ui.select(selected);
  updateModeChoice(profile, selected);
  ui.sound(audio.muted);

  const menu = createGarageMenu(tracks, {
    part(key, level) {
      if (mode === 'garage' && setPart(profile, key, level)) updateProfile();
    },
    engine(id) {
      if (mode !== 'garage' || !Object.hasOwn(ENGINES, id)) return;
      const notice = element('engine-notice');
      if (profile.engineType === id) {
        notice.textContent = `${ENGINES[id].name} is already fitted.`;
        return;
      }
      const wasOwned = profile.ownedEngines.includes(id);
      if (!setEngine(profile, id)) {
        const shortage = ENGINES[id].price - profile.credits;
        notice.textContent = `Need ${formatCredits(shortage)} more to buy the ${ENGINES[id].name}. Earn credits in Race.`;
        return;
      }
      notice.textContent = `${ENGINES[id].name} ${wasOwned ? 'fitted' : 'purchased and fitted'} · Engine stage ${profile.equipped.engine}. Each engine keeps its own upgrades.`;
      audio.update(null);
      updateProfile();
    },
    previewEngine() {
      if (mode === 'garage') audio.preview(tune.powertrain);
    },
    palette(index) {
      if (mode !== 'garage' || !PALETTES[index] || profile.palette === index) return;
      if (!canUsePalette(profile, index)) { extras.openDaily(); return; }
      profile.palette = index;
      updateProfile();
    },
    tyre(compound) {
      if (mode !== 'garage' || profile.tyre === compound || !setTyre(profile, compound)) return;
      updateProfile();
    },
    number(number) {
      if (mode !== 'garage') return;
      profile.number = number;
      updateProfile();
    },
    livery(patch) {
      if (mode !== 'garage' || !setLivery(profile, patch)) return false;
      updateProfile(); return true;
    },
    resetGame() {
      if (mode !== 'garage') return;
      if (!window.confirm('Start Dirtline over from a clean save? This erases all Dirtline progress, credits, cars, upgrades, daily rewards, records, settings, and saved best ghosts in this browser.')) return;
      clearGameData();
      void ghostStore.clear().finally(() => window.location.reload());
    },
    startWeekend(level) {
      if (mode === 'garage') startRace(selected, level, 'qualifying');
    },
    start(level) {
      if (mode === 'garage') startRace(selected, level);
    },
    startBranch(id) {
      const event = careerBranch(id);
      if (mode === 'garage' && event) startRace(event.course, null, 'race', null, id);
    },
    puristSpec() {
      if (mode !== 'garage') return;
      enterPuristSpec(profile);
      audio.update(null);
      updateProfile();
    },
    restoreSpec() {
      if (mode === 'garage' && restorePuristSetup(profile)) updateProfile();
    },
    startPurist() {
      if (mode === 'garage') startRace(PURIST_LEAGUE.course, null, 'race', null, 'purist');
    },
  });

  function refreshDaily() {
    if (advanceDailyRewards(profile)) updateProfile();
    else extras?.update(profile);
  }

  function applyGraphics(racing = mode !== 'garage') {
    renderer.shadowMap.enabled = graphics.shadows && (!racing || !software);
    renderer.shadowMap.type = THREE.PCFShadowMap;
    garage.environmentIntensity = graphicsQuality === 'low' ? 0.25 : 0.55;
    garage.traverse((object) => {
      if (!object.isLight || !object.shadow) return;
      const size = software ? Math.min(1024, graphics.shadowSize) : graphics.shadowSize;
      if (object.shadow.mapSize.x !== size) {
        object.shadow.map?.dispose(); object.shadow.map = null;
        object.shadow.mapSize.set(size, size);
      }
    });
    redraw = true;
  }

  extras = createGarageExtras({
    refreshDaily,
    claim() {
      if (mode !== 'garage') return null;
      const reward = claimDailyReward(profile);
      updateProfile();
      return reward;
    },
    graphics(quality) {
      if (!Object.hasOwn(GRAPHICS, quality)) return;
      graphicsQuality = quality; graphics = GRAPHICS[quality];
      garageScale = graphicsScale(quality, window.devicePixelRatio, software);
      raceScale = graphicsScale(quality, window.devicePixelRatio, software, true);
      applyGraphics(); resize();
      extras.graphics(quality, saveGraphics(quality));
    },
  });
  extras.graphics(graphicsQuality);
  driverHub = createDriverHub(art, {
    build(id,branch) {
      if (mode !== 'garage' || !selectBodyBuild(profile,id,branch)) return false;
      updateProfile(); return true;
    },
    bodyStyle(id,key,value) {
      const m=profile.bodyCareer[id]; if(mode!=='garage'||!m||!['livery','works'].includes(key))return;
      if(key==='works'&&value&&!worksUnlocked(profile,id))return;
      m[key]=value; updateProfile();
    },
    series(id) {
      const event=bodySeries(id); if(mode!=='garage'||!event||profile.body!==event.body)return;
      driverHub.close();startRace(event.course,null,'race',null,id);
    },
    rivalry(id) {
      if (mode !== 'garage' || !selectRivalChallenge(profile, id)) return false;
      updateProfile(); return true;
    },
    body(id) {
      if (mode !== 'garage' || !setBody(profile, id)) return false;
      updateProfile(); return true;
    },
    claim(id) {
      if (mode !== 'garage') return null;
      const reward = claimMilestone(profile, id, EVENTS);
      if (reward) updateProfile();
      return reward;
    },
    contract(id) {
      if (mode !== 'garage' || !selectContract(profile, id)) return false;
      updateProfile(); return true;
    },
  });

  experienceDesk = createExperienceDesk({
    endurance(id) { if (mode === 'garage' && enduranceEvent(id)) startRace(0, null, 'race', null, id); },
    tyre(id) { if (mode === 'garage' && setTyre(profile, id)) updateProfile(); },
    garageStyle(patch) { if (mode !== 'garage' || !setGarageStyle(profile, patch, EVENTS)) return false; updateProfile(); return true; },
    inspectGarage(value) { inspectingGarage = value; document.body.classList.toggle('garage-inspecting', value); resize(); },
  });
  photo = createPhotoMode({ canvas, renderer, camera,
    groundHeight:(x,z) => world?.track.groundHeight(x,z) ?? 0,
    render() { if (!world) return; world.sky.position.copy(camera.position); world.focus(camera.position.x,camera.position.z); renderer.render(world.scene,camera); },
    onExit() { element('replay-controls').hidden = false; element('replay-photo').focus({preventScroll:true}); },
  });

  function updateProfile() {
    profile.garageTrophies = garageAwards(profile, EVENTS).map(award => award.id);
    garageStyling.update(profile);
    redraw = true;
    tune = vehicleTune({ ...profile.equipped, tyre: profile.tyre, body: profile.body, ...bodyLoadout(profile) }, profile.engineType);
    const key = appearanceKey(profile);
    if (appearance !== key||pendingPlayerView) {
      if (mode !== 'garage') pendingPlayerView = true;
      else {
        const view = makeCarView({ ...DRIVERS[0], ...livery(profile) }, art, tune);
        disposeCarView(views[0], art);
        views[0] = view;
        garage.add(view.root);
        poseCar(view, garagePose, 0, true);
        appearance = key;
        redraw = true;
        pendingPlayerView = false;
      }
    }
    const saved = saveProfile(profile);
    ui.setQuickRecords(profile.quickRecords);
    updateModeChoice(profile,selected);
    menu.update(profile, saved);
    experienceDesk?.update(profile, saved);
    extras?.update(profile);
    driverHub?.update(profile);
    competitiveUI.refresh();
  }

  function resize() {
    width = Math.max(1, canvas.clientWidth);
    height = Math.max(1, canvas.clientHeight);
    renderer.setPixelRatio(mode === 'garage' ? garageScale : raceScale);
    renderer.setSize(width, height, false);
    camera.clearViewOffset();
    camera.aspect = width / height;
    if (mode === 'garage' && !inspectingGarage) {
      const portrait = camera.aspect <= 6 / 5;
      camera.fov = portrait ? 46 : 38;
      const statsRight = element('garage-stats').getBoundingClientRect().right;
      const panelLeft = element('garage-panel').getBoundingClientRect().left;
      const carCenter = portrait ? width * 0.62 : (statsRight + panelLeft) / 2;
      element('garage').style.setProperty('--garage-car-center', `${carCenter}px`);
      element('garage').style.setProperty('--garage-car-width', `${Math.max(180, panelLeft - statsRight - 40)}px`);
      garageCarRect.left = statsRight + 22; garageCarRect.right = panelLeft - 22;
      garageCarRect.top = Math.max(180, height * 0.29);
      garageCarRect.bottom = document.querySelector('.car-caption').getBoundingClientRect().top - 24;
      camera.setViewOffset(width, height, width / 2 - carCenter, portrait ? height * 0.205 : -height * 0.075, width, height);
    } else {
      camera.fov = mode === 'garage' ? 48 : camera.aspect < 1 ? 65 : 59;
      effects.resize(renderer.getDrawingBufferSize(bufferSize).y, camera.fov);
    }
    camera.updateProjectionMatrix();
    photo?.resize();
    redraw = true;
  }

  function showGarage(yieldFocus = true) {
    gameplayStop(); void showLobbyBanner();
    photo?.exit();
    inspectingGarage = false; document.body.classList.remove('garage-inspecting');
    mode = 'garage';
    modeScene?.dispose(); modeScene=null;
    views.forEach(view=>{view.root.visible=true;});
    recording = replay = null;
    element('replay-controls').hidden = true;
    if (pendingPlayerView) updateProfile();
    race = null;
    keys.clear();
    nitroRequested = false;
    launchRequested = false;
    shiftRequested = 0;
    audio.update(null);
    applyGraphics();
    garage.add(views[0].root);
    poseCar(views[0], garagePose, 0, true);
    canvas.classList.add('inspect');
    ui.scene(true);
    resize();
    if (yieldFocus) document.querySelector('.garage-nav [aria-pressed="true"]').focus({ preventScroll: true });
  }

  function preview(dt) {
    audio.previewFrame(dt);
    const motion = Math.abs(garageYaw - desiredGarageYaw) > 0.0006;
    if (!redraw && !motion) return;
    garageYaw = damp(garageYaw, desiredGarageYaw, 12, dt);
    const portrait = camera.aspect <= 6 / 5;
    const distance = inspectingGarage ? portrait ? 19 : 12.4 : portrait ? 18.0 + Math.max(0, 0.9 - camera.aspect) * 4 : 10.4 + Math.max(0, 1.65 - camera.aspect) * 2.0;
    camera.position.set(Math.sin(garageYaw) * distance, portrait ? 4.0 : 2.70, -Math.cos(garageYaw) * distance);
    camera.lookAt(0, 0.74, 0);
    if (!inspectingGarage && width >= 1000 && height >= 620 && !portrait) {
      frameGarageCar(camera, views[0], garageCarRect, width, height, garageYaw, distance);
    }
    renderer.render(garage, camera);
    redraw = false;
  }

  function rememberRenderPoses(cars) {
    for (const car of cars) {
      const previous = car.renderPrevious;
      previous.x = car.x;
      previous.y = car.verticalY??car.point.y;
      previous.z = car.z;
      previous.yaw = car.yaw;
      for (let i = 0; i < car.wheels.length; i++) {
        previous.wheels[i] = car.wheels[i];
        previous.ride[i] = car.ride[i];
      }
    }
  }

  element('body-ability').addEventListener('click',()=>{if(mode==='race')abilityRequested=true;});
  element('solo-mode').addEventListener('change',()=>updateModeChoice(profile,selected));
  function chase(dt, snap = false) {
    const car = race.multiplayer && (race.player.finished || race.player.disconnected)
      ? standings(race).find(car => !car.finished) ?? race.player : race.player;
    const velocity = Math.hypot(car.vx, car.vz);
    const renderPosition = views[car.index].root.position;
    const renderYaw = views[car.index].root.rotation.y;
    const desiredYaw = renderYaw + (car.drifting ? Math.atan2(-car.lateral, Math.abs(car.speed) + 2) * 0.32 : 0);
    yaw = snap ? desiredYaw : yaw + angleDelta(yaw, desiredYaw) * (1 - Math.exp(-dt * 6.9));
    const forwardX = -Math.sin(yaw);
    const forwardZ = -Math.cos(yaw);
    // A constant lens and following distance keep the view steady through turbo
    // and gear changes. Boost never pumps the camera zoom.
    const distance = 9.25;
    const rise = 3.65;
    const x = renderPosition.x - forwardX * distance;
    const z = renderPosition.z - forwardZ * distance;
    const cameraGround = race.track.project(x, z);
    const ground = cameraGround && cameraGround.offset < 12.4 ? cameraGround.y : race.track.groundHeight(x, z, cameraGround);
    chaseTarget.set(x, Math.max(renderPosition.y + rise, ground + 1.78), z);
    if (snap) camera.position.copy(chaseTarget);
    else camera.position.lerp(chaseTarget, 1 - Math.exp(-dt * 11.6));
    const ahead = 7.2;
    chaseTarget.set(renderPosition.x + forwardX * ahead, renderPosition.y + 0.01, renderPosition.z + forwardZ * ahead);
    if (snap) look.copy(chaseTarget);
    else look.lerp(chaseTarget, 1 - Math.exp(-dt * 11.6));
    camera.lookAt(look);
    const speedMotion = clamp((velocity - 25) / 34, 0, 1);
    const motionScale = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0.35 : 1;
    const cornerLean = clamp(-car.steer * speedMotion * 0.022 - car.lateral * 0.0012, -0.032, 0.032) * motionScale;
    cameraLean = snap ? 0 : damp(cameraLean, cornerLean, 5, dt);
    camera.rotateZ(cameraLean);
    world.sky.position.copy(camera.position);
    world.focus(renderPosition.x, renderPosition.z);
    world.precipitation?.update(car, dt, race.conditions.wetness);

    const shadowStep = 0.50;
    aimSun(world.sun, Math.round(car.x / shadowStep) * shadowStep, Math.round(car.point.y / shadowStep) * shadowStep, Math.round(car.z / shadowStep) * shadowStep);
  }

  function selectedModifier() {
    const choice = element('race-modifier').value;
    return {
      reverseGrid: choice === 'reverse-grid', limitedBoost: choice === 'limited-boost',
      reducedGrip: choice === 'low-grip', night: choice === 'night', oneCompound: choice === 'one-compound',
    };
  }

  function clearDrivingInput() {
    keys.clear(); touchPointers.clear();
    nitroRequested = launchRequested = abilityRequested = false;
    if (race && !race.multiplayer) { race.player.nitroBurst = 0; race.player.boosting = false; }
    shiftRequested = multiplayerShift = 0;
  }

  function multiplayerInput() {
    const input = {
      throttle: Number(keys.has('KeyW')), reverse: Number(keys.has('KeyS')),
      steer: Number(keys.has('KeyD')) - Number(keys.has('KeyA')),
      brake: Number(keys.has('Space')), drift: keys.has('Space'), clutch: clutchHeld(),
      nitro: nitroRequested, launch: launchRequested, manual: multiplayerManual,
      gearShift: multiplayerShift, shiftSequence: multiplayerShiftSequence,
    };
    nitroRequested = launchRequested = false;
    return input;
  }

  // Resolve only after the map scene, grid, and track collision data exist.
  function installMultiplayerRace(nextRace) {
    modeScene?.dispose(); modeScene = null;
    recording = replay = null;
    for (const id of ['body-ability', 'objective-live', 'mode-live', 'drag-hud', 'replay-controls']) element(id).hidden = true;
    raceScale = graphicsScale(graphicsQuality, window.devicePixelRatio, software, true);
    audio.enable();
    const track = nextRace.track;
    if (world?.track !== track || worldNight || worldQuality !== graphicsQuality) {
      const nextWorld = createCircuitScene(track, environment, software || !graphics.detail, false);
      for (const view of views) view?.root.removeFromParent();
      effects.root.removeFromParent(); world?.dispose();
      world = nextWorld; worldNight = false; worldQuality = graphicsQuality;
    }
    for (const view of views) { if (view) { view.root.removeFromParent(); disposeCarView(view, art); } }
    views.length = 0;
    race = nextRace; race.level = null; race.stage = 'multiplayer';
    multiplayerManual = false; multiplayerShift = 0; multiplayerShiftSequence = 0;
    for (const car of race.cars) {
      views.push(makeCarView(car.driver, art, car.tune));
      world.scene.add(views[car.index].root);
      poseCar(views[car.index], car, 0, true);
    }
    effects.reset(race.cars); world.scene.add(effects.root); world.setLights(false);
    applyGraphics(true);
    clearDrivingInput(); mode = 'race'; countdownLabel = ''; nextHUD = 0;
    canvas.classList.remove('inspect'); drag = null;
    ui.setTrack(track); ui.setEvent(null, race.goalTime, 'race', {}); ui.scene(false); ui.update(race);
    element('race-lap').closest('.stat').hidden = false;
    element('race-hud').inert = true;
    element('pause-race').hidden = true; element('pause-race').disabled = true;
    element('mp-race-exit').hidden = false;
    resize(); chase(0, true);
  }

  function restoreSinglePlayer() {
    for (const view of views) { if (view) { view.root.removeFromParent(); disposeCarView(view, art); } }
    views.length = 0; effects.root.removeFromParent();
    views.push(makeCarView({ ...DRIVERS[0], ...livery(profile) }, art, tune));
    for (const driver of DRIVERS.slice(1)) views.push(makeCarView(driver, art));
    element('pause-race').hidden = false; element('pause-race').disabled = false;
    element('mp-race-exit').hidden = true;
    ui.message('', ''); showGarage(false);
  }

  function startRace(trackIndex, level = null, stage = 'race', gridOrder = null, league = null) {
    clearAllBanners();
    const competition=competitiveEvent(league);
    if(competition?.mode==='drag') {
      if(!['garage','paused','results'].includes(mode))return;
      if(profile.credits<competition.entryFee){competitiveUI.refresh();return;}
    }
    const championship=competition?.mode==='championship'?enterChampionship(profile,league):null;
    if(competition?.mode==='championship'&&!championship)return;
    const seriesRound=championship?.results.length??0;
    const branch = careerBranch(league);
    if (branch && (level !== null || stage !== 'race' || !branchState(profile, branch, EVENTS).unlocked)) return;
    const purist = league === 'purist';
    const endurance = enduranceEvent(league);
    const solo = isSoloMode(league) ? league : null;
    const series = bodySeries(league);
    if(series && (profile.body!==series.body || series.duel && profile.bodyCareer[series.body].series.filter(id=>!bodySeries(id)?.duel).length<2))return;
    modeScene?.dispose();modeScene=null;
    if (endurance) stage = 'race';
    if (purist && !puristEligibility(profile).eligible) return;
    const event = level === null ? undefined : EVENTS[level];
    if (level !== null && (!event || level > careerUnlocked(profile))) return;
    let track = tracks[purist ? PURIST_LEAGUE.course : branch?.course ?? endurance?.course ?? series?.course ?? event?.course ?? trackIndex];
    if(competition){const id=competition.maps[championship?seriesRound:Math.max(0,Math.min(competition.maps.length-1,trackIndex))];
      if(!competitiveTracks.has(id))competitiveTracks.set(id,new Circuit(COMPETITIVE_MAPS.find(m=>m.id===id)));track=competitiveTracks.get(id);}
    if (!track) return;
    recording = stage === 'qualifying' ? null : createReplayRecorder({ preserveStart: true });
    raceContract = profile.activeContract;
    replay = null;
    element('watch-replay').hidden = true;
    element('result-extra').hidden = true;
    // Local races always start at the selected resolution, including after another session.
    raceScale = graphicsScale(graphicsQuality, window.devicePixelRatio, software, true);
    audio.enable();
    const modifiers = competition?{}:branch ? { careerBranchName: branch.name, careerBranchRoute: branch.routeName, careerBranchGoal: branch.goal } : solo ? {} : series ? { bodySeriesName:series.name, bodySeriesGoal:series.goal, bodySeriesClean:series.clean }
      : purist ? { purist: true } : endurance ? { endurance:true, wearPerLap:endurance.wearPerLap, enduranceName:endurance.name, enduranceLaps:endurance.laps } : selectedModifier();
    if (world?.track !== track || worldNight !== modifiers.night || worldQuality !== graphicsQuality) {
      const nextWorld = createCircuitScene(track, environment, software || !graphics.detail, modifiers.night);
      if (world) {
        for (const view of views) if (view.root.parent === world.scene) view.root.removeFromParent();
        effects.root.removeFromParent();
        world.dispose();
      }
      world = nextWorld;
      worldNight = modifiers.night;
      worldQuality = graphicsQuality;
    }
    applyGraphics(true);
    const raceLaps = competition?.laps??(competition?.mode==='drag'?100000:endurance?.laps ?? (purist ? PURIST_LEAGUE.laps : stage === 'qualifying' ? 1 : level !== null || series || branch ? CAREER_LAPS : LAPS));
    const drivers=series ? (series.duel ? [DRIVERS[0],{...DRIVERS[series.rival],row:0,body:series.body,style:'Exclusive body duel'}]
      : DRIVERS.map((driver,i)=>({...driver,body:i?series.body:profile.body}))) : level !== null ? DRIVERS : solo==='pursuit'
      ? DRIVERS.map((driver,i)=>i?{...driver,name:'Police '+i,paint:'#17222f',accent:i%2?'#63baff':'#ff4a58',style:'Interceptor'}:driver) : DRIVERS;
    let eventTune=tune,opponentTunes=null;
    if (league === 'multiplayer-bots') opponentTunes = Array.from({ length: 5 }, () => vehicleTune({ ...profile.equipped, tyre: profile.tyre, body: profile.body }, profile.engineType));
    if(competition){
      const build=championship?.build??{engineType:profile.engineType,body:profile.body,tyre:profile.tyre,equipped:{...profile.equipped},...bodyLoadout(profile)};
      eventTune=buildTune(build);opponentTunes=(championship?championship.opponents[seriesRound]:Array.from({length:competition.mode==='drag'?1:5},(_,i)=>matchBuild(build,null,.97+i*.012))).map(buildTune);
    }
    race = makeRace(track, { tune:eventTune, livery:{...livery(profile),body:eventTune.body}, opponentTunes,
      opponents:competition?(championship?championshipOpponents(league,seriesRound):{skill:.8,cornering:15.4,pace:1}):branch ?? (purist ? PURIST_LEAGUE.opponents : series ? {...series,skill:1,cornering:18} : raceOpponents(profile, level)), modifiers, gridOrder, laps: raceLaps,
      drivers:competition?.mode==='drag'?drivers.slice(0,2):drivers, ...(solo ? soloRaceOptions(solo,drivers) : {}) });
    if(competition){initCompetitiveRace(race,competition);if(race.drag)chargeDragEntry(profile,competition,race);race.championshipId=championship?league:null;race.seriesRun=championship?.id;race.seriesRound=seriesRound;saveProfile(profile);}
    if(competition)pendingPlayerView=true;
    snapshotResultContext(profile,race,competition?.mode??solo??'race');
    if (league === 'multiplayer-bots') race.botPractice = true;
    if(solo){
      initSoloMode(race,solo,setupLabel(profile));
      if(solo==='ghost'){
        const currentRace=race;
        ghostStore.get(tracks.indexOf(track)).then(ghost=>{if(race===currentRace)race.solo.ghost=ghost;});
      }
    }
    race.objective=level!==null?objectiveChoice(element('career-optional-objective').value):'none';
    race.objectiveEligible=level!==null&&stage!=='qualifying'&&!profile.records[level]&&!profile.objectiveAwarded[level];
    race.rivalryContext = { id: `solo-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`}`, challenge: profile.rivalry.active };
    const challenged = RIVALS.find(driver => driver.id === race.rivalryContext.challenge);
    if (challenged && !solo && !series) {
      const car = race.cars[challenged.driver];
      car.driver = { ...car.driver, style: `${car.driver.style} / Rival challenge` };
    }
    for (const car of race.cars) {
      car.renderPrevious = {
        x: car.x, y: car.point.y, z: car.z, yaw: car.yaw,
        wheels: Array.from(car.wheels), ride: Array.from(car.ride),
      };
    }
    for(const view of views)view.root.removeFromParent();
    while(views.length<race.cars.length)views.push(makeCarView(DRIVERS[views.length],art));
    for (const car of race.cars) {
      disposeCarView(views[car.index], art);
      views[car.index] = makeCarView(car.driver, art, car.tune);
    }
    race.level = level;
    race.careerBranch = branch?.id ?? null;
    race.branchContractPaid = branch ? profile.branchRecords[branch.id].contractPaid : false;
    race.series = series?.id ?? null;
    race.league = endurance ? 'endurance' : league;
    race.enduranceId = endurance?.id ?? null;
    race.stage = stage;
    race.gridOrder = gridOrder;
    race.goalTime = branch ? branchTargetTime(branch) : timeGoal(track.course, level) * (endurance ? endurance.laps / LAPS : stage === 'qualifying' ? 1 / CAREER_LAPS : 1);
    modeScene=createModeScene(race,world,views);
    effects.reset(race.cars);
    world.scene.add(effects.root);
    for (const car of race.cars) {
      const view = views[car.index];
      world.scene.add(view.root);
      poseCar(view, car, 0, true);
    }
    world.setLights(false);
    mode = race.drag ? 'race' : 'countdown';
    countdown = countdownSeconds;
    countdownLabel = '';
    accumulator = nextHUD = lastLap = bannerEnd = 0;
    canvas.classList.remove('inspect');
    drag = null;
    keys.clear();
    nitroRequested = false;
    launchRequested = false;
    shiftRequested = 0;
    qualifyingOrder = null;
    ui.setTrack(track);
    ui.setEvent(level, race.goalTime, stage, modifiers);
    if(competition){const tag=element('race-event');tag.hidden=false;tag.textContent=competition.name+(championship?` · ${seriesRound===competition.maps.length-1?'FINALE':'ROUND '+(seriesRound+1)} / ${competition.maps.length} · ${competition.laps} LAPS`:competition.mode==='drag'?` · ${competition.distance} M / TWO LANES`:` · ${competition.laps} LAPS`);}
    ui.scene(false);
    ui.update(race);
    updateExpansionHUD(race);
    dragHUD.update(race);world.setDragState?.(race.drag?.phase,competition?.distance);
    resize();
    chase(0, true);
    recording?.record(0, captureViews(views.slice(0,race.cars.length)));
  }

  function pause() {
    if (race?.multiplayer) { clearDrivingInput(); return; }
    if (mode !== 'race' && mode !== 'countdown') return;
    pausedFrom = mode;
    mode = 'paused';
    gameplayStop();
    race.player.nitroBurst = 0;
    race.player.boosting = false;
    keys.clear();
    nitroRequested = false;
    launchRequested = false;
    shiftRequested = 0;
    audio.update(null);
    ui.pause();
  }

  function resume() {
    if (mode !== 'paused') return;
    audio.enable();
    mode = pausedFrom;
    if (mode === 'race') gameplayStart();
    keys.clear();
    ui.dismissDialog();
    redraw = true;
  }

  function toggleSound() {
    audio.toggle();
    ui.sound(audio.muted);
  }

  function count(dt) {
    countdown -= dt;
    const label = countdown > 0 ? String(Math.min(3, Math.ceil(countdown))) : 'GO!';
    if (label !== countdownLabel) {
      countdownLabel = label;
      ui.message(label === 'GO!' ? 'GREEN FLAG' : 'PRESS W ON GREEN', label);
      audio.countdown(label === 'GO!');
    }
    if (countdown > 0) return;
    world.setLights(true);
    mode = 'race';
    gameplayStart();
    bannerEnd = 0.78;
  }

  function runRace(dt) {
    const controls = {
      throttle: Number(keys.has('KeyW')), reverse: Number(keys.has('KeyS')),
      steer: Number(keys.has('KeyD')) - Number(keys.has('KeyA')),
      brake: Number(keys.has('Space')), drift: keys.has('Space'), handbrake: true, clutch: clutchHeld(),
    };
    const wasBoosting = race.player.boosting;
    const hadPerfectStart = race.perfectStart;
    const wasTurboCharged = race.player.turboOn && race.player.power.pressure >= .68;
    accumulator += dt;
    while (accumulator >= STEP && (race.competitive?!competitiveComplete(race):race.player.finishTime === null)) {
      controls.ability=abilityRequested;abilityRequested=false;
      controls.nitro = nitroRequested; controls.launch = launchRequested; controls.gearShift = shiftRequested;
      nitroRequested = launchRequested = false; shiftRequested = 0;
      rememberRenderPoses(race.cars); stepRace(race, controls, STEP); accumulator -= STEP;
    }
    const player = race.player;
    if(!race.drag && !race.bodyReactionSeen && !race.solo && race.stage!=='qualifying' && BODY_REACTIONS[player.tune.body]){
      race.bodyReactionSeen=true;const reaction=BODY_REACTIONS[player.tune.body];
      ui.message(reaction.rival.toUpperCase(),reaction.start,true);bannerEnd=race.time+3.5;
    }
    if (player.boosting && !wasBoosting) audio.boost();
    if (player.turboOn && player.power.pressure >= .68 && !wasTurboCharged && race.time >= (player.turboKickCooldown ?? 0)) {
      player.turboKickUntil = race.time + 0.34;
      player.turboKickCooldown = race.time + 2.2;
      audio.turboKick();
    }
    if (race.perfectStart && !hadPerfectStart) {
      ui.message('LAUNCH BOOST', 'PERFECT START', true);
      bannerEnd = race.time + 1.68;
      audio.boost();
    }
    const renderAlpha = player.finishTime === null ? clamp(accumulator / STEP, 0, 1) : 1;
    for (const car of race.cars) poseCar(views[car.index], car, dt, false, renderAlpha);
    modeScene?.update();
    dragHUD.update(race);world.setDragState?.(race.drag?.phase,race.competitive?.distance);
    if(race.drag?.phase==='racing' && countdownLabel!=='DRAG-GO'){countdownLabel='DRAG-GO';audio.countdown(true);}
    recording?.record(race.time, captureViews(views.slice(0,race.cars.length)), player.finishTime !== null);
    effects.step(race, dt);
    if (bannerEnd > 0 && race.time >= bannerEnd) {
      ui.message('', '');
      bannerEnd = 0;
    }
    if (player.lap > lastLap && player.lap < race.laps) {
      ui.message(`LAST LAP  ${formatTime(player.lapSplit)}`, player.lap === race.laps - 1 ? 'FINAL LAP' : `LAP ${player.lap + 1}`, true);
      bannerEnd = race.time + 2.2;
      lastLap = player.lap;
    }
    audio.update(player);
    if (race.time >= nextHUD || player.finishTime !== null) {
      ui.update(race);
      updateExpansionHUD(race);
      nextHUD = race.time + 0.041;
    }
    if (race.competitive?!competitiveComplete(race):player.finishTime === null) return;
    mode = 'results'; gameplayStop();
    keys.clear();
    nitroRequested = false;
    launchRequested = false;
    shiftRequested = 0;
    ui.message('', '');
    const order = standings(race);
    const rank = order.indexOf(player) + 1;
    const qualifying = race.stage === 'qualifying';
    const completedReward=race.botPractice ? null : applyCompletedResult(profile,completedResult(race,order));
    if (race.botPractice) {
      ui.results(race, order, null, null, 0, false); element('result-extra').textContent = 'AI practice complete. Join multiplayer for placement rewards.'; element('result-extra').hidden = false;
      audio.update(null); audio.finish(rank === 1); return;
    }
    if(race.competitive){
      profile.racesCompleted++;updateProfile();competitiveUI.refresh();ui.results(race,order,null,completedReward,0,false);
      element('result-stars').hidden=true;const e=race.competitive;
      element('result-course').querySelector('b').textContent=e.name+' / '+race.track.course.name;
      element('result-summary').textContent=e.mode==='drag'?(player.falseStart?'DISQUALIFIED / FALSE START / ENTRY FORFEITED':player.winByDisqualification?'WIN / OPPONENT DISQUALIFIED':`P${rank} / Reaction ${(player.reaction??0).toFixed(3)} s / Elapsed ${(player.elapsed??0).toFixed(3)} s / ${(player.finishSpeed??0).toFixed(1)} km/h`):`P${rank} / ${formatTime(player.finishTime)}`;
      element('result-extra').textContent=`+${completedReward?.credits??0} DC / ${(completedReward?.messages??[]).join(' / ')}`;element('result-extra').hidden=false;
      const next=element('next-career');next.hidden=!race.championshipId||!profile.competitive.championships[race.championshipId].active;next.textContent='NEXT CHAMPIONSHIP ROUND';
      if (!next.hidden) next.focus({ preventScroll: true });
      element('watch-replay').hidden=!recording||recording.size<2;audio.update(null);audio.finish(rank===1);return;
    }
    const stars = qualifying || race.solo || bodySeries(race.league) ? 0 : scoreStars(rank, player.finishTime, race.goalTime, race.perfectStart);
    if(race.solo){
      const record=applySoloRecord(profile,race,tracks.indexOf(race.track));
      if(race.solo.bestGhost)ghostStore.putBest(tracks.indexOf(race.track),race.solo.bestGhost);
      updateProfile();ui.results(race,order,null,null,0,false);showSoloResult(race,record);
      element('watch-replay').hidden=!recording||recording.size<2;
      audio.update(null);audio.finish(Boolean(record?.medal));return;
    }
    if (qualifying) qualifyingOrder = order.map((car) => car.index);
    if (race.careerBranch) {
      const reward = applyBranchReward(profile, race, rank, EVENTS);
      race.branchNext = reward?.next ?? null;
      if (reward) profile.racesCompleted++;
      updateProfile();
      ui.results(race, order, null, reward, reward?.stars ?? stars);
      element('result-extra').textContent = 'Bonus route progress saved. Explore both routes for extra Dirt Credits; main championship progress stays on its own path.';
      element('result-extra').hidden = false;
      element('watch-replay').hidden = !recording || recording.size < 2;
      audio.update(null); audio.finish(Boolean(reward?.passed)); return;
    }
    const quickRecord = !qualifying && race.level === null && race.league === null
      ? applyQuickRecord(profile, tracks.indexOf(race.track), rank, player.finishTime, player.bestLap) : null;
    const tyreWear = player.tyreWear.reduce((sum, value) => sum + value, 0) / player.tyreWear.length;
    const reward = race.league === 'endurance' ? enduranceReward(profile, race.enduranceId, rank, player.finishTime)
      : race.league === 'purist' ? puristReward(profile, rank, player.finishTime)
      : race.level === null || qualifying ? null : careerReward(profile, race.level, rank, player.finishTime, race.perfectStart,
      { contactCount: player.contactCount, offTrackTime: player.offTrackTime, overtakes: player.overtakes, tyreWear,
        standings: order.map((car) => car.index), completed: true, objective: race.objective,
        cleanLaps:player.cleanLaps, slipstreamSeconds:player.slipstreamSeconds, nitroUsed:player.nitroUsed });
    const bodyMessages=applyBodyResult(profile,race,rank);
    const reaction=BODY_REACTIONS[player.tune.body];
    if(reaction&&!qualifying)bodyMessages.push(reaction.rival+': '+(rank===1?reaction.win:reaction.lose));
    if(bodySeries(race.league)){
      updateProfile();ui.results(race,order,null,null,0,false);
      element('result-stars').hidden=true;
      element('result-extra').textContent=bodyMessages.join(' / ');element('result-extra').hidden=false;
      element('result-summary').textContent+= ' / Body mastery event';
      element('watch-replay').hidden=!recording||recording.size<2;audio.update(null);audio.finish(rank===1);return;
    }
    if (!qualifying) {
      profile.racesCompleted++;
      const sponsor = applySponsorResult(profile, { contract: raceContract, finished: true, rank,
        contacts: player.contactCount, offTrack: player.offTrackTime, perfectStart: race.perfectStart });
      const rivalry = applyRivalryResult(profile, { ...race.rivalryContext,
        order: order.map(car => car.index), contacts: player.contactCount, offTrack: player.offTrackTime });
      updateProfile();
      const available = MILESTONES.filter(m => { const state = milestoneState(profile, m, EVENTS); return state.ready && !state.claimed; }).length;
      const messages = [...bodyMessages,...(rivalry?.messages ?? [])];
      messages.push(...(completedReward?.messages??[]));
      if(race.objective!=='none')messages.push('OPTIONAL OBJECTIVE: '+(objectiveComplete(race.objective,player)?'COMPLETE':'MISSED')+(reward?.objective?' / +100 DC':race.objectiveEligible?'':' / reward unavailable on repeat events'));
      if (quickRecord?.newBestTime || quickRecord?.newBestLap) {
        const marks = [quickRecord.newBestTime && `race ${formatTime(player.finishTime)}`, quickRecord.newBestLap && `lap ${formatTime(player.bestLap)}`].filter(Boolean);
        messages.push(`NEW ${race.track.course.name.toUpperCase()} PERSONAL BEST · ${marks.join(' / ')}`);
      }
      if (sponsor) messages.push(sponsor.paid ? `${sponsor.name}: contract complete! +${formatCredits(sponsor.credits)}` : `${sponsor.name}: ${profile.contracts[sponsor.id]}/${sponsor.target}`);
      if (available) messages.push(`${available} milestone reward${available > 1 ? 's' : ''} ready in Driver HQ.`);
      element('result-extra').textContent = messages.join(' · ');
      element('result-extra').hidden = !messages.length;
      if (reward?.firstClear && race.level !== null && race.level < EVENTS.length - 1) menu.selectCareer(race.level + 1);
    }
    ui.results(race, order, race.level, reward, stars, qualifying);
    element('watch-replay').hidden = !recording || recording.size < 2;
    audio.update(null);
    audio.finish(order[0] === player);
  }

  function replayCamera() {
    const target = views[race.player.index].root.position;
    const heading = views[race.player.index].root.rotation.y;
    const kind = element('replay-camera').value;
    const angle = kind === 'orbit' ? heading + .8 + (replay.time - recording.start) * .12 : heading;
    const distance = kind === 'overhead' ? 4 : kind === 'orbit' ? 11 : 9.25;
    const x = target.x + Math.sin(angle) * distance, z = target.z + Math.cos(angle) * distance;
    const ground = race.track.groundHeight(x, z);
    camera.position.set(x, Math.max(target.y + (kind === 'overhead' ? 19 : 4.2), ground + 2), z);
    camera.lookAt(target.x, target.y + .65, target.z);
    world.sky.position.copy(camera.position); world.focus(target.x, target.z);
    aimSun(world.sun, target.x, target.y, target.z);
  }
  function renderReplay(dt = 0) {
    if (!replay || !recording) return;
    if (photo.active) { photo.step(dt); world.sky.position.copy(camera.position); world.focus(camera.position.x,camera.position.z); renderer.render(world.scene,camera); return; }
    if (replay.playing) replay.time = Math.min(recording.end, replay.time + dt * replay.speed);
    if (replay.time >= recording.end) replay.playing = false;
    const poses = recording.sample(replay.time);
    if (poses) applyReplayPoses(views, poses);
    // Keep the finish-line pose visible even though the live race despawns finishers.
    views[race.player.index].root.visible = true;
    replayCamera();
    element('replay-play').textContent = replay.playing ? 'PAUSE' : 'PLAY';
    element('replay-seek').value = replay.time - recording.start;
    element('replay-time').textContent = `${formatTime(replay.time)} / ${formatTime(recording.end)} · FULL RACE`;
    renderer.render(world.scene, camera);
  }
  function enterReplay() {
    if (mode !== 'results' || race?.multiplayer || !recording || recording.size < 2) return;
    resultCamera = { position: camera.position.clone(), quaternion: camera.quaternion.clone() };
    resultViews = captureViews(views);
    resultFlames = views.map(view => view.exhaustFlames.flatMap(pipe => [...pipe.fire, ...pipe.nitro]).map(flame => ({ flame, visible: flame.visible })));
    for (const flames of resultFlames) for (const { flame } of flames) flame.visible = false;
    mode = 'replay';
    replay = { time: recording.start, speed: 1, playing: true };
    keys.clear(); audio.update(null); effects.root.visible = false;
    element('overlay').hidden = true; element('race-hud').hidden = true;
    element('replay-controls').hidden = false;
    element('replay-speed').value = '1'; element('replay-camera').value = 'chase';
    element('replay-seek').max = Math.max(.01, recording.end - recording.start);
    renderReplay(); element('replay-play').focus();
  }
  function exitReplay() {
    if (mode !== 'replay') return;
    photo.exit();
    applyReplayPoses(views, resultViews);
    for (const flames of resultFlames) for (const { flame, visible } of flames) flame.visible = visible;
    camera.position.copy(resultCamera.position); camera.quaternion.copy(resultCamera.quaternion);
    world.sky.position.copy(camera.position); world.focus(race.player.x, race.player.z);
    aimSun(world.sun, race.player.x, race.player.point.y, race.player.z);
    effects.root.visible = true;
    replay = resultViews = resultCamera = resultFlames = null;
    mode = 'results';
    element('replay-controls').hidden = true; element('race-hud').hidden = false;
    element('overlay').hidden = false; element('watch-replay').focus();
    redraw = true;
  }
  function enterPhoto() { if (mode === 'replay' && !photo.active) { replay.playing = false; element('replay-controls').hidden = true; photo.enter(); } }
  element('replay-photo').addEventListener('click', enterPhoto);
  element('watch-replay').addEventListener('click', enterReplay);
  element('replay-exit').addEventListener('click', exitReplay);
  element('replay-play').addEventListener('click', () => {
    if (!replay) return;
    if (replay.time >= recording.end) replay.time = recording.start;
    replay.playing = !replay.playing; renderReplay();
  });
  element('replay-restart').addEventListener('click', () => { if (replay) { replay.time = recording.start; replay.playing = true; renderReplay(); } });
  element('replay-speed').addEventListener('change', event => { if (replay) replay.speed = Number(event.target.value); });
  element('replay-camera').addEventListener('change', () => { if (replay) renderReplay(); });
  element('replay-seek').addEventListener('input', event => { if (replay) { replay.time = recording.start + Number(event.target.value); replay.playing = false; renderReplay(); } });

  function frame(timestamp) {
    requestAnimationFrame(frame);
    if (isAdActive()) { lastFrame = timestamp; return; }
    if (!race?.multiplayer) { if (mode === 'race' && !document.hidden) gameplayStart(); else gameplayStop(); }
    // Multiplayer consumes every display frame; its physics has a fixed step.
    if (!race?.multiplayer) {
      if (frameDeadline === undefined || timestamp - frameDeadline > 250) frameDeadline = timestamp;
      if (timestamp < frameDeadline - 0.1) return;
      frameDeadline += FRAME_INTERVAL;
      if (frameDeadline < timestamp) frameDeadline += Math.ceil((timestamp - frameDeadline) / FRAME_INTERVAL) * FRAME_INTERVAL;
    }
    const elapsed = lastFrame === undefined ? 1 / 60 : Math.max(0, (timestamp - lastFrame) / 1000);
    const dt = Math.min(elapsed, 0.25);
    lastFrame = timestamp;
    backgroundClock.tick();
    if (timestamp >= nextDailyCheck) { refreshDaily(); nextDailyCheck = timestamp + 1000; }
    if (contextLost) return;
    if (race?.multiplayer) {
      multiplayer.render(timestamp);
      if (multiplayer.session.phase === 'racing' && race.countdown <= 0 && !race.player.finished && !document.hidden) gameplayStart();
      else gameplayStop();
      renderMultiplayerFrame(multiplayer.session, race, views, dt, poseCar, effects);
      const label = race.countdown > 0 ? String(Math.ceil(race.countdown)) : race.time < 0.8 ? 'GO!' : '';
      if (label !== countdownLabel) {
        countdownLabel = label;
        ui.message(label === 'GO!' ? 'GREEN FLAG' : label ? 'GET READY' : '', label);
        if (label) audio.countdown(label === 'GO!');
      }
      world.setLights(race.countdown <= 0);
      if (timestamp >= nextHUD) { ui.update(race); nextHUD = timestamp + 40; }
      audio.update(race.player.finished ? null : race.player);
      chase(Math.min(dt, 0.05)); renderer.render(world.scene, camera);
      redraw = false; return;
    }
    if (mode === 'garage') {
      preview(dt);
      if (!contextLost) revealGarage();
      return;
    }
    if (mode === 'replay') { renderReplay(dt); return; }
    if (mode === 'paused' || mode === 'results') {
      if (redraw) renderer.render(world.scene, camera);
      redraw = false;
      return;
    }
    if (mode === 'countdown') {
      const player = race.player;
      const revving = keys.has('KeyW');
      stagePowertrain(player, revving, clutchHeld(), dt);
      count(dt);
      ui.motor(player);
      audio.update(player);
      world.precipitation?.update(player, dt, race.conditions.wetness);
      poseCar(views[player.index], player, dt);
      renderer.render(world.scene, camera);
      redraw = false;
      return;
    } else {
      runRace(dt);
    }
    chase(dt);
    renderer.render(world.scene, camera);
    redraw = false;
  }

  startButton.addEventListener('click', () => startRace(selected,null,'race',null,element('solo-mode').value==='race'?null:element('solo-mode').value));
  function toggleTransmission() {
    if (!race || !['race', 'countdown'].includes(mode) || !race.player.tune.powertrain.gears || race.player.finished) return;
    if (race.multiplayer) multiplayerManual = !multiplayerManual;
    else race.player.power.manual = !race.player.power.manual;
  }
  function requestShift(direction) {
    if (mode !== 'race' || !race || race.player.finished || !(race.multiplayer ? multiplayerManual : race.player.power.manual)) return;
    if (race.multiplayer) { multiplayerShift = direction; multiplayerShiftSequence++; }
    else shiftRequested = direction;
  }
  element('toggle-transmission').addEventListener('click', toggleTransmission);
  element('shift-down').addEventListener('click', () => requestShift(-1));
  element('shift-up').addEventListener('click', () => requestShift(1));
  element('pause-race').addEventListener('click', pause);
  const drivingGuide = element('driving-guide');
  for (const button of document.querySelectorAll('[data-driving-guide]')) button.addEventListener('click', () => drivingGuide.showModal());
  drivingGuide.querySelector('[data-guide-close]').addEventListener('click', () => drivingGuide.close());
  element('resume-race').addEventListener('click', resume);
  for (const id of ['restart-race', 'retry-race']) element(id).addEventListener('click', () => {
    if (race) startRace(race.competitive?race.competitive.maps.indexOf(race.track.course.id):tracks.indexOf(race.track), race.level, race.stage, race.gridOrder, race.enduranceId ?? race.league);
  });
  element('feature-race').addEventListener('click', () => {
    if (mode === 'results' && race?.stage === 'qualifying' && qualifyingOrder) {
      startRace(tracks.indexOf(race.track), race.level, 'feature', qualifyingOrder);
    }
  });
  element('next-career').addEventListener('click', () => {
    if(mode==='results'&&race?.championshipId){startRace(0,null,'race',null,race.championshipId);return;}
    if (mode === 'results' && race?.careerBranch && race.branchNext) {
      const next = careerBranch(race.branchNext);
      menu.selectCareer(next.id); startRace(next.course, null, 'race', null, next.id); return;
    }
    if (mode !== 'results' || race.level === null) return;
    const level = race.level + 1;
    startRace(selected, level);
    menu.selectCareer(level);
  });
  for (const id of ['exit-race', 'back-garage']) element(id).addEventListener('click', () => showGarage());
  for (const button of ui.soundButtons) button.addEventListener('click', toggleSound);

  function pressDriveKey(code, repeat = false) {
    if (mode !== 'race' && mode !== 'countdown') return;
    const fresh = !keys.has(code);
    keys.add(code);
    if (fresh && code === 'KeyW' && !repeat
      && (mode === 'race' ? race.time <= PERFECT_START_WINDOW : countdown <= 0.055)) launchRequested = true;
  }

  function releaseDriveKey(code) {
    const held = keys.delete(code);
    if (held && clutchKey(code) && !clutchHeld() && keys.has('KeyW') && mode === 'race'
      && race.player.tune.powertrain.gears && race.time <= PERFECT_START_WINDOW) launchRequested = true;
  }

  for (const button of document.querySelectorAll('[data-drive-key]')) {
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      const code = button.dataset.driveKey;
      if (touchPointers.has(event.pointerId)) return;
      touchPointers.set(event.pointerId, code);
      button.setPointerCapture(event.pointerId);
      if (code === 'Tab') {
        if (mode === 'race') nitroRequested = true;
      } else pressDriveKey(code);
    });
    const release = (event) => {
      const code = touchPointers.get(event.pointerId);
      if (!code) return;
      touchPointers.delete(event.pointerId);
      if (code !== 'Tab') releaseDriveKey(code);
    };
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('lostpointercapture', release);
  }

  window.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (document.querySelector('dialog[open]')) return;
    if (mode === 'replay') {
      if (photo.active) return;
      if (event.code === 'KeyP' && !event.repeat) { event.preventDefault(); enterPhoto(); }
      else if (event.code === 'Escape') { event.preventDefault(); exitReplay(); }
      else if (event.code === 'Space' && !event.repeat && !event.target.matches('button,select,input')) { event.preventDefault(); element('replay-play').click(); }
      return;
    }
    if (mode === 'garage' && event.target instanceof HTMLElement && event.target.matches('input, select')) return;
    if (mode === 'race' && event.code === 'Tab' && !event.shiftKey) {
      event.preventDefault();
      if (!event.repeat) nitroRequested = true;
      return;
    }
    const driving = mode === 'race' || mode === 'countdown';
    if (driving && driveKeys.has(event.code)) {
      event.preventDefault();
      pressDriveKey(event.code, event.repeat);
    }
    if (event.repeat) return;
    if (event.code === 'Escape') {
      if (mode === 'paused') resume();
      else if (driving) pause();
    } else if (event.code === 'KeyM') {
      toggleSound();
    } else if (driving && event.code === 'KeyT' && element('telemetry-toggle').offsetWidth) {
      element('telemetry-toggle').click();
    } else if(mode==='race' && !race.multiplayer && event.code==='KeyF'){event.preventDefault();abilityRequested=true;
    } else if (driving && event.code === 'KeyG') {
      event.preventDefault(); toggleTransmission();
    } else if (mode === 'race' && (event.code === 'KeyQ' || event.code === 'KeyE')) {
      event.preventDefault(); requestShift(event.code === 'KeyQ' ? -1 : 1);
    } else if (mode === 'race' && race.multiplayer && event.code === 'KeyR') {
      event.preventDefault(); if (!event.repeat) multiplayer.session.respawn();
    } else if (mode === 'race' && !race.multiplayer && event.code === 'KeyR') {
      recover(race);
      poseCar(views[race.player.index], race.player, 0, true);
      chase(0, true);
    }
  });
  window.addEventListener('keyup', ({ code }) => {
    releaseDriveKey(code);
  });
  function setFocus(active) {
    if (!active) { clearDrivingInput(); audio.update(null); gameplayStop(); }
    multiplayer.setActive(active); redraw = true;
  }
  window.addEventListener('blur', () => setFocus(false));
  window.addEventListener('focus', () => { setFocus(!document.hidden); refreshDaily(); resize(); });
  document.addEventListener('visibilitychange', () => setFocus(!document.hidden && document.hasFocus()));
  window.addEventListener('offline', () => multiplayer.offline());
  canvas.addEventListener('webglcontextlost', (event) => { event.preventDefault(); contextLost = true; });
  canvas.addEventListener('webglcontextrestored', () => { contextLost = false; redraw = true; resize(); });
  window.addEventListener('resize', resize);
  window.addEventListener('garagepanechange', resize);

  canvas.addEventListener('pointerdown', (event) => {
    if (mode !== 'garage' || event.button !== 0) return;
    // Start from the visible angle, including when the last drag is settling.
    desiredGarageYaw = garageYaw;
    drag = { id: event.pointerId, x: event.clientX };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (drag?.id !== event.pointerId) return;
    desiredGarageYaw = clamp(desiredGarageYaw + (event.clientX - drag.x) * 0.0045, GARAGE_ORBIT_MIN, GARAGE_ORBIT_MAX);
    drag.x = event.clientX;
  });
  canvas.addEventListener('lostpointercapture', () => { drag = null; });

  updateProfile();
  menu.selectCareer(Math.min(careerUnlocked(profile), EVENTS.length - 1));
  multiplayer = createMultiplayerUI({
    identity: () => ({ name: profile.displayName, portal: PLATFORM, loadout: { engineType: profile.engineType, body: profile.body, tyre: profile.tyre, equipped: { ...profile.equipped } } }),
    startBots() { startRace(selected, null, 'race', null, 'multiplayer-bots'); },
    onComplete(results, raceId, mapId, slot) {
      leaderboard.record(results, mapId, multiplayer.session.room.roster);
      const result = results.find(r => r.slot === slot);
      const reward = awardMultiplayer(profile, result, raceId, mapId);
      if (reward) { updateProfile(); void submitCareerScore(profile, result); element('multiplayer-wait-copy').textContent = `You earned ${reward.coins} DC and ${reward.xp} XP. Ready for a rematch?`; }
      gameplayStop();
    },
    tracks, clearInput: clearDrivingInput, readInput: multiplayerInput,
    onInstallRace: installMultiplayerRace, onLeave: restoreSinglePlayer,
    getCarView: car => views[car.index],
    onRemoveCar(slot, car, view) {
      if (!view || views[car.index] !== view) return;
      disposeCarView(view, art); views[car.index] = null;
    },
    onLost() { clearDrivingInput(); audio.update(null); ui.message('', ''); },
    onPhase(phase) { if (phase !== 'racing') { clearDrivingInput(); audio.update(null); gameplayStop(); } if (phase === 'loading') clearAllBanners(); if (phase === 'lobby') void showLobbyBanner(); },
  });
  const backgroundClock = createBackgroundClock((dt, timestamp) => multiplayer.tick(dt, timestamp));
  window.addEventListener('pagehide', (event) => { if (!event.persisted) { multiplayer.session.leave(); backgroundClock.stop(); } });
  showGarage(false);
  const rewardButton = element('watch-reward'); rewardButton.hidden = !canReward();
  rewardButton.addEventListener('click', async () => {
    if (mode !== 'garage' || !['idle', 'error', 'lost'].includes(multiplayer.session.phase)) return;
    rewardButton.disabled = true;
    try { await requestRewardedAd(() => { profile.credits = Math.min(9999999, profile.credits + 100); updateProfile(); }); }
    finally { rewardButton.disabled = false; }
  });
  startButton.disabled = false;
  requestAnimationFrame(frame);
}

try {
  const powerPreference = 'high-performance';
  const software = isSoftwareRenderer(powerPreference);
  const profile = await loadProfile();
  run(new THREE.WebGLRenderer({ canvas, antialias: !software, alpha: false, powerPreference }), software, profile);
  void resolvePlayerIdentity(profile);
} catch (error) {
  console.error(error);
  const detail = error instanceof Error ? error.message : String(error);
  bootError(`Dirtline could not start: ${detail}`);
}
