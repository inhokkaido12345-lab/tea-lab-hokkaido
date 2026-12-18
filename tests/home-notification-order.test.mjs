/** 公開HTMLの起動・タブ・認可と実キューを仮想時計で動かす。社員・通信・実保存は使わない。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read=file=>fs.readFileSync(new URL('../'+file,import.meta.url),'utf8');
const html=read('software/worktime/index.html');
const inline=html.slice(html.indexOf('    function loadVisiblePane('),html.indexOf('    const layoutNavigation'));
const gate=html.match(/onState:\(allowed,reason\)=>(.*)\}\);/)[1];
const tick=()=>new Promise(resolve=>setImmediate(resolve));

function setup(hash=''){
  const sent=[],events={},jobs=new Map(),nodes=new Map(),watchers=new Set();
  let now=0,id=0;
  class Observer{
    constructor(fn){this.fn=fn;}
    observe(node){this.node=node;watchers.add(this);}
    disconnect(){watchers.delete(this);}
  }
  const node=name=>{
    if(!nodes.has(name))nodes.set(name,{
      getAttribute(){return this.busy?'true':'false';},
      click(){
        sent.push([name,now]);
        node(name.replace(/-check$/,'-status')).busy=true;
      }
    });
    return nodes.get(name);
  };
  const window={location:{hash},addEventListener(k,fn){events[k]=fn;},
    setTimeout(fn,delay){jobs.set(++id,{fn,at:now+delay});return id;},
    clearTimeout(k){jobs.delete(k);}};
  const c={window,document:{getElementById:node},MutationObserver:Observer,
    homePane:'employee',homeReady:false,homeAdminAllowed:false,homeManagerCategory:'attendance',
    adminOverview:{setAllowed(){}},layoutNavigation:{setAdminAllowed(){},open(name){c.loadVisiblePane(name);}}};
  vm.createContext(c);
  vm.runInContext(read('workforce/auto-read.js'),c);
  c.autoReads=window.TlhAutoRead.init({preferRecords:html.includes('preferRecords:true'),startAccess(){node('admin-access-status').busy=true;}});
  vm.runInContext(inline+'\nfunction gate(allowed,reason)'+gate,c);
  const finish=(...names)=>{
    for(const name of names){
      const status=node(name+'-status');status.busy=false;
      for(const w of [...watchers])if(w.node===status)w.fn();
    }
  };
  return {c,sent,jobs,events,finish,
    async start(allowed=true){
      c.startHomeReads();await tick();
      c.gate(allowed,allowed?'allowed':'denied');
      finish('admin-access','punch','journal');await tick();
    },
    async at(time){
      now=time;
      for(const [key,j] of jobs)if(j.at<=now){jobs.delete(key);j.fn();}
      await tick();
    }
  };
}
for(const [tab,buttons,done] of [
  ['記録',['daily-summary-check','monthly-work-check'],['daily-summary','monthly-work']],
  ['その他',['account-info-check'],['account-info']]
])test(tab+' is dispatched before the initial background notice and joined before the notice runs',async()=>{
  const h=setup();await h.start();
  assert.equal(h.c.homeAdminAllowed,true);
  assert.deepEqual(h.sent.map(x=>x[0]),['punch-check','journal-check']);
  await h.at(300);h.c.loadVisiblePane(tab==='記録'?'records':'more');await tick();
  await h.at(1000);assert.deepEqual(h.sent.slice(2),buttons.map(b=>[b,300]));
  await h.at(7300);h.finish(...done);await tick();
  if(tab==='その他'){
    assert.deepEqual(h.sent.slice(3),[['common-self-check',7300]]);
    h.finish('common-self');await tick();
    assert.deepEqual(h.sent.slice(4),[['company-self-check',7300]]);
    h.finish('company-self');await tick();
  }
  assert.deepEqual(h.sent.at(-1),['admin-overview-check',7300]);
  assert.equal(h.jobs.size,0);
});
test('first records can start during notice but the next tab must join all three replies',async()=>{
  const h=setup();await h.start();await h.at(999);assert.equal(h.sent.length,2);
  await h.at(1000);await h.at(2000);h.c.loadVisiblePane('records');await tick();
  assert.deepEqual(h.sent.slice(2),[['admin-overview-check',1000],['daily-summary-check',2000],['monthly-work-check',2000]]);
  h.c.loadVisiblePane('records');h.c.loadVisiblePane('more');
  h.finish('admin-overview');await tick();assert.equal(h.sent.length,5);
  h.finish('daily-summary');await tick();assert.equal(h.sent.length,5);
  h.finish('monthly-work');await tick();assert.equal(h.sent.at(-1)[0],'account-info-check');
});
test('the single notice slot cannot be reused by schedule or by post-save reads',async()=>{
  for(const next of ['schedule','refresh']){
    const h=setup();await h.start();await h.at(1000);h.c.loadVisiblePane('records');
    if(next==='schedule')h.c.autoReads.once('schedule');
    else h.c.autoReads.together(['daily','monthly'],()=>true,true);
    h.finish('monthly-work','daily-summary');await tick();assert.equal(h.sent.length,5);
    await h.at(10400);h.finish('admin-overview');await tick();
    assert.equal(h.sent[5][0],next==='schedule'?'schedule-refresh':'daily-summary-check');
  }
});
test('invalidated, disabled, manual, hidden or competing reads cannot start the record pair early',async()=>{
  for(const mode of ['invalidated','disabled','manual','hidden','schedule','saved']){
    const h=setup();await h.start();await h.at(1000);
    const q=h.c.autoReads,node=h.c.document.getElementById;
    if(mode==='invalidated')q.invalidate(['today','daily','monthly']);
    if(mode==='disabled')node('monthly-work-check').disabled=true;
    if(mode==='manual')node('daily-summary-status').busy=true;
    if(mode==='schedule')q.once('schedule');
    q.together(['daily','monthly'],()=>mode!=='hidden',mode==='saved');await tick();
    assert.ok(!h.sent.some(([id])=>/daily-summary|monthly-work/.test(id)),mode);
    h.events.pagehide();h.finish('admin-overview');await tick();
    assert.ok(!h.sent.some(([id])=>/daily-summary|monthly-work/.test(id)),mode);
  }
});
test('leaving More drops only unsent lookups and a return resumes in order',async()=>{
  const h=setup();await h.start(false);h.c.loadVisiblePane('more');await tick();
  h.c.loadVisiblePane('employee');h.finish('account-info');await tick();
  assert.equal(h.sent.length,3);
  h.c.loadVisiblePane('more');await tick();assert.deepEqual(h.sent.slice(3),[['common-self-check',0]]);
  h.events.pagehide();h.finish('common-self');await tick();assert.equal(h.sent.length,4);
});
test('manager entry and navigation bypass the grace period without duplicating the notice',async()=>{
  for(const hash of ['','#manager']){
    const h=setup(hash);await h.start();await h.at(100);
    h.c.loadVisiblePane('manager');await tick();await h.at(2000);
    assert.deepEqual(h.sent.filter(([id])=>id==='admin-overview-check'),[['admin-overview-check',hash?0:100]]);
  }
});
test('denial, permission loss and departure suppress the pending notice',async()=>{
  for(const mode of ['denied','revoked','closed']){
    const h=setup();await h.start(mode!=='denied');
    if(mode==='revoked')h.c.gate(false,'denied');
    if(mode==='closed'){h.c.cancelOverviewWait();h.events.pagehide();}
    await h.at(2000);assert.equal(h.jobs.size,0);
    assert.ok(!h.sent.some(([id])=>id==='admin-overview-check'));
  }
});
