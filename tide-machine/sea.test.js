const test = require('node:test'), assert = require('node:assert'), fs = require('fs');
require('./sea.js'); require('./ports.js');

for (const port of PORTS) test(`${port.name}: twelve wheels stay within ${port.error} cm rms of NOAA`, () => {
  const rows = [1, 2].flatMap(i => JSON.parse(fs.readFileSync(`${__dirname}/data/p${port.id}-${i}.json`)).predictions);
  const sum = rows.reduce((s, p) => s + (Sea.height(port.h, Date.parse(p.t.replace(' ', 'T') + ':00Z')) - p.v) ** 2, 0);
  assert.equal(Math.round(100 * Math.sqrt(sum / rows.length)), port.error);
});
