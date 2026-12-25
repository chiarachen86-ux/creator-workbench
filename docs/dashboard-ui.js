'use strict';
// This selects a presentation mode, never an authorization role. Both modes use
// the same authenticated account, RLS and version-checked cloud save.
const manageMode=new URLSearchParams(location.search).get('manage');
const dashboardOnly=manageMode===null?!window.matchMedia('(max-width: 760px), (pointer: coarse)').matches:manageMode!=='1';
function renderDailyBoard(root){
 renderLife(root);hubReminders(root);
 const focus=root.querySelector('.workFocus');
 if(!focus)return;
 if(dashboardOnly){renderBoardReminders(focus);renderDailyDashboard(focus);}
 else{const extra=el('details');extra.append(el('summary','内容与客户管理'));renderDailyPage(extra);focus.append(extra);}
}
function renderBoardReminders(root){
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date()),last=CreatorWorkflow.weekRange(today),week=CreatorWorkflow.weeklySummary(data,today);
 const page=el('section','','board-reminders');page.append(el('h3','待办提醒'),el('p','提醒放在这里，打开看板时查看。需要更新的资料或截图发到聊天里即可。','muted'));root.append(page);
 const grid=el('div','','daily-content-grid');page.append(grid);
 const card=(title,text)=>{const c=el('section');c.append(el('h4',title),el('p',text));grid.append(c);return c;};
 const posts=data.posts.filter(p=>{const date=p.publishedAt?new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date(p.publishedAt)):p.date;return !p.reviewDue&&(!p.status||p.status==='已发布')&&date>=last.from&&date<=last.to;});
 const pending=posts.filter(p=>!data.metrics.some(m=>m.posts===p.id&&m.date>=week.from&&m.date<=today&&['views','likes','comments','saves','shares'].some(k=>m[k]!=null&&String(m[k]).trim()!=='')));
 const metrics=card('上周发文数据（不含单独提醒）',posts.length?(pending.length?'还有 '+pending.length+' 篇待更新':'上周 '+posts.length+' 篇已在本周更新数据'):'上周暂无登记发文');
 metrics.append(el('small',last.from+' 至 '+last.to));
 for(const p of pending.slice(0,3))metrics.append(el('p',p.title+' · '+[p.platform,p.account].filter(Boolean).join(' / ')));
 metrics.append(action('查看上周帖子',()=>{const state=listStates.posts;Object.assign(state,{platform:'',account:'',search:'',history:false,dateFrom:last.from,dateTo:last.to,page:0});state.selected.clear();tab='posts';render();}));
 const clients=card('客户跟进',week.customers.length?'有 '+week.customers.length+' 位客户待联系':'暂无到期客户跟进');
 for(const c of week.customers.slice(0,3))clients.append(el('p',c.title+' · '+c.next));
 clients.append(action('查看客户跟进',()=>{tab='customers';render();}));
 const savings=card('36期存款核对','');
 if(data.financeDesk?.plans){
  const info=CreatorSavings.summary(data.financeDesk.plans,today),end=new Date(today+'T00:00:00Z');end.setUTCDate(end.getUTCDate()+30);
  const due=info.active.filter(r=>r.date&&r.date<=end.toISOString().slice(0,10)&&r.actual===null);
  savings.append(el('p',due.length?'近期或已过排期 '+due.length+' 期，核对日期与收益':'未来30天暂无已登记的待核对排期'));
  for(const r of due.slice(0,3))savings.append(el('p','第 '+r.period+' 期 · '+r.date+' · '+r.p.title));
 }else savings.append(el('p','尚未登记存款计划'));
 savings.append(action('查看36期存款',()=>{window.financeView='savings';openFinanceDesk();}));
}
function renderDailyDashboard(root){
 const page=el('section','','daily-content'),head=el('div','','daily-content-head'),w=CreatorWorkflow.weeklySummary(data);
 head.append(el('h3','本周内容与客户'),el('small',w.from+' 至 '+w.to));page.append(head);root.append(page);
 const grid=el('div','','daily-content-grid');page.append(grid);
 for(const [title,rows,list] of [['待发布',w.pending,'topics'],['已发布',w.published,'posts'],['待跟进客户',w.customers,'customers']]){
  const section=el('section');section.append(el('h4',title+' · '+rows.length+(list==='customers'?' 位':' 篇')));
  for(const row of rows)section.append(action([row.title,row.platform,row.account,row.next].filter(Boolean).join(' · '),()=>dashboardRecord(list,row.id)));
  if(!rows.length)section.append(el('p','暂无记录。','muted'));grid.append(section);
 }
 const links=el('div','','actions');links.append(action('查看内容进度',()=>{tab='content';render();}),action('查看帖子复盘',()=>{tab='posts';reviewVisible=true;render();}),action('查看客户跟进',()=>{tab='customers';render();}));page.append(links);
}
function dashboardRecord(list,id){
 if(['posts','metrics'].includes(list)){const postId=list==='posts'?id:data.metrics.find(m=>m.id===id)?.posts;tab='posts';reviewVisible=true;render();const card=[...by('main').querySelectorAll('.review-card')].find(c=>c.dataset.postId===postId);if(card){card.open=true;card.scrollIntoView({block:'start'});}return;}
 if(['assets','topics','drafts'].includes(list)){tab='content';render();const card=[...by('main').querySelectorAll('[data-record-id]')].find(c=>c.dataset.recordId===id);if(card){const detail=card.matches('details')?card:card.querySelector('details')||card.closest('details');if(detail)detail.open=true;card.scrollIntoView({block:'nearest'});}return;}
 tab=list;edit=null;render();
}
function applyDashboardView(){
 if(!dashboardOnly)return;const root=by('main');
 for(const form of root.querySelectorAll('form'))form.remove();
 for(const box of root.querySelectorAll('.batch-tools,.promotion-editor,.qa-inline-editor'))box.remove();
 if(tab==='customers')root.querySelector('.grid > section:first-child')?.remove();
 for(const button of root.querySelectorAll('button')){
  if(['content-trash','savings-return','post-review'].includes(button.dataset.dashboardAction))continue;
  if(/新增|添加|编辑|保存|删除|移除|登记|录入|恢复|制作内容|建选题|生成制作任务|管理平台|设置账号|更新本月数据|添加行动|放到今天|^发布$|合并.*同步备份|复制整理任务|复制更新任务|准备更新任务|取消编辑/.test(button.textContent)||/publication-tag|topic-state-button/.test(button.className)){
   if(button.classList.contains('publication-tag')||button.classList.contains('topic-state-button')){const span=el('span',button.textContent,button.className);span.dataset.platform=button.dataset.platform||'';button.replaceWith(span);}else button.remove();
  }
 }
 for(const input of root.querySelectorAll('input,select,textarea')){
  if(['savings-return','draft-account'].includes(input.dataset.dashboardInput))continue;
  const aria=input.getAttribute('aria-label')||'';
  if(input.type==='search'||input.type==='month'||/筛选|排序|行数|记录范围|条形图|按周|选择一周/.test(aria))continue;
  if(input.type==='file'){input.remove();continue;}
  if(input.type==='checkbox'){input.replaceWith(el('span',input.checked?'✓':''));continue;}
  const span=el('span',input.tagName==='SELECT'?input.selectedOptions[0]?.textContent||'—':input.value||'—','readonly-value');input.replaceWith(span);
 }
 root.querySelectorAll('[aria-label^="编辑统计："]').forEach(b=>{b.setAttribute('aria-label',b.getAttribute('aria-label').replace('编辑统计：','查看统计：'));});
 root.querySelectorAll('[title^="点击编辑发布记录："]').forEach(b=>{b.title=b.title.replace('点击编辑发布记录：','查看帖子复盘：');});
}
const renderBeforeDashboard=render;
render=function(){renderBeforeDashboard();applyDashboardView();};

render();

if(dashboardOnly)new MutationObserver(()=>applyDashboardView()).observe(by("main"),{childList:true,subtree:true});
