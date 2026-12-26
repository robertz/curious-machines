globalThis.Ring = (() => {
  const NAMES = '123456789';

  function change(token, n) {
    const places = [];
    if (!/^[x-]$/i.test(token)) {
      for (const c of token) {
        const p = NAMES.indexOf(c);
        if (p < 0 || p >= n) throw Error(`"${c}" is not a place on ${n} bells`);
        if (places.length && p <= places.at(-1)) throw Error(`Places in "${token}" must rise from left to right`);
        places.push(p);
      }
      if (places[0] % 2) places.unshift(0);
      if ((n - 1 - places.at(-1)) % 2) places.push(n - 1);
    }
    const map = [];
    for (let i = 0; i < n;) {
      if (places.includes(i)) { map[i] = i; i++; continue; }
      if (i + 1 >= n || places.includes(i + 1)) throw Error(`"${token}" leaves a bell with no neighbour to swap with on ${n} bells`);
      map[i] = i + 1; map[i + 1] = i; i += 2;
    }
    return map;
  }

  // A comma means each part is a palindrome, as ringers write it.
  function parse(notation, n) {
    const parts = notation.replace(/\s/g, '').split(',');
    const out = parts.flatMap(part => {
      const t = part.match(/[x-]|[^.x-]+/gi) || [];
      return parts.length > 1 ? [...t, ...t.slice(0, -1).reverse()] : t;
    });
    if (!out.length) throw Error('Write at least one change, such as x16');
    return out.map(t => change(t, n));
  }

  const rounds = n => [...NAMES.slice(0, n)].map(Number);
  const key = row => row.join('');

  // Rings leads until the bells come back to rounds. The first row returned is the first change.
  function ring({ n, notation, bob, single, calls = '' }) {
    const lead = parse(notation, n);
    const ends = { p: lead.at(-1), b: bob && change(bob, n), s: single && change(single, n) };
    const home = key(rounds(n)), rows = [], notes = {}, seen = new Map();
    let row = rounds(n), repeat = null;
    for (let l = 0; l < 5040; l++) {
      const call = calls ? calls[l % calls.length] : 'p';
      for (let i = 0; i < lead.length; i++) {
        const map = i === lead.length - 1 ? ends[call] : lead[i];
        row = map.map(p => row[p]);
        const k = key(row);
        if (seen.has(k) && !repeat) repeat = { row: k, first: seen.get(k) + 1, again: rows.length + 1 };
        seen.set(k, rows.length);
        rows.push(row);
        if (i === lead.length - 1 && call !== 'p') notes[rows.length - 1] = call === 'b' ? 'Bob' : 'Single';
        if (k === home) return { rows, notes, repeat, leadLength: lead.length };
        if (repeat) return { rows, notes, repeat, leadLength: lead.length };
      }
    }
    throw Error('This never comes back to rounds');
  }

  const factorial = n => n < 2 ? 1 : n * factorial(n - 1);

  function rank(row) {
    return row.reduce((r, b, i) => r + row.slice(i + 1).filter(c => c < b).length * factorial(row.length - 1 - i), 0);
  }

  const METHODS = [
    { id: 'minimus', name: 'Plain Bob Minimus', n: 4, notation: 'x14x14,12' },
    { id: 'bobdoubles', name: 'Plain Bob Doubles, all 120', n: 5, notation: '5.1.5.1.5,125', bob: '145', calls: 'pppb' },
    { id: 'grandsire', name: 'Grandsire Doubles', n: 5, notation: '3.1.5.1.5.1.5.1.5.1' },
    { id: 'stedman', name: 'Stedman Doubles', n: 5, notation: '3.1.5.3.1.3.1.3.5.1.3.1' },
    { id: 'bobminor', name: 'Plain Bob Minor', n: 6, notation: 'x16x16x16,12' },
    { id: 'cambridge', name: 'Cambridge Surprise Minor', n: 6, notation: 'x36x14x12x36x14x56,12' },
    { id: 'extent', name: 'Plain Bob Minor, all 720', n: 6, notation: 'x16x16x16,12', bob: '14', single: '1234', calls: 'ppppbpppbbppppbpppbbppppbpppbs' },
    { id: 'triples', name: 'Grandsire Triples', n: 7, notation: '3.1.7.1.7.1.7.1.7.1.7.1.7.1' },
    { id: 'major', name: 'Plain Bob Major', n: 8, notation: 'x18x18x18x18,12' },
  ];

  return { change, parse, ring, rounds, rank, factorial, METHODS };
})();
