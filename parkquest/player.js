/* ParkQuest SG — Player */
(() => {
'use strict';

// ───────────────────────── helpers ─────────────────────────
const $ = (s, r=document) => r.querySelector(s);
const $$ = (s, r=document) => Array.from(r.querySelectorAll(s));
const escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, c => (
  {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function toast(msg, ms=2200){
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(()=>t.classList.remove('show'), ms);
}

// base64url + pako
function b64uEncode(bytes){
  let s=''; for (let i=0;i<bytes.length;i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
function b64uDecode(str){
  const pad = '='.repeat((4 - str.length % 4) % 4);
  const s = atob((str + pad).replace(/-/g,'+').replace(/_/g,'/'));
  const out = new Uint8Array(s.length); for (let i=0;i<s.length;i++) out[i]=s.charCodeAt(i);
  return out;
}
function packJSON(obj){ return b64uEncode(pako.deflate(JSON.stringify(obj))); }
function unpackJSON(str){
  const bytes = b64uDecode(str);
  return JSON.parse(pako.inflate(bytes, {to:'string'}));
}

function hashId(str){
  let h = 5381 >>> 0;
  for (let i=0;i<str.length;i++) h = ((h<<5)+h + str.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

function metresBetween(a,b){
  const R=6371000, toR=Math.PI/180;
  const dLat=(b.lat-a.lat)*toR, dLng=(b.lng-a.lng)*toR;
  const la1=a.lat*toR, la2=b.lat*toR;
  const x = Math.sin(dLat/2)**2 + Math.cos(la1)*Math.cos(la2)*Math.sin(dLng/2)**2;
  return 2*R*Math.asin(Math.min(1, Math.sqrt(x)));
}
function fmtDist(m){
  if (!isFinite(m)) return '—';
  if (m < 950) return Math.round(m) + ' m';
  return (m/1000).toFixed(2) + ' km';
}
function fmtMin(ms){
  const min = Math.round(ms/60000);
  if (min < 60) return min + ' m';
  return Math.floor(min/60) + 'h ' + (min%60) + 'm';
}

// ───────────────────────── task types ─────────────────────────
const TYPE_META = {
  checkin: { label:'Check in',     icon:'📍' },
  tree:    { label:'Tree photo',   icon:'🌳' },
  victory: { label:'Victory pose', icon:'✌️' },
  squat:   { label:'Squat reps',   icon:'🏋️' },
  // Legacy aliases (older URLs):
  gps:     { label:'Check in',     icon:'📍' },
  photo:   { label:'Photo',        icon:'📷' },
  pose:    { label:'Pose',         icon:'🦩' },
  witness: { label:'Witness',      icon:'🤝' },
};
const NORMALISE_TYPE = { gps:'checkin', photo:'tree', pose:'squat', witness:'checkin' };

// ───────────────────────── fictional campaigns ─────────────────────────
const CAMPAIGNS = [
  {
    theme:'east',
    v:1,
    name:'East Coast Sunrise',
    park:'East Coast Park',
    parkCenter:[103.9119, 1.3009],
    tasks:[
      { id:'ecp01', type:'checkin', icon:'🏖️', name:'Bedok Jetty',
        prompt:'Walk out to the jetty. Smell the sea air.',
        lng:103.92657, lat:1.30939, radius:50 },
      { id:'ecp02', type:'tree', icon:'🌴', name:'Find a Coconut Palm',
        prompt:'Snap any tree along the bike path.',
        lng:103.91200, lat:1.30090, radius:80 },
      { id:'ecp03', type:'victory', icon:'✌️', name:'Sunset Selfie',
        prompt:'Throw a peace sign at the camera. Hold it steady.',
        lng:103.90500, lat:1.30000, radius:80 },
      { id:'ecp04', type:'squat', icon:'🏋️', name:'Beach Workout',
        prompt:'Drop and give us 3 squats by the bike path.',
        lng:103.91800, lat:1.30290, radius:80, reps:3 },
    ]
  },
  {
    theme:'bay',
    v:1,
    name:'Bay Wonders',
    park:'Gardens by the Bay',
    parkCenter:[103.8636, 1.2816],
    tasks:[
      { id:'gbb01', type:'checkin', icon:'🌳', name:'Supertree Grove',
        prompt:'Stand under the Supertrees. Look up.',
        lng:103.86376, lat:1.28167, radius:60 },
      { id:'gbb02', type:'tree', icon:'🌿', name:'Heritage Garden Find',
        prompt:'Find a tree in the Heritage Gardens. Snap it.',
        lng:103.86510, lat:1.28280, radius:60 },
      { id:'gbb03', type:'victory', icon:'✌️', name:'Marina Bay Pose',
        prompt:'Peace sign with the bay behind you.',
        lng:103.86120, lat:1.28200, radius:80 },
      { id:'gbb04', type:'squat', icon:'🏋️', name:'Skyway Stretch',
        prompt:'Warm up with 3 squats before the OCBC Skyway.',
        lng:103.86450, lat:1.28080, radius:60, reps:3 },
    ]
  },
  {
    theme:'lake',
    v:1,
    name:'Lakeside Loop',
    park:'Jurong Lake Gardens',
    parkCenter:[103.7270, 1.3401],
    tasks:[
      { id:'jlg01', type:'checkin', icon:'🪷', name:'Lakeside Pavilion',
        prompt:'Check in at the lakeside pavilion.',
        lng:103.72700, lat:1.34010, radius:50 },
      { id:'jlg02', type:'tree', icon:'🌳', name:'Therapeutic Garden Tree',
        prompt:'Snap a tree in the therapeutic garden.',
        lng:103.72900, lat:1.34100, radius:60 },
      { id:'jlg03', type:'squat', icon:'🏋️', name:'Forest Floor Squats',
        prompt:'3 squats among the canopy. Breathe deep.',
        lng:103.72500, lat:1.33950, radius:80, reps:3 },
      { id:'jlg04', type:'victory', icon:'✌️', name:'Grasslands Vista',
        prompt:'Victory pose at the grasslands lookout.',
        lng:103.72820, lat:1.34200, radius:60 },
    ]
  },
  {
    theme:'bishan',
    v:1,
    name:'Bishan River Run',
    park:'Bishan-Ang Mo Kio Park',
    parkCenter:[103.84329, 1.36234],
    tasks:[
      { id:'bam01', type:'checkin', icon:'🌊', name:'Pond Gardens',
        prompt:'Find the pond near the river bend.',
        lng:103.84329, lat:1.36234, radius:50 },
      { id:'bam02', type:'tree', icon:'🌳', name:'Riverside Tree',
        prompt:'Snap a tree along the Kallang River.',
        lng:103.84200, lat:1.36150, radius:60 },
      { id:'bam03', type:'victory', icon:'✌️', name:'Bridge Pose',
        prompt:'Peace sign on one of the bridges.',
        lng:103.84480, lat:1.36330, radius:60 },
      { id:'bam04', type:'squat', icon:'🏋️', name:'Trail Run Stop',
        prompt:'3 squats by the trail to keep moving.',
        lng:103.84600, lat:1.36180, radius:60, reps:3 },
    ]
  },
];

// ───────────────────────── state ─────────────────────────
const state = {
  campaign: null,
  campaignId: '',
  storeKey: (suffix) => 'parkquest_' + state.campaignId + '_' + suffix,
  me: null,
  progress: {},
  startedAt: 0,
  walked: 0,
  pos: null,
  prevPos: null,
  map: null,
  taskMarkers: [],
  meMarker: null,
  watchId: null,
  sharedProgress: null,
  detectorLoop: null,
  detector: null,            // active mediapipe model handle
  detectorStream: null,
  geoFailedAt: 0,
};

// ───────────────────────── url ─────────────────────────
function readHashParams(){
  const out = {};
  const h = location.hash.replace(/^#/, '');
  if (!h) return out;
  for (const part of h.split('&')){
    const i = part.indexOf('=');
    if (i < 0) continue;
    out[part.slice(0,i)] = part.slice(i+1);
  }
  return out;
}
function decodeCampaignFromHash(){
  const p = readHashParams();
  if (!p.c) return null;
  try {
    const c = unpackJSON(p.c);
    if (!c || c.v !== 1 || !Array.isArray(c.tasks) || !c.tasks.length) throw new Error('bad campaign');
    c.name = String(c.name||'ParkQuest').slice(0,80);
    c.park = String(c.park||'').slice(0,80);
    c.tasks = c.tasks.slice(0,20).map((t,i) => {
      const rawType = String(t.type||'checkin');
      const type = NORMALISE_TYPE[rawType] || (TYPE_META[rawType] ? rawType : 'checkin');
      return {
        id: String(t.id||('t'+i)).slice(0,12),
        type,
        icon: String(t.icon||TYPE_META[type].icon).slice(0,4),
        name: String(t.name||'Stop '+(i+1)).slice(0,80),
        prompt: String(t.prompt||'').slice(0,300),
        lng: +t.lng, lat: +t.lat,
        radius: Math.max(10, Math.min(200, +t.radius || 30)),
        reps: type==='squat' ? Math.max(1, Math.min(20, +t.reps || 3)) : undefined,
      };
    });
    return c;
  } catch (e){
    console.warn('Campaign decode failed:', e);
    toast('Could not read this campaign');
    return null;
  }
}

// ───────────────────────── splash (neo bento) ─────────────────────────
const THEME_META = {
  east  : { icon:'🏖️', tagBg:'b-orange', tag:'Coastal'  },
  bay   : { icon:'🌳', tagBg:'b-green',  tag:'Iconic'   },
  lake  : { icon:'🪷', tagBg:'b-pink',   tag:'Serene'   },
  bishan: { icon:'🌊', tagBg:'b-green',  tag:'Riverside'},
};
function difficultyFor(c){
  // Simple heuristic: more tasks => harder
  if (c.tasks.length >= 5) return { label:'Hard',   bg:'b-pink'   };
  if (c.tasks.length >= 4) return { label:'Medium', bg:'b-orange' };
  return { label:'Easy', bg:'b-green' };
}
function distanceKmFor(c){
  // Synthetic distance: max-min lat/lng span × ~1.4 (zigzag) — close enough for the UI
  if (!c.tasks.length) return 0;
  const xs = c.tasks.map(t=>t.lng), ys = c.tasks.map(t=>t.lat);
  const dx = (Math.max(...xs)-Math.min(...xs)) * 111320 * Math.cos((ys[0]||0)*Math.PI/180);
  const dy = (Math.max(...ys)-Math.min(...ys)) * 110540;
  return Math.max(0.4, Math.sqrt(dx*dx + dy*dy) / 1000 * 1.4);
}

function aggregateStats(){
  // Total stops done across all visited campaigns + total walked.
  let stops=0, total=0, walked=0, done=0;
  loadVisitedRaw().forEach(v => {
    let progress={};
    try { progress = JSON.parse(localStorage.getItem('parkquest_'+v.id+'_progress')||'{}') || {}; }
    catch {}
    const ids = v.taskIds || [];
    total += ids.length;
    const d = ids.filter(id => progress[id]?.done).length;
    stops += d;
    if (d === ids.length && ids.length) done += 1;
    const w = +localStorage.getItem('parkquest_'+v.id+'_walked') || 0;
    walked += w;
  });
  return { stops, total, walked, done };
}
function rankFor(stops){
  if (stops >= 30) return { title:'Trailblazer',  rank:'Level 4' };
  if (stops >= 15) return { title:'Pathfinder',   rank:'Level 3' };
  if (stops >=  5) return { title:'Explorer',     rank:'Level 2' };
  if (stops >=  1) return { title:'Wayfinder',    rank:'Level 1' };
  return                  { title:'Park Beginner',rank:'Level 0' };
}

function renderSplash(){
  renderHero();
  renderStats();
  renderVisitedSection();
  renderFeaturedSection();
  $('#splash').classList.add('show');
}

function renderHero(){
  const visited = loadVisitedWithProgress();
  // Most-recent in-progress quest is the hero; otherwise prompt user to pick.
  const ongoing = visited.find(v => v.pct < 100) || visited[0] || null;
  const card = $('#heroCard');
  if (ongoing){
    card.style.background = 'var(--secondary-container)';
    $('#heroLabel').textContent = ongoing.pct === 100 ? 'Last completed' : 'Current expedition';
    $('#heroName').innerHTML = escapeHtml(ongoing.name).toUpperCase();
    const btn = $('#heroResume');
    btn.textContent = ongoing.pct === 100 ? 'Replay quest' : 'Resume tracking';
    btn.onclick = () => { location.hash = '#c=' + ongoing.hash; };
    $('#heroStat').textContent = ongoing.done + '/' + ongoing.total + ' stops · ' + ongoing.pct + '%';
  } else {
    $('#heroLabel').textContent = 'Welcome aboard';
    $('#heroName').innerHTML = 'PICK A QUEST<br>TO BEGIN';
    const btn = $('#heroResume');
    btn.textContent = 'Browse trails';
    btn.onclick = () => {
      $('#cmpGrid').scrollIntoView({ behavior:'smooth', block:'start' });
    };
    $('#heroStat').textContent = '';
  }
}

function renderStats(){
  const { stops, walked } = aggregateStats();
  const r = rankFor(stops);
  $('#statsTitle').textContent = r.title;
  $('#statsRank').textContent = r.rank;
  // Progress fill: scale to next rank threshold
  const thresholds = [0, 1, 5, 15, 30, 60];
  const next = thresholds.find(x => x > stops) ?? thresholds[thresholds.length-1] + 1;
  const prev = thresholds[Math.max(0, thresholds.indexOf(next) - 1)];
  const span = Math.max(1, next - prev);
  const pct = Math.min(100, Math.round(((stops - prev) / span) * 100));
  $('#totalProgressBar').style.width = pct + '%';
  $('#totalDoneText').textContent = stops + (stops === 1 ? ' stop' : ' stops');
  const km = walked / 1000;
  $('#totalWalkedText').textContent = km < 1
    ? Math.round(walked) + ' m'
    : km.toFixed(2) + ' km';
}

function renderVisitedSection(){
  const section = $('#visitedSection');
  const grid = $('#cmpVisitedGrid');
  const visited = loadVisitedWithProgress();
  if (!visited.length){
    section.style.display = 'none';
    $('#featuredTitle').textContent = 'Featured Trails';
    return;
  }
  $('#featuredTitle').textContent = 'More Trails';
  section.style.display = '';
  grid.innerHTML = visited.map(v => {
    const isDone = v.pct >= 100;
    const tag = isDone ? `<span class="qc-tag green">Done</span>`
                       : v.pct > 0
                         ? `<span class="qc-tag">In progress</span>`
                         : `<span class="qc-tag gray">New</span>`;
    return `
      <div class="quest-card${isDone ? ' done' : ''}" data-hash="${escapeHtml(v.hash)}">
        <div class="qc-body">
          <div class="qc-icon bg-east">${escapeHtml(v.icon || '🌳')}</div>
          <div class="qc-meta">
            <div class="qc-head">
              <h4 class="qc-name">${escapeHtml(v.name)}</h4>
              ${tag}
            </div>
            <div class="qc-badges">
              <span class="qc-badge b-orange">${v.total} stops</span>
              <span class="qc-badge b-pink">${escapeHtml(v.park || 'Singapore')}</span>
            </div>
            <div class="qc-progress">
              <div class="qc-bar"><div style="width:${v.pct}%"></div></div>
              <span class="qc-pct">${v.pct}%</span>
            </div>
          </div>
        </div>
      </div>`;
  }).join('');
  $$('.quest-card', grid).forEach(card => {
    card.addEventListener('click', () => { location.hash = '#c=' + card.dataset.hash; });
  });
  $('#clearVisited').onclick = () => {
    if (!confirm('Forget all visited quests? Your individual progress on each is kept.')) return;
    clearVisited();
    renderHero(); renderStats(); renderVisitedSection();
  };
}

function renderFeaturedSection(){
  const grid = $('#cmpGrid');
  grid.innerHTML = CAMPAIGNS.map((c) => {
    const meta = THEME_META[c.theme] || { icon:'🌳', tag:'Trail', tagBg:'b-orange' };
    const diff = difficultyFor(c);
    const km = distanceKmFor(c).toFixed(1) + ' KM';
    return `
      <div class="quest-card" data-theme="${c.theme}">
        <div class="qc-body">
          <div class="qc-icon bg-${c.theme}">${meta.icon}</div>
          <div class="qc-meta">
            <div class="qc-head">
              <h4 class="qc-name">${escapeHtml(c.name)}</h4>
              <span class="qc-tag">${escapeHtml(meta.tag)}</span>
            </div>
            <div class="qc-badges">
              <span class="qc-badge b-green">${km}</span>
              <span class="qc-badge ${diff.bg}">${diff.label}</span>
              <span class="qc-badge b-orange">${c.tasks.length} stops</span>
            </div>
            <div class="qc-progress">
              <div class="qc-bar"><div style="width:0%"></div></div>
              <span class="qc-pct">Start →</span>
            </div>
          </div>
        </div>
      </div>`;
  }).join('');
  $$('.quest-card', grid).forEach(card => {
    card.addEventListener('click', () => {
      const c = CAMPAIGNS.find(x => x.theme === card.dataset.theme);
      if (!c) return;
      const { theme:_, ...payload } = c;
      location.hash = '#c=' + packJSON(payload);
    });
  });
}

function hideSplash(){ $('#splash').classList.remove('show'); }

// ───────────────────────── persistence ─────────────────────────
function loadMe(){
  try { return JSON.parse(localStorage.getItem('parkquest_me')||'null'); } catch { return null; }
}
function saveMe(me){ try { localStorage.setItem('parkquest_me', JSON.stringify(me)); } catch {} }

// Visited campaigns: most-recent first, capped at 12.
const VISITED_KEY = 'parkquest_visited';
const VISITED_CAP = 12;

function loadVisitedRaw(){
  try { return JSON.parse(localStorage.getItem(VISITED_KEY) || '[]') || []; }
  catch { return []; }
}
function saveVisitedRaw(arr){
  try { localStorage.setItem(VISITED_KEY, JSON.stringify(arr.slice(0, VISITED_CAP))); }
  catch {}
}
function recordVisit(campaign, campaignId, encodedC){
  const taskIds = campaign.tasks.map(t => t.id);
  const entry = {
    id: campaignId,
    name: campaign.name,
    park: campaign.park,
    icon: campaign.tasks[0]?.icon || '🌳',
    taskIds,
    hash: encodedC,            // the value of #c=, so we can rebuild the URL
    visitedAt: Date.now(),
  };
  const list = loadVisitedRaw().filter(v => v && v.id !== campaignId);
  list.unshift(entry);
  saveVisitedRaw(list);
}
function loadVisitedWithProgress(){
  return loadVisitedRaw().map(v => {
    let progress = {};
    try { progress = JSON.parse(localStorage.getItem('parkquest_'+v.id+'_progress')||'{}') || {}; }
    catch {}
    const total = (v.taskIds||[]).length || 1;
    const done  = (v.taskIds||[]).filter(id => progress[id]?.done).length;
    const pct   = Math.round((done/total) * 100);
    return { ...v, total, done, pct };
  });
}
function clearVisited(){
  try { localStorage.removeItem(VISITED_KEY); } catch {}
}
function loadProgress(){
  try {
    state.progress = JSON.parse(localStorage.getItem(state.storeKey('progress'))||'{}') || {};
    state.startedAt = +localStorage.getItem(state.storeKey('startedAt')) || Date.now();
    state.walked = +localStorage.getItem(state.storeKey('walked')) || 0;
  } catch { state.progress = {}; state.startedAt = Date.now(); state.walked = 0; }
}
function saveProgress(){
  try {
    localStorage.setItem(state.storeKey('progress'), JSON.stringify(state.progress));
    localStorage.setItem(state.storeKey('startedAt'), String(state.startedAt));
    localStorage.setItem(state.storeKey('walked'), String(Math.round(state.walked)));
  } catch {}
}
function savePhoto(taskId, dataUrl){
  if (!dataUrl || dataUrl.length > 250 * 1024) return false;
  try { localStorage.setItem(state.storeKey('photo_'+taskId), dataUrl); return true; }
  catch { return false; }
}
function loadPhoto(taskId){
  try { return localStorage.getItem(state.storeKey('photo_'+taskId)) || null; } catch { return null; }
}
function clearCampaignStorage(){
  for (let i = localStorage.length - 1; i >= 0; i--){
    const k = localStorage.key(i);
    if (k && k.startsWith('parkquest_'+state.campaignId+'_')) localStorage.removeItem(k);
  }
}

// ───────────────────────── map ─────────────────────────
function buildMap(){
  if (typeof maplibregl === 'undefined') throw new Error('MapLibre missing');
  const c = state.campaign;
  const map = new maplibregl.Map({
    container:'map',
    style:{
      version:8,
      sources:{
        onemap:{
          type:'raster',
          tiles:['https://www.onemap.gov.sg/maps/tiles/Default/{z}/{x}/{y}.png'],
          //tiles:['https://cartodb-basemaps-a.global.ssl.fastly.net/light_all/{z}/{x}/{y}.png'],
          tileSize:256,
          attribution:'© <a href="https://www.onemap.gov.sg" target="_blank" rel="noopener">OneMap</a> contributors'
        }
      },
      layers:[
        {id:'bg', type:'background', paint:{'background-color':'#f4ecd8'}},
        {id:'onemap', type:'raster', source:'onemap'}
      ]
    },
    center: c.parkCenter,
    zoom: 15.5, minZoom: 11, maxZoom: 19,
    attributionControl: { compact: true },
    pitchWithRotate: false, dragRotate: false, touchPitch: false,
  });
  state.map = map;
  map.on('load', () => { addTaskMarkers(); fitToTasks(); });
}
function fitToTasks(){
  if (!state.map || !state.campaign.tasks.length) return;
  const b = new maplibregl.LngLatBounds();
  state.campaign.tasks.forEach(t => b.extend([t.lng, t.lat]));
  state.map.fitBounds(b, { padding:{top:60,right:40,bottom:220,left:40}, maxZoom:17.5, duration:600 });
}
function addTaskMarkers(){
  state.taskMarkers.forEach(m => m.remove());
  state.taskMarkers = [];
  state.campaign.tasks.forEach((t, i) => {
    const el = document.createElement('div');
    el.className = 'pin' + (state.progress[t.id]?.done ? ' done' : '');
    el.innerHTML = `<div class="body"></div><div class="num"><span>${i+1}</span></div>`;
    el.title = t.name;
    el.addEventListener('click', (e) => { e.stopPropagation(); openTaskModal(t); });
    const m = new maplibregl.Marker({ element: el, anchor: 'bottom' })
      .setLngLat([t.lng, t.lat]).addTo(state.map);
    state.taskMarkers.push(m);
  });
}
function refreshMarkers(){
  state.taskMarkers.forEach((m, i) => {
    const t = state.campaign.tasks[i];
    m.getElement().classList.toggle('done', !!state.progress[t.id]?.done);
  });
}
function setMeMarker(lat, lng){
  if (!state.map) return;
  if (!state.meMarker){
    const el = document.createElement('div'); el.className = 'me-dot';
    state.meMarker = new maplibregl.Marker({ element: el, anchor: 'center' })
      .setLngLat([lng,lat]).addTo(state.map);
  } else {
    state.meMarker.setLngLat([lng,lat]);
  }
}

// ───────────────────────── geolocation ─────────────────────────
function startGeo(){
  if (!('geolocation' in navigator)){ geoFallback(); return; }
  try {
    state.watchId = navigator.geolocation.watchPosition(onGeo, onGeoErr, {
      enableHighAccuracy:true, maximumAge:2000, timeout:15000
    });
  } catch { geoFallback(); }
  setTimeout(() => { if (!state.pos) geoFallback(); }, 6000);
}
function onGeo(p){
  const { latitude:lat, longitude:lng, accuracy:acc } = p.coords;
  const next = { lat, lng, acc };
  if (state.pos){
    const d = metresBetween(state.pos, next);
    if (d > 1.5 && d < 80) state.walked += d;
  }
  state.prevPos = state.pos; state.pos = next;
  setMeMarker(lat, lng);
  updateNextTaskUI();
  if (state.walked) saveProgress();
}
function onGeoErr(){
  if (!state.geoFailedAt){
    state.geoFailedAt = Date.now();
    toast('Cannot read GPS — check permissions');
  }
  geoFallback();
}
function geoFallback(){
  if (state.pos) return;
  const [lng, lat] = state.campaign.parkCenter;
  state.pos = { lat, lng, acc: 9999 };
  setMeMarker(lat, lng);
  updateNextTaskUI();
}

// ───────────────────────── UI: tasks ─────────────────────────
function nextUndoneTask(){
  return state.campaign.tasks.find(t => !state.progress[t.id]?.done) || null;
}
function renderTaskList(){
  const ul = $('#taskList');
  ul.innerHTML = state.campaign.tasks.map((t, i) => {
    const done = !!state.progress[t.id]?.done;
    const d = state.pos ? metresBetween(state.pos, {lat:t.lat,lng:t.lng}) : NaN;
    const sub = done
      ? 'Stamped ' + new Date(state.progress[t.id].ts).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})
      : (t.prompt || '');
    return `<li class="task-row${done?' done':''}" data-id="${t.id}">
      <div class="icon">${escapeHtml(t.icon)}</div>
      <div class="meta">
        <div class="name">${i+1}. ${escapeHtml(t.name)}</div>
        <div class="sub">${escapeHtml(sub)}</div>
      </div>
      <div class="badge">${done ? '✓' : fmtDist(d)}</div>
    </li>`;
  }).join('');
  $$('.task-row', ul).forEach(row => {
    row.addEventListener('click', () => {
      const t = state.campaign.tasks.find(x => x.id === row.dataset.id);
      if (t) openTaskModal(t);
    });
  });
}
function updateNextTaskUI(){
  const total = state.campaign.tasks.length;
  const done = state.campaign.tasks.filter(t => state.progress[t.id]?.done).length;
  $('#statDone').textContent = done + '/' + total;
  $('#statWalked').textContent = fmtDist(state.walked || 0);
  $('#progressFill').style.width = (total ? (done/total*100) : 0) + '%';
  const nx = nextUndoneTask();
  const card = $('#nextCard');
  if (nx){
    card.style.display = '';
    $('#nextIcon').textContent = nx.icon;
    $('#nextName').textContent = nx.name;
    if (state.pos){
      const d = metresBetween(state.pos, {lat:nx.lat,lng:nx.lng});
      $('#nextDist').textContent = (d <= nx.radius ? "You're here" : fmtDist(d) + ' away');
    } else {
      $('#nextDist').textContent = 'Locating…';
    }
    $('#nextGo').onclick = () => openTaskModal(nx);
  } else {
    card.style.display = 'none';
  }
  renderTaskList();
  if (done === total && total > 0) showFinish();
}

// ───────────────────────── modal helpers ─────────────────────────
function closeModal(){
  $('#modalBg').classList.remove('show');
  $('#modalBody').innerHTML = '';
  stopDetectorLoop();
}
$('#modalBg').addEventListener('click', (e) => { if (e.target === $('#modalBg')) closeModal(); });

function withinRadius(t){
  if (!state.pos) return { d: Infinity, ok: false };
  const d = metresBetween(state.pos, { lat:t.lat, lng:t.lng });
  return { d, ok: d <= t.radius + Math.min(40, state.pos.acc||0) };
}
function gateBlock(t){
  const { d, ok } = withinRadius(t);
  return `<div class="gate ${ok?'ok':''}">
    ${ok ? "✅ You're in range — go for it." : `📍 ${fmtDist(d)} away. Get within ${t.radius} m to stamp.`}
  </div>`;
}

function gmapsLinkHtml(t){
  // Deep link: on mobile this hands off to the Google Maps app;
  // on desktop it opens the web version, where the place card has a Photos tab.
  const url = `https://www.google.com/maps/search/?api=1&query=${t.lat},${t.lng}`;
  return `<a class="gmaps-link" href="${url}" target="_blank" rel="noopener noreferrer">
    📸 See this spot on Google Maps ↗
  </a>`;
}

function openTaskModal(t){
  if (state.progress[t.id]?.done){ openDoneModal(t); return; }
  switch (t.type){
    case 'checkin': openCheckinModal(t); break;
    case 'tree':    openTreeModal(t); break;
    case 'victory': openVictoryModal(t); break;
    case 'squat':   openSquatModal(t); break;
    default:        openCheckinModal(t);
  }
}

function openDoneModal(t){
  const photo = loadPhoto(t.id);
  $('#modalBody').innerHTML = `
    <h3>${escapeHtml(t.icon)} ${escapeHtml(t.name)}</h3>
    <div class="prompt">Stamped ${new Date(state.progress[t.id].ts).toLocaleString()}.</div>
    ${gmapsLinkHtml(t)}
    ${photo ? `<img class="photo-preview" src="${photo}" alt="">` : ''}
    <div class="row" style="justify-content:flex-end">
      <button class="btn primary" id="closeM">Close</button>
    </div>`;
  $('#modalBg').classList.add('show');
  $('#closeM').onclick = closeModal;
}

// ───────────────────────── checkin ─────────────────────────
function openCheckinModal(t){
  const { ok } = withinRadius(t);
  $('#modalBody').innerHTML = `
    <h3>${escapeHtml(t.icon)} ${escapeHtml(t.name)}</h3>
    <div class="prompt">${escapeHtml(t.prompt)}</div>
    ${gmapsLinkHtml(t)}
    ${gateBlock(t)}
    <div class="row" style="gap:8px">
      <button class="btn ghost" id="closeM">Cancel</button>
      <button class="btn primary" id="stampM" ${ok?'':'disabled style="opacity:.5"'}>Check in</button>
    </div>`;
  $('#modalBg').classList.add('show');
  $('#closeM').onclick = closeModal;
  $('#stampM').onclick = () => {
    if (!withinRadius(t).ok){ toast('Move closer to the spot first'); return; }
    completeTask(t);
  };
}

// ───────────────────────── tree (snap → classify) ─────────────────────────
const TREE_KEYWORDS = [
  'tree','plant','leaf','flower','fern','palm','oak','pine','fig','willow',
  'bamboo','branch','forest','wood','grass','bush','shrub','garden','bonsai',
  'vine','ivy','moss','mushroom','fungus','daisy','rose','orchid','tulip',
  'sunflower','hibiscus','lily','rapeseed','buckeye','agaric','cardoon',
  'artichoke','broccoli','cauliflower','jacaranda','frangipani','banyan',
  'fronds','foliage','botanical','herbal','greenhouse','park'
];

async function openTreeModal(t){
  const { ok } = withinRadius(t);
  $('#modalBody').innerHTML = `
    <h3>${escapeHtml(t.icon)} ${escapeHtml(t.name)}</h3>
    <div class="prompt">${escapeHtml(t.prompt)}</div>
    ${gmapsLinkHtml(t)}
    ${gateBlock(t)}
    <div class="cam-wrap" id="treeWrap" style="display:none">
      <video id="treeVid" playsinline muted autoplay></video>
      <canvas id="treeCanvas" style="display:none"></canvas>
    </div>
    <img id="treeShot" class="photo-preview" style="display:none" alt="" />
    <div id="treeResult"></div>
    <div class="row" style="gap:8px;flex-wrap:wrap">
      <button class="btn ghost" id="closeM">Cancel</button>
      <button class="btn" id="startCamM" ${ok?'':'disabled style="opacity:.5"'}>Open camera</button>
      <button class="btn primary" id="snapM" disabled style="opacity:.5">Snap</button>
    </div>
    <p id="treeStatus" style="font-size:12px;color:var(--ink-2);margin-top:8px"></p>`;
  $('#modalBg').classList.add('show');
  $('#closeM').onclick = closeModal;

  let classifier = null;
  let stream = null;
  const video = $('#treeVid');
  const wrap = $('#treeWrap');
  const status = $('#treeStatus');
  const snapBtn = $('#snapM');
  const startBtn = $('#startCamM');

  startBtn.onclick = async () => {
    if (!withinRadius(t).ok){ toast('Move closer to the spot first'); return; }
    startBtn.disabled = true; startBtn.style.opacity = .5;
    status.textContent = 'Loading model…';
    try {
      const vision = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs');
      const { ImageClassifier, FilesetResolver } = vision;
      const fileset = await FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm');
      classifier = await ImageClassifier.createFromOptions(fileset, {
        baseOptions:{
          modelAssetPath:'https://storage.googleapis.com/mediapipe-models/image_classifier/efficientnet_lite0/float32/1/efficientnet_lite0.tflite',
          delegate:'GPU'
        },
        maxResults: 5,
        runningMode: 'IMAGE',
      });
    } catch (e){
      status.textContent = 'Model failed to load. Tap to stamp manually.';
      $('#snapM').textContent = 'Stamp manually';
      $('#snapM').disabled = false; $('#snapM').style.opacity = 1;
      $('#snapM').onclick = () => completeTask(t);
      return;
    }
    state.detector = classifier;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video:{ facingMode:{ ideal:'environment' }, width:{ideal:1280}, height:{ideal:960} }, audio:false });
    } catch (e){
      status.textContent = 'Camera blocked. Tap to stamp manually.';
      $('#snapM').textContent = 'Stamp manually';
      $('#snapM').disabled = false; $('#snapM').style.opacity = 1;
      $('#snapM').onclick = () => completeTask(t);
      return;
    }
    state.detectorStream = stream;
    video.srcObject = stream; video.style.transform = 'none'; // back camera = no mirror
    await video.play().catch(()=>{});
    wrap.style.display = '';
    snapBtn.disabled = false; snapBtn.style.opacity = 1;
    status.textContent = 'Frame the tree, then tap Snap.';
  };

  snapBtn.onclick = async () => {
    if (!classifier) return;
    if (!video.videoWidth){ toast('Camera not ready'); return; }
    const w = video.videoWidth, h = video.videoHeight;
    const c = $('#treeCanvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d'); ctx.drawImage(video, 0, 0, w, h);
    const dataUrl = c.toDataURL('image/jpeg', 0.78);
    const shot = $('#treeShot'); shot.src = dataUrl; shot.style.display = '';
    wrap.style.display = 'none';
    status.textContent = 'Classifying…';
    let res;
    try {
      res = classifier.classify(c);
    } catch (e){
      status.textContent = 'Classification failed.';
      return;
    }
    const cats = (res.classifications?.[0]?.categories || []).slice(0, 5);
    const top = cats.map(x => ({ name: (x.categoryName||x.displayName||'').toLowerCase(), score: x.score }));
    const match = top.find(x => x.score > 0.05 && TREE_KEYWORDS.some(k => x.name.includes(k)));
    const result = $('#treeResult');
    if (match){
      result.innerHTML = `<div class="tree-result match">
        🌳 Tree confirmed — looks like <b>${escapeHtml(match.name)}</b> (${Math.round(match.score*100)}% sure).
      </div>`;
      // close any active stream now
      stopDetectorLoop();
      status.textContent = 'Stamping…';
      savePhoto(t.id, await downscaleDataUrl(dataUrl, 800, 0.75));
      setTimeout(() => completeTask(t), 600);
    } else {
      const list = top.slice(0,3).map(x => `<li>${escapeHtml(x.name)} — ${Math.round(x.score*100)}%</li>`).join('');
      result.innerHTML = `<div class="tree-result miss">
        🤔 We didn't spot a tree in that one. Top guesses:
        <ul>${list}</ul>
      </div>
      <div class="row" style="gap:8px">
        <button class="btn" id="retryM">Retry</button>
        <button class="btn primary" id="acceptM">Stamp anyway</button>
      </div>`;
      status.textContent = '';
      $('#retryM').onclick = () => {
        result.innerHTML = '';
        shot.style.display = 'none';
        wrap.style.display = '';
        status.textContent = 'Frame the tree, then tap Snap.';
      };
      $('#acceptM').onclick = async () => {
        savePhoto(t.id, await downscaleDataUrl(dataUrl, 800, 0.75));
        completeTask(t);
      };
    }
  };
}

async function downscaleDataUrl(dataUrl, maxDim, q){
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      let { width:w, height:h } = img;
      const s = Math.min(1, maxDim / Math.max(w,h));
      w = Math.round(w*s); h = Math.round(h*s);
      const c = document.createElement('canvas'); c.width=w; c.height=h;
      c.getContext('2d').drawImage(img, 0, 0, w, h);
      let out = c.toDataURL('image/jpeg', q);
      while (out.length > 200*1024 && q > 0.4){
        q -= 0.1; out = c.toDataURL('image/jpeg', q);
      }
      resolve(out);
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

// ───────────────────────── victory (hand landmark) ─────────────────────────
const HAND_CONNECTIONS = [
  [0,1],[1,2],[2,3],[3,4],
  [0,5],[5,6],[6,7],[7,8],
  [5,9],[9,10],[10,11],[11,12],
  [9,13],[13,14],[14,15],[15,16],
  [13,17],[17,18],[18,19],[19,20],
  [0,17]
];
function isVictoryGesture(lm){
  if (!lm || lm.length < 21) return false;
  const indexExt  = lm[8].y  < lm[6].y  - 0.02;
  const middleExt = lm[12].y < lm[10].y - 0.02;
  const ringFold  = lm[16].y > lm[14].y - 0.02;
  const pinkyFold = lm[20].y > lm[18].y - 0.02;
  // separation between index and middle (so a "two fingers up" doesn't merge)
  const sep = Math.hypot(lm[8].x - lm[12].x, lm[8].y - lm[12].y);
  return indexExt && middleExt && ringFold && pinkyFold && sep > 0.04;
}
function drawHand(ctx, lm, w, h, isMatch){
  HAND_CONNECTIONS.forEach((conn, i) => {
    const a = lm[conn[0]], b = lm[conn[1]];
    const hue = (i * 17 + (Date.now()/24)) % 360;
    ctx.lineCap = 'round';
    ctx.strokeStyle = isMatch ? `hsl(${hue}, 100%, 65%)` : `hsl(${hue}, 60%, 55%)`;
    ctx.lineWidth = isMatch ? 6 : 4;
    ctx.beginPath();
    ctx.moveTo(a.x*w, a.y*h);
    ctx.lineTo(b.x*w, b.y*h);
    ctx.stroke();
  });
  lm.forEach((p, i) => {
    const x = p.x*w, y = p.y*h;
    const isTip = [4,8,12,16,20].includes(i);
    const r = isTip ? 7 : 4;
    if (isMatch && isTip){
      const grad = ctx.createRadialGradient(x,y,0,x,y,r*3);
      grad.addColorStop(0,'rgba(255,230,120,1)');
      grad.addColorStop(1,'rgba(255,200,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(x,y,r*3,0,Math.PI*2); ctx.fill();
    }
    ctx.fillStyle = isMatch ? '#fff7c2' : (isTip ? '#fff' : '#ffd9a1');
    ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fill();
    ctx.strokeStyle = '#2a241a'; ctx.lineWidth = 1.5; ctx.stroke();
  });
}

async function openVictoryModal(t){
  const { ok } = withinRadius(t);
  $('#modalBody').innerHTML = `
    <h3>${escapeHtml(t.icon)} ${escapeHtml(t.name)}</h3>
    <div class="prompt">${escapeHtml(t.prompt)}</div>
    ${gmapsLinkHtml(t)}
    ${gateBlock(t)}
    <div class="cam-wrap" id="vWrap" style="display:none">
      <video id="vVid" playsinline muted autoplay></video>
      <canvas id="vCanvas"></canvas>
      <div class="victory-banner" id="vBanner">VICTORY ✌️</div>
      <div class="meter"><div id="vMeter"></div></div>
    </div>
    <div class="row" style="gap:8px">
      <button class="btn ghost" id="closeM">Cancel</button>
      <button class="btn" id="manualM">Stamp manually</button>
      <button class="btn primary" id="startCamM" ${ok?'':'disabled style="opacity:.5"'}>Start camera</button>
    </div>
    <p id="vStatus" style="font-size:12px;color:var(--ink-2);margin-top:8px"></p>`;
  $('#modalBg').classList.add('show');
  $('#closeM').onclick = closeModal;
  $('#manualM').onclick = () => {
    if (!withinRadius(t).ok){ toast('Move closer to the spot first'); return; }
    completeTask(t);
  };
  $('#startCamM').onclick = () => startVictory(t);
}

async function startVictory(t){
  const status = $('#vStatus');
  const wrap = $('#vWrap');
  status.textContent = 'Loading hand model…';
  let vision;
  try {
    vision = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs');
  } catch { status.textContent = 'Model failed. Use manual stamp.'; return; }
  const { HandLandmarker, FilesetResolver } = vision;
  let landmarker;
  try {
    const fs = await FilesetResolver.forVisionTasks(
      'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm');
    landmarker = await HandLandmarker.createFromOptions(fs, {
      baseOptions:{
        modelAssetPath:'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
        delegate:'GPU'
      },
      runningMode:'VIDEO', numHands:2
    });
  } catch { status.textContent = 'Model failed. Use manual stamp.'; return; }

  const video = $('#vVid');
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video:{ facingMode:'user', width:{ideal:640}, height:{ideal:480} }, audio:false });
  } catch { status.textContent = 'Camera blocked. Use manual stamp.'; return; }
  state.detectorStream = stream; state.detector = landmarker;
  video.srcObject = stream; await video.play().catch(()=>{});
  wrap.style.display = '';
  status.textContent = 'Make a peace sign ✌️ — hold for a moment.';

  const canvas = $('#vCanvas'); const ctx = canvas.getContext('2d');
  const meter = $('#vMeter'); const banner = $('#vBanner');

  let matchSince = 0;

  const tick = () => {
    if (!state.detectorStream) return;
    if (video.readyState >= 2){
      const w = video.videoWidth || 640, h = video.videoHeight || 480;
      if (canvas.width !== w){ canvas.width = w; canvas.height = h; }
      let res;
      try { res = landmarker.detectForVideo(video, performance.now()); }
      catch { state.detectorLoop = requestAnimationFrame(tick); return; }
      ctx.clearRect(0,0,canvas.width,canvas.height);
      const hands = res?.landmarks || [];
      let anyVictory = false;
      for (const lm of hands){
        const v = isVictoryGesture(lm);
        anyVictory = anyVictory || v;
        drawHand(ctx, lm, w, h, v);
      }
      banner.classList.toggle('show', anyVictory);
      if (anyVictory){
        if (!matchSince) matchSince = performance.now();
        const dur = performance.now() - matchSince;
        meter.style.width = Math.min(100, dur/10) + '%';
        meter.classList.add('match');
        if (dur >= 1000){
          stopDetectorLoop();
          completeTask(t);
          return;
        }
      } else {
        matchSince = 0;
        meter.style.width = '0';
        meter.classList.remove('match');
      }
    }
    state.detectorLoop = requestAnimationFrame(tick);
  };
  state.detectorLoop = requestAnimationFrame(tick);
}

// ───────────────────────── squat (rep counter) ─────────────────────────
const LM_POSE = { LSh:11, RSh:12, LHi:23, RHi:24, LKn:25, RKn:26, LAn:27, RAn:28 };
function angleAt(a, b, c){
  const bax = a.x - b.x, bay = a.y - b.y;
  const bcx = c.x - b.x, bcy = c.y - b.y;
  const dot = bax*bcx + bay*bcy;
  const m = Math.hypot(bax,bay) * Math.hypot(bcx,bcy) || 1e-6;
  return Math.acos(Math.max(-1, Math.min(1, dot/m))) * 180 / Math.PI;
}
function kneeAngle(lm){
  // Use whichever side has visible landmarks; average if both
  const left = lm[LM_POSE.LHi] && lm[LM_POSE.LKn] && lm[LM_POSE.LAn];
  const right = lm[LM_POSE.RHi] && lm[LM_POSE.RKn] && lm[LM_POSE.RAn];
  if (!left && !right) return null;
  const lAng = left  ? angleAt(lm[LM_POSE.LHi], lm[LM_POSE.LKn], lm[LM_POSE.LAn]) : null;
  const rAng = right ? angleAt(lm[LM_POSE.RHi], lm[LM_POSE.RKn], lm[LM_POSE.RAn]) : null;
  if (lAng != null && rAng != null) return (lAng + rAng) / 2;
  return lAng != null ? lAng : rAng;
}

async function openSquatModal(t){
  const { ok } = withinRadius(t);
  const target = t.reps || 3;
  const repsHtml = Array.from({length: target}, (_,i)=>`<div class="rep-dot" data-i="${i}">${i+1}</div>`).join('');
  $('#modalBody').innerHTML = `
    <h3>${escapeHtml(t.icon)} ${escapeHtml(t.name)}</h3>
    <div class="prompt">${escapeHtml(t.prompt)} Target: <b>${target} squats</b>.</div>
    ${gmapsLinkHtml(t)}
    ${gateBlock(t)}
    <div class="reps-display" id="repsDisplay">${repsHtml}</div>
    <div class="squat-phase" id="squatPhase"></div>
    <div class="cam-wrap" id="sqWrap" style="display:none">
      <video id="sqVid" playsinline muted autoplay></video>
      <canvas id="sqCanvas"></canvas>
    </div>
    <div class="row" style="gap:8px">
      <button class="btn ghost" id="closeM">Cancel</button>
      <button class="btn" id="manualM">Stamp manually</button>
      <button class="btn primary" id="startCamM" ${ok?'':'disabled style="opacity:.5"'}>Start counting</button>
    </div>
    <p id="sqStatus" style="font-size:12px;color:var(--ink-2);margin-top:8px"></p>`;
  $('#modalBg').classList.add('show');
  $('#closeM').onclick = closeModal;
  $('#manualM').onclick = () => {
    if (!withinRadius(t).ok){ toast('Move closer to the spot first'); return; }
    completeTask(t);
  };
  $('#startCamM').onclick = () => startSquat(t, target);
}

async function startSquat(t, target){
  const status = $('#sqStatus');
  status.textContent = 'Loading pose model…';
  let vision;
  try {
    vision = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs');
  } catch { status.textContent = 'Model failed. Use manual stamp.'; return; }
  const { PoseLandmarker, FilesetResolver, DrawingUtils } = vision;
  let landmarker;
  try {
    const fs = await FilesetResolver.forVisionTasks(
      'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm');
    landmarker = await PoseLandmarker.createFromOptions(fs, {
      baseOptions:{
        modelAssetPath:'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
        delegate:'GPU'
      },
      runningMode:'VIDEO', numPoses:1
    });
  } catch { status.textContent = 'Model failed. Use manual stamp.'; return; }

  const video = $('#sqVid');
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video:{ facingMode:'user', width:{ideal:640}, height:{ideal:480} }, audio:false });
  } catch { status.textContent = 'Camera blocked. Use manual stamp.'; return; }
  state.detectorStream = stream; state.detector = landmarker;
  video.srcObject = stream; await video.play().catch(()=>{});
  $('#sqWrap').style.display = '';
  status.textContent = 'Stand back so we can see your full body.';

  const canvas = $('#sqCanvas'); const ctx = canvas.getContext('2d');
  const draw = new DrawingUtils(ctx);
  const phaseEl = $('#squatPhase');

  let phase = 'up';   // current phase: 'up' or 'down'
  let count = 0;
  let lastTransition = 0;

  const setPhase = (p) => {
    phase = p;
    phaseEl.innerHTML = p === 'down'
      ? '<span class="phase-down">▼ Going down</span>'
      : '<span class="phase-up">▲ Standing up</span>';
  };
  const markRep = (i) => {
    const el = $(`#repsDisplay [data-i="${i}"]`);
    if (el) el.classList.add('done');
  };

  setPhase('up');

  const tick = () => {
    if (!state.detectorStream) return;
    if (video.readyState >= 2){
      const w = video.videoWidth || 640, h = video.videoHeight || 480;
      if (canvas.width !== w){ canvas.width = w; canvas.height = h; }
      let res;
      try { res = landmarker.detectForVideo(video, performance.now()); }
      catch { state.detectorLoop = requestAnimationFrame(tick); return; }
      ctx.clearRect(0,0,canvas.width,canvas.height);
      const lms = res?.landmarks?.[0];
      if (lms){
        try {
          draw.drawConnectors(lms, PoseLandmarker.POSE_CONNECTIONS,
            { color:'rgba(255,255,255,.85)', lineWidth:4 });
          draw.drawLandmarks(lms, { color:'#7fff7f', radius:3 });
        } catch {}
        const ang = kneeAngle(lms);
        if (ang != null){
          status.textContent = `Knee: ${Math.round(ang)}°  ·  Reps: ${count}/${target}`;
          const now = performance.now();
          if (phase === 'up' && ang < 110 && now - lastTransition > 350){
            setPhase('down'); lastTransition = now;
          } else if (phase === 'down' && ang > 160 && now - lastTransition > 350){
            count += 1; markRep(count - 1); lastTransition = now;
            if (count >= target){
              status.textContent = `Done! ${count} reps logged.`;
              stopDetectorLoop();
              setTimeout(() => completeTask(t), 600);
              return;
            }
            setPhase('up');
          }
        }
      } else {
        status.textContent = 'Step back — full body needs to be in frame.';
      }
    }
    state.detectorLoop = requestAnimationFrame(tick);
  };
  state.detectorLoop = requestAnimationFrame(tick);
}

// ───────────────────────── shared cleanup ─────────────────────────
function stopDetectorLoop(){
  if (state.detectorLoop){ cancelAnimationFrame(state.detectorLoop); state.detectorLoop = null; }
  if (state.detectorStream){
    try { state.detectorStream.getTracks().forEach(tr => tr.stop()); } catch {}
    state.detectorStream = null;
  }
  if (state.detector){ try { state.detector.close(); } catch {} state.detector = null; }
}

// ───────────────────────── completion / sharing ─────────────────────────
function completeTask(t){
  if (state.progress[t.id]?.done) return;
  state.progress[t.id] = { done: true, ts: Date.now() };
  saveProgress();
  refreshMarkers();
  closeModal();
  flashStamp(t);
  updateNextTaskUI();
}
function flashStamp(t){
  const stamp = $('#stamp');
  $('#stampSeal').textContent = (t.icon || '✓') + ' STAMPED!';
  stamp.classList.remove('show'); void stamp.offsetWidth;
  stamp.classList.add('show');
  setTimeout(()=>stamp.classList.remove('show'), 1100);
}
function buildShareUrl(includeProgress){
  const base = location.origin + location.pathname;
  let url = base + '#c=' + packJSON(state.campaign);
  if (includeProgress){
    const pkg = {
      me: state.me || {handle:'Player', emoji:'🌳'},
      progress: state.progress,
      startedAt: state.startedAt,
      walked: Math.round(state.walked||0),
    };
    url += '&p=' + packJSON(pkg);
  }
  return url;
}
async function shareUrl(url, title){
  try {
    if (navigator.share){ await navigator.share({ title, url }); return; }
  } catch {}
  try { await navigator.clipboard.writeText(url); toast('Link copied'); }
  catch { prompt('Copy this link', url); }
}
function showFinish(){
  if ($('#finish').classList.contains('show')) return;
  $('#fStops').textContent = state.campaign.tasks.length;
  $('#fWalked').textContent = fmtDist(state.walked || 0);
  $('#fTime').textContent = fmtMin(Date.now() - state.startedAt);
  $('#fName').textContent = (state.me?.emoji||'🌳') + ' ' + (state.me?.handle||'You');
  $('#finish').classList.add('show');
}

// ───────────────────────── onboarding ─────────────────────────
const EMOJIS = ['🌳','🐦','🌸','🦋','🐢','🦦','🦔','🐝','🌿','🍃','🌺','🦜','🌻','🐞','🦩','🐛'];
function maybeShowOnboard(){
  state.me = loadMe();
  if (!state.me){
    const grid = $('#emojiGrid');
    grid.innerHTML = EMOJIS.map(e => `<button data-e="${e}">${e}</button>`).join('');
    let chosen = EMOJIS[0];
    grid.querySelector('button').classList.add('sel');
    grid.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      $$('button', grid).forEach(x => x.classList.remove('sel'));
      b.classList.add('sel'); chosen = b.dataset.e;
    });
    $('#onboardSub').textContent = `Walking the "${state.campaign.name}" trail. Pick a name for your stamp.`;
    $('#onboard').classList.add('show');
    $('#startBtn').onclick = () => {
      const handle = ($('#handleInput').value || '').trim().slice(0,20) || 'Player';
      state.me = { handle, emoji: chosen };
      saveMe(state.me);
      $('#onboard').classList.remove('show');
    };
  }
}

// ───────────────────────── sheet wiring ─────────────────────────
// Three snap points expressed as a fraction of the sheet's height,
// translated downward — 0 means fully open, 1 means fully tucked.
const SNAPS = { full: 0, mid: 0.45, peek: 0.82 };
const SNAP_ORDER = ['full', 'mid', 'peek'];

function setSheetSnap(snap, animate = true){
  const sheet = $('#sheet');
  if (!animate) sheet.classList.add('dragging');
  sheet.dataset.snap = snap;
  sheet.style.setProperty('--y', `${SNAPS[snap] * 100}%`);
  if (!animate){
    requestAnimationFrame(() => sheet.classList.remove('dragging'));
  }
}

function nearestSnap(fraction, velocity){
  // velocity is fraction-per-ms (positive = moving down).
  // If user flicks, bias toward the next snap in that direction.
  const flick = Math.abs(velocity) > 0.0015;
  const ordered = [['full', 0], ['mid', 0.45], ['peek', 0.82]];
  if (flick){
    if (velocity > 0){
      // dragging down — pick the nearest snap that's >= current fraction
      for (const [k, v] of ordered) if (v >= fraction - 0.02) return k;
      return 'peek';
    } else {
      for (let i = ordered.length - 1; i >= 0; i--){
        const [k, v] = ordered[i];
        if (v <= fraction + 0.02) return k;
      }
      return 'full';
    }
  }
  // No flick — snap to nearest by distance.
  let best = ordered[0][0], bestD = Infinity;
  for (const [k, v] of ordered){
    const d = Math.abs(v - fraction);
    if (d < bestD){ bestD = d; best = k; }
  }
  return best;
}

function wireSheet(){
  const sheet = $('#sheet');
  const handle = $('#sheetHandle');
  $('#sheetTitle').textContent = state.campaign.name;
  $('#campaignName').textContent = state.campaign.name;
  setSheetSnap('peek', false);

  let dragging = false;
  let startY = 0, startFraction = 0, lastY = 0, lastT = 0, velocity = 0;
  let movedPx = 0;
  const sheetH = () => sheet.getBoundingClientRect().height;

  const onDown = (e) => {
    // Don't hijack drags that start on a button inside the head.
    if (e.target.closest('button')) return;
    dragging = true;
    movedPx = 0;
    sheet.classList.add('dragging');
    const cur = sheet.dataset.snap || 'peek';
    startFraction = SNAPS[cur] ?? 0.82;
    startY = lastY = e.clientY;
    lastT = performance.now();
    velocity = 0;
    handle.setPointerCapture?.(e.pointerId);
  };
  const onMove = (e) => {
    if (!dragging) return;
    e.preventDefault();
    const dy = e.clientY - startY;
    movedPx = Math.max(movedPx, Math.abs(dy));
    const h = sheetH();
    let frac = startFraction + dy / h;
    // rubber-band past the limits
    if (frac < 0) frac = frac * 0.35;
    if (frac > 1) frac = 1 + (frac - 1) * 0.35;
    sheet.style.setProperty('--y', `${frac * 100}%`);
    const now = performance.now();
    const dt = now - lastT;
    if (dt > 0) velocity = (e.clientY - lastY) / h / dt;
    lastY = e.clientY; lastT = now;
  };
  const onUp = (e) => {
    if (!dragging) return;
    dragging = false;
    sheet.classList.remove('dragging');
    handle.releasePointerCapture?.(e.pointerId);
    const h = sheetH();
    const cur = parseFloat(sheet.style.getPropertyValue('--y')) / 100;
    // Tap (no real movement) toggles peek <-> mid
    if (movedPx < 6){
      const at = sheet.dataset.snap || 'peek';
      setSheetSnap(at === 'peek' ? 'mid' : 'peek');
      return;
    }
    setSheetSnap(nearestSnap(isNaN(cur) ? startFraction : cur, velocity));
  };

  handle.addEventListener('pointerdown', onDown);
  handle.addEventListener('pointermove', onMove);
  handle.addEventListener('pointerup', onUp);
  handle.addEventListener('pointercancel', onUp);

  $('#shareBtn').addEventListener('click', () => shareUrl(buildShareUrl(true), state.campaign.name));
  $('#shareBtn2').addEventListener('click', () => shareUrl(buildShareUrl(true), state.campaign.name));
  $('#recenterBtn').addEventListener('click', () => {
    if (state.pos && state.map) state.map.flyTo({ center:[state.pos.lng, state.pos.lat], zoom: 17.5 });
    else fitToTasks();
  });
  $('#homeBtn').addEventListener('click', () => {
    // Strip the hash to return to the splash. hashchange listener re-runs init.
    if (location.hash) location.hash = '';
    else init();
  });
  $('#resetBtn').addEventListener('click', () => {
    if (!confirm('Reset progress for this quest?')) return;
    clearCampaignStorage();
    state.progress = {}; state.walked = 0; state.startedAt = Date.now();
    saveProgress(); refreshMarkers(); updateNextTaskUI();
    toast('Progress reset');
  });
  $('#finishClose').addEventListener('click', () => $('#finish').classList.remove('show'));
  $('#finishShare').addEventListener('click', () => shareUrl(buildShareUrl(true), state.campaign.name));

  // Slide up to mid after a beat, so the user gets a hint of the task list.
  setTimeout(() => setSheetSnap('mid'), 350);
}

// ───────────────────────── init ─────────────────────────
function teardownGame(){
  stopDetectorLoop();
  if (state.watchId != null && navigator.geolocation){
    try { navigator.geolocation.clearWatch(state.watchId); } catch {}
  }
  state.watchId = null; state.pos = null; state.prevPos = null;
  if (state.meMarker){ state.meMarker.remove(); state.meMarker = null; }
  state.taskMarkers.forEach(m => m.remove()); state.taskMarkers = [];
  if (state.map){ try { state.map.remove(); } catch {} state.map = null; }
  setSheetSnap('peek', false);
  closeModal();
  $('#finish').classList.remove('show');
  $('#onboard').classList.remove('show');
}

function init(){
  teardownGame();
  state.campaign = decodeCampaignFromHash();
  if (!state.campaign){
    renderSplash();
    return;
  }
  hideSplash();
  state.campaignId = hashId(state.campaign.name + '|' + state.campaign.tasks.map(t=>t.id).join(','));
  loadProgress();

  const p = readHashParams();
  if (p.p){ try { state.sharedProgress = unpackJSON(p.p); } catch {} }

  // Remember this trail so it shows up under "Continue your quests" on /home.
  if (p.c) recordVisit(state.campaign, state.campaignId, p.c);

  wireSheet();
  maybeShowOnboard();
  updateNextTaskUI();

  try { buildMap(); }
  catch (e){
    console.warn('Map failed:', e);
    $('#map').innerHTML = '<div style="display:grid;place-items:center;height:100%;color:#5a4f3c;font-weight:700">Map could not load — your stamps still work.</div>';
  }

  startGeo();
}

window.addEventListener('hashchange', init);
document.addEventListener('visibilitychange', () => { if (document.hidden) stopDetectorLoop(); });
document.addEventListener('DOMContentLoaded', init);

})();
