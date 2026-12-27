'use strict';
const $=id=>document.getElementById(id);
const key='marketscope.scanner.v1';
const fmt=(n,s='')=>n==null?'—':Number(n.toFixed(2))+s;
const price=n=>'$'+n.toFixed(2);
function demo(){
  const profiles=[
    ['QZRA',38,7,5.4,23,460,4,1,0,34,1,0,0,0],
    ['VEXQ',25,6,3.8,41,120,2,1,1,12,1,1,0,0],
    ['KLYX',18,9,4.2,11,334,4,0,0,24,1,0,0,0],
    ['NDVX',32,3,1.9,34,57,1,1,0,29,0,0,1,0],
    ['ARQTZ',12,1,3.4,92,347,4,0,1,11,1,0,0,0],
    ['TXVR',14,2,2.8,51,48,2,1,0,3,1,0,0,1],
    ['WQLN',7,1,1.3,193,-14,1,0,0,1,0,0,0,0]
  ];
  return profiles.flatMap(([symbol,...a],i)=>Array.from({length:42},(_,j)=>{
    const date=new Date(Date.UTC(2025,1,3+j+2*Math.floor(j/5))).toISOString().slice(0,10);
    const vals=[symbol,date,+(8+i*4+Math.sin(j*.24+i)*2).toFixed(2),...a,date];
    const row=Object.fromEntries(Signals.columns.map((k,n)=>[k,vals[n]]));
    if(j!==41&&j%11!==0){row.rvol=1;row.socialPct=12;row.calls=1;row.breakout=0;row.catalyst=0}
    return row;
  }));
}
const examples=demo();
let state={rows:[],demo:true,stars:[],favorites:[],cut:60};
try{Object.assign(state,JSON.parse(localStorage.getItem(key)||'{}'));state.rows.forEach(Signals.validate)}
catch{state.rows=[];state.demo=true;$('notice').textContent='Local storage unavailable or invalid. Check your backup.'}
let tab='scan',selected='',visible=[];
$('cut').value=state.cut;
function save(){
  try{localStorage.setItem(key,JSON.stringify(state))}
  catch{$('notice').textContent='Storage unavailable or full. Export your data before closing.'}
}
function render(){
  const groups=new Map(),stars=state.demo?state.stars:state.favorites;
  for(const x of state.demo?examples:state.rows){
    if(!groups.has(x.symbol))groups.set(x.symbol,[]);
    groups.get(x.symbol).push(Signals.score(x));
  }
  const histories=[...groups.values()].map(xs=>xs.sort((a,b)=>a.date.localeCompare(b.date)));
  const latest=histories.map(xs=>xs.at(-1));
  const sortKey=$('sort').value;
  const value=x=>x.stale&&sortKey==='shortPct'?-Infinity:x[sortKey]??-Infinity;
  const journal=tab==='log';
  const alert=x=>x.points>=state.cut;
  visible=(journal?histories.flatMap(xs=>Signals.outcomes(xs,state.cut)):latest).filter(x=>
    (tab!=='watch'||stars.includes(x.symbol))&&x.symbol.includes($('search').value.trim().toUpperCase())&&
    (!$('risk').checked||!x.risks.length)&&(!$('hits').checked||alert(x)))
    .sort((a,b)=>journal?b.date.localeCompare(a.date):value(b)-value(a)||a.symbol.localeCompare(b.symbol));
  for(const id of ['scan','watch','log'])$(id).classList.toggle('active',tab===id);
  $('title').textContent={scan:'Opportunity scanner',watch:'Watchlist',log:'Alert outcomes'}[tab];
  $('source').textContent=state.demo?'Simulated data  /  Fictional examples':'Local research  /  Latest available per ticker';
  $('metrics').innerHTML=[['Symbols',latest.length],['Alerts ≥ '+state.cut,latest.filter(alert).length],
    ['Watching',stars.length],['Risk flags',latest.filter(x=>x.risks.length).length]]
    .map(([label,n])=>'<article><span class="kicker">'+label+'</span><b>'+n+'</b></article>').join('');
  $('count').textContent=visible.length+' results';
  $('sort').disabled=$('hits').disabled=journal;
  $('content').classList.toggle('full',journal||!visible.length);
  $('detail').hidden=journal||!visible.length;
  $('export').disabled=!visible.length;
  if(!visible.length){
    $('grid').innerHTML='<div class="empty">No matches. Check filters, star a ticker or open Data sources to add snapshots.</div>';
    return;
  }
  const current=visible.find(x=>x.symbol===selected)||visible[0];
  selected=current.symbol;
  const heads=journal?['Ticker','Signal date','Score','1 bar','3 bars','7 bars','14 bars','30 bars']:
    ['Ticker','Price','Short %','Rel. vol','Mentions','Score','As of'];
  $('grid').innerHTML=(journal?'<p class="empty">Every qualifying snapshot at the current threshold. Returns use subsequent available closing observations. Gaps and pending results show a dash. No trading costs.</p>':'')+
    '<table><thead><tr>'+heads.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+
    visible.map(x=>{
      const star=stars.includes(x.symbol);
      const cells=journal?[x.symbol,x.date,x.points,...x.returns.map(n=>fmt(n,'%'))]:
        ['<button class="plain star '+(star?'saved':'')+'" aria-label="Watch '+x.symbol+'" aria-pressed="'+star+'" data-star="'+x.symbol+'">'+(star?'★':'☆')+'</button>'+
        '<button class="plain" data-select="'+x.symbol+'">'+x.symbol+'</button>'+(x.risks.length?' <span class="warn">⚑</span>':''),
        price(x.price),fmt(x.stale?null:x.shortPct,'%'),fmt(x.rvol,'×'),fmt(x.socialPct,'%'),
        '<span class="track"><i style="width:'+x.points+'%"></i></span><b class="'+(alert(x)?'yes':'')+'">'+x.points+'</b>',x.date];
      return '<tr class="'+(!journal&&current===x?'selected':'')+'">'+cells.map(v=>'<td>'+v+'</td>').join('')+'</tr>';
    }).join('')+'</tbody></table>';
  if(journal)return;
  const x=current;
  $('detail').innerHTML='<div class="bar"><h2>'+x.symbol+'</h2><strong class="yes">'+x.points+' / 100</strong></div>'+
    '<p>'+x.coverage+' of 100 points assessable · '+x.date+'</p>'+
    (x.shortDate?'<p>Short data '+x.shortDate+(x.stale?' · stale, excluded':'')+'</p>':'')+
    '<p class="warn">'+(x.risks.length?'Review '+x.risks.join(', '):'')+
    (['dilution','distress','split'].some(k=>x[k]==null)?' · Risk checks incomplete':'')+'</p>'+
    x.factors.map(f=>'<div class="factor"><div>'+f.label+'<small>'+
      (f.unit?(f.key==='floatM'?'&lt; ':'≥ ')+f.limit+' '+f.unit:'Confirmed')+' · '+f.weight+' pts</small></div><b class="'+(f.hit?'yes':'')+'">'+
      (f.value==null?'—':f.unit?fmt(f.value):f.hit?'Yes':'No')+'</b></div>').join('')+
    (state.demo?'':'<a href="research.html?symbol='+x.symbol+'">Research '+x.symbol+' ↗</a>');
}

function change(id){
  tab=id;selected='';$('search').value='';save();render();
}
for(const id of ['scan','watch','log'])$(id).onclick=()=>change(id);
for(const id of ['search','risk','hits','sort'])$(id).oninput=render;
$('cut').onchange=()=>{
  state.cut=Math.min(100,Math.max(1,Math.round(+$('cut').value||60)));
  $('cut').value=state.cut;save();render();
};
$('grid').onclick=e=>{
  const {star,select}=e.target.dataset;
  if(star){
    const stars=state.demo?state.stars:state.favorites;
    if(stars.includes(star))stars.splice(stars.indexOf(star),1);else stars.push(star);
    save();
  }else if(select)selected=select;else return;
  render();
  if(select&&innerWidth<=1100)$('detail').scrollIntoView();
};
$('data').onclick=()=>{$('panel').open=!$('panel').open};
for(const id of ['sample','mine'])$(id).onclick=()=>{state.demo=id==='sample';change('scan')};
$('clear').onclick=()=>{
  if(confirm('Remove all imported snapshots and saved real tickers from this browser?')){
    state.rows=[];state.favorites=[];state.demo=false;change('scan');
  }
};
function merge(rows,manual){
  const map=new Map(state.rows.map(x=>[x.symbol+x.date,x]));
  for(const x of rows){
    const id=x.symbol+x.date,prior=map.get(id)||{};
    if(manual && x.shortDate && prior.shortDate && x.shortDate!==prior.shortDate){
      map.set(id,Signals.validate({...prior,shortPct:null,cover:null,...Object.fromEntries(Object.entries(x).filter(([,v])=>v!=null&&v!==''))}));
      continue;
    }
    const present=y=>Object.fromEntries(Object.entries(y).filter(([,v])=>v!=null&&v!==''));
    map.set(id,Signals.validate(manual?{...prior,...present(x)}:{...x,...present(prior)}));
  }
  state.rows=[...map.values()];state.demo=false;change('scan');
}
for(const id of ['upload','shortFile'])$(id).onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  try{
    if(file.size>16000000)throw Error('File exceeds 16 MB');
    const raw=await file.text();
    $('notice').textContent='Loaded '+file.name;
    if(id==='upload')merge(Signals.csv(raw),true);
    else{
      state.rows=enrichShort(state.rows,JSON.parse(raw),$('pub').value);
      state.demo=false;change('scan');
    }
  }catch(err){$('notice').textContent=err.message}
  finally{e.target.value=''}
};
$('feed').onsubmit=async e=>{
  e.preventDefault();
  const symbols=[...new Set($('tickers').value.toUpperCase().trim().split(/[\s,]+/))];
  if(symbols.length>5||symbols.some(s=>!/^[A-Z][A-Z0-9.-]{0,9}$/.test(s))){
    $('notice').textContent='Enter 1–5 valid tickers';return;
  }
  const base=location.protocol==='file:'?'http://localhost:3000':'';
  const report=[];
  e.submitter.disabled=true;
  try{
    for(const symbol of symbols){
      $('notice').textContent='Loading '+symbol+'…';
      try{
        const res=await fetch(base+'/api/research/'+symbol,{signal:AbortSignal.timeout(30000)});
        const data=await res.json();
        if(!res.ok)throw Error(data.error||'Request failed');
        merge(Signals.fromHistory(symbol,data.history),false);
        report.push(symbol+' loaded');
      }catch(err){report.push(symbol+' · '+err.message)}
    }
  }finally{e.submitter.disabled=false;$('notice').textContent=report.join(' | ')}
};
$('export').onclick=()=>{
  const journal=tab==='log';
  const columns=journal?['symbol','date','points','return1','return3','return7','return14','return30']:Signals.columns;
  const lines=visible.map(x=>journal?[x.symbol,x.date,x.points,...x.returns]:columns.map(k=>x[k]));
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([[columns,...lines].map(row=>row.join(',')).join('\n')],{type:'text/csv'}));
  a.download=(state.demo?'demo-':'')+(journal?'outcomes':'snapshots')+'.csv';a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
render();
