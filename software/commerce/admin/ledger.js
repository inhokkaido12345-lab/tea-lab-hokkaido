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
    for(const [name,value] of Object.entries({nonce,responseKey,role,proof,command:JSON.stringify(command)})){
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

'use strict';
// 日付はすべて日本時間の壁時計を YYYY-MM-DDTHH:mm で渡す。
// UTCで暦だけを計算すると、端末のタイムゾーンに左右されない。
const shop = 'susukino-demo';
const guest = { id:'sample', shop, friend:true };
const manager = { id:'chef', shop, active:true, commerce:true };
const iso = d => d.toISOString().slice(0,10);
const shift = (day,n) => iso(new Date(Date.parse(day+'T00:00Z')+86400000*n));
const end = day => shift(day,-3)+'T18:00';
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
// 管理では試験時計の日付、注文では希望受取日を渡す。開始・終了の当日も販売期間に含む。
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
function name(s,n,required=true){
  ensure(typeof s==='string' && s.trim().length<=n && (!required||s.trim()),'ご入力の内容と文字数をお確かめください。');
  return s.trim();
}
function initial(){
  const menu=[
    ['t1','エッグタルト','プレーン',380],['t2','エッグタルト','ほうじ茶',430],
    ['s1','スコーン','紅茶',350],['s2','スコーン','発酵バター',320],
    ['s3','スコーン','クランベリー',400,'2026-12-18','2026-12-25']
  ].map(([sku,item,flavor,price,from='',to=''])=>({sku,item,flavor,price,on:true,from,to}));
  return {shop,menu,orders:[],serial:11,seq:0,events:[],receipts:[]};
}
function quote(db,r,now){
  ensure(open(r.day,now),'ご予約は、お受け取り日の1か月前から3日前の18時まで承ります。');
  ensure(typeof r.time==='string'&&/^(1[1-9]:[0-5]\d|20:00)$/.test(r.time),'お受け取りの時刻は11:00〜20:00の間でお選びください。');
  ensure(Array.isArray(r.lines)&&r.lines.length,'ご希望のお菓子をお選びください。');
  const seen=new Set();
  const lines=r.lines.map(({sku,price,qty})=>{
    const p=db.menu.find(x=>x.sku===sku);
    ensure(p&&sells(p,r.day)&&!seen.has(sku),'ご指定の日にご用意できない商品、または重複した商品がございます。内容をお確かめください。');
    ensure(price===p.price,'価格が変更されました。恐れ入りますが、もう一度お選びください。');
    ensure(Number.isSafeInteger(qty)&&qty>0,'個数は1以上の整数でご入力ください。');
    seen.add(sku);
    return {sku,qty,price,item:p.item,flavor:p.flavor};
  });
  ensure(Number.isSafeInteger(amount({lines})),'合計金額を計算できませんでした。ご希望の個数をお確かめください。');
  return {day:r.day,time:r.time,alias:name(r.alias,24),note:name(r.note??'',160,false),lines};
}
function staff(a,db){
  return !!a?.id && a.active===true && a.commerce===true && a.shop===db.shop;
}
// 商品名で味をまとめる。紐付ける品番は削除後も使い回さず、過去の注文を保持する。
const catalogOps=['product','addItem','addFlavor','removeItem','removeFlavor','restore'];
function updateMenu(db,c){
  ensure(c.version===db.seq,'商品情報が更新されました。商品一覧を開き直してください。');
  const target=db.menu.find(p=>p.sku===c.sku);
  if(c.op!=='addItem')ensure(target,'該当する商品をご確認ください。');
  if(c.op==='restore'){
    ensure(target.removed,'こちらの商品はすでに復元されています。');
    target.removed=false;
    return target.sku;
  }
  if(target)ensure(!target.removed,'こちらの商品はすでに削除されています。');
  if(c.op==='removeItem'||c.op==='removeFlavor'){
    for(const p of db.menu){
      if(c.op==='removeItem'?p.item===target.item:p===target)p.removed=true;
    }
    return target.sku;
  }
  ensure(Number.isSafeInteger(c.price)&&c.price>0&&typeof c.on==='boolean','価格と販売状態をご確認ください。');
  ensure([c.from,c.to].every(x=>x===''||valid(x))&&(!c.from||!c.to||c.from<=c.to),'販売期間の開始日と終了日をご確認ください。');
  const terms={price:c.price,on:c.on,from:c.from,to:c.to};
  if(c.op==='product'){
    Object.assign(target,terms);
    return target.sku;
  }
  const item=c.op==='addFlavor'?target.item:name(c.item,30).normalize('NFC');
  const flavor=name(c.flavor??'',24,false).normalize('NFC')||'プレーン';
  const same=db.menu.filter(p=>p.item===item);
  ensure(c.op!=='addItem'||!same.some(p=>!p.removed),'同じ商品が登録されています。「味を追加」をご利用ください。');
  const duplicate=same.find(p=>p.flavor===flavor);
  ensure(!duplicate,duplicate?.removed?'「削除済み」の一覧から復元できます。':'こちらの味はすでに登録済みです。');
  const sku='p'+(db.seq+1);
  db.menu.push({sku,item,flavor,...terms});
  return sku;
}
// 本番の本人情報と時計は必ずサーバーで取得する。デモの切替ボタンには認証能力がない。
function view(db,a){
  ensure(a?.id && a.shop===db.shop,'店舗情報を確認できませんでした。');
  if(staff(a,db))return structuredClone(db.orders);
  return db.orders.filter(o=>o.owner===a.id).map(({owner,reason,...rest})=>structuredClone({...rest,declined:!!reason}));
}
function change(source,a,c,now){
  ensure(a?.id && a.shop===source.shop,'対象の店舗が異なります。店舗名をご確認ください。');
  ensure(typeof now==='string' && valid(now.slice(0,10)) && /^.{10}T([01]\d|2[0-3]):[0-5]\d$/.test(now),'日時をお確かめください。');
  ensure(typeof c.key==='string'&&c.key.length>0&&c.key.length<=100,'操作IDを確認できませんでした。もう一度お試しください。');
  const admin=['approve','reject','handoff','release',...catalogOps].includes(c.op);
  if(admin)ensure(staff(a,source),'店舗の管理権限をご確認ください。');
  else ensure(['apply','modify','cancel','withdraw'].includes(c.op),'この操作は現在ご利用いただけません。');
  const body=JSON.stringify(c);
  const prev=source.receipts.find(x=>x.key===c.key&&x.by===a.id);
  if(prev){
    ensure(prev.body===body,'同じ操作IDで異なる内容を受け取りました。最新の情報をご確認ください。');
    return {db:source,result:prev.result};
  }
  // 失敗時に途中の変更を残さない。新しい状態は検証を通過した後だけ保存する。
  const db=structuredClone(source);
  let o,reason='',productId;
  if(catalogOps.includes(c.op)){
    productId=updateMenu(db,c);
  }else if(c.op==='apply'){
    ensure(a.friend===true,'ご予約の際は、当店の公式LINEを友だちに追加してください。');
    o={id:String(++db.serial).padStart(3,'0'),owner:a.id,rev:0,request:quote(db,c.data,now),live:null,closed:'',reason:''};
    db.orders.push(o);
  }else{
    o=db.orders.find(x=>x.id===c.id);
    ensure(o&&(admin||a.id===o.owner),'ご予約を確認できませんでした。ご予約一覧をお確かめください。');
    ensure(!o.closed&&o.rev===c.rev,'ご予約内容が更新されました。最新の内容をお確かめください。');
    if(c.op==='withdraw'){
      ensure(o.live&&o.request&&now<deadline(o),'変更のお申し込みを取り下げることができませんでした。ご予約一覧をご確認ください。');
      o.request=null;
    }else if(c.op==='modify'||c.op==='cancel'){
      ensure(now<deadline(o),'恐れ入りますが、変更・取り消しの受付期限を過ぎております。');
      if(c.op==='modify'){
        ensure(a.friend===true,'ご変更の際は、当店の公式LINEを友だちに追加してください。');
        o.request=quote(db,c.data,now);
        o.reason='';
      }else{
        o.archive=o.live||o.request;
        o.closed='取消済み';o.request=null;o.live=null;
      }
    }else if(c.op==='approve'||c.op==='reject'){
      ensure(o.request,'回答をお待ちのお申し込みはございません。');
      if(c.op==='approve'){
        ensure(now<answerBy(o),'承認期限を過ぎております。お客様へご連絡をお願いいたします。');
        o.live={...o.request,version:o.rev+1};
      }else{
        o.reason=reason=name(c.reason,100);
        if(!o.live){o.closed='見送り';o.archive=o.request;}
      }
      o.request=null;
    }else{
      ensure(o.live&&!o.request,'先に未回答のお申し込みをご確認ください。');
      if(c.op==='handoff'){
        ensure(now.slice(0,10)===o.live.day,'お渡しの確認は、ご予約の当日にお願いいたします。');
        ensure(c.alias?.trim()===o.live.alias&&c.number===o.id,'予約番号とお名前が一致しません。もう一度お確かめください。');
        o.closed='引渡済み';
      }else{
        ensure(late(o.live,now)&&c.checked===true,'お取り置き期限と、お客様からのご連絡の有無をご確認ください。');
        o.closed='再販売へ移行';
      }
    }
  }
  if(o)o.rev++;
  const result={seq:++db.seq,id:o?.id??productId,rev:o?.rev??db.seq};
  db.events.push({...result,by:a.id,at:now,op:c.op,reason});
  db.receipts.push({key:c.key,by:a.id,body,result});
  return {db,result};
}
// 印刷・カレンダー・照合で同じ集計を使う。受取日をまたぐ変更は新しい確定版だけが残る。
function sheet(orders,day){
  const tickets=orders.filter(o=>o.live?.day===day).sort((a,b)=>a.live.time.localeCompare(b.live.time));
  const rows=new Map();
  for(const t of tickets)for(const l of t.live.lines){
    // 合計だけでは袋詰めの内訳が消えるため、同じ走査で予約番号と個数を対にして残す。
    if(!rows.has(l.sku))rows.set(l.sku,{...l,qty:0,allocations:[]});
    const row=rows.get(l.sku);row.qty+=l.qty;row.allocations.push({id:t.id,qty:l.qty});
  }
  return {tickets,rows:[...rows.values()],total:tickets.reduce((s,t)=>s+count(t.live),0),
    held:tickets.reduce((s,t)=>s+(inStock(t)?count(t.live):0),0),
    pending:orders.filter(o=>o.request?.day===day),
    moving:orders.filter(o=>o.request&&o.live?.day===day&&o.request.day!==day)};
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
const trial='2026-12-14T12:00';
function examples(){
  let db=initial();
  for(const [i,alias,time,q,day] of [[1,'ミナ','15:17',[2,1],24],[2,'ユウ','17:05',[1,2],24],[3,'アキ','13:00',[2,2],25],[4,'サト','14:10',[3,1],20]]){
    const actor={...guest,id:i===1?guest.id:'test'+i};
    const data={alias,time,day:'2026-12-'+day,note:i===1?'受取時にミルクティーを相談したいです。':'',
      lines:[0,2].map((n,j)=>({sku:db.menu[n].sku,price:db.menu[n].price,qty:q[j]}))};
    const out=change(db,actor,{key:'seed'+i,op:'apply',data},trial);
    db=out.db;
    if(i!==3)db=change(db,manager,{...out.result,key:'accept'+i,op:'approve'},trial).db;
  }
  return db;
}

// 接続版だけに読み込む。LIFFの証明は送信の都度取得し、URL・保存データへ書き込まない。
const commerceConnection=(()=>{
  const staffPage=document.documentElement.dataset.role==='store';
  const gas=document.documentElement.dataset.gas;
  const entry='/software/commerce/admin/',callback='/software/worktime/commerce/';
  const intentKey='tlh-commerce.login';
  // SDKから応答がない場合も「確認中」のままにせず、入口で再試行できるようにする。
  async function initializeLine(){
    let timer;
    try{
      await Promise.race([liff.init({liffId:document.documentElement.dataset.liff}),
        new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error()),20000)})]);
    }finally{clearTimeout(timer)}
  }
  // 在庫と同じ従業員用LIFFの配下で本人確認し、このタブ内で台帳を起動する。
  // sessionStorageはタブごと。行き帰りを照合する乱数と時刻だけを残し、証明や注文は書かない。
  async function staffLogin(){
    if(window!==window.top||location.origin!=='https://tealabhokkaido.com')throw Error();
    if([entry,entry+'index.html'].includes(location.pathname)){
      mainView.innerHTML='<main class="wrap stack hero"><h1>The TEA　予約台帳</h1><button type="button">TLH Accountでログイン</button></main>';
      const button=mainView.querySelector('button');
      if(rehearsal)addConnectionCheck();
      button.onclick=()=>{
        button.disabled=true;
        try{
          const id=crypto.randomUUID();
          sessionStorage.setItem(intentKey,JSON.stringify({id,at:Date.now()}));
          location.replace(callback+'?request='+id);
        }catch{halt('このタブでログインを開始できませんでした。ブラウザの保存設定をご確認ください。')}
      };
      return false;
    }
    if(location.pathname!==callback)throw Error();
    const intent=JSON.parse(sessionStorage.getItem(intentKey));
    const params=new URLSearchParams(location.search);
    if(!intent?.id||params.getAll('request').length!==1||intent.id!==params.get('request')||
      !Number.isSafeInteger(intent.at)||intent.at>Date.now()||Date.now()-intent.at>=600000||params.has('error'))throw Error();
    await initializeLine();
    // 店舗PCで直前の利用者の証明をそのまま採用しない。LINE内の自動認証は維持する。
    const cached=liff.isLoggedIn(),external=!liff.isInClient();
    if(!cached||(!intent.sent&&external)){
      // 認証を拒否・中断したときに再転送を繰り返さない。
      if(intent.sent||!external)throw Error();
      sessionStorage.setItem(intentKey,JSON.stringify({...intent,sent:true}));
      if(cached)liff.logout();
      liff.login({redirectUri:location.origin+callback+'?request='+encodeURIComponent(intent.id)});
      return false;
    }
    sessionStorage.removeItem(intentKey);
    history.replaceState(null,'',entry);
    mainView.querySelector('p').textContent='TLH Accountの所属と予約管理権限を確認しております。';
    return true;
  }
  let stopped=false;
  // 試験中、本人確認の前に配信先の取り違えを切り分ける。証明も注文も送らず、
  // 正しい署名の「認証が必要」だけを正常と扱う。ログイン成功や台帳読取とは区別する。
  function addConnectionCheck(){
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
  function halt(message){
    stopped=true;
    modal.close();modal.replaceChildren();$('paper').replaceChildren();$('toast').hidden=true;
    db=null;command=null;draft=null;
    mainView.innerHTML='<main class="wrap stack hero"><h1>The TEA</h1><p role="alert"></p><button type="button">再読み込み</button></main>';
    mainView.querySelector('p').textContent=message;
    mainView.querySelector('button').onclick=()=>staffPage&&gas?location.replace(entry):location.reload();
  }
  async function request(command,version=generation){
    if(stopped)throw Error('再読み込みをお願いいたします。');
    const proof=staffPage?liff.getIDToken():liff.getAccessToken();
    if(!proof){halt('LINEでの本人確認が必要です。');throw Error('本人確認が必要です。')}
    let response;
    try{
      response=gas?await commercePost(gas,staffPage?'store':'customer',proof,command):await fetch(staffPage?'/api/store':'/api/customer',{
        method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+proof},
        body:JSON.stringify({command}),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(30000)
      });
    }catch{
      throw Error('通信を確認できませんでした。内容を変えずにもう一度お試しください。');
    }
    if(version!==generation)return; // より新しい書込・印刷で不要になった読取
    if(response.status===409)throw Error((await response.json()).message);
    if(!response.ok){
      const message=response.status===403?'この店舗のご利用権限を確認できませんでした。':
        response.status===401?'LINEでの本人確認をやり直してください。':
        '接続を確認できませんでした。操作の前にご予約一覧をご確認ください。';
      halt(message);throw Error(message);
    }
    const out=await response.json();
    if(stopped)throw Error('再読み込みをお願いいたします。');
    return out;
  }
  // 画面の切替は直前の認可済み応答で行う。書込・印刷は毎回サーバーへ問い合わせる。
  let generation=0,lastRead=0,refreshing=false,failed=false;
  function status(){
    const label=$('ledger-status');
    if(label&&db){
      label.setAttribute('aria-busy',String(refreshing));
      label.textContent=(refreshing?'更新中　':failed?'更新失敗　':'')+'最終確認 '+now.replace('T',' ');
    }
    const guestSync=$('guest-sync');
    if(guestSync&&db){
      guestSync.hidden=page==='shop'&&db.friend&&!refreshing&&!failed;
      guestSync.disabled=refreshing;
      guestSync.setAttribute('aria-busy',String(refreshing));
      guestSync.textContent=refreshing?'更新中':failed?'再度更新する':'更新する';
    }
  }
  function accept(out){
    db=out.db;now=db.now;lastRead=Date.now();failed=false;
    return out;
  }
  async function call(command=null){
    // 承認前から飛んでいた読取が後着しても、承認後の台帳に上書きさせない。
    generation++;refreshing=false;status();
    return accept(await request(command));
  }
  async function sync(force=false){
    if(!db||stopped||busy||refreshing||(!force&&Date.now()-lastRead<30000))return;
    const version=generation;
    refreshing=true;status();
    try{
      const out=await request(null,version);
      if(version!==generation||stopped)return;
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
    try{
      if(staffPage&&gas){
        if(!await staffLogin())return;
      }else{
        await initializeLine();
        if(!liff.isLoggedIn()){liff.login({redirectUri:location.origin+location.pathname});return}
      }
      if(!staffPage)$('starting').textContent='お菓子とご予約を確認しております。';
      await call();
      page=staffPage?'admin':'shop';
      day=staffPage?now.slice(0,10):earliestPickup(now);
      month=day.slice(0,7);
      fresh();render();
    }catch(e){
      if(!stopped)halt(staffPage?'台帳を開けませんでした。再読み込みしてログインをお試しください。':'接続を確認できませんでした。LINEから改めてお開きください。');
    }
  }
  // 戻る操作で以前の台帳が復元されないようにする。
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
  window.addEventListener('focus',()=>{if(!modal.open)void sync()});
  return {staffPage,call,start,sync,status};
})();

// 単体試作と接続版で同じ画面を使う。接続時の本人・時刻・注文は必ずサーバーの回答を使う。
const remote=typeof commerceConnection==='undefined'?null:commerceConnection;
const rehearsal=!!remote&&!!document.getElementById('test-status');
const $=id=>document.getElementById(id), mainView=$('screen'), modal=$('modal');
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const yen=x=>'¥'+x.toLocaleString('ja-JP');
const dateText=d=>d.slice(0,4)+'年'+Number(d.slice(5,7))+'月'+Number(d.slice(-2))+'日（'+'日月火水木金土'[new Date(d+'T00:00Z').getUTCDay()]+'）';
const key='tlh-commerce.trial.v1';
let db=remote?null:examples(),now=remote?null:trial,page='shop',tab='day',day='2026-12-24',month=day.slice(0,7),draft,editing,sendKey,notice;
let persist=true;
if(!remote)try{
  const saved=JSON.parse(localStorage.getItem(key));
  if(saved){db=saved.db;now=saved.now;day=saved.day;month=day.slice(0,7);}
}catch{persist=false}
function save(){
  if(remote)return;
  try{localStorage.setItem(key,JSON.stringify({db,now,day}));}
  catch{persist=false}
}
function toast(msg){
  clearTimeout(notice);$('toast').textContent=msg;$('toast').hidden=false;
  notice=setTimeout(()=>$('toast').hidden=true,4200);
}
function fresh(v=null,order=null){
  editing=order?{id:order.id,rev:order.rev}:null;
  sendKey=crypto.randomUUID();
  draft={day:v?.day??(open(day,now)?day:shift(now.slice(0,10),4)),time:v?.time??'15:00',alias:v?.alias??'',note:v?.note??'',qty:{}};
  if(v)for(const l of v.lines)draft.qty[l.sku]=l.qty;
}
if(!remote)fresh();
function button(action,text,cls='',id='',disabled=false){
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
function details(v){
  return `<h3>${dateText(v.day)}　${v.time}</h3><p>お名前　${esc(v.alias)} 様</p>${lines(v)}${v.note?`<p>ご要望　${esc(v.note)}</p>`:''}`;
}
function selection(){
  return db.menu.filter(p=>draft.qty[p.sku]>0&&sells(p,draft.day)).map(p=>({...p,qty:draft.qty[p.sku]}));
}
function summary(){
  const v={lines:selection()};
  return (v.lines.length?lines(v):'<p class="small">「＋」でご希望の個数をお選びください。</p>')+
    (!open(draft.day,now)?'<div class="warning">ご指定の日は、ご予約の受付期間外です。</div>':'');
}
function miniCart(){
  const v={lines:selection()};
  return v.lines.length?button('jump',count(v)+'個　'+yen(amount(v))+'　　お名前の入力へ　↓','primary full'):'';
}
// 受付開始は受取日側から逆算する。1月と2月の月末などで単純な30日加算と結果が違う。
function earliestPickup(at){
  return shift(at.slice(0,10),at.slice(11,16)<'18:00'?3:4);
}
function range(){
  const min=earliestPickup(now);
  let max=min;
  while(open(shift(max,1),now))max=shift(max,1);
  return `min="${min}" max="${max}"`;
}
// 時刻が未入力の間は警告を出さず、入力後は選んだ分まで反映する。
function pickupNotice(v,existing=false){
  if(!valid(v.day)||! /^(1[1-9]:[0-5]\d|20:00)$/.test(v.time))return '';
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
function shopPage(){
  const available=db.menu.filter(p=>sells(p,draft.day));
  const items=[...new Set(available.map(p=>p.item))];
  return `${guestHeading(editing?'ご予約の変更':'焼き菓子のご予約')}
  <p id="friend-warning" class="warning" ${remote&&!db.friend?'':'hidden'}>ご予約の際は、当店の公式LINEを友だちに追加し、画面を更新してください。</p>
  <form id="cart" class="layout"><section><div class="pickup">
  <label>お受け取り日<input type="date" name="day" id="pick" ${range()} required value="${draft.day}"></label>
  <label>ご来店予定時刻<input type="time" name="time" id="when" step="60" min="11:00" max="20:00" aria-describedby="limit" value="${draft.time}" required></label></div>
  <small>お受け取り時間　11:00〜20:00</small><div id="limit" aria-live="polite">${pickupNotice(draft)}</div>
  <div id="choices">${items.map(title=>`<div class="category"><h2>${esc(title)}</h2>
    ${available.filter(p=>p.item===title).map(p=>`<div class="choice"><div><strong>${esc(p.flavor)}</strong>${p.from||p.to?'<br><small class="warning">期間限定</small>':''}</div><span class="price">${yen(p.price)}</span>
    <div class="step ${draft.qty[p.sku]?'filled':''}">${button('minus','−','',p.sku,!draft.qty[p.sku])}<input type="number" min="0" step="1" inputmode="numeric" aria-label="${esc(title)} ${esc(p.flavor)}の数量" data-sku="${p.sku}" value="${draft.qty[p.sku]||0}">${button('plus','＋','',p.sku)}</div></div>`).join('')}</div>`).join('')||'<p class="category">あいにく、ご指定の日にご用意できるお菓子はございません。</p>'}
  </div><details><summary>原材料・アレルゲン・消費期限</summary><p>商品の詳しい情報は、ただいま準備中です。</p></details>
  <div id="mini">${miniCart()}</div></section><aside class="plate stack sticky" id="receipt"><h2>ご予約内容</h2><div id="summary">${summary()}</div>
  <label>お名前<input id="alias" maxlength="24" required placeholder="ニックネームでも承ります" value="${esc(draft.alias)}" autocomplete="off"></label>
  <div><label for="note">ご要望（任意）</label>
  <textarea id="note" aria-describedby="noteHelp" rows="2" maxlength="160" placeholder="お飲み物のご希望など">${esc(draft.note)}</textarea>
  <small id="noteHelp">お飲み物の代金は別途頂戴いたします。</small></div>
  <button class="primary full" id="review" ${available.length&&(!remote||db.friend)?'':'disabled'}>ご予約内容を確認する</button>
  ${editing?button('discard','変更せずに戻る','link'):''}<small>ご予約は当店の承認後に確定いたします。<br>お支払いは店頭でお願いいたします。</small></aside></form>`;
}
// 通信の完了時にフォーム全体を描き直すと、かな漢字変換や日付選択が中断する。
// 日付の範囲・価格・友だち状態に変化がある時だけ、該当する部分を差し替える。
function refreshCart(previous){
  const menuChanged=JSON.stringify(previous.menu)!==JSON.stringify(db.menu);
  if(!menuChanged&&previous.friend===db.friend&&earliestPickup(previous.now)===earliestPickup(now)
    &&previous.now.slice(0,10)===now.slice(0,10))return;
  const next=document.createElement('template');
  next.innerHTML=shopPage();
  const from=id=>next.content.getElementById(id);
  $('friend-warning').hidden=db.friend;
  $('review').disabled=from('review').disabled;
  $('pick').min=from('pick').min;$('pick').max=from('pick').max;
  $('summary').replaceChildren(...from('summary').childNodes);
  if(menuChanged){
    $('choices').replaceWith(from('choices'));
    $('mini').replaceWith(from('mini'));
    labelQuantities();
    toast('商品情報が更新されました。ご注文内容と金額をお確かめください。');
  }
}
// 店舗用の記録と表示を分け、過去の予約もお客様向けの言葉で案内する。
function guestStatus(o){
  if(o.closed)return ({'取消済み':'お取り消し済み','引渡済み':'お渡し済み','見送り':'ご予約を承れませんでした','再販売へ移行':'キャンセル扱い'})[o.closed]||label(o);
  return o.request?(o.live?'変更内容を確認中':'お申し込みを確認中'):'ご予約確定';
}
function record(o,admin=false){
  const v=o.live||o.request||o.archive,expired=o.request&&now>=answerBy(o);
  let acts='';
  if(admin&&o.request){
    const s=sheet(db.orders,o.request.day),next=s.total+count(o.request)-(o.live?.day===o.request.day?count(o.live):0);
    acts=`<p class="small">受取ご希望日の製造数　現在 ${s.total}個　承認後 ${next}個　　回答期限 ${answerBy(o).replace('T',' ')}</p>
    ${expired?'<p class="warning">回答期限を過ぎております。お客様へご連絡をお願いいたします。</p>':''}<div class="actions">${button('approve','承認する','primary',o.id,expired)}${button('reject','見送る','',o.id)}</div>`;
  }else if(admin&&inStock(o)){
    acts=`<p class="small">お取り置き期限　${pickupLimit(v).slice(11)}</p><div class="actions">${button('handoff','お渡しの確認','',o.id,now.slice(0,10)!==v.day)}${button('release','店頭販売へ','danger',o.id,!late(v,now))}</div>`;
  }else if(!admin&&v){
    acts=`<div class="actions">${!o.closed&&now<deadline(o)?button('edit','ご予約の変更','',o.id)+button('cancel','ご予約の取り消し','danger link',o.id):''}${button('again','同じお菓子を選ぶ','link',o.id)}</div>`;
  }
  return `<article class="record"><div class="between"><h3>予約番号　${o.id}${admin?'　<small>第'+o.rev+'版</small>':''}</h3><span class="tag ${o.closed?'done':o.request?'wait':''}">${admin?label(o):guestStatus(o)}</span></div>
  ${!admin&&o.closed==='見送り'?'<p>申し訳ございません。今回はご希望に沿うことができませんでした。</p>':''}
  ${!admin&&o.closed==='再販売へ移行'?'<p>お取り置きの期限を過ぎましたので、ご予約をキャンセル扱いとさせていただきました。<br>ご用意した商品は、店頭での販売に切り替えました。</p>':''}
  ${o.live?details(o.live):''}${!admin&&inStock(o)?pickupNotice(o.live,true):''}
  ${o.archive?`<p>${dateText(o.archive.day)}　${o.archive.time}　${esc(o.archive.alias)} 様</p>${lines(o.archive,false)}`:''}
  ${!admin&&o.live&&o.request&&now<deadline(o)?button('withdraw','変更のみ取り下げる','link',o.id):''}
  ${o.request?`<div class="proposal"><b>${o.live?(admin?'変更のご希望':'変更のお申し込み'):(admin?'お申し込み内容':'ご予約のお申し込み')}</b>${admin?'':`<p>${o.live?'変更が確定するまでは、当初のご予約が有効です。':'当店にて内容を確認しております。ご予約はまだ確定しておりません。'}</p>`}${details(o.request)}${admin?'':pickupNotice(o.request,true)}</div>`:''}
  ${o.reason&&admin?'<p>見送り理由　'+esc(o.reason)+'</p>':''}
  ${!admin&&o.live&&o.declined?'<p class="warning">申し訳ございません。今回は変更を承れませんでした。当初のご予約はそのまま有効です。</p>':''}
  ${acts}</article>`;
}
function historyPage(){
  const mine=(remote?[...db.orders]:view(db,guest)).reverse();
  return guestHeading('ご予約一覧','<p>お受け取りの際は、店頭で予約番号とお名前をお知らせください。</p>')+
    `<section class="history">${mine.map(o=>record(o)).join('')||'<p>現在、ご予約はございません。</p>'}${button('new','新たに予約する','primary')}</section>`;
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
  <div class="actions">${button('print','製造指示書を印刷','primary','make',!s.total)}${button('print','受渡伝票を印刷','','ticket',!s.total)}</div>
  </aside>`;
}
function calendar(){
  const start=month+'-01',last=shift(start,32).slice(0,7)+'-01';
  // 日別の明細表を毎月31回作らず、カレンダーに必要な数字だけを1回で集計する。
  // 変更待ちは元の日にも表示する。同日内の変更は1件と数える。
  const days=new Map();
  function summary(d){
    if(!days.has(d))days.set(d,{total:0,pending:0});
    return days.get(d);
  }
  for(const {live,request} of db.orders){
    if(live)summary(live.day).total+=count(live);
    if(request){
      summary(request.day).pending++;
      if(live&&live.day!==request.day)summary(live.day).pending++;
    }
  }
  const blanks='<div></div>'.repeat(new Date(start+'T00:00Z').getUTCDay());
  let cells='';
  for(let d=start;d<last;d=shift(d,1)){
    const s=summary(d),pending=s.pending;
    cells+=button('pickDay',`<b>${Number(d.slice(-2))}</b>${s.total?'<small>'+s.total+'個</small>':''}${pending?'<span>待 '+pending+'</span>':''}`,d===day?'mark':'',d);
  }
  return `<div class="between"><div class="row">${button('month','前月','','-1')}<h3>${month.replace('-','年')}月</h3>${button('month','翌月','','1')}</div>
  <small>「個」は製造数、「待」は未回答の件数です。</small></div>
  <div class="grid">${[...'日月火水木金土'].map(w=>'<div>'+w+'</div>').join('')}${blanks+cells}</div>`;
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
          <div class="actions">${button('product','編集','',p.sku)}${all.length>1?button('removeFlavor','味を削除','danger link',p.sku):''}</div></div>`).join('')}
        </section>`;
    }).join('');
  }
  return `<section class="catalog stack">
    <div class="between"><h2>商品設定</h2>${button('addItem','＋ 商品を追加','primary')}</div>
    <small>${dateText(today)}時点の販売状況です。予約画面には、お受け取り日にご用意できる商品が表示されます。</small>
    ${groups(current)||(!ended.length?'<p>登録済みの商品はございません。「商品を追加」からご登録ください。</p>':'')}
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
    <div><input type="checkbox" id="on" ${settings.on?'checked':''}><label for="on" style="display:inline">新規予約を受け付ける</label></div>`,edit?'設定を保存':'追加する');
}
function records(list){
  return list.map(o=>record(o,true)).join('')||'<div class="box">該当するご予約はございません。</div>';
}
function dailyLedger(){
  const s=sheet(db.orders,day);
  const list=[...new Set([...s.pending,...s.tickets])];
  return `<div class="between dayTitle"><h2 aria-live="polite">${dateText(day)}の予約</h2>
    <label>受取日<input type="date" id="adminDay" value="${day}"></label></div>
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
function adminPage(){
  const waiting=db.orders.filter(o=>o.request).sort((a,b)=>answerBy(a).localeCompare(answerBy(b)));
  const panel=tab==='day'?`<section id="calendar" class="stack">${calendar()}</section><section id="daily">${dailyLedger()}</section>`:tab==='menu'?catalogPage():
  tab==='alerts'?`<h2>リマインド予定</h2><p>ご予約が確定したお客様への、受取前日と当日のご案内です。${remote?(db.notify?'':'現在、LINE通知は停止中です。'):'試作版では送信いたしません。'}</p>${table(['予定日','区分','番号','受取予定'],reminders(db.orders).filter(x=>x.day>=now.slice(0,10)).map(x=>[x.day,x.kind,x.id,x.pickup]))}${remote?deliveryList():''}<h2>操作履歴</h2>${table(['試験日時','対象','操作'],db.events.slice().reverse().map(e=>[e.at.replace('T',' '),e.id,({approve:'承認',apply:'申請',reject:'見送り',cancel:'取消',handoff:'引渡',release:'店頭販売へ切替',addItem:'商品追加',addFlavor:'味の追加',removeItem:'商品削除',removeFlavor:'味の削除',restore:'復元',product:'商品設定',modify:'変更申請',withdraw:'変更撤回'})[e.op]]))}`:
  records([...waiting,...db.orders.filter(o=>!o.request).reverse()]);
  return `<div class="hero"><div class="kicker">TLH COMMERCE　　SUSUKINO</div><h1>予約台帳</h1></div>
  <div class="tabs">${nav([['day','カレンダー'],['all','全予約'+(waiting.length?'（未回答 '+waiting.length+'）':'')],['menu','商品設定'],['alerts','通知予定・履歴']],tab,'tab')}</div>
  ${tab==='day'?panel:`<section class="stack catalog">${panel}</section>`}`;
}
function deliveryList(){
  const kind={eve:'前日',today:'当日',apply:'新規',modify:'変更',cancel:'取消',approve:'確定',declined:'変更見送り',reject:'見送り',withdraw:'変更撤回'};
  const states={pending:'送信待ち',expired:'期限経過',failed:'送信失敗'};
  return '<h2>LINE通知の確認</h2>'+table(['番号','宛先','内容','状況'],db.delivery.map(j=>[j.number,j.audience==='store'?'店舗':'お客様',kind[j.kind],states[j.state]]));
}
function render(top=false){
  $('paper').replaceChildren();
  const tools=remote?(remote.staffPage?'<b>TLH Account　店舗管理</b><span id="ledger-status" role="status"></span>'+button('refresh','台帳を更新'):''):`<b>試作版　送信は行いません</b>${page==='admin'?button('clock',now.replace('T',' '))+button('reset','初期化'):button('page','店舗管理','link','admin')}`;
  mainView.innerHTML=`${tools?'<div class="tools">'+tools+'</div>':''}
  <div class="wrap"><header class="bar"><div class="brand"><em>The</em> TEA<small>COCONO SUSUKINO</small></div>
  ${remote?.staffPage?'<small>TLH Commerce</small>':nav([['shop','ご予約'],['mine','ご予約一覧'],...(page==='admin'?[['admin','店舗管理']]:[])],page,'page')}</header>
  ${persist?'':'<p class="warning">この環境では内容を保存できません。画面を閉じると入力内容が消えますので、ご注意ください。</p>'}
  <main>${page==='shop'?shopPage():page==='mine'?historyPage():adminPage()}</main>
  <footer class="between"><small>The TEA　ココノススキノ店</small><small>TLH Commerce${remote?'':'　試作版　価格・営業時間は仮のものです'}</small></footer></div>`;
  labelQuantities();
  remote?.status();
  if(top)window.scrollTo(0,0);
}
function labelQuantities(){
  document.querySelectorAll('[data-sku]').forEach(el=>{
    const t=el.getAttribute('aria-label');
    el.previousElementSibling.setAttribute('aria-label',t+'を減らす');
    el.nextElementSibling.setAttribute('aria-label',t+'を増やす');
  });
}
function updateQty(sku,n){
  const el=document.querySelector('[data-sku="'+sku+'"]');
  draft.qty[sku]=n;
  el.value=n;el.setCustomValidity('');
  el.previousElementSibling.disabled=!n;
  el.parentElement.classList.toggle('filled',!!n);
  $('summary').innerHTML=summary();
  $('mini').innerHTML=miniCart();
}
function printDay(kind){
  const s=sheet(db.orders,day),make=kind==='make';
  $('paper').innerHTML=`<h1>The TEA　${make?'製造指示書':'受渡伝票'}</h1>
  <p>ココノススキノ店　${remote?'':'試作　'}${s.pending.length+s.moving.length?'暫定・未回答あり':''}　台帳第${db.seq}版　${remote?'出力日時':'試験時計'} ${now.replace('T',' ')}</p>
  <p>受取日　${dateText(day)}　　着手日　${dateText(shift(day,-2))}　　${s.tickets.length}件　${s.total}個</p>
  ${make?totals(s,true):s.tickets.map(o=>`<article><h2>${day}　${o.live.time}　No. ${o.id}　${esc(o.live.alias)} 様</h2>
  <p>予約第${o.rev}版　台帳第${db.seq}版　${o.closed?label(o):'□ ご予約の照合　　□ お会計　　□ お渡し'}</p>${lines(o.live)}
  <p>${o.live.note?'お客様のご要望　'+esc(o.live.note):''}</p></article>`).join('')}`;
  window.print();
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
  if(c.op==='reject')c.reason=$('reason').value;
  if(c.op==='handoff'){c.alias=$('checkName').value;c.number=$('number').value;}
  if(c.op==='release')c.checked=$('checked').checked;
  if(['product','addItem','addFlavor'].includes(c.op)){
    if(!$('prompt').reportValidity())return;
    Object.assign(c,{price:Number($('price').value),on:$('on').checked,from:$('from').value,to:$('to').value});
    if(c.op==='addItem')c.item=$('item').value;
    if(c.op!=='product')c.flavor=$('flavor').value;
  }
  const {db:next,result}=remote?await remote.call(c):change(db,page==='admin'?manager:guest,c,now);
  db=next;command=null;
  if(c.op==='apply'||c.op==='modify'){
    day=c.data.day;month=day.slice(0,7);page='mine';tab='day';fresh();
  }else if(c.op==='cancel'||catalogOps.includes(c.op)||editing?.id===c.id)fresh();
  else if(c.op==='approve'){
    day=db.orders.find(o=>o.id===c.id).live.day;month=day.slice(0,7);
  }
  save();modal.close();render(true);
  const messages={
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
  const o=db.orders.find(x=>x.id===id);
  if(op==='close'){modal.close();return}
  if(op==='execute')return execute();
  if(remote){
    if(['clear','reset','clock','setTime'].includes(op))return;
    if(op==='page'&&(remote.staffPage||!['shop','mine'].includes(id)))return;
    if(op==='refresh'){void remote.sync(true);return}
    if(op==='print'){
      const previous=db.seq;
      await remote.call();
      if(db.seq!==previous){render();toast('台帳が更新されました。内容をご確認のうえ、再度印刷してください。');return}
    }
  }
  if(op==='jump'){$('receipt').scrollIntoView({block:'start'});return}
  if(op==='plus'||op==='minus'){updateQty(id,Math.max(0,(draft.qty[id]||0)+(op==='plus'?1:-1)));return}
  if(op==='page'){page=id;render(true);void remote?.sync();return}
  if(op==='tab'){tab=id;render(true);void remote?.sync();return}
  if(op==='pickDay'){selectDay(id);void remote?.sync();return}
  if(op==='month'){
    const d=new Date(month+'-01T00:00Z');d.setUTCMonth(d.getUTCMonth()+Number(id));
    const m=d.toISOString().slice(0,7);
    if(m<'2000-01'||m>'2099-12')return;
    selectDay(m+'-01');void remote?.sync();return;
  }
  if(op==='new'||op==='discard'){fresh();page=op==='new'?'shop':'mine';render(true);void remote?.sync();return}
  if(op==='again'||op==='edit'){
    const v=o.request||o.live||o.archive;
    fresh(v,op==='edit'?o:null);
    if(op==='again'){
      draft.day=open(v.day,now)?v.day:shift(now.slice(0,10),4);
      draft.note='';
      toast('現在の価格と販売期間をご確認のうえ、お申し込みください。');
    }
    if(selection().length!==v.lines.length)toast('ご用意できないお菓子がございます。ご予約内容を改めてご確認ください。');
    page='shop';render(true);void remote?.sync();return;
  }
  if(op==='print'){printDay(id);return}
  if(op==='reset')return popup('試作を初期化','<p>このブラウザの試験予約と商品設定を削除し、初期の予約4件に戻してもよろしいですか。</p>','clear','初期化する');
  if(op==='clear'){db=examples();now=trial;day='2026-12-24';month='2026-12';tab='day';page='shop';fresh();save();modal.close();render(true);return}
  if(op==='clock')return popup('試験日時を変更',`<label>日本時間<input id="dateTime" type="datetime-local" min="2026-12-01T00:00" max="2027-02-28T23:59" value="${now}" required></label><p>12月24日15時17分に設定すると、予約番号012のお渡しをお試しいただけます。端末の時刻は変わりません。</p>`,'setTime','変更する');
  if(op==='setTime'){
    if(!$('dateTime').reportValidity())return;
    now=$('dateTime').value.slice(0,16);save();modal.close();render();return;
  }
  if(catalogOps.includes(op))return editMenu(op,id);
  const cmd={op,id,rev:o.rev};
  if(op==='withdraw')return confirmCommand(cmd,'変更の取り下げ','<p>当初のご予約は、以下の内容で引き続き承ります。</p>'+details(o.live),'変更の申し込みのみ取り下げる');
  if(op==='cancel')return confirmCommand(cmd,'ご予約の取り消し　'+id,details(o.live||o.request)+`<p>こちらのご予約を取り消してもよろしいですか。${o.live&&o.request?'変更のお申し込みもあわせて取り消されます。':''}</p>`,'予約を取り消す');
  if(op==='approve')return confirmCommand(cmd,'予約 '+id+' の承認',details(o.request)+'<p>仕込み日と保管場所をご確認ください。承認後、製造予定に反映されます。</p>','承認して確定');
  if(op==='reject')return confirmCommand(cmd,'申請の見送り',`<p>${o.live?'当初のご予約は引き続き有効です。':'こちらのお申し込みは製造予定に含まれません。'}</p><label>理由（店舗用）<input id="reason" maxlength="100" placeholder="例　保管場所の不足"></label>`,'見送りを確定');
  if(op==='handoff')return confirmCommand(cmd,'お渡しの確認','<label>お客様の予約番号<input id="number" inputmode="numeric"></label><label>お客様のお名前<input id="checkName"></label><p>お会計をお済ませのうえ、お渡しを記録してください。</p>','お渡しを記録する');
  if(op==='release')return confirmCommand(cmd,'店頭販売への切替',`<p>予約番号　${esc(o.id)}　お取り置き期限　${pickupLimit(o.live).slice(11)}</p>${lines(o.live,false)}<p>切り替え後は、こちらのご予約で商品をお渡しできなくなります。</p><label><input id="checked" type="checkbox">お客様からのご連絡の有無と、商品をまだお渡ししていないことを確認しました。</label>`,'店頭販売に切り替える');
}
// ブラウザの必須・範囲チェックにも、各欄に合う案内を添える。再入力時はエラーを解除する。
document.addEventListener('invalid',e=>{
  const t=e.target;
  const help={
    alias:'お受け取りの際のお名前をご入力ください。',
    pick:'受付期間内でお受け取り日をお選びください。',
    when:'ご来店予定時刻は11:00〜20:00の間でお選びください。',
    item:'商品名をご入力ください。',price:'単価は1円以上の整数でご入力ください。',
    from:'販売開始日をお確かめください。',to:'販売終了日をお確かめください。',
    dateTime:'試験日時は2026年12月1日から2027年2月28日の間でお選びください。'
  };
  if(help[t.id])t.setCustomValidity(help[t.id]);
},true);
document.addEventListener('input',e=>{
  const t=e.target;
  if(t.setCustomValidity)t.setCustomValidity('');
  if(t.dataset.sku){
    const n=Number(t.value);
    if(!Number.isSafeInteger(n)||n<0){t.setCustomValidity('個数は0以上の整数でご入力ください。');return;}
    draft.qty[t.dataset.sku]=n;
    t.previousElementSibling.disabled=!n;t.parentElement.classList.toggle('filled',n>0);
    $('summary').innerHTML=summary();
    $('mini').innerHTML=miniCart();
  }
  if(t.id==='alias'||t.id==='note')draft[t.id]=t.value;
  if(t.id==='when'){draft.time=t.value;$('limit').innerHTML=pickupNotice(draft);}
});
document.addEventListener('change',e=>{
  const t=e.target;
  if(t.id==='pick'&&valid(t.value)){
    draft.day=t.value;
    for(const p of db.menu)if(!sells(p,draft.day)&&draft.qty[p.sku]){delete draft.qty[p.sku];toast('ご指定の日にご用意できないお菓子を、ご予約内容から外しました。');}
    render();
  }
  if(t.id==='adminDay'&&valid(t.value))selectDay(t.value);
});
document.addEventListener('submit',e=>{
  e.preventDefault();
  if(e.target.id!=='cart')return;
  try{
    const data=quote(db,{...draft,day:$('pick').value,time:$('when').value,lines:selection()},now);
    const old=editing&&db.orders.find(x=>x.id===editing.id);
    const cutoff=old?[deadline(old),end(data.day)].sort()[0]:end(data.day);
    confirmCommand({op:editing?'modify':'apply',...editing,data,key:sendKey},editing?'変更内容のご確認':'ご予約内容の確認',details(data)+pickupNotice(data)+'<small>変更・取り消しは'+dateText(cutoff.slice(0,10))+' 18:00まで承ります。焼き菓子はチェックイン割引の対象外です。</small>'+(remote?'':'<small>試作版のため、実際のご予約は承っておりません。</small>'),editing?'変更を申し込む':'予約を申し込む');
  }catch(err){toast(err.message)}
});
let busy=false;
// 通信中に戻る・Escで確認画面を閉じると、未送信と誤解しやすい。
modal.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
document.addEventListener('click',async e=>{
  const el=e.target.closest('[data-do]');if(!el)return;
  if(busy)return;
  const waiting=remote&&['execute','print'].includes(el.dataset.do);
  const original=el.textContent,back=modal.querySelector('[data-do="close"]');
  try{
    if(waiting){
      busy=true;el.disabled=true;el.setAttribute('aria-busy','true');
      if(el.dataset.do==='execute'){
        if(back)back.disabled=true;
        el.textContent=({apply:'送信中',modify:'変更を送信中',cancel:'取り消し中',withdraw:'取り下げ中'})[command?.op]||'保存中';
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
