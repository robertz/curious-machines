{
const $ = id => document.getElementById(id), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const HOUR = 3600000, DAY = 24 * HOUR, FT = 3.28084;
const ABOUT = {
  M2: ['moon', 'The Moon passing over, twice a lunar day'], S2: ['sun', 'The Sun passing over, twice a day'], N2: ['moon', 'The Moon coming nearer and going farther each month'],
  K2: ['both', 'Moon and Sun crossing the equator'], K1: ['both', 'Moon and Sun standing north or south, once a day'], O1: ['moon', 'The Moon standing north or south of the equator'],
  P1: ['sun', 'The Sun standing north or south of the equator'], Q1: ['moon', 'The daily Moon tide, stretched by its distance'], SA: ['sun', 'The seasons: warm water, winds and rivers'],
  SSA: ['sun', 'The seasons, twice a year'], NU2: ['moon', "The Sun tugging the Moon's orbit"], MU2: ['moon', "The Sun squeezing the Moon's orbit"], L2: ['moon', "The Moon's distance, the slower half"],
  '2N2': ['moon', "The Moon's distance, second order"], M4: ['moon', 'Shallow water steepening the Moon tide'], M6: ['moon', 'Sea-bed friction on the Moon tide'], MS4: ['both', 'Moon and Sun tides tangling in shallows'],
  J1: ['moon', 'Daily Moon tide, quickened by distance'], M1: ['moon', 'Daily Moon tide, a small leftover'], OO1: ['moon', 'Daily Moon tide, second order'], MF: ['moon', "The Moon's fortnightly swing north and south"],
};
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

let S = { port: 0, speed: 4, off: [], run: !calm };
try { S = { ...S, ...JSON.parse(localStorage.getItem('tide-machine') || '{}') }; } catch {}
const hot = window.claude?.hot?.data || {};
S = { ...S, ...hot };
if (!PORTS[S.port]) S.port = 0;
let P = PORTS[S.port], off = new Set(S.off), t = hot.t || Date.now(), running = S.run;
window.claude?.hot?.snapshot?.(() => ({ ...S, t, off: [...off] }));
const save = () => { S.off = [...off]; S.run = running; try { localStorage.setItem('tide-machine', JSON.stringify(S)); } catch {} };

/* ---- station time ---- */
let F = {};
const formats = () => { const z = { timeZone: P.zone }; F = {
  clock: new Intl.DateTimeFormat('en-US', { ...z, weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }),
  tide: new Intl.DateTimeFormat('en-US', { ...z, weekday: 'short', hour: 'numeric', minute: '2-digit' }),
  day: new Intl.DateTimeFormat('en-US', { ...z, weekday: 'short', month: 'short', day: 'numeric' }),
  iso: new Intl.DateTimeFormat('en-CA', { ...z, year: 'numeric', month: '2-digit', day: '2-digit' }),
  parts: new Intl.DateTimeFormat('en-GB', { ...z, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }) }; };
const offset = ms => { const q = Object.fromEntries(F.parts.formatToParts(ms).map(x => [x.type, +x.value])); return Date.UTC(q.year, q.month - 1, q.day, q.hour, q.minute) - Math.floor(ms / 60000) * 60000; };
const midnight = (y, m, d) => { const u = Date.UTC(y, m, d); return u - offset(u - offset(u)); };
const startOfDay = ms => { const [y, m, d] = F.iso.format(ms).split('-').map(Number); return midnight(y, m - 1, d); };

/* ---- the Moon, for the marks on the paper ---- */
function moon(ms) {
  const k = Sea.sky(ms), R = Math.PI / 180, D = (k.s - k.h) * R, m = (k.s - k.p) * R, M = (k.h - k.p1) * R;
  return D / R + 6.289 * Math.sin(m) + 1.274 * Math.sin(2 * D - m) + .658 * Math.sin(2 * D) - 2.1 * Math.sin(M);
}
const phases = new Map();
function phaseBetween(a, b) {
  const key = a; if (phases.has(key)) return phases.get(key);
  const q = Math.floor(moon(a) / 180), r = Math.floor(moon(b) / 180);
  let v = null;
  if (r > q) { let lo = a, hi = b; for (let i = 0; i < 14; i++) { const c = (lo + hi) / 2; Math.floor(moon(c) / 180) > q ? hi = c : lo = c; } v = { t: hi, full: (r % 2 + 2) % 2 === 1 }; }
  phases.set(key, v); return v;
}

/* ---- geometry: strands hang plumb, so the pen moves exactly twice the sum ---- */
let W, X0, D, SC, Y, PAPER, PENX, CORD, PXH, el;
const N = 12;
function layout() {
  W = $('works').clientWidth; if (!W) return false;
  D = Math.min(W / 14.2, 58); X0 = (W - D * 14) / 2 + D;
  const sum = P.h.reduce((a, c) => a + c[1] * 1.12, 0), paperH = Math.max(160, Math.min(190, W * .24));
  SC = Math.min(.56 * D / (P.h[0][1] * 1.12), paperH * .43 / (2 * sum));
  const g = D * .74, travel = P.h[0][1] * 1.12 * SC;
  Y = { tg: 30 + g }; Y.tp = Y.tg + g + D * .5 + travel + 8; Y.bp = Y.tp + 2 * travel + D * 1.15; Y.bg = Y.bp + travel + D * .5 + g + 8;
  PAPER = { top: Y.bg + g + 34, h: paperH }; PAPER.mid = PAPER.top + paperH / 2;
  PENX = X0 + D * (N + .5); PXH = W < 620 ? 4.5 : 7;
  // Cut the cord so that, with every pulley at rest, the pen sits at mean sea level.
  CORD = run(Array(N).fill(0)) + PAPER.mid;
  return true;
}
const px = i => X0 + i * D, fixedY = () => Y.tp - D * .2;
const py = (i, lift) => i === N ? fixedY() : i % 2 ? Y.bp + lift : Y.tp - lift;
// Straight cord used between the anchor and the last pulley; the half-turns never change. Minus the last pulley's height, so CORD - run is the pen's height.
function run(lifts) { let len = Y.bg - py(0, lifts[0]); for (let i = 0; i < N; i++) len += Math.abs(py(i + 1, lifts[i + 1] ?? 0) - py(i, lifts[i])); return len - fixedY(); }

function build() {
  if (!layout()) return;
  const H = PAPER.top + PAPER.h + 30, g = D * .74, teeth = 28;
  const gear = i => {
    const y = i % 2 ? Y.bg : Y.tg, name = P.h[i][0], d = Array.from({ length: teeth * 4 }, (_, k) => { const a = Math.PI * 2 * k / (teeth * 4), r = k % 4 < 2 ? g : g * .93; return `${k ? 'L' : 'M'}${(r * Math.sin(a)).toFixed(1)} ${(-r * Math.cos(a)).toFixed(1)}`; }).join('') + 'Z';
    return `<g class="gear" data-i="${i}" role="button" tabindex="0" aria-label="${name}: ${esc(ABOUT[name][1])}" transform="translate(${px(i)} ${y})"><g class="spin"><path class="rim" d="${d}" fill="url(#brass)"/><circle r="${g * .8}" fill="#b98528"/><circle r="${g * .76}" fill="#d9a744"/>${[0, 72, 144, 216, 288].map(a => `<circle r="${g * .17}" cy="${-g * .52}" transform="rotate(${a})" fill="#063c42" opacity=".8"/>`).join('')}</g><circle r="${g * .2}" fill="#8f6418"/></g>`;
  };
  $('works').innerHTML = `<svg viewBox="0 0 ${W} ${H}" height="${H}" font-family="Figtree,sans-serif"><defs>
  <linearGradient id="brass" x2="1" y2="1"><stop stop-color="#f6d892"/><stop offset="1" stop-color="#b98528"/></linearGradient>
  <linearGradient id="post" x2="1"><stop stop-color="#f0cb7c"/><stop offset="1" stop-color="#a87a22"/></linearGradient></defs>
  <path d="M${px(0) - D * 1.02} 12H${px(N) + D * 1.02}V22H${px(0) - D * 1.02}Z" fill="#7a5514"/>
  <path d="M${px(0) - D * 1.02} ${Y.bg + g + 6}H${px(N) + D * .3}V${Y.bg + g + 16}H${px(0) - D * 1.02}Z" fill="url(#brass)"/><path d="M${px(0) - D * 1.02} 10H${px(N) + D * 1.02}V18H${px(0) - D * 1.02}Z" fill="url(#brass)"/>
  <rect x="${px(0) - D}" y="14" width="${D * .16}" height="${Y.bg + g - 4}" fill="url(#post)"/><rect x="${px(N) + D * .8}" y="14" width="${D * .16}" height="${PAPER.top - 14}" fill="url(#post)"/>
  ${Array.from({ length: N }, (_, i) => gear(i)).join('')}
  <path id="rods" stroke="#cfe3e3" stroke-width="${Math.max(2, D * .07)}" fill="none"/><g id="pins"></g>
  <path d="M${px(N)} 18V${fixedY()}" stroke="#a87a22" stroke-width="${D * .12}"/>
  <path id="cord" fill="none" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/>
  <g id="pulleys">${Array.from({ length: N + 1 }, (_, i) => `<g><circle r="${D * .5 - 2}" fill="#7a5514"/><circle r="${D * .4}" fill="url(#brass)"/><text y="${D * .4 * .36}" text-anchor="middle" font-size="${Math.max(9, D * (i < N && P.h[i][0].length > 2 ? .25 : .32))}" font-weight="700" fill="#062c31">${i < N ? P.h[i][0] : ''}</text></g>`).join('')}</g>
  <circle cx="${px(0) - D / 2}" cy="${Y.bg}" r="5" fill="#e2b355"/>
  <foreignObject x="0" y="${PAPER.top}" width="${W}" height="${PAPER.h + 30}"><canvas id="paper" style="display:block;width:${W}px;height:${PAPER.h + 30}px" role="img" aria-label="Paper strip with the tide curve drawn so far"></canvas></foreignObject>
  <path id="tail" stroke="#0a5a61" stroke-width="2"/><g id="pen"><rect x="-13" y="-8" width="26" height="9" rx="2" fill="#a87a22"/><path d="M-5 1H5L0 13Z" fill="#062c31"/></g></svg>`;
  const s = $('works');
  el = { spins: s.querySelectorAll('.spin'), gears: s.querySelectorAll('.gear'), pulleys: s.querySelectorAll('#pulleys>g'), rods: $('rods'), pins: $('pins'), cord: $('cord'), tail: $('tail'), pen: $('pen'), canvas: $('paper') };
  el.pins.innerHTML = '<circle r="0" fill="#cf3320"/>'.repeat(N);
  const dpr = Math.min(2, devicePixelRatio || 1);
  el.canvas.width = W * dpr; el.canvas.height = (PAPER.h + 30) * dpr; el.ctx = el.canvas.getContext('2d'); el.ctx.scale(dpr, dpr);
  s.querySelectorAll('.gear').forEach(n => { n.onclick = () => toggle(P.h[n.dataset.i][0]); n.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); n.onclick(); } }; });
  seed(); draw();
}

function pose() {
  const w = Sea.wheels(P.h, t), lifts = w.map((q, i) => off.has(P.h[i][0]) ? 0 : q.r * Math.cos(q.a) * SC);
  let rods = '', cord = `M${px(0) - D / 2} ${Y.bg}`;
  for (let i = 0; i <= N; i++) {
    const y = py(i, lifts[i]), x = px(i), low = i < N && i % 2;
    el.pulleys[i].setAttribute('transform', `translate(${x} ${y})`);
    cord += `V${y}A${D / 2} ${D / 2} 0 0 ${low ? 0 : 1} ${x + D / 2} ${y}`;
    if (i === N) break;
    const dead = off.has(P.h[i][0]), rr = dead ? 0 : w[i].r * SC, gy = low ? Y.bg : Y.tg, up = low ? 1 : -1;
    const pinY = gy + up * lifts[i], pinX = x + rr * Math.sin(w[i].a), half = Math.max(D * .2, rr + 4);
    el.spins[i].setAttribute('transform', `rotate(${low ? 180 - w[i].a * 180 / Math.PI : w[i].a * 180 / Math.PI})`);
    el.gears[i].setAttribute('opacity', dead ? .35 : 1); el.pulleys[i].setAttribute('opacity', dead ? .55 : 1);
    const pin = el.pins.children[i]; pin.setAttribute('cx', pinX); pin.setAttribute('cy', pinY); pin.setAttribute('r', dead ? 0 : Math.max(2.5, D * .08));
    if (!dead) rods += `M${x - half} ${pinY}H${x + half}M${x} ${pinY}V${y}`;
  }
  const pen = CORD - run(lifts);
  el.rods.setAttribute('d', rods); el.cord.setAttribute('d', cord + `V${Math.min(pen, PAPER.top)}`);
  el.tail.setAttribute('d', `M${PENX} ${PAPER.top}V${pen - 8}`); el.pen.setAttribute('transform', `translate(${PENX} ${pen - 13})`);
  return pen;
}
const penAt = ms => { const w = Sea.wheels(P.h, ms); return CORD - run(w.map((q, i) => off.has(P.h[i][0]) ? 0 : q.r * Math.cos(q.a) * SC)); };

/* ---- the paper keeps its ink ---- */
const STEP = HOUR / 5;
let ink = [], cursor = 0;
function seed() { ink = []; cursor = Math.floor(t / STEP) * STEP; for (let u = cursor - Math.ceil(PENX / PXH) * HOUR; u <= cursor; u += STEP) ink.push([u, penAt(u) - PAPER.top]); }
function advance() {
  if (Math.abs(t - cursor) > PENX / PXH * HOUR) return seed();
  while (cursor + STEP <= t) { cursor += STEP; ink.push([cursor, penAt(cursor) - PAPER.top]); }
  while (cursor > t && ink.length) { ink.pop(); cursor -= STEP; }
  const edge = t - (PENX / PXH + 2) * HOUR;
  while (ink.length && ink[0][0] < edge) ink.shift();
  while (ink.length && ink[0][0] > edge + 2 * STEP) { const u = ink[0][0] - STEP; ink.unshift([u, penAt(u) - PAPER.top]); }
}
let dayMarks = [], dayKey = '';
function drawPaper(pen) {
  const g = el.ctx, h = PAPER.h, X = u => PENX + (u - t) / HOUR * PXH, mid = h / 2;
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, h + 30);
  const m = 2 * SC, range = P.h.reduce((a, c) => a + c[1], 0), step = range > 3 ? 2 : range > 1.2 ? 1 : .25;
  g.lineWidth = 1; g.font = '13px Figtree,sans-serif';
  for (let z = -Math.ceil(range / step) * step; z <= range + step; z += step) { const y = mid - z * m; if (y < 6 || y > h - 4) continue; g.strokeStyle = Math.abs(z) < 1e-6 ? '#4f7f83' : '#dbe8e8'; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  const from = t - PENX / PXH * HOUR, to = t + (W - PENX) / PXH * HOUR, first = startOfDay(from), key = P.id + first;
  if (key !== dayKey) { dayKey = key; dayMarks = []; const [y, mo, d] = F.iso.format(first).split('-').map(Number); for (let i = 0; i < Math.ceil((to - from) / DAY) + 3; i++) { const u = midnight(y, mo - 1, d + i); dayMarks.push([u, F.day.format(u)]); } }
  g.textAlign = 'left';
  for (const [u, s] of dayMarks) { const x = X(u); g.strokeStyle = '#b9d3d3'; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h + 30); g.stroke(); g.fillStyle = '#062c31'; g.fillText(s, x + 7, h + 20); }
  for (let u = Math.floor(from / DAY) * DAY; u < to; u += DAY) { const f = phaseBetween(u, u + DAY); if (!f || f.t > t) continue; const x = X(f.t); g.beginPath(); g.arc(x, 17, 8, 0, 7); g.fillStyle = f.full ? '#fff' : '#062c31'; g.strokeStyle = '#062c31'; g.lineWidth = 1.5; g.fill(); g.stroke(); g.fillStyle = '#062c31'; const left = x > W - 95; g.textAlign = left ? 'right' : 'left'; g.fillText(f.full ? 'Full Moon' : 'New Moon', x + (left ? -13 : 13), 21); g.textAlign = 'left'; }
  if (off.size) { g.strokeStyle = '#8fc0c3'; g.lineWidth = 2; g.beginPath(); for (let x = 0; x <= W; x += 3) { const y = mid - Sea.height(P.h, t + (x - PENX) / PXH * HOUR) * m; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
  g.strokeStyle = '#e8402a'; g.lineWidth = 2.6; g.lineJoin = 'round'; g.beginPath(); ink.forEach(([u, y], i) => i ? g.lineTo(X(u), y) : g.moveTo(X(u), y)); g.lineTo(PENX, pen - PAPER.top); g.stroke();
  g.fillStyle = '#d3e4e4'; g.fillRect(W - 10, 0, 10, h + 30);
}

/* ---- readings ---- */
let nextKey = '', upcoming = [];
const feet = z => `${((z + P.msl) * FT).toFixed(1)} ft`;
function read() {
  const z = Sea.height(P.h, t, off), up = Sea.height(P.h, t + 60000, off) > z;
  $('clock').textContent = F.clock.format(t); $('level').textContent = `${feet(z)}, ${up ? 'rising' : 'falling'}`;
  const key = P.id + [...off];
  if (key !== nextKey || !upcoming.length || t > upcoming[0].t || t < upcoming.from) {
    nextKey = key; const a = Sea.turns(P.h, t, t + 3 * DAY, off).filter(q => q.t > t).slice(0, 4); upcoming = a; upcoming.from = t;
    $('next').innerHTML = a.map(q => `<li><span>${q.high ? 'High' : 'Low'} ${F.tide.format(q.t)}</span><span>${feet(q.z)}</span></li>`).join('');
  }
  if (document.activeElement !== $('day')) $('day').value = F.iso.format(t);
}
function draw() { if (!el) return; advance(); const pen = pose(); drawPaper(pen); read(); $('arm').setAttribute('transform', `rotate(${(t + offset0) / DAY % 1 * 360})`); }
let offset0 = 0;

/* ---- lists ---- */
function list() {
  const top = P.h[0][1], period = n => { const a = Sea.wheels([[n, 1, 0]], 1.8e12)[0].a, b = Sea.wheels([[n, 1, 0]], 1.8e12 + HOUR)[0].a, hours = 2 * Math.PI / (((b - a) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI)); return hours > 48 ? `${Math.round(hours / 24)} days` : `${hours.toFixed(2)} h`; };
  $('list').innerHTML = P.h.map(([n, a]) => `<label for="w-${n}"><input type="checkbox" id="w-${n}" value="${n}" ${off.has(n) ? '' : 'checked'}><strong>${n}</strong><span>${esc(ABOUT[n][1])}</span><em>${period(n)}</em><i style="width:${a / top * 100}%"></i></label>`).join('');
}
function coast() {
  const from = Date.now(), n = 336, z = 60 / Math.max(...PORTS.map(p => p.h.slice(0, 8).reduce((a, c) => a + c[1], 0)));
  $('ports').innerHTML = PORTS.map((p, i) => { const v = Array.from({ length: n * 2 + 1 }, (_, k) => Sea.height(p.h, from + k * HOUR / 2)), range = (Math.max(...v) - Math.min(...v)) * FT;
    return `<button type="button" data-p="${i}" aria-pressed="${i === S.port}"><span><b>${p.name}</b><span>${range < 10 ? range.toFixed(1) : Math.round(range)} ft</span></span><svg viewBox="0 0 ${n} 130" preserveAspectRatio="none" aria-hidden="true"><path d="M0 65H${n}" stroke="#4f9298" vector-effect="non-scaling-stroke"/><polyline points="${v.map((q, k) => `${k / 2},${(65 - q * z).toFixed(1)}`).join(' ')}" fill="none" stroke="#fff" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg></button>`; }).join('');
  $('ports').querySelectorAll('button').forEach(b => b.onclick = () => { choose(+b.dataset.p); scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' }); });
}
function choose(i) {
  S.port = i; P = PORTS[i]; off = new Set([...off].filter(n => P.h.some(c => c[0] === n)));
  $('port').value = i; formats(); offset0 = offset(t); dayKey = ''; list();
  $('ports').querySelectorAll('button').forEach((b, k) => b.setAttribute('aria-pressed', k === i));
  $('honest').textContent = `Heights are above mean lower low water, times are local to ${P.name}. Against NOAA's own hourly predictions for two sample months, this twelve-wheel version is typically ${P.error} cm (${Math.round(P.error / 2.54)} in) out. ${P.name === 'Anchorage' ? 'Shallow Cook Inlet bends the tide so much that NOAA uses over a hundred wheels there. ' : ''}A toy, not for navigation: weather isn't in it.`;
  build(); save();
}
function setOff(s) { off = s; for (const [n] of P.h) $('w-' + n).checked = !off.has(n); draw(); save(); }
const toggle = n => { const s = new Set(off); s.has(n) ? s.delete(n) : s.add(n); setOff(s); };

/* ---- controls ---- */
const setRun = r => { running = r; $('run').textContent = r ? 'Stop' : 'Run'; save(); };
$('run').onclick = () => setRun(!running);
$('speed').onchange = e => { S.speed = +e.target.value; save(); };
$('port').innerHTML = PORTS.map((p, i) => `<option value="${i}">${p.name}</option>`).join('');
$('port').onchange = e => choose(+e.target.value);
$('now').onclick = () => { t = Date.now(); seed(); setRun(false); draw(); };
$('day').onchange = e => { const [y, m, d] = e.target.value.split('-').map(Number); if (!(y >= 1900 && y < 2100)) return; t = midnight(y, m - 1, d); seed(); setRun(false); draw(); };
$('list').onchange = e => toggle(e.target.value);
document.querySelectorAll('[data-set]').forEach(b => b.onclick = () => { const k = b.dataset.set; setOff(new Set(P.h.map(c => c[0]).filter((n, i) => k === 'moon' ? ABOUT[n][0] !== 'moon' : k === 'sun' ? ABOUT[n][0] !== 'sun' : k === 'one' ? i > 0 : false))); });
{
  const c = $('crank'); let last = null;
  const angle = e => { const r = c.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2); };
  c.onpointerdown = e => { c.setPointerCapture(e.pointerId); last = angle(e); setRun(false); };
  c.onpointermove = e => { if (last === null) return; const a = angle(e); let d = a - last; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; last = a; t += d / (2 * Math.PI) * DAY; draw(); };
  c.onpointerup = c.onpointercancel = () => { last = null; };
  c.onkeydown = e => { const k = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 24, PageDown: -24 }[e.key]; if (!k) return; e.preventDefault(); setRun(false); t += k * HOUR; c.setAttribute('aria-valuetext', F.clock.format(t)); draw(); };
}
let prev = 0;
function frame(n) { const dt = Math.min(.1, (n - prev) / 1000); prev = n; if (running) { t += dt * S.speed * HOUR; draw(); } requestAnimationFrame(frame); }

$('speed').value = S.speed; formats(); coast(); choose(S.port); setRun(running);
let lastW = W;
const ro = new ResizeObserver(() => { if ($('works').clientWidth !== lastW) { lastW = $('works').clientWidth; build(); } }); ro.observe($('works'));
requestAnimationFrame(frame);
}
