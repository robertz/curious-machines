globalThis.Loom = (() => {
  const rep = (a, n) => Array.from({ length: n }, () => a).flat();
  const seq = s => [...s].map(Number);

  const DRAFTS = [
    { id: 'plain', name: 'Plain weave', about: 'Over one, under one. The simplest cloth there is, and the firmest.',
      shafts: 4, threading: seq('1234'), tieup: [[1, 3], [2, 4]], treadling: seq('12'), warp: 'w', weft: 'm' },
    { id: 'basket', name: 'Basket', about: 'Plain weave with the threads working in pairs.',
      shafts: 4, threading: seq('1122'), tieup: [[1], [2]], treadling: seq('1122'), warp: 'w', weft: 'n' },
    { id: 'twill', name: 'Twill', about: 'Each pick steps one thread sideways, so the cloth grows a diagonal. Denim is a twill.',
      shafts: 4, threading: seq('1234'), tieup: [[1, 2], [2, 3], [3, 4], [1, 4]], treadling: seq('1234'), warp: 'i', weft: 'w' },
    { id: 'herringbone', name: 'Herringbone', about: 'A twill whose threading turns back on itself every eight threads.',
      shafts: 4, threading: seq('1234123421432143'), tieup: [[1, 2], [2, 3], [3, 4], [1, 4]], treadling: seq('1234'), warp: 'k', weft: 'w' },
    { id: 'diamonds', name: 'Diamonds', about: 'The threading runs up and back, and so do your feet.',
      shafts: 4, threading: seq('123432'), tieup: [[1, 2], [2, 3], [3, 4], [1, 4]], treadling: seq('123432'), warp: 'w', weft: 'l' },
    { id: 'houndstooth', name: 'Houndstooth', about: 'The same twill again. The teeth come only from four dark, four light, in both directions.',
      shafts: 4, threading: seq('1234'), tieup: [[1, 2], [2, 3], [3, 4], [1, 4]], treadling: seq('1234'), warp: 'kkkkwwww', weft: 'kkkkwwww' },
    { id: 'logcabin', name: 'Log cabin', about: 'Plain weave, two colours taking turns. Where the turns swap, the stripes change direction.',
      shafts: 4, threading: seq('1234'), tieup: [[1, 3], [2, 4]], treadling: seq('12'), warp: 'nw'.repeat(6) + 'wn'.repeat(6), weft: 'nw'.repeat(6) + 'wn'.repeat(6) },
    { id: 'satin', name: 'Satin', about: 'Every warp thread floats over four picks, and the ties are scattered so no line shows. It shines, and it snags.',
      shafts: 5, threading: seq('12345'), tieup: [1, 2, 3, 4, 5].map(k => [1, 2, 3, 4, 5].filter(s => s !== k)), treadling: seq('13524'), warp: 'm', weft: 'm' },
    { id: 'double', name: 'Two at once', about: 'It looks like one cloth, but it isn’t. Pull on it and see.',
      shafts: 4, threading: seq('1234'), tieup: [[1], [1, 2, 3], [3], [1, 3, 4]], treadling: seq('1234'), warp: 'mi', weft: 'mi' },
    { id: 'pockets', name: 'Pockets', about: 'Two cloths again, but they trade places at every square. That is enough to lock them together, with a pocket inside each square.',
      shafts: 8, threading: [...rep(seq('1234'), 3), ...rep(seq('5678'), 3)],
      tieup: [[1, 5, 6, 8], [1, 2, 3, 6], [3, 6, 7, 8], [1, 3, 4, 8], [1, 2, 4, 5], [2, 5, 6, 7], [2, 3, 4, 7], [4, 5, 7, 8]],
      treadling: [...rep(seq('1234'), 3), ...rep(seq('5678'), 3)], warp: 'mw', weft: 'mw' },
  ];

  function parse(text, max) {
    const parts = /[\s,]/.test(text.trim()) ? text.trim().split(/[\s,]+/) : [...text.trim()];
    if (!parts[0]) return { error: 'Type at least one number.' };
    if (parts.length > 200) return { error: 'Keep it to 200 numbers or fewer.' };
    const bad = parts.find(p => !/^\d+$/.test(p) || +p < 1 || +p > max);
    return bad === undefined ? { value: parts.map(Number) } : { error: `“${bad}” isn’t a number from 1 to ${max}.` };
  }

  /* Threads on one shaft behave alike, and so do picks on one treadle, so the
     whole cloth reduces to shafts × treadles. A set of threads lifts away when
     nothing outside it ever passes over it. Draw an arrow from each thread to
     every thread that passes over it: the pieces of the cloth are the strongly
     connected components. */
  function layers(shafts, treadles, lifted) {
    const nodes = [...shafts.map(s => ({ s })), ...treadles.map(t => ({ t }))], n = nodes.length;
    const reach = nodes.map((a, i) => nodes.map((b, j) => {
      if (i === j) return true;
      if (a.s && b.t) return !lifted(a.s, b.t);
      if (a.t && b.s) return lifted(b.s, a.t);
      return false;
    }));
    for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) if (reach[i][k])
      for (let j = 0; j < n; j++) if (reach[k][j]) reach[i][j] = true;
    const seen = new Set(), out = [];
    nodes.forEach((_, i) => {
      if (seen.has(i)) return;
      const members = nodes.map((_, j) => j).filter(j => reach[i][j] && reach[j][i]);
      members.forEach(j => seen.add(j));
      out.push({ height: nodes.filter((_, j) => reach[j][i]).length,
        shafts: members.filter(j => nodes[j].s).map(j => nodes[j].s),
        treadles: members.filter(j => nodes[j].t).map(j => nodes[j].t) });
    });
    out.sort((a, b) => b.height - a.height);
    const merged = [];
    for (const { shafts, treadles } of out) {
      const kind = shafts.length && treadles.length ? 'cloth' : shafts.length ? 'warp' : 'weft', last = merged.at(-1);
      if (last && kind !== 'cloth' && last.kind === kind) { last.shafts.push(...shafts); last.treadles.push(...treadles); }
      else merged.push({ kind, shafts, treadles });
    }
    return merged;
  }

  function longestRun(line, cyclic) {
    if (line.every(v => v === line[0])) return cyclic ? Infinity : line.length;
    const a = cyclic ? [...line, ...line] : line;
    let best = 0, run = 0;
    a.forEach((v, i) => { run = i && v === a[i - 1] ? run + 1 : 1; best = Math.max(best, run); });
    return best;
  }

  return { DRAFTS, parse, layers, longestRun };
})();
