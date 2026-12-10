(function(root){
  'use strict';
  const clean=value=>String(value||'').trim();
  const accountKey=post=>JSON.stringify([clean(post.platform),clean(post.account)]);
  function selectRows(data,{platform='',account='',search='',history=false,sort='published',direction='desc'}={}){
    const grouped=new Map();
    for(const metric of data.metrics){const entries=grouped.get(metric.posts)||[];entries.push(metric);grouped.set(metric.posts,entries);}
    let rows=[];
    for(const post of data.posts){
      if(platform&&clean(post.platform)!==platform)continue;
      if(account&&accountKey(post)!==account)continue;
      if(search&&![post.title,post.account,post.platform].some(value=>clean(value).toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())))continue;
      const entries=(grouped.get(post.id)||[]).slice().sort((a,b)=>(b.date||'').localeCompare(a.date||'')||a.id.localeCompare(b.id));
      for(const metric of history?entries.length?entries:[null]:[entries[0]||null])rows.push({post,metric});
    }
    const factor=direction==='asc'?1:-1;
    rows.sort((a,b)=>{
      if(['views','likes','shares','impressions'].includes(sort)){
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
  function aggregatePlatforms(data,filters={},field='impressions'){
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
      const name=clean(post.platform)||'未填平台';
      const group=platforms.get(name)||{name,total:0,tracked:0,posts:0,dates:[],approximate:false};
      group.posts++;const metric=latest.get(post.id);
      if(metric){group.total+=Number(metric[field]);group.tracked++;if(metric.date)group.dates.push(metric.date);if(field==='views'&&metric.notes?.includes('非精确计数'))group.approximate=true;}
      platforms.set(name,group);
    }
    return [...platforms.values()].map(group=>({...group,dates:[...new Set(group.dates)].sort()})).sort((a,b)=>b.total-a.total||a.name.localeCompare(b.name,'zh-CN'));
  }
  root.CreatorList={selectRows,accounts,accountKey,aggregatePlatforms};
  if(typeof module!=='undefined')module.exports=root.CreatorList;
})(typeof window!=='undefined'?window:globalThis);
