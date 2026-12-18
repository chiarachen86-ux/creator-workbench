const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../docs/cloud-ui.js'),'utf8');
function setup(){
 const nodes=new Map(),timers=[],events={},state={renders:0,openedProduct:{open:true},scroll:760,loads:0,saves:[]};
 const node=id=>{if(!nodes.has(id))nodes.set(id,{disabled:false,hidden:false,textContent:'',value:'',addEventListener(){}});return nodes.get(id);};
 const current={assets:[],topics:[],drafts:[],posts:[],metrics:[],customers:[],financeDesk:{plans:[{id:'deposit-1',name:'定存'}]}};
 class Store{
  constructor(){this.session=null;this.url='test';}
  async load(){state.loads++;return state.load?state.load():{version:7,payload:current};}
  async save(payload,version){state.saves.push({payload,version});if(state.save)return state.save();return version+1;}
 }
 const context=vm.createContext({CreatorCloudStore:Store,window:{CREATOR_DESK_CONFIG:{},addEventListener:(key,fn)=>events[key]=fn},document:{getElementById:node,hidden:false,querySelector:()=>null},localStorage:{getItem(){return null},setItem(){},removeItem(){}},setInterval:(fn,ms)=>timers.push({fn,ms}),setTimeout(){},confirm:()=>true,validBackup:()=>true,empty:()=>({}),render(){state.renders++;state.openedProduct={open:false};state.scroll=0;},data:current,edit:null,workflowSeed:null,lists:{},console});
 vm.runInContext(source,context);
 vm.runInContext("cloudUser={id:'reader'};cloudReady=true;cloudVersion=7;",context);
 return{state,context,nodes,timers,events,run:code=>vm.runInContext(code,context),current};
}
test('30-second polling and window focus keep expanded product and reading position without disabling the page',async()=>{
 const h=setup(),opened=h.state.openedProduct;
 assert.equal(h.timers[0].ms,30000);
 h.timers[0].fn();await new Promise(setImmediate);h.events.focus();await new Promise(setImmediate);
 assert.equal(h.state.loads,2);assert.equal(h.state.renders,0);
 assert.equal(h.state.openedProduct,opened);assert.equal(opened.open,true);assert.equal(h.state.scroll,760);
 assert.equal(h.nodes.get('workspace').disabled,false);
});
test('new remote data is announced while the reader keeps the old payload and save version until manual reload',async()=>{
 const h=setup(),next={...h.current,financeDesk:{plans:[{id:'deposit-1',name:'updated'}]}};
 h.state.load=()=>({version:8,payload:next});
 await h.run('loadCloud()');
 assert.equal(h.state.renders,0);assert.equal(h.context.data,h.current);assert.equal(h.run('cloudVersion'),7);
 assert.match(h.nodes.get('cloud-status').textContent,/云端有新数据/);
 await h.run('loadCloud({manual:true})');
 assert.equal(h.state.renders,1);assert.equal(h.run('cloudVersion'),8);assert.equal(h.context.data.financeDesk,next.financeDesk);
});
test('background check leaves version conflict protection and unsaved backup intact',async()=>{
 const h=setup();h.state.load=()=>({version:8,payload:h.current});await h.run('loadCloud()');
 h.state.save=()=>{throw Error('VERSION_CONFLICT');};
 assert.equal(await h.run('saveCloud(data)'),false);
 assert.equal(h.state.saves[0].version,7);assert.equal(h.run('cloudVersion'),7);assert.equal(h.run('unsavedPayload'),h.current);
 assert.match(h.nodes.get('cloud-status').textContent,/另一台电脑已更新/);
});
test('a background request overlapping a save cannot roll back data or report an older version as new',async()=>{
 const h=setup();let reply;h.state.load=()=>new Promise(resolve=>reply=resolve);
 const check=h.run('loadCloud()');assert.equal(h.nodes.get('workspace').disabled,false);
 assert.equal(await h.run('saveCloud(data)'),true);assert.equal(h.run('cloudVersion'),8);
 reply({version:7,payload:{}});await check;
 assert.equal(h.run('cloudVersion'),8);assert.equal(h.context.data,h.current);assert.equal(h.state.renders,0);
 assert.match(h.nodes.get('cloud-status').textContent,/版本 8/);
});
test('editing skips automatic checks while initial load still renders authenticated records',async()=>{
 const h=setup();h.run('dirty=true');h.timers[0].fn();await new Promise(setImmediate);h.events.focus();await new Promise(setImmediate);assert.equal(h.state.loads,0);
 await h.run('loadCloud({initial:true})');assert.equal(h.state.renders,1);assert.equal(h.state.loads,1);
});
