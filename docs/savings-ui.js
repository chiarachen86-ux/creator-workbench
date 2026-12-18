'use strict';
function renderSavingsBoard(root,model,today){
 const s=CreatorSavings.summary(model.plans,today),box=el('div','','savings-board');root.append(box);
 const money=c=>c===null?'待确认':(c/100).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2})+' 元';
 const intro=el('p','这笔钱放在专属银行卡，和日常开支分开看。本金不算收益；在聊天中告诉我每期收益，我来更新和分析。','muted');box.append(el('h3','36期存款看板'),intro);
 const stats=el('div','','savings-stats');box.append(stats);
 function card(parent,label,value,note){const a=el('article');a.append(el('small',label),el('strong',value));if(note)a.append(el('small',note));parent.append(a);return a;}
 card(stats,'当前登记',s.active.length+' 期','另有历史记录 '+s.history.length+' 条');card(stats,'36期登记本金',money(s.principal),'登记金额合计，不代表银行卡实时余额'+(s.principalMissing?'；'+s.principalMissing+' 期金额待确认':''));card(stats,'已确认到账收益',money(s.paid),'只统计填写了实际收益和到账日的记录');
 const horizons=el('div','','savings-horizons');box.append(horizons);
 for(const [title,f] of [['未来12个月',s.first],['一年后，再往后12个月',s.second]]){
  const a=card(horizons,title,money(f.confirmed),'按已确认日期预计的利息');a.append(el('p',f.from+' 之后至 '+f.to));
  a.append(el('p','原表排期参考：'+money(f.tentative),'savings-tentative'));
  a.append(el('small','折合月均：'+money(f.confirmed===null?null:Math.round(f.confirmed/12))+'；原表参考月均：'+money(f.tentative===null?null:Math.round(f.tentative/12))));
 }
 box.append(el('p','目前 '+s.unverifiedDates+' 期仅有原表日期，'+s.missingForecast+' 期缺少日期或预期收益；'+s.undatedActual+' 条实际收益尚缺到账日。暂估部分单列，缺少的部分不按 0 计算。','savings-note'));
 const outlook=el('details');outlook.append(el('summary','逐月预计收益 · 未来24个月'));box.append(outlook);
 const scroll=el('div','','table-scroll'),table=el('table','','data-table'),thead=el('thead'),tr=el('tr');for(const t of ['阶段','预计到账区间（起日不含）','按确认日期预计利息','原表日期暂估利息'])tr.append(el('th',t));thead.append(tr);table.append(thead);const tbody=el('tbody');table.append(tbody);scroll.append(table);outlook.append(scroll);
 for(const m of s.months){const r=el('tr');for(const t of [m.index<=12?'未来第 '+m.index+' 月':'一年后第 '+(m.index-12)+' 月',m.from+' — '+m.to,money(m.confirmed),money(m.tentative)])r.append(el('td',t));tbody.append(r);}
 const list=el('section','','savings-periods');list.append(el('h3','每期详情'));box.append(list);
 function product(parent,r){
  const d=el('details'),label=(r.closed?'历史记录':'第 '+r.period+' 期')+' · '+r.p.title+' · '+money(r.amount);d.append(el('summary',label));parent.append(d);const g=el('dl','','savings-fields');d.append(g);
  const entries=[['登记本金',money(r.amount)],['购入日期',r.bought||'待确认'],['合同到期日',CreatorSavings.day(r.p.due)||'待确认'],['计划取出日',CreatorSavings.day(r.p.plan)||'待确认'],['原表日期',CreatorSavings.day(r.p.original)?r.p.original+'（性质待核）':'未提供'],['预期利息（整期）',money(r.expected)],['实际收益',money(r.actual)],['实际到账日',r.received||'待确认'],['实际收益率',r.returnPct===null?'待确认':r.returnPct.toFixed(2)+'%'],['实际收益折算年化',r.annualPct===null?'待确认':r.annualPct.toFixed(2)+'%']];
  for(const [k,v] of entries){const row=el('div');row.append(el('dt',k),el('dd',v));g.append(row);}
  if(r.expected!==null&&r.actual!==null)d.append(el('p','实际收益较预期 '+money(r.actual-r.expected)+'。','muted'));
  if(r.actual===null)d.append(el('p','本期实际收益尚未记录，到账后再对照预期分析。','muted'));
  if(r.actual!==null&&!r.received)d.append(el('p','已记录收益金额，到账日待确认；暂不计入已到账合计。','muted'));
  if(r.p.notes)d.append(el('p',r.p.notes,'content-note'));
 }
 for(const r of s.active)product(list,r);
 if(s.history.length){const past=el('details');past.append(el('summary','历史到期记录 · '+s.history.length+' 条'));box.append(past);for(const r of s.history)product(past,r);}
 const rule=el('details');rule.append(el('summary','计算说明'),el('p','期次按现有未结束记录的登记顺序展示，不代表新增存款。两个12个月区间首日不含、末日包含；预期利息按计划取出日、合同到期日、原表日期的顺序排期，原表日期单独暂估。月均只是该区间利息除以12，不代表每月一定到账。'),el('p','本金、到期收回的本金和再次续存不算被动收益。没有假设未来新增本金、续存利率或复利；缺数据不补零，预估仅覆盖目前已登记的安排。实际收益折算年化采用实际到账日减购入日，按365天简单折算。'));box.append(rule);
}
