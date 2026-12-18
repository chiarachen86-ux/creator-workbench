'use strict';
const cloud=new CreatorCloudStore(window.CREATOR_DESK_CONFIG);
let cloudUser=null,cloudVersion=0,cloudBusy=false,cloudChecking=false,cloudReady=false,dirty=false,unsavedPayload=null;
const cloudPanel=document.getElementById('cloud-panel');
const workspace=document.getElementById('workspace');
function status(message){document.getElementById('cloud-status').textContent=message;}
function downloadBackup(value,name='creator-desk-backup.json'){
  const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function pendingKey(){return 'creator-cloud-pending:'+cloud.url+':'+cloudUser.id;}
function retainPending(next){
  unsavedPayload=next;
  try{localStorage.setItem(pendingKey(),JSON.stringify(next));}catch{}
  document.getElementById('pending-backup').hidden=false;
}
function clearPending(){unsavedPayload=null;try{localStorage.removeItem(pendingKey());}catch{}document.getElementById('pending-backup').hidden=true;}
function showError(error){
  if(error.message.includes('VERSION_CONFLICT'))status('另一台电脑已更新数据。本次修改尚未同步，已保留本机副本；请先下载未同步备份，再读取云端。');
  else if(error.status===401||error.status===403)status('登录已失效或没有访问权限。请重新登录；未同步副本仍保留在本机。');
  else status('未完成同步：'+error.message);
}
function setBusy(value){
  cloudBusy=value;workspace.disabled=value||!cloudReady;
  document.getElementById('sync-now').disabled=value||!cloudReady;
  document.getElementById('logout').disabled=value;
}
async function saveCloud(next){
  if(!cloudReady||cloudBusy){status('请先登录并等待当前同步完成。');return false;}
  if(!validBackup(next)){status('记录格式不正确，尚未保存。');return false;}
  setBusy(true);status('正在保存到云端…');
  retainPending(next);
  try{
    const version=await cloud.save(next,cloudVersion);
    data=next;cloudVersion=version;dirty=false;clearPending();
    status('已同步 · '+new Date().toLocaleTimeString('zh-CN')+' · 版本 '+version);return true;
  }catch(error){dirty=true;showError(error);return false;}
  finally{setBusy(false);}
}
async function loadCloud({manual=false,initial=false}={}){
  if(cloudBusy||cloudChecking||!cloudUser)return;
  if(!initial&&(dirty||edit||unsavedPayload)){
    if(!manual)return;
    if(!confirm('读取云端会关闭当前编辑。若有未同步副本，请先下载备份；副本仍会保留在本机。继续？'))return;
  }
  const background=!manual&&!initial;
  if(background)cloudChecking=true;else setBusy(true);
  try{
    const row=await cloud.load();
    if(row&&!validBackup(row.payload))throw new Error('云端记录格式不正确，未替换当前数据。');
    if(background){
      // Checking must never rebuild the page or advance the version used by saves.
      // The reader may have an expanded product, scroll position or active filter.
      if(!cloudBusy&&!dirty&&!edit&&!unsavedPayload&&(row?.version||0)>cloudVersion)status('云端有新数据，点击「读取最新云端数据」更新；当前阅读内容保持不变。');
      return;
    }
    data=row?{...empty(),...row.payload}:empty();cloudVersion=row?.version||0;cloudReady=true;dirty=false;edit=null;workflowSeed=null;render();
    status(row?'已读取云端 · 版本 '+cloudVersion:'云端工作台为空，可导入旧版备份开始迁移。');
    if(unsavedPayload)status('已读取云端。此设备仍有未同步副本，可下载备份后逐项核对。');
  }catch(error){if(!background||!cloudBusy&&!dirty)showError(error);}
  finally{if(background)cloudChecking=false;else setBusy(false);}
}
async function enterWorkspace(){
  cloudUser=await cloud.user();cloudReady=false;data=empty();edit=null;render();
  document.getElementById('login-form').hidden=true;document.getElementById('account-tools').hidden=false;
  document.getElementById('account-label').textContent=cloudUser.email||'已登录';
  try{const pending=JSON.parse(localStorage.getItem(pendingKey()));if(pending&&validBackup(pending)){unsavedPayload=pending;document.getElementById('pending-backup').hidden=false;}}catch{}
  await loadCloud({initial:true});
}
function mergeBackup(current,incoming){
  const next={...current};
  for(const list of [...Object.keys(lists),...['qaItems','promotionOrders'].filter(k=>incoming[k]!==undefined)]){
    const records=new Map((current[list]||[]).map(row=>[row.id,row]));
    for(const row of incoming[list]||[]){
      const old=records.get(row.id);
      if(old){
        const fields=new Set([...Object.keys(old),...Object.keys(row)]);
        if([...fields].some(field=>JSON.stringify(old[field])!==JSON.stringify(row[field])))throw new Error('同一记录有不同版本：「'+(row.title||row.id)+'」。请核对后再合并，云端尚未改变。');
      }else records.set(row.id,row);
    }
    next[list]=[...records.values()];
  }
  return next;
}
document.getElementById('login-form').onsubmit=async event=>{
  event.preventDefault();const button=document.getElementById('login-submit');button.disabled=true;status('正在登录…');
  const password=document.getElementById('account-password');
  try{await cloud.signIn(document.getElementById('account-email').value.trim(),password.value);await enterWorkspace();}
  catch(error){showError(error);}
  finally{password.value='';button.disabled=false;}
};
document.getElementById('sync-now').onclick=()=>loadCloud({manual:true});
document.getElementById('pending-backup').onclick=()=>{if(unsavedPayload)downloadBackup(unsavedPayload,'creator-desk-unsynced-backup.json');};
document.getElementById('logout').onclick=async()=>{
  if(dirty||unsavedPayload){if(!confirm('当前有未同步修改。退出后本机副本会保留，可重新登录下载。继续退出？'))return;}
  setBusy(true);
  try{await cloud.signOut();}catch{}
  cloudUser=null;cloudReady=false;cloudVersion=0;data=empty();unsavedPayload=null;dirty=false;edit=null;workflowSeed=null;render();
  document.getElementById('account-tools').hidden=true;document.getElementById('pending-backup').hidden=true;document.getElementById('login-form').hidden=false;
  status('已退出登录');setBusy(false);
};
document.getElementById('main').addEventListener('input',event=>{if(event.target.closest('form,.batch-tools'))dirty=true;});
document.getElementById('main').addEventListener('change',event=>{if(event.target.closest('form'))dirty=true;});
window.addEventListener('beforeunload',event=>{if(dirty||cloudBusy){event.preventDefault();event.returnValue='';}});
setInterval(()=>{if(cloudReady&&!document.hidden&&!dirty&&!edit&&!unsavedPayload&&!document.querySelector('dialog[open]'))loadCloud();},30000);
window.addEventListener('focus',()=>{if(cloudReady&&!dirty&&!edit&&!unsavedPayload&&!document.querySelector('dialog[open]'))loadCloud();});
if(cloud.session)enterWorkspace().catch(error=>{showError(error);cloud.clear();});
