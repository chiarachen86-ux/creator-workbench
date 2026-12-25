const {test}=require('node:test');
const assert=require('node:assert/strict');
const flow=require('../docs/workflow-data.js');
const {selectRows}=require('../docs/list-data.js');
const empty=()=>({assets:[],topics:[],drafts:[],posts:[],metrics:[],customers:[]});
test('weekly dashboard counts only this week, separates planned topics and platform posts, and lists due clients',()=>{
 const data={...empty(),topics:[{id:'todo',date:'2026-12-13'},{id:'done',date:'2026-12-10',publishedPost:'p'},{id:'next',date:'2026-12-15'},{id:'past',date:'2026-12-01'}],posts:[{id:'p',date:'2026-12-11',status:'已发布'},{id:'old',date:'2026-11-01'},{id:'planned',date:'2026-12-12',status:'待发布'}],customers:[{id:'due',next:'2026-12-11'},{id:'future',next:'2026-12-12'},{id:'closed',next:'2026-12-01',status:'已关闭'}]};
 const summary=flow.weeklySummary(data,'2026-12-11');assert.equal(summary.from,'2026-12-07');assert.equal(summary.to,'2026-12-13');assert.deepEqual(summary.pending.map(row=>row.id),['todo']);assert.deepEqual(summary.published.map(row=>row.id),['p']);assert.deepEqual(summary.customers.map(row=>row.id),['due']);
});
test('manual topic progress overrides detection without deleting published posts or snapshots',()=>{
 const data={...empty(),topics:[{id:'t'}],drafts:[{id:'d',topic:'t'}],posts:[{id:'p',draft:'d',status:'已发布'}],metrics:[{id:'m',posts:'p'}]};
 const before=JSON.stringify(data);
 assert.equal(flow.topicProgress(data,{id:'t',publicationState:'未发布'}).published,false);
 assert.equal(flow.topicProgress(data,{id:'none',publicationState:'已发布'}).published,true);
 assert.equal(flow.topicProgress(data,data.topics[0]).published,true);
 assert.equal(JSON.stringify(data),before);
});
test('an existing published post can complete a second topic without reassigning or duplicating its draft',()=>{
 const data={...empty(),topics:[{id:'original'},{id:'second',publishedPost:'post'},{id:'pending'}],drafts:[{id:'draft',topic:'original'}],posts:[{id:'post',draft:'draft',status:'已发布'}]};
 const before=JSON.stringify(data);assert.equal(flow.topicProgress(data,data.topics[0]).published,true);assert.equal(flow.topicProgress(data,data.topics[1]).published,true);assert.equal(flow.topicProgress(data,data.topics[2]).produced,false);
 const related=flow.related(data,'topics',data.topics[1]);assert.equal(related.posts.length,1);assert.equal(related.drafts[0].id,'draft');assert.equal(JSON.stringify(data),before);
 assert.equal(flow.topicProgress({...data,posts:[]},data.topics[1]).published,false);
});
test('account options remain platform-specific, deduplicate presets and retain existing names',()=>{
 const data={...empty(),accountOptions:[{platform:'小红书',account:'山野'},{platform:'小红书',account:'淘车'},{platform:'公众号',account:'山野'},{platform:'闲鱼',account:'淘车'}],posts:[{id:'p',platform:'小红书',account:'山野'},{id:'v',platform:'视频号',account:'旧账号'}]};
 assert.deepEqual(flow.accountOptions(data,'小红书'),['山野','淘车']);assert.deepEqual(flow.accountOptions(data,'公众号'),['山野']);assert.deepEqual(flow.accountOptions(data,''),[]);assert.deepEqual(flow.accountOptions(data,'视频号'),['旧账号']);
 assert.equal(flow.accountPairs(data).length,5);assert.equal(flow.accountPairs(data,'小红书').length,2);
});
test('removing selected posts removes all their snapshots and is exactly reversible',()=>{
 const data={...empty(),posts:[{id:'p',title:'Target'},{id:'keep',title:'Keep'}],metrics:[{id:'m1',posts:'p',date:'2026-01-01'},{id:'m2',posts:'p',date:'2026-01-02'},{id:'keep-m',posts:'keep'}]};
 const before=JSON.stringify(data),next=flow.removePosts(data,['p'],'batch');
 assert.deepEqual(next.posts.map(post=>post.id),['keep']);assert.deepEqual(next.metrics.map(metric=>metric.id),['keep-m']);assert.equal(JSON.stringify(data),before);
 const restored=flow.restorePosts(next,'batch');assert.deepEqual(restored.posts.find(post=>post.id==='p'),data.posts[0]);assert.equal(restored.metrics.length,3);assert.equal(restored.workflowTrash.length,0);
 assert.throws(()=>flow.removePosts({...data,customers:[{id:'c',posts:'p'}]},['p'],'batch'),/客户/);
 assert.throws(()=>flow.restorePosts({...next,posts:data.posts},'batch'),/已存在/);
});
test('workflow follows saved IDs in both directions without unrelated topics sharing material',()=>{
 const data={...empty(),assets:[{id:'a',url:'https://example.com'}],topics:[{id:'t',assets:['a']},{id:'other',assets:['a']}],drafts:[{id:'d',topic:'t'}],posts:[{id:'p',draft:'d'}],metrics:[{id:'m',posts:'p'}],customers:[{id:'c',posts:'p'}]};
 const before=JSON.stringify(data),linked=flow.related(data,'customers',data.customers[0]);
 assert.deepEqual(linked.topics.map(row=>row.id),['t']);assert.equal(linked.assets[0].id,'a');assert.equal(linked.metrics[0].id,'m');assert.equal(linked.posts[0].id,'p');assert.equal(JSON.stringify(data),before);
 assert.equal(flow.related(data,'assets',data.assets[0]).topics.length,2);
});
test('next steps carry saved relations and original material links without guessing account or platform',()=>{
 const data={...empty(),assets:[{id:'a',title:'Photo',type:'照片',url:'https://example.com/photos'},{id:'v',type:'视频',url:'https://example.com/video'}]};
 const topic={id:'t',title:'Topic',assets:['a','v']};
 assert.deepEqual(flow.seed(data,'assets',data.assets[0],'topics','2026-12-11'),{title:'Photo',assets:['a'],date:'2026-12-11'});
 assert.deepEqual(flow.seed(data,'topics',topic,'drafts'),{topic:'t',title:'Topic',imageSource:'https://example.com/photos',videoSource:'https://example.com/video'});
 assert.equal(flow.seed(data,'drafts',{id:'d',title:'Draft'},'posts').platform,undefined);
});
test('published draft becomes one linked post and one untracked data row without invented counters',()=>{
 const draft={id:'d',topic:'t',title:'Draft',body:'Keep body',hidden:'keep'},data={...empty(),drafts:[draft]};
 const fields={platform:'小红书',account:'阿狸又进山了',date:'2026-12-11',url:'https://example.com/post'};
 const next=flow.publish(data,draft,fields,'p');assert.equal(next.posts.length,1);assert.equal(next.posts[0].draft,'d');assert.equal(next.metrics.length,0);
 assert.equal(selectRows(next)[0].metric,null);assert.equal(next.drafts[0].body,'Keep body');assert.equal(data.posts.length,0);
 const again=flow.publish(next,draft,fields,'different');assert.equal(again.posts.length,1);assert.equal(again.posts[0].id,'p');
 const multi=flow.publish(again,draft,{...fields,platform:'YouTube'},'youtube');assert.equal(multi.posts.length,2);
 const renamed=flow.publish(next,draft,{...fields,postId:'p',account:'Corrected'},'new');assert.equal(renamed.posts.length,1);assert.equal(renamed.posts[0].account,'Corrected');
});
test('ambiguous same-platform records stop publishing rather than duplicate or overwrite',()=>{
 const draft={id:'d',title:'Draft'},data={...empty(),posts:[{id:'p1',draft:'d',platform:'小红书'},{id:'p2',draft:'d',platform:'小红书'}]};
 assert.throws(()=>flow.publish(data,draft,{platform:'小红书',date:'2026-12-11'},'new'),/多条/);
});
test('weekly batch preserves history, explicit zero, unknowns and hidden fields',()=>{
 const data={...empty(),posts:[{id:'p',title:'Post'}],metrics:[{id:'old',posts:'p',date:'2026-12-01',views:'100'},{id:'today',posts:'p',date:'2026-12-11',views:'200',likes:'3',impressions:'500',notes:'keep'}]};
 const before=JSON.stringify(data),next=flow.weeklySave(data,[{posts:'p',views:'250',likes:'0',comments:'',shares:''}],'2026-12-11',()=> 'new');
 assert.equal(next.metrics.length,2);assert.equal(next.metrics[0].views,'100');assert.equal(next.metrics[1].likes,'0');assert.equal(next.metrics[1].notes,'keep');assert.equal(next.metrics[1].comments,undefined);assert.equal(next.metrics[1].impressions,'500');assert.equal(JSON.stringify(data),before);
 assert.throws(()=>flow.weeklySave(data,[{posts:'p',views:'-1'}],'2026-12-11',()=> 'new'),/整数/);
 assert.throws(()=>flow.weeklySave(data,[{posts:'p',views:''}],'2026-12-11',()=> 'new'),/至少/);
});
test('previous week is Monday through Sunday, including across years',()=>{
 assert.deepEqual(flow.weekRange('2026-12-11'),{from:'2026-11-30',to:'2026-12-06'});
 assert.deepEqual(flow.weekRange('2026-01-01'),{from:'2025-12-22',to:'2025-12-28'});
 assert.deepEqual(flow.weekRange('2026-12-11',true),{from:'2026-12-05',to:'2026-12-11'});
});
test('production groups different titles by topic and keeps platform metrics separate on delete and restore',()=>{
 const date='2026-01-07';
 const data={...empty(),topics:[{id:'t',date}],drafts:[{id:'a',topic:'t',title:'A'},{id:'b',topic:'t',title:'B'}],
  posts:[{id:'p',draft:'a',platform:'平台甲',date},{id:'q',draft:'b',platform:'平台乙',date},{id:'r',draft:'a',date,status:'未发布'}],
  metrics:[{id:'m',posts:'p',date,views:'100'},{id:'n',posts:'q',date,views:'20'},{id:'o',posts:'r',date,views:'500'}]};
 const {posts,key}=flow.production(data);
 assert.equal(posts.length,2);
 assert.equal(new Set(posts.map(key)).size,1);
 assert.equal(flow.weeklySummary(data,date).published.length,1);
 const total=db=>require('../docs/list-data.js').aggregateAccounts({...db,posts:flow.production(db).posts},{}).reduce((sum,x)=>sum+x.total,0);
 assert.equal(total(data),120);
 const next=flow.removePosts(data,['p'],'batch');
 assert.equal(total(next),20);
 assert.equal(total(flow.restorePosts(next,'batch')),120);
});
