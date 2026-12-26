const test=require('node:test'),A=require('node:assert');require('./engine.js');
const want={minimus:24,bobdoubles:120,grandsire:30,stedman:60,bobminor:60,cambridge:120,extent:720,triples:70,major:112};
for(const m of Ring.METHODS)test(m.name,()=>{
 const r=Ring.ring(m);A.equal(r.repeat,null);A.equal(r.rows.length,want[m.id]);
 A.equal(new Set(r.rows.map(String)).size,r.rows.length);A.deepEqual(r.rows.at(-1),Ring.rounds(m.n));
 let p=Ring.rounds(m.n);for(const row of r.rows){row.forEach((b,i)=>A.ok(Math.abs(p.indexOf(b)-i)<=1));p=row}
});
test('known lead ends',()=>{
 const le=(id,l)=>Ring.ring(Ring.METHODS.find(m=>m.id===id)).rows[l-1].join('');
 A.equal(le('minimus',8),'1342');A.equal(le('bobminor',12),'135264');A.equal(le('cambridge',24),'156342');A.equal(le('major',16),'13527486');A.equal(le('grandsire',10),'12534');A.equal(le('triples',14),'1253746')});
test('false method caught',()=>{A.ok(Ring.ring({n:6,notation:'x16x16'}).rows.length);const r=Ring.ring({n:4,notation:'x.x.14'});A.equal(r.repeat,null===r.repeat?null:r.repeat);A.ok(Ring.ring({n:6,notation:'x.16.16.x.12'}).repeat)});
test('bad notation',()=>{for(const[s,n]of[['9',6],['x',5],['13',6],['',6],['21',4],['1a',6]])A.throws(()=>Ring.ring({n,notation:s}),undefined,s)});
test('rank',()=>{A.equal(Ring.rank([1,2,3,4]),0);A.equal(Ring.rank([4,3,2,1]),23)});
