const {test}=require('node:test');
const assert=require('node:assert/strict');
const {CreatorCloudStore}=require('../docs/cloud-store.js');
const config={url:'https://fhdvppqvakpzelzofwjg.supabase.co',publishableKey:'sb_publishable_test'};
const storage=()=>{const values=new Map();return {getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)}};
const reply=(body,status=200)=>({ok:status<400,status,text:async()=>JSON.stringify(body)});
function signed(fetcher){const store=new CreatorCloudStore(config,{storage:storage(),fetcher});store.remember({access_token:'test-access',refresh_token:'test-refresh',expires_at:9999999999});return store;}
test('authenticated load and save use the existing version and browser key',async()=>{
  const calls=[];
  const store=signed(async(url,options)=>{calls.push({url,...options});return reply(url.includes('/rpc/')?4:[{payload:{assets:[]},version:3}]);});
  assert.equal((await store.load()).version,3);assert.equal(await store.save({assets:[]},3),4);
  assert.equal(calls[0].headers.Authorization,'Bearer test-access');assert.equal(calls[0].headers.apikey,config.publishableKey);
  assert.deepEqual(JSON.parse(calls[1].body),{expected_version:3,new_payload:{assets:[]}});
});
test('version conflicts propagate without overwriting or automatic retry',async()=>{
  let calls=0;const store=signed(async()=>{calls++;return reply({message:'VERSION_CONFLICT'},400);});
  await assert.rejects(store.save({},1),/VERSION_CONFLICT/);assert.equal(calls,1);
});
test('no session cannot read private records',async()=>{
  let calls=0;const store=new CreatorCloudStore(config,{storage:storage(),fetcher:async()=>{calls++;}});
  await assert.rejects(store.load(),/请先登录/);assert.equal(calls,0);
});
test('concurrent requests refresh once and use refreshed token',async()=>{
  const calls=[];const store=signed(async(url,options)=>{calls.push({url,...options});if(url.includes('refresh_token')){await new Promise(resolve=>setTimeout(resolve,5));return reply({access_token:'refreshed',refresh_token:'next',expires_in:3600});}return reply([]);});
  store.session.expires_at=1;await Promise.all([store.load(),store.load()]);assert.equal(calls.filter(c=>c.url.includes('refresh_token')).length,1);assert.ok(calls.filter(c=>c.url.includes('/rest/')).every(c=>c.headers.Authorization==='Bearer refreshed'));
});
test('network failure remains a failure and cannot report a saved version',async()=>{
  const store=signed(async()=>{throw new Error('offline');});await assert.rejects(store.save({},0),/无法连接云端/);
});
test('rejected refresh clears invalid login, transient failure does not',async()=>{
  const store=signed(async()=>reply({message:'Invalid refresh token'},400));store.session.expires_at=1;await assert.rejects(store.load());assert.equal(store.session,null);
  const transient=signed(async()=>{throw new Error('offline');});transient.session.expires_at=1;await assert.rejects(transient.load());assert.ok(transient.session);
});
