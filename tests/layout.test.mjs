/**
 * UI1の全controller+実HTMLのID契約を偽DOM/偽LIFFで検査。Googleへ接続しない。
 * HTMLからID/pane fixture→既存全script/起動→tab/拒否応答。削除時は配置替えによるDOM欠落を見逃す。
 * 暗号はNode標準を使用。見た目/実LINEの成功は別途確認する。改造はlayout/HTML/READMEを同期。
 */
import test from 'node:test';
import {sampleAccountInfo} from './helpers/account-info-harness.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { webcrypto, createHmac } from 'node:crypto';

const html = fs.readFileSync(new URL('../software/worktime/index.html', import.meta.url), 'utf8');
const layout = fs.readFileSync(new URL('../workforce/layout.js', import.meta.url), 'utf8');
async function harness({ loggedIn = true, proof = 'fake.jwt.proof', inClient = true, initFailure = false, loginFailure = false, initGate = null, legacyMore = false } = {}) {
  const loginCalls=[];let reloads=0, initCalls=0;
  const nodes = new Map(), panes = [], handlers = {}, sent = [], wire = [], timers = new Map(); let timer = 0, focused = '';
  const observers=new Set();class Observer{constructor(fn){this.fn=fn;}observe(n){this.node=n;observers.add(this);}disconnect(){observers.delete(this);}}
  // 既知の二重引用ID属性をfixtureにするだけ。HTML構文/親子関係/描画の検証ではない。
  for (const match of html.matchAll(/<[a-z][a-z0-9-]*\b([^<>]*\bid="([^"]+)"[^<>]*)>/gi)) {
    const attrs = match[1], id = match[2]; assert.ok(!nodes.has(id), 'duplicate DOM id: ' + id);
    const pane = attrs.match(/data-workforce-pane="([^"]+)"/);
    const node = { id, hidden: /\bhidden\b/.test(attrs), disabled: /\bdisabled\b/.test(attrs), value: '', textContent: '', events: {}, contentWindow:{},
      dataset: pane ? { workforcePane: pane[1] } : {}, attributes: {},classList:{toggle(){}},after(){},
      addEventListener(type, fn) { this.events[type] = fn; },
      setAttribute(name, value) { this.attributes[name] = value;for(const o of observers)if(o.node===this)queueMicrotask(()=>{if(observers.has(o))o.fn();}); },getAttribute(name){return this.attributes[name]??null;},click(){if(!this.disabled)this.events.click?.();},children:[],replaceChildren(){this.children=[];},appendChild(child){this.children.push(child);}, querySelectorAll(){return [];},removeAttribute(name){delete this.attributes[name];},focus() { focused = id; } };
    nodes.set(id, node); if (pane) panes.push(node);
  }
  const node = id => { assert.ok(nodes.has(id), 'missing actual DOM id: ' + id); return nodes.get(id); };
  node('journal-mode').value='self'; // 実HTMLの唯一のoptionが初期選択される。
  const diagnostics = { open: false };
  const context = { crypto: webcrypto, Uint8Array, TextEncoder, URL,MutationObserver:Observer,
    location: { href:'https://tealabhokkaido.com/software/worktime/',origin: 'https://tealabhokkaido.com', pathname: '/software/worktime/',reload(){reloads++;} },
    confirm: () => false,
    liff: { init: async () => {initCalls++;if(initFailure)throw Error('fixture init failure');if(initGate)await initGate;}, isLoggedIn: () => loggedIn, isInClient: () => inClient, getIDToken: () => proof,
      login(options){loginCalls.push(JSON.parse(JSON.stringify(options)));if(loginFailure)throw Error('fixture login failure');} },
    setTimeout(fn,ms) { const id = ++timer; timers.set(id, Object.assign(()=>{timers.delete(id);fn();},{ms})); return id; }, clearTimeout(id) { timers.delete(id); },
    addEventListener(type, fn) { (handlers[type] ||= []).push(fn); },
    document: { getElementById: node,
      querySelectorAll(selector) { if(selector==='[role="status"], [id$="-status"]')return [...nodes.values()].filter(n=>n.id.endsWith('-status'));if(['[data-approval-badge]','[data-current-workplace]'].includes(selector))return [];assert.equal(selector, '[data-workforce-pane]'); return panes; },
      querySelector(selector) { assert.equal(selector, '.diagnostics'); return diagnostics; },
      body: { appendChild() {} }, createElement() { return { children: [],getAttribute(k){return this[k];},
        appendChild(child) { this.children.push(child); }, remove() {},
        submit() { const request=Object.fromEntries(this.children.map(child=>[child.name,child.value]));wire.push(request);if(request.action==='bridgeReadHomeV1')sent.push(...JSON.parse(request.requests));else sent.push(request); } }; } },
    fetch() { throw Error('unexpected network'); },
  };
  context.window = context; context.top = context;
  // Evaluate the actual classic-script document order, including early LIFF kickoff.
  for(const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)){
    const src=match[1].match(/\bsrc="([^"?]+)(?:\?[^"]*)?"/)?.[1];
    if(src?.startsWith('https:'))continue;
    if(src){const localPath=src.startsWith('/')?'..'+src:'../workforce/'+src;
      vm.runInNewContext(fs.readFileSync(new URL(localPath, import.meta.url), 'utf8'), context);}
    else vm.runInNewContext(match[2],context);
    // Older home transport in the browser cache: retain the three individual readers.
    if(legacyMore&&src?.includes('home-read.js')){
      const old=context.TlhHomeRead;
      context.TlhHomeRead={init(opts){const {profile,...rest}=old.init(opts);return rest;}};
    }
    await Promise.resolve();
  }
  await new Promise(resolve => setImmediate(resolve));
  return { node, panes, context, diagnostics, sent, wire, timers,loginCalls,reloads:()=>reloads,initCalls:()=>initCalls, focused: () => focused,
    depart(){for(const fn of handlers.pagehide||[])fn();},
    click(id) { node(id).events.click(); },
    userClick(id) {
      const target=node(id);if(target.disabled)return;
      let blocked=false;
      for(const fn of handlers.click||[])fn({target,stopImmediatePropagation(){blocked=true;}});
      if(!blocked)target.click();
    },
    key(id, key) { let prevented = false; node(id).events.keydown({ key, preventDefault() { prevented = true; } }); return prevented; },
    async replyAccess(code='STAFF_ADMIN_READY',punchCode='PUNCH_DISABLED') {
      const batch=wire.find(r=>r.action==='bridgeReadHomeV1');if(!batch)return;
      const replies=JSON.parse(batch.requests).map(r=>{
        const data={type:r.action==='bridgeCheckStaffEnrollment'?'TLH_BRIDGE_STAFF_ENROLLMENT':r.action==='bridgeGetPunchReadiness'?'TLH_BRIDGE_PUNCH':'TLH_BRIDGE_ATTENDANCE_JOURNAL',nonce:r.nonce,action:r.action,
          code:r.action==='bridgeCheckStaffEnrollment'?code:r.action==='bridgeGetPunchReadiness'?punchCode:'JOURNAL_UNAVAILABLE'};
        if(r.action==='bridgeGetPunchReadiness')data.revision='';if(r.action==='bridgeGetAttendanceJournalV2')data.journal='';
        data.mac=createHmac('sha256',r.responseKey).update(Object.values(data).join('\n')).digest('hex');return data;
      });
      const data={type:'TLH_BRIDGE_READ_HOME_V1',nonce:batch.nonce,action:batch.action,code:'READ_HOME_READY',replies:JSON.stringify(replies)};
      data.mac=createHmac('sha256',batch.responseKey).update(Object.values(data).join('\n')).digest('hex');
      for(const fn of handlers.message)await fn({origin:'null',source:node('home-read-frame').contentWindow,data});
      // Await the actual WebCrypto completion, not a machine-speed-dependent number of event-loop turns.
      const deadline=Date.now()+2000;while(['admin-access-status','punch-status','journal-status'].some(id=>node(id).getAttribute('aria-busy')==='true')){assert.ok(Date.now()<deadline,'startup child verification did not settle');await new Promise(resolve=>setTimeout(resolve,1));}
      await new Promise(resolve=>setImmediate(resolve));
    },
    async replyProfile(mode='success'){
      const batch=wire.findLast(r=>r.action==='bridgeReadHomeV1'),[r]=JSON.parse(batch.requests);
      assert.equal(r.action,'bridgeReadMyProfileV1');
      const sign=(value,key)=>({...value,mac:createHmac('sha256',key).update(Object.values(value).join('\n')).digest('hex')});
      const account=sign({type:'TLH_BRIDGE_ACCOUNT_INFO',nonce:r.nonce,action:'bridgeGetAccountInfo',code:'ACCOUNT_INFO_READY',info:JSON.stringify(sampleAccountInfo())},r.responseKey);
      const common=sign({type:'TLH_COMMON_AFFILIATION_V1',phase:'READ_SELF',nonce:r.commonNonce,
        code:mode==='unavailable'?'COMMON_AFFILIATION_NOT_READY':'COMMON_AFFILIATION_READY',
        data:mode==='unavailable'?'':JSON.stringify({version:1,account:{accountId:'usr_fixture',status:'ACTIVE',linkedProviders:['LINE']},memberships:[],readAtUtc:'2026-12-01T00:00:00.000Z',authorityRevision:'a'.repeat(64)})},r.commonKey);
      const company=sign({type:'TLH_COMPANY_EMPLOYMENT_V1',phase:'READ_COMPANIES',organizationId:'',nonce:r.companyNonce,code:'COMPANY_EMPLOYMENT_COMPANIES_READY',
        data:JSON.stringify({version:1,accountId:mode==='other'?'usr_else':'usr_fixture',companies:[{organizationId:'orgA',name:'架空会社'}]})},r.companyKey);
      if(mode==='corrupt')common.mac='0'.repeat(64);
      const data=sign({type:'TLH_BRIDGE_READ_HOME_V1',nonce:batch.nonce,action:batch.action,
        code:mode==='login'?'LINE_VERIFY_REJECTED':mode==='server'?'READ_HOME_UNAVAILABLE':'READ_HOME_READY',
        replies:JSON.stringify([{action:r.action,nonce:r.nonce,account,common,company}])},batch.responseKey);
      for(const fn of handlers.message)await fn({origin:'null',source:node('home-read-frame').contentWindow,data});
      const limit=Date.now()+2000;
      while(node('account-info-status').getAttribute('aria-busy')==='true'){
        assert.ok(Date.now()<limit,'profile failed to settle');await new Promise(resolve=>setTimeout(resolve,1));
      }
      await new Promise(resolve=>setImmediate(resolve));
    },
    async replyAccount(code='ACCOUNT_INFO_READY'){
      const request=sent.findLast(r=>r.action==='bridgeGetAccountInfo'),data={type:'TLH_BRIDGE_ACCOUNT_INFO',action:request.action,nonce:request.nonce,code,info:code==='ACCOUNT_INFO_READY'?JSON.stringify(sampleAccountInfo()):''};
      data.mac=createHmac('sha256',request.responseKey).update([data.type,data.nonce,data.action,data.code,data.info].join('\n')).digest('hex');
      for(const fn of handlers.message)await fn({origin:'null',source:node('account-info-frame').contentWindow,data});
      await new Promise(resolve=>setImmediate(resolve));
    },
    async replyJournalError(){
      const request=sent.findLast(r=>r.action==='bridgeGetAttendanceJournalV2'),data={type:'TLH_BRIDGE_ATTENDANCE_JOURNAL',action:request.action,nonce:request.nonce,code:'JOURNAL_UNAVAILABLE',journal:''};
      data.mac=createHmac('sha256',request.responseKey).update([data.type,data.nonce,data.action,data.code,data.journal].join('\n')).digest('hex');
      for(const fn of handlers.message)await fn({origin:'null',source:node('journal-frame').contentWindow,data});
      await new Promise(resolve=>setImmediate(resolve));
    },
  };
}

test('startup makes one POST for role, punch and today; employee denial keeps management closed',async()=>{
 const h=await harness();assert.equal(h.wire.length,1);assert.equal(h.wire[0].action,'bridgeReadHomeV1');
 assert.deepEqual(h.sent.map(r=>r.action),['bridgeCheckStaffEnrollment','bridgeGetPunchReadiness','bridgeGetAttendanceJournalV2']);
 assert.equal(h.node('manager-tab').disabled,true);await h.replyAccess('TLH_ADMIN_REQUIRED');assert.equal(h.wire.length,1);
 assert.equal(h.node('manager-tab').disabled,true);assert.equal(h.node('punch-status').textContent,'打刻受付は停止中です。');
 assert.equal(h.node('journal-status').attributes['aria-busy'],'false');
 for(const id of ['punch-in','punch-out','punch-break-start','punch-break-end'])assert.equal(h.node(id).hidden,true);
});
test('admin overview waits for the startup batch; timeout closes management and never retries writes',async()=>{
 const h=await harness();await h.replyAccess();assert.equal(h.wire.length,1);
 const notices=[...h.timers.values()].filter(fn=>fn.ms===1000);
 assert.equal(notices.length,1);notices[0]();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(h.wire.length,2);assert.equal(h.wire[1].action,'bridgeGetAdminOverview');
 const failed=await harness();for(const fn of [...failed.timers.values()])fn();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(failed.node('manager-tab').disabled,true);assert.equal(failed.wire.length,1);assert.ok(failed.sent.every(r=>r.action!=='bridgeRecordPunch'));
});

test('the actual notification and a single record batch use distinct requests before either completes',async()=>{
 const h=await harness();await h.replyAccess();
 [...h.timers.values()].find(fn=>fn.ms===1000)();await new Promise(resolve=>setImmediate(resolve));
 h.click('records-tab');await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(h.wire.map(r=>r.action),['bridgeReadHomeV1','bridgeGetAdminOverview','bridgeReadHomeV1']);
 assert.equal(JSON.parse(h.wire[2].requests).length,2);
 assert.equal(h.node('admin-overview-status').getAttribute('aria-busy'),'true');
});
test('More first view submits one scoped request, tab return submits none, manual updates stay separate',async()=>{
 const h=await harness();h.click('more-tab');await h.replyAccess('TLH_ADMIN_REQUIRED');
 assert.deepEqual(h.wire.map(r=>r.action),['bridgeReadHomeV1','bridgeReadHomeV1']);
 const p=h.wire[1];assert.ok(p.organizationId&&p.workplaceId);assert.equal(JSON.parse(p.requests).length,1);
 await h.replyProfile();
 assert.equal(h.node('account-info-result').hidden,false);
 assert.match(h.node('account-info-fields').children.map(n=>n.textContent).join(' '),/INFO001/);
 assert.ok(h.node('common-self-result').children.length);
 assert.equal(h.node('company-self-company').disabled,false);
 h.click('employee-tab');h.click('more-tab');await new Promise(resolve=>setImmediate(resolve));
 assert.equal(h.wire.length,2);h.userClick('account-info-check');await h.replyAccount();
 assert.equal(h.wire.length,3);assert.equal(h.wire.at(-1).action,'bridgeGetAccountInfo');
 h.node('company-self-company').value='orgA';h.node('company-self-company').events.change();
 assert.equal(h.wire.at(-1).phase,'READ_SELF');assert.equal(h.wire.at(-1).organizationId,'orgA');
});
for(const mode of ['corrupt','other','login','proof','leave','timeout','unavailable','server'])test('More signed batch handles '+mode,async()=>{
 const h=await harness();h.click('more-tab');await h.replyAccess('TLH_ADMIN_REQUIRED');
 if(mode==='proof')h.context.liff.getIDToken=()=> 'changed.jwt.proof';
 if(mode==='leave')h.depart();
 if(mode==='timeout')for(const fn of [...h.timers.values()])fn();
 await h.replyProfile(mode);
 assert.equal(h.node('manager-tab').disabled,true);
 assert.equal(h.node('account-info-result').hidden,mode!=='unavailable');
 assert.equal(h.node('company-self-company').disabled,mode!=='unavailable');
 assert.equal(h.node('common-self-result').children.length,0);
 if(mode==='login')assert.equal(h.node('account-info-login').hidden,false);
 const reason={server:/サーバー/,proof:/ログイン情報が変わり/,timeout:/30秒/,corrupt:/共通所属の署名/,other:/会社一覧を照合/}[mode];
 if(reason){
  const status=h.node('account-info-status').textContent;
  assert.match(status,reason);assert.doesNotMatch(status,/usr_|jwt|架空|INFO001/);
  assert.equal(h.node('account-info-check').disabled,false);
 }
 assert.equal(h.wire.length,2);
});
test('More repeated update taps wait for the batch once and only refresh the requested field',async()=>{
 const h=await harness();h.click('more-tab');await h.replyAccess('TLH_ADMIN_REQUIRED');
 for(let i=0;i<10;i++)h.userClick('common-self-check');
 assert.equal(h.wire.length,2);await h.replyProfile();
 assert.deepEqual(h.wire.slice(2).map(r=>r.action),['bridgeCommonAffiliationV1']);
});

test('Older transport: More sends one real form at a time, continues after timeout and refreshes only the chosen section',async()=>{
 const h=await harness({legacyMore:true});h.click('more-tab');await h.replyAccess('TLH_ADMIN_REQUIRED');
 const actions=()=>h.wire.slice(1).map(r=>r.action);
 const expected=['bridgeGetAccountInfo','bridgeCommonAffiliationV1','bridgeCompanyEmploymentV1'];
 assert.deepEqual(actions(),expected.slice(0,1));
 await h.replyAccount();assert.deepEqual(actions(),expected.slice(0,2));
 for(const section of ['common-self','company-self']){
   assert.equal(h.node(section+'-status').getAttribute('aria-busy'),'true');
   const timeout=[...h.timers.values()].find(fn=>fn.ms===30000);assert.ok(timeout);timeout();
   await new Promise(resolve=>setImmediate(resolve));assert.deepEqual(actions(),expected);
 }
 h.click('account-info-check');await h.replyAccount();
 assert.deepEqual(actions(),[...expected,expected[0]]);
});

test('Older transport: More queues repeated taps once even while a different manual refresh is pending',async()=>{
 const h=await harness({legacyMore:true});h.click('more-tab');await h.replyAccess('TLH_ADMIN_REQUIRED');
 const tick=()=>new Promise(resolve=>setImmediate(resolve));
 const expire=async()=>{[...h.timers.values()].find(fn=>fn.ms===30000)();await tick();};
 for(let i=0;i<10;i++)h.userClick('company-self-check');
 assert.equal(h.wire.length,2);
 await h.replyAccount();await expire();await expire();
 assert.equal(h.wire.length,4);
 h.userClick('common-self-check');
 for(let i=0;i<10;i++)h.userClick('account-info-check');
 assert.equal(h.wire.length,5);await expire();await h.replyAccount();
 assert.deepEqual(h.wire.slice(4).map(r=>r.action),['bridgeCommonAffiliationV1','bridgeGetAccountInfo']);
});
test('Older transport: More tab loads own account inline once, reuses its result on return, and refreshes only by request',async()=>{
 const h=await harness({legacyMore:true});assert.equal(h.sent.filter(r=>r.action==='bridgeGetAccountInfo').length,0);
 h.click('more-tab');await h.replyAccess();
 assert.equal(h.sent.filter(r=>r.action==='bridgeGetAccountInfo').length,1);assert.equal(h.node('account-info-status').attributes['aria-busy'],'true');
 h.click('account-info-check');assert.equal(h.sent.filter(r=>r.action==='bridgeGetAccountInfo').length,1);
 await h.replyAccount();assert.equal(h.node('account-info-result').hidden,false);assert.match(h.node('account-info-fields').children.map(n=>n.textContent).join(' '),/INFO001/);
 h.click('employee-tab');h.click('more-tab');await new Promise(resolve=>setImmediate(resolve));assert.equal(h.sent.filter(r=>r.action==='bridgeGetAccountInfo').length,1);
 h.userClick('account-info-check');assert.equal(h.sent.filter(r=>r.action==='bridgeGetAccountInfo').length,1);
 for(let i=0;i<2;i++){[...h.timers.values()].find(fn=>fn.ms===30000)();await new Promise(resolve=>setImmediate(resolve));}
 assert.equal(h.sent.filter(r=>r.action==='bridgeGetAccountInfo').length,2);h.depart();await h.replyAccount();
 assert.equal(h.node('account-info-result').hidden,true);assert.equal(h.node('account-info-fields').children.length,0);
});

test('Older transport: More tab account failure offers a manual refresh without retry loops or enabling management',async()=>{
 const h=await harness({legacyMore:true});h.click('more-tab');await h.replyAccess('TLH_ADMIN_REQUIRED');await h.replyAccount('ACCOUNT_INFO_UNAVAILABLE');
 assert.equal(h.node('account-info-result').hidden,true);assert.equal(h.node('account-info-check').disabled,false);assert.equal(h.node('manager-tab').disabled,true);
 h.click('employee-tab');h.click('more-tab');await new Promise(resolve=>setImmediate(resolve));assert.equal(h.sent.filter(r=>r.action==='bridgeGetAccountInfo').length,1);
});

test('external first launch offers explicit LINE login without loops, saved tokens, or business requests',async()=>{
  const h=await harness({loggedIn:false,inClient:false});
  assert.equal(h.node('home-line-login').hidden,false);assert.equal(h.node('home-line-login').disabled,false);
  assert.equal(h.node('workforce-tabs').hidden,true);assert.equal(h.sent.length,0);assert.equal(h.loginCalls.length,0);
  h.context.location.search='?code=private';h.context.location.hash='#private';
  h.click('home-line-login');h.click('home-line-login');
  assert.deepEqual(h.loginCalls,[{redirectUri:'https://tealabhokkaido.com/software/worktime/'}]);
  assert.equal(h.sent.length,0);assert.equal(h.node('home-line-login').disabled,true);
  h.depart();h.click('home-line-login');assert.equal(h.loginCalls.length,1);
});

test('login return uses normal startup; SDK failure and LIFF-internal state never offer unsupported login',async()=>{
  const returned=await harness({inClient:false});
  assert.equal(returned.node('home-line-login').hidden,true);assert.equal(returned.loginCalls.length,0);
  assert.equal(returned.wire[0].action,'bridgeReadHomeV1');
  assert.equal(returned.sent.length,3);assert.equal(returned.node('manager-tab').disabled,true);await returned.replyAccess('TLH_ADMIN_REQUIRED');assert.equal(returned.wire.length,1);
  for(const options of [{loggedIn:false,inClient:true},{loggedIn:false,inClient:false,initFailure:true}]){
    const h=await harness(options);assert.equal(h.node('home-line-login').hidden,true);h.click('home-line-login');assert.equal(h.loginCalls.length,0);assert.equal(h.sent.length,0);
  }
  const failed=await harness({loggedIn:false,inClient:false,loginFailure:true});failed.click('home-line-login');
  assert.equal(failed.node('home-line-login').disabled,false);assert.equal(failed.sent.length,0);
});
test('tabs change only wrapper visibility, not permissions, pending values, command visibility or form content', async () => {
  const h = await harness();await h.replyAccess(); h.node('staff-issued-code').value = 'fake-private-draft'; h.node('staff-check').disabled = true;
  h.node('staff-status').textContent = '処理中です。';
  for (let count = 0; count < 3; count++) { h.click('manager-tab'); h.click('employee-tab'); }
  h.click('manager-tab');h.click('manager-employees-choice'); assert.equal(h.node('manager-registration-panel').hidden, false);
  assert.equal(h.node('employee-registration-panel').hidden, true); assert.equal(h.node('staff-admin').hidden, true);
  assert.equal(h.node('staff-issued-code').value, 'fake-private-draft'); assert.equal(h.node('staff-check').disabled, true);
  await new Promise(resolve=>setImmediate(resolve)); // 管理タブは時計を進めず即時に取得する。
  assert.equal(h.node('staff-status').textContent, '処理中です。'); assert.equal(h.sent.length,4);assert.equal(h.sent[3].action,'bridgeGetAdminOverview');
});
test('arrow/Home/End navigation maintains selected tab, focus and tab stop; other keys are untouched', async () => {
  const h = await harness();await h.replyAccess(); assert.equal(h.key('employee-tab', 'ArrowRight'), true); assert.equal(h.focused(), 'records-tab');
  assert.equal(h.node('records-tab').attributes['aria-selected'], 'true'); assert.equal(h.node('employee-tab').tabIndex, -1);
  assert.equal(h.key('manager-tab', 'Home'), true); assert.equal(h.focused(), 'employee-tab');
  assert.equal(h.key('employee-tab', 'End'), true); assert.equal(h.focused(), 'more-tab');
  assert.equal(h.key('more-tab', 'ArrowRight'), true); assert.equal(h.focused(), 'employee-tab');
  assert.equal(h.key('employee-tab', 'ArrowLeft'), true); assert.equal(h.focused(), 'more-tab');
  assert.equal(h.key('manager-tab', 'Tab'), false);
});
test('four destinations expose only their wrappers and queue lazy reads without duplicating pending requests', async () => {
  const h = await harness();await h.replyAccess();
  h.click('records-tab');assert.equal(h.node('records-work-panel').hidden,false);assert.equal(h.node('employee-work-panel').hidden,true);
  h.click('more-tab');assert.equal(h.node('employee-registration-panel').hidden,false);assert.equal(h.node('more-tools-panel').hidden,false);
  assert.equal(h.node('manager-registration-panel').hidden,true);assert.equal(h.node('records-work-panel').hidden,true);
  h.click('manager-tab');assert.equal(h.node('manager-tools-panel').hidden,false);assert.equal(h.node('more-tools-panel').hidden,true);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(h.sent.length,4);assert.equal(h.sent[3].action,'bridgeGetAdminOverview');
});

test('developer demo also separates manager issue/release from personal invitation claim',async()=>{
  const h=await harness();await h.replyAccess();h.click('manager-tab');assert.equal(h.node('manager-test-panel').hidden,false);assert.equal(h.node('more-tools-panel').hidden,true);
  const admin=html.slice(html.indexOf('<div id="manager-test-panel"'),html.indexOf('<div id="more-tools-panel"'));
  assert.match(admin,/id="demo-issue"/);assert.match(admin,/id="demo-release"/);assert.doesNotMatch(admin,/id="demo-claim"/);
  const personal=html.slice(html.indexOf('<section id="personal-demo-panel"'),html.indexOf('<section class="card" aria-live="polite">',html.indexOf('<section id="personal-demo-panel"')));
  assert.match(personal,/id="demo-claim"/);assert.doesNotMatch(personal,/id="demo-(?:issue|release)"/);
  h.click('more-tab');await new Promise(resolve=>setImmediate(resolve));
  assert.equal(h.node('manager-test-panel').hidden,true);assert.equal(h.node('more-tools-panel').hidden,false);assert.equal(h.sent.length,4);
  assert.equal(h.sent[3].action,'bridgeGetAdminOverview');
});
test('missing login or proof keeps business sections and nav closed, while diagnostics remain accessible', async () => {
  for (const options of [{ loggedIn: false }, { proof: '' }]) {
    const h = await harness(options); assert.equal(h.node('workforce-tabs').hidden, true);
    assert.equal(h.node('punch-section').hidden, true); assert.equal(h.diagnostics.open, true); assert.equal(h.sent.length, 0);
    h.click('manager-tab'); assert.equal(h.node('staff-section').hidden, true); assert.equal(h.node('maintenance-section').hidden, true);
  }
});
test('signed closed reception in startup stays closed through view changes and sends no punch',async()=>{
 const h=await harness();await h.replyAccess('TLH_ADMIN_REQUIRED');h.click('manager-tab');h.click('employee-tab');
 assert.equal(h.node('punch-status').textContent,'打刻受付は停止中です。');
 for(const id of ['punch-in','punch-out','punch-break-start','punch-break-end'])assert.equal(h.node(id).hidden,true);
 assert.equal(h.wire.length,1);assert.equal(h.sent.length,3);
});

test('layout source cannot send, store, authorize, expose secret values or overwrite controller controls', () => {
  assert.ok(!/\b(?:fetch|XMLHttpRequest|localStorage|sessionStorage|liff|crypto|submit|confirm)\s*[.(]/.test(layout));
  assert.ok(!/\.value\s*=|\.textContent\s*=/.test(layout));
  assert.match(layout,/tab\.disabled=!adminAllowed/);
  assert.ok(html.indexOf('id="punch-section"') < html.indexOf('id="daily-summary-section"'));
  assert.ok(html.indexOf('id="work-state-section"') > html.indexOf('<details class="diagnostics">'));
  assert.match(html, /id="staff-issued-code"[^>]*readonly/);
});
test('employee cannot click or keyboard into management and a thousand tab attempts send no extra requests',async()=>{
  const h=await harness();await h.replyAccess('TLH_ADMIN_REQUIRED');
  for(let i=0;i<1000;i++){h.click('manager-tab');h.key('records-tab','ArrowRight');}
  assert.equal(h.node('manager-tab').disabled,true);assert.equal(h.node('manager-tools-panel').hidden,true);
  assert.equal(h.node('manager-registration-panel').hidden,true);assert.equal(h.node('admin-demo-panel').hidden,true);
  assert.equal(h.focused(),'schedule-tab');assert.equal(h.node('schedule-admin-entry').hidden,true);assert.equal(h.sent.length,3);
});

test('employee shift and management shift remain separate even for an authorized manager',async()=>{
 const h=await harness();h.click('schedule-tab');assert.equal(h.node('schedule-work-panel').hidden,false);assert.equal(h.node('schedule-admin-entry').hidden,true);
 await h.replyAccess();assert.equal(h.node('schedule-admin-entry').hidden,true);assert.equal(h.node('manager-schedule-panel').hidden,true);
 h.click('manager-tab');assert.equal(h.node('manager-attendance-panel').hidden,false);assert.equal(h.node('schedule-admin-entry').hidden,true);
 h.click('manager-schedule-choice');assert.equal(h.node('manager-schedule-panel').hidden,false);assert.equal(h.node('schedule-admin-entry').hidden,false);assert.equal(h.node('schedule-work-panel').hidden,true);
 h.click('schedule-tab');assert.equal(h.node('schedule-work-panel').hidden,false);assert.equal(h.node('schedule-admin-entry').hidden,true);
 const employee=html.slice(html.indexOf('<!-- schedule-workspace:start -->'),html.indexOf('<!-- schedule-workspace:end -->'));
 const manager=html.slice(html.indexOf('<!-- schedule-management:start -->'),html.indexOf('<!-- schedule-management:end -->'));
 for(const id of ['schedule-calendar','schedule-editor','schedule-request-deadline'])assert.match(employee,new RegExp('id="'+id+'"'));
 for(const id of ['schedule-management-sheet-create','schedule-management-requests','schedule-management-deadline-save','schedule-management-publish']){assert.doesNotMatch(employee,new RegExp('id="'+id+'"'));assert.match(manager,new RegExp('id="'+id+'"'));}
 assert.doesNotMatch(manager,/id="schedule-editor"|id="schedule-request-deadline"/);
});

test('leaving closes the shift administration entry; late authorization cannot reopen it',async()=>{
 const h=await harness();await h.replyAccess();h.click('manager-tab');h.click('manager-schedule-choice');assert.equal(h.node('schedule-admin-entry').hidden,false);
 h.depart();assert.equal(h.node('schedule-admin-entry').hidden,true);assert.equal(h.node('manager-tab').disabled,true);const before=h.sent.length;
 await h.replyAccess();h.click('manager-tab');assert.equal(h.node('schedule-admin-entry').hidden,true);assert.equal(h.sent.length,before);
});

test('management categories retain inputs and pending state, hide unrelated forms and never send extra requests',async()=>{
 const h=await harness();await h.replyAccess();h.click('manager-tab');const before=h.sent.length;
 assert.equal(h.node('manager-attendance-panel').hidden,false);assert.equal(h.node('manager-registration-panel').hidden,true);
 h.node('staff-name').value='保持する架空名';h.node('staff-status').textContent='処理中です。';h.node('staff-check').disabled=true;
 for(let i=0;i<20;i++){h.click('manager-employees-choice');h.click('manager-attendance-choice');}
 h.click('manager-employees-choice');assert.equal(h.node('manager-registration-panel').hidden,false);assert.equal(h.node('manager-maintenance-panel').hidden,false);assert.equal(h.node('manager-attendance-panel').hidden,true);assert.equal(h.node('schedule-admin-entry').hidden,true);assert.equal(h.node('staff-status-host').hidden,false);
 assert.equal(h.node('staff-name').value,'保持する架空名');assert.equal(h.node('staff-status').textContent,'処理中です。');assert.equal(h.node('staff-check').disabled,true);assert.equal(h.sent.length,before);
 h.click('more-tab');h.click('manager-tab');assert.equal(h.node('manager-registration-panel').hidden,false);assert.equal(h.node('manager-employees-choice').attributes['aria-pressed'],'true');
});
test('management choices stay closed for employees; labor review has a separate page',async()=>{
 const h=await harness();await h.replyAccess('TLH_ADMIN_REQUIRED');for(const name of ['employees','attendance','schedule']){assert.equal(h.node('manager-'+name+'-choice').disabled,true);h.click('manager-'+name+'-choice');}
 assert.equal(h.node('schedule-admin-entry').hidden,true);assert.equal(h.node('manager-registration-panel').hidden,true);assert.equal(h.sent.length,3);
 assert.doesNotMatch(html,/id="labor-policy-section"|laborPolicyUi|src="labor-policy.js/);assert.ok(html.includes('href="/software/worktime/labor-policy.html"'));
});

test('employee shift activation cannot reveal or request administrator controls',async()=>{const h=await harness();await h.replyAccess('TLH_ADMIN_REQUIRED');h.click('schedule-tab');await new Promise(resolve=>setImmediate(resolve));assert.equal(h.node('schedule-admin-entry').hidden,true);assert.ok(!h.wire.some(r=>r.action==='bridgeScheduleV1'&&JSON.parse(r.input).audience==='admin'));});

test('early SDK starts once; until ready there is no POST or enabled punch, even if the pane is changed',async()=>{
 let release;const initGate=new Promise(r=>release=r),h=await harness({initGate});
 assert.equal(h.initCalls(),1);assert.equal(h.wire.length,0);assert.equal(h.node('punch-section').hidden,true);
 h.click('records-tab');h.click('employee-tab');assert.equal(h.wire.length,0);
 release();await new Promise(r=>setImmediate(r));assert.equal(h.initCalls(),1);assert.equal(h.wire.length,1);
 assert.deepEqual(h.sent.map(r=>r.action),['bridgeCheckStaffEnrollment','bridgeGetPunchReadiness','bridgeGetAttendanceJournalV2']);
});
test('late SDK completion after pagehide never revives punch or initiates a request',async()=>{
 let release;const initGate=new Promise(r=>release=r),h=await harness({initGate});
 assert.equal(h.initCalls(),1);h.depart();release();await new Promise(r=>setImmediate(r));
 assert.equal(h.wire.length,0);assert.equal(h.node('punch-section').hidden,true);
});
