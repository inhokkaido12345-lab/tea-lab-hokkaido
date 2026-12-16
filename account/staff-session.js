/**
 * TLH従業員4画面の本人確認。LINE復帰時だけ端末鍵を登録し、普段は各画面が以前と同じ権限照会を行う。
 * 削除すると端末間ではなく同一ブラウザ内のログイン共有・一括失効が止まる。一般概念は proof of possession。
 * 期限・署名形式の改変は Account/LineAuthService.gs と同時に行う。生のLINE証明や権限を保存しない。
 * Subjectや氏名は端末に残さない。同一オリジンのスクリプトは鍵を利用できるので外部スクリプトの追加は要審査。
 * 検査は tests/staff-session.test.mjs と4画面のLINE復帰・再読込・別タブの失効。顧客ページには組み込まない。
 */
(function(g){
 'use strict';
 if(g!==g.top||location.origin!=='https://tealabhokkaido.com'||!g.indexedDB||!g.FormDataEvent||!g.navigator?.locks?.request||!g.crypto?.subtle)return;
 const endpoint='https://script.google.com/macros/s/AKfycbz12iRGRd1FSnmYLmfYR7ZhxNvt37LM7dXjKIqnVIaJ_Bw0B6N_YZIYIVxabp92E7PG7w/exec';
 const name='tlh.staff.v1', encoder=new TextEncoder();
 const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
 const random=n=>hex(crypto.getRandomValues(new Uint8Array(n)));
 const macKey=(str,usage)=>crypto.subtle.importKey('raw',encoder.encode(str),{name:'HMAC',hash:'SHA-256'},false,[usage]);
 const sign=async(key,msg)=>hex(await crypto.subtle.sign('HMAC',key,encoder.encode(msg)));
 const exclusive=fn=>navigator.locks.request(name,fn);
 const supported=()=>!!(g.indexedDB&&crypto.subtle&&navigator.locks?.request&&g.FormDataEvent);
 const channel=g.BroadcastChannel?new BroadcastChannel(name):null;
 let current=null, marker=null, wire=null, timer, bar, closing=false, suspended=false;
 const inLine=()=>/Line\//i.test(navigator.userAgent);
 const home=()=>location.pathname.startsWith('/software/inventory/')?'/software/inventory/':
    location.pathname.startsWith('/software/commerce/')?'/software/commerce/admin/':
    location.pathname.startsWith('/account/')?'/account/':'/software/worktime/';
 // IDB は CryptoKey を非抽出のまま複製する。文字列の秘密鍵を Web Storage に置かない。
 function database(value){
  return new Promise((resolve,reject)=>{
   const open=indexedDB.open(name,1);
   open.onupgradeneeded=()=>open.result.createObjectStore('device');
   open.onblocked=open.onerror=()=>reject(Error('STORAGE'));
   open.onsuccess=()=>{
    const db=open.result;
    try{
     const tx=db.transaction('device',value===undefined?'readonly':'readwrite'),store=tx.objectStore('device');
     const req=value===undefined?store.get('active'):value===null?store.delete('active'):store.put(value,'active');
     tx.oncomplete=()=>resolve(req.result);tx.onabort=()=>reject(Error('STORAGE'));
    }catch{reject(Error('STORAGE'))}finally{db.close()}
   };
  });
 }
 function related(source,target){
  try{for(let i=0;i<8&&source;i++){if(source===target)return true;if(source===source.parent)return false;source=source.parent}}catch{}
  return false;
 }
 // 送信先は固定。署名済みの結果だけを採用し、返信鍵と端末鍵は分離する。
 async function send(fields,nonce=random(16)){
  const responseKey=random(32),key=await macKey(responseKey,'verify');
  return new Promise((resolve,reject)=>{
   const frame=document.createElement('iframe'),form=document.createElement('form');
   frame.name='session_'+nonce;frame.hidden=true;frame.referrerPolicy='no-referrer';
   form.target=frame.name;form.method='POST';form.action=endpoint;form.hidden=true;
   for(const [k,v] of Object.entries({action:'bridgeStaffSessionV1',...fields,nonce,responseKey})){
    const f=document.createElement('input');f.type='hidden';f.name=k;f.value=v;form.append(f);
   }
   function done(reply){
    clearTimeout(timeout);g.removeEventListener('message',receive);form.remove();frame.remove();
    if(reply)resolve(reply);else reject(Error('SESSION_UNAVAILABLE'));
   }
   async function receive(e){
    if(!related(e.source,frame.contentWindow)||!(e.origin==='null'||/^https:\/\/(?:script\.google\.com|(?:[a-z0-9-]+-)?script\.googleusercontent\.com)$/.test(e.origin)))return;
    const d=e.data;
    if(d?.type!=='TLH_SESSION_V1'||d.nonce!==nonce||typeof d.data!=='string'||d.data.length>350||!/^[a-f0-9]{64}$/.test(d.mac))return;
    try{
     if(await crypto.subtle.verify('HMAC',key,Uint8Array.from(d.mac.match(/../g),s=>parseInt(s,16)),encoder.encode([d.type,nonce,d.data].join('\n'))))done(JSON.parse(d.data));
    }catch{}
   }
   const timeout=setTimeout(()=>done(),20000);
   g.addEventListener('message',receive);document.body.append(frame,form);
   try{form.submit()}catch{done()}finally{form.remove()}
  });
 }
 function style(){
  if(document.getElementById('tlh-session-style'))return;
  const node=document.createElement('style');node.id='tlh-session-style';
  node.textContent='#tlh-session{display:flex;flex-wrap:wrap;gap:4px 12px;align-items:center;justify-content:flex-end;background:#f6f5ef;color:#252829;border-bottom:1px solid #ddd;padding:5px 14px;font:500 12px/1.6 system-ui,sans-serif}#tlh-session button,#tlh-device button{font:600 13px/1.5 system-ui,sans-serif;letter-spacing:normal;min-height:34px;color:#2f5452;background:white;padding:6px 12px;min-width:0;width:auto;border:1px solid #2f5452;border-radius:5px;cursor:pointer}#tlh-device{background:#fff;color:#252829;max-width:min(90vw,360px);box-sizing:border-box;padding:22px;border:0;border-radius:8px;margin:auto;font:14px/1.6 system-ui,sans-serif}#tlh-device::backdrop{background:#0007}#tlh-device button{display:block;width:100%;margin:12px 0 0;min-height:44px}#tlh-device button:first-of-type{background:#2f5452;color:white}@media print{#tlh-session,#tlh-device{display:none!important}}';
  document.head.append(node);
 }
 function cover(text,retry){
  clearTimeout(timer);marker=wire=null;closing=true;style();
  const message=document.createElement('div');message.id='tlh-session';message.setAttribute('role','alert');message.textContent=text;
  if(retry){
   const button=document.createElement('button');button.textContent='再試行';button.onclick=retry;message.append(button);
  }
  document.querySelectorAll('dialog[open]').forEach(d=>d.close());
  // 未確定の返信ハンドラーは要素を参照する。画面を覆い、既存DOMを破壊せずに入力と印刷を止める。
  bar?.remove();bar=message;
  const shield=document.createElement('style');
  shield.textContent='body[data-tlh-locked]>*:not(#tlh-session){display:none!important}body[data-tlh-locked] #tlh-session{display:flex!important;position:fixed;inset:0;align-content:center;justify-content:center;padding:24px;z-index:2147483647}@media print{body[data-tlh-locked]{display:none!important}}';
  document.head.append(shield);document.body.dataset.tlhLocked='true';document.body.prepend(message);
 }
 function stop(){
  cover('ログインを終了しました。');location.replace(home());
 }
 function remoteStop(){
  cover('別の画面でログアウトしました。',()=>location.replace(home()));
  bar.querySelector('button').textContent='ログイン画面へ';
 }
 function notify(id){channel?.postMessage(id);try{localStorage.setItem(name+'.event',random(8))}catch{}}
 async function revoke(row){
  const nonce=random(16),tag=await sign(row.key,'CLOSE.'+row.id+'.'+nonce);
  const result=await send({command:'CLOSE',id:row.id,tag},nonce);
  if(result.code!=='CLOSED')throw Error('CLOSE_FAILED');
  await database(null);
 }
 async function logout(){
  const row=current;
  cover('この端末でログアウトしています…');
  try{
   await exclusive(async()=>{
    const live=await database();
    if(!live||live.id!==row.id)return;
    await database({...row,pending:true});notify(row.id);
    await revoke(row);
   });
   stop();
  }catch{cover('端末をロックしました。サーバーでの失効は未確認です。通信を確認してください。',logout)}
 }
 function show(){
  if(bar)bar.remove();
  style();bar=document.createElement('div');bar.id='tlh-session';
  const label=document.createElement('span');
  label.textContent=(current.device==='personal'?'個人端末':'共用端末')+'　'+new Date(current.until).toLocaleString('ja-JP',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})+'まで';
  const button=document.createElement('button');button.type='button';button.dataset.recovery='login';
  button.textContent='ログアウト';button.title='このブラウザのTLH業務アプリすべてからログアウト';button.onclick=logout;
  bar.append(label,button);document.body.prepend(bar);
 }
 function valid(){return !closing&&!suspended&&current&&Date.now()+current.offset<current.until}
 function token(){return valid()?marker:null}
 // 画面内の未確定操作には同じ照合番号を使い、通信時だけ短寿命の署名に差し替える。
 // form.action は name=action の入力欄と衝突するため、必ず属性で固定送信先を照合する。
 function proof(){
  if(!valid()||!wire||Date.now()+current.offset-wire.at>=295000)return null;
  return wire.value;
 }
 document.addEventListener('formdata',e=>{
  const form=e.target,data=e.formData;
  if(!marker||data.get('idToken')!==marker)return;
  const allowed=form.getAttribute('method')?.toUpperCase()==='POST'&&form.getAttribute('action')===endpoint;
  data.set('idToken',allowed?proof()||'':'');
 },true);
 async function renew(){
  clearTimeout(timer);
  if(!valid()){if(current&&!closing&&!suspended)stop();return}
  const row=current,at=Date.now()+row.offset,body='TLH1.'+row.id+'_'+at;
  const value=body+'.'+await sign(row.key,body);
  if(current!==row||!valid())return;
  wire={at,value};
  timer=setTimeout(()=>renew().catch(stop),Math.min(120000,Math.max(0,row.until-Date.now()-row.offset)));
 }
 async function activate(row){
  if(closing)return null;
  current=row;marker='TLHpage.'+random(16)+'.local';
  await renew();if(!proof())throw Error('EXPIRED');
  show();return marker;
 }
 async function recheck(){
  if(!current||closing)return;
  const row=await database();
  if(!row||row.pending||row.id!==current.id){remoteStop();return}
  if(Date.now()+row.offset>=row.until){stop();return}
  suspended=false;await renew();
 }
 channel?.addEventListener('message',e=>{if(current&&current.id===e.data&&!closing)remoteStop()});
 g.addEventListener('storage',e=>{if(e.key===name+'.event')recheck().catch(stop)});
 g.addEventListener('pageshow',e=>{if(e.persisted&&current)recheck().catch(stop)});
 g.addEventListener('pagehide',()=>{suspended=true;clearTimeout(timer)});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)recheck().catch(stop)});
 async function restore(){
  if(!supported()||inLine())return null;
  try{
   return await exclusive(async()=>{
    const row=await database();
    if(!row)return null;
    if(row.pending){current=row;await revoke(row);current=null;return null}
    if(!Number.isSafeInteger(row.until)||!Number.isSafeInteger(row.offset)||Date.now()+row.offset>=row.until){
     await database(null);return null;
    }
    return activate(row);
   });
  }catch{
   if(current?.pending){cover('前回のログアウトは未確認です。接続後に再試行してください。',logout);throw Error('PENDING')}
   return null;
  }
 }

 // 本人の明示操作だけで選ぶ。端末種別は画面幅やOSから推測しない。引継ぎ失敗時は短い方。
 async function begin(service){
  if(!supported()||inLine())return;
  if(await restore())return token();
  style();
  const device=await new Promise(resolve=>{
   const box=document.createElement('dialog');box.id='tlh-device';box.setAttribute('aria-label','ログインの保持時間');
   box.innerHTML='<strong>この端末の使い方</strong><p>同じブラウザで4つの業務アプリにログインします。共用端末は交代前にログアウトしてください。</p>';
   for(const [value,label] of [['shared','共用端末　12時間'],['personal','自分専用の端末　30日間']]){
    const b=document.createElement('button');b.type='button';b.dataset.recovery='login';b.textContent=label;
    b.onclick=()=>box.close(value);box.append(b);
   }
   box.onclose=()=>{box.remove();resolve(box.returnValue)};
   document.body.append(box);box.showModal();
  });
  if(!device)throw Error('CANCELLED');
  sessionStorage.setItem(name+'.'+service,JSON.stringify({device,at:Date.now()}));
 }
 function intent(service){
  try{
   const item=JSON.parse(sessionStorage.getItem(name+'.'+service));
   if(item&&Date.now()>=item.at&&Date.now()-item.at<600000)return item.device;
  }catch{}
  return null;
 }
 async function enroll(service,idToken){
  if(!supported()||inLine())return idToken;
  const device=intent(service)==='personal'?'personal':'shared';
  sessionStorage.removeItem(name+'.'+service);
  if(!idToken||!/^[-\w]+\.[-\w]+\.[-\w]+$/.test(idToken))throw Error('NO_TOKEN');
  return exclusive(async()=>{
   const old=await database();
   if(old)throw Error('SESSION_CHANGED');
   const deviceKey=random(32),key=await macKey(deviceKey,'sign');
   const v=await send({command:'ISSUE',device,deviceKey,idToken});
   if(v.code==='ONCE')return idToken;
   if(v.code!=='ISSUED'||!/^[a-f0-9]{32}$/.test(v.id)||!Number.isSafeInteger(v.start)||
      !Number.isSafeInteger(v.until)||v.until-v.start!==(device==='personal'?720:12)*3600000){
    const note=v.code==='LIMIT'?'保持できる端末数の上限です。別の端末でログアウトしてください。':'端末の本人確認を完了できませんでした。もう一度ログインしてください。';
    cover(note,()=>location.replace(home()));throw Error('SESSION_DENIED');
   }
   const row={id:v.id,key,device,until:v.until,offset:v.start-Date.now()};
   try{await database(row)}catch{
    // 保存不能時には新しい鍵を使い続けない。
    await revoke(row);return idToken;
   }
   return activate(row);
  });
 }
 // 勤怠の各画面から明示的に使うアダプター。LINE SDKそのものや顧客LIFFは変更しない。
 const sdk=g.liff;
 let once=null,job;
 const time=Object.freeze({
  init(options){
   if(!job)job=(async()=>{
    if(await restore())return;
    const returning=intent('time')&&new URLSearchParams(location.search).has('code')&&new URLSearchParams(location.search).has('state');
    await sdk.init(options);
    if(sdk.isInClient()||!supported()){once=sdk.isLoggedIn()?sdk.getIDToken():null;return}
    if(returning&&sdk.isLoggedIn()){
     const result=await enroll('time',sdk.getIDToken());
     if(!current)once=result;
    }
   })();
   return job;
  },
  isInClient:()=>!current&&!!sdk?.isInClient?.(),
  isLoggedIn:()=>!!(current?token():once),
  getIDToken:()=>current?token():once,
  getVersion:()=>sdk?.getVersion?.()||'TLH',
  getOS:()=>sdk?.getOS?.()||'unknown',
  logout(){once=null;if(current)return logout();if(sdk?.isLoggedIn()&&!sdk.isInClient())sdk.logout()},
  async login(options){
   if(current||closing)return;
   try{
    if(await begin('time')){location.reload();return}
    if(sdk.isLoggedIn()&&!sdk.isInClient())sdk.logout();
    await sdk.login(options);
   }catch{location.replace(home())}
  }
 });
 g.TlhStaff=Object.freeze({begin,restore,enroll,token,proof,time,logout});
})(window);
