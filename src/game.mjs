import {systems,portName,route,depart,dock} from './galaxy.mjs'
import { backdropRocks } from './belt.mjs';
import {bridge} from './lobby.mjs';
import { drone } from './echoDrone.mjs'
import { driveMix } from './drive.mjs'
import { storyScene, storyHint, lengths } from './story.mjs'
let mix, aimPad=null, hologramAt=0
import { records, trials, objective, countEcho, milestones, hintEcho } from './echo.mjs';
import { Duel, duelLength } from './duel.mjs';
import { Orbit, ops, profile, guns, modules, price, purchase, settle } from './orbit.mjs';
import { orbitFrame } from './paint.mjs';
import { effectsDefaults } from './game/graphics.ts';
import { mount, unmount } from './Graphics.tsx';
import { Run, rescueLimit, fleet, elapsed, sectors, clamp } from './sim.mjs';
import { craft, draw } from './paint.mjs';
const $ = (id) => document.getElementById(id);
const stage = $('stage'),
  canvas = $('screen'),
  ctx = canvas.getContext('2d', { alpha: true }),
  panel = $('panel');
const sessionValues = new Map();
const read = (key, d) => {
  if(sessionValues.has(key)) return sessionValues.get(key);
  try {
    return JSON.parse(localStorage.getItem('lastlight:' + key)) ?? d;
  } catch {
    return d;
  }
};
function save(key, v) {
  sessionValues.set(key,v);
  try {
    localStorage.setItem('lastlight:' + key, JSON.stringify(v));
  } catch {}
}
let id = Number(read('craft', 0));
if (!Number.isInteger(id) || !fleet[id]) id = 0;
const space = $('space');
let renderer = null,
  loading = false;
let prefs = { level: read('tier', 'Auto'), effects: { ...effectsDefaults, ...read('fx', {}) } };
const levels = { Low: 'LOW', Medium: 'MOBILE_HIGH', High: 'HIGH', Ultra: 'ULTRA' };
if (!Object.hasOwn(levels, prefs.level)) prefs.level = 'Auto';
function tier() {
  return (
    levels[prefs.level] ||
    (budget <= 0.55 ? 'LOW' : touch || budget <= 0.9 ? 'MOBILE_HIGH' : 'HIGH')
  );
}
space.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  fallback();
});
space.addEventListener('webglcontextrestored', () => {
  if (!renderer && !loading) void prepare();
});
function fallback() {
  renderer = null;
  if(mode==='prefs') settings();
  space.hidden = true;
  loading = false;
}
async function prepare() {
  try {
    if (
      !window.WebGL2RenderingContext ||
      !space.getContext('webgl2', {
        alpha: false,
        antialias: false,
        powerPreference: 'high-performance',
      })
    )
      return;
    loading = true;
    const lib = await import('./engine/HyperdriveEngine.ts');
    renderer = lib.create(space);
  } catch {
    fallback();
  } finally {
    loading = false;
    if(mode==='prefs') settings();
  }
}
let sound = read('sound', true),
  radio = read('radio', true),
  high = prefs.level === 'Auto' ? !matchMedia('(pointer:coarse)').matches : prefs.level !== 'Low',
  motion = read('motion', !matchMedia('(prefers-reduced-motion:reduce)').matches);
let best = Number(read('best', 0)) || 0;
let scale = 1,
  rot = false,
  touch = false,
  game,
  mode = 'home',
  fx = [],
  shake = 0,
  caption = '',
  until = 0,
  audio,
  engine,
  volume,
  last = 0,
  delta = 0;
const music = new Audio('pulse.mp3');
music.loop = true;
music.preload = 'none';
const keys = new Set(),
  holds = new Map();
let joystick = null,
  axis = { x: 0, y: 0 },
  swipe = null,
  swipeAt = 0,
  swipeDir = 0;
function point(e) {
  const dx = e.clientX - innerWidth * 0.5,
    dy = e.clientY - innerHeight * 0.5;
  return { x: (rot ? dy : dx) / scale, y: 360 + (rot ? -dx : dy) / scale };
}
let budget = 1.5,
  slowFrames = 0,
  fastFrames = 0;
function resizeFlight() {
  const ratio = Math.min(
    budget,
    clamp(
      scale * devicePixelRatio,
      0.74,
      { Low: 0.78, Medium: 1, High: 1.2, Ultra: 1.5 }[prefs.level] ?? (high ? 1.18 : 1),
    ),
  );
  if (canvas.width === Math.round(1280 * ratio) && canvas.height === Math.round(720 * ratio))
    return;
  canvas.width = Math.round(1280 * ratio);
  canvas.height = Math.round(720 * ratio);
  ctx.setTransform(canvas.width / 1280, 0, 0, canvas.height / 720, 0, 0);
}
function adapt(dt) {
  slowFrames = dt > 0.026 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
  fastFrames = dt < 0.019 ? fastFrames + 1 : 0;
  if (slowFrames >= 8 && budget > 0.55) {
    budget = dt > 0.08 ? 0.55 : budget > 1 ? 0.9 : budget > 0.75 ? 0.75 : 0.55;
  } else if (fastFrames >= 300 && budget < 1.5) {
    budget = budget < 0.75 ? 0.75 : budget < 0.9 ? 0.9 : 1.5;
  } else return;
  slowFrames = fastFrames = 0;
  resizeFlight();
}
function fit() {
  touch =
    read('pads', false) || matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
  rot = touch && innerHeight > innerWidth;
  const w = rot ? innerHeight : innerWidth,
    h = rot ? innerWidth : innerHeight;
  scale = Math.min(w / 1280, h / 720);
  stage.style.width = '1280px';
  stage.style.height = '720px';
  stage.style.transform =
    'translate(-50%,-50%) rotate(' + (rot ? 90 : 0) + 'deg) scale(' + scale + ')';
  stage.dataset.touch = touch;
  resizeFlight();
  reset();
}
let fireTap = false,
  salvoTap = false;
const pads = new Map();
function clearAim(){
  aimPad=null
  $('fire').style.removeProperty('--dx')
  $('fire').style.removeProperty('--dy')
}
function reset() {
  clearAim()
  pads.clear();
  fireTap = salvoTap = false;
  keys.clear();
  holds.clear();
  joystick = null;
  axis.x = axis.y = 0;
  swipe = null;
  swipeAt = 0;
  swipeDir = 0;
  $('stick').firstElementChild.style.transform = '';
}
addEventListener('resize', fit);
document.addEventListener('fullscreenchange', fit);
fit();
function unlock() {
  if (!sound) return;
  try {
    if (!audio) {
      audio = new AudioContext();
      mix=driveMix(audio);
      engine = audio.createOscillator();
      volume = audio.createGain();
      volume.gain.value = 0;
      engine.type = 'triangle';
      engine.frequency.value = 53;
      engine.connect(volume).connect(mix.bus);
      engine.start();
    }
    if (audio.state === 'suspended') audio.resume().catch(() => {});
  } catch {}
}
function syncAudio() {
  $('sound').classList.toggle('muted', !sound);
  $('sound').setAttribute('aria-pressed', String(sound));
  if (sound && mode === 'run') {
    unlock();
    mix?.enable(true);
    music.volume = 0.23;
    music.play().catch(() => {});
  } else {
    mix?.enable(false);
    music.pause();
    if (volume) volume.gain.value = 0;
    stopVoice();
  }
}
function stopVoice() {
  try {
    speechSynthesis.cancel();
  } catch {}
}
function voice(s) {
  if (!sound || !radio || mode !== 'run' || !('speechSynthesis' in window)) return;
  try {
    stopVoice();
    const a = new SpeechSynthesisUtterance(s);
    a.lang = 'en-US';
    a.rate = 1.08;
    a.pitch = 0.94;
    a.volume = 0.84;
    speechSynthesis.speak(a);
  } catch {}
}
function tone(hz, end, duration, gain = 0.055, type = 'sine') {
  if (!sound || !audio) return;
  const o = audio.createOscillator(),
    v = audio.createGain(),
    now = audio.currentTime;
  o.type = type;
  o.frequency.setValueAtTime(hz, now);
  o.frequency.exponentialRampToValueAtTime(end, now + duration);
  v.gain.setValueAtTime(gain, now);
  v.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  o.connect(v).connect(audio.destination);
  o.start(now);
  o.stop(now + duration + 0.01);
}
function say(s, d = 2.6, talk = false) {
  caption = s;
  until = game.time + d;
  if (talk) voice(s);
}
function effect(type, a, life, color, label) {
  if (fx.length > 250) fx.splice(0, 50);
  fx.push({
    type,
    x: a.x,
    y: a.y,
    age: 0,
    life,
    color,
    label,
    vx: (Math.random() - 0.5) * 167,
    vy: (Math.random() - 0.6) * 139,
    to: game.boss?.x || 0,
  });
}
const phases = ['Break the generators', 'Dodge the solar beam', 'Destroy the exposed core'];
function event(k, a) {
  const g = game;
  switch (k) {
    case 'gate':
      tone(420 + a * 120, 1120, 0.2, 0.055);
      break;
    case 'decoded':
      pilot.echoes |= 1 << a;
      persist();
      g.decoded = a;
      g.showUntil = g.time + 7;
      tone(390, 1260, 0.5, 0.065);
      say(records[a][1], 6, true);
      break;
    case 'wave':
      say(a, 2, true);
      tone(220, 580, 0.4);
      break;
    case 'alert':
      tone(930, 380, 0.44);
      break;
    case 'parry':
      tone(350, 1160, 0.38);
      say(g.job?.kind==='storm'?'Shock front cleared':'Missile evaded   +200', 1.1);
      break;
    case 'salvo':
      tone(180, 45, 0.45, 0.12, 'sawtooth');
      break;
    case 'pickup':
      tone(660, 1280, 0.18);
      effect('ring', a, 0.37, '#74ffff');
      if (a.rescue) say('12 survivors aboard', 1.4);
      break;
    case 'warning':
      tone(440, 900, 0.55);
      say('Flare incoming. Cover transport ' + a.id, 2, true);
      break;
    case 'open':
      tone(168, 730, 0.35);
      break;
    case 'save':
    case 'counter': {
      const perfect = k === 'counter',
        convoy = !!a.id;
      effect('flare', a, 0.46, '#6bfff6');
      effect('ring', a, 0.8, '#87ffff');
      if (perfect) effect('counter', a, 0.7, '#70ffff');
      say(
        (perfect ? 'PERFECT COUNTER  ·  ' : '') +
          (convoy ? a.lives + ' lives protected' : 'Beam reflected'),
        2.8,
      );
      voice(perfect ? 'Perfect counter.' : a.lives + ' lives protected.');
      tone(240, 1250, 0.75, 0.1);
      break;
    }
    case 'lost':
      effect('flare', a, 0.42, '#ff7831');
      event('burst', a);
      say('Transport ' + a.id + ' lost', 2.5, true);
      break;
    case 'hit':
      shake = 8;
      tone(116, 24, 0.4, 0.12, 'sawtooth');
      effect('ring', a, 0.23, '#ff483c');
      break;
    case 'burst':
      shake = 3;
      tone(94, 17, 0.5, 0.15, 'triangle');
      effect('ring', a, 0.43, '#ff9923');
      for (let i = 0; i < (high ? 19 : 8); i++)
        effect('particle', a, 0.32 + Math.random() * 0.53, i % 2 ? '#ffd667' : '#ff6437');
      break;
    case 'spark':
      for (let i = 0; i < 3; i++) effect('particle', a, 0.19, '#80edff');
      break;
    case 'gun':
      if(sound && mix?.fire(g?.orbital?g.config.gun:0)) break;
      tone([730, 980, 485, 1130, 665, 520, 894][id], 100, 0.1, 0.024, 'triangle');
      break;
    case 'graze':
      effect('pop', a, 0.72, '#85efff', '+250');
      tone(600, 980, 0.14);
      break;
    case 'dodge':
      say('Perfect dodge   +500', 0.85);
      tone(425, 1050, 0.28);
      break;
    case 'roll':
      tone(340, 45, 0.4, 0.07, 'triangle');
      break;
    case 'radio':
      say(a, 3, true);
      break;
    case 'aim':
      tone(910, 340, 0.5);
      break;
    case 'beam':
      effect('beam', { x: a, y: 0 }, 0.3, '#ff5f26');
      tone(220, 27, 0.48, 0.13, 'sawtooth');
      break;
    case 'phase':
      say(phases[a], 2.8);
      voice(a ? phases[a] : 'That is the Sun Eater. Destroy its generators.');
      tone(132, 36, 1.8, 0.12, 'sawtooth');
      break;
    case 'sector':
      say('Sector 0' + (a + 1) + '   /   ' + sectors[a], 1.9);
      tone(166, 634, 0.5);
      break;
    case 'choice':
      tone(310, 860, 0.24);
      break;
  }
}
function icon(target, i) {
  const mini = document.createElement('canvas');
  mini.width = 184;
  mini.height = 142;
  mini.style.cssText = 'width:100%;height:100%;object-fit:contain;pointer-events:none';
  target.replaceChildren(mini);
  craft(mini.getContext('2d'), i, 92, 63, 1.04, 0);
}
const pilot = profile(read('campaign', {}));
let selected = Math.min(2, pilot.cleared);
function persist() {
  save('campaign', pilot);
}
function rank() {
  return (
    'LV ' +
    (1 + Math.floor(pilot.xp / 500)) +
    '    /    ' +
    pilot.xp +
    ' XP    /    ' +
    pilot.credits +
    ' CR'
  );
}
function blockBehindDialog(block) {
  $('home').inert=block;
  $('hud').inert=block;
}
const deck=bridge($('orbitDeck'));
function shipStatus(){
  $('active').textContent=fleet[id][0];
  $('variant').textContent='0'+(id+1)+' / 07   ·   '+fleet[id][1];
  $('shipSelect').style.setProperty('--livery',fleet[id][4]);
  icon($('shipIcon'),id);
}
for(const [buttonId,dir] of [['prevShip',-1],['nextShip',1]]){
  act(buttonId,()=>{
    id=(id+dir+fleet.length)%fleet.length;
    save('craft',id);
    shipStatus();
  })
}
function home() {
  blockBehindDialog(false);
  stage.classList.remove('orbital', 'launching', 'dueling');
  $('rank').textContent = rank();
  canvas.style.transform = space.style.transform = '';
  unmount();
  space.hidden = true;
  game = null;
  mode = 'home';
  reset();
  syncAudio();
  stage.classList.remove('flying');
  $('modal').hidden = $('hud').hidden = true;
  $('home').hidden = $('tools').hidden = false;
  shipStatus();
  $('best').textContent = String(best).padStart(6, '0');

}
function act(key, f) {
  $(key).onclick = () => {
    unlock();
    tone(480, 820, 0.12, 0.04);
    f();
  };
}
function button(key, title, cls = '') {
  return '<button class="' + cls + '" id="' + key + '">' + title + '</button>';
}
function modal(type, kicker, title, body, back) {
  unmount();
  blockBehindDialog(true);
  mode = type;
  reset();
  syncAudio();
  $('modal').hidden = false;
  $('tools').hidden = true;
  panel.innerHTML =
    (back ? '<button class="close" id="close" aria-label="Close">×</button>' : '') +
    '<small>' +
    kicker +
    '</small><h2 id="title">' +
    title +
    '</h2>' +
    body;
  panel.scrollTop = 0;
  if (back) act('close', back);
  panel.querySelector('button:not(.close)')?.focus({ preventScroll: true });
}
let showcase,
  heading = 0,
  drag = null,
  renderedAt = -1;
function hangarLink(step=0){
  hologramAt=0
  const lines=[
    'I picked up a distress call inside your engine noise. The voice gave me your ship ID before you landed.',
    'It came through the ice at Frostline. The signal repeats every time a ship enters the Iona gate. Want to trace it?',
    'The recording is eleven minutes ahead of us. If we get to Frostline in time, maybe we can keep it from happening.'
  ]
  modal('dock',fleet[id][0]+'   /   Hangar link','Echo 07',
    '<div class="hangarComms"><canvas id="echoPilot" width="400" height="360" aria-label="Echo 07"></canvas><b>ECHO 07   /   BAY 07</b></div><p>'+lines[step]+'</p><div class="row">'+
    button('reply',['Where did it come from?','Check the timestamp','Plot Frostline'][step],'primary')+button('hangarBack','Hangar')+'</div>',hangar)
  act('reply',()=>step===2?galaxy(1,4):hangarLink(step+1))
  act('hangarBack',hangar)
}

function planetary(sector,target){
  const sys=systems[sector],back=()=>galaxy(sector,target)
  const worlds=[['Lumen','Rook','Aster'],['Vesper','Rime','Thale'],['Caldera','Coal','Pyra']][sector]
  modal('system',sys.name+'   /   Planetary chart','System map',
    '<div class="orrery" style="--sun:'+sys.color+'"><i></i><i></i><i></i><b></b>'+
    worlds.map((world,i)=>'<button id="world'+i+'" aria-pressed="'+(target===sector*3+i)+'"><em></em>'+world+'<small>'+sys.ports[i]+(pilot.port===sector*3+i?' · Docked':'')+'</small></button>').join('')+
    '</div><p>Select a planet to plot a course to its orbital station.</p>'+button('returnChart','Galaxy map'),back)
  worlds.forEach((_,i)=>act('world'+i,()=>galaxy(sector,sector*3+i)))
  act('returnChart',back)
}

function equipmentLesson(back,step=0){
  const prompts=['Inspect the missile slot. You can carry one launcher at a time.',
    'Compare the two launchers. Fit the higher damage model in this practice slot.',
    'The ring turns gold when you have a lock. Launch a practice missile.',
    'Target destroyed. Buy the Kestrel at a station for 250 CR. You can then switch launchers for free.']
  const next=()=>equipmentLesson(back,step+1)
  modal('equipment','Simulation   /   No credits spent','Missile training',
    '<div class="trainingTarget step'+step+'"><i></i><b></b><strong>'+['SLOT 01','STANDARD   /   88','KESTREL   /   LOCKED','126 DAMAGE'][step]+'</strong></div><p>'+prompts[step]+'</p><div class="row">'+
    (step===1?button('standard','Standard · 88'):'')+button('practice',['Inspect slot','Kestrel · 126','Launch missile','Finish'][step],'primary')+button('stopTraining','Exit')+'</div>',back)
  if(step===1)act('standard',()=>{panel.querySelector('p').textContent='Standard deals 88 damage. Select Kestrel to reach 126.'})
  act('practice',step===3?back:next)
  act('stopTraining',back)
}

function flightSchool(){
  const sim=new Orbit(id,3,pilot)
  sim.skip()
  modal('school','Flight school   /   01','Boost capacity',
    '<div class="reserve"><meter min="0" max="100" value="100" id="tank"></meter><strong id="tankText">100%</strong></div><p id="tip">Try a boost. The left arc in flight shows the same reserve.</p><div class="row">'+button('burst','Boost','primary')+button('rest','Recharge')+button('nextLesson','Auto fire')+button('leaveSchool','Hangar')+'</div>',hangar)
  function step(boost){
    for(let i=0;i<60;i++)sim.tick(1/60,{boost,brake:!boost})
    $('tank').value=sim.thrust
    $('tankText').textContent=Math.round(sim.thrust)+'%'
    $('tip').textContent=sim.dry?'Boost overheated. Recharge to 25% to restart.':boost?'Boost drains 30% per second. Release it in flight to recharge.':'Charge restored. In flight, release Boost to recover automatically.'
    $('burst').disabled=!!sim.dry
    $('rest').disabled=sim.thrust>=100
  }
  $('rest').disabled=true
  act('burst',()=>step(true))
  act('rest',()=>step(false))
  act('nextLesson',aimSchool)
  act('leaveSchool',hangar)
}
function aimSchool(){
  modal('school','Flight school   /   02','Automatic fire',
    '<div class="trainingTarget" id="trainer"><i></i><b></b><strong id="shot">WAITING FOR TARGET</strong></div><p id="tip">Move the sight to the red target. Auto fires when aligned. Leave the fire button alone.</p><div class="row">'+button('leftAim','Aim left')+button('rightAim','Aim right')+button('gearLesson','Equipment')+button('leaveSchool','Hangar')+'</div>',hangar)
  let x=0
  function track(dir){
    x=clamp(x+dir,-2,2)
    $('trainer').style.setProperty('--aim',50+15*x+'%')
    $('trainer').classList.toggle('acquired',x===2)
    $('shot').textContent=x===2?'AUTO FIRE   /   HIT':'WAITING FOR TARGET'
    if(x===2){
      tone(1050,120,.18)
      $('tip').textContent='Hit confirmed. Keep tracking to fire again. Choose Auto in Loadout or during flight.'
    }else $('tip').textContent='Out of alignment. Move the sight right until it surrounds the target.'
  }
  act('leftAim',()=>track(-1))
  act('rightAim',()=>track(1))
  act('gearLesson',()=>equipmentLesson(aimSchool))
  act('leaveSchool',hangar)
}

function hangar() {
  modal(
    'hangar',
    'Flight deck    /    07 ships',
    'Choose your ship',
    '<div id="ships"></div><canvas id="display" width="1024" height="300"></canvas><div id="description"></div><div class="row">' +
      button('fly', 'Campaign', 'primary') + button('school','Flight school')+button('comms','Echo 07')+
      button('back', 'Done') +
      '</div>',
    home,
  );
  drag = null;
  heading = 0.56;
  const display = $('display');
  display.onpointerdown = (e) => {
    display.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: point(e).x, heading };
  };
  display.onpointermove = (e) => {
    if (drag?.id === e.pointerId) heading = drag.heading + (point(e).x - drag.x) * 0.012;
  };
  display.onlostpointercapture = () => {
    drag = null;
  };
  fleet.forEach(([name], i) => {
    const btn = document.createElement('button');
    btn.setAttribute('aria-label', name);
    icon(btn, i);
    $('ships').append(btn);
    btn.onclick = () => {
      id = i;
      save('craft', i);
      refresh();
      tone(420 + i * 25, 890, 0.14);
    };
  });
  function refresh() {
    const [name, role, ability, desc, col] = fleet[id];
    [...$('ships').children].forEach((b, i) => b.setAttribute('aria-pressed', String(i === id)));
    $('description').innerHTML =
      '<h3 style="color:' +
      col +
      '">' +
      name +
      ' · ' +
      role +
      '</h3><p><strong>' +
      ability +
      '</strong> — ' +
      desc +
      '</p>';
  }
  refresh();
  act('fly', campaign);
  act('school',flightSchool)
  act('comms',()=>hangarLink())
  act('back', home);
}
function guide() {
  modal(
    'guide',
    'Pilot briefing',
    'Flight manual',
    `
 <p><strong>Campaign.</strong> Follow the relay. Defeat the flagship in Quick Ops. In Story, choose missions at docks and return to Solace Yard after the boss. ${touch?'Steer left, drag Fire to aim and tap Missile on lock.':'F fires guns, R launches locked missiles, X brakes.'} Spend credits in Loadout.</p><p><strong>Free flight.</strong> Clear four waves per station. Select a station with ${touch ? 'Station' : 'N'}. Hold ${touch ? 'Brake' : 'X'} to stop. Clear a station to unlock Return. Revisit it for repairs.</p><p><strong>Fleet rescue.</strong> Keep enemies ahead of you for automatic fire. Dodge red shots. Cyan triangles recharge your shield. Gold SOS pods save 12 survivors.</p>
 <p><strong>Cast your shadow.</strong> Move left or right above the marked transport. Hold Eclipse until the flare strikes. Blue means covered. Release to recharge. Time it in the final half-second for a counter.</p>
 <p><strong>Escape.</strong> Align with the Sun Eater to fire. Reflect beams, destroy its core, then stay in the exit lane with at least three transports.</p>
 <p>${touch ? 'Left pad to steer · hold Boost or Eclipse on the right · double swipe left or right on the flight area to roll.' : 'WASD or arrows to fly · Space to shield · Shift to boost · Q / E to roll · Esc to pause.'}</p>
 <p><strong>Duel.</strong> Win the most rounds in six minutes against a friend or AI. Track to fire. Shield just before a flare to reflect damage.</p>
 <small>Landscape · Modern browser · Touch or keyboard · No install · WebGL 2 for 3D</small>
 <div class="row">${button('go', 'Campaign', 'primary') + button('saveFleet','Fleet rescue')}${button('back', 'Back')}</div>`,
    home,
  );
  act('go', campaign);
  act('saveFleet', () => start());
  act('back', home);
}
function settings() {
  const back = game ? pause : home;
  const row = (label, key, val) =>
    `<div class="line">${label}<button id="${key}" aria-label="${label}" aria-pressed="${val}">${val?'On':'Off'}</button></div>`;
  modal(
    'prefs',
    'System',
    'Settings',
    '<div id="gfx"></div>' +
      row('Music & sound', 'audio', sound) +
      row('Radio voice · device dependent', 'voice', radio) +
      row('Camera shake & idle motion', 'motion', motion) +
      row('Show frame rate', 'fps', read('fps', false)) +
      row('Force touch controls on desktop', 'pads', read('pads', false)) +
      '<div class="row">' +
      button('done', 'Done', 'primary') + button('credits','Credits') +
      '</div>',
    back,
  );
  mount($('gfx'), prefs, renderer ? 'WebGL 2' : loading ? 'Loading' : 'Canvas', (p) => {
    prefs = p;
    save('tier', p.level);
    save('fx', p.effects);
    budget = 1.5;
    high = p.level==='Auto' ? !matchMedia('(pointer:coarse)').matches : p.level!=='Low';
    resizeFlight();
  });
  function toggle(key, f) {
    act(key, () => {
      const v = f();
      save(key === 'audio' ? 'sound' : key === 'voice' ? 'radio' : key, v);
      $(key).textContent = v ? 'On' : 'Off';
      $(key).setAttribute('aria-pressed',String(v));
      syncAudio();
    });
  }
  toggle('pads', () => {
    const v = !read('pads', false);
    save('pads', v);
    fit();
    return v;
  });
  toggle('fps', () => {
    const v = !read('fps', false);
    $('perf').hidden = !v;
    return v;
  });
  toggle('audio', () => (sound = !sound));
  toggle('voice', () => (radio = !radio));
  toggle('motion', () => (motion = !motion));
  act('credits', () => {
    modal('credits','Hyperdrive Eclipse','Credits',
      '<p>Built in ChatGPT. Original score, engine, boost and cannon sounds created with Sound.</p><p>3D graphics by Three.js. Settings built with React, React DOM and Scheduler.</p><p>Type by the Orbitron and Barlow project authors.</p><p class="notices"><a target="_blank" rel="noopener" href="third-party.txt">Software licences</a> · <a target="_blank" rel="noopener" href="orbitron-LICENSE.txt">Orbitron</a> · <a target="_blank" rel="noopener" href="barlow-condensed-LICENSE.txt">Barlow</a></p><div class="row">'+button('toPrefs','Settings','primary')+'</div>',settings);
    act('toPrefs',settings);
  });
  act('done', back);
}
function fullState(){
  const on=Boolean(document.fullscreenElement);
  $('full').setAttribute('aria-label',on?'Exit fullscreen':'Fullscreen');
  $('full').setAttribute('aria-pressed',String(on));
}
document.addEventListener('fullscreenchange',fullState);
async function fullscreen() {
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
      return;
    }
    if (document.fullscreenEnabled) await document.documentElement.requestFullscreen();
    if (touch && document.fullscreenElement) await screen.orientation?.lock?.('landscape').catch(()=>{});
  } catch {
    if(mode==='home') {
      $('fullNote').hidden=false;
      setTimeout(()=>$('fullNote').hidden=true,3500);
    }
  } finally { fullState(); }
}
function echoStrip(bits) {
  return (
    '<div class="echoStrip">' +
    records.map((_, i) => '<i class="' + ((bits >> i) & 1 ? 'lit' : '') + '"></i>').join('') +
    '</div>'
  );
}
function archive() {
  const n = countEcho(pilot.echoes);
  modal(
    'archive',
    'Echo 07    /    ' + n + ' of 9',
    'Flight recordings',
    echoStrip(pilot.echoes) +
      '<p>' +
      (n === 9
        ? 'Two ships launch. Echo 07 now flies with you on every campaign and patrol.'
        : 'Trace signals after waves 1, 4 and 7 in each sector. Recover all nine to bring a wingmate home.') +
      '</p><div class="echoGrid">' +
      records
        .map(([title, story], i) => {
          const found = pilot.echoes & (1 << i);
          return (
            '<article class="' +
            (found ? 'found' : '') +
            '"><small>0' +
            (i + 1) +
            '   /   ' +
            ops[Math.floor(i / 3)][0] +
            '</small><b>' +
            (found ? title : 'Encrypted') +
            '</b><span>' +
            (found ? story : 'After wave ' + milestones[i % 3] + ' · ' + trials[i % 3][0]) +
            '</span></article>'
          );
        })
        .join('') +
      '</div><div class="row">' +
      button('archiveBack', 'Operations', 'primary') +
      '</div>',
    campaign,
  );
  act('archiveBack', campaign);
}
function intercept() {
  const g = game,
    i = g.fragment,
    [name, , reward] = trials[i % 3];
  const last =
    i > 0 && g.echoes & (1 << (i - 1))
      ? records[i - 1][1]
      : 'A second ship is broadcasting your call sign.';
  modal(
    'echo',
    'Echo 07    /    Transmission 0' + (i + 1),
    name,
    echoStrip(g.echoes) +
      '<p class="intercept">' +
      last +
      '</p><p>' +
      objective(i % 3, g.op) +
      ' Failure costs 35 solar energy.</p><div class="row">' +
      button(
        'trace',
        'Trace signal<span>Recover a recording. ' + reward + ' Active for this flight.</span>',
        'pick primary',
      ) +
      button(
        'refuel',
        'Resupply<span>Skip this signal. Restore 20 hull and refill solar and boost.</span>',
        'pick',
      ) +
      '</div>',
  );
  for (const [j, key] of ['trace', 'refuel'].entries())
    act(key, () => {
      if (game === g && g.choice === 'echo') {
        g.choose(j);
        resume();
      }
    });
}

function galaxy(sector=Math.floor(pilot.port/3),target=sector*3){
  const sys=systems[sector], trip=route(pilot.port,target,true)
  const nodes=(labels,active,offset)=>labels.map((name,i)=>{
    const n=i+offset
    return '<button id="node'+n+'" aria-pressed="'+(active===n)+'" style="--star:'+systems[offset?sector:i].color+'"><i></i>'+name+'<small>'+(offset?(pilot.port===sector*3+i?'DOCKED':'STATION 0'+(i+1)):(Math.floor(pilot.port/3)===i?'LOCAL':'WARP LINK'))+'</small></button>'
  }).join('')
  modal('galaxy',rank()+'   /   Docked at '+portName(pilot.port),'Galaxy map',
    '<div class="starChart"><div class="systems">'+nodes(systems.map(s=>s.name),sector,0)+'</div><div class="ports">'+nodes(sys.ports,target%3+3,3)+'</div></div>'+
    (trip?'<p><strong>'+portName(target)+'</strong>   /   '+(trip.warp?'Warp':'Local')+'   ·   '+trip.cargo+'   ·   '+trip.limit+'s   ·   Up to '+trip.reward+' CR</p>':
    '<p>Select a system and station. Fly freely or carry cargo for credits.</p>')+
    '<div class="row">'+(trip?button('contract','Delivery','primary')+button('jump','Fly there'):'')+button('systemView','System map')+button('base','Station')+button('back','Home')+'</div>',home)
  systems.forEach((_,i)=>act('node'+i,()=>galaxy(i)))
  sys.ports.forEach((_,i)=>act('node'+(i+3),()=>galaxy(sector,sector*3+i)))
  act('back',home)
  act('base',()=>station())
  act('systemView',()=>planetary(sector,target))
  if(!trip)return
  act('jump',()=>start(true,true,false,route(pilot.port,target,false)))
  act('contract',()=>{
    const back=()=>galaxy(sector,target)
    modal('dispatch',portName(pilot.port)+'   /   Cargo office','Delivery to '+portName(target),
      '<div class="hangarComms"><b>'+sys.name.toUpperCase()+'   /   PRIORITY LINK</b></div><p>'+sys.line+'</p><p><strong>10 crates · '+trip.cargo+' · '+trip.limit+' seconds</strong><br>Boost through the gold gates. Hull damage reduces payout. The clock pauses in warp.</p><p>Up to '+trip.reward+' CR   /   120 XP</p><div class="row">'+button('take','Accept and fly','primary')+button('back','Back')+'</div>',back)
    act('take',()=>start(true,true,false,trip))
    act('back',back)
  })
}
function station(report=''){
  const sys=systems[Math.floor(pilot.port/3)]
  modal('port',rank()+'   /   '+sys.name,portName(pilot.port),
    '<div class="hangarComms"><b>DOCKING BAY   /   '+fleet[id][0].toUpperCase()+'</b></div><p>'+ (report||sys.line)+'</p>'+
    '<div class="row">'+button('map','Galaxy map','primary')+button('trade','Merchant')+button('upgrade','Loadout')+button('talk','Comms')+button('back','Home')+'</div>',home)
  act('map',()=>galaxy())
  act('upgrade',()=>outfit(()=>station()))
  act('back',home)
  act('talk',()=>station(['Mira · Every shipment buys us another hour. The Ember pilots can guide you through the outer belt.','Ishaan · We found a second signal inside the ice. It repeats your flight code.','Vale · The search array caught a fourth beacon. It belongs to the missing pilot from Bay 07.'][Math.floor(pilot.port/3)]))
  act('trade',merchant)
}
function merchant(){
  modal('merchant',rank()+'   /   Equipment','Kestrel launcher',
    '<p>Missile slot   /   '+(pilot.equipped?'Kestrel installed':'Standard installed')+'</p><p>Standard   ·   88 damage<br>Kestrel   ·   126 damage</p><p>Hold the target inside the reticle until the ring turns gold, then '+(touch?'tap Missile':'press R')+'. Available in campaign and patrol.</p>'+
    '<div class="row"><button class="primary" id="install" '+(!pilot.launcher&&pilot.credits<250?'disabled':'')+'>'+(pilot.launcher?pilot.equipped?'Equip standard':'Equip Kestrel':'Buy and equip · 250 CR')+'</button>'+button('learnSlot','Training')+button('back','Station')+'</div>',()=>station())
  act('learnSlot',()=>equipmentLesson(merchant))
  act('install',()=>{
    if(!pilot.launcher){
      if(pilot.credits<250)return
      pilot.credits-=250
      pilot.launcher=true
    }
    pilot.equipped=!pilot.equipped
    persist()
    merchant()
  })
  act('back',()=>station())
}
function weaponStats(){
  const [, ,delay,base,cost]=guns[pilot.gun]
  const damage=n=>(base*fleet[id][6]*(1+.115*n)).toFixed(1)
  const level=pilot.mods[0]
  return '<p>Lv '+(level+1)+'/5   ·   '+damage(level)+(level<4?' → '+damage(level+1):'')+' damage   ·   '+(1/delay).toFixed(1)+' shots/s   ·   '+cost+' charge/shot</p>'
}

function campaign() {
  modal(
    'chart',
    rank(),
    'Operations',
    `<div class="oplist">${ops.map(([title, , reward], i) => `<button id="op${i}" aria-pressed="${i === selected}" ${i > pilot.cleared ? 'disabled' : ''}><small>0${i + 1} / ${i > pilot.cleared ? 'Locked' : i < pilot.cleared ? 'Cleared' : 'Active'}</small><b>${title}</b><span>${reward} CR</span></button>`).join('')}</div>
 <p><strong>Story · ${lengths[selected]} waves</strong> · Rescue, infiltration, escort and a return to port.</p><p>Quick Ops · ${ops[selected][1]}</p><p>Ion pulse · Boost or roll. Missile · Shield. Violet nodes · Destroy to expose the boss.</p><p><strong>${fleet[id][0]}</strong>   /   ${guns[pilot.gun][0]}   /   ${pilot.auto ? 'Auto fire' : 'Manual fire'}</p><div class="row">${button('begin', 'Story', 'primary') + button('quick','Quick Ops') + button('equip', 'Loadout') + button('archive', 'Echo 07 · ' + countEcho(pilot.echoes) + '/9') + button('return', 'Back')}</div>`,
    home,
  );
  ops.forEach((_, i) =>
    act('op' + i, () => {
      if (i <= pilot.cleared) {
        selected = i;
        campaign();
      }
    }),
  );
  act('archive', archive);
  act('begin', () => start(true,false,true));
  act('quick',()=>start(true));
  act('equip', () => outfit(campaign));
  act('return', home);
}
function outfit(back) {
  modal(
    'armory',
    rank(),
    'Combat loadout',
    `<div class="oplist">${guns.map(([title, desc], i) => `<button id="gun${i}" aria-pressed="${pilot.gun === i}"><b>${title}</b><span>${desc}</span></button>`).join('')}</div>
 ${weaponStats()}
 ${modules.map((name, i) => `<div class="line">${name}  ·  ${pilot.mods[i]} / 4 <button id="up${i}" ${pilot.mods[i] >= 4 || pilot.credits < price(pilot.mods[i]) ? 'disabled' : ''}>${pilot.mods[i] >= 4 ? 'Max' : '+ ' + price(pilot.mods[i]) + ' CR'}</button></div>`).join('')}
 <div class="row">${button('fmode', pilot.auto ? 'Fire · Auto' : 'Fire · Manual') + button('done', 'Done', 'primary')}</div>`,
    back,
  );
  guns.forEach((_, i) =>
    act('gun' + i, () => {
      pilot.gun = i;
      persist();
      outfit(back);
    }),
  );
  modules.forEach((_, i) =>
    act('up' + i, () => {
      if (purchase(pilot, i)) {
        persist();
        outfit(back);
      }
    }),
  );
  act('fmode', () => {
    pilot.auto = !pilot.auto;
    persist();
    outfit(back);
  });
  act('done', back);
}
function arena() {
  modal(
    'arena',
    'Eclipse  /  Split screen',
    'Orbital duel',
    `<p>Win the most rounds in 6 minutes. Each round ends on knockout or highest hull after 60s. Keep the red ship in your sights for automatic fire. Shield blocks fire and slows you down. Block solar flares in the last 0.48s to reflect 10 damage.</p>
 <p>${touch ? 'Each pilot drags their own half to steer. Hold the shield button with another finger.' : 'Pilot 1 · WASD + Space for shield<br>Pilot 2 · Arrows + Enter for shield'}</p>
 <div class="row">${button('local', '2 players', 'primary') + button('spar', 'Vs AI') + button('base', 'Back')}</div>`,
    home,
  );
  act('local', () => duelStart(false));
  act('spar', () => duelStart(true));
  act('base', home);
}
function duelStart(bot) {
  if (touch && !document.fullscreenElement && document.fullscreenEnabled) void fullscreen();
  game = new Duel(id, bot, (k) =>
    k === 'hit' ? tone(120, 24, 0.3, 0.08) : k === 'wave' ? tone(210, 850, 0.6) : event('gun'),
  );
  stage.classList.remove('launching', 'orbital');
  stage.classList.add('dueling', 'flying');
  $('home').hidden = $('tools').hidden = space.hidden = true;
  $('hud').hidden = false;
  $('guardB').hidden = bot;
  canvas.style.transform = space.style.transform = '';
  fx = [];
  shake = 0;
  resume();
}
function duelFrame(dt) {
  if(sound)mix?.fly(game.views[0].speed,false,id);
  const g = game;
  const input = [
    ['KeyD', 'KeyA', 'KeyS', 'KeyW', 'Space', 'guardA'],
    ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Enter', 'guardB'],
  ].map(([r, l, d, u, b, h], i) => {
    const pad = [...pads.values()].find((p) => p.i === i);
    return {
      x: pad ? pad.dx : +keys.has(r) - keys.has(l),
      y: pad ? pad.dy : +keys.has(d) - keys.has(u),
      shield: keys.has(b) || [...holds.values()].includes(h),
    };
  });
  delta += dt;
  while (delta >= 1 / 120 && !g.end) {
    g.tick(1 / 120, input);
    delta -= 1 / 120;
  }
  g.views.forEach((v, i) => {
    ctx.save();
    ctx.translate(i * 640, 0);
    ctx.beginPath();
    ctx.rect(0, 0, 640, 720);
    ctx.clip();
    let bg = null;
    if (renderer)
      try {
        const w = Math.min(canvas.width, touch ? 768 : 1024);
        renderer.render(v, 'LOW', {}, w, Math.round((w * 9) / 16));
        bg = space;
      } catch {
        fallback();
      }
    ctx.save();
    ctx.translate(-320, 0);
    orbitFrame(ctx, v, [], !!bg, bg);
    ctx.restore();
    const color = i ? '#ffb459' : '#76faff';
    ctx.fillStyle = '#03111be6';
    ctx.fillRect(0, 0, 640, 83);
    ctx.fillStyle = color;
    ctx.font = '22px Orbit';
    ctx.textAlign = 'left';
    ctx.fillText((i ? (g.bot ? 'RIVAL' : 'P2') : 'P1') + '   /   ' + v.hp + ' HP', i ? 82 : 26, 39);
    ctx.fillRect(i ? 82 : 26, 54, 2.6 * v.hp, 7);
    ctx.fillStyle = '#ffffff';
    ctx.font = '22px Bar';
    ctx.fillText('SHIELD   ' + Math.floor(v.energy) + '%', 366, 40);
    ctx.fillStyle = color;
    ctx.font = '18px Bar';
    ctx.fillText('WINS    ' + g.wins[i], 366, 68);
    if (v.flash) {
      ctx.strokeStyle = '#ff5d43';
      ctx.lineWidth = 14;
      ctx.strokeRect(0, 0, 640, 720);
    }
    ctx.textAlign = 'center';
    ctx.font = '26px Bar';
    ctx.fillStyle = color;
    if (g.flare < 3) {
      ctx.fillStyle = g.flare < 0.48 ? '#79ffff' : '#ffac4c';
      ctx.fillText('SHIELD   /   SOLAR FLARE   ' + g.flare.toFixed(1), 320, 137);
    }
    ctx.font = touch ? '20px Bar' : '26px Bar';
    ctx.fillText(
      g.resetAt
        ? g.result
        : g.time < g.roundStart
          ? 'ROUND ' + g.round + '   /   ' + Math.ceil(g.roundStart - g.time)
          : v.shield
            ? 'SHIELD ACTIVE'
            : v.aim.d >= 1100
              ? 'CLOSE DISTANCE'
              : v.lock === 1
                ? 'FIRING'
                : 'TRACK THE RED MARKER',
      320,
      678,
    );
    ctx.restore();
  });
  ctx.fillStyle = '#5992b6';
  ctx.fillRect(639, 0, 2, 720);
  ctx.fillStyle = '#030e1c';
  ctx.fillRect(580, 0, 120, 82);
  ctx.fillStyle = 'white';
  ctx.textAlign = 'center';
  ctx.font = '24px Orbit';
  ctx.fillText(elapsed(Math.min(duelLength, Math.ceil(duelLength + 2 - g.time))), 640, 48);
  ctx.font = '16px Bar';
  ctx.fillStyle = '#a7e8fa';
  ctx.fillText(
    'R' + g.round + '   ' + Math.max(0, Math.min(60, Math.ceil(g.roundStart + 60 - g.time))) + 's',
    640,
    72,
  );
  if (g.end) {
    modal(
      'result',
      'Orbital duel',
      g.end,
      `<p>Rounds  ·  ${g.wins[0]} – ${g.wins[1]}</p><p>Hull remaining  ·  ${g.views[0].hp} HP  /  ${g.views[1].hp} HP</p><div class="row">${button('rematch', 'Rematch', 'primary') + button('base', 'Home')}</div>`,
    );
    act('rematch', () => duelStart(g.bot));
    act('base', home);
  }
}
act('duel', arena);

function start(orbital = false, free = false, story=false,trip=null) {
  if (mode === 'run') return;
  if (touch && !document.fullscreenElement && document.fullscreenEnabled) void fullscreen();
  stage.classList.toggle('orbital', orbital);
  $('cover').lastChild.textContent = orbital ? 'Shield' : 'Eclipse';
  stage.classList.toggle('launching', orbital);
  game = orbital
    ? new Orbit(id, free ? 3 : selected, {...pilot,story,guided:true}, event)
    : new Run(id, Math.floor(Math.random() * 4294967296), event);
  stage.removeAttribute('data-lesson')
  if(trip)depart(game,trip)
  game.wings = 0;
  shake = 0;
  fx = [];
  music.currentTime = 0;
  $('tools').hidden = $('home').hidden = true;
  stage.classList.add('flying');
  $('hud').hidden = false;
  $('pilot').textContent = fleet[id][0];
  $('hp').max = game.max;
  resume();
  if (orbital) {
    say(
      trip ? (trip.contract?'Cargo secured. Boost through the gold gates.':'Course set for '+portName(trip.to)) : free
        ? 'Follow the gold radar marker. Clear a station to unlock Return.'
        : story && !selected ? 'Follow the gold markers through the asteroid belt.' : 'Bay 07 reports two launches. Investigate the relay.',
      4,
      true,
    );
    return;
  }
  say('Fly above the target and hold Eclipse.', 5.7);
  voice('Guardian, protect the evacuation fleet. Bring at least three home.');
}
function gunLesson(g){
  stopVoice()
  const practice=g.auto?'Keep a raider inside the reticle for automatic fire.':
    touch?'Hold Fire and drag to aim at a raider.':'Steer with WASD and hold F to fire at a raider.'
  function engage(auto=g.auto){
    if(!g.briefing)return
    g.auto=pilot.auto=auto
    persist()
    g.briefing=false
    g.practiceUntil=g.time+7
    resume()
    say('Protect Meridian. Take down the raiders.',3,true)
  }
  modal('briefing','First Light   /   Weapons training','Defend Meridian',
    '<div class="sightDemo" aria-hidden="true"><i></i><b></b></div><p>'+practice+
    ' When the ring turns gold, '+(touch?'tap Missile':'press R')+'.</p>'+
    '<p>Auto fires on aligned targets. Manual gives you control. The right arc shows gun charge.</p><div class="row">'+button('engage','Continue','primary')+button('manualMode','Manual fire')+button('autoMode','Auto fire')+'</div>',()=>engage())
  act('engage',()=>engage())
  act('manualMode',()=>engage(false))
  act('autoMode',()=>engage(true))
}
function resume() {
  blockBehindDialog(false);
  stopVoice();
  mode = 'run';
  reset();
  last = performance.now();
  samples = 0;
  $('perf').textContent='';
  delta = 0;
  $('modal').hidden = true;
  document.activeElement?.blur();
  syncAudio();
}
function pause() {
  if (!game || game.end || game.choice) return;
  modal(
    'paused',
    'Flight suspended',
    game.duel
      ? 'Orbital duel'
      : game.orbital
        ? game.free
          ? 'Free flight'
          : ops[game.op][0]
        : sectors[game.sector],
    (game.duel
      ? '<p>Track your rival to auto-fire. Hold shield to block. Most rounds in 6 minutes wins. Hull breaks a tie.</p><p>' +
        (touch ? 'Drag on each half to steer.' : 'P1 · WASD + Space     /     P2 · Arrows + Enter')
      : game.orbital
        ? '<p>Steer toward the arrow. Hold your target inside the reticle to lock missiles. Boost or shield when a missile approaches.</p><p>' +
          (touch
            ? 'Left pad steers. Drag Fire to aim independently. Tap Missile when locked.'
            : 'WASD to steer · F to fire · R for missiles · Space to shield · Shift to boost')
        : '<p>Protect at least 3 transports. Hold Eclipse above the target until impact, then release to recharge.</p><p>' +
          (touch
            ? 'Steer with the left pad. Double swipe to roll.'
            : 'WASD to steer · Space to shield · Shift to boost · Q / E to roll')) +
      '</p><div class="row">' +
      button('resume', 'Resume', 'primary') +
      button('settings', 'Settings') +
      button('exit', 'Abort') +
      '</div>',
  );
  act('resume', resume);
  act('settings', settings);
  act('exit', () => {
    modal(
      'abort',
      'Abort sortie',
      'Return to base?',
      '<p>Current flight progress will be lost.</p><div class="row">' +
        button('resume', 'Keep flying', 'primary') +
        button('leave', 'Abort flight') +
        '</div>',
      pause,
    );
    act('leave', home);
    act('resume', resume);
  });
}
function choice() {
  if(game.choice==='dock'){
    const [title,line,a,b]=storyScene(game)
    hologramAt=0
    const speaker=game.wave===6 || game.wave===14 ? '<canvas id="echoPilot" width="400" height="360" aria-label="Echo 07"></canvas><b>ECHO 07 · RELAY LINK</b>' : '<b>CMDR. MIRA SEN</b>'
    modal('dock','Docked   /   '+game.hubs[game.wave%3].name,title,
      '<div class="hangarComms">'+speaker+'</div><p>'+line+'</p><div class="row">'+button('accept',a,'primary')+button('pass',b)+'</div>')
    for (const [i,key] of ['accept','pass'].entries())act(key,()=>{
      game.choose(i)
      resume()
      say(game.objective,4,true)
    })
    return
  }
  if (game.choice === 'echo') return intercept();
  const route = game.choice === 'route';
  const pick = (i, a, b) => button('pick' + i, a + '<span>' + b + '</span>', 'pick');
  modal(
    'choice',
    route ? 'Fleet command' : 'Upgrade online',
    route ? 'Choose a route' : 'Choose a module',
    '<div class="row">' +
      (route
        ? pick(
            0,
            'Rescue wing',
            'Collect gold SOS pods through heavier drone waves. +1,000 points.',
          ) + pick(1, 'Debris field', 'Full solar charge and fewer drones. Dodge more asteroids.')
        : pick(0, 'Solar cell', 'Solar energy recharges 53% faster.') +
          pick(1, 'Twin fire', 'Dual laser streams deal 40% more damage.')) +
      '</div>',
  );
  for (let i of [0, 1])
    act('pick' + i, () => {
      game.choose(i);
      resume();
      say(route ? game.route : game.mod, 1.6);
    });
}
function finish() {
  if(game.orbital && game.route){
    const g=game, result=dock(g,pilot)
    persist()
    home()
    station(result.landed?(g.route.contract?'Dockmaster · '+g.route.units+' crates received. +'+result.credits+' CR  /  +'+result.xp+' XP. '+systems[g.route.sector].line:'Dockmaster · Clamps locked. Welcome to '+portName(pilot.port)+'.'):g.end+' · Returned to departure station. No cargo reward.')
    return
  }
  if (game.orbital) {
    const g = game,
      { win, xp, credits } = settle(g, pilot);
    persist();
    if (g.score > best) {
      best = g.score;
      save('best', best);
    }
    modal(
      'debrief',
      g.free ? 'Free flight' : ops[g.op][0],
      win && g.op === 2 && g.echoes === 511 ? 'Two ships home' : g.end,
      `${g.story&&win?'<div class="hangarComms"><b>HOME   /   SOLACE YARD</b></div><p>'+ (g.rescued?'Mira · Everyone from those lifeboats is here to meet you.':'Mira · Your beacon just lit up the whole bay.')+'</p>':''}${g.story?'<div class="line">Side contracts <strong>'+g.contracts+' / 3</strong></div>':''}<p>${win && g.op === 2 && g.echoes === 511 ? 'For the first time, two pilots return to Bay 07. The recorder goes quiet. The loop is over.' : win ? (g.free ? g.visits + ' of 3 stations secured. Patrol rewards collected.' : 'Relay secured. Your flight record has been updated.') : g.end === 'Meridian lost' ? 'Take out the closest attackers first. Use missiles as soon as you have a lock.' : 'Boost or shield when a missile approaches. Turn on Auto fire for aim assistance.'}</p><div class="line">Flight time <strong>${elapsed(g.elapsed)}</strong></div><div class="line">Hostiles destroyed <strong>${g.kills}</strong></div><div class="line">Recovered <strong>+${xp} XP   /   +${credits} CR</strong></div><div class="row">${button('nextOp', win && g.op < 2 ? 'Next sector' : 'Operations', 'primary') + button('retry', 'Retry') + button('homeBtn', 'Home')}</div>`,
    );
    act('retry', () => start(true, g.free,g.story));
    act('homeBtn', home);
    act('nextOp', () => {
      if (!g.free) selected = win ? Math.min(g.op + 1, 2) : g.op;
      home();
      campaign();
    });
    return;
  }
  const g = game,
    winner = ['Humanity restored', 'Ultimate Guardian', 'Last hope'].includes(g.end);
  const record = g.score > best;
  if (record) {
    best = g.score;
    save('best', best);
  }
  const lives = g.evac + g.alive.reduce((n, a) => n + a.lives, 0);
  const why = winner
    ? lives +
      ' survivors reached the gate. Save all five without taking damage and land three counters for Ultimate Guardian.'
    : g.end === 'Extinction'
      ? 'Hold Eclipse over the marked transport until the flare hits.'
      : g.end === 'Missed the gate'
        ? 'Stay in the blue exit lane at zero.'
        : g.end === 'The sun went dark'
          ? 'Stay aligned with the Sun Eater to keep firing.'
          : g.end === 'Pyrrhic victory'
            ? 'The core fell, but fewer than three transports escaped.'
            : 'Roll through incoming fire and let your solar energy recharge.';
  modal(
    'result',
    winner ? 'Extraction successful' : 'Mission failed',
    g.end,
    '<p>' +
      why +
      '</p><div class="line">' +
      (record ? 'New best' : 'Flight score') +
      '<strong>' +
      g.score.toLocaleString() +
      '</strong></div><div class="line">Tris / pods · Fleet intact <strong>' +
      g.collected +
      ' · ' +
      g.alive.length +
      ' / 5</strong></div><div class="line">Kills · Near misses · Counters<strong>' +
      g.kills +
      ' · ' +
      g.grazes +
      ' · ' +
      g.perfect +
      '</strong></div><div class="row">' +
      button('retry', 'Fly again', 'primary') +
      button('homeBtn', 'Home') +
      button('change', 'Hangar') +
      '</div>',
  );
  tone(winner ? 240 : 180, winner ? 980 : 38, 0.95, 0.12);
  act('retry', () => start());
  act('homeBtn', home);
  act('change', () => {
    home();
    hangar();
  });
}
act('launch', campaign);
act('galaxy',()=>galaxy());
act('freeFly', () => start(true, true));
act('navNext', () => game?.cycle?.());
act('returnPort', () => game?.extract?.());
act('rescue', () => start());
act('outfit', () => outfit(home));
act('skip', () => game?.skip?.());
act('autoGun', () => {
  if (game?.orbital) {
    game.auto = pilot.auto = !game.auto;
    persist();
  }
});
$('boot').onclick = () => $('boot').remove();
setTimeout(() => $('boot')?.remove(), motion ? 1700 : 0);
act('guide', guide);
act('hangar', hangar);
act('pause', pause);
act('options', settings);
act('full', fullscreen);
$('full').hidden = !document.fullscreenEnabled;
act('sound', () => {
  sound = !sound;
  save('sound', sound);
  syncAudio();
});
function controls() {
  const key = (a, b) => +(keys.has(a) || keys.has(b));
  return {
    x: clamp(axis.x + key('KeyD', 'ArrowRight') - key('KeyA', 'ArrowLeft'), -1, 1),
    y: clamp(axis.y + key('KeyS', 'ArrowDown') - key('KeyW', 'ArrowUp'), -1, 1),
    aimX:aimPad?.dx||0, aimY:aimPad?.dy||0,
    fire: fireTap || keys.has('KeyF') || [...holds.values()].includes('fire'),
    brake: keys.has('KeyX') || [...holds.values()].includes('brake'),
    missile: salvoTap || keys.has('KeyR') || [...holds.values()].includes('salvo'),
    shield: keys.has('Space') || [...holds.values()].includes('cover'),
    boost: key('ShiftLeft', 'ShiftRight') || [...holds.values()].includes('dash'),
  };
}
addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && !e.repeat) {
    if (mode === 'run') pause();
    else if (mode === 'paused') resume();
    else $('close')?.click();
    return;
  }
  if (mode !== 'run') return;
  if (
    [
      'Space',
      'ArrowUp',
      'ArrowDown',
      'ArrowRight',
      'ArrowLeft',
      'KeyQ',
      'KeyE',
      'ShiftLeft',
      'ShiftRight',
    ].includes(e.code)
  )
    e.preventDefault();
  if (game.duel) {
    e.preventDefault();
    keys.add(e.code);
    return;
  }
  if (game.orbital && (game.intro || game.arrival || game.transit) && e.code === 'Enter') game.skip();
  if (!e.repeat && ['KeyQ', 'KeyE'].includes(e.code)) game.rollNow(e.code === 'KeyQ' ? -1 : 1);
  if (!e.repeat && e.code === 'KeyF') fireTap = true;
  if (mode === 'run' && !e.repeat && e.code === 'KeyN') game?.cycle?.();
  if (!e.repeat && e.code === 'KeyR') salvoTap = true;
  keys.add(e.code);
});
addEventListener('keyup', (e) => keys.delete(e.code));
function blur() {
  reset();
  if (mode === 'run') pause();
}
addEventListener('blur', blur);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) blur();
});
for (const k of ['cover', 'dash', 'salvo', 'fire', 'brake', 'guardA', 'guardB']) {
  $(k).onpointerdown = (e) => {
    if (mode !== 'run') return;
    e.preventDefault();
    $(k).setPointerCapture(e.pointerId);
    holds.set(e.pointerId, k);
    if(k==='dash' && game.orbital && !game.intro && !game.arrival) game.burst=1.2
    if (k === 'fire') {
      fireTap = true
      if(!aimPad)aimPad={...point(e),id:e.pointerId,dx:0,dy:0}
    }
    if (k === 'salvo') salvoTap = true;
  };
  $(k).onlostpointercapture = e=>{
    holds.delete(e.pointerId)
    if(aimPad?.id===e.pointerId)clearAim()
  }
}
$('fire').onpointermove=e=>{
  if(aimPad?.id!==e.pointerId)return
  const p=point(e), x=p.x-aimPad.x, y=p.y-aimPad.y, len=Math.max(63,Math.hypot(x,y))
  aimPad.dx=x/len;aimPad.dy=y/len
  $('fire').style.setProperty('--dx',30*aimPad.dx+'px')
  $('fire').style.setProperty('--dy',30*aimPad.dy+'px')
}
function steer(e) {
  const pos = point(e),
    x = pos.x + 526.5,
    y = pos.y - 625.5;
  const len = Math.max(43, Math.hypot(x, y));
  axis = { x: x / len, y: y / len };
  $('stick').firstElementChild.style.transform =
    'translate(' + axis.x * 43 + 'px,' + axis.y * 43 + 'px)';
}
$('stick').onpointerdown = (e) => {
  if (mode !== 'run' || joystick !== null) return;
  joystick = e.pointerId;
  $('stick').setPointerCapture(joystick);
  steer(e);
};
$('stick').onpointermove = (e) => {
  if (e.pointerId === joystick) steer(e);
};
canvas.onpointerdown = (e) => {
  if (mode === 'run') {
    canvas.setPointerCapture(e.pointerId);
    if (game.duel) {
      const a = point(e);
      pads.set(e.pointerId, { ...a, i: +(a.x >= 0), dx: 0, dy: 0 });
      return;
    }
    swipe = { ...point(e), id: e.pointerId, time: performance.now() };
  }
};
canvas.onpointermove = (e) => {
  const pad = pads.get(e.pointerId);
  if (pad) {
    const a = point(e);
    pad.dx = clamp((a.x - pad.x) / 69, -1, 1);
    pad.dy = clamp((a.y - pad.y) / 69, -1, 1);
  }
};
function release(e) {
  if(aimPad?.id===e.pointerId)clearAim()
  pads.delete(e.pointerId);
  holds.delete(e.pointerId);
  if (joystick === e.pointerId) {
    joystick = null;
    axis = { x: 0, y: 0 };
    $('stick').firstElementChild.style.transform = '';
  }
  if (swipe?.id === e.pointerId) {
    const dx = point(e).x - swipe.x,
      now = performance.now();
    if (mode === 'run' && e.type === 'pointerup' && Math.abs(dx) > 38 && now - swipe.time < 420) {
      if (swipeDir === Math.sign(dx) && now - swipeAt < 560) {
        game.rollNow(swipeDir);
        swipeAt = 0;
      } else {
        swipeDir = Math.sign(dx);
        swipeAt = now;
      }
    }
    swipe = null;
  }
}
addEventListener('pointerup', release);
addEventListener('pointercancel', release);
$('stick').onlostpointercapture = release;
document.oncontextmenu = (e) => e.preventDefault();
function label(k, s) {
  if ($(k).textContent !== s) $(k).textContent = s;
}
function hud(g) {
  if (g.orbital) {
    stage.classList.toggle('launching', !!(g.intro || g.arrival || g.transit));
    const lesson=!g.guided || g.intro || g.arrival ? '' :
      !g.wave ? (g.checkpoint===1?'stick':g.checkpoint===2?'dash':'') :
      g.time<g.practiceUntil ? (g.auto?'aim':'fire') : ''
    if(stage.dataset.lesson!==lesson) stage.dataset.lesson=lesson
    const coaching=lesson==='stick'?(touch?'DRAG LEFT STICK TO STEER':'WASD OR ARROWS TO STEER'):
      lesson==='dash'?(g.dry?'RECHARGE TO 25%':g.boost?'BOOST ACTIVE  ·  RELEASE TO RECHARGE':g.triedBoost?'RECHARGING  ·  '+Math.floor(g.thrust)+'%':touch?'LEFT ARC  ·  TAP BOOST OR HOLD':'LEFT ARC  ·  HOLD SHIFT TO BOOST'):
      lesson==='aim'?(g.autoHit?'AUTO FIRE ACTIVE  ·  KEEP TRACKING':'TRACK A RAIDER  ·  NO TRIGGER NEEDED'):
      lesson==='fire'?(touch?'HOLD FIRE  ·  DRAG TO AIM':'HOLD F TO FIRE'):
      g.guided && !g.wave && !g.intro && !g.arrival?'REACH THE DISTRESS SIGNAL':''
    $('hp').max=g.max;
    label('health', Math.ceil(g.hp) + ' HP');
    $('hp').value = g.hp;
    label('power', Math.floor(g.energy) + '%');
    $('energy').value = g.energy;
    label('points', String(g.score).padStart(6, '0'));
    label(
      'fleet',
      g.route ? (g.route.contract?g.route.units+' / 10 CRATES':'TRANSIT') : g.free
        ? g.visits + ' / 3 STATIONS'
        : g.escorting
          ? 'MERIDIAN  ' + Math.ceil(g.hull) + '%'
          : g.beacon
            ? 'NAVIGATION'
            : g.foes.length
              ? g.foes.length + ' HOSTILE' + (g.foes.length === 1 ? '' : 'S')
              : 'ALL CLEAR',
    );
    label(
      'zone',
      g.route ? portName(g.route.to) : g.free
        ? 'Patrol  /  ' + Math.max(1, g.stationWave) + ' of 4'
        : ops[g.op][0] +
            '  /  ' +
            Math.min(g.total, g.wave + (g.beacon ? 1 : 0)) +
            ' of ' +
            g.total,
    );
    $('navNext').hidden = !!g.route || !g.free || !g.beacon || !!g.intro;
    $('returnPort').hidden = !g.free || !g.visits || !g.beacon;
    label('brake', touch ? 'Brake' : 'X Brake');
    label('navNext', touch ? 'Station' : 'N Station');
    const decoded = g.time < g.showUntil;
    label(
      'signal',
      decoded
        ? 'ECHO 07   /   ' + records[g.decoded][0] + '   ·   ' + trials[g.decoded % 3][2]
        : g.job ? storyHint(g)
        : g.trial
          ? hintEcho(g)
          : '',
    );
    $('signal').classList.toggle('decoded', decoded);

    label(
      'task',
      g.transit ? 'Warp transit' : g.arrival ? 'Incoming  /  Meridian' : g.intro
        ? 'Departure  /  Bay 07'
        : g.route ? g.objective : g.free && g.beacon
          ? g.beacon.name + (g.beacon.cleared ? ' · Repair' : ' · Intercept')
          : g.trial?.type === 0
            ? 'Fly through the violet gates'
            : g.objective,
    );
    const boss = g.foes.find((e) => e.boss);
    $('bossbar').hidden = !boss;
    if (boss) $('bossbar').firstElementChild.style.width = (100 * boss.hp) / boss.max + '%';
    label(
      'hint',
      g.pulse
        ? 'ION  ' + g.pulse.toFixed(1) + 's  /  BOOST OR ROLL'
        : g.danger
          ? 'MISSILE  /  ' + g.danger.toFixed(1) + 's  ·  BOOST OR SHIELD'
          : g.volley
            ? 'CANNON  /  STEER OR SHIELD'
            : g.arrival || g.transit || g.landing ? '' : g.route ? (g.intro?'':g.route.contract?'DELIVER '+g.route.cargo.toUpperCase():'FOLLOW THE GOLD GATES') : coaching || (g.job ? (g.job.kind==='hack'?'HOLD BRAKE   ·   NO FIRE':g.job.kind==='storm'?'SHIELD OR BOOST ON IMPACT':'REACH THE SOS MARKERS')
            : !g.intro && !g.wave && !g.free ? (touch?'HOLD BOOST  ·  DRAG FIRE TO AIM':'SHIFT TO BOOST  ·  F TO FIRE')
            : g.beacon && !g.intro
              ? g.beacon.echo
                ? 'BOOST THROUGH THE GATES'
                : touch
                  ? 'STEER WITH THE LEFT PAD'
                  : 'WASD  ·  FOLLOW THE BEACON'
              : g.jammed && g.target?.role !== 'Jammer'
                ? 'LOCK JAMMED  /  HUNT GOLD'
                : g.lock === 1
                  ? 'TARGET LOCKED  ·  ' + (g.aim?.tactic || 'TRACK')
                  : ''),
    );
    $('hint').classList.toggle('safe', !g.danger && !g.volley && !g.pulse);
    label(
      'radio',
      decoded
        ? records[g.decoded][1]
        : g.time < until
          ? caption
          : !g.free && g.foes.length && milestones.includes(g.wave) && g.foes.length === 1
            ? 'Unidentified signal · Clear the wave to intercept'
            : g.elapsed < 12 && g.wave
              ? g.auto
                ? 'Keep enemies in the reticle to fire.'
                : 'Hold Fire on target.'
              : '',
    );
    label('velocity', g.speed + ' KM/H');
    label('clock', elapsed(Math.floor(g.elapsed)));
    label(
      'powerInfo',
      'BOOST  ' + Math.floor(g.thrust) + '%     /     GUN  ' + Math.floor(g.weapon) + '%',
    );
    label('autoGun', g.auto ? 'Auto' : 'Manual');
    label('salvo', g.cool ? g.cool.toFixed(1) + 's' : 'Missile');
    $('salvo').classList.toggle('ready', g.lock === 1 && !g.cool);
    $('dash').classList.toggle('active', g.boost);
    $('cover').classList.toggle('active', g.shield);
    return;
  }
  const b = g.boss,
    esc = g.escape;
  label('health', Math.ceil(g.hp) + ' HP');
  $('hp').value = g.hp;
  label('power', Math.floor(g.energy) + '%');
  $('energy').value = g.energy;
  label('points', String(g.score).padStart(6, '0'));
  label('fleet', g.alive.length + ' / 5  TRANSPORTS');
  label('zone', esc ? 'Extraction' : b ? 'Sun Eater   /   0' + (b.phase + 1) : sectors[g.sector]);
  label(
    'task',
    esc
      ? 'Stay inside the blue lane  ·  ' + Math.ceil(g.deadline - g.time) + ' s'
      : b
        ? phases[b.phase] + '  ·  Align to fire'
        : 'Protect at least 3 transports',
  );
  $('bossbar').hidden = !b || esc;
  if (b && !esc) $('bossbar').firstElementChild.style.width = (b.hp / b.max) * 100 + '%';
  $('hint').classList.toggle('safe', g.covered);
  const w = g.warn;
  const aligned = w && Math.abs(g.p.x - w.target.x) <= g.radius;
  label(
    'hint',
    w
      ? (g.covered
          ? 'COVERED  ·  HOLD'
          : g.emp
            ? 'EMP'
            : g.lock
              ? 'RECHARGING'
              : aligned
                ? 'HOLD ECLIPSE'
                : 'MOVE ' + (w.target.x > g.p.x ? 'RIGHT' : 'LEFT')) +
          '   /   ' +
          w.target.id +
          '   ' +
          (g.next - g.time).toFixed(1) +
          's'
      : g.emp
        ? 'EMP  ·  ' + g.emp.toFixed(1) + 's'
        : g.lock
          ? 'SOLAR RECHARGING'
          : b?.beam != null
            ? 'ROLL OR COUNTER'
            : '',
  );
  label('radio', g.time < until ? caption : '');
  label('velocity', g.speed + ' KM/H');
  label('clock', elapsed(Math.max(0, Math.ceil((g.deadline || rescueLimit) - g.time))));
  $('dash').classList.toggle('active', g.boost);
  $('cover').classList.toggle('active', g.shield);
}
let samples = 0,
  sampleStart = 0;
$('perf').hidden = !read('fps', false);
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.25, Math.max(0, (now - last) * 0.001));
  last = now;
  if(mode==='home'){deck(now,id,fleet[id][4],motion);return}
  if(mode==='dock'){
    if(now>hologramAt && $('echoPilot')){
      drone($('echoPilot'),motion?now/1000:0)
      hologramAt=motion?now+48:Infinity
    }
    return
  }
  if (mode === 'hangar') {
    const d = $('display').getContext('2d');
    if (now - renderedAt < 32) return;
    renderedAt = now;
    if (!drag && motion) heading += Math.min(dt, 0.06) * 0.53;
    if (renderer)
      try {
        if (!showcase) {
          showcase = new Orbit(id, 0, profile());
          showcase.skip();
          showcase.stations = [];
          showcase.rocks = [];
          showcase.p.y = 360;
        }
        showcase.ship = id;
        showcase.previewAngle = heading;
        showcase.time = now * 0.001;
        renderer.render(showcase, 'LOW', {}, 1024, 576);
        d.drawImage(space, 0, 138, 1024, 300, 0, 0, 1024, 300);
        d.fillStyle = '#ddfaff';
        d.font = '21px Bar';
        d.textAlign = 'right';
        d.fillText('DRAG TO ROTATE', 995, 277);
        return;
      } catch {
        fallback();
      }
    d.clearRect(0, 0, 1024, 300);
    craft(d, id, 512, 135, 1.88, motion ? now * 0.001 : 0, 0, 0, false, heading);
    d.fillStyle='#ddfaff';
    d.font='21px Bar';
    d.textAlign='right';
    d.fillText('DRAG TO ROTATE',995,277);
    return;
  }
  if (mode !== 'run') return;
  if (!$('perf').hidden) {
    if (!samples) sampleStart = now;
    samples++;
    if (now - sampleStart >= 650) {
      $('perf').textContent =
        Math.round(((samples - 1) * 1000) / (now - sampleStart)) +
        ' FPS · ' +
        (renderer ? '3D' : '2D');
      samples = 0;
    }
  }
  adapt(dt);
  if (game.duel) return duelFrame(dt);
  const input = controls(),
    g = game;
  delta += dt;
  while (delta >= 1 / 120) {
    g.tick(1 / 120, input);
    fireTap = salvoTap = false;
    delta -= 1 / 120;
    if (g.end || g.choice || g.briefing) break;
  }
  g.wings += ((g.shield ? 1 : 0) - g.wings) * Math.min(1, dt * 11);
  shake = Math.max(0, shake - dt * 34);
  fx = fx.filter((a) => (a.age += dt) < a.life);
  if(g.orbital)backdropRocks(g,tier()==='LOW');
  let spatial = false;
  if (renderer) {
    try {
      renderer.render(g, tier(), prefs.effects, canvas.width, canvas.height);
      spatial = true;
      space.hidden = false;
    } catch (err) {
      console.warn('Using 2D flight mode', err);
      fallback();
    }
  }
  const offset =
    (spatial || g.orbital) && motion && shake > 0
      ? 'translate(' +
        Math.sin(g.time * 230) * shake +
        'px,' +
        Math.cos(g.time * 213) * shake +
        'px) scale(1.025)'
      : '';
  if (space.style.transform !== offset) space.style.transform = canvas.style.transform = offset;
  if (g.orbital) orbitFrame(ctx, g, fx, spatial);
  else draw(ctx, g, fx, high && budget > 0.75, !spatial && motion ? shake : 0, spatial);
  hud(g);
  if (sound && audio) {
    mix?.fly(g.speed,!!g.boost,id);
    engine.frequency.setTargetAtTime(
      35 + id * 4 + g.speed * 0.1 + (g.boost ? 26 : 0),
      audio.currentTime,
      0.12,
    );
    volume.gain.setTargetAtTime(g.boost ? 0.042 : 0.019, audio.currentTime, 0.1);
    music.volume = g.boss ? 0.32 : 0.21;
  }
  if (g.end) finish();
  else if(g.briefing) gunLesson(g);
  else if (g.choice) choice();
}
home();
$('startup')?.remove();
requestAnimationFrame(frame);
void prepare();
