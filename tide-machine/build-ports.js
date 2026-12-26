require('./sea.js');const fs=require('fs'),D=__dirname+'/data/';
const P=[['8443970','Boston','America/New_York'],['9414290','San Francisco','America/Los_Angeles'],['9447130','Seattle','America/Los_Angeles'],['9455920','Anchorage','America/Anchorage'],['1612340','Honolulu','Pacific/Honolulu'],['8729840','Pensacola','America/Chicago']];
const out=P.map(([id,name,zone])=>{const j=f=>JSON.parse(fs.readFileSync(D+f+'.json'));
 const h=j('h'+id).HarmonicConstituents.map(c=>[c.name.replace('RHO1','RHO').replace('SSa','SSA'),c.amplitude,c.phase_GMT]).filter(c=>c[1]&&Sea.KNOWN.has(c[0])).sort((a,b)=>b[1]-a[1]).slice(0,12);
 const d=Object.fromEntries(j('d'+id).datums.map(x=>[x.name,x.value]));let s=0,n=0;
 for(const i of[1,2])for(const p of j(`p${id}-${i}`).predictions){s+=(Sea.height(h,Date.parse(p.t.replace(' ','T')+':00Z'))-p.v)**2;n++}
 return{id,name,zone,msl:+(d.MSL-d.MLLW).toFixed(3),error:Math.round(100*Math.sqrt(s/n)),h}});
fs.writeFileSync(__dirname+'/ports.js','// NOAA CO-OPS harmonic constants, twelve largest per station: [name, metres, Greenwich phase lag]. msl is mean sea level above MLLW. error is the rms gap from NOAA predictions, cm.\nglobalThis.PORTS = [\n'+out.map(o=>'  '+JSON.stringify(o)).join(',\n')+'\n];\n');
console.log([...new Set(out.flatMap(o=>o.h.map(c=>c[0])))].join(' '),out.map(o=>[o.name,o.msl,o.error].join()).join(' | '));
