import '@fontsource/barlow/latin-500.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-700.css';
import '@fontsource/barlow-condensed/latin-600-italic.css';
import '@fontsource/barlow-condensed/latin-700-italic.css';
import '@fontsource/barlow-condensed/latin-800-italic.css';
import '@fontsource/barlow-condensed/latin-900-italic.css';
import './style.css';
import './design.css';
import './garage-update.css';
import './race-leagues.css';
import './driver-expansion.css';
import './experience.css';
import './legends-ui.css';
import './race-menu-polish.css';
import * as THREE from 'three';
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
import { canUsePalette, careerReward, careerUnlocked, EVENTS, formatCredits, PALETTES, raceOpponents, readProfile, resetCareerProgress, saveProfile, scoreStars, setEngine, setPart, setTyre, timeGoal, vehicleTune } from './profile.js';
import { DRIVERS, LAPS, PERFECT_START_WINDOW, STEP, makeRace, recover, standings, stepRace } from './race.js';
import { createBackgroundClock } from './background-clock.js';
import { createMultiplayerUI } from './multiplayer-ui.js';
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
import { applyCrewResult, recruitTeammate, renameTeam, RIVALS, selectRivalChallenge, teamDrivers } from './career-crew.js';
import { applyQuickRecord } from './quick-records.js';

const canvas = element('scene');
const startButton = element('start-race');
const driveKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'ShiftRight']);
const clutchKey = (code) => code === 'ShiftLeft' || code === 'ShiftRight';

function bootError(message) {
  const error = element('startup-error');
  error.textContent = message;
  error.hidden = false;
  startButton.disabled = true;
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
  return { paint, accent, ink, number: profile.number, body: profile.body, livery: profile.livery };
}

const appearanceKey = (profile) => `${profile.palette}/${profile.number}/${profile.equipped.aero}/${profile.body}/${JSON.stringify(profile.livery)}`;

function run(renderer, software) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.98;
  const environment = reflections(renderer);
  const garage = createGarage(environment);
  const camera = new THREE.PerspectiveCamera(59, 1, 0.12, 1280);
  const art = createCarArt();
  const profile = readProfile();
  advanceDailyRewards(profile);
  let graphicsQuality = readGraphics();
  let graphics = GRAPHICS[graphicsQuality];
  let tune = vehicleTune({ ...profile.equipped, tyre: profile.tyre, body: profile.body }, profile.engineType);
  let appearance = appearanceKey(profile);
  const views = DRIVERS.map((driver, index) => index === 0 ? makeCarView({ ...driver, ...livery(profile) }, art, tune) : makeCarView(driver, art));
  const tracks = COURSES.map((course) => new Circuit(course));
  const effects = createRaceEffects();
  const audio = createAudio();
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
  let drag;
  let redraw = true;
  let nitroRequested = false;
  let launchRequested = false;
  let shiftRequested = 0;
  let multiplayerManual = false;
  let multiplayerShift = 0;
  let multiplayerShiftSequence = 0;
  let cameraLean = 0;
  let qualifyingOrder = null;
  let multiplayer;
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

  const ui = createHUD(tracks, (index) => {
    selected = index;
    ui.select(index);
  });
  ui.select(selected);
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
      notice.textContent = wasOwned ? `${ENGINES[id].name} fitted.` : `${ENGINES[id].name} purchased and fitted.`;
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
    resetCareer() {
      if (mode !== 'garage' || !profile.records.some(Boolean)) return;
      if (!window.confirm('Reset Career progress? Event results, stars, event unlocks, and team championship points will be cleared. Dirt Credits, upgrades, bodies, milestone claims, sponsor and rivalry progress, recruited teammates, car setup, and Purist League results will be kept.')) return;
      resetCareerProgress(profile);
      updateProfile();
    },
    startWeekend(level) {
      if (mode === 'garage') startRace(selected, level, 'qualifying');
    },
    start(level) {
      if (mode === 'garage') startRace(selected, level);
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
    rivalry(id) {
      if (mode !== 'garage' || !selectRivalChallenge(profile, id)) return false;
      updateProfile(); return true;
    },
    teammate(id) {
      if (mode !== 'garage' || !recruitTeammate(profile, id)) return false;
      updateProfile(); return true;
    },
    teamName(name) {
      if (mode !== 'garage' || !renameTeam(profile, name)) return false;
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
    tune = vehicleTune({ ...profile.equipped, tyre: profile.tyre, body: profile.body }, profile.engineType);
    const key = appearanceKey(profile);
    if (appearance !== key) {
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
    menu.update(profile, saved);
    experienceDesk?.update(profile, saved);
    extras?.update(profile);
    driverHub?.update(profile);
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
    photo?.exit();
    inspectingGarage = false; document.body.classList.remove('garage-inspecting');
    mode = 'garage';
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
    renderer.render(garage, camera);
    redraw = false;
  }

  function rememberRenderPoses(cars) {
    for (const car of cars) {
      const previous = car.renderPrevious;
      previous.x = car.x;
      previous.y = car.point.y;
      previous.z = car.z;
      previous.yaw = car.yaw;
      for (let i = 0; i < car.wheels.length; i++) {
        previous.wheels[i] = car.wheels[i];
        previous.ride[i] = car.ride[i];
      }
    }
  }

  function chase(dt, snap = false) {
    const car = race.multiplayer && race.player.finished
      ? standings(race).find((driver) => !driver.finished && !driver.disconnected) ?? race.player : race.player;
    const velocity = Math.hypot(car.vx, car.vz);
    const renderPosition = views[car.index].root.position;
    const renderYaw = views[car.index].root.rotation.y;
    const desiredYaw = renderYaw + (car.drifting ? Math.atan2(-car.lateral, Math.abs(car.speed) + 2) * 0.32 : 0);
    yaw = snap ? desiredYaw : yaw + angleDelta(yaw, desiredYaw) * (1 - Math.exp(-dt * 6.9));
    const forwardX = -Math.sin(yaw);
    const forwardZ = -Math.cos(yaw);
    // A constant lens and following distance keep the view steady through turbo,
    // gear changes and network corrections. Boost never pumps the camera zoom.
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
    nitroRequested = launchRequested = false;
    if (race && !race.multiplayer) { race.player.nitroBurst = 0; race.player.boosting = false; }
    shiftRequested = 0;
    multiplayerShift = 0;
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

  // Render hook: the session supplies the grid/state. Only the host's
  // independent background clock advances authoritative race physics.
  function installMultiplayerRace(nextRace) {
    raceScale = graphicsScale(graphicsQuality, window.devicePixelRatio, software, true);
    audio.enable();
    const track = nextRace.track;
    if (world?.track !== track || worldNight || worldQuality !== graphicsQuality) {
      const nextWorld = createCircuitScene(track, environment, software || !graphics.detail, false);
      for (const view of views) view.root.removeFromParent();
      effects.root.removeFromParent(); world?.dispose();
      world = nextWorld; worldNight = false; worldQuality = graphicsQuality;
    }
    for (const view of views) { view.root.removeFromParent(); disposeCarView(view, art); }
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
    element('race-hud').inert = true;
    element('pause-race').hidden = true; element('pause-race').disabled = true;
    element('mp-race-exit').hidden = false;
    resize(); chase(0, true);
  }

  function restoreSinglePlayer() {
    for (const view of views) { view.root.removeFromParent(); disposeCarView(view, art); }
    views.length = 0; effects.root.removeFromParent();
    views.push(makeCarView({ ...DRIVERS[0], ...livery(profile) }, art, tune));
    for (const driver of DRIVERS.slice(1)) views.push(makeCarView(driver, art));
    element('pause-race').hidden = false; element('pause-race').disabled = false;
    element('mp-race-exit').hidden = true;
    ui.message('', ''); showGarage(false);
  }

  function startRace(trackIndex, level = null, stage = 'race', gridOrder = null, league = null) {
    const purist = league === 'purist';
    const endurance = enduranceEvent(league);
    if (endurance) stage = 'race';
    if (purist && !puristEligibility(profile).eligible) return;
    const event = level === null ? undefined : EVENTS[level];
    if (level !== null && (!event || level > careerUnlocked(profile))) return;
    const track = tracks[purist ? PURIST_LEAGUE.course : endurance?.course ?? event?.course ?? trackIndex];
    if (!track) return;
    recording = stage === 'qualifying' ? null : createReplayRecorder({ preserveStart: true });
    raceContract = profile.activeContract;
    replay = null;
    element('watch-replay').hidden = true;
    element('result-extra').hidden = true;
    // Local races always start at the selected resolution, including after another session.
    raceScale = graphicsScale(graphicsQuality, window.devicePixelRatio, software, true);
    audio.enable();
    const modifiers = purist ? { purist: true } : endurance ? { endurance:true, wearPerLap:endurance.wearPerLap, enduranceName:endurance.name, enduranceLaps:endurance.laps } : selectedModifier();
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
    const raceLaps = endurance?.laps ?? (purist ? PURIST_LEAGUE.laps : stage === 'qualifying' ? 1 : LAPS);
    race = makeRace(track, { tune, livery: livery(profile), opponents: purist ? PURIST_LEAGUE.opponents : raceOpponents(profile, level), modifiers, gridOrder, laps: raceLaps,
      drivers: level !== null ? teamDrivers(DRIVERS, profile, livery(profile)) : DRIVERS });
    race.crewContext = { id: `solo-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`}`, challenge: profile.rivalry.active, teammate: level !== null ? profile.team.teammate : null };
    const challenged = RIVALS.find(driver => driver.id === race.crewContext.challenge);
    if (challenged) {
      const car = race.cars[challenged.driver];
      car.driver = { ...car.driver, style: `${car.driver.style} / Rival challenge` };
    }
    for (const car of race.cars) {
      car.renderPrevious = {
        x: car.x, y: car.point.y, z: car.z, yaw: car.yaw,
        wheels: Array.from(car.wheels), ride: Array.from(car.ride),
      };
    }
    for (const car of race.cars.slice(1)) {
      disposeCarView(views[car.index], art);
      views[car.index] = makeCarView(car.driver, art, car.tune);
    }
    race.level = level;
    race.league = endurance ? 'endurance' : league;
    race.enduranceId = endurance?.id ?? null;
    race.stage = stage;
    race.gridOrder = gridOrder;
    race.goalTime = timeGoal(track.course, level) * (endurance ? endurance.laps / LAPS : 1);
    effects.reset(race.cars);
    world.scene.add(effects.root);
    for (const car of race.cars) {
      const view = views[car.index];
      world.scene.add(view.root);
      poseCar(view, car, 0, true);
    }
    world.setLights(false);
    mode = 'countdown';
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
    ui.scene(false);
    ui.update(race);
    resize();
    chase(0, true);
    recording?.record(0, captureViews(views));
  }

  function pause() {
    if (race?.multiplayer) {
      keys.clear();
      nitroRequested = launchRequested = false;
      shiftRequested = 0;
      return;
    }
    if (mode !== 'race' && mode !== 'countdown') return;
    pausedFrom = mode;
    mode = 'paused';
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
    while (accumulator >= STEP && race.player.finishTime === null) {
      controls.nitro = nitroRequested; controls.launch = launchRequested; controls.gearShift = shiftRequested;
      nitroRequested = launchRequested = false; shiftRequested = 0;
      rememberRenderPoses(race.cars); stepRace(race, controls, STEP); accumulator -= STEP;
    }
    const player = race.player;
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
    recording?.record(race.time, captureViews(views), player.finishTime !== null);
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
      nextHUD = race.time + 0.041;
    }
    if (player.finishTime === null) return;
    mode = 'results';
    keys.clear();
    nitroRequested = false;
    launchRequested = false;
    shiftRequested = 0;
    ui.message('', '');
    const order = standings(race);
    const rank = order.indexOf(player) + 1;
    const qualifying = race.stage === 'qualifying';
    const stars = qualifying ? 0 : scoreStars(rank, player.finishTime, race.goalTime, race.perfectStart);
    if (qualifying) qualifyingOrder = order.map((car) => car.index);
    const quickRecord = !qualifying && !race.multiplayer && race.level === null && race.league === null
      ? applyQuickRecord(profile, tracks.indexOf(race.track), rank, player.finishTime, player.bestLap) : null;
    const tyreWear = player.tyreWear.reduce((sum, value) => sum + value, 0) / player.tyreWear.length;
    const reward = race.league === 'endurance' ? enduranceReward(profile, race.enduranceId, rank, player.finishTime)
      : race.league === 'purist' ? puristReward(profile, rank, player.finishTime)
      : race.level === null || qualifying ? null : careerReward(profile, race.level, rank, player.finishTime, race.perfectStart,
      { contactCount: player.contactCount, offTrackTime: player.offTrackTime, overtakes: player.overtakes, tyreWear,
        standings: order.map((car) => car.index) });
    if (!qualifying) {
      profile.racesCompleted++;
      const sponsor = applySponsorResult(profile, { contract: raceContract, finished: true, rank,
        contacts: player.contactCount, offTrack: player.offTrackTime, perfectStart: race.perfectStart });
      const crew = applyCrewResult(profile, { ...race.crewContext, finished: true, level: race.level,
        order: order.map(car => car.index), contacts: player.contactCount, offTrack: player.offTrackTime });
      updateProfile();
      const available = MILESTONES.filter(m => { const state = milestoneState(profile, m, EVENTS); return state.ready && !state.claimed; }).length;
      const messages = [...(crew?.messages ?? [])];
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
    // Pace rendering on 120/144/165 Hz displays while keeping the fixed physics
    // steps and the multiplayer background clock independent of visual quality.
    if (frameDeadline === undefined || timestamp - frameDeadline > 250) frameDeadline = timestamp;
    if (timestamp < frameDeadline - 0.1) return;
    frameDeadline += FRAME_INTERVAL;
    if (frameDeadline < timestamp) frameDeadline += Math.ceil((timestamp - frameDeadline) / FRAME_INTERVAL) * FRAME_INTERVAL;
    const elapsed = lastFrame === undefined ? 1 / 60 : Math.max(0, (timestamp - lastFrame) / 1000);
    const dt = Math.min(elapsed, 0.25);
    lastFrame = timestamp;
    backgroundClock.tick();
    if (timestamp >= nextDailyCheck) { refreshDaily(); nextDailyCheck = timestamp + 1000; }
    if (contextLost) return;
    if (race?.multiplayer) {
      multiplayer.render(timestamp);
      const alpha = multiplayer.session.renderAlpha;
      for (const car of race.cars) poseCar(views[car.index], car, Math.min(dt, 0.05), false, alpha);
      effects.step(race, Math.min(dt, 0.05));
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
      if (redraw || revving || mode === 'race' || world.precipitation) renderer.render(world.scene, camera);
      redraw = false;
      return;
    } else {
      runRace(dt);
    }
    chase(dt);
    renderer.render(world.scene, camera);
    redraw = false;
  }

  startButton.addEventListener('click', () => startRace(selected));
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
    if (race) startRace(tracks.indexOf(race.track), race.level, race.stage, race.gridOrder, race.enduranceId ?? race.league);
  });
  element('feature-race').addEventListener('click', () => {
    if (mode === 'results' && race?.stage === 'qualifying' && qualifyingOrder) {
      startRace(tracks.indexOf(race.track), race.level, 'feature', qualifyingOrder);
    }
  });
  element('next-career').addEventListener('click', () => {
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
    } else if (driving && event.code === 'KeyG') {
      event.preventDefault(); toggleTransmission();
    } else if (mode === 'race' && (event.code === 'KeyQ' || event.code === 'KeyE')) {
      event.preventDefault(); requestShift(event.code === 'KeyQ' ? -1 : 1);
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
    if (!active) { clearDrivingInput(); audio.update(null); }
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
    drag = { id: event.pointerId, x: event.clientX, yaw: desiredGarageYaw };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (drag?.id !== event.pointerId) return;
    desiredGarageYaw = clamp(drag.yaw + (event.clientX - drag.x) * 0.0064, -0.51, 1.85);
  });
  canvas.addEventListener('lostpointercapture', () => { drag = null; });

  updateProfile();
  menu.selectCareer(Math.min(careerUnlocked(profile), EVENTS.length - 1));
  multiplayer = createMultiplayerUI(globalThis.Peer, {
    tracks, clearInput: clearDrivingInput, readInput: multiplayerInput,
    onInstallRace: installMultiplayerRace, onLeave: restoreSinglePlayer,
    onLost() { clearDrivingInput(); audio.update(null); ui.message('', ''); },
    onPhase(phase) { if (phase !== 'racing') { clearDrivingInput(); audio.update(null); } },
  });
  const backgroundClock = createBackgroundClock((dt, timestamp) => multiplayer.tick(dt, timestamp));
  window.addEventListener('pagehide', (event) => { if (!event.persisted) { multiplayer.session.room.leave(); backgroundClock.stop(); } });
  showGarage(false);
  startButton.disabled = false;
  requestAnimationFrame(frame);
}

try {
  const powerPreference = 'high-performance';
  const software = isSoftwareRenderer(powerPreference);
  run(new THREE.WebGLRenderer({ canvas, antialias: !software, alpha: false, powerPreference }), software);
} catch (error) {
  console.error(error);
  const detail = error instanceof Error ? error.message : String(error);
  bootError(`Dirtline could not start: ${detail}`);
}
