const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const S=require('../FrontEnd/js/signals');
const x={symbol:'TEST',date:'2025-05-15',price:5,shortDate:'2025-04-30',
 shortPct:20,cover:5,rvol:3,floatM:25,socialPct:300,calls:3,catalyst:1,
 insider:1,borrow:20,breakout:1,dilution:1};

test('weight limits, missing values, risk flags and stale reports',()=>{
  assert.equal(S.score(x).points,100);
  assert.deepEqual(S.score(x).risks,['dilution']);
  assert.equal(S.score({...x,shortDate:'2025-04-01'}).points,70);
  assert.equal(S.score({rvol:1,breakout:0}).coverage,20);
  assert.equal(S.score({floatM:50}).points,0);
});
test('reject bad data before saving',()=>{
  const header='symbol,date,price\n';
  for(const line of ['=A,2020-01-01,10','ABC,2020-02-30,10','A,2025-01-01,-8','A,2025-01-01,1\nA,2025-01-01,2'])
    assert.throws(()=>S.csv(header+line));
  assert.throws(()=>S.validate({...x,shortDate:null}));
  assert.equal(S.csv(header+'ABC,2020-02-20,10')[0].price,10);
});
test('only preceding 20 bars contribute to relative volume and resistance',()=>{
  const bars=Array.from({length:21},(_,i)=>({date:'2025-01-'+String(i+1).padStart(2,'0'),close:i===20?11:9,high:10,volume:i===20?600:100}));
  const rows=S.fromHistory('TEST',bars.reverse());
  assert.equal(rows[19].rvol,null);
  assert.equal(rows[20].rvol,6);
  assert.equal(rows[20].breakout,1);
});
test('FINRA report only after release, uses float, excludes sentinel',()=>{
  const f=[{symbolCode:'TEST',currentShortPositionQuantity:5000000,settlementDate:'2025-04-30',daysToCoverQuantity:999.99}];
  const [before,after]=S.enrichShort([{...x,shortPct:null,date:'2025-05-03'},x],f,'2025-05-09');
  assert.equal(before.shortPct,null);assert.equal(after.shortPct,20);assert.equal(after.cover,null);
  assert.equal(S.enrichShort([{...x,floatM:null}],f,'2025-05-09')[0].shortPct,null);
});
test('outcomes include losing observations and leave future returns pending',()=>{
  const log=S.outcomes([S.score(x),S.score({...x,date:'2025-05-16',price:4})],80);
  assert.equal(log.length,2);assert.equal(Math.round(log[0].returns[0]),-20);
  assert.equal(log[1].returns[0],null);
});
test('load page scripts, watch a ticker, import and filter, and inspect outcomes',()=>{
  const read=file=>fs.readFileSync(path.join(__dirname,'../FrontEnd',file),'utf8');
  const nodes={};
  for(const [,id] of read('pages/scanner.html').matchAll(/ id="(.*?)"/g))
    nodes[id]={value:'',classList:{toggle(){}}};
  const context=vm.createContext({innerWidth:1400,document:{getElementById:id=>nodes[id]},localStorage:{getItem:()=>null,setItem(){}}});
  const run=s=>vm.runInContext(s,context);
  run(read('js/signals.js'));run(read('js/scanner.js'));
  assert.match(nodes.grid.innerHTML,/QZRA/);
  nodes.grid.onclick({target:{dataset:{star:'QZRA'}}});nodes.watch.onclick();
  assert.equal(nodes.count.textContent,'1 results');
  run('merge(['+JSON.stringify(x)+'],true)');
  assert.match(nodes.grid.innerHTML,/TEST/);
  assert.doesNotMatch(nodes.grid.innerHTML,/QZRA/);
  nodes.risk.checked=true;nodes.risk.oninput();assert.equal(nodes.count.textContent,'0 results');
  nodes.risk.checked=false;nodes.log.onclick();assert.match(nodes.grid.innerHTML,/30 bars/);
});

test('100 concurrent clicks share a pair of calls, and restarting preserves the cap', async t=>{
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'ms-budget-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  let date='2026-01-15', calls=0;
  const start=()=>require('./daily-guard')(dir,()=>date,async()=>{});
  const guard=start();
  const load=async check=>{calls++;await Promise.resolve();check();calls++;return 'ok'};
  await Promise.all(Array.from({length:100},()=>guard('ABC',date,load)));
  assert.equal(calls,2);
  assert.throws(()=>start()('ABC',date,load),{status:429});
  await Promise.all(['D','E','F','G'].map(s=>guard(s,date,load)));
  assert.equal(calls,10);
  assert.throws(()=>guard('H',date,load),{status:429});
  date='2026-01-16';
  await guard('ABC',date,load);
  assert.equal(calls,12);
});
test('failures consume a slot, corrupt ledgers fail closed and midnight stops a pair',async t=>{
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'ms-budget-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  let date='2026-01-15';
  const guard=require('./daily-guard')(dir,()=>date,async()=>{});
  await assert.rejects(guard('A',date,async()=>{throw Error('offline')}));
  assert.throws(()=>guard('A',date,async()=>{}),{status:429});
  await assert.rejects(guard('B',date,async check=>{date='2026-01-16';check()}),/window ended/);
  fs.writeFileSync(path.join(dir,'refresh-budget.json'),'{');
  assert.throws(()=>guard('C',date,async()=>{}));
});
