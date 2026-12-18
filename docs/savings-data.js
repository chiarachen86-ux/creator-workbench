(function(root){
 'use strict';
 const number=v=>v!=null&&String(v).trim()!==''&&Number.isFinite(Number(v))?Number(v):null;
 const cents=v=>{const n=number(v);return n===null?null:Math.round(n*100);};
 function day(v){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return '';const d=new Date(v+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===v?v:'';}
 function monthAfter(value,n){const d=new Date(value+'T00:00:00Z'),wanted=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+n);const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();d.setUTCDate(Math.min(wanted,last));return d.toISOString().slice(0,10);}
 function summary(plans,asOf){
  if(!day(asOf))throw Error('统计日期无效');
  const records=(plans||[]).map((p,index)=>{const amount=cents(p.amount),expected=cents(p.expected),actual=cents(p.actual),received=day(p.received),bought=day(p.bought),due=day(p.due),planned=day(p.plan),original=day(p.original);const closed=p.kind==='已到期';const date=planned||due||original;
   const days=received&&bought?Math.round((Date.parse(received)-Date.parse(bought))/86400000):0;
   return{p,index,closed,amount,expected,actual,received,bought,date,dateSource:planned?'plan':due?'due':original?'original':'',returnPct:amount>0&&actual!==null?actual/amount*100:null,annualPct:amount>0&&actual!==null&&days>0&&received<=asOf?actual/amount*365/days*100:null};});
  let period=0;for(const r of records)if(!r.closed)r.period=++period;
  const active=records.filter(r=>!r.closed),history=records.filter(r=>r.closed);
  const sum=(rows,key)=>rows.reduce((a,r)=>a+(r[key]??0),0),known=(rows,key)=>rows.filter(r=>r[key]!==null);
  const scheduled=active.filter(r=>r.date&&r.expected!==null),confirmed=scheduled.filter(r=>r.dateSource!=='original'),tentative=scheduled.filter(r=>r.dateSource==='original');
  const forecast=(from,to)=>{const c=confirmed.filter(r=>r.date>from&&r.date<=to),t=tentative.filter(r=>r.date>from&&r.date<=to);return{from,to,confirmed:confirmed.length?sum(c,'expected'):null,tentative:tentative.length?sum(t,'expected'):null,confirmedCount:c.length,tentativeCount:t.length};};
  const year=monthAfter(asOf,12),nextYear=monthAfter(asOf,24),months=Array.from({length:24},(_,i)=>({...forecast(monthAfter(asOf,i),monthAfter(asOf,i+1)),index:i+1}));
  const paid=records.filter(r=>r.actual!==null&&r.received&&r.received<=asOf),undatedActual=records.filter(r=>r.actual!==null&&!r.received);
  return{asOf,year,nextYear,records,active,history,principal:known(active,'amount').length?sum(active,'amount'):null,principalMissing:active.filter(r=>r.amount===null).length,paid:paid.length?sum(paid,'actual'):null,undatedActual:undatedActual.length,missingForecast:active.filter(r=>!r.date||r.expected===null).length,unverifiedDates:active.filter(r=>r.dateSource==='original').length,first:forecast(asOf,year),second:forecast(year,nextYear),months};
 }
 const api={summary,day,monthAfter};root.CreatorSavings=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
