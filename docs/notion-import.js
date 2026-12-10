(function(root){
  'use strict';
  const normalize=value=>String(value||'').normalize('NFKC').replace(/[\s|｜—–－-]/g,'');
  const present=value=>value!==undefined&&value!==null&&value!=='';
  const fields=['views','likes','comments','saves','shares','impressions','heartLikes','thumbLikes','messages'];
  function merge(current,batch){
    if(batch?.format!=='creator-desk-notion-import-v1'||!Array.isArray(batch.records))throw new Error('无法识别同步文件');
    const next={...current,posts:current.posts.map(row=>({...row})),metrics:current.metrics.map(row=>({...row}))};
    const report={addedPosts:0,matchedPosts:0,addedMetrics:0,enrichedMetrics:0,assignedAccounts:0,pending:[]};
    for(const assignment of batch.accountAssignments||[]){
      const post=next.posts.find(post=>post.id===assignment.id&&post.platform===assignment.platform&&normalize(post.title)===normalize(assignment.title)&&post.date===assignment.date);
      if(post&&!post.account&&typeof assignment.account==='string'){post.account=assignment.account;report.assignedAccounts++;}
    }
    for(const record of batch.records){
      const incoming=record.post,metric=record.metric;
      if(!incoming||!['id','title','platform','date','notionSource'].every(field=>typeof incoming[field]==='string'&&incoming[field])||!metric||typeof metric.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(metric.date)||!fields.every(field=>!present(metric[field])||(typeof metric[field]==='string'&&/^\d+$/.test(metric[field]))))throw new Error('同步文件中有无效记录，未写入');
      let matches=next.posts.filter(post=>post.notionSource===incoming.notionSource||post.id===incoming.id);
      if(!matches.length)matches=next.posts.filter(post=>post.platform===incoming.platform&&post.date===incoming.date&&normalize(post.title)===normalize(incoming.title)&&(!post.notionSource||post.notionSource===incoming.notionSource)&&(!post.account||post.account===incoming.account));
      if(matches.length>1){report.pending.push(incoming.title+'：有多篇匹配内容');continue;}
      const oldPost=matches[0];
      if(oldPost&&['platform','account','date'].some(field=>present(oldPost[field])&&present(incoming[field])&&oldPost[field]!==incoming[field])){report.pending.push(incoming.title+'：平台、账号或发布时间不一致');continue;}
      const post=oldPost?{...oldPost}:{};
      for(const [key,value] of Object.entries(incoming))if(key!=='id'&&present(value))post[key]=value;
      post.id=oldPost?.id||incoming.id;
      const previous=next.metrics.filter(row=>row.posts===post.id&&row.date===metric.date);
      if(previous.length>1){report.pending.push(incoming.title+'：同日有多条统计');continue;}
      const oldMetric=previous[0];
      const conflicts=fields.filter(field=>oldMetric&&present(oldMetric[field])&&present(metric[field])&&oldMetric[field]!==metric[field]);
      if(conflicts.length){report.pending.push(incoming.title+'：同日统计有不同数值（'+conflicts.join('、')+'）');continue;}
      const merged={...oldMetric,id:oldMetric?.id||metric.id,posts:post.id,title:post.title+' · '+metric.date,date:metric.date};
      for(const [key,value] of Object.entries(metric))if(!['id','posts','title','notes'].includes(key)&&present(value))merged[key]=value;
      const oldNotes=oldMetric?.notes||'';merged.notes=metric.notes&&oldNotes.includes(metric.notes)?oldNotes:[oldNotes,metric.notes].filter(Boolean).join('\n');
      if(oldPost){next.posts[next.posts.indexOf(oldPost)]=post;report.matchedPosts++;}else{next.posts.push(post);report.addedPosts++;}
      if(oldMetric){next.metrics[next.metrics.indexOf(oldMetric)]=merged;report.enrichedMetrics++;}else{next.metrics.push(merged);report.addedMetrics++;}
    }
    return {next,report};
  }
  root.CreatorNotion={merge};if(typeof module!=='undefined')module.exports=root.CreatorNotion;
})(typeof window!=='undefined'?window:globalThis);
