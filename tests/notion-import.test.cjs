const {test}=require('node:test');
const assert=require('node:assert/strict');
const {merge}=require('../docs/notion-import.js');
const initial=()=>({assets:[{id:'asset',title:'Keep'}],topics:[],drafts:[],customers:[],posts:[{id:'existing',title:'同一篇笔记',date:'2026-10-23',platform:'小红书'}],metrics:[{id:'newer',posts:'existing',title:'同一篇笔记',date:'2026-12-10',views:'358',likes:'0'}]});
const batch=()=>({format:'creator-desk-notion-import-v1',accountAssignments:[{id:'existing',platform:'小红书',title:'同一篇笔记',date:'2026-10-23',account:'测试账号'}],records:[{post:{id:'notion-source',title:'同一篇笔记',platform:'小红书',account:'测试账号',date:'2026-10-23',notionSource:'https://www.notion.so/known-page'},metric:{id:'snapshot',date:'2026-11-14',views:'347',likes:'0',impressions:'1696',notes:'来源与日期'}}]});
test('merge links existing post, fills account and retains newer snapshots and unrelated data',()=>{
 const source=initial(),before=JSON.stringify(source),result=merge(source,batch());assert.equal(result.report.matchedPosts,1);assert.equal(result.report.addedPosts,0);assert.equal(result.next.posts[0].id,'existing');assert.equal(result.next.posts[0].account,'测试账号');assert.equal(result.next.metrics.length,2);assert.equal(result.next.metrics[0].views,'358');assert.equal(result.next.metrics[1].impressions,'1696');assert.equal(result.next.metrics[1].likes,'0');assert.deepEqual(result.next.assets,source.assets);assert.equal(JSON.stringify(source),before);
});
test('same batch is idempotent including notes and record IDs',()=>{
 const first=merge(initial(),batch()).next;const second=merge(first,batch()).next;assert.deepEqual(second,first);
});
test('different known values on the same date require review and are not overwritten',()=>{
 const source=initial(),b=batch();b.records[0].metric.date='2026-12-10';const result=merge(source,b);assert.equal(result.report.pending.length,1);assert.equal(result.next.metrics.length,1);assert.equal(result.next.metrics[0].views,'358');
});
test('ambiguous title and date matches remain pending',()=>{
 const source=initial();source.posts.push({...source.posts[0],id:'duplicate'});const b=batch();b.accountAssignments=[];const result=merge(source,b);assert.equal(result.report.pending.length,1);assert.equal(result.report.addedPosts,0);assert.equal(result.next.metrics.length,1);
});
test('unknown accounts and separated reaction fields stay separate on new posts',()=>{
 const b=batch();b.accountAssignments=[];b.records[0].post={id:'new-video',title:'视频',platform:'视频号',date:'2026-11-11',notionSource:'https://www.notion.so/video'};b.records[0].metric={id:'video-stat',date:'2026-11-16',views:'425',heartLikes:'0',thumbLikes:'2'};
 const result=merge(initial(),b);const post=result.next.posts.find(p=>p.id==='new-video'),metric=result.next.metrics.find(m=>m.posts===post.id);assert.equal(post.account,undefined);assert.equal(metric.likes,undefined);assert.equal(metric.heartLikes,'0');assert.equal(metric.thumbLikes,'2');
});
