{
const { DRAFTS, parse, layers, longestRun } = Loom, $ = id => document.getElementById(id);
const DYES = { w: ['Undyed', '#f3ead6'], m: ['Madder', '#b8352a'], y: ['Weld', '#f6e04b'], g: ['Weld and woad', '#4c7747'], i: ['Indigo', '#25477c'], l: ['Lichen', '#803e70'], n: ['Walnut', '#74492b'], k: ['Iron black', '#28221f'] };
const still = matchMedia('(prefers-reduced-motion:reduce)');
const uniq = a => [...new Set(a)].sort((a, b) => a - b), mod = (a, n) => a[n % a.length];
const canvas = $('c'), ctx = canvas.getContext('2d');
let draft, picks, dye = 'm', running = false, anim = null, pull = 0, pullTo = 0, tug = 0, geo = {}, last = 0;

const treadleOf = k => picks[k] || mod(draft.treadling, k);
const lifts = (s, t) => draft.tieup[t - 1].includes(s);

/* ---------- thread drawing ---------- */
const shade = (hex, f) => '#' + [1, 3, 5].map(i => Math.round(Math.min(255, parseInt(hex.substr(i, 2), 16) * f)).toString(16).padStart(2, '0')).join('');
const Z = 28, atlas = document.createElement('canvas'), order = Object.keys(DYES);
atlas.width = Z * 8; atlas.height = Z * order.length;
order.forEach((col, row) => {
  for (let v = 0; v < 8; v++) {
    const g = atlas.getContext('2d', { willReadFrequently: true }), h = DYES[col][1];
    g.save(); g.translate(v * Z, row * Z); g.beginPath(); g.rect(0, 0, Z, Z); g.clip();
    if (v & 4) { g.translate(0, Z); g.rotate(-Math.PI / 2); }
    let q = g.createLinearGradient(0, 0, Z, 0);
    q.addColorStop(0, shade(h, .5)); q.addColorStop(.18, shade(h, .88)); q.addColorStop(.42, shade(h, 1.12)); q.addColorStop(.8, shade(h, .85)); q.addColorStop(1, shade(h, .5));
    g.fillStyle = q; g.fillRect(1, 0, Z - 2, Z);
    g.strokeStyle = col === 'k' ? '#fff2' : '#0002'; g.lineWidth = 1.6;
    for (let y = -Z; y < Z * 2; y += Z / 2) { g.beginPath(); g.moveTo(1, y + 10); g.lineTo(Z - 1, y); g.stroke(); }
    for (const [on, y0, y1] of [[v & 2, 0, Z * .4], [v & 1, Z, Z * .6]]) if (on) {
      q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, '#0009'); q.addColorStop(1, '#0000');
      g.fillStyle = q; g.fillRect(0, 0, Z, Z);
    }
    g.restore();
  }
});
const stitch = (g, col, across, a, b, x, y, w, h) => g.drawImage(atlas, (across * 4 + a * 2 + b) * Z, order.indexOf(col) * Z, Z, Z, x, y, w, h);
const cache = new Map();
function cached(g, key, w, h, draw) {
  let e = cache.get(key);
  if (!e) {
    if (cache.size > 5) cache.clear();
    e = document.createElement('canvas'); e.width = Math.ceil(w * geo.dpr); e.height = Math.ceil(h * geo.dpr);
    const k = e.getContext('2d', { willReadFrequently: true }); k.scale(geo.dpr, geo.dpr); draw(k); cache.set(key, e);
  }
  g.drawImage(e, 0, 0, e.width / geo.dpr, e.height / geo.dpr);
}
function drawCloth(g, o) {
  const { cols, rows, w, h, up, warp, weft } = o;
  for (let r = 0; r < rows; r++) for (let i = 0; i < cols; i++) {
    const u = up(i, r), x = i * w, y = r * h;
    const a = u ? r > 0 && !up(i, r - 1) : i > 0 && up(i - 1, r), b = u ? r < rows - 1 && !up(i, r + 1) : i < cols - 1 && up(i + 1, r);
    stitch(g, u ? warp(i) : weft(r), +!u, +a, +b, x, y, w + .3, h + .3);
  }
}

/* ---------- the loom ---------- */
function layout() {
  const box = $('loom').clientWidth, narrow = box < 560, S = draft.shafts, T = draft.tieup.length;
  const ml = narrow ? 14 : 22, cell = narrow ? 8 : 10, tc = narrow ? Math.min(22, 104 / T) : 26, sh = S > 5 ? 18 : 25;
  const cols = Math.floor((box - ml - 26 - T * tc - 2) / cell), W = cols * cell;
  const top = 24, shedTop = top + S * sh, fell = shedTop + 62;
  const H = narrow ? fell + 260 : Math.max(fell + 210, Math.min(620, innerHeight - 330));
  const rows = Math.ceil((H - fell) / cell), dpr = Math.min(3, devicePixelRatio || 1);
  canvas.width = box * dpr; canvas.height = H * dpr; canvas.style.height = H + 'px';
  geo = { box, ml, cell, tc, sh, cols, W, top, shedTop, fell, H, rows, dpr, wx: ml + W + 7, sx: ml + W + 26 };
  $('tie').innerHTML = draft.tieup.map((_, t) => Array.from({ length: S }, (_, k) => {
    const s = S - k;
    return `<button data-s="${s}" data-t="${t + 1}" aria-pressed="${lifts(s, t + 1)}" aria-label="Treadle ${t + 1} lifts shaft ${s}" style="left:${geo.sx + t * tc}px;top:${top + k * sh}px;width:${tc + 1.5}px;height:${sh + 1.5}px"></button>`;
  }).join('')).join('');
  dirty();
}
const warpAt = i => mod(draft.warp, i), shaftAt = i => mod(draft.threading, i);
const ease = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };

function paint(now) {
  const { box, ml, cell, tc, sh, cols, W, top, shedTop, fell, H, rows, dpr, wx, sx } = geo, S = draft.shafts, g = ctx;
  const p = anim ? Math.min(1, (now - anim.at) / anim.dur) : 0, t = anim?.t;
  const open = anim ? ease(p / .22) * (1 - ease((p - .84) / .16)) : 0, fly = ease((p - .2) / .42), beat = anim ? ease((p - .62) / .12) * (1 - ease((p - .76) / .16)) : 0;
  const up = i => anim && lifts(shaftAt(i), t), n = picks.length;
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, box, H);
  g.font = '500 13px "Familjen Grotesk",sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'left';

  for (let i = 0; i < cols; i++) { g.fillStyle = DYES[warpAt(i)][1]; g.fillRect(ml + i * cell + .5, 0, cell - 1, 13); }

  const thread = (i, y0, y1, dim) => {
    const x = ml + i * cell, w = cell * .5, c = DYES[warpAt(i)][1];
    g.fillStyle = shade(c, dim ? .55 : .8); g.fillRect(x + (cell - w) / 2, y0, w, y1 - y0);
    g.fillStyle = shade(c, dim ? .72 : 1.08); g.fillRect(x + (cell - w) / 2 + w * .2, y0, w * .4, y1 - y0);
  };
  const beatY = shedTop + 14 + beat * (fell - shedTop - 24);
  for (let i = 0; i < cols; i++) thread(i, 15, up(i) ? shedTop : fell, open > .3 && !up(i));
  for (let k = 0; k < S; k++) {
    const s = S - k, lift = anim && lifts(s, t) ? open * 6 : 0, y = top + k * sh + sh / 2 - lift;
    g.fillStyle = '#3f2310'; g.fillRect(ml - 3, y + 1, W + 6, 5);
    g.fillStyle = lift ? '#a82d22' : '#7d4b24'; g.fillRect(ml - 3, y - 3, W + 6, 6);
    g.fillStyle = '#2a1a10'; g.fillText(s, 1, y);
    for (let i = 0; i < cols; i++) if (shaftAt(i) === s) {
      const x = ml + i * cell + cell / 2;
      g.fillStyle = '#fff6df'; g.beginPath(); g.ellipse(x, y, cell * .46, 8, 0, 0, 7); g.fill();
      g.fillStyle = DYES[warpAt(i)][1]; g.fillRect(x - cell * .24, y - 5, cell * .48, 10);
    }
  }
  if (anim) {
    const c = DYES[mod(draft.weft, n)][1], dir = n % 2 ? -1 : 1, x = dir > 0 ? ml + fly * (W + 50) - 25 : ml + W - fly * (W + 50) + 25;
    const y = p < .62 ? fell - 18 : fell - 18 + beat * 14 + ease((p - .74) / .02) * (1 - beat) * 14;
    g.save(); g.beginPath(); g.rect(ml - 6, 0, W + 12, H); g.clip();
    g.fillStyle = shade(c, .85); dir > 0 ? g.fillRect(ml, y - 2, Math.max(0, x - ml), 5) : g.fillRect(x, y - 2, Math.max(0, ml + W - x), 5);
    if (fly > 0 && fly < 1) {
      g.fillStyle = '#3f2310'; g.beginPath(); g.ellipse(x, y + 2, 30, 8, 0, 0, 7); g.fill();
      g.fillStyle = '#c98d4b'; g.beginPath(); g.ellipse(x, y, 30, 7, 0, 0, 7); g.fill();
      g.fillStyle = c; g.fillRect(x - 11, y - 3, 22, 6);
    }
    g.restore();
    for (let i = 0; i < cols; i++) if (up(i)) thread(i, shedTop, fell, false);
  }
  g.fillStyle = '#3f2310'; g.fillRect(ml - 8, beatY + 6, W + 16, 4);
  g.fillStyle = '#c98d4b'; g.fillRect(ml - 8, beatY, W + 16, 7);

  const show = Math.min(rows + 1, n), down = anim ? ease((p - .84) / .16) * cell : 0, tk = r => treadleOf(n - 1 - r), wk = r => mod(draft.weft, n - 1 - r);
  g.save(); g.beginPath(); g.rect(0, fell, box, H - fell); g.clip(); g.translate(0, down);
  for (let r = 0; r < show; r++) {
    const y = fell + r * cell; g.fillStyle = DYES[wk(r)][1]; g.fillRect(wx, y + .5, 13, cell - 1);
    g.fillStyle = r % 2 ? '#fff6df' : '#f7e3b0'; g.fillRect(sx, y, draft.tieup.length * tc, cell);
    g.fillStyle = '#2a1a10'; g.fillRect(sx + (tk(r) - 1) * tc + 2, y + 1, tc - 4, cell - 2);
  }
  g.save(); g.beginPath(); g.rect(ml - 6, fell - cell, W + 12, H); g.clip(); g.translate(ml + (tug > 0 ? Math.sin(tug * 34) * tug * 7 : 0), fell);
  if (show < rows + 1) for (let i = 0; i < cols; i++) { g.save(); g.translate(-ml, 0); thread(i, show * cell, H, false); g.restore(); }
  const key = JSON.stringify([draft, n, picks.slice(-show), geo]), size = [W + 1, show * cell + 1];
  if (n && !pull) cached(g, key, ...size, g => drawCloth(g, { cols, rows: show, w: cell, h: cell, up: (i, r) => lifts(shaftAt(i), tk(r)), warp: warpAt, weft: wk }));
  if (n && pull) {
    const ls = pieces(), e = ease(pull), gap = (H - fell) * .5 / (ls.length - 1);
    g.fillStyle = '#c8922066'; g.fillRect(0, 0, W, show * cell);
    [...ls].reverse().forEach((l, k) => {
      const ws = [...Array(cols).keys()].filter(i => l.shafts.includes(shaftAt(i))), fs = [...Array(show).keys()].filter(r => l.treadles.includes(tk(r)));
      g.save(); g.translate(k * e * 10, k * e * gap);
      if (k) { g.fillStyle = '#0005'; if (l.kind === 'cloth') g.fillRect(0, -7 * e, W, 7 * e); }
      if (l.kind === 'cloth') cached(g, key + k, ...size, g => drawCloth(g, { cols: ws.length, rows: fs.length, w: W / ws.length, h: show * cell / fs.length, up: (i, r) => lifts(shaftAt(ws[i]), tk(fs[r])), warp: i => warpAt(ws[i]), weft: r => wk(fs[r]) }));
      else if (l.kind === 'warp') for (const i of ws) stitch(g, warpAt(i), 0, 0, 0, i * cell, 0, cell, show * cell);
      else for (const r of fs) stitch(g, wk(r), 1, 0, 0, 0, r * cell, W, cell);
      g.restore();
    });
  }
  g.restore(); g.restore();
}

let queued = 0;
const dirty = () => { if (!queued) { last = performance.now(); queued = requestAnimationFrame(frame); } };
function frame(now) {
  queued = 0;
  const dt = Math.min(.25, (now - last) / 1000); last = now;
  if (anim && now - anim.at >= anim.dur) { finish(); if (running) begin(); }
  if (anim && !anim.hit && now - anim.at > anim.dur * .72) { anim.hit = 1; knock(.16, 190, .5); }
  if (pull !== pullTo) pull = still.matches ? pullTo : pullTo > pull ? Math.min(1, pull + dt * 1.1) : Math.max(0, pull - dt * 2);
  if (tug > 0) tug = Math.max(0, tug - dt * 1.6);
  paint(now);
  if (anim || pull !== pullTo || tug > 0) dirty();
}
function begin(t) {
  release();
  const next = mod(draft.treadling, picks.length);
  anim = { t: t || next, by: t && t !== next ? t : 0, at: performance.now(), dur: 1500 / (+$('speed').value + .5) };
  document.querySelectorAll('#pedals button').forEach((b, k) => b.classList.toggle('down', k + 1 === anim.t));
  knock(.05, 420, .2);
  if (still.matches) { anim.dur = running ? 400 : 0; }
  dirty();
}
function finish() {
  if (!anim) return;
  picks.push(anim.by); anim = null;
  document.querySelectorAll('#pedals .down').forEach(b => b.classList.remove('down'));
  judge();
}
const step = t => { finish(); setRun(false); begin(t); };
const setRun = on => { running = on; $('run').textContent = on ? 'Stop' : 'Weave'; };
const release = () => { pull = pullTo = 0; tug = 0; $('pull').textContent = 'Pull on it'; };

/* ---------- the verdict ---------- */
const pieces = () => layers(uniq(draft.threading), uniq(picks.map((_, k) => treadleOf(k))), lifts);
const list = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a.at(-1) : String(a[0]);
function judge() {
  const n = picks.length;
  $('pull').disabled = $('back').disabled = $('cut').disabled = !n;
  let head = 'Nothing woven yet.', tail = 'Press a treadle, or a number key.';
  if (n) {
    const ls = pieces(), cloths = ls.filter(l => l.kind === 'cloth').length, loose = ls.filter(l => l.kind !== 'cloth');
    head = !cloths ? 'Not a cloth yet.' : cloths === 1 ? loose.length ? 'One cloth, with loose threads.' : 'One cloth. Every thread is held.' : `${['', '', 'Two', 'Three', 'Four'][cloths] || cloths} cloths, one on top of another${loose.length ? ', and loose threads' : ''}.`;
    if (loose.length) tail = loose.slice(0, 2).map(l => { const a = l.kind === 'warp' ? l.shafts : l.treadles, k = ls.indexOf(l); return `${l.kind === 'warp' ? 'Warp on shaft' : 'Weft from treadle'}${a.length > 1 ? 's' : ''} ${list(uniq(a))} ${k === 0 ? 'lies on top' : k === ls.length - 1 ? 'lies underneath' : 'lies between layers'}, not caught.`; }).join(' ');
    else {
      const ts = picks.map((_, k) => treadleOf(k));
      const run = Math.max(...uniq(draft.threading).map(s => longestRun(ts.map(t => lifts(s, t)), false)), ...uniq(ts).map(t => longestRun(draft.threading.map(s => lifts(s, t)), true)));
      tail = run === 1 ? 'No thread crosses more than one other at a time.' : `The longest float passes ${run} threads before it is caught.`;
    }
  }
  if ($('verdict').textContent !== head) $('verdict').textContent = head;
  $('floats').textContent = tail;
}

/* ---------- controls ---------- */
function refresh() { release(); $('thread').value = draft.threading.join(' '); $('tread').value = draft.treadling.join(' '); $('err').textContent = ''; judge(); dirty(); }
function load(d, woven) {
  draft = structuredClone(d); draft.warp = [...draft.warp]; draft.weft = [...draft.weft];
  anim = null; setRun(false); picks = woven || Array(120).fill(0);
  $('about').textContent = d.about;
  document.querySelectorAll('#drafts button').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === d.id));
  $('pedals').innerHTML = draft.tieup.map((_, t) => `<button data-t="${t + 1}" aria-label="Treadle ${t + 1}">${t + 1}</button>`).join('');
  const chosen = document.querySelector('#drafts [aria-pressed=true]'), row = $('drafts');
  if (chosen) row.scrollLeft = chosen.offsetLeft - row.offsetLeft - row.clientWidth / 2 + 52;
  layout(); refresh();
}
$('drafts').innerHTML = DRAFTS.map(d => `<button data-id="${d.id}" aria-pressed="false"><canvas width="208" height="120"></canvas>${d.name}</button>`).join('');
DRAFTS.forEach((d, k) => drawCloth(document.querySelectorAll('#drafts canvas')[k].getContext('2d'), { cols: 26, rows: 15, w: 8, h: 8, up: (i, r) => d.tieup[mod(d.treadling, 119 - r) - 1].includes(mod(d.threading, i)), warp: i => mod(d.warp, i), weft: r => mod(d.weft, 119 - r) }));
$('drafts').onclick = e => { const b = e.target.closest('button'); if (b) load(DRAFTS.find(d => d.id === b.dataset.id)); };
$('pedals').onclick = e => { const b = e.target.closest('button'); if (b) step(+b.dataset.t); };
$('tie').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  const s = +b.dataset.s, row = draft.tieup[b.dataset.t - 1], at = row.indexOf(s);
  at < 0 ? row.push(s) : row.splice(at, 1);
  b.setAttribute('aria-pressed', at < 0); refresh();
};
$('run').onclick = () => { if (running) setRun(false); else { setRun(true); if (!anim) begin(); } };
$('back').onclick = () => { setRun(false); if (anim) { anim = null; document.querySelectorAll('#pedals .down').forEach(b => b.classList.remove('down')); } else picks.pop(); release(); judge(); dirty(); };
$('cut').onclick = () => { setRun(false); anim = null; document.querySelectorAll('#pedals .down').forEach(b => b.classList.remove('down')); picks = []; release(); judge(); dirty(); };
$('pull').onclick = () => {
  setRun(false); finish();
  if (pullTo) { pullTo = 0; $('pull').textContent = 'Pull on it'; }
  else if (pieces().length > 1) { pullTo = 1; $('pull').textContent = 'Put it back'; }
  else { if (!still.matches) tug = 1; $('floats').textContent = 'You pull. It holds.'; }
  dirty();
};
const typed = (id, key, max) => $(id).oninput = () => {
  const r = parse($(id).value, max()); $('err').textContent = r.error || '';
  if (r.value) { draft[key] = r.value; release(); judge(); dirty(); }
};
typed('thread', 'threading', () => draft.shafts); typed('tread', 'treadling', () => draft.tieup.length);
$('dyes').innerHTML = Object.entries(DYES).map(([k, [n, c]]) => `<button data-d="${k}" aria-pressed="${k === dye}"><i style="background:${c}"></i>${n}</button>`).join('');
$('dyes').onclick = e => { const b = e.target.closest('button'); if (!b) return; dye = b.dataset.d; document.querySelectorAll('#dyes button').forEach(x => x.setAttribute('aria-pressed', x === b)); };
$('allwarp').onclick = () => { draft.warp = [dye]; dirty(); };
$('allweft').onclick = () => { draft.weft = [dye]; dirty(); };

function touch(e, first) {
  const q = canvas.getBoundingClientRect(), x = e.clientX - q.left, y = e.clientY - q.top, { ml, cell, W, top, sh, shedTop, fell, wx, sx, tc, cols } = geo;
  const i = Math.floor((x - ml) / cell), r = picks.length - 1 - Math.floor((y - fell) / cell), inWarp = i >= 0 && i < cols;
  const zone = inWarp && y < 19 ? 'warp' : inWarp && y >= top && y < shedTop ? 'shaft' : y >= fell && r >= 0 && x >= wx - 4 && x < sx - 2 ? 'weft' : y >= fell && r >= 0 && x >= sx && x < sx + draft.tieup.length * tc ? 'foot' : '';
  if (first === undefined) return zone;
  if (!zone || zone !== (first || zone)) return zone;
  if (zone === 'warp') draft.warp[i % draft.warp.length] = dye;
  if (zone === 'weft') draft.weft[r % draft.weft.length] = dye;
  if (zone === 'shaft') { draft.threading[i % draft.threading.length] = draft.shafts - Math.floor((y - top) / sh); }
  if (zone === 'foot') { const t = 1 + Math.floor((x - sx) / tc); if (picks[r]) picks[r] = t; else draft.treadling[r % draft.treadling.length] = t; }
  refresh(); return zone;
}
let hold = '';
canvas.onpointerdown = e => { hold = touch(e, ''); if (hold && e.pointerType === 'mouse') canvas.setPointerCapture(e.pointerId); };
canvas.onpointermove = e => { if (hold) touch(e, hold); else canvas.style.cursor = touch(e) ? 'pointer' : ''; };
canvas.onpointerup = canvas.onpointercancel = () => hold = '';
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || e.target.closest?.('input:not([type=range]):not([type=checkbox])')) return;
  const t = +e.key; if (t >= 1 && t <= draft.tieup.length) step(t);
});

let audio;
function knock(len, hz, vol) {
  if (!$('sound').checked || !audio) return;
  const n = audio.sampleRate * len | 0, b = audio.createBuffer(1, n, audio.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / n * 7);
  const s = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
  s.buffer = b; f.type = 'bandpass'; f.frequency.value = hz; f.Q.value = 2.5; g.gain.value = vol * 2;
  s.connect(f).connect(g).connect(audio.destination); s.start();
}
$('sound').onchange = () => { if ($('sound').checked) { audio ||= new AudioContext(); audio.resume(); knock(.16, 190, .5); } };

const start = d => { try { if (d?.draft) return load(d.draft, d.picks); } catch {} load(DRAFTS.find(x => x.id === 'houndstooth')); };
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ draft, picks }));
hot?.ready ? hot.ready(start) : start(hot?.data);
let wide = $('loom').clientWidth;
const sizer = new ResizeObserver(() => { const w = $('loom').clientWidth; if (w !== wide) { wide = w; layout(); } });
sizer.observe($('loom'));
document.fonts?.ready.then(dirty);
}
