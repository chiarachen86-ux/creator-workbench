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
      if(search&&![post.title,post.account,post.platform,post.category].some(value=>clean(value).toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())))continue;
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
  root.CreatorList={selectRows,accounts,accountKey};
  if(typeof module!=='undefined')module.exports=root.CreatorList;
})(typeof window!=='undefined'?window:globalThis);
