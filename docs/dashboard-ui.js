'use strict';
// This selects a presentation mode, never an authorization role. Both modes use
// the same authenticated account, RLS and version-checked cloud save.
const dashboardOnly=new URLSearchParams(location.search).get('manage')!=='1';
function renderDailyBoard(root){
 renderLife(root);
 const focus=root.querySelector('.workFocus');
 if(!focus)return;
 if(dashboardOnly)renderDailyDashboard(focus);
 else{const extra=el('details');extra.append(el('summary','内容与客户管理'));renderDailyPage(extra);focus.append(extra);}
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
 if(dailyDue())page.append(el('p','上周发文数据待更新，也记得检查客户跟进。把数据或截图发到聊天里，我来登记。','muted daily-reminder'));
 const links=el('div','','actions');links.append(action('查看内容进度',()=>{tab='content';render();}),action('查看帖子复盘',()=>{tab='posts';reviewVisible=true;render();}),action('查看客户跟进',()=>{tab='customers';render();}));page.append(links);
}
function dashboardRecord(list,id){
 if(['posts','metrics'].includes(list)){const postId=list==='posts'?id:data.metrics.find(m=>m.id===id)?.posts;tab='posts';reviewVisible=true;render();const card=[...by('main').querySelectorAll('.review-card')].find(c=>c.dataset.postId===postId);if(card){card.open=true;card.scrollIntoView({block:'start'});}return;}
 if(['assets','topics','drafts'].includes(list)){tab='content';render();const card=[...by('main').querySelectorAll('[data-record-id]')].find(c=>c.dataset.recordId===id);if(card){card.querySelector('details').open=true;card.scrollIntoView({block:'nearest'});}return;}
 tab=list;edit=null;render();
}
function applyDashboardView(){
 if(!dashboardOnly)return;const root=by('main');
 for(const form of root.querySelectorAll('form'))form.remove();
 for(const box of root.querySelectorAll('.batch-tools,.promotion-editor,.qa-inline-editor'))box.remove();
 if(tab==='customers')root.querySelector('.grid > section:first-child')?.remove();
 for(const button of root.querySelectorAll('button')){
  if(button.dataset.dashboardAction==='content-trash')continue;
  if(/新增|添加|编辑|保存|删除|移除|登记|录入|恢复|制作内容|建选题|生成制作任务|管理平台|设置账号|更新本月数据|添加行动|放到今天|^发布$|合并.*同步备份|复制整理任务|复制更新任务|准备更新任务|取消编辑/.test(button.textContent)||/publication-tag|topic-state-button/.test(button.className)){
   if(button.classList.contains('publication-tag')||button.classList.contains('topic-state-button')){const span=el('span',button.textContent,button.className);span.dataset.platform=button.dataset.platform||'';button.replaceWith(span);}else button.remove();
  }
 }
 for(const input of root.querySelectorAll('input,select,textarea')){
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
