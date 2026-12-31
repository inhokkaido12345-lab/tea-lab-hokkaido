/**
 * 現役PWA用通信: 同じWorkTimeのLINEログイン→署名付きform POST→既存在庫サービス。
 * 削除で独自ドメイン版だけ通信不能。GAS所有者版・原簿は別に維持される。
 * 概念: bearer authentication / signed message / per-request correlation。
 * 初歩: iframeはPOST結果の受信窓、nonceは要求の目印。どちらも従業員権限ではない。
 * 改造: 固定URL/型/署名順はemployee-bridgeと拒否試験を同期。別サイトへtokenを送らない。
 * 秘密: 個人token・PIN・解錠情報は永続化しない。端末の署名鍵だけはtlh-device.jsがIndexedDBに保持。
 * 検証: transport模擬試験→GitHub CI→外部ブラウザーで本人READ/停止者拒否/ホーム追加。
 */
(function(global) {
  'use strict';
  const config = global.TlhInventoryConfig;
  const random = size => Array.from(crypto.getRandomValues(new Uint8Array(size)),
    byte => byte.toString(16).padStart(2, '0')).join('');
  let stopped = false;
  let configured = false;
  let pending = null;
  const login = document.getElementById('line-login');
  const frame = document.getElementById('inventory-api-frame');
  const device=global.TlhInventoryDevice;
  const showLogin = () => {if(device?.hasKey())return;login.hidden = false;device?.offer();};
  const ready = (async () => {
    if (global !== global.top || global.location.origin !== 'https://tealabhokkaido.com' ||
        !config || !/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(config.apiUrl)) throw Error('NOT_CONFIGURED');
    const flow=global.TlhInventoryLogin;
    const callback=['/software/worktime/inventory/auth/return/','/software/worktime/inventory/auth/return/index.html'].includes(global.location.pathname);
    if(callback){
      const notice=document.getElementById('inventory-auth-status');
      if(flow?.isReturning?.()!==true||typeof flow.resume!=='function')return;
      const outcome=await flow.resume();
      if(stopped)return;
      if(outcome!=='ready'||global.location.pathname!=='/software/inventory/'||!flow.getToken()){
        if(notice)notice.textContent=outcome==='redirecting'?'LINEの画面で本人確認を完了してください。':'LINE本人確認を完了できませんでした。在庫画面からもう一度お試しください。';
        if(outcome==='failed')flow.recovery?.(notice);
        return;
      }
      configured=true;login.hidden=true;
      document.body?.removeAttribute('data-inventory-auth-return');
      const start=()=>document.getElementById('refresh')?.click();
      if(typeof document.getElementById('refresh')?.onclick==='function')start();
      else document.addEventListener('DOMContentLoaded',start,{once:true});
      return;
    }
    if(!['/software/inventory/','/software/inventory/index.html','/inventory/','/workforce/inventory/'].includes(global.location.pathname))throw Error('NOT_CONFIGURED');
    configured=true;
    if(device&&await device.start(wireRequest))return;
    if(flow){
      if(global.TlhStaff&&await flow.restore?.()&&!stopped){login.hidden=true;document.getElementById('refresh')?.click();return;}
      if(!flow.getToken?.())showLogin();return;
    }
    if (!global.liff) throw Error('LOGIN_UNAVAILABLE');
    await Promise.race([global.liff.init({liffId: config.liffId}),
      new Promise((_, reject) => setTimeout(() => reject(Error('LOGIN_UNAVAILABLE')), 15000))]);
    if (stopped) throw Error('PAGE_CLOSED');
    if (!global.liff.isLoggedIn()) showLogin();
  })();
  // 初期化失敗を未処理Promiseにせず、request側が画面へ固定文言を返す。
  ready.catch(() => {});

  login.onclick = async () => {
    try {
      // A redirect begins only from an explicit login click; no popup.
      if(!configured)await ready;
      if (stopped) return;
      if(uncertainTenant){status('店舗操作の結果が未確認です。画面を切り替える前に、同じ店舗操作の結果を確認してください。','TENANT_SAVE_UNKNOWN');return;}
      if(contextBusy||pending){status('処理中です。完了後にLINEでログインしてください。','BUSY');return;}
      if(global.TlhInventoryLogin){
        status('LINEで本人確認しています…');
        const finishLogin=global.TlhInventoryTiming?.start('login');
        let outcome;try{outcome=await global.TlhInventoryLogin.login();}finally{finishLogin?.();}
        if(stopped||outcome==='redirecting')return;login.hidden=true;document.getElementById('refresh').click();return;
      }
      await ready;
      if (global.liff.isInClient()) {
        global.location.href = 'https://miniapp.line.me/' + config.liffId + '/inventory/';
        return;
      }
      if (global.liff.isLoggedIn()) global.liff.logout();
      global.liff.login({redirectUri: global.location.origin + global.location.pathname});
    } catch (error) {
      status(error?.message==='LOGIN_POPUP_BLOCKED'
        ? 'LINE本人確認の画面を開けません。このサイトのポップアップを許可して、もう一度ログインしてください。'
        : 'LINEログインを開始できません。通信状態を確認して再読み込みしてください。',error?.message==='LOGIN_POPUP_BLOCKED'?'LOGIN_POPUP_BLOCKED':'LOGIN_UNAVAILABLE');
    }
  };

  function related(source) {
    try {
      for (let n = 0; source && n < 8; n++) {
        if (source === frame.contentWindow) return true;
        const parent = source.parent;
        if (!parent || parent === source) return false;
        source = parent;
      }
    } catch (_error) {}
    return false;
  }

  const validStoreId=storeId=>typeof storeId==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(storeId);
  const signedTransientCodes=new Set(['BUSY','UNAVAILABLE','AUTH_UNAVAILABLE']);
  const transportTransientCodes=new Set(['RPC_TIMEOUT','RPC_FAILED','OFFLINE']);
  const storeDenialCodes=new Set(['FORBIDDEN','COMMON_MEMBERSHIP_REQUIRED','COMMON_SERVICE_PERMISSION_REQUIRED',
    'COMMON_SERVICE_NOT_ENABLED','COMMON_STORE_BINDING_NOT_FOUND','COMMON_STORE_BINDING_CONFLICT','PERSONAL_SPACE_CONFLICT']);
  function readScopeHint(command,storeId,identity){
    // The store ID only directs the next fresh ACCOUNT request; neither view nor access is cached.
    return ['READ','ACCOUNT'].includes(command)&&validStoreId(storeId)&&identity?{storeId,identity}:null;
  }

  function finish(error, value) {
    const current = pending;
    if (!current) return;
    pending = null;
    clearTimeout(current.timer);
    current.finishTiming?.();
    current.responseKey = '';
    if(error){
      const temporary=transportTransientCodes.has(error);
      invalidateStoreContext(temporary?readScopeHint(current.command,current.readStoreId,current.identitySession):null,temporary);
    }
    if (error) current.reject(Error(error)); else current.resolve(value);
  }

  global.addEventListener('message', async event => {
    const current = pending;
    if (!current || stopped || !related(event.source) ||
        !(event.origin === 'null' || event.origin === 'https://script.google.com' ||
          event.origin === 'https://script.googleusercontent.com' ||
          /^https:\/\/[a-z0-9-]+-script\.googleusercontent\.com$/.test(event.origin))) return;
    const data = event.data;
    if (!data || Object.keys(data).sort().join(',') !== 'action,code,command,data,mac,nonce,type' ||
        data.type !== 'TLH_INVENTORY_V1' || data.action !== 'inventoryEmployeeV1' ||
        data.command !== current.command || data.nonce !== current.nonce ||
        typeof data.code !== 'string' || !/^[A-Z_]{2,80}$/.test(data.code) ||
        typeof data.data !== 'string' || data.data.length > 1000000 ||
        typeof data.mac !== 'string' || !/^[a-f0-9]{64}$/.test(data.mac)) return;
    try {
      const encoder = new TextEncoder();
      const key = await crypto.subtle.importKey('raw', encoder.encode(current.responseKey),
        {name: 'HMAC', hash: 'SHA-256'}, false, ['verify']);
      const text = [data.type,data.action,data.command,data.nonce,data.code,data.data].join('\n');
      const valid = await crypto.subtle.verify('HMAC', key,
        Uint8Array.from(data.mac.match(/../g), byte => parseInt(byte, 16)), encoder.encode(text));
      if (!valid || stopped || pending !== current) return;
      device?.received(current.command,data.code);
      if (data.code === 'AUTH_REQUIRED') {
        global.TlhInventoryLogin?.clearToken?.();recovery?.observeAccount(null);storeContext=null;selectedStore=null;
        clearStoreView();contextHost()?.replaceChildren();showLogin();
      }
      if (data.code !== 'OK') {
        if(current.command==='READ'||current.command==='ACCOUNT'||/^(COMMON_|AUTH_|ACCOUNT_|PERSONAL_SPACE_)/.test(data.code)||data.code==='FORBIDDEN'){
          const temporary=signedTransientCodes.has(data.code);
          const hint=temporary?readScopeHint(current.command,current.readStoreId,current.identitySession):null;
          const sameIdentity=current.identitySession===(global.TlhInventoryLogin?global.TlhInventoryLogin.getToken():global.liff?.getIDToken());
          if(sameIdentity&&current.readStoreId&&storeDenialCodes.has(data.code))explicitSelectionIdentity=current.identitySession;
          invalidateStoreContext(hint,temporary&&sameIdentity);
        }
        let rejection;
        if(current.command==='COMMAND'&&data.data!==''){try{rejection=JSON.parse(data.data);}catch{}}
        finish(null, {ok: false, code: data.code,...(rejection?{rejection}:{})}); return;
      }
      const value=JSON.parse(data.data);if(current.command==='ACCOUNT')recovery?.observeAccount(current.identitySession===(global.TlhInventoryLogin?global.TlhInventoryLogin.getToken():global.liff?.getIDToken())?value.actorAccountId:null);
      finish(null, {ok: true, value});
    } catch (_error) { /* 未検証の結果は表示せず、元の期限で失敗にする。 */ }
  });

  async function wireRequest(command, input = {}, expectedSession = null) {
    await ready;
    if (stopped) throw Error('PAGE_CLOSED');
    if(!configured)throw Error('LOGIN_UNAVAILABLE');
    const control=command==='DEVICE'&&device?.hasKey();
    if ((!control&&!['ACCOUNT','TENANT','READ','COMMAND','STATUS'].includes(command)) || pending) throw Error('BUSY');
    const idToken = global.TlhInventoryLogin?global.TlhInventoryLogin.getToken():global.liff.getIDToken();
    if(expectedSession!==null&&idToken!==expectedSession){invalidateStoreContext();throw Error('AUTH_REQUIRED');}
    if (!control&&(!idToken || !global.TlhInventoryLogin&&!global.liff.isLoggedIn())) {invalidateStoreContext();showLogin(); throw Error('AUTH_REQUIRED');}
    const hint=readScopeHint(command,input.storeId,idToken);
    if(navigator.onLine===false){invalidateStoreContext(hint,true);throw Error('OFFLINE');}
    return new Promise((resolve, reject) => {
      const current = {command, readStoreId:hint?.storeId??null, identitySession:idToken, nonce: random(16), responseKey: random(32), resolve, reject};
      pending = current;
      if(['ACCOUNT','READ'].includes(command))current.finishTiming=global.TlhInventoryTiming?.start(command==='ACCOUNT'?'initial-read':'refresh-read');
      current.timer = setTimeout(() => finish('RPC_TIMEOUT'), 45000);
      // 署名の計算中もpendingを保持。停止後や期限後の命令を送らない。
      async function submit(){
      const form = document.createElement('form');
      form.method = 'POST';form.action = config.apiUrl;form.target = frame.name;form.hidden = true;
      const fields={action:'inventoryEmployeeV1',command,input:JSON.stringify(input),nonce:current.nonce,responseKey:current.responseKey};
      fields.idToken=device?.hasKey()?await device.proof(fields):(global.TlhStaff?.token()===idToken?global.TlhStaff.proof():idToken);
      if(stopped||current!==pending)return;
      for (const [name, value] of Object.entries(fields)) {
        const field = document.createElement('input');field.type = 'hidden';field.name = name;field.value = value;form.appendChild(field);
      }
      document.body.appendChild(form);
      try {form.submit();} catch (_error) {finish('RPC_FAILED');} finally {form.remove();}
      }
      submit().catch(()=>{if(pending===current)finish('RPC_FAILED');});
    });
  }

  const recovery=config?.recoveryRequired===true?global.TlhInventoryOperationRecovery?.create(wireRequest,()=>global.TlhInventoryLogin?global.TlhInventoryLogin.getToken():global.liff?.getIDToken()):null;
  async function request(command,input={}){
    if(command==='COMMAND'&&config?.recoveryRequired===true)return recovery?recovery.execute(input):{ok:false,code:'RECOVERY_UNAVAILABLE'};
    return wireRequest(command,input);
  }

  global.addEventListener('pagehide', () => {
    stopped = true;finish('PAGE_CLOSED');login.hidden = true;explicitSelectionIdentity=null;storeContext=null;selectedStore=null;readRouteHint=null;contextIdentity=null;clearStoreView();contextHost()?.replaceChildren();
    for (const id of ['cards','logs','lines']) document.getElementById(id).replaceChildren();
    document.getElementById('status').textContent = '';
  });
  global.addEventListener('pageshow', event => {if (event.persisted) global.location.reload();});
  // 店舗選択はページ内だけに保持。選択したID自体は権限の証拠にならない。
  let storeContext=null, selectedStore=null, contextBusy=false, uncertainTenant=false, readRouteHint=null,contextIdentity=null,interruptedReceivingStore=null,explicitSelectionIdentity=null;
  const contextHost=()=>document.getElementById('inventory-stores');
  const node=(tag,text='')=>{const n=document.createElement(tag);n.textContent=text;n.dataset.tenant='true';return n;};
  const status=(text,code='')=>{if(global.TlhInventoryStatus)global.TlhInventoryStatus.show(text,code);else document.getElementById('status').textContent=text;};
  function invalidateStoreContext(hint=null,temporaryFailure=false){
    const token=global.TlhInventoryLogin?global.TlhInventoryLogin.getToken():global.liff?.getIDToken();
    // This preserves only the same session's inactive receiving draft on a transient failure, never the view or authority.
    // Keep the identity witness even when selection is cleared so a later token change still scrubs that draft.
    const previousStore=selectedStore||interruptedReceivingStore;
    const sameIdentityHint=hint?.identity===token?hint:null;
    const transient=temporaryFailure&&Boolean(previousStore&&token&&contextIdentity===token&&(!sameIdentityHint||sameIdentityHint.storeId===previousStore));
    if(transient)interruptedReceivingStore=previousStore;
    storeContext=null;selectedStore=null;if(!transient)contextIdentity=null;
    readRouteHint=sameIdentityHint;clearStoreView(transient);contextHost()?.replaceChildren();
  }
  function readSelection(){
    const identity=global.TlhInventoryLogin?global.TlhInventoryLogin.getToken():global.liff?.getIDToken();
    if(explicitSelectionIdentity!==identity)explicitSelectionIdentity=null;
    if(readRouteHint&&readRouteHint.identity!==identity||contextIdentity&&contextIdentity!==identity)invalidateStoreContext();
    return selectedStore||readRouteHint?.storeId||null;
  }
  function clearStoreView(transient=false){
    if(!transient)interruptedReceivingStore=null;
    global.TlhInventoryView?.invalidate?.({transient});
    for(const id of ['cards','logs','lines','catalog-content','stock-workspaces','overview'])document.getElementById(id)?.replaceChildren();
  }
  function renderStores(){
    const host=contextHost();if(!host||!storeContext)return;host.replaceChildren();
    const label=node('label','利用する在庫'),select=node('select');select.appendChild(new Option('在庫を選択してください',''));
    for(const store of storeContext.stores)select.appendChild(new Option((store.spaceType==='PERSONAL'||store.role==='PERSONAL'?'個人用：':'店舗：')+store.name,store.id));select.value=selectedStore||'';label.appendChild(select);host.appendChild(label);
    select.onchange=()=>{if(contextBusy||pending||uncertainTenant){select.value=selectedStore||'';return;}if(selectedStore&&select.value!==selectedStore&&!global.confirm('在庫を切り替えると、保存していない入力は消えます。切り替えますか？')){select.value=selectedStore;return;}selectedStore=select.value||null;if(selectedStore)explicitSelectionIdentity=null;readRouteHint=null;storeContext=null;clearStoreView();host.replaceChildren();document.getElementById('refresh').click();};
    if(storeContext.canCreatePersonal===true){const personal=node('button','自分の在庫を始める');personal.onclick=()=>contextAction({action:'PERSONAL_CREATE'});host.appendChild(personal);host.appendChild(node('p','会社への所属がなくても、自分だけの在庫を使えます。'));}
    const selected=storeContext.stores.find(s=>s.id===selectedStore);
    if(selected&&(selected.spaceType==='PERSONAL'||selected.role==='PERSONAL')){host.appendChild(node('p','本人専用の在庫です。会社・店舗とは分かれており、他の人は利用できません。'));return;}
    if(storeContext.commonUnavailable)host.appendChild(node('p','共通所属の接続を確認できない店舗があります。従来店舗は引き続き利用できます。'));
    if(storeContext.membershipMode==='COMMON_V1'){host.appendChild(node('p','店舗・所属の変更は管理者に依頼してください。'));return;}
    const details=node('details'),summary=node('summary',storeContext.canCreateStore===false?'招待コードで参加':'店舗を作成・招待コードで参加');details.appendChild(summary);host.appendChild(details);
    if(storeContext.canCreateStore!==false){
    const name=node('input');name.placeholder='新しく作る店舗の名前';name.maxLength=100;details.appendChild(name);
    const create=node('button','新しい店舗を作成');create.onclick=()=>{if(!name.value.trim()){status('店舗名を入力してください。');return;}contextAction({action:'CREATE',storeId:'store-'+crypto.randomUUID(),name:name.value});};details.appendChild(create);
    }
    const code=node('input');code.placeholder='管理者から受け取った招待コード';code.maxLength=48;details.appendChild(code);
    const join=node('button','招待された店舗に参加');join.onclick=()=>contextAction({action:'JOIN',code:code.value.trim()});details.appendChild(join);
    const owner=storeContext.stores.find(s=>s.id===selectedStore)?.role==='OWNER';
    if(owner){
      const manage=node('details');manage.appendChild(node('summary','この店舗のメンバー・招待'));host.appendChild(manage);
      const help=node('p','招待コードは7日間・1人1回限りです。参加させる人にだけ共有してください。WorkTimeの所属は変更しません。');manage.appendChild(help);
      const invite=node('button','メンバー招待コードを作る');invite.onclick=()=>{
        const value=random(24);contextAction({action:'INVITE',storeId:selectedStore,code:value},value);
      };manage.appendChild(invite);
      const read=node('button','メンバーと有効な招待を確認');read.onclick=async()=>{
        if(contextBusy)return;contextBusy=true;
        try{const reply=await request('ACCOUNT',{storeId:selectedStore});if(!reply.ok)throw Error();storeContext=reply.value;renderStores();}
        catch{status('メンバー情報を確認できませんでした。');}finally{contextBusy=false;}
      };manage.appendChild(read);
      for(const member of storeContext.members||[]){
        const row=node('p',member.name+' ／'+(member.role==='OWNER'?'管理者':'メンバー'));manage.appendChild(row);
        if(member.role!=='OWNER'){const remove=node('button','このメンバーの参加を解除');remove.onclick=()=>{if(global.confirm('この店舗の在庫情報へアクセスできなくなります。参加を解除しますか？'))contextAction({action:'REMOVE',storeId:selectedStore,userId:member.userId});};manage.appendChild(remove);}
      }
      for(const invite of storeContext.invitations||[]){const revoke=node('button','招待を無効にする（期限 '+invite.expiresAt.slice(0,10)+'）');revoke.onclick=()=>contextAction({action:'REVOKE',storeId:selectedStore,inviteId:invite.id});manage.appendChild(revoke);}
    }
  }
  // refresh.click() の同期呼出し中だけ受け渡す。クリックが無視された場合も
  // finally で捨てるため、次の手動更新・別の本人・別店舗へは持ち越さない。
  let tenantHandoff=null;
  function showTenantResult(value,command,identity,invitationCode){
    const current=global.TlhInventoryLogin?global.TlhInventoryLogin.getToken():global.liff?.getIDToken();
    if(stopped||!identity||current!==identity||(contextIdentity&&identity!==contextIdentity)){
      invalidateStoreContext();return;
    }
    // タイムアウトで消えた画面の本人情報は、同一セッションの署名済み再確認でのみ復元する。
    contextIdentity=identity;readRouteHint=null;
    const {view,...context}=value;
    storeContext=context;selectedStore=context.storeId||selectedStore;renderStores();
    if(invitationCode){
      const output=node('p','招待コード（この画面を閉じると再表示できません）：'+invitationCode);contextHost()?.appendChild(output);
      status('招待を作成しました。コードを招待する人に共有してください。');return;
    }
    clearStoreView();
    if(view&&['PERSONAL_CREATE','CREATE','JOIN'].includes(command.action)&&context.operationId===command.operationId&&
       validStoreId(context.storeId)&&view.storeId===context.storeId&&context.stores.some(s=>s.id===context.storeId)){
      tenantHandoff={identity,view};
    }
    try{document.getElementById('refresh').click();}finally{tenantHandoff=null;}
  }
  async function contextAction(input,invitationCode){
    if(contextBusy||uncertainTenant||!contextIdentity)return;contextBusy=true;status('店舗情報を保存しています…');
    const command={...input,operationId:crypto.randomUUID()};
    const identity=contextIdentity;
    try{
      const reply=await wireRequest('TENANT',command,identity);
      if(!reply.ok){status(reply.code==='INVALID_INVITATION'?'招待コードが無効・使用済み・期限切れです。':reply.code==='FORBIDDEN'?'この操作を行う権限がありません。':'店舗情報を保存できませんでした。');return;}
      showTenantResult(reply.value,command,identity,invitationCode);
    }catch(error){
      if(error.message==='AUTH_REQUIRED'){status('ログイン状態を確認して、最新の記録を読み直してください。');return;}
      uncertainTenant=true;
      status('店舗操作の結果を確認できません。同じ操作を確認するまで、作成や参加を繰り返さないでください。','TENANT_SAVE_UNKNOWN');
      const retry=node('button','同じ店舗操作の結果を確認');
      retry.onclick=async()=>{try{const reply=await wireRequest('TENANT',command,identity);if(!reply.ok){status('操作を確認できませんでした。');return;}uncertainTenant=false;showTenantResult(reply.value,command,identity,invitationCode);}catch{status('接続を確認して、同じ操作をもう一度確認してください。');}};
      contextHost()?.appendChild(retry);
    }finally{contextBusy=false;}
  }
  async function readViewOnce(requestedSelection,scoped){
    const readIdentity=global.TlhInventoryLogin?global.TlhInventoryLogin.getToken():global.liff?.getIDToken();
    // A verified denial of the prior store requires an explicit new choice, not fallback to a default store.
    const chooseExplicitly=!scoped&&!requestedSelection&&readIdentity&&explicitSelectionIdentity===readIdentity;
    if(!storeContext||(scoped&&selectedStore!==requestedSelection)){const reply=await request('ACCOUNT',{includeView:!chooseExplicitly,...(requestedSelection?{storeId:requestedSelection}:{})});if(!reply.ok)return reply;
      if(readIdentity!==(global.TlhInventoryLogin?global.TlhInventoryLogin.getToken():global.liff?.getIDToken())){invalidateStoreContext();return {ok:false,code:'AUTH_REQUIRED'};}
      // この応答の在庫だけを直ちに使う。後の再読込では必ずREADで認証と在庫を照会し直す。
      const initialView=reply.value.view;
      const {view:_view,...context}=reply.value;storeContext=context;
      selectedStore=requestedSelection?(storeContext.stores.some(s=>s.id===requestedSelection)?requestedSelection:null):chooseExplicitly?null:storeContext.stores.length===1?storeContext.stores[0].id:storeContext.stores.some(s=>s.id==='demo-shop')?'demo-shop':null;readRouteHint=null;contextIdentity=readIdentity;
      if(interruptedReceivingStore&&selectedStore&&interruptedReceivingStore!==selectedStore)clearStoreView();
      renderStores();
      if(initialView&&initialView.storeId===selectedStore)return {ok:true,value:initialView};}
    if(!selectedStore){clearStoreView();return {ok:false,code:'STORE_SELECTION_REQUIRED'};}
    const readStoreId=selectedStore;
    const result=await request('READ',{storeId:readStoreId});
    if(readIdentity!==(global.TlhInventoryLogin?global.TlhInventoryLogin.getToken():global.liff?.getIDToken())){invalidateStoreContext();return {ok:false,code:'AUTH_REQUIRED'};}
    if(result.ok&&result.value?.storeId!==readStoreId){invalidateStoreContext();return {ok:false,code:'STORE_SELECTION_REQUIRED'};}
    return result;
  }

  // Only equivalent read callers join. No writes, identity changes or cross-store reuse.
  let activeViewRead=null;
  function readView(preferredStoreId){
    const identity=global.TlhInventoryLogin?global.TlhInventoryLogin.getToken():global.liff?.getIDToken();
    const current=readSelection(),scoped=preferredStoreId!==undefined;
    if(scoped&&!validStoreId(preferredStoreId))return Promise.resolve({ok:false,code:'STORE_SELECTION_REQUIRED'});
    const selection=scoped?preferredStoreId:current;
    if(tenantHandoff&&!activeViewRead&&!scoped&&!stopped&&identity===tenantHandoff.identity&&
       identity===contextIdentity&&selection===tenantHandoff.view.storeId){
      const {view}=tenantHandoff;tenantHandoff=null;
      return Promise.resolve({ok:true,value:view});
    }
    if(activeViewRead){
      if(!stopped&&activeViewRead.identity===identity&&activeViewRead.selection===selection&&activeViewRead.scoped===scoped)return activeViewRead.promise;
      return Promise.reject(Error('BUSY'));
    }
    const job={identity,selection,scoped,promise:null};
    job.promise=readViewOnce(selection,scoped).finally(()=>{if(activeViewRead===job)activeViewRead=null;});
    activeViewRead=job;return job.promise;
  }

  // 未ログインは通常の開始状態。画面はこの時点ではACCOUNT/READを送らない。
  const requiresLogin=()=>Boolean(global.TlhInventoryLogin&&!global.TlhInventoryLogin.getToken());
  async function confirmPending(){
    if(!recovery)return {ok:false,code:'RECOVERY_UNAVAILABLE'};
    const identity=global.TlhInventoryLogin?global.TlhInventoryLogin.getToken():global.liff?.getIDToken();
    const result=await recovery.check();
    const current=global.TlhInventoryLogin?global.TlhInventoryLogin.getToken():global.liff?.getIDToken();
    if(result.code==='RECOVERY_SAVED'&&identity!==current)return {ok:false,code:'AUTH_REQUIRED'};
    return result;
  }
  global.TlhInventory = Object.freeze({sameTabVersion:1,request,readView,requiresLogin,confirmPending,hasPendingReceipt:()=>recovery?.hasPendingReceipt()===true});
})(window);
