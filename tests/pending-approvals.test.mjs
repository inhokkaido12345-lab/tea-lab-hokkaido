import test from 'node:test';import assert from 'node:assert/strict';import {pendingApprovalsHarness} from './helpers/pending-approvals-harness.mjs';import {dayChangeHarness} from './helpers/day-change-harness.mjs';
const item={groupId:'chg_'+'a'.repeat(32),employeeCode:'EMP030',employeeName:'試験スタッフ',day:'2026-11-01',submittedAt:'2026-11-02T01:00:00.000Z',canReview:true};
const page={version:1,totalCount:1,items:[item],nextCursor:''};
test('employee cannot query; signed admin-only cards identify the applicant and selecting requests only a preview',async()=>{
 const editor=dayChangeHarness(),h=pendingApprovalsHarness({onSelect:editor.editor.selectRequest});h.click('load');assert.equal(h.sent.length,0);assert.equal(h.n('section').hidden,true);
 h.api.setAllowed(true);h.click('load');h.click('load');assert.equal(h.sent.length,1);await h.reply(page);
 const card=h.n('list').children[0];assert.match(card.children[0].textContent,/試験スタッフ（EMP030）/);card.children[2].events.click();assert.equal(editor.sent[0].mode,'REVIEW');assert.equal(editor.sent[0].employeeCode,'EMP030');assert.equal(editor.sent[0].groupId,item.groupId);assert.equal(editor.sent[0].command,'latestPreview');assert.equal(editor.n('commit').disabled,true);
});
test('forged origin/signature, malformed groups and stale responses never populate the list',async()=>{
 const h=pendingApprovalsHarness();h.api.setAllowed(true);h.click('load');await h.reply(page,{mac:'0'.repeat(64)});await h.reply(page,{}, {source:{}});assert.equal(h.n('list').children.length,0);
 await h.reply({...page,items:[{...item,day:'2026-02-30'}]});assert.equal(h.n('list').children.length,0);
 [...h.timers.values()][0]();const late=await h.reply(page);assert.equal(h.n('list').children.length,0);h.click('load');await h.receive(late);assert.equal(h.n('list').children.length,0);
 await h.reply(page);assert.equal(h.n('list').children.length,1);h.handlers.pagehide();assert.equal(h.n('list').children.length,0);h.click('load');assert.equal(h.sent.length,2);
});
test('pagination appends the next page, inactive employees cannot be selected, and approval invalidates stale cards',async()=>{
 const h=pendingApprovalsHarness();h.api.setAllowed(true);h.click('load');await h.reply({...page,totalCount:2,nextCursor:item.groupId});assert.equal(h.n('next').hidden,false);h.click('next');assert.equal(h.sent[1].cursor,item.groupId);
 await h.reply({...page,totalCount:2,items:[{...item,groupId:'chg_'+'b'.repeat(32),canReview:false}]});assert.equal(h.n('list').children.length,2);assert.equal(h.n('list').children[1].children[2].disabled,true);h.api.invalidate();assert.equal(h.n('list').children.length,0);
});

const review={revision:'c'.repeat(64),reason:'退勤の打刻忘れ',before:[{type:'CLOCK_OUT',at:'2026-11-01T09:00:00.000Z'}],after:[{type:'CLOCK_OUT',at:'2026-11-01T09:30:00.000Z'}]};
const other={...item,groupId:'chg_'+'b'.repeat(32)};
const v2={version:2,totalCount:2,nextCursor:'',items:[{...item,review},{...other,review}]};
const signedResult=(h,...items)=>({version:2,expiresAt:JSON.parse(h.sent.at(-1).batch).expiresAt,items});
const box=(h,i)=>h.n('list').children[i].children[6].children[0];
const choose=(h,i)=>{const el=box(h,i);el.checked=true;el.events.change();};
const panel=h=>h.n('section').children.at(-1);
test('signed v2 list shows exact changes and one explicitly confirmed request sends only selected revisions',async()=>{
 let confirmed=false,allowed=false,updated=0;
 const h=pendingApprovalsHarness({canBatch:()=>allowed,confirm:()=>confirmed,onBatchApplied:()=>updated++});
 h.api.setAllowed(true);h.click('load');assert.equal(h.sent[0].details,'1');await h.reply(v2);
 const card=h.n('list').children[0];
 assert.match(card.children[3].textContent,/18:00/);assert.match(card.children[4].textContent,/18:30/);assert.match(card.children[5].textContent,/打刻忘れ/);
 choose(h,0);choose(h,1);const commit=panel(h).children[0];assert.equal(commit.disabled,true);commit.events.click();
 allowed=true;h.api.refreshControls();commit.events.click();assert.equal(h.sent.length,1);confirmed=true;commit.events.click();commit.events.click();
 assert.equal(h.sent.length,2);assert.equal(h.sent[1].command,'batchCommit');assert.equal(h.sent[1].groupId,undefined);assert.deepEqual(JSON.parse(h.sent[1].batch).items,v2.items.map(({employeeCode,groupId,review})=>({employeeCode,groupId,revision:review.revision})));
 const result=signedResult(h,{groupId:item.groupId,code:'CHANGE_APPLIED'},{groupId:other.groupId,code:'CHANGE_DAY_CHANGED'});
 await h.reply(result,{code:'CHANGE_BATCH_READY',mac:'0'.repeat(64)});assert.equal(h.api.batchBusy(),true);
 await h.reply({...result,items:result.items.slice(0,1)},{code:'CHANGE_BATCH_READY'});assert.equal(h.api.batchBusy(),true);
 await h.reply(result,{code:'CHANGE_BATCH_READY'});assert.equal(h.api.batchBusy(),false);assert.equal(updated,1);
 assert.match(card.children[7].textContent,/承認済み/);assert.match(h.n('list').children[1].children[7].textContent,/承認されません/);assert.equal(box(h,0).disabled,true);
});
test('after a missing reply check status without resending, retaining the batch and blocking edits',async()=>{
 const h=pendingApprovalsHarness({canBatch:()=>true,confirm:()=>true});h.api.setAllowed(true);h.click('load');await h.reply(v2);choose(h,0);
 panel(h).children[0].events.click();
 const batch=h.sent[1].batch;[...h.timers.values()][0]();h.api.invalidate();
 assert.equal(h.api.batchBusy(),true);assert.equal(h.n('list').children.length,2);assert.equal(h.n('load').disabled,true);
 const check=panel(h).children[1];assert.equal(check.hidden,true);[...h.timers.values()][0]();
 assert.equal(h.sent[2].command,'batchStatus');assert.equal(h.sent[2].groupId,undefined);assert.equal(h.sent[2].batch,batch);assert.notEqual(h.sent[2].nonce,h.sent[1].nonce);
 await h.reply(signedResult(h,{groupId:item.groupId,code:'CHANGE_PENDING'}),{code:'CHANGE_BATCH_READY'});assert.equal(h.api.batchBusy(),true);
 check.events.click();await h.reply(signedResult(h,{groupId:item.groupId,code:'CHANGE_APPLIED'}),{code:'CHANGE_BATCH_READY'});
 assert.equal(h.api.batchBusy(),false);assert.equal(h.sent.filter(r=>r.command==='batchCommit').length,1);
 h.handlers.pagehide();assert.equal(h.n('list').children.length,0);
});
test('details opt-in falls back to legacy list, v2 malformed reviews fail, selection is not limited to five',async()=>{
 const h=pendingApprovalsHarness({canBatch:()=>true,confirm:()=>true});h.api.setAllowed(true);h.click('load');await h.reply(page);
 assert.equal(panel(h).hidden,true);
 h.click('load');await h.reply({...v2,items:[{...v2.items[0],review:{...review,after:[{type:'constructor',at:review.after[0].at}]}}]});
 assert.equal(h.n('list').children.length,0);[...h.timers.values()][0]();
 h.click('load');const items=Array.from({length:6},(_,i)=>({...item,groupId:'chg_'+String(i).repeat(32),review}));await h.reply({...v2,totalCount:6,items});
 for(let i=0;i<5;i++)choose(h,i);assert.equal(box(h,5).disabled,false);choose(h,5);assert.match(panel(h).children[0].textContent,/6件/);panel(h).children[0].events.click();
 assert.equal(JSON.parse(h.sent.at(-1).batch).items.length,2);
});

test('partly applied lost reply unlocks on signed not-applied result for the original write deadline',async()=>{
 const h=pendingApprovalsHarness({canBatch:()=>true,confirm:()=>true});h.api.setAllowed(true);h.click('load');await h.reply(v2);choose(h,0);choose(h,1);
 panel(h).children[0].events.click();const batch=h.sent[1].batch;[...h.timers.values()][0]();const check=panel(h).children[1];
 const applied={groupId:item.groupId,code:'CHANGE_APPLIED'},waiting={groupId:other.groupId,code:'CHANGE_PENDING'},clean={...waiting,code:'CHANGE_NOT_APPLIED'};
 assert.equal(check.hidden,true);[...h.timers.values()][0]();await h.reply(signedResult(h,applied,waiting),{code:'CHANGE_BATCH_READY'});assert.equal(h.n('load').disabled,true);
 check.events.click();assert.equal(h.sent.at(-1).batch,batch);
 const result=signedResult(h,applied,clean);
 await h.reply({...result,expiresAt:result.expiresAt-1},{code:'CHANGE_BATCH_READY'});assert.equal(h.api.batchBusy(),true);
 await h.reply(result,{code:'CHANGE_BATCH_READY'});assert.equal(h.api.batchBusy(),false);assert.equal(h.n('load').disabled,false);
 h.click('load');await h.reply({...v2,totalCount:1,items:[v2.items[1]]});
 assert.equal(h.n('list').children.length,1);assert.equal(box(h,0).disabled,false);assert.equal(h.sent.filter(r=>r.command==='batchCommit').length,1);
});

const lots=Array.from({length:12},(_,i)=>({...item,groupId:'chg_'+i.toString(16).padStart(32,'0'),review}));
async function openLargeSelection(h){
 h.api.setAllowed(true);h.click('load');await h.reply({...v2,totalCount:lots.length,items:lots.slice(0,7),nextCursor:lots[6].groupId});
 for(let i=0;i<7;i++)choose(h,i);
 h.click('next');await h.reply({...v2,totalCount:lots.length,items:lots.slice(7)});
 for(let i=7;i<lots.length;i++)choose(h,i);
 panel(h).children[0].events.click();
}
const lastItems=h=>JSON.parse(h.sent.at(-1).batch).items;
async function appliedChunk(h){
 await h.reply(signedResult(h,...lastItems(h).map(({groupId})=>({groupId,code:'CHANGE_APPLIED'}))),{code:'CHANGE_BATCH_READY'});
}
test('one confirmation handles all 12 explicitly selected requests across pages, in sequential chunks',async()=>{
 let confirms=0;const h=pendingApprovalsHarness({canBatch:()=>true,confirm:()=>{confirms++;return true;}});
 await openLargeSelection(h);
 const lists=[];
 assert.deepEqual([...h.delays.values()],[105000]);
 for(const size of [2,2,2,2,2,2]){
  assert.equal(h.api.batchBusy(),true);assert.equal(panel(h).children[0].disabled,true);
  const current=lastItems(h);assert.equal(current.length,size);lists.push(...current.map(x=>x.groupId));
  await appliedChunk(h);
 }
 assert.equal(confirms,1);assert.deepEqual(lists,lots.map(x=>x.groupId));assert.equal(h.api.batchBusy(),false);
 assert.match(panel(h).children[2].textContent,/承認済み 12件/);
 assert.equal(h.sent.filter(r=>r.command==='batchCommit').length,6);
});
test('unknown middle chunk stops remaining requests; checking its receipt never submits another approval',async()=>{
 const h=pendingApprovalsHarness({canBatch:()=>true,confirm:()=>true});
 await openLargeSelection(h);await appliedChunk(h);
 const second=h.sent.at(-1).batch;
 [...h.timers.values()][0]();
 assert.match(panel(h).children[2].textContent,/承認済み 2件.*結果未確認 2件.*未送信 8件/);
 assert.equal(panel(h).children[1].hidden,true);[...h.timers.values()][0]();
 assert.equal(h.sent.at(-1).command,'batchStatus');assert.equal(h.sent.at(-1).batch,second);
 await appliedChunk(h);
 assert.equal(h.sent.filter(r=>r.command==='batchCommit').length,2);
 assert.equal(h.api.batchBusy(),false);
 assert.match(panel(h).children[2].textContent,/承認済み 4件.*未送信 8件/);
});

test('normal approval shows the receipt automatically and schedules no check',async()=>{
 const h=pendingApprovalsHarness({canBatch:()=>true,confirm:()=>true});h.api.setAllowed(true);h.click('load');await h.reply(v2);
 assert.equal(h.n('list').children[0].children[6].className,'pending-approval-choice');
 choose(h,0);panel(h).children[0].events.click();await appliedChunk(h);
 assert.match(panel(h).children[2].textContent,/承認済み 1件/);
 assert.equal(panel(h).children[1].hidden,true);assert.equal(h.timers.size,0);assert.equal(h.sent.length,2);
});
test('navigating away cancels the scheduled read-only receipt check',async()=>{
 const h=pendingApprovalsHarness({canBatch:()=>true,confirm:()=>true});h.api.setAllowed(true);h.click('load');await h.reply(v2);choose(h,0);panel(h).children[0].events.click();
 [...h.timers.values()][0]();assert.equal(h.timers.size,1);h.handlers.pagehide();assert.equal(h.timers.size,0);assert.equal(h.sent.length,2);
});
