'use strict';
function withMaturityReminders(db,financeDesk){
 const plans=financeDesk.plans.filter(p=>p.maturityId)
 const ids=new Set((db.financeDesk?.plans||[]).map(p=>p.maturityId).filter(Boolean))
 if(!plans.length&&!ids.size)return {...db,financeDesk}
 const board=structuredClone(db.lifeBoard||{areas:{},months:{},weeks:{}})
 const weeks=board.weeks??={},old=new Map()
 for(const p of plans)ids.add(p.maturityId)
 for(const [key,rows] of Object.entries(weeks)){
  weeks[key]=rows.filter(t=>{
   if(!ids.has(t.maturityId))return true
   old.set(t.maturityId,t)
   return false
  })
 }
 for(const p of plans){
  if(p.kind==='已到期')continue
  const date=CreatorSavings.day(p.due)||CreatorSavings.day(p.plan)
  if(!date||date<=(p.bought||''))throw Error('请核对「'+p.title+'」的到期日或计划取出日，日期须晚于购入日。')
  const monday=new Date(date+'T00:00:00Z')
  monday.setUTCDate(monday.getUTCDate()-(monday.getUTCDay()+6)%7)
  const week=monday.toISOString().slice(0,10),prior=old.get(p.maturityId)
  const title='财富管理｜'+(p.kind==='定存'?'存款':'理财')+'到期 · '+p.title.trim()
  const task={maturityId:p.maturityId,area:'财富管理',title,date,deadline:'',alarm:false,sendToPhone:false,done:prior?.date===date&&!!prior.done}
  ;(weeks[week]??=[]).push(task)
 }
 return {...db,financeDesk,lifeBoard:board}
}
function renderMaturityReminders(root,db,today){
 const due=Object.values(db.lifeBoard?.weeks||{}).flat().filter(t=>t.maturityId&&!t.done&&t.date<=today).sort((a,b)=>a.date.localeCompare(b.date))
 if(!due.length)return
 const panel=el('section','','maturity-reminders')
 panel.append(el('h3','财富管理 · 到期提醒'))
 for(const t of due){
  const row=el('div','','lifeRow'),note=el('small')
  const done=action('标记完成',async()=>{
   if(dirty||cloudBusy||unsavedPayload){note.textContent='请先处理未保存的修改。';return}
   const board=structuredClone(data.lifeBoard)
   const task=Object.values(board.weeks).flat().find(x=>x.maturityId===t.maturityId&&x.date===t.date)
   if(!task)return
   task.done=true
   if(await saveCloud({...data,lifeBoard:board}))render()
   else note.textContent='尚未同步，请查看云端提示。'
  })
  done.dataset.dashboardAction='savings-return'
  row.append(el('b',(t.date===today?'今天':t.date)+' · 全天 · '+t.title.slice(5)),done,note)
  panel.append(row)
 }
 root.insertBefore(panel,root.children[1]||null)
}

function renderSavingsBoard(root,model,today){
 const s=CreatorSavings.summary(model.plans,today),box=el('div','','savings-board');root.append(box);
 const money=c=>c===null?'待确认':(c/100).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2})+' 元';
 const pct=v=>v===null?'待确认':v.toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2})+'%';
 box.append(el('h3','36期存款看板'));
 const stats=el('div','','savings-stats');box.append(stats);
 function card(parent,label,value,note){const a=el('article');a.append(el('small',label),el('strong',value));if(note)a.append(el('small',note));parent.append(a);return a;}
 card(stats,'36期登记本金',money(s.principal));const actualCard=card(stats,'实际收入',money(CreatorSavings.maturedIncome(model.plans,today).total));
 const f=s.first,value=f.confirmed===null&&f.tentative===null?null:(f.confirmed||0)+(f.tentative||0);
 const outlook=card(stats,'未来12个月预计收益',money(value));outlook.append(el('small','月均 '+money(value===null?null:Math.round(value/12))));
 const matured=el('section','','savings-matured');matured.append(el('h3','已到期收益'));const results=el('div');matured.append(results);box.append(matured);
 function drawMatured(){
  results.replaceChildren();const records=CreatorSavings.summary(data.financeDesk?.plans||model.plans,today).records.filter(r=>r.closed||r.date&&r.date<=today);
  if(!records.length){results.append(el('p','暂无已到期记录。','muted'));return;}
  const scroll=el('div','','table-scroll'),table=el('table','','data-table'),thead=el('thead'),head=el('tr');
  for(const title of ['产品名称','实际收益（元）','周期（天）','实际收益率'])head.append(el('th',title));thead.append(head);table.append(thead);const tbody=el('tbody');table.append(tbody);
  for(const r of records){
   const row=el('tr'),name=el('td'),link=action(r.p.title,()=>{let detail=box.querySelector('[data-savings-index="'+r.index+'"]');for(let node=detail;node&&node!==box;node=node.parentElement)if(node.tagName==='DETAILS')node.open=true;detail?.scrollIntoView({block:'nearest'});},'savings-product-link');name.append(link);row.append(name);
   for(const text of [r.actual===null?'—':(r.actual/100).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2}),r.cycleDays===null?'—':r.cycleDays.toLocaleString('zh-CN'),r.actualPct===null?'—':pct(r.actualPct)])row.append(el('td',text));tbody.append(row);
  }
  scroll.append(table);results.append(scroll);
 }
 drawMatured();
 if(s.missingForecast)box.append(el('p',s.missingForecast+' 期缺少计划取出日或预计收益，尚未计入估算。','savings-note'));
 const list=el('section','','savings-periods');list.append(el('h3','每期详情'));box.append(list);
 const past=el('details'),caption=el('summary'),notice=el('p','','muted')
 notice.setAttribute('role','status')
 past.append(caption);box.append(notice,past)
 function createPeriod(source){
  if(dirty||cloudBusy||unsavedPayload){alert('请先保存当前修改并处理未同步的内容。');return}
  const original=data,dlg=el('dialog'),form=el('form'),fields={},msg=el('p')
  const title=source?'复制为新一期':'新建存款'
  dlg.setAttribute('aria-label',title)
  dlg.style.cssText='width:min(500px,94vw);max-height:90dvh;overflow:auto;border:1px solid #c9dfd4;border-radius:16px;padding:20px;color:#153c32'
  form.style.cssText='display:grid;gap:10px'
  form.append(el('h3',title))
  if(source)form.append(el('small','请核对日期与金额。实际收益和到账信息不会复制。'))
  const p=source?.p||{},rate=p.expectedRate??p.sourceExpectedRate
  function field(key,label,type,value,required=false){
   const wrap=el('label',label),input=fields[key]=el(type==='select'?'select':'input')
   if(type==='select'){
    for(const v of ['定存','理财','高回报'])input.add(new Option(v,v))
   }else input.type=type
   input.required=required;input.name=key
   if(type==='number'){input.step=key==='expectedRate'?'any':'0.01';input.inputMode='decimal'}
   input.value=value??''
   input.style.cssText='width:100%;min-width:0;min-height:44px;font-size:16px;margin-top:4px'
   wrap.style.cssText='min-width:0;margin:0'
   wrap.append(input);form.append(wrap)
   return input
  }
  field('title','产品名称','text',p.title,true)
  field('kind','类别','select',['定存','理财','高回报'].includes(p.kind)?p.kind:'定存')
  field('amount','登记本金（元）','number',p.amount,true).min='0.01'
  field('bought','购入日期','date',p.bought||today,true)
  field('plan','计划取出日','date',source?.date,true)
  field('due','合同到期日（选填）','date','')
  form.append(el('small','自动创建全天到期提醒。未填合同到期日时使用计划取出日。'))
  field('expected','预计收益（元）','number',p.expected)
  field('expectedRate','预计年收益率（%）','number',rate==null||rate===''?'':Number((Number(rate)*100).toFixed(8)))
  field('notes','备注','text',p.notes)
  const submit=el('button','保存新一期','primary'),cancel=action('取消',()=>dlg.close()),buttons=el('div','','actions')
  submit.type='submit';cancel.type='button'
  msg.setAttribute('role','status')
  buttons.append(submit,cancel);form.append(msg,buttons)
  dlg.append(form);document.body.append(dlg)
  dlg.onclose=()=>dlg.remove()
  dlg.oncancel=e=>{if(submit.disabled)e.preventDefault()}
  form.onsubmit=async e=>{
   e.preventDefault()
   if(submit.disabled)return
   const item=Object.fromEntries(Object.entries(fields).map(([k,f])=>[k,f.value.trim()]))
   if(!item.title){msg.textContent='请填写产品名称';return}
   if(!CreatorSavings.day(item.bought)||!CreatorSavings.day(item.plan)||item.plan<=item.bought){msg.textContent='计划取出日需晚于购入日期';return}
   if(original!==data||dirty||unsavedPayload){msg.textContent='请先核对云端数据，避免覆盖其他修改。';return}
   if(item.expectedRate!=='')item.expectedRate=Number(item.expectedRate)/100
   const plans=data.financeDesk.plans
   if(plans.some(x=>x.title===item.title&&Number(x.amount)===Number(item.amount)&&x.bought===item.bought&&(x.plan||x.due||x.original)===item.plan)&&!confirm('已有同名、同金额和同日期的记录，仍要新增一笔吗？'))return
   submit.disabled=cancel.disabled=true
   try{
    item.maturityId=crypto.randomUUID()
    const next=withMaturityReminders(data,{...data.financeDesk,plans:[...plans,item]})
    if(!await saveCloud(next)){msg.textContent='未能同步，请保留填写内容并查看云端提示。';return}
    dlg.close();expanded.add(plans.length);render()
    root.querySelector('[data-savings-index="'+plans.length+'"]')?.scrollIntoView({block:'center'})
   }catch(error){msg.textContent=error.message}finally{submit.disabled=cancel.disabled=false}
  }
  dlg.showModal()
 }
 const heading=list.querySelector('h3'),add=action('＋ 新建',()=>createPeriod(),'primary')
 heading.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:8px'
 add.dataset.dashboardAction='savings-return';heading.append(add)
 const labels=new Map()
 function renumber(){
  let n=0
  for(const d of list.querySelectorAll(':scope > details'))labels.get(d)('第 '+(++n)+' 期')
  for(const d of past.querySelectorAll(':scope > details'))labels.get(d)('历史记录')
 }
 function place(d,r){
  const archived=r.closed||Boolean(r.date&&r.date<=today&&r.actual!==null)
  const target=archived?past:list
  if(d.parentElement===target)return
  const moved=!!d.parentElement
  const following=[...target.querySelectorAll(':scope > details')].find(node=>{
   const other=s.records[Number(node.dataset.savingsIndex)]
   if(!archived&&other.date!==r.date)return (other.date||'9999-99-99')>(r.date||'9999-99-99')
   return other.index>r.index
  })
  target.insertBefore(d,following||null)
  const count=past.children.length-1
  past.hidden=!count
  caption.textContent='历史到期记录 · '+count+' 条'
  if(moved){
   renumber()
   notice.textContent=r.p.title+(archived?' 已保存并移入历史到期记录。':' 已移回每期详情。')
   if(archived)past.open=true
   d.open=true
   d.scrollIntoView({block:'nearest'})
  }
 }
 past.hidden=true
 const expanded=window.savingsExpanded||(window.savingsExpanded=new Set());
 function product(r){
  const period=r.closed?'历史记录':'第 '+r.period+' 期',date=r.date||'日期待确认';
  const d=el('details');d.dataset.savingsIndex=String(r.index);d.open=expanded.has(r.index);d.ontoggle=()=>{if(d.open)expanded.add(r.index);else expanded.delete(r.index);};
  const name=el('summary'),number=el('b')
  name.append(number,document.createTextNode(' · '+date),el('span',' · '+r.p.title+' · '+money(r.amount),'period-line'))
  const copy=action('复制',e=>{e.preventDefault();e.stopPropagation();createPeriod(r)})
  copy.type='button';copy.dataset.dashboardAction='savings-return'
  copy.style.cssText='position:absolute;right:0;top:50%;transform:translateY(-50%);margin:0;color:#175845;padding:5px 12px;border:1px solid #abcbbd;border-radius:8px;background:white'
  name.style.cssText='position:relative;padding:10px 76px 10px 0;min-height:46px;cursor:pointer'
  name.append(copy)
  d.append(name);place(d,r);
  const g=el('dl','','savings-fields');d.append(g);
  // Read in order: investment and timing, then expected results, then actual results.
  for(const [k,v] of [['登记本金',money(r.amount)],['购入日期',r.bought||'待确认'],['计划取出日',date],['周期',r.cycleDays===null?'待确认':r.cycleDays.toLocaleString('zh-CN')+' 天'],['预计收益',money(r.expected)],['预计年收益率',pct(r.expectedAnnualPct)]]){const row=el('div');row.append(el('dt',k),el('dd',v));g.append(row);}
  const phase=!r.date?'排期待确认':r.date<=today?'已到计划取出日':r.date<=s.year?'计入未来12个月预计收益':r.date<=s.nextYear?'计入一年后的12个月预计收益':'计划取出月份：'+r.date.slice(0,7);
  d.append(el('p',phase,'savings-phase'));
  if(r.p.maturityId){
   const task=Object.values(data.lifeBoard?.weeks||{}).flat().find(t=>t.maturityId===r.p.maturityId)
   if(task)d.append(el('p','到期提醒 · '+task.date+' · '+(task.done?'已完成':'全天'),'muted'))
  }
  const editor=el('div','','savings-return-editor'),inputs=el('div','','savings-return-inputs'),values={};editor.append(inputs);d.append(editor);
  const message=el('span');let rateMode=r.p.actualRateMode==='auto'||r.p.actualRate==null||r.p.actualRate===''?'auto':'manual';
  const computedRate=()=>{const v=CreatorSavings.calculateActualRate(r.p,values.actual.value);return v===null?'':v.toFixed(2);};
  for(const [key,title,unit] of [['actual','实际收益','元'],['actualRate','实际收益率','%']]){
   const label=el('label',title+'（'+unit+'）'),input=el('input');input.type='number';input.step='any';input.value=key==='actualRate'&&rateMode==='auto'?(r.actualPct===null?'':r.actualPct.toFixed(2)):r.p[key]??'';input.placeholder='未提供可留空';input.dataset.dashboardInput='savings-return';input.setAttribute('aria-label',period+' '+title);input.oninput=()=>{if(key==='actualRate'){rateMode=input.value===''?'auto':'manual';if(rateMode==='auto')input.value=computedRate();}else if(rateMode==='auto')values.actualRate.value=computedRate();dirty=true;editor.dataset.unsaved='1';message.textContent='待保存';};label.append(input);inputs.append(label);values[key]=input;
  }
  const save=action('保存本期收益',async()=>{
   if(Object.values(values).some(i=>!i.reportValidity()))return;
   try{
    const next=CreatorSavings.updateReturns(data,r.index,r.p,{actual:values.actual.value,actualRate:values.actualRate.value,rateMode});
    if(await saveCloud(next)){r.p=next.financeDesk.plans[r.index];delete editor.dataset.unsaved;dirty=!!box.querySelector('.savings-return-editor[data-unsaved]');actualCard.querySelector('strong').textContent=money(CreatorSavings.maturedIncome(data.financeDesk.plans,today).total);message.textContent='已保存';r.actual=CreatorSavings.summary(data.financeDesk.plans,today).records[r.index].actual;place(d,r);drawMatured();comparison.textContent=values.actual.value!==''&&r.expected!==null?'实际收益较预计 '+money(Math.round(Number(values.actual.value)*100)-r.expected)+'。':'';}
    else message.textContent='尚未同步，请查看上方提示';
   }catch(error){message.textContent=error.message;}
  },'primary');save.dataset.dashboardAction='savings-return';save.setAttribute('aria-label',period+' 保存收益');
  const row=el('div','','savings-save-row');row.append(save,message);editor.append(row);
  const comparison=el('p',r.expected!==null&&r.actual!==null?'实际收益较预计 '+money(r.actual-r.expected)+'。':'','muted');d.append(comparison);
  labels.set(d,label=>{
   number.textContent=label
   copy.setAttribute('aria-label','复制'+label+' '+r.p.title)
   values.actual.setAttribute('aria-label',label+' 实际收益')
   values.actualRate.setAttribute('aria-label',label+' 实际收益率')
   save.setAttribute('aria-label',label+' 保存收益')
  })
  const copyText=action('复制文字',async()=>{
   const text=[number.textContent+' · '+r.p.title,...[...g.children].map(row=>row.firstChild.textContent+' '+row.lastChild.textContent),values.actual.value&&'实际收益 '+values.actual.value+' 元',values.actualRate.value&&'实际收益率 '+values.actualRate.value+'%',r.p.notes].filter(Boolean).join('\n')
   try{await navigator.clipboard.writeText(text);copyText.textContent='已复制文字';setTimeout(()=>copyText.textContent='复制文字',1800)}
   catch{const area=el('textarea');area.readOnly=true;area.value=text;area.dataset.dashboardInput='savings-return';area.setAttribute('aria-label','选中后复制');d.append(area);area.focus();area.select();area.onblur=()=>area.remove()}
  })
  copyText.dataset.dashboardAction='savings-return';row.append(copyText)
  if(r.p.notes)d.append(el('p',r.p.notes,'content-note'));
 }
 for(const r of s.records)product(r);
 renumber()

}
function renderSavingsImport(root){
 const area=el('details');area.append(el('summary','维护：合并36期更新'));root.append(area);
 const label=el('label','36期更新文件'),file=el('input');file.type='file';file.accept='.json';file.setAttribute('aria-label','36期更新文件');label.append(file);const message=el('p');area.append(label,message);let next=null;
 const save=action('保存36期更新',async()=>{if(!next)return;if(await saveCloud(CreatorSavings.applyUpdate(data,next)))render();});save.disabled=true;area.append(save);
 file.onchange=async()=>{try{const patch=JSON.parse(await file.files[0].text());const preview=CreatorSavings.applyUpdate(data,patch);next=patch;save.disabled=false;message.textContent='已核对 '+preview.financeDesk.plans.length+' 条记录；仅更新36期产品，其他云端数据保持。';}catch(error){next=null;save.disabled=true;message.textContent=error.message;}};
}
