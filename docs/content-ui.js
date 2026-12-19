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
function renderContentHub(root){
 const pairs=new Map();
 for(const topic of data.topics){
  const assets=data.assets.filter(a=>topic.assets?.includes(a.id));
  if(assets.length!==2)continue;
  const draft=data.drafts.find(d=>d.imageSource&&d.videoSource&&d.imageSource!==d.videoSource&&assets.some(a=>a.url===d.imageSource)&&assets.some(a=>a.url===d.videoSource));
  if(draft&&!assets.some(a=>pairs.has(a.id)))for(const asset of assets)pairs.set(asset.id,topic);
 }
 const groups={
  assets:contentGroups(data.assets,a=>pairs.get(a.id)?.id),
  drafts:contentGroups(data.drafts,d=>d.imageSource&&d.videoSource?JSON.stringify([d.imageSource,d.videoSource]):null)
 };
 const page=el('section');root.append(page);page.append(el('h2','内容工作台'),el('p',dashboardOnly?'素材 → 每周选题 → 内容制作；在一页查看内容和关联进度。':'素材 → 每周选题 → 内容制作；在一页查看进度、补充素材并继续制作。','muted'));
 const tools=el('div','','actions');for(const [k,title] of [['assets','素材库'],['topics','每周选题'],['drafts','内容制作']]){const link=el('a',title+' '+(groups[k]||data[k]).length);link.href='#content-'+k;tools.append(link);}page.append(tools);
 const columns=el('div','','content-columns');page.append(columns);
 for(const list of ['assets','topics','drafts']){
  const panel=el('section','','content-panel');panel.id='content-'+list;panel.append(el('h3',lists[list].title),action('＋ 新增'+({assets:'素材',topics:'选题',drafts:'内容'}[list]),()=>openWorkflow(list),'primary'));columns.append(panel);
  let rows=data[list];if(list==='topics'){rows=rows.slice().sort((a,b)=>Number(CreatorWorkflow.topicProgress(data,a).published)-Number(CreatorWorkflow.topicProgress(data,b).published));}
  if(!rows.length)panel.append(el('p','暂无记录。','muted'));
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
    card.append(el('span',first.title),tag);panel.append(card);continue;
   }
   const shared=group.length>1;
   if(shared){
    const owner=list==='assets'?pairs.get(first.id):data.topics.find(t=>t.id===first.topic)||pairs.get(data.assets.find(a=>a.url===first.imageSource)?.id);
    card.append(el('strong',owner?.title||'共用素材'));
   }
   for(const item of group){
   const details=el('details');if(item!==first)details.dataset.recordId=item.id;
   if(shared)details.style.cssText='border-top:1px solid #e0ebe6;margin-top:12px;padding-top:10px';
   details.append(el('summary',item.title));card.append(details);
   if(list==='assets'){const remove=action('删除',async()=>{if(!confirm('将「'+item.title+'」移入素材回收区？'))return;try{if(await saveCloud(CreatorReview.trashAsset(data,item.id,crypto.randomUUID(),new Date().toISOString())))render();}catch(error){alert(error.message);}},'asset-delete');if(shared)remove.style.position='static';remove.dataset.dashboardAction='content-trash';remove.setAttribute('aria-label','删除素材：'+item.title);(shared?details:card).append(remove);}
   if(list==='drafts')renderDraftLabels(card,item);
   const assets=list==='assets'?[item]:item!==first?[]:[{title:'图片素材',url:item.imageSource},{title:'视频素材',url:item.videoSource}];for(const a of assets){if(!/^https?:\/\//i.test(a.url||''))continue;const link=el('a',shared&&list==='assets'?(/封面/.test(a.title)?'打开封面':/成片/.test(a.title)?'打开成片':'打开素材'):a.title+' · 打开素材');link.href=a.url;link.target='_blank';link.rel='noopener noreferrer';if(shared&&list==='drafts')card.insertBefore(link,details);else card.append(link);}
   for(const [name,label,type] of lists[list].fields){if(name==='title'||!item[name]?.length||type==='url')continue;details.append(el('div',label+'：'+labelValue(type,item[name]),type==='area'?'content-note':'meta'));}
   renderWorkflow(details,list,item);details.append(action('编辑'+({assets:'素材',topics:'选题',drafts:'内容'}[list]),()=>openWorkflow(list,item.id)));

   if(list!=='assets')details.append(action('删除',async()=>{const used=list==='assets'?data.topics.some(r=>r.assets?.includes(item.id)):list==='topics'?data.drafts.some(r=>r.topic===item.id):data.posts.some(r=>r.draft===item.id);if(used){alert('该记录已被引用，请先修改关联记录。');return;}if(confirm('删除「'+item.title+'」？')&&await persist({...data,[list]:data[list].filter(r=>r.id!==item.id)}))render();}));
   }
   panel.append(card);
  }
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
