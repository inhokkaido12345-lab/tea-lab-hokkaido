/**
 * 通信表示: aria-busyを実pendingに同期し、CSSだけで回す。成功/失敗/timeout後は停止。認可/送信条件は不変。
 * 管理者の承認待ち一覧。起動時確認後の初回自動/更新読取→署名/DTO検査→変更前後と理由のカード・一括承認。
 * 削除影響: 一覧と一括承認が停止。申請番号入力による承認と保存済み履歴は残る。
 * 概念: authenticated work queue / progressive disclosure。選択だけでは承認せず、一度の確認で選択全件を順次送信し、結果を1件ずつ表示する。
 * 改造: parse/カードの項目はAttendanceDayChangeの一覧Service/Bridge/テストと同期。
 * 境界: 名前/対象日/申請番号はメモリ/POSTだけ。URL/Storage/ログなし、textContentで表示。
 * 検証: pending-approvals.test.mjs→実GAS連結。一覧は1ページ50件、サーバー通信は1回2件（選択上限なし）、重複/部分返信/古い応答を拒否。
 */
(function(global){
  'use strict';
  const ACTION='bridgeAttendanceDayChangeV2',TYPE='TLH_BRIDGE_ATTENDANCE_DAY_CHANGE';
  const labels=Object.freeze({CLOCK_IN:'出勤',CLOCK_OUT:'退勤',BREAK_START:'休憩開始',BREAK_END:'休憩終了'});
  const stamp=new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
  const chunkSize=2,writeWindowMs=90000,writeReplyMs=105000,readReplyMs=30000;
  const unknownCodes=new Set(['CHANGE_PENDING','CHANGE_UNAVAILABLE','CHANGE_REVIEW_REQUIRED','WRITE_REVIEW_REQUIRED']);
  const itemCodes=new Set([...unknownCodes,'CHANGE_APPLIED','CHANGE_DAY_CHANGED','CHANGE_NEWER_REQUEST','CHANGE_EMPLOYEE_REQUIRED','CHANGE_NOT_FOUND','CHANGE_BUSY','ENROLLMENT_BUSY','CHANGE_INVALID','TLH_ADMIN_REQUIRED','CHANGE_NOT_ATTEMPTED','CHANGE_NOT_APPLIED','CHANGE_BATCH_EXPIRED']);
  function reviewValid(v){
    const events=list=>Array.isArray(list)&&list.length<=100&&list.every(e=>e&&Object.keys(e).sort().join(',')==='at,type'&&Object.hasOwn(labels,e.type)&&typeof e.at==='string'&&Number.isFinite(Date.parse(e.at))&&new Date(e.at).toISOString()===e.at);
    return v&&Object.keys(v).sort().join(',')==='after,before,reason,revision'&&typeof v.revision==='string'&&/^[a-f0-9]{64}$/.test(v.revision)&&typeof v.reason==='string'&&v.reason.length>0&&v.reason.length<=500&&events(v.before)&&events(v.after)&&v.after.length>0;
  }
  function batchResults(raw,batch){
    let d;try{d=JSON.parse(raw);}catch(_e){return null;}
    if(!d||Object.keys(d).sort().join(',')!=='expiresAt,items,version'||d.version!==2||d.expiresAt!==batch.expiresAt||!Array.isArray(d.items)||d.items.length!==batch.items.length||
      d.items.some((row,i)=>!row||Object.keys(row).sort().join(',')!=='code,groupId'||row.groupId!==batch.items[i].groupId||!itemCodes.has(row.code)))return null;
    return d.items;
  }
  function parse(text){
    let page;try{page=JSON.parse(text);}catch(_e){return null;}
    if(!page||Object.keys(page).sort().join(',')!=='items,nextCursor,totalCount,version'||![1,2].includes(page.version)||!Number.isInteger(page.totalCount)||page.totalCount<0||
      !Array.isArray(page.items)||page.items.length>50||page.items.length>page.totalCount||typeof page.nextCursor!=='string'||page.nextCursor&&!/^chg_[a-f0-9]{32}$/.test(page.nextCursor))return null;
    const ids=new Set();
    for(const row of page.items){
      if(!row||(Object.hasOwn(row,'review')?(page.version!==2||!row.canReview||!reviewValid(row.review)||Object.keys(row).sort().join(',')!=='canReview,day,employeeCode,employeeName,groupId,review,submittedAt'):Object.keys(row).sort().join(',')!=='canReview,day,employeeCode,employeeName,groupId,submittedAt')||
        typeof row.groupId!=='string'||!/^chg_[a-f0-9]{32}$/.test(row.groupId)||ids.has(row.groupId)||typeof row.employeeCode!=='string'||!/^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(row.employeeCode)||
        typeof row.employeeName!=='string'||!row.employeeName||row.employeeName.length>80||typeof row.day!=='string'||!/^20\d{2}-\d{2}-\d{2}$/.test(row.day)||
        !Number.isFinite(Date.parse(row.day+'T00:00:00Z'))||new Date(row.day+'T00:00:00Z').toISOString().slice(0,10)!==row.day||
        typeof row.submittedAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(row.submittedAt)||!Number.isFinite(Date.parse(row.submittedAt))||new Date(row.submittedAt).toISOString()!==row.submittedAt||typeof row.canReview!=='boolean')return null;
      ids.add(row.groupId);
    }
    if(page.nextCursor&&(!page.items.length||page.items.at(-1).groupId!==page.nextCursor))return null;
    return page;
  }
  function related(source,frame){try{for(let i=0;source&&i<8;i++){if(source===frame)return true;const parent=source.parent;if(!parent||parent===source)return false;source=parent;}}catch(_e){}return false;}
  async function verify(data,request){
    const codes=['CHANGE_PENDING_READY','CHANGE_BATCH_READY','CHANGE_PENDING_CHANGED','CHANGE_REVIEW_REQUIRED','CHANGE_INVALID','CHANGE_UNAVAILABLE','TLH_ADMIN_REQUIRED','LINE_VERIFY_REJECTED','WRITE_REVIEW_REQUIRED','ENROLLMENT_BUSY'];
    if(!data||data.type!==TYPE||data.action!==ACTION||data.command!==(request.command||'pending')||data.groupId!==''||data.revision!==''||data.nonce!==request.nonce||!codes.includes(data.code)||typeof data.summary!=='string'||
      (data.code==='CHANGE_PENDING_READY'?data.command!=='pending':data.code==='CHANGE_BATCH_READY'?data.command==='pending':data.summary!=='')||typeof data.mac!=='string'||!/^[a-f0-9]{64}$/.test(data.mac))return false;
    const enc=new TextEncoder(),key=await crypto.subtle.importKey('raw',enc.encode(request.key),{name:'HMAC',hash:'SHA-256'},false,['verify']);
    return crypto.subtle.verify('HMAC',key,Uint8Array.from(data.mac.match(/../g),b=>parseInt(b,16)),enc.encode([TYPE,ACTION,data.nonce,data.command,data.groupId,data.code,data.revision,data.summary].join('\n')));
  }
  /** initは無通信。setAllowedで親を開閉し、invalidateで古い一覧/返信を捨てる。 */
  function init(options){
    const n=Object.fromEntries(['section','load','next','list','status','frame'].map(k=>[k,document.getElementById('pending-'+k)]));
    let allowed=false,stopped=false,pending=null,cursor='',seen=new Set(),uncertain=null,queue=[],notSent=0,autoCheck=null;
    const outcomes=new Map();
    const selected=new Map(), cards=new Map();
    const panel=document.createElement('div'),commit=document.createElement('button'),check=document.createElement('button'),result=document.createElement('p');
    commit.type=check.type='button';check.textContent='一括承認の結果を確認する';result.setAttribute?.('role','status');result.setAttribute?.('aria-live','polite');
    for(const el of [commit,check,result])panel.appendChild(el);n.section.appendChild(panel);
    const batchBusy=()=>!!uncertain||!!pending?.batch||queue.length>0;
    const canBatch=()=>options.canBatch?.()===true;
    function startBatch(){
      if(!allowed||stopped||pending||batchBusy()||!selected.size||!canBatch())return;
      const rows=[...selected.values()],names=rows.map(row=>row.employeeName+'（'+row.day+'）').join('\n');
      if(!global.confirm?.(names+'\n選択した'+rows.length+'件の打刻訂正を承認しますか？'))return;
      queue=rows.map(row=>Object.freeze({groupId:row.groupId,employeeCode:row.employeeCode,revision:row.review.revision}));
      outcomes.clear();notSent=0;renderSummary();sendNextChunk();
    }
    function sendNextChunk(){
      if(!queue.length||pending)return;
      if(!allowed||stopped||uncertain||!canBatch()){stopQueue();return;}
      const items=queue.splice(0,chunkSize);
      if(!transmit('batchCommit',{version:2,expiresAt:Date.now()+writeWindowMs,items})) {queue.unshift(...items);stopQueue();}
    }
    function stopQueue(){notSent+=queue.length;queue=[];renderSummary();controls();}
    function renderSummary(){
      const codes=[...outcomes.values()],saved=codes.filter(code=>code==='CHANGE_APPLIED').length,unknown=codes.filter(code=>unknownCodes.has(code)).length;
      result.textContent='承認済み '+saved+'件 ／ 要確認 '+(codes.length-saved-unknown)+'件 ／ 結果未確認 '+unknown+'件'+(notSent?' ／ 未送信 '+notSent+'件':'');
    }
    commit.addEventListener('click',startBatch);
    check.addEventListener('click',()=>{if(allowed&&!stopped&&!pending&&uncertain&&autoCheck===null)transmit('batchStatus',uncertain);});
    // Only retry the read. Do not replay an approval or send the rest of an interrupted batch.
    function scheduleResultCheck(batch){
      if(!batch||autoCheck!==null||!allowed||stopped)return;
      autoCheck=setTimeout(()=>{
        autoCheck=null;
        if(!allowed||stopped||pending||uncertain!==batch){controls();return;}
        if(!transmit('batchStatus',batch))controls();
      },Math.max(0,batch.expiresAt-Date.now())+1500);
      n.status.textContent='承認の応答が届かなかったため、保存結果を自動で確認します。';controls();
    }
    function showResults(items,batch){
      let saved=0,unknown=0;
      for(const reported of items){
        const item=outcomes.get(reported.groupId)==='CHANGE_APPLIED'?{...reported,code:'CHANGE_APPLIED'}:reported;
        const card=cards.get(item.groupId),isUnknown=unknownCodes.has(item.code);
        if(isUnknown)unknown++;
        if(item.code==='CHANGE_APPLIED'&&outcomes.get(item.groupId)!=='CHANGE_APPLIED')saved++;
        outcomes.set(item.groupId,item.code);
        if(card){
          card.final=true;card.box.checked=false;
          card.result.textContent=item.code==='CHANGE_APPLIED'?'承認済み':isUnknown?'結果未確認。再承認しないでください。':['CHANGE_NOT_ATTEMPTED','CHANGE_NOT_APPLIED','CHANGE_BATCH_EXPIRED'].includes(item.code)?'未処理。一覧を更新してください。':'承認されませんでした。一覧を更新して確認してください。';
        }
        selected.delete(item.groupId);
      }
      // Keep the exact original batch for read-only result checks, never retry a write here.
      uncertain=unknown?batch:null;
      renderSummary();
      if(saved)options.onBatchApplied?.();
    }
    function controls(){n.status.setAttribute?.('aria-busy',String(!!pending));n.section.hidden=!allowed;n.load.disabled=!allowed||!!pending||!!uncertain||stopped;n.next.disabled=!allowed||!!pending||!!uncertain||!cursor||stopped;
      panel.hidden=!allowed||(!cards.size&&!uncertain);commit.textContent='選択した'+selected.size+'件を一括承認';
      commit.disabled=!allowed||stopped||!!pending||batchBusy()||!selected.size||!canBatch();
      check.hidden=!uncertain||autoCheck!==null||pending?.command==='batchStatus';check.disabled=check.hidden||!allowed||stopped||!!pending;
      for(const card of cards.values()){card.box.disabled=!allowed||stopped||!!pending||!!uncertain||card.final;card.button.disabled=card.final||batchBusy();}}
    function finish(){if(pending)clearTimeout(pending.timer);pending=null;controls();}
    function invalidate(){if(batchBusy()&&allowed)return;cursor='';seen=new Set();selected.clear();cards.clear();n.list.replaceChildren();n.next.hidden=true;n.status.textContent='承認待ちを確認してください。';result.textContent='';finish();}
    function setAllowed(value){allowed=value===true;if(!allowed){if(autoCheck!==null)clearTimeout(autoCheck);autoCheck=null;uncertain=null;queue=[];outcomes.clear();notSent=0;invalidate();}controls();}
    function send(next){
      if(!allowed||pending||uncertain||stopped)return;
      if(!next){outcomes.clear();notSent=0;invalidate();}
      transmit('pending',null,next);
    }
    function transmit(command,batch,next){
      const proof=options.liff.getIDToken();if(!proof||global!==global.top||!crypto.subtle){n.status.textContent='LINE本人確認が必要です。';return false;}
      const random=size=>Array.from(crypto.getRandomValues(new Uint8Array(size)),b=>b.toString(16).padStart(2,'0')).join('');
      const request={command,batch,nonce:random(16),key:random(32)};pending=request;controls();
      n.status.textContent=command==='pending'?'承認待ちを読み込んでいます。':command==='batchCommit'?'一括承認を処理しています（残り '+(batch.items.length+queue.length)+'件）。':'一括承認の結果を確認しています。';
      const unknown=()=>{if(pending!==request)return;if(batch){showResults(batch.items.map(item=>({groupId:item.groupId,code:outcomes.get(item.groupId)==='CHANGE_APPLIED'?'CHANGE_APPLIED':'CHANGE_PENDING'})),batch);stopQueue();}
        n.status.textContent=batch?'承認の結果を確認できません。再承認せずに結果を確認してください。':'応答を確認できません。一覧を確認し直してください。';finish();
        if(command==='batchCommit')scheduleResultCheck(uncertain);
      };
      request.timer=setTimeout(unknown,command==='batchCommit'?writeReplyMs:readReplyMs);
      const form=document.createElement('form');form.method='POST';form.action=options.gasUrl;form.target='tlhPendingApprovalsFrame';form.hidden=true;
      Object.entries({action:ACTION,command,...(batch?{batch:JSON.stringify(batch)}:{groupId:'',details:'1',cursor:next?cursor:''}),nonce:request.nonce,responseKey:request.key,idToken:proof}).forEach(([name,value])=>{const el=document.createElement('input');el.type='hidden';el.name=name;el.value=value;form.appendChild(el);});
      document.body.appendChild(form);try{if(global.TlhCurrentWorkplace)global.TlhCurrentWorkplace.submit(form);else form.submit();}catch(_e){unknown();}finally{form.remove();}return true;
    }
    n.load.addEventListener('click',()=>send(false));n.next.addEventListener('click',()=>{if(cursor)send(true);});
    global.addEventListener('message',async event=>{
      const request=pending;if(!allowed||stopped||!request||!related(event.source,n.frame.contentWindow)||!(event.origin==='null'||event.origin==='https://script.google.com'||event.origin==='https://script.googleusercontent.com'||/^https:\/\/[a-z0-9-]+-script\.googleusercontent\.com$/.test(event.origin)))return;
      let valid=false;try{valid=await verify(event.data,request);}catch(_e){}if(!valid||pending!==request||stopped||!allowed)return;const data=event.data;
      if(request.batch){
        if(data.code==='CHANGE_BATCH_READY'){
          const items=batchResults(data.summary,request.batch);if(!items)return;
          showResults(items,request.batch);
          const stop=uncertain||items.some(item=>['CHANGE_BATCH_EXPIRED','CHANGE_NOT_ATTEMPTED','TLH_ADMIN_REQUIRED','ENROLLMENT_BUSY'].includes(item.code));
          if(stop)stopQueue();
          n.status.textContent=uncertain?'結果がまだ確定していません。送信から1分以上たってから、再承認せずに結果を確認してください。':'一括承認の結果を表示しました。';
        }else{
          showResults(request.batch.items.map(item=>({groupId:item.groupId,code:outcomes.get(item.groupId)==='CHANGE_APPLIED'?'CHANGE_APPLIED':'CHANGE_PENDING'})),request.batch);stopQueue();
          n.status.textContent='承認の結果を確認できません。再承認せずに結果を確認してください。';
        }
        finish();
        if(request.command==='batchCommit'){
          if(uncertain)scheduleResultCheck(uncertain);
          else if(queue.length)sendNextChunk();
        }
        return;
      }
      if(data.code==='CHANGE_PENDING_READY'){
        const page=parse(data.summary);if(!page||page.items.some(row=>seen.has(row.groupId)))return;
        for(const row of page.items){
          const card=document.createElement('article');card.className='record-item';const title=document.createElement('h3');title.textContent=row.employeeName+'（'+row.employeeCode+'）さんから申請が届いています。';card.appendChild(title);
          const day=document.createElement('p');day.className='subtle';day.textContent='対象日 '+row.day+' ／ 申請日時 '+new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(row.submittedAt));card.appendChild(day);
          const button=document.createElement('button');button.type='button';button.textContent=row.canReview?'内容を確認する':'現在の従業員状態では承認できません';button.disabled=!row.canReview;
          button.addEventListener('click',()=>{if(!allowed||stopped||batchBusy())return;if(options.onSelect(row.employeeCode,row.groupId,row.employeeName)===false)n.status.textContent='処理中または結果確認中です。現在の操作を先に確認してください。';});card.appendChild(button);
          if(row.review){
            const format=list=>list.length?list.map(event=>labels[event.type]+' '+stamp.format(new Date(event.at)).replace(/:00$/,'')).join(' ／ '):'打刻なし';
            const before=document.createElement('p'),after=document.createElement('p'),reason=document.createElement('p');
            before.textContent='変更前：'+format(row.review.before);after.textContent='変更後：'+format(row.review.after);reason.textContent='理由：'+row.review.reason;
            for(const el of [before,after,reason])card.appendChild(el);
            if(typeof options.canBatch==='function'){
              const label=document.createElement('label'),box=document.createElement('input'),caption=document.createElement('span'),status=document.createElement('p');
              label.className='pending-approval-choice';box.type='checkbox';caption.textContent='この申請を一括承認に含める';label.appendChild(box);label.appendChild(caption);card.appendChild(label);card.appendChild(status);
              cards.set(row.groupId,{box,button,result:status,final:false});
              box.addEventListener('change',()=>{if(box.disabled)return;if(box.checked)selected.set(row.groupId,row);else{selected.delete(row.groupId);box.checked=false;}controls();});
            }
          }
          n.list.appendChild(card);seen.add(row.groupId);
        }
        options.onCount?.(page.totalCount);cursor=page.nextCursor;n.next.hidden=!cursor;n.status.textContent=page.totalCount===0?'承認待ちの申請はありません。':'承認待ち '+page.totalCount+'件（表示 '+seen.size+'件）';
      }else{
        invalidate();n.status.textContent=data.code==='CHANGE_PENDING_CHANGED'?'一覧が更新されています。先頭から確認し直してください。':data.code==='TLH_ADMIN_REQUIRED'?'管理者権限が必要です。':'一覧を取得できません。権限・申請の状態を確認してください。';
      }finish();
    });
    global.addEventListener('pagehide',()=>{stopped=true;setAllowed(false);});setAllowed(false);
    return Object.freeze({setAllowed,invalidate,batchBusy,refreshControls:controls});
  }
  global.TlhPendingApprovals=Object.freeze({init,parse,verify});
})(window);
