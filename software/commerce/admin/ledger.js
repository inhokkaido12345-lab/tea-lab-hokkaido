'use strict';
// 在庫管理と同じく、フォームの送信結果を一時的な iframe で受け取る。
// nonce はどの操作への返信かを示し、1回限りの鍵で内容を照合する。本人・権限はサーバーで確認する。
async function commercePost(url,role,proof,command){
  if(window!==window.top||location.origin!=='https://tealabhokkaido.com'||
    !/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url))throw Error();
  const random=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),b=>b.toString(16).padStart(2,'0')).join('');
  const nonce=random(16),responseKey=random(32),encoder=new TextEncoder();
  const key=await crypto.subtle.importKey('raw',encoder.encode(responseKey),{name:'HMAC',hash:'SHA-256'},false,['verify']);
  return new Promise((resolve,reject)=>{
    const frame=document.createElement('iframe'),form=document.createElement('form');
    frame.name='reservation_'+nonce;frame.hidden=true;frame.referrerPolicy='no-referrer';
    form.target=frame.name;form.method='post';form.action=url;form.hidden=true;
    for(const [name,value] of Object.entries({nonce,responseKey,role,proof,mode:rehearsal?'test':'live',command:JSON.stringify(command)})){
      const field=document.createElement('input');
      field.type='hidden';field.name=name;field.value=value;form.append(field);
    }
    function related(source){
      try{for(let i=0;source&&i<8;i++){
        if(source===frame.contentWindow)return true;
        if(source===source.parent)break;
        source=source.parent;
      }}catch{}
      return false;
    }
    function finish(out){
      clearTimeout(timer);window.removeEventListener('message',receive);frame.remove();form.remove();
      if(out)resolve(out);else reject(Error('通信を確認できませんでした。'));
    }
    async function receive(e){
      if(!related(e.source)||!(/^https:\/\/(?:script\.google\.com|(?:[a-z0-9-]+-)?script\.googleusercontent\.com)$/.test(e.origin)||e.origin==='null'))return;
      const v=e.data;
      if(!v||v.type!=='TLH_COMMERCE_V1'||v.nonce!==nonce||!Number.isInteger(v.status)||
        typeof v.data!=='string'||!/^[a-f0-9]{64}$/.test(v.mac))return;
      const bytes=Uint8Array.from(v.mac.match(/../g),b=>parseInt(b,16));
      const text=[v.type,nonce,v.status,v.data].join('\n');
      if(await crypto.subtle.verify('HMAC',key,bytes,encoder.encode(text)))
        finish({status:v.status,ok:v.status===200,json:async()=>JSON.parse(v.data)});
    }
    const timer=setTimeout(()=>finish(),45000);
    window.addEventListener('message',receive);
    document.body.append(frame,form);
    try{form.submit();form.remove()}catch{finish()}
  });
}

// 日付はすべて日本時間の壁時計を YYYY-MM-DDTHH:mm で渡す。
// UTCで暦だけを計算すると、端末のタイムゾーンに左右されない。
const iso = d => d.toISOString().slice(0,10);
const shift = (day,n) => iso(new Date(Date.parse(day+'T00:00Z')+86400000*n));
// 画面の選択範囲と、サーバーが受理する範囲を同じ値から作る。締切ちょうどは受付終了。
const leadDays=3, cutoffTime='18:00', firstPickup='11:00', lastPickup='20:00';
const end = day => shift(day,-leadDays)+'T'+cutoffTime;
const earliestPickup = at => shift(at.slice(0,10),leadDays+(at.slice(11,16)>=cutoffTime?1:0));
// 時刻は必ずゼロ埋めの24時間表記に限定する。これで文字列順と時刻順が一致する。
const validPickup = time => typeof time==='string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time)
  && time>=firstPickup && time<=lastPickup;
function opens(day){
  const [y,m,d] = day.split('-').map(Number);
  const last = new Date(Date.UTC(y,m-1,0)).getUTCDate();
  return iso(new Date(Date.UTC(y,m-2,Math.min(d,last))))+'T00:00';
}
function valid(day){
  return typeof day==='string' && /^20\d\d-\d\d-\d\d$/.test(day)
    && Number.isFinite(Date.parse(day)) && shift(day,0)===day;
}
const open = (day,now) => valid(day) && now>=opens(day) && now<end(day);
// 暦上の受付期間と、店舗の休業日を分ける。途中に休業日があっても翌日以降を探せる。
const closedOn = (db,day) => !!db.closures?.[day];
function firstAvailable(db,now){
  for(let day=earliestPickup(now);open(day,now);day=shift(day,1)){
    if(!closedOn(db,day))return day;
  }
  return '';
}
// 管理では当日（単体版は試験時計）、注文では希望受取日を渡す。開始・終了の当日も販売期間に含む。
function productState(p,day){
  if(p.removed)return '削除済み';
  if(p.to&&day>p.to)return '販売終了';
  if(!p.on)return '受付停止';
  if(p.from&&day<p.from)return '販売予定';
  return '販売中';
}
const sells = (p,day) => productState(p,day)==='販売中';
const amount = v => v.lines.reduce((sum,l)=>sum+l.price*l.qty,0);
const count = v => v ? v.lines.reduce((s,l)=>s+l.qty,0) : 0;
const label = o => o.closed==='再販売へ移行'?'店頭販売に切替済み':o.closed || (o.request ? (o.live?'変更申請中':'承認待ち') : '予約確定');
const inStock = o => o.live && !o.closed;
const deadline = o => [o.live,o.request].filter(Boolean).map(v=>end(v.day)).sort()[0];
const answerBy = o => deadline(o).slice(0,11)+'20:00';
// 顧客向けの案内と店舗で再販売を判断できる時刻は同じ設定から算出する。
const graceMinutes=60;
function pickupLimit(v){
  const start=Date.parse(v.day+'T'+v.time+'Z');
  return new Date(start+graceMinutes*60000).toISOString().slice(0,16);
}
const late = (v,now) => now>=pickupLimit(v);
// 「○時まで」に続く2文を予約画面とLINEで共用。取り置きの終了と商品の扱いを分けて伝える。
const pickupTerms=[
  'にお受け取りいただけない場合は、ご予約をキャンセル扱いとさせていただきます。',
  'ご用意した商品は、店頭にて販売いたします。'
];
function ensure(ok,msg){if(!ok)throw Error(msg)}
function checkText(s,n,required=true){
  ensure(typeof s==='string' && s.trim().length<=n && (!required||s.trim()),'ご入力の内容と文字数をお確かめください。');
  return s.trim();
}
// 国内は市外局番から、海外は国番号から。数値型に変換すると先頭の0が失われる。
// 試験台帳では架空の固定値だけを許可し、営業用にはその値を保存させない。
const dummyPhone='00000000000';
function phoneNumber(raw,test=false){
  const number=typeof raw==='string'&&raw.length<=40?raw.normalize('NFKC').replace(/[\s()‐‑–—ー−-]/g,''):'';
  if(test){
    ensure(number===dummyPhone,'試験用の電話番号をご利用ください。画面の更新をお願いいたします。');
  }else{
    ensure(/^0[1-9]\d{8,9}$|^\+[1-9]\d{7,14}$/.test(number),'お電話番号を市外局番からご入力ください。海外の番号には「+」と国番号をお付けください。');
  }
  return number;
}
// 送信先と日時は予約から復元する。ニックネームや電話番号を本文に自動挿入しない。
function contactText(o,body){
  ensure(typeof body==='string'&&body.trim()&&body.length<=500,'ご連絡内容を500文字以内でご入力ください。');
  const stamp=v=>v.day+' '+v.time;
  const times=[o.live?'確定日時　'+stamp(o.live):'',o.request?'ご希望日時　'+stamp(o.request):''].filter(Boolean);
  // 先頭行だけを見出しとして取り出す。プレビュー・保存・送信で同じ文面を使う。
  const text=body.trim(),match=/^【([^【】\r\n]+)】[ \t]*(?:\r?\n|$)/.exec(text);
  const heading=match?match[1].trim():'店舗からのご連絡';
  const content=match?text.slice(match[0].length).trim():text;
  ensure(heading&&content,'見出しとご連絡の本文をご入力ください。');
  return ['【'+heading+'】','The TEA　ココノススキノ店','予約番号 '+o.id,...times,'',content].join('\n');
}
// 注文時に照合する食品情報とは分け、紹介文の長さだけを画面とサーバーで共有する。
const curationLimit=240;
// 味ごとの保存名・表示名・文字数。空欄は未登録であり、アレルゲンなしを意味しない。
const foodFields=[
  ['ingredients','原材料',500],['allergens','アレルゲン',160],
  ['shelfLife','消費期限',100],['storage','保存方法',160]
];
function sameFood(a,b){
  return foodFields.every(([key])=>(a?.[key]??'')===(b?.[key]??''));
}
// 確認画面で見積もり、受信時に再計算する。端末から送られた商品名や合計は採用しない。
function quote(db,r,now){
  ensure(open(r.day,now),'ご予約は、お受け取り日の1か月前から'+leadDays+'日前の'+cutoffTime+'まで承ります。');
  ensure(!closedOn(db,r.day),'ご指定の日は休業日でございます。別のお受け取り日をお選びください。');
  ensure(validPickup(r.time),'お受け取りの時刻は'+firstPickup+'〜'+lastPickup+'の間でお選びください。');
  ensure(Array.isArray(r.lines)&&r.lines.length,'ご希望のお菓子をお選びください。');
  const seen=new Set();
  const lines=r.lines.map(({sku,price,qty,food})=>{
    const p=db.menu.find(x=>x.sku===sku);
    ensure(p&&sells(p,r.day)&&!seen.has(sku),'ご指定の日にご用意できない商品、または重複した商品がございます。内容をお確かめください。');
    ensure(price===p.price,'価格が変更されました。恐れ入りますが、もう一度お選びください。');
    ensure(Number.isSafeInteger(qty)&&qty>0,'個数は1以上の整数でご入力ください。');
    seen.add(sku);
    // 確認後にレシピ等が変わった場合は再確認を求め、予約には店舗側の値を残す。
    ensure(sameFood(food,p.food),'商品情報が更新されました。前の画面に戻り、「更新する」を押して内容をお確かめください。');
    return {sku,qty,price,item:p.item,flavor:p.flavor,...(p.food?{food:{...p.food}}:{})};
  });
  ensure(Number.isSafeInteger(amount({lines})),'合計金額を計算できませんでした。ご希望の個数をお確かめください。');
  return {day:r.day,time:r.time,alias:checkText(r.alias,24),phone:phoneNumber(r.phone,db.testPhone),note:checkText(r.note??'',160,false),lines};
}
const catalogOps=['product','addItem','addFlavor','removeItem','removeFlavor','restore','setClosure'];

// 予約画面・予約台帳の初期表示とログイン後の共通ロゴ。印刷用の店名は帳票側で管理する。
// このHTMLには固定の表記だけを入れる。予約者の名前や備考は混ぜない。
const shopName='The TEA';
const orderHeader=`<div class="order-brand"><img src="/software/commerce/Order.png" width="800" height="325" alt="${shopName} ORDER COCONOSUSUKINO"></div>`;

// 接続版だけに読み込む。LIFFの証明は送信の都度取得し、URL・保存データへ書き込まない。
const commerceConnection=(()=>{
  const staffPage=document.documentElement.dataset.role==='store';
  const gas=document.documentElement.dataset.gas;
  // SDKから応答がない場合も「確認中」のままにせず、入口で再試行できるようにする。
  async function initializeLine(){
    let timer;
    try{
      await Promise.race([liff.init({liffId:document.documentElement.dataset.liff}),
        new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error()),20000)})]);
    }finally{clearTimeout(timer)}
  }
  let stopped=false,expireTimer,deadlineMs=Infinity;
  // 長時間開いた画面のための上限。ブラウザのタイマーは約24.8日を超えると桁あふれする。
  function checkPrivacy(){
    clearTimeout(expireTimer);
    if(stopped||deadlineMs===Infinity)return;
    const left=deadlineMs-Date.now();
    if(left<=0){generation++;halt('ご予約の表示期限を迎えました。最新の内容を読み込んでください。');return}
    expireTimer=setTimeout(checkPrivacy,Math.min(left,86400000));
  }
  document.addEventListener('visibilitychange',checkPrivacy);
  window.addEventListener('focus',checkPrivacy);
  window.addEventListener('beforeprint',checkPrivacy);
  function halt(message){
    stopped=true;
    modal.close();modal.replaceChildren();$('paper').replaceChildren();$('toast').hidden=true;
    db=null;command=null;draft=null;editing=null;
    if(staffPage)orderSearch='';
    mainView.innerHTML='<main class="wrap stack hero"><h1>The TEA</h1><p role="alert"></p><button type="button">再読み込み</button></main>';
    mainView.querySelector('p').textContent=message;
    mainView.querySelector('button').onclick=()=>staffPage&&gas?location.replace(entry):location.reload();
  }
  async function request(command,version=generation,photo=false){
    if(stopped)throw Error('再読み込みをお願いいたします。');
    const proof=staffPage?(window.TlhStaff?.token()?window.TlhStaff.proof():liff.getIDToken()):liff.getAccessToken();
    if(!proof){halt('LINEでの本人確認が必要です。');throw Error('本人確認が必要です。')}
    let response;
    const started=Date.now();
    try{
      response=gas?await commercePost(gas,staffPage?'store':'customer',proof,command):await fetch(staffPage?'/api/store':'/api/customer',{
        method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+proof},
        body:JSON.stringify({command}),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(30000)
      });
    }catch{
      throw Error('通信を確認できませんでした。内容を変えずにもう一度お試しください。');
    }
    if(stopped)throw Error('再読み込みをお願いいたします。');
    if(version!==generation)return; // より新しい書込・印刷で不要になった読取
    if(photo&&response.ok)return response.json();
    if(photo&&response.status>=500)throw Error('写真の通信に失敗しました。再読み込みしてご確認ください。');
    if(response.status===409){
      // 入力中に休業日や商品が変わった場合、確認画面から戻ってすぐ再取得できるようにする。
      if(!staffPage&&!photo){needsRefresh=true;status()}
      throw Error((await response.json()).message);
    }
    if(!response.ok){
      const message=response.status===403?'この店舗のご利用権限を確認できませんでした。':
        response.status===401?'LINEでの本人確認をやり直してください。':
        '接続を確認できませんでした。操作の前にご予約一覧をご確認ください。';
      halt(message);throw Error(message);
    }
    const out=await response.json();
    if(command&&db&&out.db.photos===undefined)out.db.photos=db.photos;
    // サーバーの残り時間から往復通信にかかった時間も差し引く。
    out.deadline=out.db.expiresIn==null?Infinity:started+out.db.expiresIn;
    if(stopped)throw Error('再読み込みをお願いいたします。');
    return out;
  }
  // 画面の切替は直前の認可済み応答で行う。書込・印刷は毎回サーバーへ問い合わせる。
  // lastRead は通信成功時の端末時刻。表示の再利用にだけ使い、受付締切は db.now とサーバーが判定する。
  // generation は書込・印刷を始めるたびに進める番号。古い読取の成功・失敗が現在の表示を変えないようにする。
  const refreshAfterMs=30000;
  let generation=0,lastRead=0,refreshing=false,failed=false,needsRefresh=false;
  function status(){
    const label=$('ledger-status');
    if(label&&db){
      label.setAttribute('aria-busy',String(refreshing));
      label.textContent=(refreshing?'更新中　':failed?'更新失敗　':'')+'最終確認 '+now.replace('T',' ');
    }
    const guestSync=$('guest-sync');
    if(guestSync&&db){
      guestSync.hidden=page==='shop'&&db.accepting!==false&&db.friend&&!refreshing&&!failed&&!needsRefresh&&!!draft?.day&&!closedOn(db,draft.day);
      guestSync.disabled=refreshing;
      guestSync.setAttribute('aria-busy',String(refreshing));
      guestSync.textContent=refreshing?'更新中':failed?'再度更新する':'更新する';
    }
  }
  function accept(out){
    deadlineMs=out.deadline;
    checkPrivacy();
    if(stopped)throw Error('表示期限を迎えました。');
    if(rehearsal&&!staffPage&&!out.db.testPhone){
      halt('試験用のお電話番号を確認できませんでした。再読み込みをお願いいたします。');
      throw Error('試験環境をご確認ください。');
    }
    db=out.db;now=db.now;lastRead=Date.now();failed=false;needsRefresh=false;
    return out;
  }
  async function call(command=null){
    // 承認前から飛んでいた読取が後着しても、承認後の台帳に上書きさせない。
    generation++;refreshing=false;status();
    return accept(await request(command));
  }
  // 開いたままの台帳は通常5分、警告が切り替わる直前だけ1分間隔で確認する。
  // 表示中の一覧や入力を勝手に作り直さないよう、編集中・裏画面では自動更新を見送る。
  function editingLedger(){
    return document.hidden||modal.open||document.activeElement?.matches('input,select,textarea');
  }
  if(staffPage)setInterval(()=>{
    if(!db||editingLedger())return;
    const time=now.slice(11);
    const near=[['17:55','18:00'],['19:25','19:30'],['19:55','20:00'],['23:55','24:00']]
      .some(([start,end])=>time>=start&&time<end);
    if(Date.now()-lastRead>=(near?1:5)*60000)void sync(true,true);
  },15000);
  async function sync(force=false,automatic=false){
    if(!db||stopped||busy||refreshing||(!force&&Date.now()-lastRead<refreshAfterMs))return;
    const version=generation;
    refreshing=true;status();
    try{
      const out=await request(null,version);
      if(version!==generation||stopped||(automatic&&editingLedger()))return;
      const previous=db;
      accept(out);
      if(!staffPage&&page==='shop')refreshCart(previous);
      else render();
    }catch(e){
      if(version===generation&&!stopped){failed=true;toast(e.message)}
    }finally{
      if(version===generation){refreshing=false;status()}
    }
  }
  async function start(){
    let stage='login';
    try{
      // 店舗は従来のログイン経路を使う。お客様は案内を読める状態で待ち、操作後にSDKを取得する。
      if(!staffPage)await prepareGuestLine();
      if(staffPage&&gas){
        if(!await staffLogin(gas,initializeLine,halt))return;
      }else{
        await initializeLine();
        if(!liff.isLoggedIn()){liff.login({redirectUri:location.origin+location.pathname});return}
      }
      if(!staffPage)$('starting').textContent='お菓子とご予約を確認しております。';
      stage='read';
      await call();
      stage='render';
      page=staffPage?'admin':'shop';
      day=staffPage?now.slice(0,10):earliestPickup(now);
      month=day.slice(0,7);
      if(!staffPage)fresh();
      render();
    }catch(e){
      if(stopped)return;
      if(staffPage&&gas&&stage==='login'){loginIssue(halt,'L08','LINEでの本人確認を完了できませんでした。');return}
      const notice={login:'LINEでの本人確認を完了できませんでした。（L08）',
        read:'予約台帳からの応答を確認できませんでした。通信環境をご確認ください。（R01）',
        render:'予約台帳を受信しましたが、画面を表示できませんでした。（R02）'};
      halt(staffPage?notice[stage]:'接続を確認できませんでした。LINEから改めてお開きください。');
    }
  }
  // 戻る操作で以前の台帳が復元されないようにする。
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
  window.addEventListener('focus',()=>{if(!modal.open)void sync()});
  // 写真用の応答は台帳を上書きしない。写真保存より前に開始した読取は破棄する。
  async function photo(c){
    if(c.op!=='readPhoto'){generation++;refreshing=false;status()}
    return request(c,generation,true);
  }
  return {staffPage,call,start,sync,status,photo};
})();

// Google版の管理画面だけで使用する。入口と復帰先は同じスクリプトを読む。
// 認証の失敗表示とSDK初期化は共通の接続処理から受け取る。
// 準備中の営業台帳は別の入口と復帰先を持つ。試験用のログインを途中で引き継がない。
const previewPath=document.getElementById('preview-status')?'preview/':'';
const entry='/software/commerce/admin/'+previewPath,callback='/software/worktime/commerce/'+previewPath;
const intentKey=previewPath?'tlh-commerce.preview.login':'tlh-commerce.login';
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
const staffTransit=transitFor(previewPath?'preview':'commerce',intentKey);
// ホーム画面から別のブラウザに移るとCookieも共有できないことがある。
// LINE内で独立して開始する固定リンクには、元のURLや本人確認情報を渡さない。
function offerLineLedger(button,recovery=false){
  if(previewPath||!/Android|iPhone|iPod/i.test(navigator.userAgent)||/Line\//i.test(navigator.userAgent))return;
  if(!recovery&&!matchMedia('(display-mode: standalone)').matches&&!navigator.standalone)return;
  const open=document.createElement('button');
  open.type='button';open.textContent='LINEアプリで予約台帳を開く';
  open.onclick=()=>location.assign('https://miniapp.line.me/2011940133-JXUDzLnG/commerce/?launch=line');
  button.before(open);
  if(!recovery)button.textContent='ブラウザでTLH Accountにログイン';
}
// 端末のアプリ切替で保存領域が変わることがある。失敗した応答を流用せず、
// 本人が押したときだけ、今のタブから新しい照合番号でやり直す。
async function beginStaffLogin(halt){
  try{
    if(!previewPath&&await window.TlhStaff?.begin('ledger')){location.replace(entry);return}
    const id=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
    const at=Date.now();
    await staffTransit.save(id,at,'start',{id,at});
    location.replace(callback+'?request='+id);
  }catch{loginIssue(halt,'L01','この画面でログインの一時記録を保存できませんでした。')}
}
function loginIssue(halt,code,message){
  // LINEの応答URL、認証情報、例外の原文は表示・コピー・外部送信しない。
  try{history.replaceState(null,'',entry)}catch{}
  halt(message+'（'+code+'）');
  const retry=mainView.querySelector('button');
  retry.textContent='この画面でログインをやり直す';
  retry.onclick=()=>{retry.disabled=true;beginStaffLogin(halt)};
  const help=document.createElement('p'),copy=document.createElement('button');
  help.className='small';
  help.textContent='アプリ内で開いている場合は、入口のURLをChromeまたはSafariに貼り付けてください。';
  copy.type='button';copy.textContent='予約台帳の入口URLをコピー';
  copy.onclick=async()=>{
    const url=location.origin+entry;
    try{await navigator.clipboard.writeText(url);copy.textContent='コピーしました'}
    catch{help.textContent=url;help.style.overflowWrap='anywhere'}
  };
  retry.after(help,copy);
  offerLineLedger(retry,true);
  return false;
}
// 在庫と同じ従業員用LIFFの配下で本人確認し、このタブ内で台帳を起動する。
// sessionStorageはタブごと。行き帰りを照合する乱数と時刻だけを残し、証明や注文は書かない。
async function staffLogin(gas,initializeLine,halt){
  if(window!==window.top||location.origin!=='https://tealabhokkaido.com')throw Error();
  if([entry,entry+'index.html'].includes(location.pathname)){
    if(!previewPath&&await window.TlhStaff?.restore())return true;
    mainView.innerHTML=`<div class="wrap"><header class="bar">${orderHeader}</header>
      <main class="stack hero"><h1>予約台帳</h1><button type="button">TLH Accountでログイン</button></main></div>`;
    const button=mainView.querySelector('button');
    offerLineLedger(button);
    if(rehearsal)addConnectionCheck(gas);
    button.onclick=()=>{
      button.disabled=true;
      beginStaffLogin(halt);
    };
    return false;
  }
  const fail=(code,message)=>loginIssue(halt,code,message);
  if(location.pathname!==callback)return fail('L02','予約台帳の入口からログインをお願いいたします。');
  let intent;
  const params=new URLSearchParams(location.search),id=params.get('request');
  // LINE内の新規起動と、ブラウザで開始済みのOAuth応答を混ぜない。
  // launch は行き先の目印に過ぎず、従業員であることは従来どおりサーバーで検証する。
  if(params.has('launch')){
    if(previewPath||location.search!=='?launch=line'||location.hash)return fail('L03','ログインの入口をご確認ください。');
    try{await initializeLine()}catch{return fail('L06','LINEのログイン機能を読み込めませんでした。')}
    if(!liff.isInClient())return fail('L09','LINEアプリ内でお開きください。');
    if(!liff.isLoggedIn()||!liff.getIDToken())return fail('L07','LINEからログイン結果を受け取れませんでした。');
    history.replaceState(null,'',entry);
    return true;
  }
  try{
    await staffTransit.claim(id,params,(at,step)=>({id,at,sent:step==='oauth'}));
    const raw=sessionStorage.getItem(intentKey);
    if(raw?.startsWith('#'))return fail('L03','有効なログインの記録と一致しません。');
    intent=JSON.parse(raw);
  }
  catch{return fail('L01','ログインの一時記録を読み取れませんでした。')}
  if(!intent?.id)return fail('L02','このブラウザでログインの開始記録を確認できませんでした。');
  if(params.getAll('request').length!==1||intent.id!==params.get('request'))return fail('L03','ログインの開始時とお戻りの際の情報が一致しません。');
  const expired=()=>!Number.isSafeInteger(intent.at)||intent.at>Date.now()||Date.now()-intent.at>=600000;
  if(expired())return fail('L04','ログインの有効時間（10分）を過ぎました。');
  if(params.has('error'))return fail('L05','LINEでの本人確認が中断されました。');
  try{await initializeLine()}catch{return fail('L06','LINEのログイン機能を読み込めませんでした。')}
  if(expired()||sessionStorage.getItem(intentKey)!==JSON.stringify(intent))return fail('L03','本人確認中にログインの記録が変わりました。');
  // 店舗PCで直前の利用者の証明をそのまま採用しない。LINE内の自動認証は維持する。
  const cached=liff.isLoggedIn(),external=!liff.isInClient();
  if(!cached||(!intent.sent&&external)){
    // 認証を拒否・中断したときに再転送を繰り返さない。
    if(intent.sent||!external)return fail('L07','LINEからログイン結果を受け取れませんでした。');
    if(cached)liff.logout();
    await staffTransit.save(intent.id,intent.at,'oauth',{...intent,sent:true});
    await liff.login({redirectUri:location.origin+callback+'?request='+encodeURIComponent(intent.id)});
    return false;
  }
  sessionStorage.removeItem(intentKey);
  if(sessionStorage.getItem(intentKey)!==null)return fail('L01','一時記録を消去できませんでした。');
  history.replaceState(null,'',entry);
  if(!previewPath&&window.TlhStaff)await window.TlhStaff.enroll('ledger',liff.getIDToken());
  mainView.querySelector('p').textContent='TLH Accountの所属と予約管理権限を確認しております。';
  return true;
}
// 試験中、本人確認の前に配信先の取り違えを切り分ける。証明も注文も送らず、
// 正しい署名の「認証が必要」だけを正常と扱う。ログイン成功や台帳読取とは区別する。
function addConnectionCheck(gas){
  const check=document.createElement('button'),status=document.createElement('p');
  check.type='button';check.textContent='予約サーバーの接続を確認';
  status.setAttribute('role','status');
  check.onclick=async()=>{
    check.disabled=true;check.setAttribute('aria-busy','true');status.textContent='接続を確認しております。';
    try{
      const reply=await commercePost(gas,'store','',null);
      const body=await reply.json();
      if(reply.status!==401||!body||Object.keys(body).length)throw Error();
      status.textContent='接続を確認しました。ログイン前の台帳は非公開です。';
    }catch{
      status.textContent='接続を確認できませんでした。通信環境と公開設定をご確認ください。';
    }finally{check.disabled=false;check.removeAttribute('aria-busy')}
  };
  mainView.querySelector('main').append(check,status);
}



// カレンダーと「承認後」の見込みには個別の袋詰め明細が要らない。
// 受取日を移す申請は両日に注意を出すが、製造数は元の確定日にだけ残す。
function dailyCounts(orders){
  const days=new Map();
  function bucket(date){
    if(!days.has(date))days.set(date,{total:0,pending:0});
    return days.get(date);
  }
  for(const {live,request} of orders){
    if(live)bucket(live.day).total+=count(live);
    if(!request)continue;
    bucket(request.day).pending++;
    if(live&&live.day!==request.day)bucket(live.day).pending++;
  }
  return days;
}

// 一覧の各申請を単独で承認した場合の個数。同じ日に数量を変える場合は差し替える。
function approvalPreview(days,{live,request}){
  const current=days.get(request.day)?.total??0;
  const replaced=live?.day===request.day?count(live):0;
  return {current,next:current-replaced+count(request)};
}

// 承認確認を開いたときだけ商品名ごとに味を合算する。確定済みの旧明細を先に戻してから希望分を足す。
// 受取日が変わる場合は、元の日に減る数量と変更先で増える数量を分けて計算する。
function productionPreview(orders,{request,live}){
  const days=live&&live.day!==request.day?[request.day,live.day]:[request.day];
  return days.map(day=>{
    const products=new Map();
    function add(v,key){
      if(v?.day!==day)return;
      for(const {item,qty} of v.lines){
        if(!products.has(item))products.set(item,{item,current:0,previous:0,requested:0});
        products.get(item)[key]+=qty;
      }
    }
    for(const o of orders)add(o.live,'current');
    add(live,'previous');
    add(request,'requested');
    const rows=Array.from(products.values(),r=>({...r,next:r.current-r.previous+r.requested}));
    return {day,rows};
  });
}

// 日別画面と印刷で共用。引渡済みの品も製造数に残し、未引渡数だけを減らす。
function sheet(orders,day){
  const tickets=[],pending=[],moving=[],rows=new Map();
  for(const order of orders){
    const here=order.live?.day===day;
    if(here)tickets.push(order);
    if(order.request?.day===day)pending.push(order);
    else if(here&&order.request)moving.push(order);
  }
  tickets.sort((a,b)=>a.live.time.localeCompare(b.live.time));
  let total=0,held=0;
  for(const t of tickets)for(const l of t.live.lines){
    total+=l.qty;
    if(inStock(t))held+=l.qty;
    // 合計だけでは袋詰めの内訳が消えるため、同じ走査で予約番号と個数を対にして残す。
    if(!rows.has(l.sku))rows.set(l.sku,{...l,qty:0,allocations:[]});
    const row=rows.get(l.sku);row.qty+=l.qty;row.allocations.push({id:t.id,qty:l.qty});
  }
  return {tickets,rows:[...rows.values()],total,held,pending,moving};
}
// 品番を行、予約番号を列のキーにする。同時刻の別のお客様を一つにまとめない。
// メニューは並び順にだけ使い、削除済みを含め製造数と商品名は注文時の確定明細から取る。
function productionGrid(s,menu){
  const bySku=new Map(s.rows.map(row=>[row.sku,row]));
  const groups=new Map();
  for(const {sku} of [...menu,...s.rows]){
    const row=bySku.get(sku);
    if(!row)continue;
    bySku.delete(sku);
    if(!groups.has(row.item))groups.set(row.item,[]);
    const units=new Map(row.allocations.map(a=>[a.id,a.qty]));
    groups.get(row.item).push({flavor:row.flavor,total:row.qty,units});
  }
  return groups;
}
function reminders(orders){
  return orders.filter(inStock).flatMap(o=>[-1,0].map(n=>({
    id:o.id,rev:o.live.version,day:shift(o.live.day,n),kind:n?'前日':'当日',pickup:o.live.day+' '+o.live.time
  }))).sort((a,b)=>a.day.localeCompare(b.day));
}

// 帳票を選んでから用紙を決める。端末に残すのは用紙と出力方法の組み合わせだけ。
// 予約番号・氏名・印刷本文は保存しない。共有端末でも別の予約を自動で再選択しない。
const printKey='tlh-commerce.print.v2';
const paperNames={'80':'レジロール 80 mm','58':'レジロール 58 mm',A4:'A4'};
const mobilePrinter=()=>/Android|iPad|iPhone|iPod/i.test(navigator.userAgent)||
  navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1;
let temporaryPrintChoice;
function readPrintChoice(){
  let value=temporaryPrintChoice;
  try{value=value||localStorage.getItem(printKey)}catch{}
  if(!/^(80|58|A4):(pc|star)$/.test(value))return {paper:'80',mode:mobilePrinter()?'star':'pc'};
  const [paper,mode]=value.split(':');
  return {paper,mode};
}
function savePrintChoice(paper,mode){
  const value=paper+':'+mode;
  if(!/^(80|58|A4):(pc|star)$/.test(value))throw Error('用紙と印刷方法を選び直してください。');
  try{
    localStorage.setItem(printKey,value);
    temporaryPrintChoice=null;
  }catch{
    temporaryPrintChoice=value;
    toast('このブラウザでは印刷設定を保存できないため、画面を開いている間だけ使用します。');
  }
}
function printFields(){
  const {paper,mode}=readPrintChoice();
  const option=(value,title,selected)=>`<option value="${value}" ${selected===value?'selected':''}>${title}</option>`;
  return `<label>用紙<select id="print-paper">${['80','58','A4'].map(k=>option(k,paperNames[k],paper)).join('')}</select></label>
    <div id="print-method" ${paper==='A4'?'hidden':''}><label>印刷方法<select id="roll-mode">
    ${option('pc','PC・通常印刷',mode)}${option('star','スマホ・iPad／PassPRNT',mode)}</select></label></div>
    <p class="small" id="roll-hint" aria-live="polite">${printHint(paper,mode)}</p>`;
}
function printHint(paper,mode){
  if(paper==='A4')return '送信先をA4用のプリンターに切り替えてください。レジプリンターに送ると紙が余分に出ます。';
  if(mode==='star')return 'Star PassPRNTの「プリンタ設定」で印刷先を指定してください。';
  return 'MCP31の用紙は「'+(paper==='58'?'48':'72')+'mm x Receipt」。余白なし、倍率100％、ヘッダーとフッターはオフにしてください。';
}
function printSettings(){
  const {paper}=readPrintChoice();
  return `<section class="stack plate" id="print-settings">
    <h2>印刷設定</h2><p class="small">用紙と印刷方法をこのブラウザに記憶します。各伝票の印刷時にも変更できます。</p>
    <fieldset class="stack" ${db.frozen?'disabled':''}>${printFields()}</fieldset>
    <h3>レジロールの試し刷り</h3>
    <p class="small" id="sample-help">${sampleHelp(paper)}</p>
    <div class="actions">${button('print','試し刷り（架空の予約）','primary','sample',paper==='A4')}</div>
    </section>`;
}
function sampleHelp(paper){
  return paper==='A4'?'試し刷りにはレジロールを選んでください。':'架空の予約 No. 016 で、印字位置と左右の端を確認します。予約は登録されません。';
}
// 全予約から開いた場合、カレンダーで選択中の日と実際の受取日が異なることがある。
// 画面全体の日付を動かさず、確定明細の受取日だけを印刷に使う。
function openPrint(id){
  const make=id==='make',daily=id==='ticket';
  const order=make||daily?null:db.orders.find(o=>o.id===id);
  const date=make||daily?day:order?.live?.day;
  if(!date||db.frozen)return;
  const s=sheet(db.orders,date);
  if(!s.total)throw Error('確定したご予約がございません。');
  const summary=make?s.tickets.length+'件　計'+s.total+'個':daily?'':order.live.time+'　No. '+esc(id)+'　'+count(order.live)+'個';
  const options=daily?s.tickets.map(o=>`<option value="${esc(o.id)}">${o.live.time}　No. ${esc(o.id)}　${count(o.live)}個　${esc(label(o))}</option>`).join(''):'';
  popup(make?'製造指示書を印刷':'受渡伝票を印刷',`
    <div><b>${dateText(date)}</b>${summary?'<p>'+summary+'</p>':''}</div>
    ${order?.request?'<p class="warning">変更申請中のため、確定済みの内容を印刷します。</p>':''}
    ${printFields()}
    ${daily?`<label>印刷する予約<select id="roll-kind" required>
      <option value="">予約番号を選択</option><option value="all">一括印刷　全${s.tickets.length}件</option>${options}
    </select></label>`:''}
    <p id="print-scope" class="small" aria-live="polite"></p>`,'print','印刷内容を確認',id);
  $('prompt').dataset.date=date;
  $('prompt').dataset.version=String(db.seq);
  updatePrintOptions();
}
function updatePrintOptions(){
  const paper=$('print-paper').value,mode=$('roll-mode').value,a4=paper==='A4';
  $('print-method').hidden=a4;
  $('roll-hint').textContent=printHint(paper,mode);
  if($('print-settings')){
    $('sample-help').textContent=sampleHelp(paper);
    $('print-settings').querySelector('[data-do=print]').disabled=a4||db.frozen;
    return;
  }
  const select=$('roll-kind'),next=$('prompt').querySelector('[data-do=print]');
  if(select){
    const all=select.querySelector('[value=all]');
    all.disabled=!a4;all.hidden=!a4;
    if(!a4&&select.value==='all')select.value='';
    if(!select.value&&a4)select.value='all';
    const tickets=select.querySelectorAll('option:not([value=""]):not([value="all"])');
    if(!select.value&&tickets.length===1)select.value=tickets[0].value;
  }
  next.disabled=!!(select&&!select.value);
  next.textContent=a4?'印刷画面を開く':'印刷内容を確認';
  $('print-scope').textContent=a4&&next.dataset.id!=='make'?
    'A4の受渡伝票にはお名前とご要望が載ります。':select?'レジロールでは予約ごとに1枚ずつ印刷します。':'';
}
document.addEventListener('change',event=>{
  if(page!=='admin'||!['print-paper','roll-mode','roll-kind'].includes(event.target.id))return;
  updatePrintOptions();
  if($('print-settings'))savePrintChoice($('print-paper').value,$('roll-mode').value);
});
// 台帳の再取得中に用紙や予約が入れ替わらないようにする。共通の通信処理が
// aria-busy を外すタイミングで解除するため、通信エラー時も選び直せる。
document.addEventListener('click',event=>{
  const next=event.target.closest('[data-do="print"]');
  if(!remote||!next||busy||next.disabled)return;
  const fields=next.closest('#print-settings,#prompt').querySelectorAll('select');
  for(const field of fields)field.disabled=true;
  const observer=new MutationObserver(()=>{
    if(next.hasAttribute('aria-busy'))return;
    observer.disconnect();
    for(const field of fields)field.disabled=false;
  });
  observer.observe(next,{attributes:true,attributeFilter:['aria-busy']});
},true);
// app.js が権限と台帳の最新版を再取得した後にだけ呼ぶ。用紙を変えても同じ確認を通る。
function printDay(id){
  const sample=id==='sample',form=sample?$('print-settings'):$('prompt');
  if(!form||!db||db.frozen)return;
  const date=sample?day:form.dataset.date;
  if(!sample&&(!modal.open||String(db.seq)!==form.dataset.version))throw Error('もう一度伝票を選んでください。');
  const kind=id==='ticket'?$('roll-kind').value:id;
  const paper=$('print-paper').value,mode=$('roll-mode').value;
  if(!kind||(kind==='all'&&paper!=='A4')||(sample&&paper==='A4'))throw Error('用紙と印刷する伝票をご確認ください。');
  savePrintChoice(paper,mode);
  if(paper==='A4')return printA4(kind,date);
  previewRoll(kind,date,Number(paper),mode);
}

// 横長の表は「商品 → 味 → 時刻と予約番号の内訳」に組み直す。
// 氏名・電話・自由記入欄は他のアプリへ渡さない。受け渡し時は台帳で確認する。
function rollMarkup(kind,day){
  const sample=kind==='sample',make=kind==='make',s=sheet(db.orders,day);
  const row=(a,b)=>`<div class="r-pair"><span>${esc(a)}</span><b>${esc(b)}</b></div>`;
  const test=sample||rehearsal||!remote;
  const head=`<div class="r-brand">The TEA</div><div class="r-center">COCONO SUSUKINO</div>
    ${test?'<div class="r-test">試験用　製造・お渡し不要</div>':''}
    <div class="r-title">${sample?'試し刷り':make?'製造指示書':'受渡伝票'}</div>
    ${row('受取日',day)}`;
  let content;
  if(make){
    if(!s.total)throw Error('確定したご予約がございません。');
    content=row('仕込み開始',shift(day,-2))+
      (s.pending.length+s.moving.length?'<div class="r-test">暫定　未回答あり</div>':'')+
      [...productionGrid(s,db.menu)].map(([item,rows])=>`<div class="r-rule"><b>${esc(item)}</b></div>`+
        rows.map(r=>row(r.flavor,r.total+'個')+s.tickets.filter(o=>r.units.has(o.id)).map(o=>
          '<div class="r-sub r-detail">'+row(o.live.time+'　No. '+o.id,r.units.get(o.id)+'個')+'</div>').join('')).join('')).join('')+
      '<div class="r-rule">'+row(s.tickets.length+'件　合計',s.total+'個')+'</div>';
  }else{
    const o=sample?{id:'016',live:{time:'20:00',day,lines:[
      {item:'エッグタルト',flavor:'プレーン',qty:2,price:400},{item:'スコーン',flavor:'紅茶',qty:1,price:350}
    ]}}:s.tickets.find(v=>v.id===kind);
    if(!o)throw Error('予約台帳を更新してください。');
    const v=o.live;
    content=`<div class="r-number">No. ${esc(o.id)}</div>`+
      row('お受け取り',v.time)+row('お取り置き',pickupLimit(v).slice(11)+'まで')+
      (o.closed||o.request?'<div class="r-test">'+esc(label(o))+'</div>':'')+
      '<div class="r-rule">'+v.lines.map(l=>row(l.item+'　'+l.flavor,l.qty+'個')).join('')+'</div>'+
      '<div class="r-rule">'+row('合計 '+count(v)+'個',yen(amount(v)))+'</div>'+
      (v.note?'<b>ご要望あり　台帳を確認</b>':'')+
      (o.closed?'':'<div class="r-center">□ 照合　□ 会計　□ お渡し</div>')+
      '<div class="r-center r-sub">領収書ではありません</div>';
  }
  const footer=sample?'<div class="r-pair"><span>左端</span><span>印字確認</span><span>右端</span></div>':'台帳第'+esc(db.seq)+'版<br>';
  return `<div class="roll-slip">${head}${content}<div class="r-rule r-center r-sub">${footer}${esc(now.replace('T',' '))}</div></div>`;
}

// em を使い、ブラウザの実寸とPassPRNTのドット数で同じ比率を保つ。
const rollStyles=`
.roll-slip{box-sizing:border-box;background:white;color:#000;font:500 10pt/1.42 "Tea Noto Sans JP","Hiragino Sans",sans-serif;overflow-wrap:anywhere;font-variant-numeric:tabular-nums;padding:.55em .25em}
.roll-slip b{font-weight:700}
.r-center,.r-brand,.r-title,.r-number,.r-test{text-align:center}
.r-brand{font:bold 1.4em/1.2 "Tea Noto Serif JP","Hiragino Mincho ProN",serif}
.r-brand+.r-center{font-size:.74em;letter-spacing:.1em}
.r-title{font-size:1.22em;font-weight:bold;border-block:2px solid black;margin:.42em 0;padding:.2em 0}
.r-number{font-weight:bold;font-size:2.15em;line-height:1.2;margin:.15em 0}
.r-rule{border-top:1px dashed black;margin-top:.45em;padding-top:.45em}
.r-pair{display:flex;justify-content:space-between;gap:.5em;break-inside:avoid}
.r-pair>*{min-width:0}
.r-pair b{text-align:right;flex-shrink:0;max-width:65%}
.r-sub{font-size:.88em}
.r-detail .r-pair{padding-left:.65em}
.r-test{border:2px solid black;font-weight:bold;margin:.45em 0;padding:.25em}
`;
function passPrintURL(markup,width){
  // 戻り先は管理入口の固定URL。ログイン時のクエリや現在のURLを渡さない。
  const back='https://tealabhokkaido.com/software/commerce/admin/';
  const html='<!doctype html><html lang="ja"><head><meta charset="utf-8"><style>body{margin:0}'+
    rollStyles+'.roll-slip{font-size:28px}</style></head><body>'+markup+'</body></html>';
  const encode=s=>encodeURIComponent(s).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
  return 'starpassprnt://v1/print/nopreview?drawer=off&cut=partial&size='+(width===58?384:576)+
    '&back='+encode(back)+'&html='+encode(html);
}
// AndroidのChromeではパッケージ名を指定する。印刷情報をストアのURLに添付しない。
// iPhone・iPadはスター精密のURLスキームをそのまま使用する。
function passPrintTarget(markup,width){
  const url=passPrintURL(markup,width);
  return /Android/i.test(navigator.userAgent)?
    url.replace(/^starpassprnt:/,'intent:')+'#Intent;scheme=starpassprnt;package=jp.star_m.passprnt;end':url;
}
function previewRoll(kind,day,width,mode){
  const star=mode==='star',mm=width===58?48:72,markup=rollMarkup(kind,day),checked=Date.now(),version=db.seq;
  // MCP31で「個」が欠けないように取った余白を左右に適用し、店名と番号を中央に置く。
  // border-box の内側に収め、確認画面と印刷で同じ値を使う。
  const sideInset=!star&&width===80?'7mm':'.25em';
  popup('印刷内容の確認',`<style>${rollStyles}
    #roll-proof .roll-slip{padding-inline:${sideInset}}</style>
    <div id="roll-proof" style="width:${mm}mm;max-width:100%;margin:auto">${markup}</div>
    <p class="small">${paperNames[width]}　${star?'Star PassPRNTに切り替わります。':printHint(String(width),mode)}</p>
    ${star?'<a id="roll-go" href="#" rel="noreferrer" style="background:var(--ink);color:white;text-align:center;padding:10px;text-decoration:none">PassPRNTで印刷</a><p id="roll-result" role="status" class="small"></p>':
      '<button type="button" class="primary" id="roll-go">印刷画面を開く</button>'}`);
  // タップ時に期限と版を確認してからリンクを設定。通信やタイマーを挟むと
  // Chromeが利用者の操作に伴うアプリ起動と判断できない場合がある。
  modal.scrollTop=0;
  const go=$('roll-go');
  go.onclick=event=>{
    if(star&&go.getAttribute('aria-disabled')==='true'){event.preventDefault();return}
    if(!go.isConnected||!modal.open||!db||db.frozen||db.seq!==version||Date.now()-checked>30000){
      event.preventDefault();
      modal.close();toast('印刷内容をもう一度ご確認ください。');return;
    }
    const height=$('roll-proof').getBoundingClientRect().height;
    if(star&&height*28/(10*96/72)>7600){
      event.preventDefault();
      $('error').textContent='伝票が長いため、PCから製造指示書を印刷してください。';return;
    }
    if(star){
      go.href=passPrintTarget(markup,width);
      go.setAttribute('aria-disabled','true');
      go.textContent='PassPRNTでの結果をご確認ください';
      const android=/Android/i.test(navigator.userAgent);
      $('roll-result').textContent='切り替わらない場合は、印刷済みでないことを確かめ、'+
        (android?'Chrome':'Safari')+'で台帳を開き、アプリのインストールと接続先をご確認ください。自動再送はいたしません。';
      const storeLink=document.createElement('a');
      storeLink.textContent='Star PassPRNTの配布ページ';
      storeLink.href=android?'https://play.google.com/store/apps/details?id=jp.star_m.passprnt':'https://apps.apple.com/jp/app/star-passprnt/id979827520';
      storeLink.rel='noreferrer';
      $('roll-result').append(' ',storeLink);
      // 既定のリンク遷移が始まった後で伝票を含むURLを取り除く。再印刷には再確認が必要。
      setTimeout(()=>go.removeAttribute('href'),0);
      return;
    }
    modal.close();modal.replaceChildren();
    // MCP31のReceipt用紙は24000ドット（約3m）。短い固定長の@pageを指定すると
    // Chromeはそれを約3mの中央に配置する。用紙寸法をドライバーに任せ、本文だけを
    // 印字幅に収めて先頭に置く。末尾の白紙はReceipt設定で省くため下端に何も描かない。
    const paper=$('paper');
    paper.innerHTML=`<style>${rollStyles}
      @page{size:auto;margin:0}
      @media print{#test-status,body:has(#test-status) #paper::before{display:none}
        html,body,#paper{margin:0;padding:0;height:auto;min-height:0;background:white}
        #paper .roll-slip{width:${mm}mm;max-width:100%;margin:0 auto;padding:.2em ${sideInset} 0}}
      </style>${markup}`;
    window.addEventListener('afterprint',()=>paper.replaceChildren(),{once:true});
    window.print();
  };
}

// 「写真」は各味に独立した操作。販売設定を保存し直したり、予約の価格を更新したりしない。
function photoControl(p){
  if(remote&&db.photos===undefined)return '';
  if(db.photos===null)return '<small>写真の読み込み失敗。台帳を更新してください。</small>';
  const photo=db.photos?.[p.sku];
  return button('editPhoto',(photo?'<img alt="" src="data:image/jpeg;base64,'+esc(photo.thumb)+'">写真を変更':'写真を追加'),'photo-edit',p.sku);
}
function photoEditor(sku){
  const p=db.menu.find(row=>row.sku===sku&&!row.removed);
  if(!p||db.frozen)return;
  const current=db.photos?.[sku],rev=current?.rev||'';
  const title=esc(p.item)+'　'+esc(p.flavor);
  popup('商品写真',`<b>${title}</b>
    <div id="photo-frame">${current?'<img alt="登録中の写真" src="data:image/jpeg;base64,'+esc(current.thumb)+'">':''}<canvas width="480" height="480" hidden></canvas></div>
    <div id="crop-controls" hidden>
      <label>拡大<input type="range" id="photo-scale" min="100" max="300" value="100"></label>
      <label>左右<input type="range" id="photo-x" min="0" max="100" value="50"></label>
      <label>上下<input type="range" id="photo-y" min="0" max="100" value="50"></label>
    </div>
    <label>${current?'新しい写真を選択':'写真を選択'}<input id="photo-file" type="file" accept="image/jpeg,image/png,image/webp"></label>
    <small>JPEG・PNG・WebP（50MBまで）。正方形に切り抜いて保存します。原本は端末に残ります。</small>
    ${current?button('removePhoto','写真を削除','danger link',sku):''}`,'savePhoto','写真を保存',sku);
  const input=$('photo-file'),frame=$('photo-frame'),canvas=frame.querySelector('canvas');
  const submit=modal.querySelector('[data-do="savePhoto"]'),controls=$('crop-controls');
  const zoom=$('photo-scale'),x=$('photo-x'),y=$('photo-y');
  let source=null,version=0;
  submit.disabled=true;
  function release(){
    version++;
    source?.close();
    source=null;
  }
  modal.addEventListener('close',release,{once:true});
  function draw(target){
    const {width,height}=source;
    const side=Math.min(width,height)*100/Number(zoom.value);
    const ctx=target.getContext('2d');
    ctx.fillStyle='#fff';
    ctx.fillRect(0,0,target.width,target.height);
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(source,(width-side)*x.value/100,(height-side)*y.value/100,side,side,0,0,target.width,target.height);
    x.disabled=side===width;
    y.disabled=side===height;
  }
  controls.oninput=()=>draw(canvas);
  input.onchange=async()=>{
    const file=input.files[0];
    if(!file)return;
    release();
    const ticket=version;
    submit.disabled=true;
    canvas.hidden=controls.hidden=true;
    if(frame.querySelector('img'))frame.querySelector('img').hidden=false;
    $('error').textContent='';
    try{
      if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>50*1024*1024)
        throw Error('50MB以内のJPEG・PNG・WebPを選んでください。');
      const image=await createImageBitmap(file,{imageOrientation:'from-image'});
      if(ticket!==version||!input.isConnected||!modal.open){image.close();return}
      source=image;
      zoom.value='100';x.value=y.value='50';
      draw(canvas);
      if(frame.querySelector('img'))frame.querySelector('img').hidden=true;
      canvas.hidden=controls.hidden=submit.disabled=false;
    }catch(e){
      if(ticket===version&&input.isConnected)$('error').textContent=e.message.startsWith('50MB')?e.message:'写真を読み込めません。JPEG形式で保存してお試しください。';
    }
  };
  // 画素だけを再描画して位置情報などの原本のメタデータは送らない。細かな模様で重いときは段階的に縮小する。
  function encode(limit,maxChars){
    const out=document.createElement('canvas');
    let side=Math.min(limit,Math.min(source.width,source.height)*100/Number(zoom.value));
    for(let step=0;step<7;step++,side*=.82){
      out.width=out.height=Math.max(1,Math.round(side));
      draw(out);
      for(const quality of [.9,.8,.7,.6]){
        const data=out.toDataURL('image/jpeg',quality).split(',')[1];
        if(data&&data.length<=maxChars&&encodeURIComponent(data).length<=maxChars*1.2)return data;
      }
    }
    throw Error('容量が大きいため保存できません。小さい写真を選んでください。');
  }
  submit.prepare=()=>{
    if(!source)throw Error('写真を選択してください。');
    return {op:'savePhoto',sku,rev,thumb:encode(224,16000),full:encode(1200,160000)};
  };
  const remove=modal.querySelector('[data-do="removePhoto"]');
  if(remove)remove.prepare=()=>{
    release();
    popup('写真を削除しますか？','<b>'+title+'</b><p>この味の写真だけを削除します。商品・価格・ご予約はそのまま残ります。</p>','deletePhoto','写真を削除',sku);
    modal.querySelector('[data-do="deletePhoto"]').prepare=()=>({op:'deletePhoto',sku,rev});
  };
}
async function savePhotoCommand(el){
  const c=el.prepare();
  const field=$('photo-file');
  if(field)field.disabled=true;
  for(const node of modal.querySelectorAll('#crop-controls input,[data-do="removePhoto"]'))node.disabled=true;
  try{
    if(remote){
      const result=await remote.photo(c);
      if(!result||!Object.hasOwn(result,'photo'))throw Error('台帳を更新してください。');
      if(result.photo)db.photos[c.sku]=result.photo;
      else delete db.photos[c.sku];
    }else{
      const photos={...db.photos};
      if(c.op==='savePhoto')photos[c.sku]={rev:crypto.randomUUID(),thumb:c.thumb,full:c.full};
      else delete photos[c.sku];
      db.photos=photos;save();
    }
    modal.close();render();
    toast(c.op==='deletePhoto'?'写真を削除しました。':'写真を保存しました。');
  }finally{
    if(field)field.disabled=false;
    for(const node of modal.querySelectorAll('#crop-controls input,[data-do="removePhoto"]'))node.disabled=false;
  }
}

// 店舗と単体デモ用。1回の取得で届いた orders は読み取り専用として扱う。
// 保存・再取得で配列が置き換われば集計も更新する。古い台帳は保持しない。
const countsByOrders=new WeakMap();
function ledgerCounts(){
  if(!countsByOrders.has(db.orders))countsByOrders.set(db.orders,dailyCounts(db.orders));
  return countsByOrders.get(db.orders);
}
// 回答期限は受取日より前に来る。カレンダーで今日を開いたままでも、その先の受取分を見落とさない。
function reviewStage(o){
  const by=answerBy(o);
  if(now>=by)return 'missed';
  if(now.slice(0,10)!==by.slice(0,10))return 'later';
  return now.slice(11)>='19:30'?'soon':'today';
}
function reviewBanner(waiting){
  if(!waiting.length)return '';
  const groups={missed:[],soon:[],today:[],later:[]};
  for(const o of waiting)groups[reviewStage(o)].push(o);
  const labels={missed:'承認漏れ・要対応',soon:'まもなく期限　本日20時まで',today:'本日20時まで',later:'未回答'};
  return '<aside class="reviews" aria-label="回答期限" aria-live="polite">'+Object.entries(groups).map(([stage,orders])=>{
    if(!orders.length)return '';
    const buttons=orders.sort((a,b)=>answerBy(a).localeCompare(answerBy(b))).map(o=>
      button('openReview','予約 '+esc(o.id),'link',o.id)).join('');
    return `<div class="review-row ${stage}"><b>${labels[stage]}　${orders.length}件</b><div class="row">${buttons}</div></div>`;
  }).join('')+'</aside>';
}
// 同日変更では旧数量を引いてから新数量を足す。別日への変更では両方の受取日を表示する。
function productionTables(o){
  return productionPreview(db.orders,o).map(({day:date,rows})=>{
    const keys=o.live?['current','previous','requested','next']:['current','requested','next'];
    const labels={current:'確定済み',previous:'差引分',requested:'今回分',next:'承認後'};
    const cells=row=>keys.map(k=>'<td>'+row[k]+'</td>').join('');
    const totals=Object.fromEntries(keys.map(k=>[k,rows.reduce((n,r)=>n+r[k],0)]));
    return `<section class="forecast"><h3>${dateText(date)}の製造見込み（個）</h3>
      <table class="table"><thead><tr><th>商品</th>${keys.map(k=>'<th>'+labels[k]+'</th>').join('')}</tr></thead>
      <tbody>${rows.map(r=>'<tr><th scope="row">'+esc(r.item)+'</th>'+cells(r)+'</tr>').join('')}</tbody>
      <tfoot><tr><th scope="row">合計</th>${cells(totals)}</tr></tfoot></table></section>`;
  }).join('')+(o.live?'<small>確定済みの個数から、このご予約の差引分を引き、今回分を加えています。</small>':'');
}
function reviewActions(o){
  const {current,next}=approvalPreview(ledgerCounts(),o);
  const expires=answerBy(o),expired=now>=expires,closed=closedOn(db,o.request.day);
  return `<p class="small">受取ご希望日の製造数　現在 ${current}個　承認後 ${next}個　　回答期限 ${expires.replace('T',' ')}</p>
    ${closed?'<p class="warning">ご希望の受取日は休業日です。別日のご相談をお願いいたします。</p>':''}
    ${expired?'<p class="warning">回答期限を過ぎています。お客様にご連絡のうえ、見送りを記録してください。'+(o.live?'元の確定内容は引き続き有効です。':'')+'</p>':''}<div class="actions">${button('approve','承認する','primary',o.id,expired||closed)}${button('reject','見送る','',o.id)}</div>`;
}
function table(headers,rows){
  return `<table class="table"><thead><tr>${headers.map(t=>'<th>'+esc(t)+'</th>').join('')}</tr></thead><tbody>${rows.map(r=>'<tr>'+r.map(c=>'<td>'+esc(c)+'</td>').join('')+'</tr>').join('')}</tbody></table>`;
}
function totals(s,printing=false){
  const groups=productionGrid(s,db.menu);
  // 画面は横スクロール、A4の製造指示書は予約列を分割。日計は全体から一度だけ集計する。
  const limit=printing?7:Math.max(1,s.tickets.length);
  const pages=[];
  for(let start=0;start<s.tickets.length;start+=limit){
    const cols=s.tickets.slice(start,start+limit);
    const split=s.tickets.length>limit;
    pages.push(`<div class="matrixBlock">
    ${split?`<p>${dateText(day)}　${start+1}〜${start+cols.length}件目　日計は全表共通です。重複して集計しないようご注意ください。</p>`:''}
    <table class="matrix" aria-label="商品と予約ごとの個数">
      <thead><tr><th scope="col">商品・味</th>${cols.map(o=>`<th scope="col"><span>${esc(o.live.time)}</span><b>${esc(o.id)}</b>${o.closed?`<small>${esc(label(o))}</small>`:''}</th>`).join('')}<th scope="col">${split?'日計':'合計'}</th></tr></thead>
      ${[...groups].map(([item,rows])=>`<tbody>
        <tr class="itemRow"><th scope="rowgroup">${esc(item)}</th><td colspan="${cols.length+1}"></td></tr>
        ${rows.map(row=>`<tr class="flavorRow"><th scope="row">${esc(row.flavor)}</th>${cols.map(o=>`<td>${row.units.get(o.id)??''}</td>`).join('')}<td>${row.total}</td></tr>`).join('')}
      </tbody>`).join('')}
      <tfoot><tr><th scope="row">合計</th>${cols.map(o=>`<td>${count(o.live)}</td>`).join('')}<td>${s.total}</td></tr></tfoot>
    </table></div>`);
  }
  return pages.join('');
}
function reports(s){
  return `<aside class="plate stack prep">
  <div class="between"><h2>仕込みと受け渡し</h2><p>仕込み開始　${dateText(shift(day,-2))}</p></div>
  <div class="metrics">${[['確定伝票',s.tickets.length+'件'],['製造数',s.total+'個'],['未引渡',s.held+'個']].map(([k,v])=>'<div><small>'+k+'</small><strong>'+v+'</strong></div>').join('')}</div>
  ${s.total?`<div class="matrixScroll" tabindex="0" role="region" aria-label="仕込みと受け渡しの数量表">${totals(s)}</div>`:'<p>この日の確定分はございません。</p>'}
  ${s.pending.length+s.moving.length?'<p class="warning">未回答のご予約が'+(s.pending.length+s.moving.length)+'件ございます。確定分のみを集計した暫定版です。</p>':''}
  <div class="actions">${button('printMenu','製造指示書を印刷','primary','make',!s.total)}${button('printMenu','受渡伝票を印刷','','ticket',!s.total)}</div>
  </aside>`;
}
function calendar(){
  const start=month+'-01',last=shift(start,32).slice(0,7)+'-01';
  const days=ledgerCounts();
  const blanks='<div></div>'.repeat(new Date(start+'T00:00Z').getUTCDay());
  let cells='';
  for(let d=start;d<last;d=shift(d,1)){
    const s=days.get(d)??{total:0,pending:0},pending=s.pending;
    cells+=button('pickDay',`<b>${Number(d.slice(-2))}</b>${closedOn(db,d)?'<span>休業</span>':''}${s.total?'<small>'+s.total+'個</small>':''}${pending?'<span>待 '+pending+'</span>':''}`,d===day?'mark':'',d);
  }
  return `<div class="between"><div class="row">${button('month','前月','','-1')}<h3>${month.replace('-','年')}月</h3>${button('month','翌月','','1')}</div>
  <small>「個」は製造数、「待」は未回答の件数です。</small></div>
  <div class="grid">${[...'日月火水木金土'].map(w=>'<div>'+w+'</div>').join('')}${blanks+cells}</div>`;
}
function foodStatus(p){
  const missing=foodFields.filter(([key])=>!p.food?.[key]).map(([,label])=>label);
  if(!missing.length)return '<small>商品情報　登録済み</small>';
  return '<small class="warning">未登録　'+(missing.length===foodFields.length?'商品情報4項目':missing.join('・'))+'</small>';
}
function catalogPage(){
  const today=now.slice(0,10);
  const products=db.menu.map(p=>({...p,state:productState(p,today)}));
  const current=products.filter(p=>!p.removed&&p.state!=='販売終了');
  const ended=products.filter(p=>p.state==='販売終了'),removed=products.filter(p=>p.removed);
  function groups(list){
    return [...new Set(list.map(p=>p.item))].map(item=>{
      const variants=list.filter(p=>p.item===item),sku=variants[0].sku;
      const all=products.filter(p=>!p.removed&&p.item===item);
      const controls=list===current||!current.some(p=>p.item===item);
      return `<section class="box"><div class="between"><h3>${esc(item)}</h3>
        ${controls?`<div class="actions">${button('addFlavor','＋ 味を追加','',sku)}${button('removeItem','商品を削除','danger link',sku)}</div>`:''}</div>
        ${variants.map(p=>`<div class="variant"><div><b>${esc(p.flavor)}　${yen(p.price)}</b><br><small><span class="tag ${p.state==='販売予定'?'wait':p.state==='販売中'?'':'done'}">${p.state}</span>${p.from||p.to?'　'+(p.from||'指定なし')+' 〜 '+(p.to||'指定なし'):''}</small></div>
          <div class="actions">${p.curation?'<small>キュレーションあり</small>':''}${foodStatus(p)}${photoControl(p)}${button('product','編集','',p.sku)}${all.length>1?button('removeFlavor','味を削除','danger link',p.sku):''}</div></div>`).join('')}
        </section>`;
    }).join('');
  }
  return `<section class="catalog stack">
    <div class="between"><h2>商品設定</h2>${button('addItem','＋ 商品を追加','primary')}</div>
    <small>${dateText(today)}時点の販売状況です。予約画面には、お受け取り日にご用意できる商品が表示されます。</small>
    ${groups(current)||(!ended.length?`<p>登録済みの商品はございません。${db.frozen?'閲覧専用のため、商品は登録できません。':'「商品を追加」からご登録ください。'}</p>`:'')}
    ${ended.length?`<details id="ended"><summary>販売終了（${ended.length}件）</summary>${groups(ended)}</details>`:''}
    ${removed.length?`<details id="removed"><summary>削除済み（${removed.length}件）</summary>${removed.map(p=>`<div class="variant"><span>${esc(p.item)}　${esc(p.flavor)}　${yen(p.price)}</span>${button('restore','復元','',p.sku)}</div>`).join('')}</details>`:''}
  </section>`;
}
function editMenu(op,sku){
  const p=db.menu.find(x=>x.sku===sku);
  const cmd={op,sku,version:db.seq};
  if(['removeItem','removeFlavor','restore'].includes(op)){
    const group=op==='removeItem',restore=op==='restore';
    const target=esc(p.item)+(group?'（すべての味）':'　'+esc(p.flavor));
    return confirmCommand(cmd,restore?'商品の復元':group?'商品の削除':'味の削除',`<b>${target}</b><p>${restore?'削除前の価格・販売期間・受付設定で復元いたします。':'予約画面の一覧から外します。すでに承ったご予約と伝票はそのまま残り、削除後も味ごとに復元できます。'}</p>`,restore?'復元する':'削除する');
  }
  const edit=op==='product',freshItem=op==='addItem';
  const title=edit?'販売設定の編集':freshItem?'商品を追加':'味を追加';
  const settings=edit?p:{price:'',on:true,from:'',to:''};
  confirmCommand(cmd,title,`
    ${freshItem?'<label>商品名<input id="item" maxlength="30" placeholder="例　フィナンシェ" required></label>':'<b>'+esc(p.item)+(edit?'　'+esc(p.flavor):'')+'</b>'}
    ${edit?'':'<label>味<input id="flavor" maxlength="24" placeholder="空欄の場合は「プレーン」"></label>'}
    <label>単価（円）<input id="price" type="number" min="1" step="1" value="${settings.price}" required></label>
    <details ${edit?'open':''}><summary>販売期間（受取日・任意）</summary>
    <div class="period"><label>開始日<input type="date" id="from" value="${settings.from}"></label><label>終了日<input type="date" id="to" value="${settings.to}"></label></div></details>
    <div><div class="between"><label for="curation">キュレーション（任意）</label><small id="curation-count"></small></div>
      <textarea id="curation" rows="4" maxlength="${curationLimit}" aria-describedby="curation-help curation-count" placeholder="素材や製法のこだわり、味わい、相性のよいお茶など">${esc(settings.curation)}</textarea>
      <small id="curation-help">注文画面でこの味の価格の下に表示されます。空欄で保存すると非表示になります。</small></div>
    <details id="food-editor"><summary>商品情報（原材料・アレルゲン・消費期限・保存方法）</summary>
      <div class="stack"><small>この味について、確認済みの内容をご入力ください。空欄は「未登録」と表示されます。消費期限はお受け取り日を基準にご記入ください。</small>
      ${foodFields.map(([key,label,max])=>`<label>${label}<textarea id="${key}" rows="${key==='ingredients'?3:2}" maxlength="${max}">${esc(settings.food?.[key])}</textarea></label>`).join('')}
      </div></details>
    <div><input type="checkbox" id="on" ${settings.on?'checked':''}><label for="on" style="display:inline">新規予約を受け付ける</label></div>`,edit?'設定を保存':'追加する');
  const field=$('curation');
  const countText=()=>{$('curation-count').textContent=field.value.length+' / '+curationLimit+'文字'};
  field.addEventListener('input',countText);
  countText();
}
function records(list){
  return list.map(o=>record(o,true)).join('')||'<div class="box">該当するご予約はございません。</div>';
}
// 日付変更の審査中は元の確定分と変更希望を区別する。引渡済み等の終了分は連絡対象に含めない。
function closureImpact(s){
  const numbers=rows=>rows.map(o=>o.id).join('、');
  const confirmed=numbers(s.tickets.filter(inStock)),waiting=numbers(s.pending);
  if(!confirmed&&!waiting)return '';
  return `<div class="warning closure-impact"><b>ご確認の必要な予約番号</b>
    ${confirmed?'<p>確定済み　'+confirmed+'</p>':''}${waiting?'<p>承認待ち　'+waiting+'</p>':''}
    <p>既存のご予約と通知予定は残ります。自動での取消や休業のご案内は行いません。お客様へのご連絡をお願いいたします。</p></div>`;
}
function editClosure(){
  const closed=!closedOn(db,day);
  const text=closed?'この日の新規予約、この日への変更と承認を停止します。他の日の受付や仕込み予定は変わりません。':'通常の受付期間と商品の販売設定に戻ります。';
  confirmCommand({op:'setClosure',day,closed,version:db.seq},closed?'休業日の設定':'休業日の解除',
    `<b>${dateText(day)}</b><p>${text}</p>${closed?closureImpact(sheet(db.orders,day)):''}`,closed?'休業日に設定する':'解除する');
}
function dailyLedger(){
  const s=sheet(db.orders,day);
  const list=[...new Set([...s.pending,...s.tickets])];
  const closed=closedOn(db,day);
  return `<div class="between dayTitle"><h2 aria-live="polite">${dateText(day)}の予約${closed?'　<span class="warning">休業日</span>':''}</h2>
    <div class="row"><label>受取日<input type="date" id="adminDay" value="${day}"></label>
    ${day>=now.slice(0,10)?button('setClosure',closed?'休業日を解除':'休業日にする','link'):''}</div></div>
    ${closed?closureImpact(s):''}
    <div class="ledger">${reports(s)}<section class="dailyRecords">${records(list)}</section></div>`;
}
// 同じ月の日付を押したときはカレンダーを残し、台帳だけ更新してスクロール位置とフォーカスを保つ。
function selectDay(value){
  const next=value.slice(0,7);
  day=value;save();$('paper').replaceChildren();
  if(month!==next){month=next;$('calendar').innerHTML=calendar();}
  document.querySelectorAll('[data-do="pickDay"]').forEach(b=>{
    b.classList.toggle('mark',b.dataset.id===day);
    b.setAttribute('aria-pressed',String(b.dataset.id===day));
  });
  $('daily').innerHTML=dailyLedger();
}
// 予定は確定明細から計算する。配信停止中でも予定は見えるため、実際の送信記録とは区別する。
function alertsPage(){
  const names={approve:'承認',apply:'申請',reject:'見送り',cancel:'取消',handoff:'引渡',release:'店頭販売へ切替',addItem:'商品追加',addFlavor:'味の追加',removeItem:'商品削除',removeFlavor:'味の削除',restore:'復元',product:'商品設定',modify:'変更申請',withdraw:'変更撤回'};
  const upcoming=reminders(db.orders).filter(x=>x.day>=now.slice(0,10)).map(x=>[x.day,x.kind,x.id,x.pickup]);
  names.contact='LINE個別連絡';
  names.setIntake='受付状況の変更';
  names.setClosure='休業日設定の変更';
  const events=db.events.slice().reverse().map(e=>[e.at.replace('T',' '),e.id,names[e.op]]);
  const notice=remote?(db.notify?'':'通常のLINE配信は停止中です。'):'試作版では送信いたしません。';
  return `${db.expiredCount!==undefined?'<p class="small">終了後90日を経過した非表示の予約　'+db.expiredCount+'件（台帳に残っている分）</p>':''}
    <h2>リマインド予定</h2><p>ご予約が確定したお客様への、受取前日と当日のご案内です。${notice}</p>
    ${table(['予定日','区分','番号','受取予定'],upcoming)}
    <p class="small">従業員LINEの設定時は、回答期限当日の18時と19時30分に未回答分をまとめてお知らせします。</p>
    ${remote?deliveryList():''}
    <h2>操作履歴</h2>${table([remote?'操作日時':'試験日時','対象','操作'],events)}`;
}
// 公式LINEで伺った予約番号から明細を探す。数字は完全一致、受取名は部分一致で候補を出す。
let orderSearch='';
function matchingRecords(list){
  const term=orderSearch.normalize('NFKC').trim().toLowerCase();
  if(!term)return records(list);
  if(/^#?\d+$/.test(term))return records(list.filter(o=>o.id===term.replace(/^#/,'').padStart(3,'0')));
  return records(list.filter(o=>[o.live,o.request,o.archive].some(v=>v?.alias.normalize('NFKC').toLowerCase().includes(term))));
}
document.addEventListener('input',e=>{
  if(e.target.id!=='order-search')return;
  orderSearch=e.target.value;
  $('matching-orders').innerHTML=matchingRecords(orderedRecords(db.orders.filter(o=>o.request)));
});
function orderedRecords(waiting){
  // 期限が早い順、その後に回答済みの予約を新しい順に表示する。
  const sorted=waiting.map(order=>({order,by:answerBy(order)})).sort((a,b)=>a.by.localeCompare(b.by));
  return [...sorted.map(row=>row.order),...db.orders.filter(o=>!o.request).reverse()];
}
function adminPage(){
  const waiting=db.orders.filter(o=>o.request);
  const overdue=db.canOpen===undefined?[]:db.orders.filter(o=>!o.request&&inStock(o)&&o.live.day<now.slice(0,10));
  let panel;
  if(tab==='day')panel=`<section id="calendar" class="stack">${calendar()}</section><section id="daily">${dailyLedger()}</section>`;
  else if(tab==='menu')panel=catalogPage();
  else if(tab==='alerts')panel=alertsPage();
  else if(tab==='printing')panel=printSettings();
  else{
    const list=orderedRecords(waiting);
    panel=`<input type="search" id="order-search" placeholder="予約番号・お受け取り名で検索" aria-label="予約番号・お受け取り名で検索" autocomplete="off" value="${esc(orderSearch)}">
      <div id="matching-orders">${matchingRecords(list)}</div>`;
  }
  return `<div class="hero"><h1>予約台帳</h1></div>
  ${db.flow&&(db.flow.active||tab==='alerts')?'<p class="notice" role="status">本人限定の通知試験　'+
    (db.flow.active?'実施中':'終了')+(db.flow.number?'　予約 '+esc(db.flow.number):'')+
    '　LINE受付済み '+db.flow.accepted+'件（最大7件）<br>従業員用も試験担当者だけに届きます。グループには送信しません。</p>':''}
  ${db.launch?`<div class="notice"><div class="between"><strong>営業用　受付開始前</strong>
    ${button('setIntake','受付を開始','primary','',!!db.launch.problem)}</div>
    <p class="small">${esc(db.launch.problem||'受付対象 '+db.launch.count+'種類　開始するまで商品は公開されません。')}</p>
    ${db.launch.missing?'<p class="warning">商品情報に未登録の項目があります（'+db.launch.missing+'種類）。商品設定でご確認ください。</p>':''}</div>`:
    db.canOpen===undefined?'':`<div class="between"><strong class="${db.accepting?'':'warning'}">${db.frozen?'保守中・更新停止':db.accepting?'予約受付中':'予約受付停止中'}</strong>
    ${button('setIntake',db.accepting?'受付を停止':'受付を再開','', '',!db.canOpen)}</div>`}
  ${overdue.length?`<p class="warning">お渡し記録の確認が必要です　${overdue.map(o=>button('openReview','予約 '+o.id,'link',o.id)).join('')}</p>`:''}
  ${reviewBanner(waiting)}
  <div class="tabs">${nav([['day','カレンダー'],['all','全予約'+(waiting.length?'（未回答 '+waiting.length+'）':'')],['menu','商品設定'],['alerts','通知予定・履歴'],['printing','印刷設定']],tab,'tab')}</div>
  ${tab==='day'?panel:`<section class="stack catalog">${panel}</section>`}`;
}
function deliveryList(){
  const kind={reviewClose:'未回答 18時',reviewFinal:'未回答 19時30分',eve:'前日',today:'当日',apply:'新規',modify:'変更',cancel:'取消',approve:'確定',declined:'変更見送り',reject:'見送り',withdraw:'変更撤回'};
  const states={pending:'送信待ち',expired:'期限経過',failed:'送信失敗'};
  return '<h2>LINE通知の確認</h2>'+table(['番号','宛先','内容','状況'],db.delivery.map(j=>[j.number,j.audience==='store'?'店舗':'お客様',kind[j.kind],states[j.state]]));
}
// A4の日別一括と個別の両方で、見出しの件数と個数は実際に印刷する対象に合わせる。
function printA4(kind,day){
  const make=kind==='make',all=make||kind==='all';
  const s=sheet(all?db.orders:db.orders.filter(o=>o.id===kind),day);
  if(!s.total)throw Error('確定したご予約がございません。');
  modal.close();modal.replaceChildren();
  $('paper').innerHTML=`<h1>The TEA　${make?'製造指示書':'受渡伝票'}</h1>
  <p>ココノススキノ店　${remote?'':'試作　'}${s.pending.length+s.moving.length?'暫定・未回答あり':''}　台帳第${db.seq}版　${remote?'出力日時':'試験時計'} ${now.replace('T',' ')}</p>
  <p>受取日　${dateText(day)}　　着手日　${dateText(shift(day,-2))}　　${s.tickets.length}件　${s.total}個</p>
  ${make?totals(s,true):s.tickets.map(o=>`<article><h2>${day}　${o.live.time}　No. ${o.id}　${esc(o.live.alias)} 様</h2>
  <p>予約第${o.rev}版　台帳第${db.seq}版　${o.closed?label(o):'□ ご予約の照合　　□ お会計　　□ お渡し'}</p>${lines(o.live)}
  <p>${o.live.note?'お客様のご要望　'+esc(o.live.note):''}</p></article>`).join('')}`;
  window.addEventListener('afterprint',()=>$('paper').replaceChildren(),{once:true});
  window.print();
}
// 宛先はサーバーだけが知る。画面の予約番号と版を照合し、手入力した宛先には送れない。
const contactTemplates=[
  ['自由入力',''],
  ['臨時休業のお知らせ','誠に申し訳ございません。ご希望のお受け取り日は、臨時休業とさせていただきます。別のお日にちについてご相談を承りたく、このトークにご返信いただけますでしょうか。'],
  ['お受け取り日時のご相談','お受け取り日時についてご相談がございます。ご都合のよいお日にちとお時間を、このトークにてお知らせいただけますでしょうか。'],
  ['ご注文内容の確認','ご注文内容について確認させていただきたいことがございます。お手数ですが、このトークにご返信をお願いいたします。'],
  ['ご来店時刻のご確認','ご来店予定時刻を過ぎましたので、ご連絡いたしました。ご到着の目安をこのトークにてお知らせいただけますと幸いです。行き違いの際はご容赦ください。']
];
// 見出しも入力欄に入れると、今回の1通だけ用件を直せる。自由入力は空欄から始める。
function contactDraft([label,body]){
  return body?'【'+label+'】\n'+body:'';
}
// 台帳を更新した時だけ履歴を番号別に分ける。全予約を表示しても、毎回全履歴を走査しない。
const contactCache=new WeakMap();
function contactIndex(snapshot){
  if(!contactCache.has(snapshot)){
    const byNumber=new Map();
    contactCache.set(snapshot,byNumber);
    for(const h of [...(snapshot.contacts||[])].reverse()){
      if(!byNumber.has(h.number))byNumber.set(h.number,[]);
      byNumber.get(h.number).push(h);
    }
  }
  return contactCache.get(snapshot);
}
function contactActions(o){
  const history=contactIndex(db).get(o.id)||[];
  const states={pending:'送信待ち',accepted:'LINE受付済み（到達未確認）',expired:'期限経過',failed:'送信失敗',obsolete:'予約更新により停止'};
  const logs=history.length?`<details class="contact-log"><summary>LINE連絡履歴　${history.length}件　${states[history[0].state]}</summary>
    ${history.map(h=>`<p class="small">${esc(h.at.replace('T',' '))}　${states[h.state]}</p><p class="contact-text">${esc(h.text)}</p>`).join('')}</details>`:'';
  // 店舗の予約詳細の末尾にまとめる。未承認の新規申請と取り消し済みの予約には確定分がない。
  const ticket=o.live?button('printMenu','受渡伝票を印刷','',o.id):'';
  const contact=o.closed?'':button('contact','LINEでご連絡','link',o.id);
  return (ticket||contact?'<div class="actions">'+ticket+contact+'</div>':'')+logs;
}
function composeContact(o,body='',template=0){
  const v=o.request||o.live;
  const phone=p=>!p?'未登録':p===dummyPhone?'試験用の番号':`<a href="tel:${esc(p)}">${esc(p)}</a>`;
  // 変更申請中は確定分と希望分の連絡先を混同しない。通常の一覧・印刷には番号を出さない。
  const phones=o.request&&o.live&&o.live.phone!==o.request.phone?
    '確定分　'+phone(o.live.phone)+'<br>変更希望分　'+phone(o.request.phone):phone(v.phone);
  popup('LINEでご連絡',`<div><b>予約番号 ${o.id}　${esc(v.alias)} 様</b>
    <p class="small">緊急連絡先　${phones}</p></div>
    <label>定型文<select id="contact-template">${contactTemplates.map(([label],i)=>`<option value="${i}" ${template===i?'selected':''}>${label}</option>`).join('')}</select></label>
    <label>ご連絡内容<textarea id="contact-body" maxlength="500" rows="5" required>${esc(body)}</textarea></label>
    <small>1行目に【見出し】を入れられます。予約番号と日時は自動で入ります。返信はThe TEAの公式LINEでご確認ください。</small>
    ${db.notify?'':'<p class="notice">配信停止中です。文面の確認までお試しいただけます。</p>'}`,'previewContact','文面を確認する',o.id);
  // 画面の再読込が裏で進んでも、開いた時点の版で確認する。
  command={op:'contact',id:o.id,rev:o.rev,version:db.seq};
}
function previewContact(o){
  ensure(command?.id===o.id&&command.rev===o.rev&&command.version===db.seq,'台帳が更新されました。ご予約を改めてご確認ください。');
  const body=$('contact-body').value,template=Number($('contact-template').value);
  const text=contactText(o,body);
  const send=!!db.notify;
  command={...command,text:body,key:crypto.randomUUID()};
  popup('送信内容のご確認',`<p>宛先　予約 ${o.id}　${esc((o.request||o.live).alias)} 様</p>
    <div class="contact-text notice">${esc(text)}</div>
    ${send?'<small>このご予約のお客様お一人に送信します。</small>':'<p>配信停止中のため、送信されません。</p>'}
    ${button('editContact','文面を編集する','link',o.id)}`,send?'execute':'','LINEで送信する');
  $('prompt').dataset.template=template;
}
function ledgerAction(op,id){
  if(op==='editPhoto')return photoEditor(id);
  if(op==='printMenu')return openPrint(id);
  if(op==='setIntake'){
    if(db.launch){
      if(db.launch.problem)return toast(db.launch.problem);
      return confirmCommand({op,open:true,version:db.seq,launch:true},'お客様の予約受付を開始しますか？',
        '<p>受付対象 '+db.launch.count+'種類を公開し、お客様の予約と電話番号の受付、本人と従業員グループへのLINE自動通知を開始します。</p>'+
        (db.launch.missing?'<p class="warning">商品情報に未登録の項目があります（'+db.launch.missing+'種類）。</p>':'')+
        '<p>商品・価格・食品表示・受取期間をご確認ください。開始後は「受付を停止」で新規・変更を止められます。</p>','受付と自動通知を開始する');
    }
    const open=!db.accepting;
    return confirmCommand({op,open,version:db.seq},open?'ご予約の受付を再開':'ご予約の受付を停止',
      '<p>'+(open?'新規のご予約と変更のお申し込みを再開します。':'新規のご予約と変更のお申し込みを停止します。既存分の承認・お渡し、期限内の取り消しと変更の取り下げは引き続き可能です。')+'</p><p>LINEの配信設定は変更されません。</p>',open?'受付を再開する':'受付を停止する');
  }
  if(op==='openReview'){
    orderSearch='#'+id;tab='all';render();
    $('matching-orders').scrollIntoView({block:'start'});
    void remote?.sync();return;
  }
  if(op==='tab'){orderSearch='';tab=id;render(true);void remote?.sync();return}
  if(op==='pickDay'){selectDay(id);void remote?.sync();return}
  if(op==='month'){
    const d=new Date(month+'-01T00:00Z');d.setUTCMonth(d.getUTCMonth()+Number(id));
    const m=d.toISOString().slice(0,7);
    if(m<'2000-01'||m>'2099-12')return;
    selectDay(m+'-01');void remote?.sync();return;
  }
  if(op==='setClosure')return editClosure();
  if(catalogOps.includes(op))return editMenu(op,id);
  const o=db.orders.find(x=>x.id===id);
  if(!o)return;
  if(op==='contact')return composeContact(o);
  if(op==='previewContact')return previewContact(o);
  if(op==='editContact')return composeContact(o,command.text,Number($('prompt').dataset.template));
  const cmd={op,id,rev:o.rev};
  if(op==='openCorrection')return confirmCommand({...cmd,op:'handoff'},'お渡し記録の訂正',
    `<p>${o.live.day}にお渡し済みの場合に限り、記録を訂正します。実際の時刻が不明な場合は保留してください。</p>
    <label>予約番号<input id="number" inputmode="numeric" required></label><label>お名前<input id="checkName" required></label>
    <label>実際のお渡し時刻<input id="handedAt" type="time" required></label>
    <label>確認の根拠<select id="basis" required><option value="">お選びください</option><option>POS</option><option>伝票</option><option>担当者確認</option></select></label>`,'お渡し済みと記録する');
  if(op==='approve'){
    const changed=o.request.lines.some(l=>!sameFood(l.food,db.menu.find(p=>p.sku===l.sku)?.food));
    const warning=changed?'<p class="warning">お申し込み後に商品情報が変更されています。ご予約時の表示と実際にご用意する商品をご確認ください。</p>':'';
    return confirmCommand({...cmd,version:db.seq},'予約 '+id+' の承認',warning+details(o.request)+productionTables(o)+'<p>仕込み日と保管場所をご確認ください。承認後、製造予定に反映されます。</p>','承認して確定');
  }
  if(op==='reject')return confirmCommand(cmd,'申請の見送り',`<p>${o.live?'当初のご予約は引き続き有効です。':'こちらのお申し込みは製造予定に含まれません。'}</p><label>理由（店舗用）<input id="reason" maxlength="100" placeholder="例　保管場所の不足"></label>`,'見送りを確定');
  if(op==='handoff')return confirmCommand(cmd,'お渡しの確認','<label>お客様の予約番号<input id="number" inputmode="numeric"></label><label>お客様のお名前<input id="checkName"></label><p>お会計をお済ませのうえ、お渡しを記録してください。</p>','お渡しを記録する');
  if(op==='release')return confirmCommand(cmd,'店頭販売への切替',`<p>予約番号　${esc(o.id)}　お取り置き期限　${pickupLimit(o.live).slice(11)}</p>${lines(o.live,false)}<p>切り替え後は、こちらのご予約で商品をお渡しできなくなります。</p><label><input id="checked" type="checkbox">お客様からのご連絡の有無と、商品をまだお渡ししていないことを確認しました。</label>`,'店頭販売に切り替える');
}

// 店舗専用の確認欄を読み取る。入力不足なら送信せず、修正できるようにする。
function readStaffFields(c){
  if(c.op==='reject')c.reason=$('reason').value;
  if(c.op==='handoff'){c.alias=$('checkName').value;c.number=$('number').value;}
  if(c.op==='handoff'&&$('handedAt')){
    if(!$('prompt').reportValidity())return false;
    c.handedAt=db.orders.find(o=>o.id===c.id).live.day+'T'+$('handedAt').value;c.basis=$('basis').value;
  }
  if(c.op==='release')c.checked=$('checked').checked;
  if(['product','addItem','addFlavor'].includes(c.op)){
    if(!$('prompt').reportValidity())return false;
    Object.assign(c,{price:Number($('price').value),on:$('on').checked,from:$('from').value,to:$('to').value});
    c.curation=$('curation').value;
    c.food=Object.fromEntries(foodFields.map(([key])=>[key,$(key).value]));
    if(c.op==='addItem')c.item=$('item').value;
    if(c.op!=='product')c.flavor=$('flavor').value;
  }
  return true;
}
document.addEventListener('change',e=>{
  const t=e.target;
  if(page==='admin'&&t.id==='contact-template'){
    const area=$('contact-body'),selected=contactTemplates[Number(t.value)];
    // 手直しした下書きには本文だけを追記し、元の見出しを守る。
    if(!area.value.trim()||contactTemplates.some(row=>contactDraft(row)===area.value))area.value=contactDraft(selected);
    else if(selected[1])area.value+='\n'+selected[1];
    area.focus();
  }
  if(page==='admin'&&t.id==='adminDay'&&valid(t.value)){
    selectDay(t.value);
    void remote?.sync();
  }
});

// 単体試作と接続版で同じ画面を使う。接続時の本人・時刻・注文は必ずサーバーの回答を使う。
const remote=typeof commerceConnection==='undefined'?null:commerceConnection;
const rehearsal=!!remote&&!!document.getElementById('test-status');
const $=id=>document.getElementById(id), mainView=$('screen'), modal=$('modal');
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const yen=x=>'¥'+x.toLocaleString('ja-JP');
const dateText=d=>d.slice(0,4)+'年'+Number(d.slice(5,7))+'月'+Number(d.slice(-2))+'日（'+'日月火水木金土'[new Date(d+'T00:00Z').getUTCDay()]+'）';
// db は直近の台帳、draft は入力途中の下書き。画面を切り替えても両者を混ぜない。
let db=null,now=null,page='shop',tab='day',day='2026-12-24',month=day.slice(0,7);
let draft,editing,sendKey,notice,persist=true;
function save(){
  if(!remote)pilot.save();
}
function toast(msg){
  clearTimeout(notice);$('toast').textContent=msg;$('toast').hidden=false;
  notice=setTimeout(()=>$('toast').hidden=true,4200);
}
// 確認画面を開き直しても同じ下書きの申込IDを使う。送信結果が不明なときの二重登録を防ぐ。
function fresh(v=null,order=null){
  editing=order?{id:order.id,rev:order.rev}:null;
  sendKey=crypto.randomUUID();
  draft={day:v?.day??(open(day,now)&&!closedOn(db,day)?day:firstAvailable(db,now)),time:v?.time??'15:00',alias:v?.alias??'',phone:db.testPhone?dummyPhone:v?.phone??'',note:v?.note??'',qty:{}};
  if(v)for(const l of v.lines)draft.qty[l.sku]=l.qty;
}
if(!remote)pilot.load();
function button(action,text,cls='',id='',disabled=false){
  // 保守中も日付やタブは選べる。サーバーでも書き込みを拒否する。
  if(db?.frozen&&!['refresh','tab','month','pickDay','openReview','close'].includes(action))disabled=true;
  return `<button type="button" class="${cls}" data-do="${action}" data-id="${esc(id)}" ${disabled?'disabled':''}>${text}</button>`;
}
function popup(title,body,action='',text='決定',id=''){
  modal.innerHTML=`<form class="stack" id="prompt"><h2>${title}</h2>${body}<p role="alert" class="warning" id="error"></p><div class="actions">${button('close',action?'戻る':'閉じる')}${action?button(action,text,'primary',id):''}</div></form>`;
  if(!modal.open)modal.showModal();
}
function nav(items,active,action){
  return `<nav class="nav">${items.map(([id,t])=>button(action,t,active===id?'active':'',id)).join('')}</nav>`;
}
function lines(v,pricing=true){
  return `<div class="lines">${v.lines.map(l=>`<div class="between"><span>${esc(l.item)}　${esc(l.flavor)} × ${l.qty}</span>${pricing?`<span>${yen(l.price*l.qty)}</span>`:''}</div>`).join('')}${pricing?`<div class="between total"><b>${count(v)}個　店頭でのお支払い</b><strong>${yen(amount(v))}</strong></div>`:''}</div>`;
}
// 商品選択時は当日のメニュー、申込後は予約明細をそのまま表示する。旧予約を現行レシピで補わない。
function foodInfo(items,title='原材料・アレルゲン・消費期限・保存方法'){
  if(!items.length)return '';
  const missing=items.some(p=>foodFields.some(([key])=>!p.food?.[key]));
  return `<details class="food-info"><summary>${title}</summary>
    ${missing?'<p>未登録の項目につきましては、店舗へお問い合わせください。</p>':''}
    ${items.map(p=>`<section><b>${esc(p.item)}　${esc(p.flavor)}</b><dl>${foodFields.map(([key,label])=>
      `<dt>${label}</dt><dd>${p.food?.[key]?esc(p.food[key]):'<span class="small">未登録</span>'}</dd>`).join('')}</dl></section>`).join('')}
    </details>`;
}
function details(v,review=false){
  return `<h3>${dateText(v.day)}　${v.time}</h3><p>お名前　${esc(v.alias)} 様</p>${review?'<p>お電話番号　'+esc(v.phone)+'</p>':''}${lines(v)}${foodInfo(v.lines,review?undefined:'お申し込み時の商品情報')}${v.note?`<p>ご要望　${esc(v.note)}</p>`:''}`;
}
function record(o,admin=false){
  const v=o.live||o.request||o.archive;
  let acts='';
  if(admin&&o.request){
    acts=reviewActions(o);
  }else if(admin&&inStock(o)){
    const correction=db.canOpen!==undefined&&now.slice(0,10)>v.day;
    acts=`<p class="small">お取り置き期限　${pickupLimit(v).slice(11)}</p><div class="actions">${correction?button('openCorrection','お渡し記録の訂正','',o.id):button('handoff','お渡しの確認','',o.id,now.slice(0,10)!==v.day)}${button('release','店頭販売へ','danger',o.id,!late(v,now))}</div>`;
  }else if(!admin&&v){
    const paused=db.accepting===false;
    acts=`<div class="actions">${!o.closed&&now<deadline(o)?(paused?'':button('edit','ご予約の変更','',o.id))+button('cancel','ご予約の取り消し','danger link',o.id):''}${paused?'':button('again','同じお菓子を選ぶ','link',o.id)}</div>`;
  }
  return `<article class="record"><div class="between"><h3>予約番号　${o.id}${admin?'　<small>第'+o.rev+'版</small>':''}</h3><span class="tag ${o.closed?'done':o.request?'wait':''}">${admin?(o.request&&reviewStage(o)==='missed'?'承認漏れ・要対応':label(o)):guestStatus(o)}</span></div>
  ${!admin&&o.closed==='見送り'?'<p>申し訳ございません。今回はご希望に沿うことができませんでした。</p>':''}
  ${!admin&&o.closed==='再販売へ移行'?'<p>お取り置きの期限を過ぎましたので、ご予約をキャンセル扱いとさせていただきました。<br>ご用意した商品は、店頭での販売に切り替えました。</p>':''}
  ${o.live?details(o.live):''}${!admin&&inStock(o)?pickupNotice(o.live,true):''}
  ${o.archive?`<p>${dateText(o.archive.day)}　${o.archive.time}　${esc(o.archive.alias)} 様</p>${lines(o.archive,false)}${foodInfo(o.archive.lines,'お申し込み時の商品情報')}`:''}
  ${!admin&&o.live&&o.request&&now<deadline(o)?button('withdraw','変更のみ取り下げる','link',o.id):''}
  ${o.request?`<div class="proposal"><b>${o.live?(admin?'変更のご希望':'変更のお申し込み'):(admin?'お申し込み内容':'ご予約のお申し込み')}</b>${admin?'':`<p>${o.live?'変更が確定するまでは、当初のご予約が有効です。':'当店にて内容を確認しております。ご予約はまだ確定しておりません。'}</p>`}${details(o.request)}${admin?'':pickupNotice(o.request,true)}</div>`:''}
  ${o.reason&&admin?'<p>見送り理由　'+esc(o.reason)+'</p>':''}
  ${!admin&&o.live&&o.declined?'<p class="warning">申し訳ございません。今回は変更を承れませんでした。当初のご予約はそのまま有効です。</p>':''}
  ${acts}${admin?contactActions(o):''}</article>`;
}
function render(top=false){
  $('paper').replaceChildren();
  const tools=remote?(remote.staffPage?'<b>TLH Account　店舗管理</b><span id="ledger-status" role="status"></span>'+button('refresh','台帳を更新'):''):`<b>試作版　送信は行いません</b>${page==='admin'?button('clock',now.replace('T',' '))+button('reset','初期化'):button('page','店舗管理','link','admin')}`;
  mainView.innerHTML=`${tools?'<div class="tools">'+tools+'</div>':''}
  <div class="wrap"><header class="bar">${orderHeader}
  ${remote?.staffPage?'':nav([['shop','ご予約'],['mine','ご予約一覧'],...(page==='admin'?[['admin','店舗管理']]:[])],page,'page')}</header>
  ${persist?'':'<p class="warning">この環境では内容を保存できません。画面を閉じると入力内容が消えますので、ご注意ください。</p>'}
  <main>${page==='shop'?shopPage():page==='mine'?historyPage():adminPage()}</main></div>`;
  if(page==='shop')prepareChoices();
  remote?.status();
  if(top)window.scrollTo(0,0);
}
let command=null;
function confirmCommand(c,title,html,text){
  command={...c,key:c.key||crypto.randomUUID()};
  if(rehearsal&&['apply','modify','approve'].includes(c.op)){
    html='<p class="notice">動作試験用です。実際のご予約は成立いたしません。</p>'+html;
    text=c.op==='approve'?'試験として承認する':'試験用に送信する';
  }
  popup(title,html,'execute',text);
}
async function execute(){
  const c=command;
  if(!c)return;
  if(page==='admin'&&!readStaffFields(c))return;
  // 接続時はサーバーが確定した内容だけを表示。単体デモは同じ規則を端末内で実行する。
  const {db:next,result}=remote?await remote.call(c):change(db,page==='admin'?manager:guest,c,now);
  db=next;command=null;
  if(c.op==='apply'||c.op==='modify'){
    day=c.data.day;month=day.slice(0,7);page='mine';tab='day';fresh();
  }else if(c.op==='cancel'||(!remote&&catalogOps.includes(c.op))||editing?.id===c.id)fresh();
  else if(c.op==='approve'){
    day=db.orders.find(o=>o.id===c.id).live.day;month=day.slice(0,7);
  }
  save();modal.close();render(true);
  if(c.op==='setIntake'){toast(c.launch?'予約受付とLINE自動通知を開始しました。':c.open?'予約受付を再開しました。':'予約受付を停止しました。');return}
  const messages={
    contact:'LINEの送信を受け付けました。履歴で状況をご確認ください。',
    setClosure:c.closed?'休業日を設定しました。':'休業日を解除しました。',
    apply:'ご予約のお申し込みを受け付けました。',modify:'変更のお申し込みを受け付けました。',
    cancel:'ご予約を取り消しました。',withdraw:'変更のお申し込みを取り下げました。',
    approve:'ご予約が確定しました。',reject:'見送りを記録しました。',
    handoff:'お渡しを記録しました。',release:'店頭販売に切り替えました。',
    product:'販売設定を保存しました。',addItem:'商品を登録しました。',addFlavor:'味を追加しました。',
    removeItem:'商品を削除しました。',removeFlavor:'味を削除しました。',restore:'商品を復元しました。'
  };
  toast(rehearsal&&['apply','modify','approve'].includes(c.op)
    ?'試験番号 '+result.id+'　動作を確認しました。実際のご予約は成立しておりません。'
    :(catalogOps.includes(c.op)?'':'予約番号 '+result.id+'　')+messages[c.op]);
}
async function act(el){
  const {do:op,id}=el.dataset;
  if(op==='close'){modal.close();return}
  if(op==='execute')return execute();
  if(page==='admin'&&op==='removePhoto')return el.prepare();
  if(page==='admin'&&['savePhoto','deletePhoto'].includes(op))return savePhotoCommand(el);
  if(remote){
    if(['clear','reset','clock','setTime'].includes(op))return;
    if(op==='page'&&(remote.staffPage||!['shop','mine'].includes(id)))return;
    if(op==='refresh'){void remote.sync(true);return}
    if(op==='print'&&remote.staffPage){
      const previous=db.seq;
      await remote.call();
      if(db.seq!==previous||db.frozen){modal.close();render();toast('台帳が更新されました。内容をご確認のうえ、再度印刷してください。');return}
    }
  }
  if(op==='page'){page=id;render(true);void remote?.sync();return}
  if(op==='print'&&page==='admin'){printDay(id);return}
  if(!remote&&['clear','reset','clock','setTime'].includes(op))return pilot.action(op);
  if(page==='admin')return ledgerAction(op,id);
  return guestAction(op,id);
}
// ブラウザの必須・範囲チェックにも、各欄に合う案内を添える。再入力時はエラーを解除する。
document.addEventListener('invalid',e=>{
  const t=e.target;
  const help={
    alias:'お受け取りの際のお名前をご入力ください。',
    phone:'ご連絡の取れるお電話番号をご入力ください。',
    pick:'受付期間内でお受け取り日をお選びください。',
    when:'ご来店予定時刻は'+firstPickup+'〜'+lastPickup+'の間でお選びください。',
    item:'商品名をご入力ください。',price:'単価は1円以上の整数でご入力ください。',
    from:'販売開始日をお確かめください。',to:'販売終了日をお確かめください。',
    dateTime:'試験日時は2026年12月1日から2027年2月28日の間でお選びください。'
  };
  if(help[t.id]&&!t.validity.customError)t.setCustomValidity(help[t.id]);
},true);
document.addEventListener('input',e=>e.target.setCustomValidity?.(''),true);
// 確認画面のEnterでブラウザが既定のフォーム送信をしないようにする。
document.addEventListener('submit',e=>e.preventDefault());
let busy=false;
// 通信中に戻る・Escで確認画面を閉じると、未送信と誤解しやすい。
modal.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
document.addEventListener('click',async e=>{
  const el=e.target.closest('[data-do]');if(!el)return;
  if(busy)return;
  const waiting=remote&&['execute','print','savePhoto','deletePhoto'].includes(el.dataset.do);
  const original=el.textContent,back=modal.querySelector('[data-do="close"]');
  try{
    if(waiting){
      busy=true;el.disabled=true;el.setAttribute('aria-busy','true');
      if(el.dataset.do!=='print'){
        if(back)back.disabled=true;
        const op=el.dataset.do==='execute'?command?.op:el.dataset.do;
        el.textContent=({apply:'送信中',modify:'変更を送信中',cancel:'取り消し中',withdraw:'取り下げ中',deletePhoto:'削除中'})[op]||'保存中';
      }
    }
    await act(el);
  }catch(err){if(modal.open)$('error').textContent=err.message;else toast(err.message)}
  finally{
    if(waiting){
      busy=false;el.disabled=false;el.removeAttribute('aria-busy');el.textContent=original;
      if(back)back.disabled=false;
    }
  }
});
if(remote)void remote.start();else render();
