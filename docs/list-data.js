(function(root){
  'use strict';
  const clean=value=>String(value||'').trim();
  const accountKey=post=>JSON.stringify([clean(post.platform),clean(post.account)]);
  function filterPeriod(data,period='all',today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date())){
    if(period==='all')return data;
    const end=new Date(today+'T00:00:00Z'),start=new Date(end);
    if(period==='7d')start.setUTCDate(start.getUTCDate()-6);
    else if(period==='6m'){
      const day=start.getUTCDate();start.setUTCDate(1);start.setUTCMonth(start.getUTCMonth()-6);
      const last=new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+1,0)).getUTCDate();start.setUTCDate(Math.min(day,last));
    }else throw new Error('不支持的日期范围');
    const from=start.toISOString().slice(0,10);
    return {...data,posts:data.posts.filter(post=>{
      const date=post.publishedAt?new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date(post.publishedAt)):post.date;
      return date&&date>=from&&date<=today;
    })};
  }
  // Prefer an explicitly saved unified value (including zero). Legacy aliases
  // describe the same counter, so choose one value rather than adding them.
  function unifiedMetric(metric){
    if(!metric)return metric;
    const result={...metric};
    for(const [field,aliases] of [['likes',['heartLikes','thumbLikes']],['comments',['messages']]]){
      if(result[field]!=null&&result[field]!=='')continue;
      const values=aliases.map(key=>metric[key]).filter(value=>value!=null&&value!==''&&Number.isSafeInteger(Number(value))&&Number(value)>=0);
      if(values.length)result[field]=String(Math.max(...values.map(Number)));
    }
    const engagement=[metric.saves,metric.shares].filter(value=>value!=null&&value!==''&&Number.isSafeInteger(Number(value))&&Number(value)>=0);
    if(engagement.length)result.savesShares=String(engagement.reduce((sum,value)=>sum+Number(value),0));
    return result;
  }
  function selectRows(data,{platform='',account='',search='',history=false,sort='published',direction='desc',dateFrom='',dateTo=''}={}){
    const grouped=new Map();
    for(const metric of data.metrics){const entries=grouped.get(metric.posts)||[];entries.push(metric);grouped.set(metric.posts,entries);}
    let rows=[];
    for(const post of data.posts){
      if(dateFrom||dateTo){const day=post.publishedAt?new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date(post.publishedAt)):post.date||'';if(!day||(dateFrom&&day<dateFrom)||(dateTo&&day>dateTo))continue;}
      if(platform&&clean(post.platform)!==platform)continue;
      if(account&&accountKey(post)!==account)continue;
      if(search&&![post.title,post.account,post.platform].some(value=>clean(value).toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())))continue;
      const entries=(grouped.get(post.id)||[]).slice().sort((a,b)=>(b.date||'').localeCompare(a.date||'')||a.id.localeCompare(b.id));
      for(const metric of history?entries.length?entries:[null]:[entries[0]||null])rows.push({post,metric:unifiedMetric(metric)});
    }
    const factor=direction==='asc'?1:-1;
    rows.sort((a,b)=>{
      if(['views','likes','shares','savesShares','impressions'].includes(sort)){
        const value=row=>row.metric?.[sort]==null||row.metric[sort]===''?null:Number(row.metric[sort]);
        const av=value(a),bv=value(b);
        if(av===null&&bv!==null)return 1;if(bv===null&&av!==null)return -1;
        if(av!==bv)return factor*((av||0)-(bv||0));
      }else{
        const key=sort==='recorded'?row=>row.metric?.date||'':row=>row.post.date||'';
        const result=key(a).localeCompare(key(b));if(result)return factor*result;
      }
      return a.post.id.localeCompare(b.post.id);
    });
    return rows;
  }
  function accounts(posts,platform=''){
    const options=new Map();
    for(const post of posts){if(platform&&clean(post.platform)!==platform)continue;options.set(accountKey(post),[clean(post.platform)||'未填平台',clean(post.account)||'未分配账号'].join(' · '));}
    return [...options].sort((a,b)=>a[1].localeCompare(b[1],'zh-CN'));
  }
  function aggregatePlatforms(data,filters={},field='impressions',byAccount=false){
    if(!['impressions','views'].includes(field))throw new Error('不支持的图表指标');
    const selected=new Set(selectRows(data,{...filters,history:false}).map(row=>row.post.id));
    const latest=new Map();
    for(const metric of data.metrics){
      const raw=metric[field];if(raw==null||raw==='')continue;
      const value=Number(raw);if(!Number.isSafeInteger(value)||value<0)continue;
      const old=latest.get(metric.posts);if(!old||(metric.date||'')>(old.date||''))latest.set(metric.posts,metric);
    }
    const platforms=new Map();
    for(const post of data.posts){
      if(!selected.has(post.id)||(post.status&&post.status!=='已发布'))continue;
      const platform=clean(post.platform)||'未填平台',account=clean(post.account)||'未分配账号';
      const name=byAccount?platform+' · '+account:platform,key=byAccount?accountKey(post):platform;
      const group=platforms.get(key)||{name,platform,account:byAccount?account:undefined,total:0,tracked:0,posts:0,dates:[],approximate:false};
      group.posts++;const metric=latest.get(post.id);
      if(metric){group.total+=Number(metric[field]);group.tracked++;if(metric.date)group.dates.push(metric.date);if(field==='views'&&metric.notes?.includes('非精确计数'))group.approximate=true;}
      platforms.set(key,group);
    }
    return [...platforms.values()].map(group=>({...group,dates:[...new Set(group.dates)].sort()})).sort((a,b)=>b.total-a.total||a.name.localeCompare(b.name,'zh-CN'));
  }
  const aggregateAccounts=(data,filters={})=>aggregatePlatforms(data,filters,'views',true);
  root.CreatorList={selectRows,accounts,accountKey,aggregatePlatforms,aggregateAccounts,unifiedMetric,filterPeriod};
  if(typeof module!=='undefined')module.exports=root.CreatorList;
})(typeof window!=='undefined'?window:globalThis);
