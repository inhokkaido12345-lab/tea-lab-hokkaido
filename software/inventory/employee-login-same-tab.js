/** LINE authentication stays in this tab; the LIFF landing document becomes Inventory.
 * Only short-lived routing state is stored across redirects. The ID token never leaves this
 * document's memory except for a normal authorized Inventory request over the existing transport. */
(function(global){
 'use strict';
 const origin='https://tealabhokkaido.com',entry='/software/inventory/';
 const callback='/software/worktime/inventory/auth/return/';
 const key='tlh.inventory.login-transit.v1',ttl=10*60*1000;
 const allowedEntry=new Set([entry,entry+'index.html','/inventory/','/workforce/inventory/']);
 const returning=[callback,callback+'index.html'].includes(global.location.pathname);
 const trusted=()=>global===global.top&&global.location.origin===origin;
 let token=null,stopped=false,reauthenticate=false,started=false,resumed=null;
 const removeIntent=(nonce)=>{try{
  if(nonce&&JSON.parse(global.sessionStorage.getItem(key))?.nonce!==nonce)return;
  global.sessionStorage.removeItem(key);
 }catch{}};
 const storeIntent=intent=>{
  const text=JSON.stringify(intent);global.sessionStorage.setItem(key,text);
  if(global.sessionStorage.getItem(key)!==text)throw Error('LOGIN_STORAGE_UNAVAILABLE');
 };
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
   L02:'ログインを開始したタブの記録が見つかりません。',
   L03:'ログインの開始時とお戻りの際の情報が一致しないか、10分を経過しました。',
   L05:'LINEでの本人確認が中断されました。',
   L06:'LINEのログイン機能を読み込めませんでした。',
   L07:'LINEからログイン結果を受け取れませんでした。',
   L08:'LINEでの本人確認を完了できませんでした。'
  };
  try{global.history.replaceState(null,'',entry)}catch{}
  notice.textContent=messages[issue]+'（'+issue+'）';
  const retry=document.createElement('button'),copy=document.createElement('button'),help=document.createElement('p');
  retry.type=copy.type='button';
  // 在庫本体のsyncControlLocksは、本人確認前にログイン用の操作だけを許可する。
  retry.dataset.recovery=copy.dataset.recovery='login';
  retry.textContent='この画面でログインをやり直す';
  retry.onclick=()=>{
   if(stopped||started)return;
   started=true;retry.disabled=true;
   try{
    const nonce=newNonce();
    storeIntent({nonce,issuedAt:Date.now(),reauth:true,step:'start'});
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
 }
 async function resumeOnce(){
  if(!trusted()||!returning||stopped)return 'failed';
  let finishTimer;const nonce=requestId();
  try{
   issue='L01';
   if(!global.sessionStorage.getItem(key)){issue='L02';return 'failed';}
   issue='L03';
   const intent=nonce&&readIntent(nonce);
   if(!intent)return 'failed'; // An unrelated, expired, or direct URL never initializes the SDK.
   const query=new URLSearchParams(global.location.search||'');
   if(query.has('error')){issue='L05';removeIntent(nonce);return 'failed';}
   issue='L06';
   if(!global.liff){removeIntent(nonce);return 'failed';}
   await Promise.race([global.liff.init({liffId:'2011940133-JXUDzLnG'}),new Promise((_,reject)=>{
    finishTimer=global.setTimeout(()=>reject(Error('AUTH_INIT_FAILED')),15000);
   })]);
   if(stopped)return 'failed';
   issue='L03';
   const current=readIntent(nonce);
   if(!current||current.step!==intent.step||current.issuedAt!==intent.issuedAt||current.reauth!==intent.reauth)return 'failed';
   issue='L07';
   const force=current.step==='start'&&current.reauth&&!global.liff.isInClient();
   if(force||!global.liff.isLoggedIn()){
    if(current.step!=='start'||global.liff.isInClient()){removeIntent(nonce);return 'failed';} // Never loop on a failed return.
    issue='L01';
    storeIntent({...current,step:'oauth',reauth:false});
    issue='L08';
    if(force&&global.liff.isLoggedIn())global.liff.logout();
    await global.liff.login({redirectUri:callbackUrl(nonce)});
    return 'redirecting';
   }
   const proof=global.liff.getIDToken();
   if(typeof proof!=='string'||proof.length>8192||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(proof)){removeIntent(nonce);return 'failed';}
   // Consume once before enabling regular app calls. Keep the same JS document/memory.
   issue='L01';
   removeIntent(nonce);
   if(global.sessionStorage.getItem(key)!==null)return 'failed';
   issue='L08';
   global.history.replaceState(null,'',entry);
   if(global.location.pathname!==entry||!trusted())return 'failed';
   token=proof;reauthenticate=false;
   return 'ready';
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
  async login(){
   if(!trusted()||stopped||!allowedEntry.has(global.location.pathname))throw Error('LOGIN_UNAVAILABLE');
   if(started)throw Error('BUSY');
   const nonce=newNonce();
   started=true;
   try{storeIntent({nonce,issuedAt:Date.now(),reauth:reauthenticate,step:'start'});global.location.assign(callbackUrl(nonce));}
   catch{removeIntent();started=false;throw Error('LOGIN_UNAVAILABLE');}
   return 'redirecting';
  }
 });
 global.addEventListener('pagehide',()=>{stopped=true;token=null;});
})(window);
