{
const $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const LEAD_IN = 2, ROW = 24, COL = 26;
const fmt = n => n.toLocaleString('en-GB');

let saved = {};
try { saved = JSON.parse(localStorage.getItem('ringing') || '{}'); } catch {}
saved = { method: 'bobminor', bell: 2, pace: 28, mine: false, ownn: 6, ownpn: 'x36x14x12x16x12x36,12', ...saved, ...(window.claude?.hot?.data || {}) };
const S = { ...saved };
let own = null;
if (S.method === 'own') {
  try { const o = { id: 'own', name: 'Your method', n: +S.ownn, notation: S.ownpn }; if (!Ring.ring(o).repeat) own = o; } catch {}
  if (!own) S.method = 'bobminor';
}
window.claude?.hot?.snapshot?.(() => ({ ...S }));
const save = () => { try { localStorage.setItem('ringing', JSON.stringify(S)); } catch {} };

let M, seq, notes, N, course;
let ctx, out, bells = [], playing = false, t0 = 0, beat = 0, next = 0, voices = [];
let shownRow = -2, rung = 0, judged = new Map(), errs = [];

/* ---- sound ---- */
const SCALE = [0, 2, 4, 5, 7, 9, 11, 12];
const PARTIALS = [[.5, .5, 5.5], [1, .55, 3.2], [1.19, .5, 2.4], [1.5, .16, 1.6], [2, .75, 1.7], [2.52, .2, .8], [3.01, .42, .9], [4.17, .3, .5], [5.43, .2, .3], [6.8, .13, .18]];
function cast(freq) {
  const sr = ctx.sampleRate, len = Math.floor(sr * 4.5), buf = ctx.createBuffer(1, len, sr), d = buf.getChannelData(0);
  for (const [ratio, amp, life] of PARTIALS) for (const split of [-.0007, .0007]) {
    const w = 2 * Math.PI * freq * ratio * (1 + split) / sr, k = Math.exp(-3 / (life * (380 / freq) ** .4 * sr));
    let e = amp * .13;
    for (let i = 0; i < len; i++) { d[i] += Math.sin(w * i) * e; e *= k; }
  }
  for (let i = 0; i < sr * .012; i++) d[i] += (Math.random() * 2 - 1) * .16 * (1 - i / (sr * .012));
  for (let i = 0; i < 40; i++) d[i] *= i / 40;
  for (let i = 0; i < 4000; i++) d[len - 1 - i] *= i / 4000;
  return buf;
}
function tune() {
  bells = Array.from({ length: N }, (_, b) => cast(392 * 2 ** (SCALE[N - 1 - b] / 12)));
}
function audio() {
  if (ctx) return;
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  const comp = ctx.createDynamicsCompressor(), wet = ctx.createGain(), room = ctx.createConvolver();
  const len = Math.floor(ctx.sampleRate * 2.2), ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { lp += ((Math.random() * 2 - 1) - lp) * .35; d[i] = lp * (1 - i / len) ** 3; } }
  room.buffer = ir; wet.gain.value = .3;
  out = ctx.createGain(); out.gain.value = .6;
  out.connect(comp); out.connect(room); room.connect(wet); wet.connect(comp); comp.connect(ctx.destination);
}
function strike(b, when) {
  const s = ctx.createBufferSource(), p = ctx.createStereoPanner(), g = ctx.createGain();
  s.buffer = bells[b - 1]; p.pan.value = ((b - 1) / (N - 1) - .5) * 1.1;
  s.connect(p); p.connect(g); g.connect(out); s.start(when);
  voices.push({ s, g, when }); s.onended = () => { voices = voices.filter(v => v.s !== s); };
}

/* ---- time: a one-blow gap opens every handstroke row ---- */
const slot = (r, p) => r * N + p + Math.floor(r / 2);
const at = (r, p) => t0 + slot(r, p) * beat;
const pace = () => 60 / S.pace / (N + .5);
const heard = () => ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0);
const rowAt = t => { const s = (t - t0) / beat, w = Math.floor(s / (2 * N + 1)); return w * 2 + (s - w * (2 * N + 1) >= N ? 1 : 0); };

function schedule() {
  if (!playing) return;
  while (next < seq.length * N) {
    const r = Math.floor(next / N), p = next % N, t = at(r, p);
    if (t > ctx.currentTime + .25) break;
    const b = seq[r][p];
    if (!(S.mine && b === S.bell) && t > ctx.currentTime - .1) strike(b, Math.max(t, ctx.currentTime));
    next++;
  }
}
setInterval(schedule, 40);

async function start() {
  audio();
  await ctx.resume();
  if (bells.length !== N) tune();
  beat = pace(); t0 = ctx.currentTime + .5; next = 0; shownRow = -2; rung = 0;
  judged = new Map(); errs = []; drawDots();
  playing = true; $('go').textContent = 'Stand'; drawMap(); schedule();
  if (S.mine) $('verdict').textContent = 'Two rounds first, then the changes begin.';
}
function stop(cut) {
  if (!playing) return;
  playing = false; $('go').textContent = 'Ring';
  if (cut) voices.forEach(v => { if (v.when > ctx.currentTime) v.s.stop(); else { v.g.gain.setTargetAtTime(0, ctx.currentTime, .25); } });
  drawBells(null);
}

/* ---- the method ---- */
function load() {
  stop(true);
  M = S.method === 'own' ? own : Ring.METHODS.find(m => m.id === S.method) || Ring.METHODS[4];
  course = Ring.ring(M);
  N = M.n + M.n % 2;
  const cover = r => M.n % 2 ? [...r, N] : r;
  seq = [...Array(LEAD_IN).fill(Ring.rounds(M.n)), ...course.rows].map(cover);
  notes = Object.fromEntries(Object.entries(course.notes).map(([k, v]) => [+k + LEAD_IN, v]));
  notes[LEAD_IN] = 'Go';
  bells = []; rung = 0; shownRow = -2;
  if (S.bell > N) S.bell = N;
  $('chips').innerHTML = Array.from({ length: N }, (_, i) => `<label><input type="radio" name="bell" id="bell-${i + 1}" value="${i + 1}" ${S.bell === i + 1 ? 'checked' : ''}><span>${i + 1}</span></label>`).join('');
  $('mname').textContent = M.name;
  $('mrow').textContent = `${fmt(course.rows.length)} rows`;
  drawRows(); drawTower(); drawMap(); table(); save();
}
function options() {
  $('method').innerHTML = [...Ring.METHODS, ...(own ? [own] : [])].map(m => `<option value="${m.id}">${m.name}</option>`).join('');
  $('method').value = S.method;
}

/* ---- the paper ---- */
function drawRows() {
  const w = N * COL + 120, x = p => 34 + p * COL, y = r => 26 + r * ROW, h = y(seq.length) + 4;
  const line = b => seq.map((row, r) => `${x(row.indexOf(b))},${y(r)}`).join(' ');
  $('rows').innerHTML = `<svg width="${Math.min(w, 340)}" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMin meet" font-family="Alegreya Sans,sans-serif" font-size="16">
  <rect id="now" x="14" width="${N * COL + 14}" height="${ROW}" y="-40" fill="#cfeafa"/>
  ${S.bell === 1 ? '' : `<polyline points="${line(1)}" fill="none" stroke="#d3222f" stroke-width="1.5" opacity=".75"/>`}
  <polyline points="${line(S.bell)}" fill="none" stroke="#1450d2" stroke-width="3.5" stroke-linejoin="round"/>
  ${seq.map((row, r) => row.map((b, p) => b === S.bell
    ? `<circle cx="${x(p)}" cy="${y(r)}" r="10" fill="#1450d2"/><text x="${x(p)}" y="${y(r) + 5}" text-anchor="middle" fill="#fff" font-weight="700">${b}</text>`
    : `<text x="${x(p)}" y="${y(r) + 5}" text-anchor="middle" stroke="#fff" stroke-width="4" paint-order="stroke" fill="${b === 1 ? '#d3222f' : '#2a0a14'}">${b}</text>`).join('')
    + (notes[r] ? `<text x="${x(N) + 2}" y="${y(r) + 5}" font-weight="700" fill="#2a0a14">${notes[r]}</text>` : '')).join('')}
  </svg>`;
  $('rows').scrollTop = 0;
}
function follow(r) {
  $('now')?.setAttribute('y', 26 + r * ROW - ROW / 2);
  const box = $('rows'), svg = box.firstElementChild, k = svg.clientHeight / svg.viewBox.baseVal.height;
  box.scrollTop = Math.max(0, (26 + r * ROW) * k - box.clientHeight * .42);
}

/* ---- the tower ---- */
let G = [];
function drawTower() {
  const box = $('scene'), W = box.clientWidth, H = box.clientHeight;
  if (!W) return;
  const tw = Math.min(W - 24, 640), l = (W - tw) / 2, rt = l + tw, wall = Math.max(12, tw * .04);
  const roof = H * .1, floor = H * .53, ground = H * .93, inner = tw - 2 * wall, gap = inner / N;
  const size = Math.min(gap * .4, H * .085), cy = roof + (floor - roof) * .52;
  const frac = v => v - Math.floor(v);
  const flakes = Array.from({ length: Math.round(W / 6) }, (_, i) => `<circle cx="${frac(i * .75488) * W}" cy="${frac(i * .56984) * H * .85}" r="${.8 + frac(i * .381) * 1.8}"/>`).join('');
  const stones = Array.from({ length: Math.ceil((ground - roof) / 18) }, (_, i) => [l, rt - wall].map(x => `<rect x="${x + (i % 2 ? 0 : wall * .35)}" y="${roof + i * 18 + 1}" width="${wall * (i % 2 ? .6 : .65)}" height="16" fill="${i % 3 ? '#dcb9bd' : '#cfa6ac'}"/>`).join('')).join('');
  const bell = b => {
    const s = size * (.78 + .3 * b / N);
    return `<g transform="translate(${l + wall + gap * (b - .5)} ${cy})">
      <g class="swing"><circle r="${s * 1.02}" fill="none" stroke="#7a3446" stroke-width="3"/><path d="M0 ${-s}V${s}M${-s} 0H${s}" stroke="#7a3446" stroke-width="2"/>
      <circle cy="${s * 1.03}" r="${s * .13}" fill="#2a0a14"/>
      <path d="M${-s * .3} ${s * .02}Q${-s * .32} ${-s * .12} 0 ${-s * .12}Q${s * .32} ${-s * .12} ${s * .3} ${s * .02}Q${s * .38} ${s * .62} ${s * .68} ${s * .95}H${-s * .68}Q${-s * .38} ${s * .62} ${-s * .3} ${s * .02}Z" fill="#b98532"/>
      <path d="M${-s * .3} ${s * .02}Q${-s * .32} ${-s * .12} 0 ${-s * .12}L${-s * .08} ${s * .95}H${-s * .68}Q${-s * .38} ${s * .62} ${-s * .3} ${s * .02}Z" fill="#e6bd6a"/>
      <path d="M${-s * .62} ${s * .87}H${s * .62}" stroke="#7d5417" stroke-width="2"/>
      <rect x="${-s * .42}" y="${-s * .24}" width="${s * .84}" height="${s * .15}" fill="#5e2231"/></g></g>`;
  };
  const rope = b => {
    const x = l + wall + gap * (b - .5), w = Math.max(6, Math.min(10, gap * .16)), me = b === S.bell;
    const cols = me ? ['#1450d2', '#fff', '#a9dcf5'] : ['#d3222f', '#fff', '#1450d2'];
    return `<g transform="translate(${x} 0)"><path d="M0 ${cy + size}V${floor + 8}" stroke="#c9a287" stroke-width="2"/>
      <g clip-path="url(#room)"><g class="rope"><path d="M0 ${-H}V${H * .3}" stroke="#c9a287" stroke-width="2.5"/>
      ${Array.from({ length: 9 }, (_, i) => `<rect x="${-w / 2}" y="${i * H * .0145}" width="${w}" height="${H * .0155}" fill="${cols[i % 3]}"/>`).join('')}</g></g>
      <text y="${ground - 9}" text-anchor="middle" font-size="16" font-weight="700" fill="${me ? '#1450d2' : '#2a0a14'}">${b}</text></g>`;
  };
  const cottage = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0V-26H56V0Z" fill="#8f3a4e"/><path d="M34 0V-26H56V0Z" fill="#6f2539"/><path d="M-6 -24L10 -48H46L62 -24Z" fill="#fff"/><path d="M40 -40V-58H48V-40Z" fill="#6f2539"/><path d="M10 -18h9v10h-9zM40 -18h9v10h-9z" fill="#ffd98a"/></g>`;
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" font-family="Alegreya Sans,sans-serif"><defs>
    <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#38051a"/><stop offset="1" stop-color="#a83f5b"/></linearGradient>
    <linearGradient id="lamp" x2="0" y2="1"><stop stop-color="#ffe9cf"/><stop offset="1" stop-color="#f6cdb4"/></linearGradient>
    <clipPath id="room"><rect x="${-gap}" y="${floor + 8}" width="${gap * 2}" height="${ground - floor - 10}"/></clipPath></defs>
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    <path d="M0 ${H * .74}Q${W * .2} ${H * .6} ${W * .45} ${H * .74}T${W} ${H * .66}V${H}H0Z" fill="#c98797"/>
    ${W > 760 ? cottage(l * .2, H * .86, 1) + cottage(rt + (W - rt) * .3, H * .87, 1) : ''}
    <path d="M0 ${H * .86}Q${W * .25} ${H * .8} ${W * .5} ${H * .88}T${W} ${H * .85}V${H}H0Z" fill="#fff"/>
    <g fill="#fff" opacity=".85" class="snow">${flakes}</g>
    <path d="M${l} ${roof}V${ground}H${rt}V${roof}Z" fill="#b98a92"/>
    ${stones}
    <rect x="${l + wall}" y="${roof}" width="${inner}" height="${floor - roof}" fill="#40101f"/>
    ${[.18, .5, .82].map(f => { const a = l + wall + inner * f, w = inner * .11, t = roof + (floor - roof) * .16; return `<path d="M${a - w} ${floor - 14}V${t + w}Q${a - w} ${t} ${a} ${t - 6}Q${a + w} ${t} ${a + w} ${t + w}V${floor - 14}Z" fill="#8f3a53"/>`; }).join('')}
    <rect x="${l + wall}" y="${floor + 8}" width="${inner}" height="${ground - floor - 8}" fill="url(#lamp)"/>
    <rect x="${l + wall}" y="${floor}" width="${inner}" height="8" fill="#5e2231"/>
    <rect x="${l + wall}" y="${ground - 32}" width="${inner}" height="32" fill="#e3a98f"/>
    <path d="M${l + wall} ${cy}H${rt - wall}" stroke="#7a3446" stroke-width="7"/>
    <path d="M${l - 8} ${roof + 6}V${roof - 16}${Array.from({ length: 9 }, (_, i) => { const u = (tw + 16) / 17, x = l - 8 + i * 2 * u; return `H${x}V${roof - 16}H${x + u}${i < 8 ? `V${roof - 3}` : ''}`; }).join('')}V${roof + 6}Z" fill="#cfa6ac"/>
    ${Array.from({ length: 9 }, (_, i) => { const u = (tw + 16) / 17, x = l - 8 + i * 2 * u; return `<path d="M${x - 1} ${roof - 14}Q${x + u / 2} ${roof - 25} ${x + u + 1} ${roof - 14}Z" fill="#fff"/>`; }).join('')}
    ${Array.from({ length: N }, (_, i) => bell(i + 1) + rope(i + 1)).join('')}
    <path d="M0 ${ground + 4}Q${W * .3} ${ground - 5} ${W * .55} ${ground + 3}T${W} ${ground}V${H}H0Z" fill="#fff"/></svg>`;
  G = Array.from({ length: N }, (_, i) => ({ s: box.querySelectorAll('.swing')[i], r: box.querySelectorAll('.rope')[i] }));
  G.hand = floor + (ground - floor) * .38; G.rise = (ground - floor) * .3; G.dip = (ground - floor) * .16;
  drawBells(playing ? heard() : null);
}
const ease = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);
function drawBells(t) {
  const r0 = t === null ? 0 : rowAt(t), span = N * beat * .8;
  G.forEach((g, i) => {
    let a = 0;
    if (t !== null) {
      const from = Math.max(0, r0 - 1);
      a = from % 2 ? 360 : 0;
      for (let r = from; r <= r0 + 1 && r < seq.length; r++) {
        const u = (t - at(r, seq[r].indexOf(i + 1))) / span + .62;
        a += (r % 2 ? -360 : 360) * ease(u);
      }
    }
    // Mouth up at rest, as real bells are set before a full-circle pull.
    g.s.setAttribute('transform', `rotate(${180 + (calm ? 0 : a)})`);
    const y = a < 80 ? G.dip * Math.sin(Math.PI * a / 80) : -G.rise * ease((a - 80) / 280);
    g.r.setAttribute('transform', `translate(0 ${G.hand + (calm ? 0 : y)})`);
  });
}

/* ---- every possible row ---- */
let cell = null;
function drawMap() {
  const c = $('grid'), W = c.clientWidth, total = Ring.factorial(M.n), dpr = Math.min(2, devicePixelRatio || 1);
  if (!W) return;
  let cols = Math.ceil(Math.sqrt(total * W / Math.min(270, W * .7)));
  const step = W / cols, lines = Math.ceil(total / cols);
  c.width = W * dpr; c.height = lines * step * dpr; c.style.height = lines * step + 'px';
  const g = c.getContext('2d'); g.scale(dpr, dpr);
  const pad = Math.min(2, step * .18);
  cell = (i, col) => { g.fillStyle = col; g.fillRect(i % cols * step, Math.floor(i / cols) * step, step - pad, step - pad); };
  for (let i = 0; i < total; i++) cell(i, '#7d2a41');
  const visited = course.rows.map(Ring.rank);
  visited.forEach(i => cell(i, '#d98a9d'));
  for (let i = 0; i < rung; i++) cell(visited[i], '#fff');
  cell.visited = visited;
  const all = course.rows.length === total;
  $('mapsay').textContent = `${M.n} bells can be rung in ${fmt(total)} different orders, one cell each. ${all ? 'This one visits all of them, once each, and lands back where it began.' : `${M.name} visits the ${fmt(course.rows.length)} pale ones and returns to rounds.`} Cells turn white as you hear them.`;
  tally();
}
function tally() { $('tally').innerHTML = `${fmt(rung)} / ${fmt(course.rows.length)}<small>rows rung, none repeated</small>`; }

function table() {
  $('paceout').textContent = S.pace;
  $('long').innerHTML = [4, 5, 6, 7, 8, 12].map(n => {
    const rows = Ring.factorial(n), min = rows / S.pace;
    const say = (v, u) => `${v < 10 ? v.toFixed(1).replace('.0', '') : Math.round(v)} ${u}`;
    return `<tr><td>${n}</td><td>${fmt(rows)}</td><td>${min < 60 ? say(min, 'min') : min < 2880 ? say(min / 60, 'hours') : say(min / 525960, 'years')}</td></tr>`;
  }).join('');
}

/* ---- your rope ---- */
function pull() {
  if (!playing || !S.mine) { if (!playing) $('verdict').textContent = 'Press Ring to start the band.'; return; }
  strike(S.bell, ctx.currentTime);
  const t = heard(), r0 = rowAt(t);
  let best = null;
  for (let r = Math.max(0, r0 - 1); r <= r0 + 1 && r < seq.length; r++) {
    const e = t - at(r, seq[r].indexOf(S.bell));
    if (!judged.has(r) && (!best || Math.abs(e) < Math.abs(best.e))) best = { r, e };
  }
  if (!best || Math.abs(best.e) > N * beat / 2) { $('verdict').textContent = 'That was an extra blow.'; return; }
  judged.set(best.r, best.e); errs.push(best.e);
  const ms = Math.round(Math.abs(best.e) * 1000), place = seq[best.r].indexOf(S.bell) + 1;
  $('verdict').textContent = ms <= 45 ? `Clean, in place ${place}` : `${ms} ms ${best.e < 0 ? 'early' : 'late'}, place ${place}`;
  drawDots();
}
function drawDots() {
  $('dots').innerHTML = errs.slice(-14).map((e, i, a) => `<i style="left:${50 + Math.max(-48, Math.min(48, e * 160))}%;opacity:${(i + 2) / (a.length + 1)}"></i>`).join('');
}

/* ---- loop ---- */
function frame() {
  if (playing) {
    const t = heard();
    drawBells(t);
    const r = Math.min(seq.length - 1, rowAt(t));
    if (r !== shownRow && r >= 0) {
      shownRow = r; follow(r);
      const upto = Math.max(0, r - LEAD_IN + 1);
      while (rung < upto) cell(cell.visited[rung++], '#fff');
      $('mrow').textContent = r < LEAD_IN ? 'Rounds' : `Row ${fmt(upto)} of ${fmt(course.rows.length)}`;
      tally();
      const missed = r - 2;
      if (S.mine && missed >= 0 && !judged.has(missed)) { judged.set(missed, null); $('verdict').textContent = 'You missed a blow. Find your place on the blue line.'; }
    }
    if (t > at(seq.length - 1, N - 1) + N * beat * .4) {
      stop();
      if (S.mine) {
        const avg = errs.length ? Math.round(errs.reduce((a, e) => a + Math.abs(e), 0) / errs.length * 1000) : 0;
        $('verdict').textContent = errs.length ? `That's all. ${errs.length} of ${seq.length} blows struck, ${avg} ms out on average.` : `That's all. You never pulled.`;
      }
    }
  }
  requestAnimationFrame(frame);
}

/* ---- controls ---- */
const press = () => playing ? stop(true) : start();
$('go').onclick = press;
$('method').onchange = e => { S.method = e.target.value; load(); };
$('chips').onchange = e => { S.bell = +e.target.value; judged = new Map(); errs = []; drawDots(); if (playing) for (let r = 0; r <= rowAt(heard()); r++) judged.set(r, null); drawRows(); drawTower(); if (playing) follow(Math.max(0, shownRow)); save(); };
$('pace').oninput = e => {
  S.pace = +e.target.value;
  if (playing) { const now = ctx.currentTime, pos = (now - t0) / beat; beat = pace(); t0 = now - pos * beat; }
  table(); save();
};
const setMine = () => { $('hand').hidden = !S.mine; $('verdict').textContent = 'Press Ring, then pull each time the blue line says it is your turn.'; };
$('mine').onchange = e => { S.mine = e.target.checked; if (playing) for (let r = 0; r <= rowAt(heard()); r++) judged.set(r, null); setMine(); save(); };
$('pull').onpointerdown = e => { e.preventDefault(); pull(); };
$('pull').onkeydown = e => { if (e.key === 'Enter' && !e.repeat) { e.preventDefault(); pull(); } };
addEventListener('keydown', e => {
  if (e.code !== 'Space' || !S.mine || !playing || e.target.closest?.('input[type=text],select')) return;
  e.preventDefault(); if (!e.repeat) pull();
});
addEventListener('keyup', e => { if (e.code === 'Space' && S.mine && playing && e.target.closest?.('button')) e.preventDefault(); });
for (const id of ['ownn', 'ownpn']) $(id).oninput = e => { S[id] = e.target.value; save(); };
function prove(play) {
  const say = $('proof');
  try {
    const m = { id: 'own', name: 'Your method', n: +$('ownn').value, notation: $('ownpn').value }, r = Ring.ring(m);
    if (r.repeat) { say.className = 'bad'; say.textContent = `False. Row ${r.repeat.row} comes at row ${r.repeat.first} and again at row ${r.repeat.again}.`; return; }
    say.className = 'ok'; say.textContent = `True. ${fmt(r.rows.length)} different rows in ${r.rows.length / r.leadLength} leads, then rounds.${play ? ' It is loaded in the tower.' : ' Press Prove it to load it in the tower.'}`;
    if (play) { own = m; S.method = 'own'; options(); load(); }
  } catch (e) { say.className = 'bad'; say.textContent = e.message + '.'; }
}
$('own').onsubmit = e => { e.preventDefault(); prove(true); };

options();
$('pace').value = S.pace; $('mine').checked = S.mine; $('ownn').value = S.ownn; $('ownpn').value = S.ownpn;
setMine(); load(); prove(false);
let lastW = 0;
const ro = new ResizeObserver(() => { const w = $('scene').clientWidth + $('scene').clientHeight / 1e4; if (w !== lastW) { lastW = w; drawTower(); drawMap(); } });
ro.observe($('scene'));
requestAnimationFrame(frame);
}
