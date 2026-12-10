(function(root){
  'use strict';
  class CloudError extends Error {
    constructor(message,status=0){super(message);this.status=status;}
  }
  class CreatorCloudStore {
    constructor(config,{fetcher=root.fetch.bind(root),storage=root.sessionStorage,now=()=>Date.now()}={}){
      if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(config.url)||!config.publishableKey.startsWith('sb_publishable_'))throw new Error('云端连接配置无效');
      this.url=config.url;this.key=config.publishableKey;this.fetcher=fetcher;this.storage=storage;this.now=now;
      this.sessionKey='creator-cloud-session:'+this.url;this.session=null;this.refreshing=null;
      try{this.session=JSON.parse(storage.getItem(this.sessionKey));}catch{}
    }
    remember(session){
      if(!session?.access_token||!session?.refresh_token)throw new CloudError('登录信息不完整');
      this.session={...session,expires_at:session.expires_at||Math.floor(this.now()/1000)+(session.expires_in||3600)};
      try{this.storage.setItem(this.sessionKey,JSON.stringify(this.session));}catch{}
    }
    clear(){this.session=null;try{this.storage.removeItem(this.sessionKey);}catch{}}
    async request(path,{method='GET',body,authenticated=false}={}){
      if(authenticated)await this.ensureSession();
      const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),20000);
      let response;
      try{
        response=await this.fetcher(this.url+path,{method,signal:controller.signal,headers:{apikey:this.key,...(authenticated?{Authorization:'Bearer '+this.session.access_token}:{}),...(body!==undefined?{'Content-Type':'application/json'}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})});
      }catch(error){throw new CloudError(error.name==='AbortError'?'连接超时，请检查网络后重试。':'无法连接云端，请检查网络后重试。');}
      finally{clearTimeout(timer);}
      const text=await response.text();let result=null;
      try{result=text?JSON.parse(text):null;}catch{throw new CloudError('云端返回格式异常',response.status);}
      if(!response.ok)throw new CloudError(result?.message||result?.msg||result?.error_description||'云端请求失败',response.status);
      return result;
    }
    async ensureSession(){
      if(!this.session)throw new CloudError('请先登录');
      if(this.session.expires_at*1000>this.now()+60000)return;
      if(!this.refreshing)this.refreshing=(async()=>{
        try{this.remember(await this.request('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:this.session.refresh_token}}));}
        catch(error){if(error.status===400||error.status===401)this.clear();throw error;}
        finally{this.refreshing=null;}
      })();
      await this.refreshing;
    }
    async signIn(email,password){
      this.remember(await this.request('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}}));
      return this.user();
    }
    async user(){return this.request('/auth/v1/user',{authenticated:true});}
    async signOut(){
      try{if(this.session)await this.request('/auth/v1/logout?scope=local',{method:'POST',authenticated:true});}
      finally{this.clear();}
    }
    async load(){
      const rows=await this.request('/rest/v1/creator_workbenches?select=payload,version,updated_at',{authenticated:true});
      if(!Array.isArray(rows)||rows.length>1)throw new CloudError('云端工作台格式异常');
      return rows[0]||null;
    }
    async save(payload,version){
      const result=await this.request('/rest/v1/rpc/save_creator_workbench',{method:'POST',authenticated:true,body:{expected_version:version,new_payload:payload}});
      if(!Number.isSafeInteger(result)||result<1)throw new CloudError('云端未确认保存版本');
      return result;
    }
  }
  root.CreatorCloudStore=CreatorCloudStore;
  if(typeof module!=='undefined')module.exports={CreatorCloudStore,CloudError};
})(typeof window!=='undefined'?window:globalThis);
