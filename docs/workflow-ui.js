'use strict';
let workflowSeed=null;
function populateAccountSelect(control,platform,value=''){
  control.replaceChildren(new Option(platform?'请选择账号':'请先选择平台',''));
  const options=CreatorWorkflow.accountOptions(data,platform);
  if(value&&!options.includes(value))options.push(value);
  for(const account of options)control.add(new Option(account,account));
  control.value=(platform==='YouTube'&&data.youtubeDefault)||value;control.disabled=!platform;
}
function openAccountManager(){
  let dialog=by('account-manager');if(!dialog){dialog=el('dialog','','daily-desk');dialog.id='account-manager';document.body.append(dialog);}
  dialog.replaceChildren();dialog.append(action('关闭',()=>{if(!dialog.dataset.dirty||confirm('放弃未保存的账号设置？'))dialog.close();},'close-editor'),el('h2','平台与账号选项'),el('p','用于内容制作、发布登记、筛选及批量设置账号。修改选项不会改动已登记的帖子。','muted'));
  dialog.dataset.dirty='';dialog.oncancel=event=>{if(dialog.dataset.dirty&&!confirm('放弃未保存的账号设置？'))event.preventDefault();};
  const form=el('form'),rows=el('div');form.append(rows);dialog.append(form);
  const add=(pair={})=>{
    const row=el('div','','list-tools'),platform=el('select'),account=el('input');platform.name='managed-platform';account.name='managed-account';platform.setAttribute('aria-label','账号所属平台');account.setAttribute('aria-label','账号名称');
    platform.add(new Option('请选择平台',''));for(const name of [...new Set(['小红书','公众号','闲鱼','抖音','视频号','YouTube',...data.posts.map(post=>post.platform),...(data.accountOptions||[]).map(pair=>pair.platform)].filter(Boolean))])platform.add(new Option(name,name));
    platform.value=pair.platform||'';account.value=pair.account||'';row.append(platform,account,action('移除此选项',()=>{row.remove();dialog.dataset.dirty='1';}));rows.append(row);
  };
  for(const pair of data.accountOptions||[])add(pair);
  if(!rows.children.length)add();
  form.addEventListener('input',()=>dialog.dataset.dirty='1');
  form.append(action('添加账号',()=>{add();dialog.dataset.dirty='1';}));const save=el('button','保存账号选项','primary');form.append(save);
  form.onsubmit=async event=>{
    event.preventDefault();const pairs=[],seen=new Set();
    for(const row of rows.children){const platform=row.querySelector('select').value,account=row.querySelector('input').value.trim();if(!platform&&!account)continue;if(!platform||!account){alert('请填写完整的平台和账号名称。');return;}const key=JSON.stringify([platform,account]);if(!seen.has(key)){seen.add(key);pairs.push({platform,account});}}
    if(await persist({...data,accountOptions:pairs})){dialog.dataset.dirty='';dialog.close();render();}
  };
  dialog.showModal();
}
function openWorkflow(list,id=null,seed=null){
  if(dashboardOnly){dashboardRecord(list,id);return;}
  if(dirty&&!confirm('有尚未保存的编辑，是否放弃并切换？'))return;
  dirty=false;workflowSeed=seed;tab=list;edit=id;week='';render();
  const panel=by('record-editor');if(panel)panel.showModal();
  else by('main').querySelector('form')?.scrollIntoView({block:'start'});
  if(seed)dirty=true;
}
function continueWorkflow(from,row,to){
  const seed=CreatorWorkflow.seed(data,from,row,to);
  if(to==='metrics'){
    const existing=data.metrics.find(item=>item.posts===row.id&&item.date===seed.date);
    if(existing){openWorkflow('metrics',existing.id);return;}
  }
  openWorkflow(to,null,seed);
}
function renderWorkflow(target,list,row){
  if(!row)return;
  const related=CreatorWorkflow.related(data,list,row),box=el('div','','workflow-context');
  box.setAttribute('aria-label','关联流程');
  const counts=el('div','','workflow-progress');
  for(const key of Object.keys(lists))counts.append(el('span',lists[key].title+' '+related[key].length,related[key].length?'workflow-done':''));
  box.append(counts);
  const actions=el('div','','actions');
  const transitions={assets:[['topics','用此素材建选题']],topics:[['drafts','制作内容']],posts:[['metrics','记录数据'],['customers','登记客户']]};
  if(list==='drafts'&&row.id)actions.append(action('登记',()=>continueWorkflow('drafts',row,'posts')),action('发布',()=>editDraftPublication(row,null,null,{publishNow:true}),'primary'));
  if(list==='topics'&&CreatorWorkflow.topicProgress(data,row).published&&CreatorWorkflow.topicProgress(data,row).posts.length){
    const post=CreatorWorkflow.topicProgress(data,row).posts[0];actions.append(action('查看已发布帖子',()=>openWorkflow('posts',post.id),'primary'));
  }else if(row.id)for(const [next,label] of transitions[list]||[])actions.append(action(label,()=>continueWorkflow(list,row,next),'primary'));
  if(list==='metrics'||list==='customers'){
    const post=lookup('posts',row.posts);
    if(post)actions.append(action('查看发布内容',()=>openWorkflow('posts',post.id)));
  }
  box.append(actions);
  const details=el('details');details.append(el('summary','查看关联记录与素材'));
  for(const key of Object.keys(lists)){
    if(!related[key].length)continue;
    const group=el('div','','workflow-group');group.append(el('strong',lists[key].title));
    for(const item of related[key]){
      const line=el('div','','workflow-record');
      line.append(action(item.title+(key==='posts'?' · '+[item.platform,item.account].filter(Boolean).join(' / '):key==='metrics'?' · '+item.date:''),()=>openWorkflow(key,item.id)));
      if(key==='assets'&&/^https?:\/\//i.test(item.url||'')){const link=el('a','打开素材');link.href=item.url;link.target='_blank';link.rel='noopener noreferrer';line.append(link);}
      group.append(line);
    }
    details.append(group);
  }
  if(list==='topics'&&related.posts.length)details.append(el('p','已有 '+related.posts.length+' 条发布记录。流程进度以关联记录为准；备注保留原文。','muted'));
  box.append(details);target.append(box);
}
function renderDraftLabels(target,draft){
  const labels=el('div','','workflow-labels'),posts=data.posts.filter(post=>post.draft===draft.id&&post.status==='已发布');
  const targets=draft.publicationTargets||(!posts.some(post=>post.platform===draft.publishPlatform)&&draft.publishPlatform?[{platform:draft.publishPlatform,account:''}]:[]);
  for(const target of targets){const tag=action([target.platform,target.account||'待选择账号','未发布'].join(' · '),()=>editDraftPublication(draft,null,target),'tag publication-tag');tag.dataset.platform=target.platform;labels.append(tag);}
  for(const post of posts){const date=post.publishedAt?new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date(post.publishedAt)):post.date||'发布日期未填';const tag=action([post.platform,post.account||'未分配账号',date].join(' · '),()=>editDraftPublication(draft,post.id),'tag publication-tag');tag.dataset.platform=post.platform;labels.append(tag);}
  labels.append(action('＋ 添加发布标签',()=>editDraftPublication(draft),'add-publication-tag'));
  target.append(labels);
}
function renderTopicLabels(target,topic){
  const progress=CreatorWorkflow.topicProgress(data,topic),seen=new Set();
  if(progress.published&&progress.posts.length){
    for(const post of progress.posts){
      const key=JSON.stringify([post.platform||'',post.account||'']);if(seen.has(key))continue;seen.add(key);
      const label=[post.platform||'平台未填写',post.account||'未分配账号','已发布'].join(' · ');
      const tag=action(label,()=>editTopicState(topic),'tag topic-state-button topic-published');tag.dataset.platform=post.platform||'';target.append(tag);
    }
  }else{
    target.append(action(progress.published?'已发布 · 平台与账号待关联':'未发布',()=>editTopicState(topic),'tag topic-state-button '+(progress.published?'topic-published':'topic-unpublished')));
  }
}
function wirePublishForm(form,draft,{newEntry=false,postId=null,pendingTarget=null,forcePublished=false}={}){
  const section=el('fieldset','','publish-form');section.append(el('legend','发布标签与同步'));
  const add=(name,label,type='text')=>{const wrap=el('label',label),input=el(type==='select'?'select':'input');input.name=name;if(type!=='select')input.type=type;wrap.append(input);section.append(wrap);return input;};
  const platform=add('publish-platform','发布平台','select');platform.add(new Option('请选择平台',''));
  const known=new Set(['小红书','公众号','闲鱼','抖音','视频号','YouTube',...data.posts.map(post=>post.platform).filter(Boolean),draft?.publishPlatform].filter(Boolean));
  for(const value of known)platform.add(new Option(value,value));
  const state=add('publish-state','发布标签','select');state.add(new Option('待发布','pending'));state.add(new Option('已发布','published'));
  const account=add('publish-account','发布账号','select'),date=add('publish-date','实际发布日期','date'),url=add('publish-url','已发布帖子链接','url');
  const linked=data.posts.filter(post=>draft?.id&&post.draft===draft.id&&post.status==='已发布');
  const existing=add('publish-existing','继续编辑已登记的平台 / 账号','select');existing.add(new Option('新平台 / 账号',''));
  for(const post of linked)existing.add(new Option([post.platform,post.account||'未分配账号',post.date].join(' · '),post.id));
  existing.hidden=linked.length===0;existing.parentElement.hidden=linked.length===0;
  const load=post=>{platform.value=post?.platform||draft?.publishPlatform||'';state.value=post?'published':'pending';populateAccountSelect(account,platform.value,post?.account||'');date.value=post?.date||'';url.value=post?.url||'';toggle();};
  function toggle(){const published=state.value==='published';for(const input of [date,url]){input.parentElement.hidden=!published;input.disabled=!published;}account.parentElement.hidden=!platform.value;account.disabled=!platform.value;platform.required=published;date.required=published;}
  existing.onchange=()=>load(linked.find(post=>post.id===existing.value));
  state.onchange=toggle;
  platform.onchange=()=>{existing.value='';state.value=forcePublished?'published':'pending';populateAccountSelect(account,platform.value);date.value='';url.value='';toggle();};
  const initial=postId?linked.find(post=>post.id===postId):!newEntry&&linked.length===1?linked[0]:null;
  load(initial);if(initial)existing.value=initial.id;
  if(pendingTarget){platform.value=pendingTarget.platform;populateAccountSelect(account,platform.value,pendingTarget.account||'');toggle();}
  section.append(el('p','选择平台并标记已发布后保存，自动关联数据一览。其他平台请单独登记，未提供的统计不会填成 0。','muted'));
  form.insertBefore(section,form.querySelector('button'));
}
function applyPublishForm(form,next,record){
  const value=name=>form.elements.namedItem(name).value.trim();
  record.publishPlatform=value('publish-platform');
  if(value('publish-state')!=='published'){
    const previous=form.elements.namedItem('publish-existing').value;
    if(previous)throw new Error('已有发布记录不能仅靠标签撤销。请在发布台账核对；新增其他平台请先选「新平台 / 账号」。');
    if(record.publishPlatform){const target={platform:record.publishPlatform,account:value('publish-account')};record.publicationTargets=[...(record.publicationTargets||[]).filter(item=>!(item.platform===target.platform&&(item.account||'')===target.account)),target];}
    return next;
  }
  const selected=form.elements.namedItem('publish-existing').value;
  record.publicationTargets=(record.publicationTargets||[]).filter(item=>!(item.platform===value('publish-platform')&&(item.account||'')===value('publish-account')));
  return CreatorWorkflow.publish(next,record,{postId:selected,platform:value('publish-platform'),account:value('publish-account'),date:value('publish-date'),url:value('publish-url')},crypto.randomUUID());
}
function editTopicState(topic){
  if(dirty&&!confirm('有尚未保存的编辑，是否放弃并修改选题状态？'))return;dirty=false;
  let dialog=by('topic-state-editor');if(!dialog){dialog=el('dialog');dialog.id='topic-state-editor';document.body.append(dialog);}
  dialog.replaceChildren();dialog.append(el('h2','修改发布状态'),el('p',topic.title));
  const form=el('form'),label=el('label','发布状态'),select=el('select');select.setAttribute('aria-label','选题发布状态');
  for(const value of ['自动识别','未发布','已发布'])select.add(new Option(value,value));select.value=topic.publicationState||'自动识别';label.append(select);form.append(label,el('p','自动识别按关联帖子计算。手动修改只调整本选题的进度，不删除发布记录或统计。','muted'));
  const save=el('button','保存状态','primary');form.append(save,action('取消',()=>dialog.close()));dialog.append(form);
  form.onsubmit=async event=>{event.preventDefault();const current=lookup('topics',topic.id);if(!current){alert('选题已移除，请重新读取。');return;}const next={...current};if(select.value==='自动识别')delete next.publicationState;else next.publicationState=select.value;if(await persist({...data,topics:data.topics.map(row=>row.id===topic.id?next:row)})){dialog.close();render();}};
  dialog.showModal();
}
function editDraftPublication(draft,postId=null,pendingTarget=null,{publishNow=false}={}){
  if(dirty&&!confirm('有尚未保存的编辑，是否放弃并编辑发布标签？'))return;dirty=false;
  let dialog=by('publication-editor');if(!dialog){dialog=el('dialog');dialog.id='publication-editor';document.body.append(dialog);}
  dialog.replaceChildren();dialog.append(el('h2',publishNow?'发布':postId?'修改发布标签':'添加发布标签'),el('p',draft.title));
  const form=el('form'),save=el('button',publishNow?'确认登记发布':'保存发布标签','primary');form.append(save,action('取消',()=>dialog.close()));wirePublishForm(form,draft,{newEntry:!postId,postId,pendingTarget,forcePublished:publishNow});form.elements.namedItem('publish-platform').required=true;if(publishNow){const state=form.elements.namedItem('publish-state');state.value='published';state.onchange();}dialog.append(form);
  form.onsubmit=async event=>{event.preventDefault();try{const current=lookup('drafts',draft.id);if(!current)throw new Error('稿件已移除，请重新读取。');const record={...current};let next={...data,drafts:data.drafts.map(row=>row.id===draft.id?record:row)};next=applyPublishForm(form,next,record);if(await persist(next)){dialog.close();render();}}catch(error){alert(error.message);}};
  dialog.showModal();
}
function wireWorkflowForm(form,list,row,panel){
  if(list==='posts'){
    const platform=form.elements.namedItem('platform'),account=form.elements.namedItem('account');
    populateAccountSelect(account,platform.value,row?.account||'');
    platform.addEventListener('change',()=>populateAccountSelect(account,platform.value));
  }
  const relation=list==='drafts'?['topic','topics']:list==='posts'?['draft','drafts']:['metrics','customers'].includes(list)?['posts','posts']:null;
  const refresh=()=>{
    panel.replaceChildren();
    const current={...row};
    for(const [name,,type] of lists[list].fields){const control=form.elements.namedItem(name);current[name]=type==='assets'?[...control.selectedOptions].map(option=>option.value):control.value;}
    renderWorkflow(panel,list,current);
  };
  if(relation){
    const [field,source]=relation,control=form.elements.namedItem(field);
    control.addEventListener('change',()=>{
      const parent=lookup(source,control.value);
      if(parent&&['drafts','posts'].includes(list)){
        const seed=CreatorWorkflow.seed(data,source,parent,list);
        for(const [name,value] of Object.entries(seed)){
          const input=form.elements.namedItem(name);if(input&&!input.value&&value)input.value=value;
        }
      }
      refresh();
    });
  }
  if(row||relation)refresh();
}
function dailyDue(){
  const last=data.workflowMeta?.weeklyEntryDate;
  return !last||last<CreatorWorkflow.weeklySummary(data).from;
}
function renderDailyEntry(root){
  if(dailyDue()){const bar=el('div','','daily-entry');bar.append(el('span','每日看板：待补录上周发布帖子的最新数据','muted'));root.append(bar);}
}
function openDailyDesk(){
  if(dirty&&!confirm('有尚未保存的编辑，是否放弃并打开每日看板？'))return;
  dirty=false;edit=null;workflowSeed=null;window.lifeSection='';tab='daily';render();
}
function renderDailyPage(root){
  const dialog=el('section','','daily-page');root.append(dialog);
  dialog.append(el('h2','每日看板'),action('管理平台与账号',()=>{if(dirty&&!confirm('放弃本次未保存的数据？'))return;dirty=false;openAccountManager();}));
  dialog.dataset.dirty='';
  const weekly=CreatorWorkflow.weeklySummary(data),summary=el('div','','weekly-summary');
  summary.append(el('p','本周 '+weekly.from+' 至 '+weekly.to,'muted'));
  summary.append(action('本周待发布 '+weekly.pending.length+' 篇',()=>{if(dirty&&!confirm('放弃未保存的数据并查看本周选题？'))return;dirty=false;workflowSeed=null;edit=null;topicOnlyUnpublished=true;tab='topics';week=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());render();},'weekly-count'));
  summary.append(action('本周已发布 '+weekly.published.length+' 篇',()=>{if(dirty&&!confirm('放弃未保存的数据并查看本周帖子？'))return;dirty=false;workflowSeed=null;edit=null;const state=listStates.posts;Object.assign(state,{platform:'',account:'',search:'',history:false,dateFrom:weekly.from,dateTo:weekly.to,page:0});state.selected.clear();tab='posts';render();},'weekly-count'));
  summary.append(action('待跟进客户 '+weekly.customers.length+' 位',()=>openWorkflow('customers'),'weekly-count'));
  summary.append(el('p','待发布按本周未完成选题计数；已发布按平台帖子记录计数。每周一提醒补录上周数据并检查客户跟进。','muted'));dialog.append(summary);
  const work=el('div','','daily-tasks');work.append(el('h3','继续推进内容'));
  const pendingTopics=data.topics.filter(topic=>topic.publicationState==='未发布'||!CreatorWorkflow.topicProgress(data,topic).produced);
  const pendingDrafts=data.drafts.filter(draft=>!data.posts.some(post=>post.draft===draft.id&&post.status==='已发布'));
  for(const [list,rows,label] of [['topics',pendingTopics,'待制作'],['drafts',pendingDrafts,'待发布'],['customers',data.customers.filter(customer=>customer.next&&customer.next<=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date())&&customer.status!=='已关闭'),'待跟进']]){
    work.append(el('p',label+' '+rows.length+' 条'));
    for(const row of rows.slice(0,5))work.append(action(row.title,()=>openWorkflow(list,row.id)));
  }
  dialog.append(work);
  if(data.workflowTrash?.length){
    const trash=el('details');trash.append(el('summary','已删除记录（可恢复）'));
    for(const batch of data.workflowTrash){
      const line=el('div');line.append(el('p',batch.posts.length+' 篇帖子 · '+batch.metrics.length+' 条统计 · '+batch.posts.map(post=>post.title).join('、')));
      line.append(action('恢复这批记录',async()=>{if(dialog.dataset.dirty&&!confirm('恢复后将关闭本次未保存输入，继续？'))return;try{if(await persist(CreatorWorkflow.restorePosts(data,batch.id))){dialog.dataset.dirty='';render();}}catch(error){alert(error.message);}}));trash.append(line);
    }
    dialog.append(trash);
  }
  dialog.append(el('h3','每周数据录入'));
  const controls=el('div','','list-tools'),range=el('select');range.setAttribute('aria-label','补录帖子范围');range.add(new Option('上周（周一至周日）','lastWeek'));range.add(new Option('最近7天','recent'));range.add(new Option('全部已发布','all'));controls.append(range);
  const date=el('input');date.type='date';date.setAttribute('aria-label','统计记录日期');date.value=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());controls.append(date);dialog.append(controls);
  const area=el('div');dialog.append(area);let entries=[];
  const draw=()=>{
    area.replaceChildren();entries=[];const bounds=CreatorWorkflow.weekRange(undefined,range.value==='recent');
    area.append(el('p',(range.value==='all'?'全部已发布':'发文范围：'+bounds.from+' 至 '+bounds.to)+'。请填写当前累计数据；空白表示未提供，0需明确填写。','muted'));
    const posts=data.posts.filter(post=>{const day=post.publishedAt?new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date(post.publishedAt)):post.date;return (!post.status||post.status==='已发布')&&(range.value==='all'||day>=bounds.from&&day<=bounds.to);});
    if(!posts.length){area.append(el('p','该范围内暂无已发布帖子。'));return;}
    const scroll=el('div','','table-scroll'),table=el('table','','data-table'),head=el('tr');
    for(const text of ['帖子 / 平台 / 账号','播放 / 浏览','点赞','评论','收藏','分享'])head.append(el('th',text));const thead=el('thead');thead.append(head);table.append(thead);const body=el('tbody');table.append(body);
    const fields=['views','likes','comments','saves','shares'];
    for(const post of posts){
      const tr=el('tr'),label=el('td');label.append(el('strong',post.title),el('div',[post.platform,post.account||'未分配账号'].join(' · ')));tr.append(label);const entry={posts:post.id,inputs:{},dialog};
      const current=data.metrics.find(metric=>metric.posts===post.id&&metric.date===date.value);
      for(const field of fields){const cell=el('td'),input=el('input');input.type='number';input.min='0';input.step='1';input.setAttribute('aria-label',post.title+' '+field);input.value=current?.[field]??'';input.oninput=()=>{dialog.dataset.dirty='1';dirty=true;entry.changed=true;};entry.inputs[field]=input;cell.append(input);tr.append(cell);}
      entries.push(entry);body.append(tr);
    }
    scroll.append(table);area.append(scroll);
    area.append(el('h3','帖子转化与投流'),el('p','按平台填写截至所选日期的累计人数，同一人只算一次。留资指主动留下有效联系方式。广告人数包含在总人数中。空白表示未知，分母为零时显示 —。','muted'))
    posts.forEach((p,i)=>conversionPanel(area,p,entries[i],date.value))
  };
  const redraw=()=>{if(dialog.dataset.dirty&&!confirm('切换将清空本次未保存输入，继续？'))return false;dialog.dataset.dirty='';dirty=false;draw();return true;};
  let previousRange=range.value,previousDate=date.value;
  range.onchange=()=>{if(redraw())previousRange=range.value;else range.value=previousRange;};date.onchange=()=>{if(redraw())previousDate=date.value;else date.value=previousDate;};draw();
  dialog.append(action('保存本次数据',async()=>{
    try{
      const values=entries.map(entry=>({posts:entry.posts,...Object.fromEntries(Object.entries(entry.inputs).map(([key,input])=>[key,input.value]))}));
      if(!date.value)throw Error('请选择统计日期')
      const changed=entries.filter(e=>e.changed)
      if(!changed.length)throw Error('请先填写数据')
      const metrics=values.filter((v,i)=>entries[i].changed&&Object.keys(entries[i].inputs).some(k=>v[k]!==''))
      const next=metrics.length?CreatorWorkflow.weeklySave(data,metrics,date.value,()=>crypto.randomUUID()):{...data,metrics:data.metrics.slice()}
      for(const e of changed){
        if(Object.values(e.inputs).some(i=>!i.validity.valid))throw Error('互动数据请填非负整数')
        const c=e.readConversion(),p=data.posts.find(p=>p.id===e.posts)
        if(next.metrics.filter(m=>m.posts===e.posts&&m.date===date.value).length>1)throw Error('同日多条记录，请先核对')
        const n=next.metrics.findIndex(m=>m.posts===e.posts&&m.date===date.value)
        const metric=n<0?{id:crypto.randomUUID(),posts:e.posts,date:date.value,title:p.title+' · '+date.value}:{...next.metrics[n]}
        if(n<0&&!c.paid&&Object.keys(c).length===1)throw Error('请至少填写一项数据')
        metric.conversion=c
        if(n<0)next.metrics.push(metric);else next.metrics[n]=metric
      }
      if(await persist(next)){dialog.dataset.dirty='';render();}
    }catch(error){alert(error.message);}
  },'primary'),el('p','每周一提醒补录上周数据并检查客户跟进。保存后更新数据一览和图表，保留此前日期的历史统计。','muted'));
}

function conversionPanel(area,post,entry,date){
 const card=el('article'),heading=el('h4',[post.platform,post.account,post.title].filter(Boolean).join(' · '))
 card.style.cssText='padding:16px;margin-top:14px;border:1px solid #bfd4ca;border-radius:14px;overflow-wrap:anywhere'
 const history=data.metrics.filter(m=>m.posts===post.id).sort((a,b)=>b.date.localeCompare(a.date))
 const old=history.find(m=>m.date===date)?.conversion||{}
 const linked=data.customers.filter(c=>c.posts===post.id)
 card.append(heading,el('small','关联客户档案 '+linked.length+' 条，含联系方式 '+linked.filter(c=>c.contact?.trim()).length+' 条。请按实际人数去重填报。'))
 const grid=()=>{const g=el('div');g.style.cssText='display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(145px,100%),1fr));margin:12px 0';return g}
 const base=grid(),ads=grid(),result=el('div'),fields={}
 const names={asks:'咨询人数',leads:'留资人数',buyers:'成交人数',spend:'实际花费（元）',clicks:'广告点击次数',paidAsks:'广告归因咨询人数',paidLeads:'广告归因留资人数'}
 for(const [k,label] of Object.entries(names)){
  const wrap=el('label',label),i=el('input');i.type='number';i.min='0';i.step=k==='spend'?'0.01':'1';i.placeholder='未统计';i.value=old[k]??'';i.style.width='100%'
  fields[k]=i;wrap.append(i);(Object.keys(names).indexOf(k)<3?base:ads).append(wrap)
 }
 const paid=el('select'),wrap=el('label','是否投流')
 for(const [v,l] of [['','待确认'],['no','未投流'],['yes','有投流']])paid.add(new Option(l,v))
 paid.value=old.paid||'';wrap.append(paid);base.append(wrap)
 result.style.cssText='background:#eff7f3;color:#143d32;padding:12px;border-radius:10px;line-height:1.8'
 card.append(base,ads,result);area.append(card)
 function read(){
  const c={paid:paid.value}
  for(const [k,i] of Object.entries(fields)){
   if(ads.contains(i)&&paid.value!=='yes')continue
   if(!i.validity.valid||(i.value!==''&&+i.value>Number.MAX_SAFE_INTEGER))throw Error(names[k]+'请填写非负'+(k==='spend'?'金额，最多两位小数':'整数'))
   if(i.value!=='')c[k]=+i.value
  }
  for(const [a,b] of [['leads','asks'],['paidAsks','asks'],['paidLeads','leads'],['paidLeads','paidAsks'],['buyers','asks']])
   if(c[a]>c[b])throw Error(names[a]+'不能超过'+names[b])
  return c
 }
 const rate=(a,b)=>a!=null&&b>0?(100*a/b).toFixed(2)+'%':'—'
 const cost=(a,b)=>a!=null&&b>0?'¥'+(a/b).toFixed(2):'—'
 function summary(c,v){
  const lines=['浏览→咨询 '+rate(c.asks,v)+'　咨询→留资 '+rate(c.leads,c.asks)+'　咨询→成交 '+rate(c.buyers,c.asks)]
  if(c.paid==='yes'){
   lines.push('单次点击 '+cost(c.spend,c.clicks)+'　单次咨询 '+cost(c.spend,c.paidAsks)+'　单条留资 '+cost(c.spend,c.paidLeads))
   if(c.spend>0&&c.paidLeads===0)lines.push('已有花费，尚无归因留资。先核对归因窗口和咨询承接，再考虑加预算。')
   else if(c.paidLeads==null||c.paidAsks==null||c.spend==null)lines.push('请补齐广告花费和归因人数，不能用全帖人数代替广告效果。')
  }else lines.push(c.paid==='no'?'未投流':'投流情况待确认')
  if(v>0&&c.asks===0)lines.push('有浏览但暂无咨询，可检查帖子是否说清咨询方式。')
  else if(c.asks>0&&c.leads===0)lines.push('有人咨询但还没有留资，复查私信中客户在哪一步停止沟通。')
  return lines.join('\n')
 }
 result.style.whiteSpace='pre-line'
 function update(){
  ads.style.display=paid.value==='yes'?'grid':'none'
  try{result.textContent=summary(read(),Number(entry.inputs.views.value))}catch(e){result.textContent=e.message}
 }
 for(const i of [...Object.values(fields),paid,entry.inputs.views])i.addEventListener('input',()=>{entry.dialog.dataset.dirty="1";dirty=true;entry.changed=true;update()})
 entry.readConversion=read
 update()
 const previous=history.filter(m=>m.conversion&&m.date!==date)
 if(previous.length){
  const d=el('details');d.append(el('summary','查看其他日期的记录（'+previous.length+'）'))
  for(const m of previous){
   const c=m.conversion
   d.append(el('h4',m.date),el('div','浏览 '+(m.views??'—')+' · '+Object.keys(names).filter(k=>c[k]!=null).map(k=>names[k]+' '+c[k]).join(' · ')),el('p',summary(c,m.views)))
  }
  card.append(d)
 }
}
