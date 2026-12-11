const {test}=require('node:test');
const assert=require('node:assert/strict');
const {selectRows,accounts,accountKey,aggregatePlatforms}=require('../docs/list-data.js');
const {unifiedMetric}=require('../docs/list-data.js');
test('publication range limits posts and leaves their own historical snapshots available',()=>{
 const sample={posts:[{id:'old',date:'2026-12-01'},{id:'current',date:'2026-12-11'}],metrics:[{id:'m',posts:'current',date:'2026-12-12',views:'5'}]};
 assert.deepEqual(selectRows(sample,{dateFrom:'2026-12-07',dateTo:'2026-12-13',history:true}).map(row=>row.post.id),['current']);
});
test('account chart separates accounts and platforms and uses latest valid views once per post',()=>{
 const {aggregateAccounts}=require('../docs/list-data.js');
 const sample={posts:[
  {id:'a',platform:'小红书',account:'甲'},{id:'b',platform:'小红书',account:'乙'},
  {id:'c',platform:'公众号',account:'甲'},{id:'d',platform:'视频号'},
  {id:'e',platform:'小红书',account:'甲'}
 ],metrics:[
  {id:'m1',posts:'a',date:'2026-12-01',views:'100'},
  {id:'m2',posts:'a',date:'2026-12-10',views:'150'},
  {id:'m3',posts:'b',date:'2026-12-10',views:'30'},
  {id:'m4',posts:'c',date:'2026-12-10',views:'50'},
  {id:'m5',posts:'e',date:'2026-12-10',views:'20'},
  {id:'m6',posts:'a',date:'2026-12-11',views:''}
 ]};
 const before=JSON.stringify(sample),rows=aggregateAccounts(sample);
 assert.equal(rows.length,4);assert.equal(rows.find(row=>row.name==='小红书 · 甲').total,170);
 assert.equal(rows.find(row=>row.name==='小红书 · 乙').total,30);
 assert.equal(rows.find(row=>row.name==='公众号 · 甲').total,50);
 assert.equal(rows.find(row=>row.name==='视频号 · 未分配账号').tracked,0);
 assert.equal(aggregateAccounts(sample,{account:accountKey(sample.posts[1])}).length,1);
 assert.equal(JSON.stringify(sample),before);
});
test('chart periods include date boundaries, exclude future posts, and keep all by default',()=>{
 const {filterPeriod}=require('../docs/list-data.js');
 const sample={posts:[{id:'old',date:'2026-06-09'},{id:'six',date:'2026-06-10'},{id:'seven',date:'2026-12-04'},{id:'today',date:'2026-12-10'},{id:'future',date:'2026-12-11'}],metrics:[]};
 assert.equal(filterPeriod(sample),sample);
 assert.deepEqual(filterPeriod(sample,'7d','2026-12-10').posts.map(row=>row.id),['seven','today']);
 assert.deepEqual(filterPeriod(sample,'6m','2026-12-10').posts.map(row=>row.id),['six','seven','today']);
 const monthEnd={posts:[{date:'2026-02-28'},{date:'2026-02-27'}]};
 assert.equal(filterPeriod(monthEnd,'6m','2026-08-31').posts.length,1);
});
test('legacy aliases use one counter, preserve zero and source records',()=>{
 const source={heartLikes:'12',thumbLikes:'12',messages:'3',saves:'4',shares:'5'};
 const before=JSON.stringify(source),value=unifiedMetric(source);
 assert.equal(value.likes,'12');assert.equal(value.comments,'3');assert.equal(value.savesShares,'9');
 assert.equal(JSON.stringify(source),before);
 assert.equal(unifiedMetric({...source,likes:'0',comments:'0'}).likes,'0');
 assert.equal(unifiedMetric({...source,likes:'0',comments:'0'}).comments,'0');
 assert.equal(unifiedMetric({}).savesShares,undefined);
 assert.equal(unifiedMetric({saves:'0'}).savesShares,'0');
 assert.equal(unifiedMetric({likes:'',thumbLikes:'8'}).likes,'8');
 assert.equal(unifiedMetric(null),null);
});
test('unified counters participate in sorting and historical views',()=>{
 const sample={posts:[{id:'a'},{id:'b'}],metrics:[{id:'x',posts:'a',date:'2026-12-10',heartLikes:'20',saves:'2',shares:'4'},{id:'y',posts:'b',date:'2026-12-10',likes:'10',shares:'9'}]};
 assert.deepEqual(selectRows(sample,{sort:'likes'}).map(row=>row.post.id),['a','b']);
 assert.deepEqual(selectRows(sample,{sort:'savesShares',history:true}).map(row=>row.post.id),['b','a']);
});
const data={posts:[
 {id:'a',title:'A',date:'2026-12-01',platform:'小红书',account:'同名账号'},
 {id:'b',title:'B',date:'2026-12-02',platform:'公众号',account:'同名账号'},
 {id:'c',title:'C',date:'2026-12-03',platform:'小红书'}
],metrics:[
 {id:'m1',posts:'a',date:'2026-12-01',views:'100'},
 {id:'m2',posts:'a',date:'2026-12-10',views:'0'},
 {id:'m3',posts:'b',date:'2026-12-08',views:'20'}
]};
test('latest view includes untracked posts and never adds cumulative snapshots',()=>{
 const rows=selectRows(data);assert.equal(rows.length,3);assert.equal(rows.find(r=>r.post.id==='a').metric.views,'0');assert.equal(rows.find(r=>r.post.id==='c').metric,null);
});
test('account keys keep same-name accounts separate by platform',()=>{
 assert.equal(accounts(data.posts).length,3);const rows=selectRows(data,{account:accountKey(data.posts[0])});assert.deepEqual(rows.map(r=>r.post.id),['a']);
 assert.equal(selectRows(data,{platform:'公众号',account:accountKey(data.posts[0])}).length,0);
});
test('history preserves separate recording dates; filters search title and account',()=>{
 assert.equal(selectRows(data,{history:true}).length,4);assert.equal(selectRows(data,{search:'同名'}).length,2);assert.equal(selectRows(data,{platform:'小红书',search:'C'}).length,1);
});
test('numeric sorting distinguishes zero from missing values, in both directions',()=>{
 assert.deepEqual(selectRows(data,{sort:'views'}).map(r=>r.post.id),['b','a','c']);assert.deepEqual(selectRows(data,{sort:'views',direction:'asc'}).map(r=>r.post.id),['a','b','c']);
});
test('view selection never mutates the stored records',()=>{
 const before=JSON.stringify(data);selectRows(data,{history:true,sort:'views'});accounts(data.posts);assert.equal(JSON.stringify(data),before);
});
test('platform exposure uses each post latest valid exposure without counting later missing fields as zero',()=>{
 const sample={posts:data.posts,metrics:[...data.metrics,{id:'e1',posts:'a',date:'2026-11-01',impressions:'1000'},{id:'e2',posts:'a',date:'2026-12-01',impressions:'1200'}]};
 const rows=aggregatePlatforms(sample);const xhs=rows.find(row=>row.name==='小红书');assert.equal(xhs.total,1200);assert.equal(xhs.tracked,1);assert.equal(xhs.posts,2);assert.deepEqual(xhs.dates,['2026-12-01']);assert.equal(rows.find(row=>row.name==='公众号').tracked,0);
 const filtered=aggregatePlatforms(sample,{account:accountKey(data.posts[0])});assert.equal(filtered.length,1);assert.equal(filtered[0].posts,1);
});
