'use strict';
let reviewVisible=true;
const reviewFmt=v=>v==null?'待补录':Number(v).toLocaleString('zh-CN');
const reviewPct=v=>v==null?'—':(v*100).toFixed(2)+'%';
const reviewMoney=v=>v==null?'—':'¥'+Number(v).toFixed(2);
function reviewInput(form,label,type,value=''){
 const wrap=el('label',label),input=el(type==='textarea'?'textarea':'input');if(type!=='textarea')input.type=type;input.value=value??'';input.setAttribute('aria-label',label);if(type==='number'){input.min='0';input.step='1';}wrap.append(input);form.append(wrap);return input;
}
function renderPostReviews(root,rows){
 const section=el('section','','post-reviews');section.append(el('h3','帖子复盘'),el('p','同一稿件发布到多个平台后在一起对照。私信人数按每个平台内去重，广告效果单独统计；不同日期、平台口径和投放条件需要一起考虑。','muted'));root.append(section);
 const posts=[...new Map(rows.map(r=>[r.post.id,r.post])).values()],models=posts.map(p=>CreatorReview.review(data,p));
 if(!models.length){section.append(el('p','暂无符合筛选的帖子。'));return;}
 const accountGroups=new Map();for(const r of models){const key=[r.post.platform,r.post.account||'未分配账号'].join(' · ');if(!accountGroups.has(key))accountGroups.set(key,[]);accountGroups.get(key).push(r);}
 const overview=el('details');overview.append(el('summary','账号表现概览（'+accountGroups.size+' 个平台账号）'));
 for(const [name,items] of accountGroups){const known=items.filter(r=>r.values.dmPeople!==null);overview.append(el('p',name+'：'+items.length+' 篇；已填私信的帖子 '+known.length+' 篇；逐帖私信人数之和 '+(known.length?known.reduce((n,r)=>n+r.values.dmPeople,0):'—')+'。同一人跨帖子可能重复，不能当作账号独立人数。'));}section.append(overview);
 const groups=new Map();for(const r of models){const key=r.post.draft?'draft:'+r.post.draft:'post:'+r.post.id;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r);}
 for(const items of groups.values()){
  const group=el('article');group.className='review-group';const draft=data.drafts.find(d=>d.id===items[0].post.draft);group.append(el('h3',draft?.title||items[0].post.title));
  if(items.length>1)group.append(el('p','同一稿件的 '+items.length+' 条平台发布记录。以下为累计表现，发文日期可能不同。','muted'));
  for(const r of items){
   const card=el('details');card.className='review-card';card.dataset.postId=r.post.id;const summary=el('summary',[r.post.platform,r.post.account||'未分配账号','浏览 '+reviewFmt(r.values.views),'私信 '+reviewFmt(r.values.dmPeople)+' 人'].join(' · '));card.append(summary);
   card.append(el('p',r.post.title+'；发布 '+(r.post.date||'未填')+'；最新统计 '+(r.latest?.date||'未录入')));
   const counts=el('div','','review-stats');for(const [k,label] of [['views','浏览/播放'],['likes','点赞'],['comments','评论'],['saves','收藏'],['shares','分享'],['dmPeople','帖子归因私信人数'],['paidDmPeople','其中广告归因私信人数'],['leads','留资人数'],['appointments','约看/预约人数'],['buyers','成交人数']])counts.append(el('p',label+'：'+reviewFmt(r.values[k])+(r.dates[k]?'（'+r.dates[k]+'）':'')));card.append(counts);if(r.changes.views)card.append(el('p','相较 '+r.changes.views.from+' 的累计浏览变化：'+(r.changes.views.value>=0?'+':'')+reviewFmt(r.changes.views.value)+'；这是两次快照之差，不等同于广告增量。','muted'));
   card.append(el('p','浏览→私信 '+reviewPct(r.rates.dm)+'；私信→留资 '+reviewPct(r.rates.lead)+'；私信→成交 '+reviewPct(r.rates.sale)+'。日期不一致或分母为0时不计算。','muted'));
   const findings=el('div','','workflow-context');findings.append(el('h4','现在能看出的情况'));for(const text of r.findings)findings.append(el('p',text));card.append(findings);
   const orders=el('details');orders.append(el('summary','投流订单与花费：'+reviewMoney(r.paid.spend)+'（'+r.paid.orders.length+' 单）'));
   orders.append(el('p',r.paid.orders.length?'按已登记订单汇总，重复订单只登记一次；不再叠加统计页中已有的同笔花费。':'暂无结构化订单；花费暂取历史统计里的投流金额，订单效果待补录。','muted'));
   orders.append(el('p','订单点赞 '+reviewFmt(r.paid.likes)+'；收藏 '+reviewFmt(r.paid.saves)+'；评论 '+reviewFmt(r.paid.comments)));
   orders.append(el('p','订单归因曝光 '+reviewFmt(r.paid.impressions)+'；阅读 '+reviewFmt(r.paid.views)+'；私信开口 '+reviewFmt(r.paid.dmOpeners)+'；每次阅读成本 '+reviewMoney(r.rates.paidReadingCost)));
   for(const o of r.paid.orders){const line=el('div');line.append(el('p',(o.channel||'推广')+' · '+o.date+' · '+(o.orderNumber||'订单号未提供')+' · '+reviewMoney(o.spend)+'；状态 '+(o.status||'未填')),action('编辑推广订单',()=>renderPromotionEditor(card,r.post,o)));orders.append(line);}
   if(!dashboardOnly)orders.append(action('登记推广订单',()=>renderPromotionEditor(card,r.post)));card.append(orders);
   const entry=el('details');entry.append(el('summary','录入私信来源与转化数据'));const form=el('form');form.className='review-form';const date=reviewInput(form,'复盘记录日期','date',new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date()));let fields={};
   const draw=()=>{for(const node of Object.values(fields))node.parentElement.remove();fields={};const old=r.rows.find(m=>m.date===date.value)?.conversion||{};for(const [k,label] of [['dmPeople','帖子带来的私信人数'],['paidDmPeople','其中广告归因私信人数'],['asks','全部渠道咨询人数'],['leads','留资人数'],['appointments','约看/预约人数'],['buyers','成交人数']])fields[k]=reviewInput(form,label,'number',old[k]);for(const [k,label] of [['dmSource','私信归因依据（笔记卡片、客户明确提及或平台归因）'],['dmWindow','私信统计范围（例如发布起至记录日累计）'],['reviewNotes','复盘与下一步']])fields[k]=reviewInput(form,label,'textarea',old[k]);};draw();date.addEventListener('change',()=>{if(dirty&&!confirm('切换日期会丢弃本表未保存的输入，继续？')){date.value=date.dataset.previous;return;}dirty=false;draw();date.dataset.previous=date.value;});date.dataset.previous=date.value;
   const save=el('button','保存私信与转化','primary');save.type='submit';form.append(save);form.onsubmit=async e=>{e.preventDefault();try{const values=Object.fromEntries(Object.entries(fields).map(([k,i])=>[k,i.value]));if(values.dmPeople!==''&&(!values.dmSource.trim()||!values.dmWindow.trim()))throw Error('请填写私信来源依据和统计范围；无法归因的私信暂不计入。');const next=CreatorReview.saveSnapshot(data,r.post.id,date.value,values,crypto.randomUUID());if(await persist(next))render();}catch(error){alert(error.message);}};entry.append(el('p','同一平台同一帖子中，同一个人多次留言只算1人。无法判断来源的私信不自动分配；客户档案数量不等同于私信人数。','muted'),form);if(!dashboardOnly)card.append(entry);
   const provenance=r.rows.find(m=>m.conversion?.dmSource)?.conversion;if(provenance)card.append(el('p','私信依据：'+provenance.dmSource+'；范围：'+(provenance.dmWindow||'未填')));
   const customers=data.customers.filter(c=>c.posts===r.post.id);card.append(el('p','关联客户档案 '+customers.length+' 条（不自动换算为私信人数）'),action('登记客户跟进',()=>continueWorkflow('posts',r.post,'customers')),action('查看完整统计',()=>showRecord('metrics',r.latest?.id||null,r.post.id)));
   const notes=el('details');notes.append(el('summary','历史复盘备注'));for(const m of r.rows.filter(m=>m.notes||m.conversion?.reviewNotes))notes.append(el('h4',m.date),el('pre',[m.notes,m.conversion?.reviewNotes].filter(Boolean).join('\n')));card.append(notes);group.append(card);
  }section.append(group);
 }
}
function renderPromotionEditor(card,post,old={}){
 card.querySelector('.promotion-editor')?.remove();const box=el('section','','promotion-editor');box.append(el('h4',old.id?'编辑推广订单':'登记推广订单'));const form=el('form');form.className='review-form';const fields={};
 for(const [k,label,type] of [['date','订单记录日期','date'],['orderNumber','订单号（没有可留空）','text'],['channel','推广渠道','text'],['status','订单状态','text'],['spend','订单实际花费','number'],['budget','订单预算','number'],['impressions','订单归因曝光','number'],['views','订单归因阅读/播放','number'],['likes','订单归因点赞','number'],['saves','订单归因收藏','number'],['comments','订单归因评论','number'],['dmOpeners','平台订单私信开口数','number'],['followers','订单新增关注','number'],['profileVisits','订单主页浏览','number'],['notes','订单来源、投放范围及备注','textarea']]){fields[k]=reviewInput(form,label,type,old[k]??(k==='date'?new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date()):''));if(['spend','budget'].includes(k))fields[k].step='0.01';}
 fields.date.required=true;fields.channel.required=true;const save=el('button','保存推广订单','primary');save.type='submit';form.append(save,action('关闭订单表单',()=>{if(dirty&&!confirm('放弃未保存的订单？'))return;dirty=false;box.remove();}));form.onsubmit=async e=>{e.preventDefault();try{const row={...old,...Object.fromEntries(Object.entries(fields).map(([k,i])=>[k,i.value.trim()])),id:old.id||crypto.randomUUID(),posts:post.id};if(!row.orderNumber&&!old.id&&!confirm('没有订单号，请确认这不是已经登记过的同一笔推广。继续保存？'))return;const next=CreatorReview.saveOrder(data,row);if(await persist(next))render();}catch(error){alert(error.message);}};box.append(form);card.append(box);box.scrollIntoView({block:'nearest'});
}
