globalThis.Sea = (() => {
  const R = Math.PI / 180, { sin, cos, tan, atan, atan2, sqrt } = Math;

  // Multiples of T (sun's hour angle), s (Moon), h (Sun), p (perigee), p1 (perihelion), then a constant; last, which nodal correction applies.
  const C = {
    M2: [2, -2, 2, 0, 0, 0, 'M2'], S2: [2, 0, 0, 0, 0, 0], N2: [2, -3, 2, 1, 0, 0, 'M2'], K2: [2, 0, 2, 0, 0, 0, 'K2'],
    K1: [1, 0, 1, 0, 0, -90, 'K1'], O1: [1, -2, 1, 0, 0, 90, 'O1'], P1: [1, 0, -1, 0, 0, 90], Q1: [1, -3, 1, 1, 0, 90, 'O1'],
    NU2: [2, -3, 4, -1, 0, 0, 'M2'], MU2: [2, -4, 4, 0, 0, 0, 'M2'], '2N2': [2, -4, 2, 2, 0, 0, 'M2'], L2: [2, -1, 2, -1, 0, 180, 'M2'],
    T2: [2, 0, -1, 0, 1, 0], R2: [2, 0, 1, 0, -1, 180], LAM2: [2, -1, 0, 1, 0, 180, 'M2'],
    J1: [1, 1, 1, -1, 0, -90, 'J1'], M1: [1, -1, 1, 1, 0, -90, 'O1'], OO1: [1, 2, 1, 0, 0, -90, 'OO1'], RHO: [1, -3, 3, -1, 0, 90, 'O1'], '2Q1': [1, -4, 1, 2, 0, 90, 'O1'],
    SA: [0, 0, 1, 0, 0, 0], SSA: [0, 0, 2, 0, 0, 0], MM: [0, 1, 0, -1, 0, 0, 'MM'], MF: [0, 2, 0, 0, 0, 0, 'MF'],
    S1: [1, 0, 0, 0, 0, 0], S4: [4, 0, 0, 0, 0, 0], S6: [6, 0, 0, 0, 0, 0],
  };
  const COMPOUND = { M4: { M2: 2 }, M6: { M2: 3 }, M8: { M2: 4 }, M3: { M2: 1.5 }, MK3: { M2: 1, K1: 1 }, '2MK3': { M2: 2, K1: -1 }, MN4: { M2: 1, N2: 1 }, MS4: { M2: 1, S2: 1 }, '2SM2': { S2: 2, M2: -1 }, MSF: { S2: 1, M2: -1 } };

  function sky(ms) {
    const d = ms / 86400000 - 10957.5, T = (ms / 3600000 % 24) * 15 + 180;
    const s = 218.3164477 + 13.17639648 * d, h = 280.46646 + .98564736 * d, p = 83.3532465 + .11140353 * d, p1 = 282.93734 + .0000470762 * d;
    const node = ((125.04452 - .05295377 * d + 180) % 360 + 360) % 360 - 180;
    return { T, s, h, p, p1, node };
  }

  // Schureman's corrections for the 18.6-year swing of the Moon's orbit.
  function nodal(node) {
    const N = node * R, I = Math.acos(.9137 - .03569 * cos(N));
    const a = atan(1.01883 * tan(N / 2)) - N / 2, b = atan(.64412 * tan(N / 2)) - N / 2, xi = -(a + b), nu = a - b;
    const s2 = sin(2 * I), q = sin(I) ** 2, c = cos(I / 2) ** 2;
    return {
      M2: [c * c / .9154, 2 * xi - 2 * nu], O1: [sin(I) * c / .38, 2 * xi - nu],
      K1: [sqrt(.8965 * s2 * s2 + .6001 * s2 * cos(nu) + .1006), -atan2(s2 * sin(nu), s2 * cos(nu) + .3347)],
      K2: [sqrt(19.0444 * q * q + 2.7702 * q * cos(2 * nu) + .0981), -atan2(q * sin(2 * nu), q * cos(2 * nu) + .0727)],
      J1: [s2 / .7214, -nu], OO1: [sin(I) * (1 - c) / .0164, -2 * xi - nu], MM: [(2 / 3 - q) / .5021, 0], MF: [q / .1578, -2 * xi],
    };
  }

  function argument(name, k, nod) {
    if (COMPOUND[name]) {
      let f = 1, v = 0;
      for (const [n, m] of Object.entries(COMPOUND[name])) { const [g, w] = argument(n, k, nod); f *= g ** Math.abs(m); v += w * m; }
      if (name === 'M3') v = 3 * (k.T - k.s + k.h) * R + nod.M2[1] * 1.5;
      return [f, v];
    }
    const c = C[name], [f, u] = nod[c[6]] || [1, 0];
    return [f, (c[0] * k.T + c[1] * k.s + c[2] * k.h + c[3] * k.p + c[4] * k.p1 + c[5]) * R + u];
  }

  // Each harmonic is [name, amplitude in metres, Greenwich phase lag in degrees].
  function wheels(harmonics, ms) {
    const k = sky(ms), nod = nodal(k.node);
    return harmonics.map(([name, amp, lag]) => { const [f, v] = argument(name, k, nod); return { r: f * amp, a: v - lag * R }; });
  }
  const height = (harmonics, ms, off) => wheels(harmonics, ms).reduce((z, w, i) => z + (off?.has(harmonics[i][0]) ? 0 : w.r * cos(w.a)), 0);

  function turns(harmonics, from, to, off) {
    const out = [], step = 360000, H = t => height(harmonics, t, off);
    let a = H(from - step), b = H(from);
    for (let t = from; t < to; t += step) {
      const c = H(t + step);
      if ((b > a && b >= c) || (b < a && b <= c)) {
        const d = a - 2 * b + c, x = d ? (a - c) / (2 * d) : 0;
        out.push({ t: t + x * step, z: b - (a - c) * x / 4, high: b > a });
      }
      a = b; b = c;
    }
    return out;
  }
  return { wheels, height, turns, sky, KNOWN: new Set([...Object.keys(C), ...Object.keys(COMPOUND)]) };
})();
