import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {adminOverviewHarness,sampleOverview} from './helpers/admin-overview-harness.mjs';
test('home may defer the authorized roster to its queue without changing ordinary page auto-load',async()=>{
 const h=adminOverviewHarness({autoLoad:false});h.api.setAllowed(true);assert.equal(h.sent.length,0);assert.equal(h.n('check').disabled,false);
 h.click();h.click();assert.equal(h.sent.length,1);await h.reply(h.sent[0]);assert.equal(h.badges[0].textContent,'● 2件');
 h.api.setAllowed(false);h.click();assert.equal(h.sent.length,1);
});
test('no unauthenticated roster; verified gate auto-loads once, concurrent taps send once, labels never become identifiers',async()=>{
 const h=adminOverviewHarness();h.click();assert.equal(h.sent.length,0);h.api.setAllowed(true);for(let i=0;i<1000;i++){h.api.setAllowed(true);h.click();}assert.equal(h.sent.length,1);assert.equal(h.n('status').attributes['aria-busy'],'true');
 await h.reply(h.sent[0]);assert.equal(h.n('select').options[1].textContent,'DIR001（架空社員）');assert.equal(h.n('select').options[1].value,'DIR001');assert.ok(h.badges.every(b=>!b.hidden&&b.textContent==='● 2件'));assert.equal(h.n('status').attributes['aria-busy'],'false');
});
test('unknown hides badge, zero hides badge with explicit status, failure is not zero and no partial roster',async()=>{
 const h=adminOverviewHarness();h.api.setAllowed(true);assert.ok(h.badges.every(b=>b.hidden));await h.reply(h.sent[0],'ADMIN_OVERVIEW_READY',{...sampleOverview(),employees:[],pendingCount:0});assert.match(h.n('status').textContent,/承認待ち 0件/);assert.ok(h.badges.every(b=>b.hidden));
 h.click();await h.reply(h.sent[1],'ADMIN_OVERVIEW_ADMIN_REQUIRED');assert.match(h.n('status').textContent,/未確認/);assert.equal(h.n('select').options.length,1);
});
test('bad signatures, frames, origins and malformed signed directory cannot expose names or counts',async()=>{
 for(const [patch,event]of [[{mac:'0'.repeat(64)},{}],[{review:'{}'},{}],[{},{source:{}}],[{},{origin:'https://evil.invalid'}]]){const h=adminOverviewHarness();h.api.setAllowed(true);await h.reply(h.sent[0],'ADMIN_OVERVIEW_READY',sampleOverview(),patch,event);assert.equal(h.n('select').options.length,1);assert.ok(h.badges.every(b=>b.hidden));}
 for(const value of [{...sampleOverview(),pendingCount:-1},{...sampleOverview(),employees:[sampleOverview().employees[0],sampleOverview().employees[0]]}]){const h=adminOverviewHarness();h.api.setAllowed(true);await h.reply(h.sent[0],'ADMIN_OVERVIEW_READY',value);assert.equal(h.n('select').options.length,1);}
});
test('timeout, revocation, departure clear sensitive data and ignore delayed successes',async()=>{
 const h=adminOverviewHarness();h.api.setAllowed(true);const first=h.sent[0];[...h.timers.values()][0]();await h.reply(first);assert.match(h.n('status').textContent,/未確認/);assert.ok(h.badges.every(b=>b.hidden));
 h.click();await h.reply(h.sent[1]);h.api.setAllowed(false);assert.equal(h.n('select').options.length,1);assert.ok(h.badges.every(b=>b.hidden));h.api.setAllowed(true);h.handlers.pagehide();await h.reply(h.sent[2]);assert.equal(h.n('select').options.length,1);
});
test('approval invalidates old count; latest signed queue beats older overview and selected employee is preserved on refresh',async()=>{
 const h=adminOverviewHarness();h.api.setAllowed(true);h.api.setCount(1);await h.reply(h.sent[0]);assert.equal(h.badges[0].textContent,'● 1件');
 assert.equal(h.api.selectEmployee('DIR001','架空社員'),true);h.n('select').value='DIR001';h.click();await h.reply(h.sent[1]);assert.equal(h.n('select').value,'DIR001');h.api.invalidateCount();assert.ok(h.badges.every(b=>b.hidden));assert.match(h.n('status').textContent,/未確認/);
 h.lockRefresh();h.click();assert.equal(h.sent.length,2);
});
test('all existing target fields use selects while new code stays editable; headings use shared hierarchy',()=>{
 const home=fs.readFileSync(new URL('../workforce/index.html',import.meta.url),'utf8');assert.match(home,/<select id="maintenance-code"/);assert.match(home,/<input id="staff-employee-code"/);assert.doesNotMatch(home,/card manager-intro/);assert.match(home,/class="page-heading"><div><p class="eyebrow">管理者用/);
 for(const [file,id]of [['admin-day-change.html','change-employee'],['admin-timecard-records.html','journal-employee']]){const text=fs.readFileSync(new URL('../workforce/'+file,import.meta.url),'utf8');assert.ok(text.includes('<select id="'+id+'"'));assert.match(text,/admin-overview.js/);}
});

test('direct admin overview makes exactly one authenticated read before opening its controls',async()=>{
 const grants=[],h=adminOverviewHarness({onAuthorization:allowed=>grants.push(allowed)});
 h.click();assert.equal(h.sent.length,0);assert.deepEqual(grants,[]);
 h.api.start();h.api.start();h.click();assert.deepEqual(h.sent.map(r=>r.action),['bridgeGetAdminOverview']);
 assert.equal(h.n('select').options.length,1);assert.deepEqual(grants,[]);
 await h.reply(h.sent[0]);assert.deepEqual(grants,[true]);assert.equal(h.n('select').options[1].value,'DIR001');
 h.click();await h.reply(h.sent[1],'ADMIN_OVERVIEW_ADMIN_REQUIRED');assert.deepEqual(grants,[true,false]);
 assert.equal(h.n('select').options.length,1);assert.ok(h.badges.every(b=>b.hidden));
});
test('initial denied/unavailable, mismatched token and forged/late direct overview stay closed',async()=>{
 for(const code of ['ADMIN_OVERVIEW_ADMIN_REQUIRED','ADMIN_OVERVIEW_UNAVAILABLE']){
   const grants=[],h=adminOverviewHarness({onAuthorization:allowed=>grants.push(allowed)});h.api.start();
   await h.reply(h.sent[0],code);assert.deepEqual(grants,[false]);assert.equal(h.n('select').options.length,1);
 }
 const grants=[],h=adminOverviewHarness({onAuthorization:allowed=>grants.push(allowed)});
 h.api.start();await h.reply(h.sent[0],'ADMIN_OVERVIEW_READY',sampleOverview(),{mac:'0'.repeat(64)});
 assert.deepEqual(grants,[]);h.changeProof();await h.reply(h.sent[0]);assert.deepEqual(grants,[false]);
 h.click();[...h.timers.values()][0]();await h.reply(h.sent[1]);assert.deepEqual(grants,[false,false]);
 assert.equal(h.n('select').options.length,1);assert.ok(h.badges.every(b=>b.hidden));
});
test('direct wrappers use a combined read and only corrections include the recovery gate',()=>{
 for(const dir of ['workforce','software/worktime'])for(const file of ['admin-day-change.html','admin-timecard-records.html']){
   const html=fs.readFileSync(new URL('../'+dir+'/'+file,import.meta.url),'utf8');assert.match(html,/admin-overview\.js/);if(file==='admin-timecard-records.html')assert.doesNotMatch(html,/admin-access\.js/);
 }
 for(const script of ['day-change.js','attendance-journal.js']){
   const js=fs.readFileSync(new URL('../workforce/'+script,import.meta.url),'utf8');assert.match(js,/onAuthorization:/);assert.match(js,/overview\.start\(\)/);if(script==='attendance-journal.js')assert.doesNotMatch(js,/TlhAdminAccess\.init/);else assert.match(js,/reason!=='service'\|\|recoveryUsed/);
 }
});

test('direct correction page only falls back after a signed service failure; fresh separate access can recover',async()=>{
 const {default:vm}=await import('node:vm'),{webcrypto,createHmac}=await import('node:crypto');
 for(const scenario of ['healthy','denied','service','unverified','stale-recovery']){
   const nodes=new Map(),listeners={},sent=[],queued=[],armed=[];let clock=0,timers=new Map(),proof='fake.jwt.proof';
   const el=()=>({children:[],events:{},textContent:'',value:'',hidden:false,disabled:false,contentWindow:{},
     setAttribute(){},replaceChildren(){this.children=[];this.value='';},get options(){return this.children;},
     appendChild(n){this.children.push(n);},addEventListener(k,fn){this.events[k]=fn;},dispatchEvent(){},remove(){},
     submit(){sent.push(Object.fromEntries(this.children.map(n=>[n.name,n.value])));}
   });
   const n=k=>{if(!nodes.has(k))nodes.set(k,el());return nodes.get(k);};
   const document={getElementById:n,querySelectorAll:()=>[],createElement:el,body:el(),currentScript:null,dataset:{audience:'admin'}};document.body.dataset={audience:'admin'};
   const window={liff:{init:async()=>{},isLoggedIn:()=>true,getIDToken:()=>proof},addEventListener(k,fn){(listeners[k]??=[]).push(fn);},
     TlhAutoRead:{init:()=>({once:(...args)=>queued.push(args[0]),invalidate(){}})},
     TlhPendingApprovals:{init:()=>({refreshControls(){},batchBusy:()=>false,setAllowed(allowed){armed.push(allowed);}})}};
   window.top=window;
   const ctx=vm.createContext({window,document,Intl,Date,crypto:webcrypto,Uint8Array,TextEncoder,Event,navigator:{},setTimeout(fn){timers.set(++clock,fn);return clock;},clearTimeout(id){timers.delete(id);}});
   for(const p of ['admin-access.js','admin-overview.js','day-change.js']){
     document.currentScript=p==='day-change.js'?{dataset:{bootstrap:'true'}}:null;
     vm.runInContext(fs.readFileSync(new URL('../workforce/'+p,import.meta.url),'utf8'),ctx);
   }
   await new Promise(resolve=>setImmediate(resolve));
   assert.deepEqual(sent.map(x=>x.action),['bridgeGetAdminOverview']); assert.equal(n('change-commit').disabled,true);
   async function send(r,code,overview,forge=false){
     const data={type:overview?'TLH_BRIDGE_ADMIN_OVERVIEW':'TLH_BRIDGE_STAFF_ENROLLMENT',nonce:r.nonce,action:r.action,code};
     if(overview)data.review=code==='ADMIN_OVERVIEW_READY'?JSON.stringify(sampleOverview()):'';
     data.mac=forge?'0'.repeat(64):createHmac('sha256',r.responseKey).update([data.type,data.nonce,data.action,data.code,...(overview?[data.review]:[])].join('\n')).digest('hex');
     const frame=n(overview?'admin-overview-frame':'admin-access-frame');
     await Promise.all(listeners.message.map(fn=>fn({source:{parent:frame.contentWindow},origin:'null',data})));
   }
   await send(sent[0],scenario==='healthy'?'ADMIN_OVERVIEW_READY':scenario==='denied'?'ADMIN_OVERVIEW_ADMIN_REQUIRED':'ADMIN_OVERVIEW_UNAVAILABLE',true,scenario==='unverified');
   if(['service','stale-recovery'].includes(scenario)){
     assert.deepEqual(sent.map(x=>x.action),['bridgeGetAdminOverview','bridgeCheckStaffEnrollment']);
     assert.deepEqual(queued,[]);if(scenario==='stale-recovery')proof='other.jwt.proof';
     await send(sent[1],'STAFF_ADMIN_READY',false);
   }else assert.equal(sent.length,1);
   const allowed=['healthy','service'].includes(scenario);assert.deepEqual(queued,allowed?['pending']:[]);
   assert.equal(armed.includes(true),allowed);
 }
});
