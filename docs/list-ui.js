'use strict';
const listStates=Object.fromEntries(['metrics','posts'].map(name=>[name,{platform:'',account:'',search:'',history:false,sort:'published',direction:'desc',page:0,size:25,selected:new Set()}]));
function showRecord(list,id=null,postId=null){
  if(dashboardOnly){dashboardRecord('posts',postId||(list==='posts'?id:data.metrics.find(m=>m.id===id)?.posts));return;}
  openWorkflow(list,id,postId&&!id?CreatorWorkflow.seed(data,'posts',lookup('posts',postId),list):null);
}
function renderViewsBars(records,state,source){
  const section=el('section','','platform-comparison');section.setAttribute('aria-label','平台与账号浏览量条形图');
  const heading=el('div','','chart-heading');heading.append(el('h3','平台与账号 · 浏览 / 播放量'));
  const range=el('select');range.setAttribute('aria-label','条形图发文日期范围');
  for(const [value,label] of [['all','全部'],['7d','最近7天'],['6m','最近半年']])range.add(new Option(label,value));
  range.value=state.viewsRange||'all';range.onchange=()=>{state.viewsRange=range.value;render();};heading.append(range);section.append(heading);
  const rows=CreatorList.aggregateAccounts(CreatorList.filterPeriod(source,state.viewsRange||'all'),state);
  const total=rows.reduce((sum,row)=>sum+row.total,0),fmt=new Intl.NumberFormat('zh-CN');
  section.append(el('p',(rows.some(row=>row.approximate)?'≈':'')+fmt.format(total)+' 次','chart-total'));
  if(rows.length){
    const scroll=el('div','','views-bars-scroll');scroll.tabIndex=0;scroll.setAttribute('aria-label','按平台和账号比较浏览量，可横向滚动');
    const chart=el('div','','views-bars-chart');chart.style.minWidth=(70+rows.length*150)+'px';
    const maximum=Math.max(1,...rows.map(row=>row.total)),unit=10**Math.floor(Math.log10(maximum)),ceiling=[1,2,5,10].find(step=>step*unit>=maximum)*unit;
    const axis=el('div','','views-y-axis');axis.setAttribute('aria-hidden','true');
    for(let i=0;i<=4;i++){const tick=el('span',fmt.format(ceiling*i/4));tick.style.bottom=(i*25)+'%';axis.append(tick);}
    const plot=el('div','','views-bars-plot');
    for(const row of rows){
      const column=el('div','','views-bar-column'),stage=el('div','','views-bar-stage');
      const bar=el('div','','views-bar');bar.style.height=(row.total/ceiling*100)+'%';bar.setAttribute('aria-hidden','true');
      const value=el('span',row.tracked?(row.approximate?'≈':'')+fmt.format(row.total):'未提供','views-bar-value');bar.append(value);stage.append(bar);
      const label=el('div','','views-bar-label');label.append(el('strong',row.platform),el('span',row.account));
      column.setAttribute('aria-label',row.name+'：'+(row.tracked?(row.approximate?'约':'')+fmt.format(row.total)+' 次':'未提供浏览量'));
      column.append(stage,label);plot.append(column);
    }
    chart.append(axis,plot);scroll.append(chart);section.append(scroll);
  }else section.append(el('p','所选发文范围暂无内容。'));
  section.append(el('p','横轴：平台与账号；纵轴：浏览 / 播放量。按发文日期筛选，默认全部；每篇取最近一次有效统计，历史累计记录不重复相加。','chart-help'));records.append(section);
}
function renderListTable(records){
  const state=listStates.posts,view=tab;
  const reset=()=>{state.page=0;state.selected.clear();render();};
  const platformTabs=el('div','','platform-tabs');platformTabs.setAttribute('aria-label','平台视图');
  const platforms=[...new Set(['公众号','小红书','闲鱼','抖音','视频号',...data.posts.map(post=>(post.platform||'').trim()).filter(Boolean)])];
  for(const name of ['',...platforms]){
    const button=action(name||'全部平台',()=>{state.platform=name;state.account='';reset();},state.platform===name?'platform-selected':'');button.setAttribute('aria-pressed',String(state.platform===name));button.dataset.platform=name;platformTabs.append(button);
  }
  records.append(platformTabs);
  const tools=el('div','','list-tools');
  const account=el('select');account.setAttribute('aria-label','筛选账号');account.add(new Option('全部账号',''));
  for(const [key,label] of CreatorList.accounts([...data.posts,...(data.accountOptions||[])],state.platform))account.add(new Option(label,key));
  account.value=state.account;account.onchange=()=>{state.account=account.value;reset();};tools.append(account);
  const search=el('input');search.type='search';search.placeholder='搜索标题、账号';search.setAttribute('aria-label','搜索内容');search.value=state.search;
  search.onchange=()=>{state.search=search.value;reset();};search.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();state.search=search.value;reset();}};tools.append(search);
  const sorting=el('select');sorting.setAttribute('aria-label','排序方式');
  for(const [value,label] of [['published','发布时间'],['views','浏览 / 播放'],['likes','点赞'],['savesShares','收藏＋分享']])sorting.add(new Option(label,value));
  sorting.value=state.sort;sorting.onchange=()=>{state.sort=sorting.value;reset();};tools.append(sorting);
  tools.append(action(state.direction==='desc'?'降序 ↓':'升序 ↑',()=>{state.direction=state.direction==='desc'?'asc':'desc';reset();}));
  {
    const mode=el('select');mode.setAttribute('aria-label','统计记录范围');mode.add(new Option('每篇最新数据','latest'));mode.add(new Option('全部历史记录','history'));mode.value=state.history?'history':'latest';mode.onchange=()=>{state.history=mode.value==='history';reset();};tools.append(mode);
  }
  tools.append(action('＋ 登记发布',()=>showRecord('posts'),'primary new-record'),action('＋ 录入数据',()=>showRecord('metrics')));
  tools.append(action(reviewVisible?'收起帖子复盘':'展开帖子复盘',()=>{reviewVisible=!reviewVisible;render()}));
  records.append(tools);
  if(state.dateFrom||state.dateTo)records.append(action('发文范围：'+(state.dateFrom||'不限')+' 至 '+(state.dateTo||'不限')+' · 清除',()=>{state.dateFrom='';state.dateTo='';reset();}));
  const production=CreatorWorkflow.production(data);
  const source={...data,posts:production.posts};
  if(!state.platform)renderViewsBars(records,state,source);
  if(data.workflowTrash?.length){
    const trash=el('details');trash.append(el('summary','帖子回收区 · '+data.workflowTrash.length+' 批'));
    for(const batch of data.workflowTrash){
      const line=el('p',batch.posts.map(p=>[p.platform,p.account,p.title].filter(Boolean).join(' · ')).join('、')+' ');
      const restore=action('恢复',()=>hubWrite(()=>CreatorWorkflow.restorePosts(data,batch.id)));
      restore.dataset.dashboardAction='post-review';line.append(restore);trash.append(line);
    }
    records.append(trash);
  }
  const rows=CreatorList.selectRows(source,{...state,history:state.history});
  if(reviewVisible&&!state.history)renderPostReviews(records,rows);
  const pages=Math.max(1,Math.ceil(rows.length/state.size));state.page=Math.min(state.page,pages-1);
  const pageRows=rows.slice(state.page*state.size,(state.page+1)*state.size);
  records.append(el('p','共 '+new Set(rows.map(row=>production.key(row.post))).size+' 篇内容 · '+rows.length+' 行'+(state.history?' · 按统计日期展开':' · 每篇显示最新一次统计'),'list-count'));
  const batch=el('div','','batch-tools');
  batch.append(el('span','已选 '+state.selected.size+' 篇'));
  const batchAccount=el('select');batchAccount.setAttribute('aria-label','批量设置账号');batchAccount.add(new Option('请选择平台与账号',''));for(const pair of CreatorWorkflow.accountPairs(data,state.platform))batchAccount.add(new Option(pair.platform+' · '+pair.account,JSON.stringify(pair)));batch.append(batchAccount);
  const assign=action('设置账号',async()=>{
    if(!batchAccount.value||!state.selected.size){alert('请先选择内容并选择账号。');return;}const pair=JSON.parse(batchAccount.value);
    if(data.posts.some(post=>state.selected.has(post.id)&&post.platform!==pair.platform)){alert('所选帖子与账号的平台不同，请按平台分别设置。');return;}
    if(await persist({...data,posts:data.posts.map(post=>state.selected.has(post.id)?{...post,account:pair.account}:post)})){state.selected.clear();render();}
  });batch.append(assign);
  batch.append(action('删除所选帖子与统计',async()=>{
    const posts=data.posts.filter(post=>state.selected.has(post.id));
    if(!posts.length){alert('请先勾选帖子。');return;}
    if(!confirm('将移除以下 '+posts.length+' 篇帖子及全部对应统计：\n'+posts.map(post=>post.title).join('\n')+'\n可在每日工作台恢复。继续？'))return;
    try{const next=CreatorWorkflow.removePosts(data,posts.map(post=>post.id),crypto.randomUUID());if(await persist(next)){state.selected.clear();render();}}catch(error){alert(error.message);}
  }));records.append(batch);
  const scroll=el('div','','table-scroll');scroll.tabIndex=0;scroll.setAttribute('aria-label','内容数据列表，可横向滚动');
  const table=el('table','','data-table');const caption=el('caption','数据一览');caption.className='sr-only';table.append(caption);
  const head=el('thead'),header=el('tr');head.append(header);table.append(head);
  const fixed=[['title','笔记标题'],['account','账号'],['platform','平台'],['date','发布时间']];
  const available=[['views','浏览 / 播放'],['likes','点赞'],['comments','评论'],['savesShares','收藏＋分享']].filter(([key])=>rows.some(row=>row.metric?.[key]!=null&&row.metric[key]!==''));
  const fields=[...fixed,...available];if(state.history)fields.push(['recorded','统计日期']);
  const allHead=el('th');allHead.scope='col';const all=el('input');all.type='checkbox';all.setAttribute('aria-label','选择本页内容');all.checked=pageRows.length>0&&pageRows.every(row=>state.selected.has(row.post.id));all.onchange=()=>{for(const row of pageRows){if(all.checked)state.selected.add(row.post.id);else state.selected.delete(row.post.id);}render();};allHead.append(all);header.append(allHead);
  for(const [field,label] of fields){const th=el('th',label);th.scope='col';if(field==='title')th.className='title-cell';header.append(th);}
  const body=el('tbody');table.append(body);
  const number=new Intl.NumberFormat('zh-CN');
  for(const {post,metric} of pageRows){
    const tr=el('tr');const choose=el('td');const check=el('input');check.type='checkbox';check.setAttribute('aria-label','选择 '+post.title);check.checked=state.selected.has(post.id);check.onchange=()=>{if(check.checked)state.selected.add(post.id);else state.selected.delete(post.id);render();};choose.append(check);tr.append(choose);
    for(const [field] of fields){
      const cell=el('td');
      if(field==='title'){
        cell.className='title-cell';const title=action(post.title,()=>showRecord('posts',post.id),'title-button');title.title='点击编辑发布记录：'+post.title;cell.append(title);
      }else if(['status','account','category','platform'].includes(field)){const tag=el('span',post[field]||(field==='account'?'未分配账号':'—'),'tag tag-'+field);if(field==='platform')tag.dataset.platform=post.platform||'';cell.append(tag);}
      else if(field==='date')cell.textContent=post.publishedAt?new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(post.publishedAt)):post.date||'—';
      else if(field==='recorded')cell.textContent=metric?.date||'未记录';
      else{
        cell.className='number-cell';const value=metric?.[field];let text=value==null||value===''?'—':Number.isFinite(Number(value))?number.format(Number(value)):value;
        if(field==='views'&&metric?.notes?.includes('非精确计数')){text='≈'+text;cell.title='后台简写值的近似换算，详见备注';}
        const editMetric=action(text,()=>showRecord('metrics',metric?.id||null,post.id),'metric-edit-button');editMetric.setAttribute('aria-label','编辑统计：'+post.title+' · '+fields.find(([key])=>key===field)[1]+' '+text);cell.append(editMetric);
      }
      tr.append(cell);
    }
    body.append(tr);
  }
  if(!pageRows.length){const tr=el('tr'),cell=el('td','没有符合筛选条件的内容。');cell.colSpan=fields.length+1;tr.append(cell);body.append(tr);}
  scroll.append(table);records.append(scroll);
  const pager=el('div','','list-pager');const previous=action('上一页',()=>{state.page--;render();});previous.disabled=state.page===0;const next=action('下一页',()=>{state.page++;render();});next.disabled=state.page>=pages-1;
  const size=el('select');size.setAttribute('aria-label','每页行数');for(const value of [25,50,100])size.add(new Option('每页 '+value+' 行',String(value)));size.value=String(state.size);size.onchange=()=>{state.size=Number(size.value);state.page=0;render();};
  pager.append(el('span','第 '+(state.page+1)+' / '+pages+' 页'),size,previous,next);records.append(pager);
  
}
