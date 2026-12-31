/**
 * TLH Device / Inventory. IndexedDBには取出し不可の署名鍵だけを保存する。
 * LINEの証明・PIN・解錠用セッションを保存しない。署名は別の命令に転用できない。
 * 通信はemployee-transportと共有し、署名済み応答だけを画面へ渡す。
 */
(function(g){
 'use strict';
 const base=g.TlhInventoryLogin;
 if(!base||g!==g.top||g.location.origin!=='https://tealabhokkaido.com')return;
 const $=id=>document.getElementById(id),el=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n;};
 const bytes=text=>new TextEncoder().encode(text);
 const hex=buffer=>Array.from(new Uint8Array(buffer),b=>b.toString(16).padStart(2,'0')).join('');
 const digest=text=>crypto.subtle.digest('SHA-256',bytes(text));
 const status=el('p',''),root=el('div',''),panel=el('div','');
 let key=null,session='-',identity=null,last=0,wire,busy=false,timer,unlockedAt=0;
 const hint=el('small','TLH DEVICE　/　在庫管理');
 root.id='tlh-device';status.setAttribute('role','status');root.hidden=true;
 root.append(hint,panel,status);$('line-login').after(root);
 function storage(mode,value){
  return new Promise((resolve,reject)=>{
   const req=indexedDB.open('tlh-device-inventory-v1',1);
   req.onupgradeneeded=()=>req.result.createObjectStore('credentials');
   req.onerror=req.onblocked=()=>reject(Error('STORAGE'));
   req.onsuccess=()=>{
    const db=req.result;
    try{
    const tx=db.transaction('credentials',mode==='read'?'readonly':'readwrite');
    const store=tx.objectStore('credentials');
    const op=mode==='read'?store.get('current'):mode==='remove'?store.delete('current'):store.put(value,'current');
    tx.oncomplete=()=>{db.close();resolve(op.result);};
    tx.onabort=()=>{db.close();reject(Error('STORAGE'));};
    }catch{db.close();reject(Error('STORAGE'));}
   };
  });
 }
 function button(title,action){
  const b=el('button',title);b.type='button';b.dataset.recovery='login';b.onclick=()=>run(action);return b;
 }
 const messages={DEVICE_DIRECTORY:'TLH Accountに接続できません。通信を確認してから再試行してください。',
  DEVICE_BINDING:'管理者に在庫の店舗設定の確認を依頼してください。',DEVICE_DENIED:'登録を確認できません。登録コードの期限・端末の失効を管理者に確認してください。',
  DEVICE_PIN:'PINを確認してください。',DEVICE_BLOCKED:'連続して間違えたため、一時停止中です。5分後にお試しください。',
  DEVICE_CLOCK:'iPadの日付と時刻を自動設定にしてください。',DEVICE_STALE:'別のタブを閉じて開き直してください。',
  STORAGE:'端末鍵を保存できません。通常のブラウザから開いてください。',
  UNSUPPORTED:'このブラウザは端末鍵に対応していません。OSを更新するかLINEログインをご利用ください。',
  CODE:'16文字の登録コードを入力してください。',PIN:'スタッフを選び、6桁の個人PINを入力してください。'};
 async function run(fn){
  if(busy)return;
  busy=true;status.textContent='確認しています…';
  try{await fn();status.textContent='';}
  catch(e){status.textContent=messages[e.message]||'確認できませんでした。通信を確認し、もう一度お試しください。';}
  finally{busy=false;}
 }
 function scope(locked){
  $('line-login').hidden=true;root.hidden=false;
  document.body.classList.add('td-mode');document.body.classList.toggle('td-locked',locked);
  if(locked){identity=null;clearTimeout(timer);g.TlhInventoryView?.invalidate?.();}
 }
 async function call(input){
  const r=await wire('DEVICE',input);
  if(!r.ok)throw Error(r.code);return r.value;
 }
 // タブの交代時は旧画面を残さない。サーバー側でも最終利用時刻とPIN変更を検査する。
 async function lock(){
  scope(true);panel.replaceChildren(el('p','端末をロックしています…'));
  try{await call({op:'lock'});}finally{session='-';g.location.reload();}
 }
 function arm(){
  clearTimeout(timer);
  if(session!=='-'&&identity)timer=setTimeout(()=>void lock().catch(()=>{}),Math.max(0,Math.min(300000,unlockedAt+43200000-Date.now())));
 }
 function enter(info,person){
  identity='device:'+crypto.randomUUID();scope(false);
  panel.replaceChildren(el('strong',info.name+'　'+(person||'端末名義')));
  if(person){unlockedAt=Date.now();panel.append(button('交代・ロック',lock));arm();}
  panel.append(button('端末設定',async()=>{if(person)await lock();else{scope(true);await hello(true);}}));
  $('refresh').click();
 }
 function removeButton(){
  return button('このブラウザの登録を解除',async()=>{
   if(!confirm('このブラウザの端末鍵を消去します。再登録には新しいコードが必要です。管理者にも失効を依頼してください。'))return;
   await storage('remove');g.location.reload();
  });
 }
 function show(info,settings=false){
  if(!info.required&&!settings){enter(info);return;}
  scope(true);session='-';panel.replaceChildren(el('h2',info.name));
  if(!info.required)panel.append(button('在庫に戻る',async()=>enter(info)));
  else if(info.people.length){
   const select=el('select',''),pin=el('input','');
   select.setAttribute('aria-label','スタッフ');select.add(new Option('スタッフを選択',''));
   info.people.forEach(p=>select.add(new Option(p.name,p.id)));
   pin.type='password';pin.inputMode='numeric';pin.maxLength=6;pin.autocomplete='off';pin.placeholder='個人PIN（6桁）';
   pin.setAttribute('aria-label','個人PIN');select.dataset.recovery=pin.dataset.recovery='login';
   const unlock=button('在庫を開く',async()=>{
    const person=info.people.find(p=>p.id===select.value),value=pin.value;pin.value='';
    if(!person||!/^\d{6}$/.test(value))throw Error('PIN');
    const material=await crypto.subtle.importKey('raw',bytes(value),'PBKDF2',false,['deriveBits']);
    const proof=hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt:bytes(person.salt)},material,256));
    const next=hex(crypto.getRandomValues(new Uint8Array(32)));
    await call({op:'unlock',person:person.id,proof,session:hex(await digest(next))});
    session=next;enter(info,person.name);
   });
   pin.onkeydown=e=>{if(e.key==='Enter')unlock.click();};
   panel.append(select,pin,unlock);
  }else panel.append(el('p','管理者にTLH Accountの在庫権限と個人PINの確認を依頼してください。'));
  panel.append(removeButton());
 }
 function failed(){
  scope(true);session='-';
  panel.replaceChildren(el('p','端末を確認できませんでした。'),button('登録状態を確認',()=>hello()),removeButton());
 }
 async function hello(settings=false){
  try{show(await call({op:'hello'}),settings);}catch(e){failed();throw e;}
 }
 function offer(){
  root.hidden=false;
  panel.replaceChildren(button('業務端末として登録',async()=>{
   const code=el('input','');code.autocomplete='off';code.autocapitalize='characters';code.maxLength=24;
   code.placeholder='XXXX-XXXX-XXXX-XXXX';code.setAttribute('aria-label','登録コード');code.dataset.recovery='login';
   panel.replaceChildren(el('p','管理者が発行した登録コードを入力してください。'),code,button('端末を登録',async()=>{
    const value=code.value.toUpperCase().replace(/[\s-]/g,'');code.value='';
    if(!/^[A-Z2-9]{16}$/.test(value))throw Error('CODE');
    let pair;
    try{pair=await crypto.subtle.generateKey('Ed25519',false,['sign','verify']);}catch{throw Error('UNSUPPORTED');}
    const pk=hex(await crypto.subtle.exportKey('raw',pair.publicKey));
    const candidate={pk,id:hex(await digest(pk)).slice(0,32),privateKey:pair.privateKey};
    // 先に端末へ保存してからコードを消費する。応答喪失後は同じ鍵で登録状態を問い合わせる。
    await storage('save',candidate);key=await storage('read');
    if(!key||key.id!==candidate.id||key.privateKey.extractable)throw Error('STORAGE');
    scope(true);
    try{show(await call({op:'activate',pk,code:value}));}
    catch(e){if(e.message==='DEVICE_DENIED'){await storage('remove');key=null;document.body.classList.remove('td-mode','td-locked');$('line-login').hidden=false;offer();}else failed();throw e;}
   }),button('戻る',async()=>offer()));code.focus();
  }));
 }
 g.TlhInventoryLogin=Object.freeze({...base,getToken:()=>key?identity:base.getToken(),
  clearToken:()=>{if(key)failed();else base.clearToken();}});
 g.TlhInventoryDevice=Object.freeze({
  async start(send){
   wire=send;
   try{key=await storage('read');}catch{return false;}
   if(!key)return false;
   scope(true);setTimeout(()=>run(()=>hello()),0);return true;
  },
  offer,hasKey:()=>!!key,
  async proof(p){
   last=Math.max(Date.now(),last+1);
   const prefix=['TD1',key.id,last,session].join('.');
   const msg=JSON.stringify([prefix,p.action,p.command,p.nonce,p.responseKey,p.input]);
   const sig=await crypto.subtle.sign('Ed25519',key.privateKey,await digest(msg));
   return prefix+'.'+hex(sig);
  },
  received(command,code){
   if(command==='DEVICE'||!key)return;
   if(code==='OK'){arm();return;}
   if(code.startsWith('DEVICE_')||code==='AUTH_REQUIRED'){
    scope(true);session='-';setTimeout(()=>run(()=>hello()),0);
   }
  }
 });
 // Safariの戻る操作でキャッシュされた画面が復帰した場合も、担当者を再確認する。
 g.addEventListener('pageshow',event=>{if(event.persisted&&key)g.location.reload();});
 g.addEventListener('pagehide',()=>{identity=null;session='-';clearTimeout(timer);if(key)scope(true);});
})(window);
