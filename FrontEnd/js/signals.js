// Shared by the browser and Node tests. Unknown is distinct from below threshold.
const Signals = (() => {
  const rules = [
    ['shortPct','Short interest',20,20,'% of float'],
    ['cover','Days to cover',5,10,'days'],
    ['rvol','Relative volume',3,15,'× average'],
    ['floatM','Small float',50,10,'M shares'],
    ['socialPct','Mention growth',300,10,'%'],
    ['calls','Call activity',3,10,'× average'],
    ['catalyst','Verified catalyst',1,10,''],
    ['insider','Insider purchases',1,5,''],
    ['borrow','Borrow cost',20,5,'% APR'],
    ['breakout','20-day breakout',1,5,'']
  ];
  const flags=['catalyst','insider','breakout','dilution','distress','split'];
  const columns=['symbol','date','price',...rules.map(r=>r[0]),'dilution','distress','split','shortDate'];
  function dateOK(d){
    return /^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(Date.parse(d)) &&
      new Date(d).toISOString().slice(0,10)===d && d<=new Date().toISOString().slice(0,10);
  }
  function validate(x){
    if(!/^[A-Z][A-Z0-9.-]{0,9}$/.test(x.symbol||'')||!dateOK(x.date))throw Error('Invalid ticker or date');
    for(const k of columns.slice(2,-1)){
      let v=x[k];
      if(v==null||v===''){x[k]=null;continue}
      if(!/^-?\d+(\.\d+)?$/.test(String(v))||!Number.isFinite(+v)||+v<(k==='socialPct'?-100:0)||
        (flags.includes(k)&&![0,1].includes(+v))||(k==='floatM'&&+v===0))throw Error('Invalid '+k);
      x[k]=+v;
    }
    if(!(x.price>0))throw Error('Positive price required');
    if(x.shortDate&&(!dateOK(x.shortDate)||x.shortDate>x.date))throw Error('Check shortDate');
    if((x.shortPct!=null||x.cover!=null)&&!x.shortDate)throw Error('Short data needs shortDate');
    return x;
  }
  function csv(s){
    const [head,...lines]=s.replace(/^\uFEFF/,'').trim().split(/\r?\n/);
    const keys=head.split(',').map(k=>k.trim());
    if(new Set(keys).size!==keys.length||keys.some(k=>!columns.includes(k))||!lines.length)throw Error('Use the template columns and at least one row');
    const seen=new Set();
    return lines.map((line,i)=>{
      try{
        const vals=line.split(',').map(v=>v.trim());
        if(vals.length!==keys.length)throw Error('Column count mismatch');
        const x=validate(Object.fromEntries(keys.map((k,j)=>[k,vals[j]])));
        const id=x.symbol+x.date;
        if(seen.has(id))throw Error('Duplicate symbol/date');
        seen.add(id);return x;
      }catch(e){throw Error('Line '+(i+2)+': '+e.message)}
    });
  }
  function score(x){
    const stale=x.shortDate&&(Date.parse(x.date)-Date.parse(x.shortDate))>30*86400000;
    const factors=rules.map(([key,label,limit,weight,unit])=>{
      const value=stale&&['shortPct','cover'].includes(key)?null:x[key];
      const hit=value!=null&&(key==='floatM'?value<limit:value>=limit);
      return {key,label,limit,weight,unit,value,hit};
    });
    const sum=fn=>factors.reduce((n,f)=>n+(fn(f)?f.weight:0),0);
    const risks=['dilution','distress','split'].filter(k=>x[k]===1);
    return {...x,stale,factors,points:sum(f=>f.hit),coverage:sum(f=>f.value!=null),risks};
  }
  function fromHistory(symbol,bars){
    if(!Array.isArray(bars)||!bars.length)throw Error('Missing history');
    const sorted=[...bars].sort((a,b)=>a.date.localeCompare(b.date));
    return sorted.map((b,i)=>{
      const prior=sorted.slice(Math.max(0,i-20),i);
      const row={symbol,date:b.date,price:b.close};
      if(i>=20){
        const total=prior.reduce((n,p)=>n+p.volume,0);
        if(prior.every(p=>Number.isFinite(p.volume)&&p.volume>=0)&&total>0&&Number.isFinite(b.volume))row.rvol=b.volume*20/total;
        if(prior.every(p=>Number.isFinite(p.high)&&p.high>0))row.breakout=+(b.close>Math.max(...prior.map(p=>p.high)));
      }
      return validate(row);
    });
  }
  function outcomes(rows,cut){
    return rows.flatMap((x,i)=>{
      if(x.points<cut||!x.coverage)return [];
      return [{...x,returns:[1,3,7,14,30].map(n=>{
        const end=rows[i+n];
        if(!end||Date.parse(end.date)-Date.parse(x.date)>(n*2+4)*86400000)return null;
        return (end.price/x.price-1)*100;
      })}];
    });
  }
  return {csv,score,columns,fromHistory,outcomes,validate};
})();
if(typeof module!=='undefined')module.exports=Signals;
// Use one settlement cycle per file. Do not assign a report before it was published.
function enrichShort(rows,report,published){
  if(!Array.isArray(report)||!report.length||new Set(report.map(r=>r.settlementDate)).size!==1)
    throw Error('Choose a FINRA JSON array for one settlement date');
  const byTicker=new Map(report.map(r=>[r.symbolCode,r]));
  const settlement=report[0].settlementDate;
  Signals.validate({symbol:'TEST',price:1,date:published,shortDate:settlement});
  if(!settlement||published<=settlement)throw Error('Use the publication date after settlement');
  let matched=0;
  const result=rows.map(row=>{
    const f=byTicker.get(row.symbol);
    if(!f||row.date<published||row.shortDate>settlement||Date.parse(row.date)-Date.parse(settlement)>30*86400000)return row;
    if(!Number.isFinite(f.currentShortPositionQuantity)||f.currentShortPositionQuantity<0)throw Error('Check FINRA share counts');
    matched++;
    return Signals.validate({...row,shortDate:settlement,
      shortPct:row.floatM?Number((f.currentShortPositionQuantity/(row.floatM*10000)).toFixed(6)):null,
      cover:f.daysToCoverQuantity===999.99?null:f.daysToCoverQuantity});
  });
  if(!matched)throw Error('No matching tickers with prices in the publication window');
  return result;
}
if(typeof module!=='undefined')module.exports.enrichShort=enrichShort;
