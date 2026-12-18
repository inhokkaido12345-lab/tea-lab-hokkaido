/** Actual transport/crypto with fake iframe/POST, never real login or records. */
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';import {webcrypto,createHmac} from 'node:crypto';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function setup(diagnostic){
 const handlers={},sent=[],timers=new Map(),frame={name:'tlhHomeReadFrame',contentWindow:{}};let seq=0;
 const window={addEventListener(k,fn){handlers[k]=fn;},TlhCurrentWorkplace:{submit(form){form.submit();}}};
 const context={window,crypto:webcrypto,Uint8Array,TextEncoder,setTimeout(fn){timers.set(++seq,fn);return seq;},clearTimeout(id){timers.delete(id);},document:{body:{appendChild(){}},createElement(){return {children:[],appendChild(n){this.children.push(n);},remove(){},submit(){sent.push(Object.fromEntries(this.children.map(n=>[n.name,n.value])));}};}}};
 vm.runInNewContext(fs.readFileSync(new URL('../workforce/home-read.js',import.meta.url),'utf8'),context);
 const api=window.TlhHomeRead.init({gasUrl:'https://script.google.com/fake',frame,diagnostic});
 const input=(action='bridgeGetPunchReadiness',n='1')=>({action,idToken:'fake.jwt.proof',nonce:n.repeat(32),responseKey:n.repeat(64)});
 function response(request,code='READ_HOME_READY',children){const d={type:'TLH_BRIDGE_READ_HOME_V1',nonce:request.nonce,action:request.action,code,replies:JSON.stringify(children??JSON.parse(request.requests).map(r=>({action:r.action,nonce:r.nonce,mac:'child-is-verified-by-controller'})))};d.mac=createHmac('sha256',request.responseKey).update(Object.values(d).join('\n')).digest('hex');return d;}
 return {api,input,sent,timers,frame,handlers,response,deliver:data=>handlers.message({origin:'null',source:frame.contentWindow,data})};
}
test('same-turn reads share a POST, keep original child keys and no write/admin-target read can enter',async()=>{
 const h=setup(),a=h.input(),b=h.input('bridgeGetDailySummary','2');const pa=h.api.request(a),pb=h.api.request(b);await tick();assert.equal(h.sent.length,1);
 assert.deepEqual(JSON.parse(h.sent[0].requests),[a,b].map(({idToken,...r})=>r));await h.deliver(h.response(h.sent[0]));assert.equal((await pa).nonce,a.nonce);assert.equal((await pb).nonce,b.nonce);
 for(const r of [{...a,action:'bridgeRecordPunch'},{...a,action:'bridgeGetAttendanceJournalV2',mode:'admin',month:'2026-11',employeeCode:'OTHER'},{...a,role:'TLH_ADMIN'}])await assert.rejects(h.api.request(r),/READ_HOME_INVALID/);
 assert.equal(h.sent.length,1);assert.equal(h.timers.size,0);
});
test('wrong iframe/origin/nonce/MAC, reordered or missing children never resolve a pending read',async()=>{
 const h=setup();let resolved=false;const p=h.api.request(h.input()).then(()=>{resolved=true;});await tick();const d=h.response(h.sent[0]);
 await h.handlers.message({origin:'https://evil.test',source:h.frame.contentWindow,data:d});await h.handlers.message({origin:'null',source:{},data:d});await h.deliver({...d,mac:'0'.repeat(64)});await tick();assert.equal(resolved,false);
 await h.deliver(h.response(h.sent[0],'READ_HOME_READY',[]));await tick();assert.equal(resolved,false);
 await h.deliver(d);await p;assert.equal(resolved,true);
});
test('verified LINE rejection is preserved for explicit relogin; timeout/pagehide never resend or retain data',async()=>{
 const h=setup(),p=h.api.request(h.input());await tick();const rejected=assert.rejects(p,e=>e.code==='LINE_VERIFY_REJECTED');await h.deliver(h.response(h.sent[0],'LINE_VERIFY_REJECTED',[]));await rejected;
 const timeout=h.api.request(h.input());const expired=assert.rejects(timeout,/UNAVAILABLE/);await tick();for(const fn of [...h.timers.values()])fn();await expired;assert.equal(h.sent.length,2);
 const departing=h.api.request(h.input());const closed=assert.rejects(departing,/UNAVAILABLE/);h.handlers.pagehide();await closed;await tick();assert.equal(h.sent.length,2);await assert.rejects(h.api.request(h.input()),/INVALID/);
});
test('different proof and duplicate action never borrow another request identity or overwrite results',async()=>{
 const h=setup(),p1=h.api.request(h.input()),p2=h.api.request({...h.input('bridgeGetDailySummary','2'),idToken:'other.jwt.proof'}),p3=h.api.request(h.input('bridgeGetPunchReadiness','3'));await tick();assert.equal(h.sent.length,1);
 for(let i=0;i<3;i++){assert.equal(h.sent.length,i+1);await h.deliver(h.response(h.sent[i]));await tick();}await Promise.all([p1,p2,p3]);assert.equal(h.timers.size,0);
});
test('in-flight reads serialize iframe navigation; cancelled stale read releases a fresh queued group without replay',async()=>{
 const h=setup(),old=h.api.request(h.input()),cancelled=assert.rejects(old,/UNAVAILABLE/);await tick();const oldReply=h.response(h.sent[0]);
 const fresh=h.api.request(h.input('bridgeGetDailySummary','2'));await tick();assert.equal(h.sent.length,1);
 h.api.cancel('1'.repeat(32));await cancelled;await tick();assert.equal(h.sent.length,2);await h.deliver(oldReply);
 await h.deliver(h.response(h.sent[1]));assert.equal((await fresh).action,'bridgeGetDailySummary');assert.equal(h.timers.size,0);
});
test('a queued read expiring behind an earlier request is never submitted later',async()=>{
 const h=setup(),first=h.api.request(h.input());await tick();
 const next=h.api.request(h.input('bridgeGetDailySummary','2')),expired=assert.rejects(next,/UNAVAILABLE/);await tick();
 [...h.timers.values()].at(-1)();await expired;await h.deliver(h.response(h.sent[0]));await first;await tick();assert.equal(h.sent.length,1);
});

// 起動時の同時失敗を再現。署名・送信元が不正な場合は従来の期限まで待ち、書込みや再送をしない。
const startBatch=async diagnostic=>{
 const h=setup(diagnostic);
 const results=Promise.allSettled([
   h.api.request(h.input('bridgeCheckStaffEnrollment','1')),h.api.request(h.input('bridgeGetPunchReadiness','2')),
   h.api.request({...h.input('bridgeGetAttendanceJournalV2','3'),mode:'self',month:'2026-12',employeeCode:''})
 ]);
 await tick();assert.equal(h.sent.length,1);return {...h,results};
};
for(const [fault,pattern] of [['missing',/受信/],['wrongSource',/受信/],['shape',/形式/],['mac',/署名/],['children',/照合/],
  ['READ_HOME_BUSY',/別の処理/],['READ_HOME_UNAVAILABLE',/サーバー/],['LINE_VERIFY_REJECTED',/ログイン/],['INVALID_REQUEST',/要求形式/]]){
 test('startup diagnostic isolates '+fault+' and delivers no unverified data',async()=>{
  const out={hidden:true},h=await startBatch(out);
  const d=h.response(h.sent[0],fault===fault.toUpperCase()?fault:'READ_HOME_READY',fault==='children'?[]:undefined);
  if(fault==='shape')d.extra='PRIVATE_DATA';
  if(fault==='mac')d.mac='0'.repeat(64);
  if(fault==='wrongSource')await h.handlers.message({source:{},origin:'null',data:d});
  else if(fault!=='missing')await h.deliver(d);
  if(fault!==fault.toUpperCase()){assert.equal(h.timers.size,1);assert.equal(out.hidden,true);[...h.timers.values()][0]();}
  assert.ok((await h.results).every(x=>x.status==='rejected'));
  assert.equal(out.hidden,false);assert.match(out.textContent,pattern);
  assert.doesNotMatch(out.textContent,/PRIVATE_DATA|fake|nonce|responseKey|[a-f0-9]{32}|2026-12/);
  const before=out.textContent;await h.deliver(h.response(h.sent[0]));
  assert.equal(out.textContent,before);assert.equal(h.sent.length,1);assert.equal(h.timers.size,0);
 });
}
test('a bad signature cannot block a subsequent valid reply or expose details; diagnosis is optional',async()=>{
 for(const out of [{hidden:true},{set textContent(v){throw Error('broken view');}},undefined]){
  const h=await startBatch(out),d=h.response(h.sent[0]);
  await h.deliver({...d,mac:'0'.repeat(64)});await h.deliver(d);
  assert.ok((await h.results).every(x=>x.status==='fulfilled'));
  if(out?.hidden===false)assert.match(out.textContent,/署名と宛先/);
  assert.equal(h.sent.length,1);assert.equal(h.timers.size,0);
 }
});
test('later records do not replace the startup evidence',async()=>{
 const out={hidden:true},h=await startBatch(out);await h.deliver(h.response(h.sent[0]));await h.results;
 assert.equal(out.hidden,false);const first=out.textContent;
 const record=h.api.request(h.input('bridgeGetDailySummary','4'));await tick();
 await h.deliver(h.response(h.sent[1],'READ_HOME_BUSY'));await assert.rejects(record,/READ_HOME_BUSY/);
 assert.equal(out.textContent,first);
});

test('More only accepts the signed store refusal from the corresponding frame without waiting 30 seconds',async()=>{
 const h=setup(),batch=h.api.profile('abc.jwt.proof');await tick();
 const p=h.sent[0],d={type:'TLH_CURRENT_WORKPLACE_ERROR',action:p.action,nonce:p.nonce,code:'CURRENT_WORKPLACE_UNAVAILABLE'};
 d.mac=createHmac('sha256',p.responseKey).update(Object.values(d).join('\n')).digest('hex');
 const rejected=assert.rejects(batch.reply,e=>e.code==='CURRENT_WORKPLACE_UNAVAILABLE');
 await h.deliver({...d,mac:'0'.repeat(64)});await h.deliver({...d,extra:true});
 await h.handlers.message({source:{},origin:'null',data:d});assert.equal(h.timers.size,1);
 await h.deliver(d);await rejected;assert.equal(h.timers.size,0);assert.equal(h.sent.length,1);
});
