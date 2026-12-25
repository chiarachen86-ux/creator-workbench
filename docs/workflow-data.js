(function(root){
  'use strict';
  const names=['assets','topics','drafts','posts','metrics','customers'];
  const find=(data,list,id)=>(data[list]||[]).find(row=>row.id===id);
  function parents(data,list,row){
    if(!row)return [];
    const links=list==='topics'?(row.assets||[]).map(id=>['assets',id]):list==='drafts'?[['topics',row.topic]]:list==='posts'?[['drafts',row.draft]]:['metrics','customers'].includes(list)?[['posts',row.posts]]:[];
    return links.map(([type,id])=>[type,find(data,type,id)]).filter(([,record])=>record);
  }
  function related(data,list,row){
    const result=Object.fromEntries(names.map(name=>[name,[]]));if(!row)return result;
    let anchor=[list,row];const seen=new Set();
    function upstream(type,record){
      const key=type+':'+record.id;if(seen.has(key))return;seen.add(key);result[type].push(record);
      if(names.indexOf(type)<names.indexOf(anchor[0]))anchor=[type,record];
      for(const [parent,item] of parents(data,type,record))upstream(parent,item);
    }
    upstream(list,row);
    // Shared material must not pull unrelated topics into the current campaign.
    if(result.topics.length)anchor=['topics',result.topics[0]];
    function downstream(type,record){
      if(!result[type].some(item=>item.id===record.id))result[type].push(record);
      const childTypes=type==='assets'?['topics']:type==='topics'?['drafts']:type==='drafts'?['posts']:type==='posts'?['metrics','customers']:[];
      for(const child of childTypes)for(const item of data[child]||[]){
        if(parents(data,child,item).some(([parent,value])=>parent===type&&value.id===record.id))downstream(child,item);
      }
      if(type==='topics'&&record.publishedPost){
        const post=find(data,'posts',record.publishedPost);
        if(post){const draft=find(data,'drafts',post.draft);if(draft&&!result.drafts.some(item=>item.id===draft.id))result.drafts.push(draft);downstream('posts',post);}
      }
    }
    downstream(...anchor);for(const name of names)result[name]=result[name].filter(item=>item.id);return result;
  }
  function seed(data,from,row,to,today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date())){
    if(from==='assets'&&to==='topics')return {title:row.title,assets:[row.id],date:today};
    if(from==='topics'&&to==='drafts'){
      const materials=(row.assets||[]).map(id=>find(data,'assets',id)).filter(Boolean);
      return {topic:row.id,title:row.title,imageSource:materials.find(item=>item.type==='照片'&&item.url)?.url||'',videoSource:materials.find(item=>item.type==='视频'&&item.url)?.url||''};
    }
    if(from==='drafts'&&to==='posts')return {draft:row.id,title:row.title,date:today};
    if(from==='posts'&&to==='metrics')return {posts:row.id,date:today};
    if(from==='posts'&&to==='customers')return {posts:row.id};
    throw new Error('不支持的流程转换');
  }
  function publish(data,draft,fields,newId){
    const platform=(fields.platform||'').trim(),account=(fields.account||'').trim();
    if(!platform)throw new Error('请选择发布平台。');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(fields.date||''))throw new Error('请填写实际发布日期。');
    const candidates=data.posts.filter(post=>post.draft===draft.id&&post.platform===platform&&(post.account||'').trim()===account);
    if(candidates.length>1)throw new Error('同一稿件、平台和账号存在多条发布记录，请先在发布台账核对。');
    const selected=fields.postId?data.posts.find(post=>post.id===fields.postId&&post.draft===draft.id):null;
    if(fields.postId&&!selected)throw new Error('原发布记录不存在，请重新读取云端。');
    if(selected&&candidates.some(post=>post.id!==selected.id))throw new Error('该平台与账号已有发布记录，请选择已有记录。');
    const old=selected||candidates[0];
    const post={...old,id:old?.id||newId,draft:draft.id,title:draft.title,platform,account,date:fields.date,url:fields.url||'',status:'已发布'};
    return {...data,posts:old?data.posts.map(item=>item.id===old.id?post:item):[post,...data.posts]};
  }
  function weekRange(today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date()),recent=false){
    const end=new Date(today+'T00:00:00Z'),start=new Date(end);
    if(recent)start.setUTCDate(start.getUTCDate()-6);
    else{start.setUTCDate(start.getUTCDate()-(start.getUTCDay()+6)%7-7);end.setTime(start.getTime());end.setUTCDate(end.getUTCDate()+6);}
    return {from:start.toISOString().slice(0,10),to:end.toISOString().slice(0,10)};
  }
  function weeklySave(data,entries,date,idFactory){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw new Error('请选择统计记录日期。');
    const fields=['views','likes','comments','saves','shares'],next={...data,metrics:data.metrics.slice()};let count=0;
    for(const entry of entries){
      const post=find(data,'posts',entry.posts);if(!post)throw new Error('关联帖子不存在。');
      const values=Object.fromEntries(fields.filter(key=>entry[key]!==''&&entry[key]!=null).map(key=>[key,String(entry[key])]));
      if(!Object.keys(values).length)continue;
      if(Object.values(values).some(value=>!/^\d+$/.test(value)||!Number.isSafeInteger(Number(value))))throw new Error('请填写大于或等于0的整数。');
      const same=next.metrics.filter(metric=>metric.posts===post.id&&metric.date===date);
      if(same.length>1)throw new Error('该帖子同日有多条统计，请先核对。');
      const old=same[0],metric={...old,...values,id:old?.id||idFactory(),posts:post.id,date,title:post.title+' · '+date};
      if(old)next.metrics[next.metrics.indexOf(old)]=metric;else next.metrics.push(metric);count++;
    }
    if(!count)throw new Error('请至少填写一篇帖子的真实数据。');
    next.workflowMeta={...data.workflowMeta,weeklyEntryDate:new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date())};return next;
  }
  function removePosts(data,ids,id){
    const selected=new Set(ids),posts=data.posts.filter(post=>selected.has(post.id));
    if(!posts.length)throw new Error('请先选择要删除的帖子。');
    if(data.customers.some(customer=>selected.has(customer.posts)))throw new Error('所选帖子有关联客户，请先核对客户来源后再删除。');
    const metrics=data.metrics.filter(metric=>selected.has(metric.posts));
    const batch={id,deletedAt:new Date().toISOString(),posts,metrics};
    return {...data,posts:data.posts.filter(post=>!selected.has(post.id)),metrics:data.metrics.filter(metric=>!selected.has(metric.posts)),workflowTrash:[...(data.workflowTrash||[]),batch]};
  }
  function restorePosts(data,id){
    const batch=(data.workflowTrash||[]).find(item=>item.id===id);if(!batch)throw new Error('删除记录不存在。');
    for(const list of ['posts','metrics'])if(batch[list].some(row=>data[list].some(item=>item.id===row.id)))throw new Error('相同记录已存在，请先核对，未覆盖现有数据。');
    if(batch.posts.some(p=>p.draft&&data.posts.some(q=>q.draft===p.draft&&q.platform===p.platform&&q.account===p.account)))throw new Error('该稿件在相同平台和账号已有新记录，请先核对。');
    return {...data,posts:[...data.posts,...batch.posts],metrics:[...data.metrics,...batch.metrics],workflowTrash:data.workflowTrash.filter(item=>item.id!==id)};
  }
  function accountOptions(data,platform){
    if(!platform)return [];
    return [...new Set([...(data.accountOptions||[]),...data.posts].filter(row=>row.platform===platform).map(row=>(row.account||'').trim()).filter(Boolean))];
  }
  function accountPairs(data,platform=''){
    const pairs=new Map();
    for(const row of [...(data.accountOptions||[]),...data.posts]){
      if(!row.platform||!row.account||(platform&&row.platform!==platform))continue;
      const pair={platform:row.platform,account:row.account.trim()};if(pair.account)pairs.set(JSON.stringify([pair.platform,pair.account]),pair);
    }
    return [...pairs.values()];
  }
  function topicProgress(data,topic){
    const drafts=data.drafts.filter(draft=>draft.topic===topic.id);
    const posts=data.posts.filter(post=>(post.id===topic.publishedPost||drafts.some(draft=>draft.id===post.draft))&&(!post.status||post.status==='已发布'));
    const published=topic.publicationState==='已发布'||(topic.publicationState!=='未发布'&&posts.length>0);
    return {published,produced:drafts.length>0||published,posts};
  }
  // Keep the platform post IDs intact: metrics and follow-ups reference them.
  function production(data){
    const drafts=new Map(data.drafts.map(d=>[d.id,d]));
    const linked=new Map(data.topics.filter(t=>t.publishedPost).map(t=>[t.publishedPost,t.id]));
    const topicOf=p=>drafts.get(p.draft)?.topic||linked.get(p.id);
    const key=p=>topicOf(p)?'topic:'+topicOf(p):drafts.has(p.draft)?'draft:'+p.draft:'post:'+p.id;
    const posts=data.posts.filter(p=>!p.status||p.status==='已发布');
    return {posts,key,topicOf,drafts};
  }
  function weeklySummary(data,today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date())){
    const first=new Date(today+'T00:00:00Z');first.setUTCDate(first.getUTCDate()-(first.getUTCDay()+6)%7);const last=new Date(first);last.setUTCDate(last.getUTCDate()+6);
    const from=first.toISOString().slice(0,10),to=last.toISOString().slice(0,10),inside=day=>day&&day>=from&&day<=to;
    const pending=data.topics.filter(topic=>inside(topic.date)&&!topicProgress(data,topic).published);
    const {posts,key}=production(data);
    const published=posts.filter(post=>{const date=post.publishedAt?new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date(post.publishedAt)):post.date;return (!post.status||post.status==='已发布')&&inside(date);});
    const customers=data.customers.filter(customer=>customer.next&&customer.next<=today&&customer.status!=='已关闭');
    return {from,to,pending,published:[...new Map(published.map(p=>[key(p),p])).values()],customers};
  }
  root.CreatorWorkflow={production,related,seed,parents,publish,weekRange,weeklySave,removePosts,restorePosts,accountOptions,accountPairs,topicProgress,weeklySummary};
  if(typeof module!=='undefined')module.exports=root.CreatorWorkflow;
})(typeof window!=='undefined'?window:globalThis);
