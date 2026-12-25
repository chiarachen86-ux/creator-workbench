'use strict';
function contentGroups(rows,key){
 const groups=new Map();
 for(const row of rows){
  const id=key(row)||row;
  if(!groups.has(id)) groups.set(id,[]);
  groups.get(id).push(row);
 }
 return [...groups.values()];
}
function renderAssetGroup(card,group,topic){
 const heading=el('strong',topic?.title||group[0].title);
 heading.style.cssText='display:block;font-size:16px;line-height:1.5;overflow-wrap:anywhere';
 const links=el('div');
 links.style.cssText='display:flex;flex-wrap:wrap;gap:8px;margin-top:12px';
 const info=el('details'),summary=el('summary','素材详情');
 summary.style.cssText='padding:0;cursor:pointer;font-size:13px;color:#506b62';
 info.style.cssText='border-top:1px solid #e1ebe6;padding-top:9px;margin-top:12px';
 info.append(summary);
 const draft=group.length>1&&data.drafts.find(d=>group.some(a=>a.url===d.imageSource)&&group.some(a=>a.url===d.videoSource)&&d.videoSource!==d.imageSource);
 for(const item of group){
  if(/^https?:\/\//i.test(item.url||'')){
   const duration=item.title.match(/(\d+)分(\d+)秒/);
   const time=duration?' · '+duration[1]+':'+duration[2].padStart(2,'0'):'';
   const label=draft&&draft.imageSource===item.url?'打开封面':draft&&draft.videoSource===item.url?'打开成片'+time:'打开素材';
   const link=el('a',label);
   link.href=item.url;link.target='_blank';link.rel='noopener noreferrer';link.title=item.title;
   link.style.cssText='display:inline-flex;align-items:center;justify-content:center;background:#e9f5ee;border:1px solid #cfe5da;color:#135944;text-decoration:none;border-radius:8px;padding:8px 13px;font-size:14px;font-weight:600;line-height:1.5';
   links.append(link);
  }
  const row=el('div');
  if(item!==group[0])row.dataset.recordId=item.id;
  row.style.cssText='padding:12px 0 4px;overflow-wrap:anywhere;font-size:14px';
  if(group.length>1)row.append(el('strong',item.title));
  for(const [name,label,type] of lists.assets.fields){
   if(name==='title'||!item[name]?.length||type==='url')continue;
   row.append(el('div',label+'：'+labelValue(type,item[name]),type==='area'?'content-note':'meta'));
  }
  renderWorkflow(row,'assets',item);
  row.append(action('编辑素材',()=>openWorkflow('assets',item.id)));
  const remove=action('删除',async()=>{
   if(!confirm('将「'+item.title+'」移入素材回收区？'))return;
   try{if(await saveCloud(CreatorReview.trashAsset(data,item.id,crypto.randomUUID(),new Date().toISOString())))render();}
   catch(error){alert(error.message);}
  },'asset-delete');
  remove.style.cssText='position:static;margin-top:8px';
  remove.dataset.dashboardAction='content-trash';
  remove.setAttribute('aria-label','删除素材：'+item.title);
  row.append(remove);info.append(row);
 }
 card.append(heading,links,info);
}
let hubPeriod='本周';
function hubRange(period,day){
 const start=new Date(day+'T00:00:00Z');
 if(period==='本周')start.setUTCDate(start.getUTCDate()-(start.getUTCDay()+6)%7);
 else if(period==='本月')start.setUTCDate(1);
 else start.setUTCMonth(0,1);
 const end=new Date(start);
 if(period==='本周')end.setUTCDate(end.getUTCDate()+7);
 else if(period==='本月')end.setUTCMonth(end.getUTCMonth()+1);
 else end.setUTCFullYear(end.getUTCFullYear()+1);
 return [start,end].map(d=>d.toISOString().slice(0,10));
}
function hubCounts(groups,topics,range){
 const selected=topics.filter(t=>t.date>=range[0]&&t.date<range[1]);
 const ids=new Set(selected.map(t=>t.id)),assets=new Set(selected.flatMap(t=>t.assets||[]));
 return [groups.assets.filter(g=>g.some(a=>assets.has(a.id))).length,selected.length,
  groups.drafts.filter(g=>g.some(p=>{const date=p.publishedAt?hubDay(new Date(p.publishedAt)):p.date;return date>=range[0]&&date<range[1]})).length];
}
function renderHubChart(page,groups){
 const chart=el('div'),head=el('div'),tabs=el('div'),bars=el('div');
 chart.style.cssText='background:white;border:1px solid #d5e3dd;border-radius:14px;padding:16px;margin:12px 0 20px';
 head.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:15px';
 tabs.style.cssText='display:flex;gap:3px;padding:3px;background:#eef4f1;border-radius:10px';
 const periods=['本周','本月','本年'];
 const buttons=periods.map(period=>action(period,()=>{hubPeriod=period;draw()}));
 tabs.append(...buttons);head.append(el('strong','内容概览'),tabs);
 const note=el('div','每周目标为 2 个选题、2 个内容。选题按计划日期统计，内容按实际发布日期统计，同一选题在周期内只计一次。','muted');
 note.style.cssText='font-size:12px;margin-top:12px';
 chart.append(head,bars,note);page.append(chart);
 function draw(){
  const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
  const counts=hubCounts(groups,data.topics,hubRange(hubPeriod,day));
  buttons.forEach((b,i)=>{
   const active=periods[i]===hubPeriod;
   b.setAttribute('aria-pressed',String(active));
   b.style.cssText='font-size:14px;cursor:pointer;border:none;border-radius:8px;padding:7px 13px;margin:0;'+(active?'background:#175b48;color:white':'background:transparent;color:#375e52');
  });
  bars.replaceChildren();
  ['assets','topics','drafts'].forEach((key,i)=>{
   const link=el('a'),track=el('span'),fill=el('span');
   link.href='#content-'+key;
   link.style.cssText='display:grid;grid-template-columns:5em 1fr minmax(2em,auto);gap:12px;align-items:center;text-decoration:none;color:#183d33;min-height:36px;font-size:14px';
   track.style.cssText='height:12px;background:#eff4f2;border-radius:6px;overflow:hidden';
   const goal=hubPeriod==='本周'&&i>0;
   fill.style.cssText='display:block;height:100%;border-radius:6px;background:'+['#27775e','#5597a1','#ca8c39'][i]+';width:'+Math.min(100,counts[i]*100/(goal?2:Math.max(1,...counts)))+'%';
   const value=el('strong',String(counts[i])+(goal?' / 2':''));value.style.textAlign='right';
   track.append(fill);link.append(el('span',lists[key].title),track,value);bars.append(link);
  });
 }
 draw();
}
function topicControl(label,fn,cls){
 const button=action(label,fn,cls)
 button.dataset.dashboardAction='content-trash'
 return button
}
function publicationText(source,draft,title){
 const tags=source.tags||draft?.tags
 return [source.title||draft?.title||title,source.body||draft?.body,Array.isArray(tags)?tags.join(' '):tags]
  .map(part=>part?.trim()).filter(Boolean).join('\n\n')
}
function copyPublication(text){
 const button=topicControl('一键复制',async()=>{
  try{await navigator.clipboard.writeText(text)}
  catch{
   const input=el('textarea')
   input.readOnly=true;input.value=text;input.setAttribute('aria-label','手动复制文案')
   button.parentElement.after(input);input.focus();input.select()
   let copied=false
   try{copied=document.execCommand('copy')}catch{}
   if(!copied){button.textContent='请手动复制';input.onblur=()=>{input.remove();button.textContent='一键复制'};return}
   input.remove()
  }
  button.textContent='已复制'
  setTimeout(()=>{button.textContent='一键复制'},1800)
 })
 button.title='复制标题、正文和标签'
 button.setAttribute('aria-live','polite')
 return button
}
function topicPostsDialog(topic,selectedPlatform){
 const entries=[]
 for(const draft of data.drafts.filter(d=>d.topic===topic.id)){
  const rows=hubRows(data,draft)
  for(const post of data.posts.filter(p=>p.draft===draft.id&&!p.platform))rows.push({post})
  if(!rows.length)rows.push({target:{}})
  for(const {post,target} of rows)entries.push({draft,post,target,source:post||target})
 }
 const linked=topic.publishedPost&&data.posts.find(p=>p.id===topic.publishedPost)
 if(linked&&!entries.some(e=>e.post===linked)){
  entries.push({draft:data.drafts.find(d=>d.id===linked.draft),source:linked,post:linked})
 }
 const groups=new Map()
 for(const entry of entries){
  const platform=entry.source.platform||'未指定平台'
  if(!groups.has(platform))groups.set(platform,[])
  groups.get(platform).push(entry)
 }
 const dlg=el('dialog'),head=el('div'),nav=el('div'),body=el('div')
 dlg.setAttribute('aria-label','各平台帖子内容')
 dlg.style.cssText='width:min(680px,94vw);max-height:86dvh;padding:20px;border:1px solid #c9dfd4;border-radius:16px;color:#153c32;overflow-wrap:anywhere'
 head.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:18px'
 const close=topicControl('关闭',()=>dlg.close())
 close.style.flexShrink='0'
 head.append(el('strong',topic.title),close)
 nav.style.cssText='display:flex;flex-wrap:wrap;gap:10px;margin:16px 2px'
 body.style.cssText='max-height:55dvh;overflow:auto;overscroll-behavior:contain'
 function show(platform){
  for(const b of nav.children){
   const selected=b.dataset.platform===platform
   b.setAttribute('aria-pressed',String(selected))
   b.style.outline=selected?'2px solid #175845':'none'
  }
  body.replaceChildren()
  for(const {draft,source,post,target} of groups.get(platform)){
   const section=el('section')
   section.style.cssText='border-top:1px solid #d5e3dd;padding:14px 0'
   const status=post?(hubPublished(post)?'已发布':post.status):'稿件'
   section.append(el('small',[source.account,status,source.date].filter(Boolean).join(' · ')),el('h3',source.title||draft?.title||topic.title))
   const actions=el('div','','actions')
   actions.append(copyPublication(publicationText(source,draft,topic.title)))
   section.append(actions)
   if(draft){
    const published=post&&hubPublished(post)
    const publish=topicControl(published?'已发布':'发布',async()=>{
     if(publish.disabled||data.drafts.find(d=>d.id===draft.id)!==draft)return
     const channel=source.platform||prompt('请输入发布平台')?.trim()
     if(!channel)return
     const account=source.account||prompt('请输入'+channel+'发布账号')?.trim()
     if(!account)return
     publish.disabled=true
     const ok=await hubWrite(()=>{
      const next=hubUpdate(data,draft,{post,target},channel,account,true,new Date())
      next.topics=next.topics.map(t=>t.id===topic.id&&t.publicationState==='未发布'?{...t,publicationState:'已发布'}:t)
      return next
     })
     if(!ok){publish.disabled=false;return}
     dlg.close()
     topicPostsDialog(data.topics.find(t=>t.id===topic.id),channel)
    },published?'tag':'primary')
    publish.disabled=!!published
    publish.title=published?'已登记到内容制作':'仅在工作台登记发布，不会发送到外部平台'
    actions.append(publish)
    if(!published)actions.append(el('small','仅登记到内容制作','muted'))
   }
   const text=el('p',source.body||draft?.body||'尚未保存正文。')
   text.style.cssText='white-space:pre-wrap;line-height:1.8;user-select:text'
   if(!source.body&&draft?.body) section.append(el('small','关联稿件正文','muted'))
   section.append(text)
   const tags=source.tags||draft?.tags
   if(tags?.length)section.append(el('p',Array.isArray(tags)?tags.join(' '):tags,'muted'))
   if(/^https?:\/\//i.test(post?.url||'')){
    const link=el('a','查看原帖')
    link.href=post.url;link.target='_blank';link.rel='noopener noreferrer'
    section.append(link)
   }
   if(!dashboardOnly&&draft) section.append(action("编辑关联稿件",()=>{dlg.close();openWorkflow("drafts",draft.id)},"primary"))
   body.append(section)
  }
  body.scrollTop=0
 }
 for(const platform of groups.keys()){
  const b=topicControl(platform,()=>show(platform),'tag')
  b.dataset.platform=platform
  b.style.cssText='cursor:pointer;border:0;padding:8px 14px;outline-offset:2px;margin:0'
  nav.append(b)
 }
 if(entries.length)show(groups.has(selectedPlatform)?selectedPlatform:entries.find(e=>e.post&&hubPublished(e.post))?.source.platform||groups.keys().next().value)
 else body.append(el('p','还没有关联帖子。请在「内容制作」中为这个选题添加稿件并选择平台。','muted'))
 dlg.append(head,nav,body)
 dlg.onclose=()=>dlg.remove()
 document.body.append(dlg)
 dlg.showModal()
}
function topicDialog(record){
 const dlg=el('dialog'),form=el('form'),note=el('p','','muted')
 dlg.style.cssText='width:min(420px,94vw);border:1px solid #c9dfd4;border-radius:16px;padding:24px'
 dlg.append(form);document.body.append(dlg)
 dlg.onclose=()=>dlg.remove()
 const title=el('input'),date=el('input')
 form.append(el('h3',record?'删除选题':'新增选题'))
 if(record)form.append(el('p',record.title),el('p','移入选题回收区，保留已保存的工作待办和关联稿件。'))
 else {
  title.required=true;title.maxLength=250;date.type='date';date.required=true
  date.value=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date())
  for(const [name,input] of [['选题名称',title],['计划日期',date]]){
   const label=el('label',name);label.append(input);form.append(label)
  }
 }
 const ok=el('button',record?'确认删除':'保存选题','primary')
 ok.type='submit';form.append(note,action('取消',()=>dlg.close()),ok)
 form.onsubmit=async e=>{
  e.preventDefault()
  if(ok.disabled||dirty||unsavedPayload||cloudBusy){note.textContent='请先处理尚未保存的修改。';return}
  let next
  if(record){
   if(!data.topics.includes(record)){note.textContent='记录已更新，请重新打开。';return}
   next={...data,topics:data.topics.filter(t=>t.id!==record.id),topicArchive:[...(data.topicArchive||[]),{record,at:Date.now()}]}
  }else{
   const name=title.value.trim()
   if(!name||data.topics.some(t=>t.title.trim()===name&&t.date===date.value)){note.textContent='请输入选题名称，同日同名选题只需添加一次。';return}
   next={...data,topics:[{id:crypto.randomUUID(),title:name,date:date.value,assets:[],notes:''},...data.topics]}
  }
  ok.disabled=true
  try{if(await saveCloud(next)){dlg.close();render()}else note.textContent='未保存，请查看顶部云端提示。'}finally{ok.disabled=false}
 }
 dlg.showModal()
}
function topicRecovery(panel){
 const entries=data.topicArchive||[]
 if(!entries.length)return
 const details=el('details');details.append(el('summary','选题回收区 · '+entries.length))
 for(const entry of entries){
  const line=el('div','','lifeRow')
  const restore=topicControl('恢复',async()=>{
   const t=entry.record
   if(dirty||unsavedPayload||cloudBusy||data.topics.some(x=>x.id===t.id||x.title===t.title&&x.date===t.date)){alert('请先核对同名选题或未保存的修改。');return}
   if(await saveCloud({...data,topics:[t,...data.topics],topicArchive:entries.filter(x=>x!==entry)}))render()
  })
  line.append(el('span',entry.record.title),restore);details.append(line)
 }
 panel.append(details)
}
function unifyYoutube(db,account){
 const yt=t=>String(t.platform||'').trim().toLowerCase()==='youtube'
 const replace=t=>yt(t)?{...t,platform:'YouTube',account}:t
 const drafts=db.drafts.map(d=>{
  let next=d
  if(Array.isArray(d.publicationTargets))next={...d,publicationTargets:d.publicationTargets.map(replace)}
  if((d.publishPlatform||'').toLowerCase()==='youtube'){
   next={...next,publishPlatform:'YouTube',publishAccount:account}
   if(!next.publicationTargets?.some(yt))next.publicationTargets=[...(next.publicationTargets||[]),{platform:'YouTube',account}]
  }
  return next
 })
 return {...db,drafts,posts:db.posts.map(replace),accountOptions:[...(db.accountOptions||[]).filter(x=>!yt(x)),{platform:'YouTube',account}],youtubeDefault:account}
}
function youtubeDialog(){
 const dlg=el('dialog'),form=el('form'),input=el('input'),label=el('label','YouTube 统一账号'),ok=el('button','确认统一','primary'),note=el('p')
 input.required=true;input.value=data.youtubeDefault||'';label.append(input);ok.type='submit'
 form.append(el('h3','统一 YouTube 账号'),label,el('p','同步修改工作台中的 YouTube 帖子、稿件发布目标和默认账号，不更改平台本身。'),note,action('取消',()=>dlg.close()),ok)
 dlg.append(form);document.body.append(dlg);dlg.onclose=()=>dlg.remove()
 form.onsubmit=async e=>{
  e.preventDefault()
  if(!input.value.trim()||dirty||unsavedPayload||cloudBusy){note.textContent='请填写账号并确认没有未保存的修改。';return}
  ok.disabled=true
  try{if(await saveCloud(unifyYoutube(data,input.value.trim()))){dlg.close();render()}else note.textContent='保存未成功，请查看顶部提示。'}finally{ok.disabled=false}
 }
 dlg.showModal()
}
function renderContentHub(root){
 const pairs=new Map();
 for(const topic of data.topics){
  const assets=data.assets.filter(a=>topic.assets?.includes(a.id));
  if(assets.length!==2)continue;
  const draft=data.drafts.find(d=>d.imageSource&&d.videoSource&&d.imageSource!==d.videoSource&&assets.some(a=>a.url===d.imageSource)&&assets.some(a=>a.url===d.videoSource));
  if(draft&&!assets.some(a=>pairs.has(a.id)))for(const asset of assets)pairs.set(asset.id,topic);
 }
 const production=CreatorWorkflow.production(data);
 const groups={
  assets:contentGroups(data.assets,a=>pairs.get(a.id)?.id),
  drafts:hubDraftGroups(data,production)
 };
 const page=el('section');root.append(page);page.append(el('h2','内容工作台'),el('p',dashboardOnly?'素材 → 每周选题 → 内容制作；在一页查看内容和关联进度。':'素材 → 每周选题 → 内容制作；在一页查看进度、补充素材并继续制作。','muted'));
 renderHubChart(page,groups);hubReminders(page);
 page.append(topicControl(data.youtubeDefault?'YouTube · '+data.youtubeDefault:'统一 YouTube 账号',youtubeDialog));
 const columns=el('div','','content-columns');page.append(columns);
 for(const list of ['assets','topics','drafts']){
  const panel=el('section','','content-panel');panel.id='content-'+list;panel.append(el('h3',lists[list].title),list==='topics'?topicControl('＋ 新增选题',()=>topicDialog(null),'primary'):action('＋ 新增'+({assets:'素材',topics:'选题',drafts:'内容'}[list]),()=>openWorkflow(list),'primary'));columns.append(panel);
  let rows=data[list];if(list==='topics'){rows=rows.slice().sort((a,b)=>Number(CreatorWorkflow.topicProgress(data,a).published)-Number(CreatorWorkflow.topicProgress(data,b).published));}
  const history=el('details');
  if(list==='drafts')history.append(el('summary','未关联选题的历史发布记录'));
  if(list==='drafts'&&!groups.drafts.length)panel.append(el('p','暂无已发布内容。请在选题的平台稿件中点击「发布」。','muted'));
  if(list!=='drafts'&&!rows.length)panel.append(el('p','暂无记录。','muted'));
  for(const group of groups[list]||rows.map(row=>[row])){
   const card=el('article'),first=group[0];
   card.dataset.recordId=first.id;
   if(list==='topics'){
    const done=CreatorWorkflow.topicProgress(data,first).published;
    const next=done?'未发布':'已发布';
    const tag=action(done?'已发布':'未发布',async()=>{
     if(tag.disabled)return;
     if(dirty){alert('请先处理尚未同步的更改。');return;}
     const current=data.topics.find(t=>t.id===first.id);
     if(!current||CreatorWorkflow.topicProgress(data,current).published!==done){render();return;}
     tag.disabled=true;
     try{
      const topics=data.topics.map(t=>t.id===first.id?{...t,publicationState:next}:t);
      if(await saveCloud({...data,topics}))render();
     }finally{tag.disabled=false;}
    },'tag topic-toggle');
    tag.title='点击标记为'+next;
    tag.setAttribute('aria-label',first.title+'，'+(done?'已发布':'未发布')+'，点击标记为'+next);
    tag.style.cssText=done?'background:#dcfce7;color:#166534':'background:#fff2c5;color:#854d0e';
    card.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:12px';
    tag.style.cssText+=';flex-shrink:0;cursor:pointer;border:0;padding:6px 10px;white-space:nowrap';
    const remove=topicControl('删除',()=>topicDialog(first),'topic-delete')
    remove.setAttribute('aria-label','删除选题：'+first.title)
    const name=topicControl(first.title,()=>topicPostsDialog(first))
    name.title='查看各平台帖子内容'
    name.setAttribute('aria-haspopup','dialog')
    name.style.cssText='flex:1;min-width:70px;overflow-wrap:anywhere;white-space:normal;text-align:left;padding:4px 0;border:0;background:transparent;color:#175845;font:inherit;cursor:pointer;text-decoration:underline;text-decoration-color:#a4c8ba;text-underline-offset:4px'
    card.style.flexWrap='wrap';card.append(name,tag,remove);panel.append(card);continue;
   }
   if(list==='assets'){
    renderAssetGroup(card,group,pairs.get(first.id));panel.append(card);continue;
   }
   hubDraftCard(card,group,production);
   if(production.topicOf(first)||production.drafts.has(first.draft))panel.append(card);
   else history.append(card);
  }
  if(list==='topics')topicRecovery(panel);
  if(list==='drafts'&&history.childElementCount>1)panel.append(history);
  if(list==='assets'&&(data.contentTrash||[]).some(t=>t.type==='assets')){const trash=el('details');trash.append(el('summary','素材回收区'));for(const entry of data.contentTrash.filter(t=>t.type==='assets')){const line=el('div');line.append(el('p',entry.record.title));const restore=action('恢复',async()=>{try{if(await saveCloud(CreatorReview.restoreAsset(data,entry.id)))render();}catch(error){alert(error.message);}});restore.dataset.dashboardAction='content-trash';restore.setAttribute('aria-label','恢复素材：'+entry.record.title);line.append(restore);trash.append(line);}panel.append(trash);}
 }
}
function renderInlineQa(root){
 const section=el('section');root.append(section);section.append(el('h2','Q&A'),el('p',dashboardOnly?'根据各账号的客户对话积累问答。点击问题看回答，在聊天中告诉我需要补充或修改的内容。':'根据各账号的客户对话积累问答。点击问题看回答，也可以直接编辑。','muted'));
 const search=el('input');search.type='search';search.setAttribute('aria-label','搜索Q&A');search.placeholder='搜索问题、回答或账号';const result=el('div');section.append(search,result);
 function draw(){result.replaceChildren();const items=(data.qaItems||[]).filter(q=>[q.title,q.answer,q.account,q.status].join(' ').includes(search.value.trim()));for(const q of items){const card=el('details');card.append(el('summary',q.title),el('p',[q.account,q.status,q.updated].filter(Boolean).join(' · ')),el('pre',q.answer||'待确认'),action('编辑问答',()=>editInlineQa(section,q)));result.append(card);}if(!items.length)result.append(el('p','暂无问答。可新增问答，或整理账号对话后补充。'));}search.oninput=draw;draw();section.append(action('＋ 新增问答',()=>editInlineQa(section),'primary'));
 const source=el('details');source.append(el('summary','整理对话并更新Q&A'));const prompt=el('textarea');prompt.readOnly=true;prompt.rows=7;prompt.setAttribute('aria-label','整理Q&A任务');prompt.value='请从已登录的小红书后台读取我指定账号和日期范围内可访问的客户对话，先核对账号。读取人生管理系统现有Q&A，按问题去重合并，保留人工修改，写回系统的Q&A页面。隐藏客户昵称与联系方式，不发送客户回复。对话中未答清或互相矛盾的内容列为待确认。向我说明实际读取的账号、日期和范围。';source.append(el('p','复制任务到Codex聊天，并补上账号与日期范围。'),prompt,action('复制整理任务',async()=>{try{await navigator.clipboard.writeText(prompt.value);}catch{prompt.focus();prompt.select();}}));if(!dashboardOnly)section.append(source);
 if(data.qaSettings?.documentUrl){const old=el('details');old.append(el('summary','原文档备份'));const link=el('a','打开以前的Google文档');link.href=data.qaSettings.documentUrl;link.target='_blank';link.rel='noopener noreferrer';old.append(link);section.append(old);}
}
function editInlineQa(section,row={}){
 section.querySelector('.qa-inline-editor')?.remove();const form=el('form','','qa-inline-editor review-form');form.append(el('h3',row.id?'编辑问答':'新增问答'));const fields={};for(const [k,label,type] of [['title','问题','text'],['answer','回答与依据','textarea'],['account','所属平台与账号','text'],['status','确认状态','text']])fields[k]=reviewInput(form,label,type,row[k]||'');fields.title.required=true;const save=el('button','保存问答','primary');save.type='submit';form.append(save,action('取消',()=>{if(dirty&&!confirm('放弃未保存的问答？'))return;dirty=false;form.remove();}));form.onsubmit=async e=>{e.preventDefault();const q={...row,...Object.fromEntries(Object.entries(fields).map(([k,i])=>[k,i.value.trim()])),id:row.id||crypto.randomUUID(),updated:new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date())};const items=row.id?(data.qaItems||[]).map(i=>i.id===row.id?q:i):[q,...(data.qaItems||[])];if(await persist({...data,qaItems:items}))render();};section.append(form);form.scrollIntoView({block:'nearest'});
}

function hubDay(now=new Date()){
 return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(now);
}
function hubDue(day){
 const d=new Date(day+'T00:00:00Z');
 d.setUTCDate(d.getUTCDate()+7);
 return d.toISOString().slice(0,10);
}
function hubPublished(p){return !p.status||p.status==='已发布';}
const hubFields={views:'浏览或播放',likes:'点赞',comments:'评论',saves:'收藏',shares:'分享'};
function hubPending(db,p,today){
 return !!p.reviewDue&&hubPublished(p)&&!db.metrics.some(m=>m.posts===p.id&&m.date>=p.reviewDue&&m.date<=today&&Object.keys(hubFields).some(k=>String(m[k]??'').trim()!==''));
}
function hubDraftGroups(db,{posts,key}=CreatorWorkflow.production(db)){
 return contentGroups(posts,key);
}
function hubRows(db,draft){
 const posts=db.posts.filter(p=>p.draft===draft.id&&p.platform);
 const targets=(draft.publicationTargets||[]).filter(t=>t.platform&&!posts.some(p=>p.platform===t.platform&&(p.account||'')===(t.account||'')));
 const fallback=draft.publishPlatform||draft.title.match(/^【(快手|抖音|小红书|视频号|公众号|闲鱼|YouTube)】/)?.[1];
 if(fallback&&!targets.some(t=>t.platform===fallback)&&!posts.some(p=>p.platform===fallback))targets.push({platform:fallback,account:''});
 return [...targets.map(target=>({target})),...posts.map(post=>({post}))].sort((a,b)=>Number(!!a.post&&hubPublished(a.post))-Number(!!b.post&&hubPublished(b.post)));
}
function hubUpdate(db,draft,row,platform,account,toggle,now){
 const {post,target}=row;
 const active=post&&hubPublished(post);
 if(!platform)throw Error('请先选择平台。');
 if(!account&&!(active&&toggle))throw Error('请先选择或补充账号。');
 if(hubRows(db,draft).some(r=>{
  const t=r.post||r.target;
  return (r.post?r.post.id!==post?.id:t!==target)&&t.platform===platform&&t.account===account;
 }))throw Error('该稿件已有这个平台和账号，请直接使用原记录。');
 const targets=(draft.publicationTargets||[]).filter(t=>t!==target&&!(post&&t.platform===post.platform&&(t.account||'')===(post.account||'')));
 if(!post&&!toggle)targets.push({...target,platform,account});
 const updated={...draft,publicationTargets:targets};
 let next={...db,drafts:db.drafts.map(d=>d.id===draft.id?updated:d)};
 if(account&&!CreatorWorkflow.accountOptions(db,platform).includes(account)){
  next.accountOptions=[...(db.accountOptions||[]),{platform,account}];
 }
 if(!toggle||active){
  next.posts=db.posts.map(p=>p===post?{...p,account,...(toggle?{status:'未发布',reviewDue:null}:{})}:p);
  return next;
 }
 const day=hubDay(now),id=post?.id||crypto.randomUUID();
 next=CreatorWorkflow.publish(next,updated,{postId:post?.id,platform,account,date:day,url:post?.url},id);
 next.posts=next.posts.map(p=>p.id===id?{...p,title:post?.title||draft.title,publishedAt:now.toISOString(),reviewDue:hubDue(day)}:p);
 return next;
}
async function hubWrite(build){
 if(dirty||unsavedPayload||cloudBusy||!cloudReady){alert('请先完成云端同步，再操作。');return false;}
 try{
  if(await saveCloud(build())){render();return true;}
 }catch(e){alert(e.message);}
 return false;
}
function hubDraftDialog(draft,row){
 const source=row.post||row.target;
 const dialog=el('dialog'),head=el('div');
 dialog.setAttribute('aria-label','平台稿件详情');
 dialog.style.cssText='width:min(600px,94vw);max-height:85vh;overflow:auto;overflow-wrap:anywhere;border:1px solid #d5e3dd;border-radius:16px;padding:20px;color:#153c32';
 head.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:12px';
 const published=row.post&&hubPublished(row.post);
 head.append(el('strong',[source.platform||'待选平台',source.account||'待选账号',published?'已发布':'未发布'].join(' · ')),action('关闭',()=>dialog.close()));
 dialog.append(head,el('h3',draft.title));
 if(published){
  const info=[source.date&&source.date+' 发布',source.reviewDue&&(hubPending(data,source,hubDay())?source.reviewDue+' 提醒录入':'已录入')].filter(Boolean);
  if(info.length)dialog.append(el('p',info.join(' · '),'muted'));
 }
 for(const [name,label,type] of lists.drafts.fields){
  if(name==='title'||!draft[name]?.length||type==='url')continue;
  const value=el('p',labelValue(type,draft[name]));
  value.style.cssText='white-space:pre-wrap;line-height:1.75;margin:4px 0 16px';
  dialog.append(el('strong',label),value);
 }
 const links=el('div','','actions');
 links.append(copyPublication(publicationText(source,draft,draft.title)));
 for(const [label,url] of [['图片素材',draft.imageSource],['视频素材',draft.videoSource],['打开帖子',row.post?.url]]){
  if(!/^https?:\/\//i.test(url||''))continue;
  const link=el('a',label);link.href=url;link.target='_blank';link.rel='noopener noreferrer';links.append(link);
 }
 dialog.append(links);
 renderWorkflow(dialog,'drafts',draft);
 if(!dashboardOnly){
  dialog.append(action('编辑内容',()=>{dialog.close();openWorkflow('drafts',draft.id)}),action('删除',async()=>{
   if(data.posts.some(p=>p.draft===draft.id))return alert('该记录已被引用，请先修改关联记录。');
   if(confirm('删除「'+draft.title+'」？')&&await persist({...data,drafts:data.drafts.filter(d=>d.id!==draft.id)})){dialog.close();render();}
  }));
 }else{
  for(const button of dialog.querySelectorAll('.workflow-context > .actions button'))button.remove();
 }
 dialog.addEventListener('click',e=>{if(e.target.closest('.workflow-context button'))dialog.close()},{capture:true});
 dialog.onclose=()=>dialog.remove();document.body.append(dialog);dialog.showModal();
}
function hubDraftCard(card,group,production){
 const first=group[0],topic=data.topics.find(t=>t.id===production.topicOf(first));
 card.append(el('strong',topic?.title||production.drafts.get(first.draft)?.title||first.title));
 for(const post of group){
  const draft=production.drafts.get(post.draft);
  if(draft&&post.platform)hubControls(card,draft,{post});
  else card.append(topicControl([post.platform,post.account,post.title].filter(Boolean).join(' · '),()=>topic?topicPostsDialog(topic,post.platform):draft?hubDraftDialog(draft,{post}):dashboardRecord('posts',post.id)));
 }
}
function hubControls(card,draft,row){
  const source=row.post;
  const line=el('div'),select=el('select');
  line.style.cssText='display:grid;grid-template-columns:auto minmax(0,1fr);gap:8px;align-items:center;margin-top:12px;padding-top:12px;border-top:1px solid #e0ebe6;cursor:pointer';
  line.dataset.recordId=draft.id;
  const open=()=>hubDraftDialog(draft,row);
  line.onclick=e=>{if(!e.target.closest('button,select,option'))open()};
  const pick=(control,label)=>{
   control.dataset.dashboardInput='draft-account';
   control.setAttribute('aria-label',draft.title+' · '+label);
   control.style.cssText='width:auto;min-width:0;max-width:100%;padding:7px 8px;font-size:14px;margin:0;border-radius:8px';
  };
  const platform=source.platform;
   const badge=action(platform,open,'tag');badge.style.cssText='border:0;margin:0;cursor:pointer;padding:7px 9px;min-width:58px;white-space:nowrap';badge.title='查看稿件详情';badge.setAttribute('aria-label','查看'+platform+'稿件详情');badge.dataset.platform=platform;line.append(badge);
  pick(select,(platform||'发布')+'账号');
  function options(){
   select.replaceChildren(new Option('选择账号',''));
   for(const v of new Set([...CreatorWorkflow.accountOptions(data,platform),source.account].filter(Boolean)))select.add(new Option(v,v));
   select.add(new Option('＋ 新账号','__new__'));select.value=(platform==='YouTube'&&data.youtubeDefault)||source.account||'';select.disabled=!platform;
  }
  options();
  const update=(account,toggle)=>hubWrite(()=>hubUpdate(data,draft,row,platform,account,toggle,new Date()));
  select.onchange=async()=>{
   let value=select.value;
   if(value==='__new__')value=prompt('请输入'+platform+'账号名称')?.trim();
   if(!value||value===source.account||!await update(value,false))options();
  };
  line.append(select);card.append(line);
}
function hubEntry(post){
 const dialog=el('dialog'),form=el('form'),fields={};
 dialog.style.cssText='width:min(440px,92vw);max-height:90vh;overflow:auto';
 form.append(el('h3','录入帖子信息'),el('p',[post.platform,post.account,post.title].join(' · ')));
 for(const [key,name] of Object.entries({url:'帖子链接（可选）',...hubFields})){
  const label=el('label',name),input=el('input');
  input.type=key==='url'?'url':'number';input.min='0';input.step='1';
  input.value=key==='url'?post.url||'':'';
  fields[key]=input;label.append(input);form.append(label);
 }
 const submit=el('button','保存','primary');submit.type='submit';
 form.append(submit,action('取消',()=>dialog.close()));
 form.onsubmit=async e=>{
  e.preventDefault();submit.disabled=true;
  const {url,...values}=Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.value.trim()]));
  const saved=await hubWrite(()=>{
   const next=CreatorWorkflow.weeklySave(data,[{posts:post.id,...values}],hubDay(),()=>crypto.randomUUID());
   next.posts=data.posts.map(p=>p.id===post.id?{...p,url}:p);
   return next;
  });
  if(saved)dialog.close();else submit.disabled=false;
 };
 dialog.append(form);document.body.append(dialog);dialog.onclose=()=>dialog.remove();dialog.showModal();
}
function hubReminders(root){
 const today=hubDay();
 root.dataset.reviewDay=today;
 root.querySelector(':scope > .hub-due')?.remove();
 const due=CreatorWorkflow.production(data).posts.filter(p=>hubPending(data,p,today)&&p.reviewDue<=today).sort((a,b)=>a.reviewDue.localeCompare(b.reviewDue));
 if(!due.length)return;
 const box=el('section','','hub-due');box.style.cssText='padding:16px;border:1px solid #edd6a3;background:#fffaf0;border-radius:12px;margin-bottom:16px';
 box.append(el('h3','发布满 7 天 · 待录入 '+due.length+' 篇'));
 for(const post of due){
  const row=el('div'),open=action('录入帖子信息',()=>hubEntry(post),'primary');
  open.dataset.dashboardAction='post-review';
  row.style.cssText='display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin:10px 0';
  row.append(el('span',[post.reviewDue,post.platform,post.account,post.title].filter(Boolean).join(' · ')),open);box.append(row);
 }
 root.prepend(box);
}

function refreshHubDay(){
 if(document.hidden)return;
 for(const root of document.querySelectorAll('#main [data-review-day],#main[data-review-day]')){
  if(root.id==='main'&&tab!=='daily')continue;
  if(root.dataset.reviewDay!==hubDay())hubReminders(root);
 }
}
if(typeof document!=='undefined'){document.addEventListener('visibilitychange',refreshHubDay);setInterval(refreshHubDay,60000);}
