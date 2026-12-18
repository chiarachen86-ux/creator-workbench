(function(root){
 'use strict';
 const number=v=>v!=null&&String(v).trim()!==''&&Number.isFinite(Number(v))?Number(v):null;
 const cents=v=>{const n=number(v);return n===null?null:Math.round(n*100);};
 function day(v){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return '';const d=new Date(v+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===v?v:'';}
 function monthAfter(value,n){const d=new Date(value+'T00:00:00Z'),wanted=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+n);const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();d.setUTCDate(Math.min(wanted,last));return d.toISOString().slice(0,10);}
 function cycleLength(p){
  const supplied=number(p.cycleDays)??number(p.sourceCycleDays);
  if(supplied!==null)return supplied>0?supplied:null;
  const start=day(p.bought),end=day(p.plan)||day(p.due)||day(p.original),days=start&&end?(Date.parse(end)-Date.parse(start))/86400000:0;
  return days>0?days:null;
 }
 function calculateActualRate(p,actual=p.actual){
  const amount=cents(p.amount),gain=cents(actual),cycle=cycleLength(p);
  return amount>0&&gain!==null&&cycle?gain/amount*365/cycle*100:null;
 }
 function actualRate(p){const manual=number(p.actualRate);return p.actualRateMode!=='auto'&&manual!==null?manual:calculateActualRate(p);}
 function summary(plans,asOf){
  if(!day(asOf))throw Error('统计日期无效');
  const records=(plans||[]).map((p,index)=>{const amount=cents(p.amount),expected=cents(p.expected),actual=cents(p.actual),received=day(p.received),bought=day(p.bought),due=day(p.due),planned=day(p.plan),original=day(p.original);const closed=p.kind==='已到期';const date=planned||due||original;
   const cycle=cycleLength(p),expectedRate=number(p.expectedRate??p.sourceExpectedRate);
   const days=received&&bought?Math.round((Date.parse(received)-Date.parse(bought))/86400000):0;
   return{p,index,closed,amount,expected,actual,received,bought,date,cycleDays:cycle>0?cycle:null,expectedAnnualPct:expectedRate!==null?expectedRate*100:amount>0&&expected!==null&&cycle>0?expected/amount*365/cycle*100:null,actualPct:actualRate(p),dateSource:planned?'plan':due?'due':original?'original':'',returnPct:amount>0&&actual!==null?actual/amount*100:null,annualPct:amount>0&&actual!==null&&days>0&&received<=asOf?actual/amount*365/days*100:null};});
  let period=0;for(const r of records)if(!r.closed)r.period=++period;
  const active=records.filter(r=>!r.closed),history=records.filter(r=>r.closed);
  const sum=(rows,key)=>rows.reduce((a,r)=>a+(r[key]??0),0),known=(rows,key)=>rows.filter(r=>r[key]!==null);
  const scheduled=active.filter(r=>r.date&&r.expected!==null),confirmed=scheduled.filter(r=>r.dateSource!=='original'),tentative=scheduled.filter(r=>r.dateSource==='original');
  const forecast=(from,to)=>{const c=confirmed.filter(r=>r.date>from&&r.date<=to),t=tentative.filter(r=>r.date>from&&r.date<=to);return{from,to,confirmed:confirmed.length?sum(c,'expected'):null,tentative:tentative.length?sum(t,'expected'):null,confirmedCount:c.length,tentativeCount:t.length};};
  const year=monthAfter(asOf,12),nextYear=monthAfter(asOf,24),months=Array.from({length:24},(_,i)=>({...forecast(monthAfter(asOf,i),monthAfter(asOf,i+1)),index:i+1}));
  const paid=records.filter(r=>r.actual!==null&&r.received&&r.received<=asOf),undatedActual=records.filter(r=>r.actual!==null&&!r.received);
  return{asOf,year,nextYear,records,active,history,principal:known(active,'amount').length?sum(active,'amount'):null,principalMissing:active.filter(r=>r.amount===null).length,recordedActual:known(records,'actual').length?sum(records,'actual'):null,paid:paid.length?sum(paid,'actual'):null,undatedActual:undatedActual.length,missingForecast:active.filter(r=>!r.date||r.expected===null).length,unverifiedDates:active.filter(r=>r.dateSource==='original').length,first:forecast(asOf,year),second:forecast(year,nextYear),months};
 }
 function maturedIncome(plans,asOf,month=''){
  if(!day(asOf)||month&&!/^\d{4}-\d{2}$/.test(month))throw Error('统计日期或月份无效');
  const entries=(plans||[]).map(p=>({p,value:cents(p.actual),date:day(p.plan)||day(p.due)||day(p.original)}));
  const mature=entries.filter(r=>r.value!==null&&(r.date?r.date<=asOf:r.p.kind==='已到期'));
  const eligible=month?mature.filter(r=>r.date.slice(0,7)===month):mature;
  return{total:eligible.length?eligible.reduce((n,r)=>n+r.value,0):null,count:eligible.length,undated:mature.filter(r=>!r.date).length};
 }
 function same(a,b){if(a===b)return true;if(!a||!b||typeof a!=='object'||typeof b!=='object')return false;const x=Object.keys(a),y=Object.keys(b);return x.length===y.length&&x.every(k=>Object.hasOwn(b,k)&&same(a[k],b[k]));}
 function updateReturns(data,index,before,values){
  const plans=data.financeDesk?.plans;if(!plans||!same(plans[index],before))throw Error('本期记录已变化，请读取最新数据后再填写。');
  for(const key of ['actual','actualRate'])if(values[key]!==''&&number(values[key])===null)throw Error('收益和收益率请填写有效数字，未提供时留空。');
  const mode=values.rateMode||(values.actualRate===''?'auto':'manual');if(!['auto','manual'].includes(mode))throw Error('收益率口径无效。');
  const calculated=calculateActualRate(plans[index],values.actual),rate=mode==='auto'?(calculated===null?'':String(Math.round(calculated*1e8)/1e8)):values.actualRate;
  const next=plans.slice();next[index]={...plans[index],actual:values.actual,actualRate:rate,actualRateMode:mode};return{...data,financeDesk:{...data.financeDesk,plans:next}};
 }
 function applyUpdate(data,patch){
  const before=data.financeDesk?.plans;
  if(patch.kind!=='savings-update-1'||!Array.isArray(patch.beforePlans)||!Array.isArray(patch.afterPlans)||!same(before,patch.beforePlans))throw Error('36期记录与更新文件的基线不同，请先核对最新云端数据。');
  if(before.length!==patch.afterPlans.length)throw Error('本次更新不能增删期次。');
  const allowed=new Set(['title','kind','amount','bought','plan','due','original','expected','actual','currency','period','cycleDays','expectedRate','sourceCycleDays','sourceExpectedRate','sourceWorkbook','sourceSheet','sourceRow']);
  patch.afterPlans.forEach((p,i)=>{
   if(!p||typeof p.title!=='string'||!p.title.trim())throw Error('缺少产品名称。');
   for(const key of new Set([...Object.keys(before[i]),...Object.keys(p)]))if(!allowed.has(key)&&!same(before[i][key],p[key]))throw Error('本次更新包含36期数据之外的字段变化。');
   for(const key of ['amount','expected','actual','cycleDays','expectedRate'])if(p[key]!=null&&p[key]!==''&&number(p[key])===null)throw Error('金额或收益格式错误。');
   for(const key of ['bought','plan','due','original'])if(p[key]&&!day(p[key]))throw Error('日期格式错误。');
  });
  return{...data,financeDesk:{...data.financeDesk,plans:patch.afterPlans.map(p=>({...p}))}};
 }
 const api={summary,day,monthAfter,cycleLength,calculateActualRate,maturedIncome,updateReturns,applyUpdate};root.CreatorSavings=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
