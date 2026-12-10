'use strict';
const listStates=Object.fromEntries(['metrics','posts'].map(name=>[name,{platform:'',account:'',search:'',history:false,sort:'published',direction:'desc',chartMetric:'impressions',page:0,size:25,selected:new Set()}]));
function showRecord(list,id=null,postId=null){
  if(dirty&&!confirm('有尚未保存的编辑，切换会关闭编辑内容。继续？'))return;
  dirty=false;
  tab=list;edit=id;render();
  const panel=by('record-editor');if(panel){panel.showModal();}
  if(postId)by('main').querySelector('[name=posts]').value=postId;
}
function renderPlatformComparison(records,state){
  const section=el('section','','platform-comparison');section.setAttribute('aria-label','各平台数据对比图');
  const heading=el('div','','chart-heading');heading.append(el('h3','各平台'+(state.chartMetric==='views'?'浏览 / 播放量':'曝光量')));
  const metric=el('select');metric.setAttribute('aria-label','图表统计指标');metric.add(new Option('曝光量','impressions'));metric.add(new Option('浏览 / 播放量','views'));metric.value=state.chartMetric;metric.onchange=()=>{state.chartMetric=metric.value;render();};heading.append(metric);section.append(heading);
  const rows=CreatorList.aggregatePlatforms(data,state,state.chartMetric);const tracked=rows.reduce((sum,row)=>sum+row.tracked,0);const posts=rows.reduce((sum,row)=>sum+row.posts,0);const total=rows.reduce((sum,row)=>sum+row.total,0);const fmt=new Intl.NumberFormat('zh-CN');const approx=rows.some(row=>row.approximate);
  section.append(el('p',tracked?(approx?'≈':'')+fmt.format(total)+' 次 · 已记录 '+tracked+' / '+posts+' 篇':'暂无已提供的'+(state.chartMetric==='views'?'浏览 / 播放量':'曝光量'),'chart-total'));
  const scale=Math.max(1,...rows.map(row=>row.total));
  for(const row of rows){
    const line=el('div','','platform-chart-row');const label=el('div','','platform-chart-label');
    label.append(el('strong',row.name),el('span',row.tracked?(row.approximate?'≈':'')+fmt.format(row.total):'未提供'+(state.chartMetric==='views'?'浏览 / 播放量':'曝光量')));line.append(label);
    const track=el('div','',row.tracked?'platform-chart-track':'platform-chart-track unavailable');track.setAttribute('aria-hidden','true');const bar=el('div','','platform-chart-bar');bar.style.width=(row.tracked?100*row.total/scale:0)+'%';track.append(bar);line.append(track);
    const dates=row.dates.length?(row.dates[0]===row.dates.at(-1)?row.dates[0]:row.dates[0]+' 至 '+row.dates.at(-1)):'未提供';
    line.append(el('small','覆盖 '+row.tracked+' / '+row.posts+' 篇 · 统计记录日期 '+dates));section.append(line);
  }
  section.append(el('p','随平台、账号和搜索筛选。每篇取最近一次填写该指标的记录；缺失值不计作 0，历史累计记录不重复相加。','chart-help'));records.append(section);
}
function renderListTable(records){
  const state=listStates[tab],view=tab;
  const reset=()=>{state.page=0;state.selected.clear();render();};
  const platformTabs=el('div','','platform-tabs');platformTabs.setAttribute('aria-label','平台视图');
  const platforms=[...new Set(['公众号','小红书','抖音','视频号',...data.posts.map(post=>(post.platform||'').trim()).filter(Boolean)])];
  for(const name of ['',...platforms]){
    const button=action(name||'全部平台',()=>{state.platform=name;state.account='';reset();},state.platform===name?'platform-selected':'');button.setAttribute('aria-pressed',String(state.platform===name));platformTabs.append(button);
  }
  records.append(platformTabs);
  const tools=el('div','','list-tools');
  const account=el('select');account.setAttribute('aria-label','筛选账号');account.add(new Option('全部账号',''));
  for(const [key,label] of CreatorList.accounts(data.posts,state.platform))account.add(new Option(label,key));
  account.value=state.account;account.onchange=()=>{state.account=account.value;reset();};tools.append(account);
  const search=el('input');search.type='search';search.placeholder='搜索标题、账号';search.setAttribute('aria-label','搜索内容');search.value=state.search;
  search.onchange=()=>{state.search=search.value;reset();};search.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();state.search=search.value;reset();}};tools.append(search);
  const sorting=el('select');sorting.setAttribute('aria-label','排序方式');
  for(const [value,label] of [['published','发布时间'],['views','浏览 / 播放'],['likes','点赞'],['shares','分享']])sorting.add(new Option(label,value));
  sorting.value=state.sort;sorting.onchange=()=>{state.sort=sorting.value;reset();};tools.append(sorting);
  tools.append(action(state.direction==='desc'?'降序 ↓':'升序 ↑',()=>{state.direction=state.direction==='desc'?'asc':'desc';reset();}));
  if(view==='metrics'){
    const mode=el('select');mode.setAttribute('aria-label','统计记录范围');mode.add(new Option('每篇最新数据','latest'));mode.add(new Option('全部历史记录','history'));mode.value=state.history?'history':'latest';mode.onchange=()=>{state.history=mode.value==='history';reset();};tools.append(mode);
  }
  tools.append(action(view==='metrics'?'＋ 新增数据':'＋ 新建内容',()=>showRecord(view),'primary new-record'));
  records.append(tools);
  if(view==='metrics')renderPlatformComparison(records,state);
  const rows=CreatorList.selectRows(data,{...state,history:view==='metrics'&&state.history});
  const pages=Math.max(1,Math.ceil(rows.length/state.size));state.page=Math.min(state.page,pages-1);
  const pageRows=rows.slice(state.page*state.size,(state.page+1)*state.size);
  records.append(el('p','共 '+new Set(rows.map(row=>row.post.id)).size+' 篇内容 · '+rows.length+' 行'+(state.history&&view==='metrics'?' · 按统计日期展开':' · 每篇显示最新一次统计'),'list-count'));
  const batch=el('div','','batch-tools');
  batch.append(el('span','已选 '+state.selected.size+' 篇'));
  const batchAccount=el('input');batchAccount.placeholder='为所选内容填写账号';batchAccount.setAttribute('aria-label','批量设置账号');batch.append(batchAccount);
  const assign=action('设置账号',async()=>{
    const name=batchAccount.value.trim();if(!name||!state.selected.size){alert('请先选择内容并填写账号。');return;}
    if(await persist({...data,posts:data.posts.map(post=>state.selected.has(post.id)?{...post,account:name}:post)})){state.selected.clear();render();}
  });batch.append(assign);records.append(batch);
  const scroll=el('div','','table-scroll');scroll.tabIndex=0;scroll.setAttribute('aria-label','内容数据列表，可横向滚动');
  const table=el('table','','data-table');const caption=el('caption',view==='metrics'?'多平台账号内容数据':'多平台账号发布台账');caption.className='sr-only';table.append(caption);
  const head=el('thead'),header=el('tr');head.append(header);table.append(head);
  const fixed=[['title','笔记标题'],['account','账号'],['platform','平台'],['date','发布时间']];
  const available=[['views','浏览 / 播放'],['likes','点赞'],['heartLikes','爱心赞'],['thumbLikes','拇指赞'],['comments','评论'],['messages','留言'],['saves','收藏'],['shares','分享']].filter(([key])=>rows.some(row=>row.metric?.[key]!=null&&row.metric[key]!==''));
  const fields=[...fixed,...available];if(view==='metrics'&&state.history)fields.push(['recorded','统计日期']);
  const allHead=el('th');allHead.scope='col';const all=el('input');all.type='checkbox';all.setAttribute('aria-label','选择本页内容');all.checked=pageRows.length>0&&pageRows.every(row=>state.selected.has(row.post.id));all.onchange=()=>{for(const row of pageRows){if(all.checked)state.selected.add(row.post.id);else state.selected.delete(row.post.id);}render();};allHead.append(all);header.append(allHead);
  for(const [field,label] of fields){const th=el('th',label);th.scope='col';if(field==='title')th.className='title-cell';header.append(th);}
  const actionsHead=el('th','操作');actionsHead.scope='col';header.append(actionsHead);
  const body=el('tbody');table.append(body);
  const number=new Intl.NumberFormat('zh-CN');
  for(const {post,metric} of pageRows){
    const tr=el('tr');const choose=el('td');const check=el('input');check.type='checkbox';check.setAttribute('aria-label','选择 '+post.title);check.checked=state.selected.has(post.id);check.onchange=()=>{if(check.checked)state.selected.add(post.id);else state.selected.delete(post.id);render();};choose.append(check);tr.append(choose);
    for(const [field] of fields){
      const cell=el('td');
      if(field==='title'){
        cell.className='title-cell';const title=action(post.title,()=>showRecord('posts',post.id),'title-button');title.title=post.title;cell.append(title);
      }else if(['status','account','category','platform'].includes(field))cell.append(el('span',post[field]||(field==='account'?'未分配账号':'—'),'tag tag-'+field));
      else if(field==='date')cell.textContent=post.publishedAt?new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(post.publishedAt)):post.date||'—';
      else if(field==='recorded')cell.textContent=metric?.date||'未记录';
      else{
        cell.className='number-cell';const value=metric?.[field];cell.textContent=value==null||value===''?'—':Number.isFinite(Number(value))?number.format(Number(value)):value;
        if(field==='views'&&metric?.notes?.includes('非精确计数')){cell.textContent='≈'+cell.textContent;cell.title='后台简写值的近似换算，详见备注';}
      }
      tr.append(cell);
    }
    const controls=el('td','','row-controls');
    controls.append(action(metric?'编辑数据':'记录数据',()=>showRecord('metrics',metric?.id||null,post.id)),action('编辑内容',()=>showRecord('posts',post.id)));
    if(metric?.notes){const notes=el('details');notes.append(el('summary','备注'),el('p',metric.notes));controls.append(notes);}
    body.append(tr);tr.append(controls);
  }
  if(!pageRows.length){const tr=el('tr'),cell=el('td','没有符合筛选条件的内容。');cell.colSpan=fields.length+2;tr.append(cell);body.append(tr);}
  scroll.append(table);records.append(scroll);
  const pager=el('div','','list-pager');const previous=action('上一页',()=>{state.page--;render();});previous.disabled=state.page===0;const next=action('下一页',()=>{state.page++;render();});next.disabled=state.page>=pages-1;
  const size=el('select');size.setAttribute('aria-label','每页行数');for(const value of [25,50,100])size.add(new Option('每页 '+value+' 行',String(value)));size.value=String(state.size);size.onchange=()=>{state.size=Number(size.value);state.page=0;render();};
  pager.append(el('span','第 '+(state.page+1)+' / '+pages+' 页'),size,previous,next);records.append(pager);
  
}
