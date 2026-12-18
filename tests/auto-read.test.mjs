/** Actual read-only scheduler, DOM lifecycle simulated; no real employee/network. */
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
function harness(home=false){
 const nodes=new Map(),watchers=new Set(),events={},sent=[],reloads=[];
 class Observer{constructor(fn){this.fn=fn;}observe(node){this.node=node;watchers.add(this);}disconnect(){watchers.delete(this);}}
 const n=id=>{if(!nodes.has(id))nodes.set(id,{id,disabled:false,attrs:{},textContent:'',getAttribute(k){return this.attrs[k]??null;},setAttribute(k,v){this.attrs[k]=v;for(const o of [...watchers])if(o.node===this)o.fn();},click(){sent.push(id);n(id.replace(/-(check|load|refresh)$/,'-status')).setAttribute('aria-busy','true');}});return nodes.get(id);};
 const window={location:{reload(){reloads.push('GET');}},addEventListener(k,fn){events[k]=fn;}};vm.runInNewContext(fs.readFileSync(new URL('../workforce/auto-read.js',import.meta.url),'utf8'),{window,document:{getElementById:n},MutationObserver:Observer});
 const startAccess=()=>n('admin-access-status').setAttribute('aria-busy','true');
 return{api:window.TlhAutoRead.init(home?{startAccess}:{}),n,sent,events,watchers,reloads,finish:id=>n(id+'-status').setAttribute('aria-busy','false')};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));

// 通信待ちの順序を固定する。本人パネルは署名・内容検査を通った時だけ表示される。
test('manual account success while home is loading does not launch the account controller again',async()=>{
 const h=harness(true),result=h.n('account-info-result');result.hidden=true;
 boot(h);await tick();h.api.once('account');
 h.n('account-info-check').click();result.hidden=false;h.finish('account-info');
 completeHome(h);await tick();
 assert.deepEqual(h.sent,['punch-check','journal-check','account-info-check']);
 h.n('account-info-check').click();assert.equal(h.sent.length,4); // 次の手動更新は送る。
});
test('failed manual read, previous display, cleared result and separate pages do not suppress the first read',async()=>{
 for(const mode of ['failed','already-visible','cleared','standalone']){
  const h=harness(mode!=='standalone'),result=h.n('account-info-result');
  result.hidden=mode!=='already-visible';h.api.once('punch');await tick();
  h.api.once('account');result.hidden=mode==='failed';
  if(mode==='cleared')result.hidden=true;
  h.finish('punch');await tick();
  assert.deepEqual(h.sent,['punch-check','account-info-check'],mode);
 }
});
test('record summaries skip only those completed while the initial group was waiting',async()=>{
 for(const completed of [[],['daily-summary'],['monthly-work'],['daily-summary','monthly-work']]){
  const h=harness(true),both=['daily-summary','monthly-work'];
  for(const id of both)h.n(id+'-result').hidden=true;
  h.api.once('overview',()=>true,true);await tick();h.api.together(['daily','monthly']);
  for(const id of completed){h.n(id+'-check').click();h.n(id+'-result').hidden=false;h.finish(id);}
  h.finish('admin-overview');await tick();
  assert.deepEqual(h.sent,['admin-overview-check',...completed.map(id=>id+'-check'),
   ...both.filter(id=>!completed.includes(id)).map(id=>id+'-check')]);
 }
});
test('records opened during a punch get one fresh group after confirmation behind a slow overview',async()=>{
 const h=harness(true),keys=['daily','monthly'];
 h.api.once('overview',()=>true,true);await tick();
 h.api.invalidate(['today',...keys]);h.api.together(keys);
 h.api.invalidate(['today',...keys]);h.api.together(keys,()=>true,true);
 h.finish('admin-overview');await tick();
 h.finish('daily-summary');h.finish('monthly-work');await tick();
 assert.deepEqual(h.sent,['admin-overview-check','daily-summary-check','monthly-work-check']);
});

// 実際の自動取得を使い、返信順だけを制御する。GASの処理時間は模擬しない。
const boot=h=>h.api.together(['access','punch','today']);
test('post-save reads never rely on a visible panel and a hidden tab loads on return',async()=>{
 for(const visible of [true,false]){
  const h=harness(true),keys=['daily','monthly'],ids=['daily-summary','monthly-work'];
  for(const id of ids)h.n(id+'-result').hidden=true;
  h.api.once('overview',()=>true,true);await tick();h.api.together(keys,()=>visible,true);
  for(const id of ids)h.n(id+'-result').hidden=false;
  h.finish('admin-overview');await tick();
  if(!visible){assert.equal(h.sent.length,1);h.api.together(keys);await tick();}
  assert.deepEqual(h.sent,['admin-overview-check','daily-summary-check','monthly-work-check']);
 }
});
test('shift invalidation before dispatch keeps one fresh read, after dispatch it needs a new one',async()=>{
 for(const [key,id] of [['schedule','schedule'],['scheduleManagement','schedule-management']]){
  const h=harness(true);h.api.once('account');await tick();
  h.api.once(key);h.api.invalidate([key]);h.api.once(key);
  h.finish('account-info');await tick();h.finish(id);await tick();
  assert.deepEqual(h.sent,['account-info-check',id+'-refresh']);
  h.api.again(key);await tick();h.api.invalidate([key]);h.api.once(key);
  h.finish(id);await tick();assert.equal(h.sent.length,4);
 }
});
function completeHome(h){for(const id of ['admin-access','punch','journal'])h.finish(id);}
for(const order of ['shift-first','home-first'])test('first employee month overlaps startup once and joins before overview: '+order,async()=>{
 const h=harness(true);boot(h);
 if(order==='home-first')await tick();
 h.api.once('schedule');h.api.once('schedule');await tick();
 assert.deepEqual(h.sent,['punch-check','journal-check','schedule-refresh']);
 h.api.once('overview',()=>true,true);
 if(order==='shift-first')h.finish('schedule');else completeHome(h);
 await tick();assert.equal(h.sent.length,3);
 if(order==='shift-first')completeHome(h);else h.finish('schedule');
 await tick();assert.equal(h.sent.at(-1),'admin-overview-check');
 h.finish('admin-overview');await tick();assert.equal(h.watchers.size,0);
});
test('first shift during background overview does not wait, but manual update and records stay queued',async()=>{
 const h=harness(true);boot(h);await tick();completeHome(h);
 h.api.once('overview',()=>true,true);await tick();
 h.api.once('schedule');await tick();
 assert.deepEqual(h.sent.slice(2),['admin-overview-check','schedule-refresh']);
 h.finish('schedule');h.api.again('schedule');h.api.together(['daily','monthly']);await tick();
 assert.equal(h.sent.length,4);
 h.finish('admin-overview');await tick();assert.equal(h.sent.length,5);
 h.finish('schedule');await tick();
 assert.deepEqual(h.sent.slice(4),['schedule-refresh','daily-summary-check','monthly-work-check']);
 h.finish('daily-summary');h.finish('monthly-work');await tick();assert.equal(h.watchers.size,0);
});
test('manual month change, save refresh, hidden or disabled pane and manager never use early shift read',async()=>{
 for(const kind of ['manual','refresh','hidden','disabled','manager']){
  const h=harness(true);let visible=true;
  h.api.together(['access','punch','today'],()=>true,kind==='refresh');
  if(kind==='disabled')h.n('schedule-refresh').disabled=true;
  if(kind==='manual')h.api.again('schedule');
  else h.api.once(kind==='manager'?'scheduleManagement':'schedule',()=>visible);
  if(kind==='hidden')visible=false;
  await tick();assert.deepEqual(h.sent,['punch-check','journal-check']);
  completeHome(h);await tick();
  assert.equal(h.sent.length,['hidden','disabled'].includes(kind)?2:3);
  h.events.pagehide();assert.equal(h.watchers.size,0);
 }
});
test('page departure while joining an early shift drops remaining automatic reads',async()=>{
 const h=harness(true);boot(h);h.api.once('schedule');await tick();
 h.api.once('overview',()=>true,true);completeHome(h);await tick();
 h.events.pagehide();h.finish('schedule');await tick();
 assert.equal(h.watchers.size,0);assert.deepEqual(h.sent,['punch-check','journal-check','schedule-refresh']);
});

test('fixed home read group starts together, waits before other reads and refuses a mixed write group',async()=>{
 const h=harness();h.api.together(['punch','today']);h.api.once('monthly');await tick();assert.deepEqual(h.sent,['punch-check','journal-check']);
 h.finish('punch');await tick();assert.equal(h.sent.length,2);h.finish('journal');await tick();assert.deepEqual(h.sent,['punch-check','journal-check','monthly-work-check']);
 h.api.together(['punch','commit'],()=>true,true);await tick();assert.equal(h.sent.length,3);
});
test('confirmed-save invalidation fetches fresh after an earlier pending read, and hidden records load on next visit',async()=>{
 const h=harness();h.api.together(['punch','today']);await tick();h.api.invalidate(['today','daily','monthly']);h.api.together(['punch','today'],()=>true,true);
 h.finish('punch');h.finish('journal');await tick();assert.deepEqual(h.sent,['punch-check','journal-check','punch-check','journal-check']);
 h.finish('punch');h.finish('journal');await tick();h.api.together(['daily','monthly']);await tick();assert.deepEqual(h.sent.slice(-2),['daily-summary-check','monthly-work-check']);
});

test('shift tab activation schedules only its read once and never submits a preference',async()=>{
 const h=harness();for(let i=0;i<100;i++)h.api.once('schedule');await tick();assert.deepEqual(h.sent,['schedule-refresh']);h.finish('schedule');await tick();h.api.once('schedule');await tick();assert.equal(h.sent.length,1);
});

test('history restoration reloads once without replaying a write or resuming a stopped queue',async()=>{
 const h=harness();h.events.pageshow({persisted:false});assert.equal(h.reloads.length,0);
 h.api.once('punch');h.api.once('daily');await tick();h.events.pagehide();
 h.events.pageshow({persisted:true});h.events.pageshow({persisted:true});h.api.again('punch');h.finish('punch');await tick();
 assert.deepEqual(h.reloads,['GET']);assert.deepEqual(h.sent,['punch-check']);assert.equal(h.watchers.size,0);
});
test('visible reads run sequentially once, a thousand activations cannot duplicate and write keys cannot execute',async()=>{
 const h=harness();for(let i=0;i<1000;i++)h.api.once('punch');h.api.once('today');h.api.once('punch-in');h.api.once('commit');await tick();assert.deepEqual(h.sent,['punch-check']);assert.equal(h.watchers.size,1);
 h.finish('punch');await tick();assert.deepEqual(h.sent,['punch-check','journal-check']);h.finish('journal');await tick();assert.equal(h.watchers.size,0);h.api.once('punch');await tick();assert.equal(h.sent.length,2);
});
test('current manual request is reused, queued offscreen reads are skipped and can load on later activation',async()=>{
 const h=harness();h.n('punch-status').setAttribute('aria-busy','true');let visible=true;h.api.once('punch');h.api.once('daily',()=>visible);visible=false;h.finish('punch');await tick();assert.equal(h.sent.length,0);visible=true;h.api.once('daily',()=>visible);await tick();assert.deepEqual(h.sent,['daily-summary-check']);
});
test('role denial and disabled controls prevent reads; invalidation refreshes once after a confirmed save',async()=>{
 const h=harness();h.api.once('labor',()=>false);h.n('pending-load').disabled=true;h.api.once('pending');await tick();assert.equal(h.sent.length,0);h.n('pending-load').disabled=false;h.api.once('pending');await tick();assert.deepEqual(h.sent,['pending-load']);h.finish('pending');await tick();h.api.again('pending');h.api.again('pending');await tick();assert.equal(h.sent.length,2);
});
test('existing timeout ends the wait without automatic retry; departure disconnects the observer and cancels the queue',async()=>{
 const h=harness();h.api.once('punch');h.api.once('daily');await tick();h.n('punch-status').textContent='応答がありません';h.finish('punch');await tick();assert.deepEqual(h.sent,['punch-check','daily-summary-check']);h.api.once('monthly');h.events.pagehide();h.finish('daily-summary');await tick();assert.equal(h.sent.length,2);assert.equal(h.watchers.size,0);h.api.again('punch');await tick();assert.equal(h.sent.length,2);
});
test('bootstrap pages load coordinator before controllers; automatic operations contain no write buttons or storage',()=>{
 for(const file of ['index.html','account-info.html','timecard-records.html','admin-timecard-records.html','admin-day-change.html']){const t=fs.readFileSync(new URL('../workforce/'+file,import.meta.url),'utf8');assert.match(t,/auto-read\.js\?v=[^" ]+/);assert.ok(t.indexOf('src="auto-read.js')<t.indexOf('src="'+(file==='index.html'?'layout.js':file==='account-info.html'?'account-info.js':file==='admin-day-change.html'?'day-change.js':'attendance-journal.js')));}
 const source=fs.readFileSync(new URL('../workforce/auto-read.js',import.meta.url),'utf8');assert.doesNotMatch(source,/setInterval|setTimeout|localStorage|sessionStorage|fetch\(|bridgeRecord|change-commit|punch-retry|staff-issue|maintenance-stop/);
});


test('visible shift read overtakes queued background overview without cancelling running startup',async()=>{
 const h=harness();h.api.together(['punch','today']);await tick();
 h.api.once('overview',()=>true,true);h.api.once('schedule');await tick();
 assert.deepEqual(h.sent,['punch-check','journal-check']);h.finish('punch');h.finish('journal');await tick();
 assert.deepEqual(h.sent,['punch-check','journal-check','schedule-refresh']);
 h.finish('schedule');await tick();assert.equal(h.sent.at(-1),'admin-overview-check');
 h.finish('admin-overview');await tick();assert.equal(h.watchers.size,0);
});
test('expired visible permission is skipped and the pending notification overview still runs',async()=>{
 const h=harness();h.api.once('punch');await tick();let visible=true;
 h.api.once('overview',()=>true,true);h.api.once('schedule',()=>visible);visible=false;h.finish('punch');await tick();
 assert.deepEqual(h.sent,['punch-check','admin-overview-check']);h.finish('admin-overview');await tick();
 visible=true;h.api.once('schedule',()=>visible);await tick();assert.equal(h.sent.at(-1),'schedule-refresh');
});
