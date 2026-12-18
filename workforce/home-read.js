/**
 * ホーム専用の読取通信。同期的に要求された固定READを、1回のPOSTと専用iframeへまとめる。
 * 概念: request coalescing（要求の合流）。既存5種と「その他」専用1組は混載しない。
 * 子要求のnonce/鍵/HMACを残し、既存controllerでも署名とDTOを検査してから表示する。
 * 削除影響: 新ホームの読取は失敗扱い。旧単独ページの通信と保存済みの台帳は維持される。
 * 魔改造: BridgeReadHome/API契約・拒否/遅延/離脱試験を同時変更。通信を減らすための認可省略は禁止。
 * 秘密と結果はページ内だけ。Storage/URL/polling/自動再試行を追加しない。
 */
(function(global){'use strict';
  const ACTION='bridgeReadHomeV1',TYPE='TLH_BRIDGE_READ_HOME_V1';
  const actions=['bridgeCheckStaffEnrollment','bridgeGetPunchReadiness','bridgeGetAttendanceJournalV2','bridgeGetDailySummary','bridgeGetMonthlyWorkSummary'];
  const random=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),b=>b.toString(16).padStart(2,'0')).join('');
  function related(source,frame){try{for(let i=0;source&&i<8;i++){if(source===frame)return true;const parent=source.parent;if(!parent||parent===source)return false;source=parent;}}catch(_e){}return false;}
  function init(options){
    let stopped=false,scheduled=false;const queue=[],pending=new Set();
    // 起動時の管理者確認を含む通信だけ。認可の可否や個別の打刻結果を表すものではない。
    // 固定文と経過時間だけを閉じた診断欄に表示。再読込で消え、外部送信・保存はしない。
    // 表示が壊れても受付可否・待機期限・再送を変えない。未署名のエラー本文は表示禁止。
    function report(batch,stage){
      if(!batch.startup||stopped||!options.diagnostic)return;
      try{
        const elapsed=Math.max(0,Date.now()-batch.started);
        options.diagnostic.textContent='起動時の一括読取り（'+elapsed+'ミリ秒）　'+stage;
        options.diagnostic.hidden=false;
      }catch(_e){}
    }
    function schedule(){if(!stopped&&!scheduled&&queue.length){scheduled=true;Promise.resolve().then(flush);}}
    function fail(batch,code='READ_HOME_UNAVAILABLE'){if(!pending.delete(batch))return;clearTimeout(batch.timer);for(const child of batch.children)child.reject(Object.assign(Error(code),{code}));schedule();}
    function flush(){
      scheduled=false;if(stopped||pending.size)return;
      // Different proofs or duplicate actions are separate requests, never silently merged.
      while(queue.length){
        const first=queue.shift(),children=[first];
        for(let i=0;!first.profile&&i<queue.length&&children.length<5;){const child=queue[i];
          if(!child.profile&&child.input.idToken===first.input.idToken&&!children.some(c=>c.input.action===child.input.action)){children.push(child);queue.splice(i,1);}else i++;
        }
        for(const child of children)clearTimeout(child.timer);
        const batch={nonce:random(16),responseKey:random(32),children,
          startup:children.some(c=>c.input.action==='bridgeCheckStaffEnrollment'),
          started:Date.now(),stage:'対応する応答を受信できませんでした。'};
        pending.add(batch);
        // One navigation per iframe. Queued reads retain their original deadline, not a new 30s.
        batch.timer=setTimeout(()=>{
          if(!pending.has(batch))return;
          report(batch,'時間切れ。'+batch.stage+'　通信状況を確認して画面を開き直してください。');
          fail(batch,first.profile?'PROFILE_TIMEOUT':'READ_HOME_UNAVAILABLE');
        },Math.max(0,Math.min(...children.map(c=>c.deadline))-Date.now()));
        const form=document.createElement('form');form.method='POST';form.action=options.gasUrl;form.target=options.frame.name||'tlhHomeReadFrame';form.hidden=true;
        const requests=children.map(c=>{const {idToken,...input}=c.input;return input;});
        for(const [name,value]of Object.entries({action:ACTION,nonce:batch.nonce,responseKey:batch.responseKey,idToken:first.input.idToken,requests:JSON.stringify(requests)})){
          const input=document.createElement('input');input.type='hidden';input.name=name;input.value=value;form.appendChild(input);
        }
        document.body.appendChild(form);
        try{if(global.TlhCurrentWorkplace)global.TlhCurrentWorkplace.submit(form);else form.submit();}
        catch(_e){report(batch,'送信できませんでした。店舗と接続を確認してください。');fail(batch,first.profile?'PROFILE_SEND':'READ_HOME_UNAVAILABLE');}
        finally{form.remove();}
        return; // A second POST would cancel the first navigation in the shared iframe.
      }
    }
    async function validMac(batch,d,fields){
      const enc=new TextEncoder(),key=await crypto.subtle.importKey('raw',enc.encode(batch.responseKey),{name:'HMAC',hash:'SHA-256'},false,['verify']);
      return crypto.subtle.verify('HMAC',key,Uint8Array.from(d.mac.match(/../g),b=>parseInt(b,16)),enc.encode(fields.join('\n')));
    }
    async function receive(event){
      if(stopped||!related(event.source,options.frame.contentWindow)||!(event.origin==='null'||event.origin==='https://script.google.com'||event.origin==='https://script.googleusercontent.com'||/^https:\/\/[a-z0-9-]+-script\.googleusercontent\.com$/.test(event.origin)))return;
      const d=event.data,batch=[...pending].find(b=>b.nonce===d?.nonce);
      if(!batch)return;
      // 店舗拒否は通常の一括返信と署名対象が異なる。店舗拒否も署名・送信元・宛先が
      // すべて一致したときだけ確定。偽造や遅延は本来の応答を妨げず期限まで待つ。
      if(batch.children[0].profile&&d.type==='TLH_CURRENT_WORKPLACE_ERROR'){
        if(d.code!=='CURRENT_WORKPLACE_UNAVAILABLE'||d.action!==ACTION||
           Object.keys(d).sort().join(',')!=='action,code,mac,nonce,type'||
           typeof d.mac!=='string'||!/^[a-f0-9]{64}$/.test(d.mac))return;
        try{
          if(await validMac(batch,d,[d.type,d.action,d.nonce,d.code])&&!stopped)fail(batch,d.code);
        }catch(_e){/* 信頼できないため何も表示しない。 */}
        return;
      }
      batch.stage='応答形式を確認できませんでした。';
      if(!d||Object.keys(d).sort().join(',')!=='action,code,mac,nonce,replies,type'||d.type!==TYPE||d.action!==ACTION||
        !['READ_HOME_READY','READ_HOME_BUSY','READ_HOME_UNAVAILABLE','INVALID_REQUEST','LINE_VERIFY_REJECTED'].includes(d.code)||
        typeof d.replies!=='string'||d.replies.length>512000||typeof d.mac!=='string'||!/^[a-f0-9]{64}$/.test(d.mac))return;
      try{
        batch.stage='応答の署名を確認できませんでした。';
        if(!await validMac(batch,d,[TYPE,d.nonce,ACTION,d.code,d.replies])||stopped||!pending.has(batch))return;
        if(d.code!=='READ_HOME_READY'){
          report(batch,({READ_HOME_BUSY:'別の処理が進行中です。少し待って開き直してください。',
            LINE_VERIFY_REJECTED:'ログインを再確認してください。',INVALID_REQUEST:'要求形式エラー。最新版を開き直してください。',
            READ_HOME_UNAVAILABLE:'サーバーで一括読取りが完了しませんでした。'})[d.code]);
          fail(batch,d.code);return;
        }
        batch.stage='個別の応答を照合できませんでした。';
        const replies=JSON.parse(d.replies);
        if(!Array.isArray(replies)||replies.length!==batch.children.length||batch.children.some((c,i)=>replies[i]?.nonce!==c.input.nonce||replies[i]?.action!==c.input.action))return;
        pending.delete(batch);clearTimeout(batch.timer);
        report(batch,'一括応答の署名と宛先を確認しました。各項目の結果はそれぞれの画面で確認してください。');
        batch.children.forEach((c,i)=>c.resolve(replies[i]));
        schedule();
      }catch(_e){/* Unverified replies never reach controllers. Their timeout stays active. */}
    }
    global.addEventListener('message',receive);
    function cancel(nonce){
      const child=queue.find(c=>c.input.nonce===nonce);
      if(child){queue.splice(queue.indexOf(child),1);clearTimeout(child.timer);child.reject(Error('READ_HOME_CANCELLED'));}
      for(const batch of [...pending])if(batch.children.some(c=>c.input.nonce===nonce))fail(batch);
    }
    global.addEventListener('pagehide',()=>{stopped=true;for(const batch of [...pending])fail(batch);for(const child of queue.splice(0)){clearTimeout(child.timer);child.reject(Error('READ_HOME_UNAVAILABLE'));}});
    // 「その他」は初回専用。3件の鍵と宛先を毎回生成し、既存の外署名検査後も各画面で内署名を確認する。
    // 任意の子要求を渡せる入口を作らない。会社選択は対象外。キャンセル・期限は既存キューと共通。
    function profile(idToken){
      const input={action:'bridgeReadMyProfileV1',nonce:random(16),responseKey:random(32),
        commonNonce:random(16),commonKey:random(32),companyNonce:random(16),companyKey:random(32)};
      return {input,reply:enqueue({...input,idToken},true)};
    }
    function request(input){
      const journal=input?.action==='bridgeGetAttendanceJournalV2',fields=journal?['action','nonce','responseKey','idToken','mode','month','employeeCode']:['action','nonce','responseKey','idToken'];
      if(!input||!actions.includes(input.action)||Object.keys(input).sort().join(',')!==fields.sort().join(',')||journal&&(input.mode!=='self'||input.employeeCode!==''))return Promise.reject(Error('READ_HOME_INVALID'));
      return enqueue(input,false);
    }
    function enqueue(input,profile){return new Promise((resolve,reject)=>{
      if(stopped){reject(Error('READ_HOME_INVALID'));return;}
      const child={input:{...input},profile,resolve,reject,deadline:Date.now()+30000};
      child.timer=setTimeout(()=>{const i=queue.indexOf(child);if(i>=0){queue.splice(i,1);reject(Error('READ_HOME_UNAVAILABLE'));}},30000);
      queue.push(child);schedule();
    });}
    return Object.freeze({request,profile,cancel});
  }
  global.TlhHomeRead=Object.freeze({init});
})(window);
