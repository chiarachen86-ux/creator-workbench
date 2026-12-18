(function(root){
'use strict';
const number=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))&&Number(v)>=0?Number(v):null;
const ratio=(a,b)=>a!==null&&b!==null&&b>0?a/b:null;
function history(data,id){return (data.metrics||[]).filter(m=>m.posts===id).slice().sort((a,b)=>(b.date||'').localeCompare(a.date||'')||a.id.localeCompare(b.id));}
function field(rows,key,conversion=false){for(const row of rows){const value=number(conversion?row.conversion?.[key]:row[key]);if(value!==null)return {value,date:row.date};}return {value:null,date:''};}
function review(data,post){
 const rows=history(data,post.id),values={},dates={};
 for(const k of ['views','likes','comments','saves','shares','impressions']){const f=field(rows,k);values[k]=f.value;dates[k]=f.date;}
 for(const k of ['dmPeople','paidDmPeople','asks','leads','buyers','appointments']){const f=field(rows,k,true);values[k]=f.value;dates[k]=f.date;}
 const c=rows.find(m=>m.conversion)?.conversion||{},orders=(data.promotionOrders||[]).filter(o=>o.posts===post.id),sum=k=>orders.length>0&&orders.every(o=>number(o[k])!==null)?orders.reduce((n,o)=>n+number(o[k]),0):null;
 const paid={orders,spend:orders.length?sum('spend'):number(c.spend),views:sum('views'),impressions:sum('impressions'),likes:sum('likes'),saves:sum('saves'),comments:sum('comments'),dmOpeners:sum('dmOpeners')};
 const aligned=(a,b)=>dates[a]&&dates[a]===dates[b]?ratio(values[a],values[b]):null;
 const rates={dm:aligned('dmPeople','views'),lead:aligned('leads','dmPeople'),sale:aligned('buyers','dmPeople'),paidReadingCost:ratio(paid.spend,paid.views),paidDmCost:ratio(paid.spend,values.paidDmPeople)};
 const changes={};for(const k of ['views','likes','comments','saves','shares']){const snapshots=rows.filter(m=>number(m[k])!==null);if(snapshots.length>1)changes[k]={value:number(snapshots[0][k])-number(snapshots[1][k]),from:snapshots[1].date,to:snapshots[0].date};}
 const findings=[];
 if(values.dmPeople===null)findings.push('帖子带来的私信人数尚未统计，暂时无法判断询盘效果。');
 else if(values.dmPeople===0&&values.views>0)findings.push('有浏览，尚未记录到来源明确的私信。检查正文是否说清车辆信息、看车地点和咨询方式。');
 else if(values.dmPeople>0&&values.leads===0)findings.push('已经有人私信，但还没有留资。回看价格、车况或看车安排在哪一步卡住。');
 if(paid.spend>0&&paid.dmOpeners===0)findings.push('已记录的推广订单私信开口合计为0；这是订单归因结果，不代表全帖没有私信。');
 if(paid.spend>0&&values.paidDmPeople===null)findings.push('广告归因私信人数尚未核实，暂不计算获客成本。');
 const peers=(data.posts||[]).filter(p=>p.id!==post.id&&p.platform===post.platform&&p.account===post.account).map(p=>field(history(data,p.id),'views').value).filter(v=>v!==null).sort((a,b)=>a-b);
 let baseline=null;if(peers.length>=3){const n=peers.length;baseline=n%2?peers[(n-1)/2]:(peers[n/2-1]+peers[n/2])/2;if(values.views!==null&&values.views<baseline/2)findings.push('浏览量低于同平台同账号其他帖子的中位数一半。先比较发文天数、选题和封面；投流与统计时点不同也会影响结果。');}
 if(!findings.length)findings.push('暂未发现可直接确认的卡点，继续补录私信、看车和成交情况。');
 return {post,rows,latest:rows[0]||null,values,dates,paid,rates,changes,findings,baseline,peerCount:peers.length};
}
function saveSnapshot(data,postId,date,conversion,id){
 if(!data.posts.some(p=>p.id===postId)||!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error('请选择有效帖子和日期');
 const matches=data.metrics.filter(m=>m.posts===postId&&m.date===date);if(matches.length>1)throw Error('同日存在多条统计，请先核对');
 const old=matches[0],nextC={...(old?.conversion||{})};
 for(const [k,v] of Object.entries(conversion)){if(['dmSource','dmWindow','reviewNotes'].includes(k)){nextC[k]=String(v).trim();continue;}if(v===''){delete nextC[k];continue;}const n=number(v);if(n===null||!Number.isSafeInteger(n))throw Error('人数必须是非负整数');nextC[k]=n;}
 if(nextC.dmPeople!=null&&(!nextC.dmSource?.trim()||!nextC.dmWindow?.trim()))throw Error('请填写私信来源依据和统计范围');
 if(nextC.paidDmPeople!=null&&nextC.dmPeople!=null&&nextC.paidDmPeople>nextC.dmPeople)throw Error('广告归因私信人数不能超过全帖私信人数');
 const row={...(old||{}),id:old?.id||id,posts:postId,date,title:data.posts.find(p=>p.id===postId).title+' · '+date,conversion:nextC};
 return {...data,metrics:old?data.metrics.map(m=>m.id===old.id?row:m):[...data.metrics,row]};
}
function saveOrder(data,row){
 if(!data.posts.some(p=>p.id===row.posts)||!row.id||!row.date)throw Error('请选择帖子和记录日期');
 if(row.orderNumber&&(data.promotionOrders||[]).some(o=>o.id!==row.id&&o.posts===row.posts&&o.orderNumber===row.orderNumber))throw Error('这个帖子已经登记了同一订单号，请编辑原订单');
 const result={...row};for(const k of ['spend','budget','views','impressions','likes','saves','comments','dmOpeners','followers','profileVisits']){if(row[k]===''||row[k]==null){delete result[k];continue;}const n=number(row[k]);if(n===null||(!['spend','budget'].includes(k)&&!Number.isSafeInteger(n)))throw Error('推广数据请填写非负金额或整数');result[k]=n;}
 return {...data,promotionOrders:[...(data.promotionOrders||[]).filter(o=>o.id!==row.id),result]};
}
function trashAsset(data,id,trashId,deletedAt){
 const record=data.assets.find(a=>a.id===id);if(!record)throw Error('素材不存在或已经删除');
 if(data.topics.some(t=>t.assets?.includes(id)))throw Error('这条素材仍有关联选题，请先调整选题的素材关联');
 return {...data,assets:data.assets.filter(a=>a.id!==id),contentTrash:[...(data.contentTrash||[]),{id:trashId,type:'assets',deletedAt,record:{...record}}]};
}
function restoreAsset(data,trashId){
 const entry=(data.contentTrash||[]).find(t=>t.id===trashId&&t.type==='assets');if(!entry)throw Error('找不到待恢复素材');
 if(data.assets.some(a=>a.id===entry.record.id))throw Error('同一素材已存在，请先核对');
 return {...data,assets:[...data.assets,{...entry.record}],contentTrash:data.contentTrash.filter(t=>t.id!==trashId)};
}
function validExtras(data){return ['qaItems','promotionOrders'].every(key=>data[key]===undefined||(Array.isArray(data[key])&&new Set(data[key].map(r=>r?.id)).size===data[key].length&&data[key].every(r=>r&&typeof r.id==='string'&&(key==='qaItems'?typeof r.title==='string'&&typeof r.answer==='string':typeof r.posts==='string'&&typeof r.date==='string'))));}
root.CreatorReview={number,ratio,history,review,saveSnapshot,saveOrder,validExtras,trashAsset,restoreAsset};if(typeof module!=='undefined')module.exports=root.CreatorReview;
})(typeof window!=='undefined'?window:globalThis);
