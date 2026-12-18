/**
 * 現役・表示時の読取だけを開始する。起動/タブ/対象選択→固定の読取ボタン→既存controller。
 * 削除影響: 自動取得が止まり更新ボタンでの取得に戻る。認可/保存/再送/DBは変更しない。
 * 概念: lazy loading / single-flight queue。起動・通知に重ねる本人読取は最大1組。
 * 初歩: MutationObserverは属性が変わった時だけ通知される。時間で監視するpollingではない。
 * 魔改造: 下の固定表だけが自動実行の許可リスト。登録/打刻/承認/preview/再送を絶対に足さない。
 * 境界: LINE準備/最新管理者gateは呼出し側とGASが担当。判定の代わりに使わない。Storage/ログなし。
 * 検証: auto-read.test.mjs＋layout/全UI/連結。自動失敗を無限再試行せず、更新は人が操作する。
 * 背景指定: onceの第3引数trueは概要など。通知は省かず、進行中の要求も中断しない。
 * 起動: ホームはaccess/punch/todayを同じ通信へ。他ページのaccessは既存確認の終了待ちだけ。
 * 改造: startAccessはホームの固定権限READ専用。保存入口へ転用せず、群→overview順とtimeout試験を同期。
 */
(function(global){'use strict';
  const reads=Object.freeze({punch:['punch-check','punch-status'],today:['journal-check','journal-status'],journal:['journal-check','journal-status'],
    daily:['daily-summary-check','daily-summary-status'],monthly:['monthly-work-check','monthly-work-status'],account:['account-info-check','account-info-status'],access:[null,'admin-access-status'],
    commonSelf:['common-self-check','common-self-status'],companySelf:['company-self-check','company-self-status'],
    schedule:['schedule-refresh','schedule-status'],scheduleManagement:['schedule-management-refresh','schedule-management-status'],scheduleAdmin:['schedule-admin-refresh','schedule-admin-status'],scheduleBulk:['bulk-load','bulk-status'],pending:['pending-load','pending-status'],labor:['labor-policy-check','labor-policy-status'],enrollment:['staff-check','staff-status'],overview:['admin-overview-check','admin-overview-status']});
  function init(options={}){
    let stopped=false,running=false,observer=null,release=null,restoring=false;const seen=new Set(),queue=[];
    // 戻る/進むのbfcacheはJSの停止状態や古い認可も復元する。再送せず新しいGETで起動し直す。
    // persisted=trueだけが対象。通常起動/タブ切替はreloadしない。削除すると戻った画面が停止したままになる。
    // 再起動後も自動化は下の読取許可リストだけ。未確認の登録/打刻/訂正は再実行しない。
    global.addEventListener('pageshow',event=>{if(event.persisted&&!restoring){restoring=true;global.location.reload();}});
    // ホームで初回読取が順番待ちの間に、本人が「更新」を先に終えた場合だけ使う。
    // 各controllerは署名・内容確認後にだけ hidden を外し、打刻中/失敗時は再び隠す。
    // 古い表示・別の要素・保存後の読戻しには使わない。値や権限はここに保持しない。
    // 拡張時は clear/成功表示の契約を検査する。管理・打刻・シフトの版確認は対象外。
    const panels={account:'account-info-result',daily:'daily-summary-result',monthly:'monthly-work-result'};
    // 「その他」の3ボタンだけを対象にする。会社選択・再ログイン・保存ボタンは捕捉しない。
    // 手動更新が先なら同じ初回分を消し、別項目が通信中なら同じキューで1回だけ待つ。
    const moreKeys=['account','commonSelf','companySelf'];
    let waitingMore=null,firstMore=true;
    const busyMore=()=>moreKeys.map(key=>document.getElementById(reads[key][1]))
      .find(status=>status?.getAttribute('aria-busy')==='true');
    if(typeof options.moreVisible==='function')global.addEventListener('click',event=>{
      const key=moreKeys.find(k=>reads[k][0]===event.target?.id);
      if(!key||stopped||!options.moreVisible())return;
      firstMore=false;
      const status=document.getElementById(reads[key][1]),busy=busyMore();
      if(busy){
        event.stopImmediatePropagation();
        if(busy!==status&&waitingMore!==key){
          status.textContent='他の項目を確認後に更新します。';
          again(key,options.moreVisible);
        }
        return;
      }
      const index=queue.findIndex(job=>job.key===key);
      if(index>=0)queue.splice(index,1);
    },true);
    function watchInitial(keys){
      if(typeof options.startAccess!=='function')return;
      const empty=new Map();
      for(const key of keys){
        if(!Object.hasOwn(panels,key))continue;
        const panel=document.getElementById(panels[key]);
        if(panel?.hidden===true)empty.set(key,panel);
      }
      if(empty.size)return key=>empty.get(key)?.hidden===false&&document.getElementById(panels[key])===empty.get(key);
    }
    async function idle(status){
      if(status.getAttribute('aria-busy')!=='true'||stopped)return;
      await new Promise(resolve=>{release=resolve;observer=new MutationObserver(()=>{if(status.getAttribute('aria-busy')!=='true'||stopped){observer.disconnect();observer=null;release=null;resolve();}});observer.observe(status,{attributes:true,attributeFilter:['aria-busy']});});
    }
    // 管理権限を使わない本人用シフトは独立したiframe・署名・本人照合を持つ。
    // 起動か背景の通知が実行中で、本人がタブを開いた時だけ、初回1件を先に送る。
    // 追加の監視は作らず、先の通信の終了後に同じ idle で合流する。
    // 他の自動取得を並行させるとGASのロック待ちが増える。再読込や保存へ広げない。
    let canOverlap=false,noticeActive=false,overlapStatuses=null,firstShift=true,firstRecords=true;
    function startVisibleShift(){
      if(!canOverlap||overlapStatuses||stopped)return;
      const index=queue.findIndex(job=>job.initialShift);
      if(index<0)return;
      const job=queue[index];
      const [buttonId,statusId]=reads.schedule;
      const button=document.getElementById(buttonId),status=document.getElementById(statusId);
      if(!button||button.disabled||!status||status.getAttribute('aria-busy')==='true'||!job.permitted())return;
      queue.splice(index,1);
      overlapStatuses=[status];
      try{button.click();}catch(_e){status.textContent='自動取得を開始できません。更新してください。';}
    }
    // 背景通知のときだけ、記録タブ初回を本人シフトと同じ1枠へ。起動・手動更新・保存後は通常の順番。
    // 日次と月次は home-read.js が同じターンで1送信にする。片方だけの先行や途中の await は禁止。
    function startVisibleRecords(job){
      if(!noticeActive||overlapStatuses||stopped||!job.permitted()||queue.find(j=>!j.background)!==job)return;
      const entries=job.keys.map(key=>reads[key].map(id=>document.getElementById(id)));
      if(entries.some(([button,status],i)=>!button||button.disabled||!status||
        status.getAttribute('aria-busy')==='true'||job.displayed?.(job.keys[i])))return;
      queue.splice(queue.indexOf(job),1);
      overlapStatuses=entries.map(([,status])=>status);
      for(const [button,status] of entries){
        if(stopped||!job.permitted())break;
        try{button.click();}catch(_e){status.textContent='自動取得を開始できません。更新してください。';}
      }
    }
    async function waitForStartup(statuses,eligible,notice=false){
      canOverlap=eligible&&typeof options.startAccess==='function';
      noticeActive=canOverlap&&notice&&options.preferRecords===true;
      try{
        startVisibleShift();
        for(const status of statuses)if(status)await idle(status);
      }finally{canOverlap=false;noticeActive=false;}
      // 先に通知が返る場合も、日次・月次の片方だけが終わった時点では次を送らない。
      if(overlapStatuses){for(const status of overlapStatuses)await idle(status);overlapStatuses=null;}
    }
    async function drain(){
      if(running||stopped)return;running=true;
      try{while(queue.length&&!stopped){// 未開始の背景READより現在表示のREADを優先。並行できる組合せは下の2つだけ。
        const foreground=queue.findIndex(job=>!job.background),job=queue.splice(foreground<0?0:foreground,1)[0];
        if(job.keys){
          const entries=job.keys.map(key=>({key,button:reads[key][0]?document.getElementById(reads[key][0]):null,status:document.getElementById(reads[key][1])}));
          // Wait for earlier/manual reads, then start fixed READs in the same turn.
          // refresh never reuses a pre-save result; controllers invalidate old pending requests first.
          for(const entry of entries){entry.busy=entry.status?.getAttribute('aria-busy')==='true';if(entry.status)await idle(entry.status);}
          if(stopped)break;
          for(const entry of entries){
            if(!entry.status||!job.permitted()){seen.delete(entry.key);continue;}
            if(!job.refresh&&(entry.busy||job.displayed?.(entry.key)))continue;
            if(entry.key==='access'){options.startAccess?.();continue;}
            if(!entry.button||entry.button.disabled){seen.delete(entry.key);continue;}
            try{entry.button.click();}catch(_e){entry.status.textContent='自動取得を開始できません。更新してください。';}
          }
          const startup=!job.refresh&&job.keys.join(',')==='access,punch,today'&&!entries.some(e=>e.busy);
          await waitForStartup(entries.map(e=>e.status),startup);
          continue;
        }
        const [buttonId,statusId]=reads[job.key],status=document.getElementById(statusId),button=buttonId?document.getElementById(buttonId):null;
        if(!status||!job.permitted()){seen.delete(job.key);continue;}
        if(moreKeys.includes(job.key)){
          const peer=busyMore();
          if(peer&&peer!==status){
            waitingMore=job.key;
            try{await idle(peer);}finally{waitingMore=null;}
          }
          if(stopped)break;
        }
        const alreadyBusy=status.getAttribute('aria-busy')==='true';await idle(status);if(stopped)break;
        if(!job.permitted()){seen.delete(job.key);continue;}
        if(!buttonId||alreadyBusy||job.displayed?.(job.key))continue;
        if(!button||button.disabled){seen.delete(job.key);continue;}
        // 3件すべて未送信の初回だけ合流。先に手動更新した場合や旧画面は従来の単独取得に戻す。
        // startMoreは本人情報のaria-busyを同期的に立てる。更新・会社選択・保存の合流は禁止。
        if(job.key==='account'&&firstMore&&options.startMore&&
          queue[0]?.key==='commonSelf'&&queue[1]?.key==='companySelf'){
          firstMore=false;
          if(options.startMore()){
            queue.splice(0,2);
            await idle(status);
            continue;
          }
        }
        try{button.click();await waitForStartup([status],job.key==='overview'&&job.background,true);}
        catch(_e){status.textContent='自動取得を開始できません。更新してください。';}
      }}finally{running=false;}
    }
    /** onceはページ滞在中1回。againは確認済みの保存成功/対象変更でだけ使い、保存を再送しない。 */
    function once(key,permitted=()=>true,background=false){
      if(stopped||!Object.hasOwn(reads,key)||seen.has(key)||!permitted())return;
      const initialShift=key==='schedule'&&firstShift&&!background;
      if(key==='schedule')firstShift=false;
      seen.add(key);
      // 相手側で保存→無効化→タブ往復でも、まだ送っていない同じシフト読取は一つ。
      // 送信開始済みの要求はqueue外。保存後の新しい読取をそこで止めてはいけない。
      if((key==='schedule'||key==='scheduleManagement')&&queue.some(job=>job.key===key))return;
      queue.push({key,permitted,background:background===true,initialShift,displayed:watchInitial([key])});
      if(initialShift)startVisibleShift();
      void drain();
    }
    function again(key,permitted=()=>true){
      if(queue.some(job=>job.key===key))return;
      if(key==='schedule')firstShift=false;
      seen.delete(key);once(key,permitted);
    }
    /** Only home startup / own records combinations. Unknown and write keys reject the whole group. */
    function together(keys,permitted=()=>true,refresh=false){
      const allowed=['access','punch','today','daily','monthly'];
      if(stopped||!Array.isArray(keys)||!keys.length||new Set(keys).size!==keys.length||keys.some(key=>!allowed.includes(key))||!permitted())return;
      const selected=keys.filter(key=>refresh||!seen.has(key));if(!selected.length)return;
      for(const key of selected)seen.add(key);
      const next={keys:selected,permitted,refresh,displayed:refresh?undefined:watchInitial(selected)};
      const initialRecords=firstRecords&&!refresh&&selected.join(',')==='daily,monthly';
      if(selected.includes('daily')||selected.includes('monthly'))firstRecords=false;
      // 打刻待ちに「記録」を開いた場合、未送信の初回分を保存確認後の読取で置換する。
      // 順番を保ち、送信済み・別の組合せ・保存後の確認は置換しない。
      const index=selected.join(',')==='daily,monthly'
        ?queue.findIndex(job=>!job.refresh&&job.keys?.join(',')==='daily,monthly'):-1;
      if(index<0)queue.push(next);
      else queue[index]=next;
      if(initialRecords)startVisibleRecords(next);
      void drain();
    }
    global.addEventListener('pagehide',()=>{stopped=true;queue.length=0;observer?.disconnect();observer=null;if(release)release();release=null;});
    return Object.freeze({once,again,together,invalidate(keys){
      for(const key of keys){
        if(key==='daily'||key==='monthly')firstRecords=false;
        if(Object.hasOwn(reads,key))seen.delete(key);
      }
    }});
  }
  global.TlhAutoRead=Object.freeze({init});
})(window);
