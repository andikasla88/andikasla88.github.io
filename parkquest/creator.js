/* ParkQuest SG — Creator */
(() => {
'use strict';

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
function packJSON(obj){ return b64uEncode(pako.deflate(JSON.stringify(obj))); }

function shortId(){
  const c = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let out=''; for (let i=0;i<5;i++) out += c[Math.floor(Math.random()*c.length)];
  return out;
}

// ───────────────────────── state ─────────────────────────
const state = {
  step: 1,
  campaign: {
    v: 1,
    name: '',
    park: '',
    parkCenter: [103.8198, 1.3521], // SG centre default
    tasks: []
  },
  map: null,
  taskMarkers: [],
  radiusEl: null,
  selectedTaskId: null,
  draftPin: null,         // {lng,lat} for new task being placed
};

const TASK_TYPES = [
  { v:'checkin', label:'Check in',     icon:'📍' },
  { v:'tree',    label:'Tree photo',   icon:'🌳' },
  { v:'victory', label:'Victory pose', icon:'✌️' },
  { v:'squat',   label:'Squat reps',   icon:'🏋️' },
];
const TYPE_LABEL = Object.fromEntries(TASK_TYPES.map(x => [x.v, x.label]));
const TASK_ICONS = ['📍','🌳','🐦','🌸','🦋','🐢','🦦','🐝','🌿','🍃','🌺','🦜','🌻','🐞','🦩','🐛','🌊','🪨','🏛️','🎨','📷','🤝','🚶','🏃','🪷','🌅','🌉','🌙','☀️','⛲','🛝','🎪','✌️','🏋️','🏖️','🛤️','🪷','🌴','🍃'];

// ───────────────────────── map ─────────────────────────
function initMap(){
  if (typeof maplibregl === 'undefined'){
    $('#map').innerHTML = '<div style="display:grid;place-items:center;height:100%;color:#5a4f3c">Map could not load.</div>';
    return;
  }
  const map = new maplibregl.Map({
    container:'map',
    style:{
      version:8,
      sources:{
        onemap:{
          type:'raster',
          tiles:['https://www.onemap.gov.sg/maps/tiles/Default/{z}/{x}/{y}.png'],
          tileSize:256,
          attribution:'© <a href="https://www.onemap.gov.sg" target="_blank" rel="noopener">OneMap</a> contributors'
        }
      },
      layers:[
        {id:'bg', type:'background', paint:{'background-color':'#f4ecd8'}},
        {id:'onemap', type:'raster', source:'onemap'}
      ]
    },
    center: state.campaign.parkCenter,
    zoom: 12,
    minZoom: 10,
    maxZoom: 19,
    attributionControl: { compact: true },
    pitchWithRotate:false, dragRotate:false, touchPitch:false,
  });
  map.addControl(new maplibregl.NavigationControl({ visualizePitch:false, showCompass:false }), 'top-right');
  map.on('click', onMapClick);
  map.on('move', updateRadiusCircle);
  map.on('zoom', updateRadiusCircle);
  state.map = map;
}

function onMapClick(e){
  if (state.step !== 2) return;
  // when editing existing task: move its pin
  const sel = state.campaign.tasks.find(t => t.id === state.selectedTaskId);
  if (sel){
    sel.lng = e.lngLat.lng; sel.lat = e.lngLat.lat;
    refreshMarkers();
    updateRadiusCircle();
    renderStep();
    return;
  }
  // otherwise create a new task
  state.draftPin = { lng:e.lngLat.lng, lat:e.lngLat.lat };
  const t = {
    id: shortId(),
    type:'checkin',
    icon:'📍',
    name:'Stop ' + (state.campaign.tasks.length + 1),
    prompt:'',
    lng: state.draftPin.lng, lat: state.draftPin.lat,
    radius: 30,
  };
  state.campaign.tasks.push(t);
  state.selectedTaskId = t.id;
  state.draftPin = null;
  refreshMarkers();
  renderStep();
}

function refreshMarkers(){
  state.taskMarkers.forEach(m => m.remove());
  state.taskMarkers = [];
  if (!state.map) return;
  state.campaign.tasks.forEach((t, i) => {
    const el = document.createElement('div');
    el.className = 'cpin' + (t.id === state.selectedTaskId ? ' sel' : '');
    el.innerHTML = `<div class="body"></div><div class="num">${i+1}</div>`;
    el.title = t.name;
    el.addEventListener('click', (ev) => {
      ev.stopPropagation();
      state.selectedTaskId = t.id;
      refreshMarkers();
      renderStep();
    });
    const m = new maplibregl.Marker({ element: el, anchor: 'bottom' })
      .setLngLat([t.lng, t.lat]).addTo(state.map);
    state.taskMarkers.push(m);
  });
  updateRadiusCircle();
}

function updateRadiusCircle(){
  if (state.radiusEl){ state.radiusEl.remove(); state.radiusEl = null; }
  if (!state.map || state.step !== 2) return;
  const sel = state.campaign.tasks.find(t => t.id === state.selectedTaskId);
  if (!sel) return;
  // pixel size of radius
  const center = state.map.project([sel.lng, sel.lat]);
  // use a known offset to compute m/px
  const offset = state.map.project([sel.lng + 0.001, sel.lat]);
  const mPerLngDeg = 111320 * Math.cos(sel.lat * Math.PI/180);
  const pxPerM = Math.abs(offset.x - center.x) / (0.001 * mPerLngDeg);
  const px = sel.radius * pxPerM * 2;
  const wrap = $('.map-wrap');
  const el = document.createElement('div');
  el.className = 'radius-circle';
  el.style.width = px + 'px'; el.style.height = px + 'px';
  el.style.left = center.x + 'px'; el.style.top = center.y + 'px';
  wrap.appendChild(el);
  state.radiusEl = el;
}

function fitTasks(){
  if (!state.map || !state.campaign.tasks.length) return;
  const b = new maplibregl.LngLatBounds();
  state.campaign.tasks.forEach(t => b.extend([t.lng, t.lat]));
  state.map.fitBounds(b, { padding: 60, maxZoom: 17.5, duration: 600 });
}

// ───────────────────────── OneMap search ─────────────────────────
let searchTimer = 0;
function onSearchInput(e){
  const q = e.target.value.trim();
  clearTimeout(searchTimer);
  if (!q){ $('#searchList').classList.remove('show'); return; }
  searchTimer = setTimeout(() => doSearch(q), 280);
}
async function doSearch(q){
  const list = $('#searchList');
  try {
    const url = 'https://www.onemap.gov.sg/api/common/elastic/search?searchVal=' +
      encodeURIComponent(q) + '&returnGeom=Y&getAddrDetails=N&pageNum=1';
    const r = await fetch(url); const j = await r.json();
    const items = (j.results || []).slice(0, 8);
    if (!items.length){ list.innerHTML = '<li>No matches</li>'; list.classList.add('show'); return; }
    list.innerHTML = items.map((x,i) => `<li data-i="${i}">
      <div style="font-weight:700">${escapeHtml(x.SEARCHVAL)}</div>
      <div style="color:#5a4f3c">${escapeHtml(x.ADDRESS||'')}</div>
    </li>`).join('');
    list.classList.add('show');
    $$('li', list).forEach(li => li.addEventListener('click', () => {
      const it = items[+li.dataset.i];
      const lat = +it.LATITUDE, lng = +it.LONGITUDE;
      state.campaign.park = it.SEARCHVAL || state.campaign.park;
      state.campaign.parkCenter = [lng, lat];
      $('#parkInput').value = state.campaign.park;
      $('#searchInput').value = state.campaign.park;
      list.classList.remove('show');
      if (state.map) state.map.flyTo({ center:[lng,lat], zoom:15.5 });
      updateMapHint();
    }));
  } catch (e){
    list.innerHTML = '<li>Search failed</li>'; list.classList.add('show');
  }
}

// ───────────────────────── steps ─────────────────────────
function setStep(n){
  state.step = n;
  state.selectedTaskId = null;
  $$('.step').forEach(el => {
    const v = +el.dataset.step;
    el.classList.toggle('active', v === n);
    el.classList.toggle('done', v < n);
  });
  renderStep();
  updateMapHint();
  refreshMarkers();
  if (n === 2) fitTasks();
}

function updateMapHint(){
  const h = $('#mapHint');
  if (state.step === 1){
    h.textContent = state.campaign.park ? '📍 ' + state.campaign.park : 'Pick a park to begin';
    h.style.display = '';
  } else if (state.step === 2){
    h.textContent = state.selectedTaskId
      ? 'Tap to move the selected pin • drag map to pan'
      : 'Tap the map to drop a pin';
    h.style.display = '';
  } else {
    h.style.display = 'none';
  }
}

function renderStep(){
  const body = $('#panelBody');
  const foot = $('#panelFoot');
  if (state.step === 1){
    body.innerHTML = `
      <div class="field">
        <label>Quest name</label>
        <input class="input" id="nameInput" maxlength="60" placeholder="e.g. Bishan Banyan Quest" />
      </div>
      <div class="field">
        <label>Park</label>
        <input class="input" id="searchInput" placeholder="Search OneMap (e.g. Bishan-AMK)" autocomplete="off" />
        <ul class="search-list" id="searchList"></ul>
        <div class="row" style="margin-top:8px">
          <input class="input" id="parkInput" maxlength="60" placeholder="Or type a park name" />
        </div>
        <div class="helper">The first map view shows where players land. You can pan & zoom the map.</div>
      </div>`;
    $('#nameInput').value = state.campaign.name;
    $('#parkInput').value = state.campaign.park;
    $('#searchInput').value = state.campaign.park;
    $('#nameInput').addEventListener('input', e => state.campaign.name = e.target.value);
    $('#parkInput').addEventListener('input', e => state.campaign.park = e.target.value);
    $('#searchInput').addEventListener('input', onSearchInput);
    $('#searchInput').addEventListener('focus', e => { if (e.target.value.trim()) doSearch(e.target.value.trim()); });
    document.addEventListener('click', e => {
      if (!e.target.closest('#searchInput') && !e.target.closest('#searchList'))
        $('#searchList')?.classList.remove('show');
    }, { once:true });

    foot.innerHTML = `
      <button class="btn ghost" disabled>Back</button>
      <button class="btn primary block" id="nextBtn">Next: Build tasks →</button>`;
    $('#nextBtn').onclick = () => {
      if (!state.campaign.name.trim()){ toast('Give your quest a name'); return; }
      if (!state.campaign.park.trim()){ toast('Pick or type a park'); return; }
      // capture current map center as parkCenter
      if (state.map){
        const c = state.map.getCenter();
        state.campaign.parkCenter = [c.lng, c.lat];
      }
      setStep(2);
    };
  }
  else if (state.step === 2){
    const sel = state.campaign.tasks.find(t => t.id === state.selectedTaskId);
    body.innerHTML = `
      <div class="field">
        <label>Tasks (${state.campaign.tasks.length})</label>
        <div id="taskList"></div>
        <div class="helper">Tap the map to drop a new pin. Tap an existing pin to edit it. Tap the map again with a pin selected to move it.</div>
      </div>
      <div id="taskEditor"></div>`;
    const list = $('#taskList');
    if (!state.campaign.tasks.length){
      list.innerHTML = '<div class="helper">No tasks yet — tap the map to add one.</div>';
    } else {
      list.innerHTML = state.campaign.tasks.map((t,i) => `
        <div class="task-card${t.id===state.selectedTaskId?' editing':''}" data-id="${t.id}">
          <div class="icon">${escapeHtml(t.icon)}</div>
          <div class="meta">
            <div class="name">${i+1}. ${escapeHtml(t.name||'(untitled)')}</div>
            <div class="sub">${escapeHtml(TYPE_LABEL[t.type] || t.type)}${t.type==='squat'?` • ${t.reps||3} reps`:''} • ${t.radius} m</div>
          </div>
          <div class="actions">
            <button data-act="edit">Edit</button>
            <button data-act="up">↑</button>
            <button data-act="down">↓</button>
            <button data-act="del">✕</button>
          </div>
        </div>`).join('');
      $$('.task-card', list).forEach(card => {
        card.querySelector('[data-act="edit"]').addEventListener('click', () => {
          state.selectedTaskId = card.dataset.id; refreshMarkers(); renderStep();
        });
        card.querySelector('[data-act="up"]').addEventListener('click', () => moveTask(card.dataset.id, -1));
        card.querySelector('[data-act="down"]').addEventListener('click', () => moveTask(card.dataset.id, +1));
        card.querySelector('[data-act="del"]').addEventListener('click', () => deleteTask(card.dataset.id));
        card.addEventListener('click', (e) => {
          if (e.target.closest('button')) return;
          state.selectedTaskId = card.dataset.id; refreshMarkers(); renderStep();
          if (state.map) state.map.flyTo({ center:[ state.campaign.tasks.find(x=>x.id===card.dataset.id).lng, state.campaign.tasks.find(x=>x.id===card.dataset.id).lat ], zoom: 17 });
        });
      });
    }

    if (sel){
      $('#taskEditor').innerHTML = renderTaskEditor(sel);
      wireTaskEditor(sel);
    }

    foot.innerHTML = `
      <button class="btn" id="backBtn">← Back</button>
      <button class="btn primary block" id="nextBtn">Next: Publish →</button>`;
    $('#backBtn').onclick = () => setStep(1);
    $('#nextBtn').onclick = () => {
      if (!state.campaign.tasks.length){ toast('Add at least one task'); return; }
      setStep(3);
    };
  }
  else if (state.step === 3){
    const c = state.campaign;
    const url = buildPublishUrl();
    const len = url.length;
    body.innerHTML = `
      <div class="field">
        <label>Review</label>
        <div class="task-card" style="display:block">
          <div style="font-weight:800;font-size:16px">${escapeHtml(c.name)}</div>
          <div style="color:var(--ink-2);font-size:13px">${escapeHtml(c.park)} • ${c.tasks.length} tasks</div>
        </div>
        ${c.tasks.map((t,i)=>`
          <div class="task-card">
            <div class="icon">${escapeHtml(t.icon)}</div>
            <div class="meta">
              <div class="name">${i+1}. ${escapeHtml(t.name)}</div>
              <div class="sub">${TYPE_LABEL[t.type]||t.type}${t.type==='squat'?` • ${t.reps||3} reps`:''} • ${t.radius} m</div>
            </div>
          </div>`).join('')}
      </div>
      <div class="helper">URL length: ${len} chars ${len > 8000 ? '⚠ too long — remove some tasks' : (len > 2000 ? '(works in browsers; may be cropped in some chat apps)' : '(plenty of room)')}</div>
    `;
    foot.innerHTML = `
      <button class="btn" id="backBtn">← Back</button>
      <button class="btn good block" id="publishBtn">Publish quest 🎉</button>`;
    $('#backBtn').onclick = () => setStep(2);
    $('#publishBtn').onclick = doPublish;
  }
}

function moveTask(id, dir){
  const i = state.campaign.tasks.findIndex(t => t.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= state.campaign.tasks.length) return;
  const arr = state.campaign.tasks;
  [arr[i], arr[j]] = [arr[j], arr[i]];
  refreshMarkers(); renderStep();
}
function deleteTask(id){
  if (!confirm('Delete this task?')) return;
  state.campaign.tasks = state.campaign.tasks.filter(t => t.id !== id);
  if (state.selectedTaskId === id) state.selectedTaskId = null;
  refreshMarkers(); renderStep();
}

// ───────────────────────── task editor ─────────────────────────
function renderTaskEditor(t){
  const tt = TASK_TYPES.map(x => `<button class="pill ${t.type===x.v?'sel':''}" data-type="${x.v}">${x.icon} ${x.label}</button>`).join('');
  const ic = TASK_ICONS.map(e => `<button class="pill ${t.icon===e?'sel':''}" data-icon="${e}">${e}</button>`).join('');
  return `
    <hr style="border:none;border-top:1.5px solid #d5c79f;margin:14px 0">
    <div class="field"><label>Type</label><div class="pills" id="typePills">${tt}</div></div>
    <div class="field">
      <label>Name</label>
      <input class="input" id="tName" maxlength="80" value="${escapeHtml(t.name)}" />
    </div>
    <div class="field">
      <label>Prompt</label>
      <textarea class="input" id="tPrompt" maxlength="280" placeholder="What should the player do here?">${escapeHtml(t.prompt||'')}</textarea>
    </div>
    <div class="field"><label>Icon</label><div class="pills" id="iconPills">${ic}</div></div>
    <div class="field">
      <label>Stamp radius: <span id="radiusVal">${t.radius}</span> m</label>
      <input type="range" min="10" max="100" step="5" value="${t.radius}" id="tRadius" style="width:100%" />
      <div class="helper">Player must be within this many metres to stamp.</div>
    </div>
    ${t.type==='squat' ? `
      <div class="field">
        <label>Squats to count: <span id="repsVal">${t.reps||3}</span></label>
        <input type="range" min="1" max="10" step="1" value="${t.reps||3}" id="tReps" style="width:100%" />
        <div class="helper">Players have to complete this many full squats to stamp.</div>
      </div>
    ` : ''}
    ${t.type==='tree' ? `
      <div class="pose-summary">🌳 Players will snap a photo through their camera. MediaPipe runs on-device to confirm a tree is in frame.</div>
    ` : ''}
    ${t.type==='victory' ? `
      <div class="pose-summary">✌️ Players make a peace sign at the front camera. MediaPipe HandLandmarker confirms it.</div>
    ` : ''}
    ${t.type==='checkin' ? `
      <div class="pose-summary">📍 Players just need to be within the radius and tap the stamp button.</div>
    ` : ''}
  `;
}

function wireTaskEditor(t){
  $$('#typePills .pill').forEach(p => p.addEventListener('click', () => {
    t.type = p.dataset.type; renderStep();
  }));
  $$('#iconPills .pill').forEach(p => p.addEventListener('click', () => {
    t.icon = p.dataset.icon; renderStep();
  }));
  $('#tName').addEventListener('input', e => { t.name = e.target.value; });
  $('#tPrompt').addEventListener('input', e => { t.prompt = e.target.value; });
  $('#tRadius').addEventListener('input', e => {
    t.radius = +e.target.value;
    $('#radiusVal').textContent = t.radius;
    updateRadiusCircle();
  });
  if (t.type === 'squat'){
    if (!t.reps) t.reps = 3;
    $('#tReps').addEventListener('input', e => {
      t.reps = +e.target.value;
      $('#repsVal').textContent = t.reps;
    });
  }
}

// ───────────────────────── publish ─────────────────────────
function buildPublishUrl(){
  const base = location.origin + location.pathname.replace(/creator\.html$/, 'index.html');
  // Round coords to keep URL small
  const c = JSON.parse(JSON.stringify(state.campaign));
  c.parkCenter = [+c.parkCenter[0].toFixed(5), +c.parkCenter[1].toFixed(5)];
  c.tasks.forEach(t => {
    t.lng = +t.lng.toFixed(5); t.lat = +t.lat.toFixed(5);
    if (t.type === 'squat' && !t.reps) t.reps = 3;
  });
  return base + '#c=' + packJSON(c);
}

function doPublish(){
  const url = buildPublishUrl();
  if (url.length > 8000){ toast('URL too long — remove a task'); return; }
  $('#pubUrl').textContent = url;
  // QR — render to a fixed-size canvas (createImgTag emits an <img> with
  // intrinsic pixel dimensions that blow past CSS max-width on long URLs)
  let qr;
  try {
    qr = qrcode(0, 'M'); qr.addData(url); qr.make();
  } catch {
    qr = qrcode(0, 'L'); qr.addData(url); qr.make();
  }
  const modules = qr.getModuleCount();
  const margin = 2;
  const cellSize = Math.max(2, Math.floor(220 / (modules + margin * 2)));
  const size = (modules + margin * 2) * cellSize;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#000';
  for (let r = 0; r < modules; r++){
    for (let c = 0; c < modules; c++){
      if (qr.isDark(r, c)){
        ctx.fillRect((c + margin) * cellSize, (r + margin) * cellSize, cellSize, cellSize);
      }
    }
  }
  const qrEl = $('#qr');
  qrEl.innerHTML = '';
  qrEl.appendChild(canvas);
  $('#pubOverlay').classList.add('show');
  $('#pubCopy').onclick = async () => {
    try { await navigator.clipboard.writeText(url); toast('Link copied'); }
    catch { prompt('Copy this link', url); }
  };
  $('#pubOpen').onclick = () => window.open(url, '_blank', 'noopener');
  $('#pubClose').onclick = () => $('#pubOverlay').classList.remove('show');
}

// ───────────────────────── boot ─────────────────────────
function init(){
  initMap();
  setStep(1);
}
document.addEventListener('DOMContentLoaded', init);

})();
