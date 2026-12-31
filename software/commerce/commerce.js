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

// 初回の固定HTMLだけを控える。下書きやサーバーの応答からHTMLを取り込まない。
const privacyCopy=document.querySelector('#guest-intro .privacy-copy')?.outerHTML;
function privacyDetails(){
  return privacyCopy?`<details class="privacy"><summary>個人情報のお取り扱い・お問い合わせ</summary>${privacyCopy}</details>`:'';
}
async function prepareGuestLine(){
  const intro=$('guest-intro'),button=$('begin-reservation'),status=$('starting');
  if(!privacyCopy||!intro||!button||!status)throw Error();
  // 同じタブのLINE認証から戻るたびにボタンを押し直さずに済むよう、開始時刻だけを短時間記録。
  // この値は本人確認にも同意の証明にも使わない。保存できないときは案内を再表示する。
  const key='tlh-commerce.notice.v1.'+document.documentElement.dataset.liff+(rehearsal?'.test':'.live');
  let resume=false;
  try{
    const age=Date.now()-Number(sessionStorage.getItem(key));
    resume=age>=0&&age<10*60*1000;
  }catch{}
  if(!resume){
    await new Promise(resolve=>{
      button.addEventListener('click',()=>{button.disabled=true;resolve()},{once:true});
      button.disabled=false;
    });
    try{sessionStorage.setItem(key,String(Date.now()))}catch{}
  }
  intro.hidden=true;status.hidden=false;status.setAttribute('aria-busy','true');
  status.textContent='LINEでご本人を確認しております。';
  // 案内を表示している間はGoogleへの事前接続もしない。LINEの読み込みと並行して準備する。
  if(document.documentElement.dataset.gas){
    const link=document.createElement('link');
    link.rel='preconnect';link.href='https://script.google.com';
    document.head.append(link);
  }
  // 認証の復帰URLはSDKが処理する。コード等を自前で取り出したり、別のタブへ渡したりしない。
  await new Promise((resolve,reject)=>{
    const sdk=document.createElement('script');
    const timer=setTimeout(()=>{sdk.remove();reject(Error())},20000);
    sdk.onload=()=>{clearTimeout(timer);resolve()};
    sdk.onerror=()=>{clearTimeout(timer);reject(Error())};
    sdk.src='https://static.line-scdn.net/liff/edge/2/sdk.js';
    document.head.append(sdk);
  });
}
// お客様と単体デモ用。数量は品番ごとに下書きし、表示金額はその時点のメニューから求める。
function selection(){
  if(!draft.day||closedOn(db,draft.day))return [];
  return db.menu.filter(p=>draft.qty[p.sku]>0&&sells(p,draft.day)).map(p=>({...p,qty:draft.qty[p.sku]}));
}
function summary(v){
  if(!draft.day||closedOn(db,draft.day))return '<p class="small">お受け取り日をご確認ください。</p>';
  return (v.lines.length?lines(v):'<p class="small">「＋」でご希望の個数をお選びください。</p>')+
    (!open(draft.day,now)?'<div class="warning">ご指定の日は、ご予約の受付期間外です。</div>':'');
}
function miniCart(v){
  return v.lines.length?button('jump',count(v)+'個　'+yen(amount(v))+'　　お名前の入力へ　↓','primary full'):'';
}
// 受付開始は受取日側から逆算する。1月と2月の月末などで単純な30日加算と結果が違う。
// 同じ日・締切の前後が同じなら、月末探索の結果を使い回せる。
let lastRange;
function range(){
  const min=earliestPickup(now);
  const key=now.slice(0,10)+min;
  if(lastRange?.key===key)return lastRange;
  let max=min;
  while(open(shift(max,1),now))max=shift(max,1);
  lastRange={key,min,max};
  return lastRange;
}
// 標準の日付欄では途中の1日だけを無効にできない。期間内に休業日があるときは日付一覧に切り替える。
function pickupPicker(){
  const {min,max}=range();
  const hasClosure=Object.keys(db.closures||{}).some(d=>min<=d&&d<=max);
  if(!hasClosure)return `<input type="date" name="day" id="pick" min="${min}" max="${max}" required value="${draft.day}">`;
  const options=[];
  for(let d=min;d<=max;d=shift(d,1)){
    const off=closedOn(db,d);
    // 候補は最長1か月なので、狭い画面でも「休業日」が読めるように年を省く。
    const label=dateText(d).replace(/^\d{4}年/,'');
    options.push(`<option value="${d}" ${d===draft.day?'selected':''} ${off?'disabled':''}>${label}${off?' 休業日':''}</option>`);
  }
  return `<select id="pick" name="day" required><option disabled value="" ${open(draft.day,now)?'':'selected'}>日付をお選びください</option>${options.join('')}</select>`;
}
function menuForDay(){
  if(!draft.day||closedOn(db,draft.day)){
    const message=!firstAvailable(db,now)?'あいにく、ただいまお選びいただけるお受け取り日がございません。':
      draft.day?'ご希望の日は休業日でございます。別のお受け取り日をお選びください。':'お受け取り日をお選びください。';
    return {available:false,html:`<p class="notice" role="status">${message}</p>`};
  }
  const items=db.menu.filter(p=>sells(p,draft.day));
  return {available:items.length>0,html:choices(items)+foodInfo(items)};
}
// 時刻が未入力の間は警告を出さず、入力後は選んだ分まで反映する。
function pickupNotice(v,existing=false){
  if(!existing&&closedOn(db,v.day))return '';
  if(!valid(v.day)||!validPickup(v.time))return '';
  const t=pickupLimit(v).slice(11);
  const msg=existing&&late(v,now)?`お取り置きの期限（${t}）を過ぎております。店頭でスタッフにお声がけください。`:
    `<strong>${t}まで</strong>${pickupTerms.join('<br>')}`;
  return `<p class="notice">${msg}</p>`;
}
function guestHeading(title,description=''){
  if(!remote)return `<div class="hero"><h1>${title}</h1>${description}</div>`;
  // 名前やご要望を入力する間は、更新の表示でフォームを押し下げない。
  return `<div class="hero"><div class="between"><h1>${title}</h1>
    <button type="button" class="sync" data-do="refresh" id="guest-sync" aria-live="polite" hidden>更新する</button>
    </div>${description}</div>`;
}
function photoButton(p){
  const photo=db.photos?.[p.sku];
  if(!photo)return '';
  return `<button type="button" class="photo-tile" data-do="zoomPhoto" data-id="${esc(p.sku)}"
    aria-label="${esc(p.item+' '+p.flavor)}の写真を拡大"><img alt="" src="data:image/jpeg;base64,${esc(photo.thumb)}"></button>`;
}
async function zoomPhoto(sku){
  const item=db.menu.find(p=>p.sku===sku),photo=db.photos?.[sku];
  if(!item||!photo)return;
  // まず手元の縮小版を表示する。読み込み中に別の味を開いたら古い返信は破棄する。
  const name=esc(item.item+'　'+item.flavor);
  popup(name,`<img id="photo-large" alt="${name}" src="data:image/jpeg;base64,${esc(photo.thumb)}">
    <small id="photo-status" role="status">拡大写真を読み込んでいます…</small>`);
  const img=$('photo-large'),status=$('photo-status');
  try{
    const {full}=remote?await remote.photo({op:'readPhoto',sku,rev:photo.rev}):photo;
    if(!img.isConnected||!modal.open)return;
    const next=new Image();
    next.src='data:image/jpeg;base64,'+full;
    await next.decode();
    img.src=next.src;status.hidden=true;
  }catch{status.textContent='拡大写真を読み込めませんでした。一覧用の写真を表示しています。'}
}
// 実際に3行からはみ出した場合だけ展開ボタンを出す。端末を回転した場合も再判定する。
const fitCurations=typeof ResizeObserver==='undefined'?null:new ResizeObserver(entries=>{
  for(const {target} of entries){
    const toggle=target.nextElementSibling;
    if(!target.isConnected||toggle.getAttribute('aria-expanded')==='true')continue;
    toggle.hidden=target.scrollHeight<=target.clientHeight+1;
  }
});
function curationText(p){
  if(!p.curation)return '';
  return `<div class="curation"><span id="story-${esc(p.sku)}">${esc(p.curation)}</span><button type="button" hidden aria-expanded="false" aria-controls="story-${esc(p.sku)}">続きを読む</button></div>`;
}
// Map は最初に登場した順を保つので、商品の並びは店舗の登録順と揃う。
function choices(available){
  const groups=new Map();
  for(const p of available){
    if(!groups.has(p.item))groups.set(p.item,[]);
    groups.get(p.item).push(p);
  }
  return [...groups].map(([title,variants])=>`<div class="category"><h2>${esc(title)}</h2>
    ${variants.map(p=>`<div class="choice${db.photos?.[p.sku]?' pictured':''}">${photoButton(p)}<div><strong>${esc(p.flavor)}</strong>${p.from||p.to?'<br><small class="warning">期間限定</small>':''}</div><span class="price">${yen(p.price)}</span>
    <div class="step ${draft.qty[p.sku]?'filled':''}">${button('minus','−','',p.sku,!draft.qty[p.sku])}<input type="number" min="0" step="1" inputmode="numeric" aria-label="${esc(title)} ${esc(p.flavor)}の数量" data-sku="${p.sku}" value="${draft.qty[p.sku]||0}">${button('plus','＋','',p.sku)}</div>
    ${curationText(p)}</div>`).join('')}</div>`).join('')||'<p class="category">あいにく、ご指定の日にご用意できるお菓子はございません。</p>';
}
function shopPage(){
  // 開店前のリンクから商品下書きや入力欄が見えないようにする。サーバーでも申請を拒否する。
  if(db.preparing)return guestHeading('焼き菓子のご予約')+
    '<p class="notice" role="status">ただいま予約受付の準備をしております。受付開始まで、今しばらくお待ちください。</p>';
  const v={lines:selection()};
  const menu=menuForDay();
  return `${guestHeading(editing?'ご予約の変更':'焼き菓子のご予約')}
  <p id="intake-warning" class="notice" role="status" ${db.accepting===false?'':'hidden'}>ただいま新規のご予約と変更のお申し込みを休止しております。お申し込み済みのご予約は「ご予約一覧」よりご確認いただけます。</p>
  <p id="friend-warning" class="warning" ${remote&&!db.friend?'':'hidden'}>ご予約の際は、当店の公式LINEを友だちに追加し、画面を更新してください。</p>
  <form id="cart" class="layout"><section><div class="pickup">
  <label>お受け取り日${pickupPicker()}</label>
  <label>ご来店予定時刻<input type="time" name="time" id="when" step="60" min="${firstPickup}" max="${lastPickup}" aria-describedby="limit" value="${draft.time}" required></label></div>
  <small>お受け取り時間　${firstPickup}〜${lastPickup}</small><div id="limit" aria-live="polite">${pickupNotice(draft)}</div>
  <div id="choices">${menu.html}</div>
  <div id="mini">${miniCart(v)}</div></section><aside class="plate stack sticky" id="receipt"><h2>ご予約内容</h2><div id="summary">${summary(v)}</div>
  ${privacyDetails()}
  <label>お名前（ニックネーム可）<input id="alias" maxlength="24" required placeholder="お受け取りの際のお名前" value="${esc(draft.alias)}" autocomplete="off"></label>
  <div><label for="phone">お電話番号${db.testPhone?'（試験用）':''}</label>
  <input type="tel" id="phone" maxlength="40" required aria-describedby="phoneHelp" value="${esc(draft.phone)}" ${db.testPhone?'readonly autocomplete="off"':'autocomplete="tel"'}>
  <small id="phoneHelp">${db.testPhone?'試験中は架空の番号を使用しております。':'ご予約に関する緊急のご連絡にのみ使用いたします。海外の番号は「+」と国番号からご入力ください。'}</small></div>
  <div><label for="note">ご要望（任意）</label>
  <textarea id="note" aria-describedby="noteHelp" rows="2" maxlength="160" placeholder="お飲み物のご希望など">${esc(draft.note)}</textarea>
  <small id="noteHelp">お飲み物の代金は別途頂戴いたします。${remote?'<br>お電話番号やご住所、病歴などのご記入はお控えください。アレルギーについては、ご注文前に店舗へお電話でご相談ください。':''}</small></div>
  <button class="primary full" id="review" ${db.accepting!==false&&menu.available&&(!remote||db.friend)?'':'disabled'}>${db.accepting===false?'ただいま受付を休止しております':'ご予約内容を確認する'}</button>
  ${editing?button('discard','変更せずに戻る','link'):''}<small>ご予約は当店の承認後に確定いたします。<br>お支払いは店頭でお願いいたします。</small></aside></form>`;
}
// 通信の完了時にフォーム全体を描き直すと、かな漢字変換や日付選択が中断する。
// 日付の範囲・価格・友だち状態に変化がある時だけ、該当する部分を差し替える。
function refreshCart(previous){
  if(db.preparing||previous.preparing){
    if(db.preparing!==previous.preparing){fresh();render()}
    return;
  }
  // 紹介文だけの修正も一覧に反映する。金額の再確認は注文に関わる変更時だけ。
  const orderTerms=menu=>JSON.stringify(menu.map(({curation,...terms})=>terms));
  const menuChanged=orderTerms(previous.menu)!==orderTerms(db.menu);
  const textChanged=db.menu.some((p,i)=>p.curation!==previous.menu[i]?.curation);
  const photosChanged=db.menu.some(p=>previous.photos?.[p.sku]?.rev!==db.photos?.[p.sku]?.rev);
  const datesChanged=JSON.stringify(previous.closures)!==JSON.stringify(db.closures)||
    earliestPickup(previous.now)!==earliestPickup(now)||previous.now.slice(0,10)!==now.slice(0,10);
  if(!menuChanged&&!textChanged&&!photosChanged&&!datesChanged&&previous.friend===db.friend&&previous.accepting===db.accepting)return;
  const menu=menuForDay();
  $('friend-warning').hidden=db.friend;
  $('intake-warning').hidden=db.accepting!==false;
  $('review').textContent=db.accepting===false?'ただいま受付を休止しております':'ご予約内容を確認する';
  $('review').disabled=db.accepting===false||!db.friend||!menu.available;
  // 更新の途中で選択済みの受取日が休業になっても、別日に勝手に移さない。
  if(datesChanged){
    $('pick').outerHTML=pickupPicker();
    $('limit').innerHTML=pickupNotice(draft);
  }
  const v={lines:selection()};
  $('summary').innerHTML=summary(v);
  if(menuChanged||textChanged||photosChanged||datesChanged){
    $('choices').innerHTML=menu.html;
    $('mini').innerHTML=miniCart(v);
    prepareChoices();
    if(menuChanged)toast('商品情報が更新されました。ご注文内容と金額をお確かめください。');
  }
}
// 店舗用の記録と表示を分け、過去の予約もお客様向けの言葉で案内する。
function guestStatus(o){
  if(o.closed)return ({'取消済み':'お取り消し済み','引渡済み':'お渡し済み','見送り':'ご予約を承れませんでした','再販売へ移行':'キャンセル扱い'})[o.closed]||label(o);
  return o.request?(o.live?'変更内容を確認中':'お申し込みを確認中'):'ご予約確定';
}
function historyPage(){
  const mine=(remote?[...db.orders]:view(db,guest)).reverse();
  return guestHeading('ご予約一覧','<p>お受け取りの際は、店頭で予約番号とお名前をお知らせください。</p>')+
    `<section class="history">${mine.map(o=>record(o)).join('')||'<p>現在、ご予約はございません。</p>'}${button('new','新たに予約する','primary')}${privacyDetails()}</section>`;
}
function prepareChoices(){
  fitCurations?.disconnect();
  if(fitCurations)document.querySelectorAll('.curation span').forEach(body=>{
    const toggle=body.nextElementSibling;
    body.classList.add('clipped');
    fitCurations.observe(body);
    toggle.addEventListener('click',()=>{
      const clipped=body.classList.toggle('clipped');
      toggle.setAttribute('aria-expanded',String(!clipped));
      toggle.textContent=clipped?'続きを読む':'閉じる';
      if(clipped)toggle.hidden=body.scrollHeight<=body.clientHeight+1;
    });
  });
  document.querySelectorAll('[data-sku]').forEach(el=>{
    const t=el.getAttribute('aria-label');
    el.previousElementSibling.setAttribute('aria-label',t+'を減らす');
    el.nextElementSibling.setAttribute('aria-label',t+'を増やす');
  });
}
// キーボード入力中は空欄やカーソルを保持する。＋と−のときだけ入力欄へ値を書き戻す。
function updateQty(el,n,writeValue=false){
  draft.qty[el.dataset.sku]=n;
  if(writeValue)el.value=n;
  el.setCustomValidity('');
  const v={lines:selection()};
  el.previousElementSibling.disabled=!n;
  el.parentElement.classList.toggle('filled',!!n);
  $('summary').innerHTML=summary(v);
  $('mini').innerHTML=miniCart(v);
}
function guestAction(op,id){
  if(op==='zoomPhoto')return zoomPhoto(id);
  if(op==='jump'){$('receipt').scrollIntoView({block:'start'});return}
  if(op==='plus'||op==='minus'){
    const el=document.querySelector('[data-sku="'+id+'"]');
    updateQty(el,Math.max(0,(draft.qty[id]||0)+(op==='plus'?1:-1)),true);
    return;
  }
  if(op==='new'||op==='discard'){fresh();page=op==='new'?'shop':'mine';render(true);void remote?.sync();return}
  const o=db.orders.find(x=>x.id===id);
  if(!o)return;
  if(op==='again'||op==='edit'){
    const v=o.request||o.live||o.archive;
    fresh(v,op==='edit'?o:null);
    if(op==='again'){
      draft.day=open(v.day,now)&&!closedOn(db,v.day)?v.day:firstAvailable(db,now);
      draft.note='';
      toast('現在の価格と販売期間をご確認のうえ、お申し込みください。');
    }
    if(selection().length!==v.lines.length)toast('ご用意できないお菓子がございます。ご予約内容を改めてご確認ください。');
    page='shop';render(true);void remote?.sync();return;
  }
  const cmd={op,id,rev:o.rev};
  if(op==='withdraw')return confirmCommand(cmd,'変更の取り下げ','<p>当初のご予約は、以下の内容で引き続き承ります。</p>'+details(o.live),'変更の申し込みのみ取り下げる');
  if(op==='cancel')return confirmCommand(cmd,'ご予約の取り消し　'+id,details(o.live||o.request)+`<p>こちらのご予約を取り消してもよろしいですか。${o.live&&o.request?'変更のお申し込みもあわせて取り消されます。':''}</p>`,'予約を取り消す');
}
document.addEventListener('input',e=>{
  const t=e.target;
  if(t.dataset.sku){
    const n=Number(t.value);
    if(!Number.isSafeInteger(n)||n<0){t.setCustomValidity('個数は0以上の整数でご入力ください。');return;}
    updateQty(t,n);
  }
  if(t.id==='alias'||t.id==='phone'||t.id==='note')draft[t.id]=t.value;
  if(t.id==='when'){draft.time=t.value;$('limit').innerHTML=pickupNotice(draft);}
});
document.addEventListener('change',e=>{
  const t=e.target;
  if(t.id==='pick'&&valid(t.value)){
    draft.day=t.value;
    for(const p of db.menu)if(!sells(p,draft.day)&&draft.qty[p.sku]){delete draft.qty[p.sku];toast('ご指定の日にご用意できないお菓子を、ご予約内容から外しました。');}
    render();
  }
});
document.addEventListener('submit',e=>{
  if(e.target.id!=='cart')return;
  if(db.accepting===false){toast('ただいま受付を休止しております。');return}
  try{
    try{phoneNumber($('phone').value,db.testPhone)}
    catch(error){$('phone').setCustomValidity(error.message);$('phone').reportValidity();return}
    const data=quote(db,{...draft,phone:$('phone').value,day:$('pick').value,time:$('when').value,lines:selection()},now);
    const old=editing&&db.orders.find(x=>x.id===editing.id);
    const cutoff=old?[deadline(old),end(data.day)].sort()[0]:end(data.day);
    const terms='<small>変更・取り消しは'+dateText(cutoff.slice(0,10))+' '+cutoffTime+'まで承ります。焼き菓子はチェックイン割引の対象外です。</small>';
    confirmCommand({op:editing?'modify':'apply',...editing,data,key:sendKey},editing?'変更内容のご確認':'ご予約内容の確認',
      details(data,true)+pickupNotice(data)+terms+(remote?privacyDetails():'<small>試作版のため、実際のご予約は承っておりません。</small>'),
      editing?'変更を申し込む':'予約を申し込む');
  }catch(err){toast(err.message)}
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
