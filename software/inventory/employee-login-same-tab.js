/** LINE authentication stays in this tab; the LIFF landing document becomes Inventory.
 * Only short-lived routing state is stored across redirects. The ID token never leaves this
 * document's memory except for a normal authorized Inventory request over the existing transport. */
(function(global){
 'use strict';
 const origin='https://tealabhokkaido.com',entry='/software/inventory/';
 const callback='/software/worktime/inventory/auth/return/';
 const key='tlh.inventory.login-transit.v1',ttl=10*60*1000;
// タブが作り直されても同じブラウザで開始したことを確認する。Web Locksで
// 同時復帰を直列化し、照合記録はSDK初期化前に一度だけ消費する。
// Cookieには照合番号のハッシュ、発行時刻、段階だけを入れる。LINEの証明は扱わない。
function transitFor(service,key){
 const name='__Host-tlh-return-'+service,ttl=600000;
 const access=()=>document.cookie.split(/;\s*/).find(s=>s.startsWith(name+'='))?.slice(name.length+1);
 const write=(value,seconds)=>{document.cookie=name+'='+value+'; Path=/; Max-Age='+seconds+'; Secure; SameSite=Lax'};
 const locked=fn=>navigator.locks?.request?navigator.locks.request(name,fn):fn();
 async function fingerprint(id){
  const data=new TextEncoder().encode(service+'|'+id);
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',data));
  return Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
 }
 return {
  async save(id,at,step,record){
   const raw=JSON.stringify(record);
   sessionStorage.setItem(key,raw);
   if(sessionStorage.getItem(key)!==raw)throw Error();
   if(!navigator.locks?.request)return; // タブをまたぐ排他制御がない環境は従来どおり
   const tag=await fingerprint(id);
   await locked(()=>{
    const left=ttl-(Date.now()-at);
    if(left<=0||left>ttl)throw Error();
    const value=[tag,at,step].join('.');
    try{write(value,Math.ceil(left/1000));if(access()!==value)return}catch{return}
    // 元タブにも再利用できる控えを残さない。別のログインが始まったら前の記録は無効。
    sessionStorage.setItem(key,'#'+tag);
    if(sessionStorage.getItem(key)!=='#'+tag){write('',0);throw Error()}
   });
  },
  async claim(id,params,make){
   const raw=sessionStorage.getItem(key);
   if(raw&&!raw.startsWith('#'))return; // Cookieが使えない端末と旧版の同一タブ
   if(!navigator.locks?.request||!/^[0-9a-f]{32}$/.test(id||'')||params.getAll('request').length!==1)return;
   const tag=await fingerprint(id);
   await locked(()=>{
    const local=sessionStorage.getItem(key);
    if(local&&local!=='#'+tag)return;
    const value=access()||'';
    const [expected,stamp,step]=value.split('.'),at=Number(stamp);
    if(expected!==tag||!Number.isSafeInteger(at)||at>Date.now()||Date.now()-at>=ttl||
       !['start','reauth','oauth'].includes(step))return;
    // 新しいタブでの認証復帰には実際のLINE応答も必要。URL中のrequestだけでは進めない。
    if(!local&&step==='oauth'&&!params.has('error')&&
       !['code','state'].every(k=>params.getAll(k).length===1&&params.get(k)))return;
    if(step!=='oauth'&&(params.has('code')||params.has('state')))return;
    write('',0);
    if(access()!==undefined)throw Error();
    const text=JSON.stringify(make(at,step));
    sessionStorage.setItem(key,text);
    if(sessionStorage.getItem(key)!==text)throw Error();
   });
  }
 };
}
 const transit=transitFor('inventory',key);
 const allowedEntry=new Set([entry,entry+'index.html','/inventory/','/workforce/inventory/']);
 const returning=[callback,callback+'index.html'].includes(global.location.pathname);
 const trusted=()=>global===global.top&&global.location.origin===origin;
 // PWAとLINEは保存領域が別のことがある。新規起動のリンクには照合番号も証明も載せない。
 const miniId='2011940133-JXUDzLnG';
 function offerLineInventory(button,recovery=false){
  if(!button||!trusted()||!/Android|iPhone|iPod/i.test(navigator.userAgent)||/Line\//i.test(navigator.userAgent))return;
  if(!recovery&&!global.matchMedia('(display-mode: standalone)').matches&&!navigator.standalone)return;
  const open=document.createElement('button');
  open.type='button';open.dataset.recovery='login';open.className=button.className;
  open.textContent='LINEアプリで在庫管理を開く';
  open.onclick=()=>global.location.assign('https://miniapp.line.me/'+miniId+'/inventory/auth/return/?launch=line');
  button.before(open);
  if(!recovery)button.textContent='ブラウザでTLH Accountにログイン';
 }
 if(!returning&&allowedEntry.has(global.location.pathname))document.addEventListener('DOMContentLoaded',()=>{
  const login=document.getElementById('line-login');
  if(!login||global.TlhInventory?.sameTabVersion!==1)return;
  // IndexedDBの端末確認はDOMContentLoadedより遅いことがある。
  // LINE入口が実際に表示された時に一度だけ案内を付け、登録済み端末には出さない。
  if(!login.hidden)return offerLineInventory(login);
  if(typeof MutationObserver==='undefined')return;
  const observer=new MutationObserver(()=>{
   if(login.hidden)return;
   observer.disconnect();offerLineInventory(login);
  });
  observer.observe(login,{attributes:true,attributeFilter:['hidden']});
 },{once:true});
 let token=null,stopped=false,reauthenticate=false,started=false,resumed=null;
 const removeIntent=(nonce)=>{try{
  if(nonce&&JSON.parse(global.sessionStorage.getItem(key))?.nonce!==nonce)return;
  global.sessionStorage.removeItem(key);
 }catch{}};
 const storeIntent=intent=>transit.save(intent.nonce,intent.issuedAt,intent.reauth?'reauth':intent.step,intent);
 const callbackUrl=nonce=>origin+callback+'?request='+nonce;
 const readIntent=nonce=>{
  const raw=global.sessionStorage.getItem(key);
  const intent=raw&&raw.length<=240?JSON.parse(raw):null,now=Date.now();
  if(!intent||Object.keys(intent).sort().join(',')!=='issuedAt,nonce,reauth,step'||
    intent.nonce!==nonce||!['start','oauth'].includes(intent.step)||typeof intent.reauth!=='boolean'||
    !Number.isSafeInteger(intent.issuedAt)||intent.issuedAt>now||now-intent.issuedAt>ttl)return null;
  return intent;
 };
 const requestId=()=>{
  const requests=new URLSearchParams(global.location.search||'').getAll('request');
  return requests.length===1&&/^[a-f0-9]{32}$/.test(requests[0])?requests[0]:null;
 };
 // 端末がLINEから別のブラウザへ戻ると、元のタブの記録を読めない場合がある。
 // URLだけを信用せず、本人の操作で今のタブから別の照合番号で開始する。
 let issue='L08';
 const newNonce=()=>Array.from(global.crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
 function recovery(notice){
  if(!trusted()||!returning||stopped||token||!notice)return;
  const messages={
   L01:'ログインの一時記録を保存または確認できませんでした。',
   L02:'このブラウザでログインの開始記録を確認できませんでした。',
   L03:'ログインの開始時とお戻りの際の情報が一致しないか、10分を経過しました。',
   L05:'LINEでの本人確認が中断されました。',
   L06:'LINEのログイン機能を読み込めませんでした。',
   L07:'LINEからログイン結果を受け取れませんでした。',
   L08:'LINEでの本人確認を完了できませんでした。',
   L09:'LINEアプリ内でお開きください。'
  };
  try{global.history.replaceState(null,'',entry)}catch{}
  notice.textContent=messages[issue]+'（'+issue+'）';
  const retry=document.createElement('button'),copy=document.createElement('button'),help=document.createElement('p');
  retry.type=copy.type='button';
  // 在庫本体のsyncControlLocksは、本人確認前にログイン用の操作だけを許可する。
  retry.dataset.recovery=copy.dataset.recovery='login';
  retry.textContent='この画面でログインをやり直す';
  retry.onclick=async()=>{
   if(stopped||started)return;
   started=true;retry.disabled=true;
   try{
    const nonce=newNonce();
    await storeIntent({nonce,issuedAt:Date.now(),reauth:true,step:'start'});
    global.location.replace(callbackUrl(nonce));
   }catch{notice.textContent=messages.L01+'（L01）';started=false;retry.disabled=false;}
  };
  help.textContent='アプリ内で開いている場合は、入口のURLをChromeまたはSafariに貼り付けてください。';
  copy.textContent='在庫管理の入口URLをコピー';
  copy.onclick=async()=>{
   try{await navigator.clipboard.writeText(origin+entry);copy.textContent='コピーしました';}
   catch{help.textContent=origin+entry;help.style.overflowWrap='anywhere';}
  };
  notice.after(retry,help,copy);
  offerLineInventory(retry,true);
 }
 // 証明はこの画面のメモリだけに保持し、所属や権限は既存のACCOUNT要求で確認する。
 function acceptProof(nonce){
  issue='L07';
  const proof=global.liff.getIDToken();
  if(typeof proof!=='string'||proof.length>8192||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(proof)){
   if(nonce)removeIntent(nonce);
   return 'failed';
  }
  if(nonce){
   issue='L01';
   removeIntent(nonce);
   if(global.sessionStorage.getItem(key)!==null)return 'failed';
  }
  issue='L08';
  global.history.replaceState(null,'',entry);
  if(global.location.pathname!==entry||!trusted()||stopped)return 'failed';
  token=proof;reauthenticate=false;
  if(global.TlhStaff)return global.TlhStaff.enroll('inventory',proof).then(value=>{token=value;return 'ready';});
  return 'ready';
 }
 async function resumeOnce(){
  if(!trusted()||!returning||stopped)return 'failed';
  let finishTimer;const nonce=requestId();
  async function initialize(){
   issue='L06';
   await Promise.race([global.liff.init({liffId:miniId}),new Promise((_,reject)=>{
    finishTimer=global.setTimeout(()=>reject(Error('AUTH_INIT_FAILED')),15000);
   })]);
  }
  try{
   // LINE内で直接開始する場合にブラウザの認証応答を受け入れない。
   if(new URLSearchParams(global.location.search).has('launch')){
    issue='L03';
    if(global.location.search!=='?launch=line'||global.location.hash)return 'failed';
    await initialize();
    issue='L09';
    if(stopped||!global.liff.isInClient())return 'failed';
    issue='L07';
    if(!global.liff.isLoggedIn())return 'failed';
    return acceptProof(null);
   }
   issue='L01';
   await transit.claim(nonce,new URLSearchParams(global.location.search),(issuedAt,step)=>({
    nonce,issuedAt,reauth:step==='reauth',step:step==='oauth'?'oauth':'start'
   }));
   if(!global.sessionStorage.getItem(key)){issue='L02';return 'failed';}
   issue='L03';
   const intent=nonce&&readIntent(nonce);
   if(!intent)return 'failed'; // An unrelated, expired, or direct URL never initializes the SDK.
   const query=new URLSearchParams(global.location.search||'');
   if(query.has('error')){issue='L05';removeIntent(nonce);return 'failed';}
   await initialize();
   if(stopped)return 'failed';
   issue='L03';
   const current=readIntent(nonce);
   if(!current||current.step!==intent.step||current.issuedAt!==intent.issuedAt||current.reauth!==intent.reauth)return 'failed';
   issue='L07';
   const force=current.step==='start'&&current.reauth&&!global.liff.isInClient();
   if(force||!global.liff.isLoggedIn()){
    if(current.step!=='start'||global.liff.isInClient()){removeIntent(nonce);return 'failed';} // Never loop on a failed return.
    issue='L01';
    if(force&&global.liff.isLoggedIn())global.liff.logout();
    await storeIntent({...current,step:'oauth',reauth:false});
    issue='L08';
    await global.liff.login({redirectUri:callbackUrl(nonce)});
    return 'redirecting';
   }
   return acceptProof(nonce);
  }catch{if(nonce)removeIntent(nonce);return 'failed';}
  finally{if(finishTimer!==undefined)global.clearTimeout(finishTimer);}
 }
 global.TlhInventoryLogin=Object.freeze({
  sameTabVersion:1,
  recovery,
  getToken:()=>stopped?null:token,
  clearToken:()=>{token=null;reauthenticate=true;},
  isReturning:()=>returning,
  resume:()=>resumed||(resumed=resumeOnce()),
  async restore(){if(returning||!trusted()||stopped)return false;token=await global.TlhStaff?.restore();return !!token&&!stopped;},
  async login(){
   if(await global.TlhStaff?.begin("inventory")){token=global.TlhStaff.token();return "ready";}
   if(!trusted()||stopped||!allowedEntry.has(global.location.pathname))throw Error('LOGIN_UNAVAILABLE');
   if(started)throw Error('BUSY');
   const nonce=newNonce();
   started=true;
   try{await storeIntent({nonce,issuedAt:Date.now(),reauth:!!global.TlhStaff||reauthenticate,step:'start'});global.location.assign(callbackUrl(nonce));}
   catch{removeIntent();started=false;throw Error('LOGIN_UNAVAILABLE');}
   return 'redirecting';
  }
 });
 global.addEventListener('pagehide',()=>{stopped=true;token=null;});
})(window);
