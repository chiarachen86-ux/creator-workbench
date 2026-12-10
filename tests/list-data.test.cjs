const {test}=require('node:test');
const assert=require('node:assert/strict');
const {selectRows,accounts,accountKey}=require('../docs/list-data.js');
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
