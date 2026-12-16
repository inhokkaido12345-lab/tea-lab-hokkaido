// 実サービスへ通信せず、公開HTMLと偽LINE、同じGASの署名手順をChromeでつなぐ。
import {readFileSync,existsSync} from 'node:fs';
import {createHmac} from 'node:crypto';
import {resolve,extname} from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=resolve(import.meta.dirname,'..'),host='https://tealabhokkaido.com',pages=['/account/','/software/worktime/','/software/inventory/','/software/commerce/admin/'];
const h=(k,m)=>createHmac('sha256',k).update(m).digest('hex');
const browser=await chromium.launch({channel:'chrome',headless:true});
async function scenario(first,device,offline=false){
 const context=await browser.newContext({viewport:{width:390,height:820},serviceWorkers:'block'});
 const ledger=[],session='c'.repeat(32);
 let secret,active=false,issued=0,closed=0,problems=[],screens=[],oauth=0;
 context.on('page',p=>{p.on('pageerror',e=>problems.push(e.stack?.split('\n').slice(0,3).join(' ')));screens.push(p)});
 await context.route('**/*',async r=>{
  const u=new URL(r.request().url());
  if(u.origin===host){
   const p=resolve(root,'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));
   if(!p.startsWith(root)||!existsSync(p))return r.abort();
   return r.fulfill({path:p,contentType:({'.js':'application/javascript','.css':'text/css','.html':'text/html'})[extname(p)]||'application/octet-stream'});
  }
  if(u.hostname==='static.line-scdn.net')return r.fulfill({contentType:'text/javascript',body:
   "window.liff={init:async()=>{},isInClient:()=>false,isLoggedIn:()=>new URLSearchParams(location.search).has('code'),getOS:()=>'ios',getVersion:()=>'test',getIDToken:()=> 'fresh.line.token',login:({redirectUri})=>{const u=new URL(redirectUri);u.searchParams.set('code','demo');u.searchParams.set('state','mock');location.replace(u)},logout(){}};"});
  if(u.hostname!=='script.google.com'||r.request().method()!=='POST')return r.abort();
  const q=Object.fromEntries(new URLSearchParams(r.request().postData()));
  if(q.action==='bridgeStaffSessionV1'){
   let result;
   if(q.command==='ISSUE'){
    assert.equal(q.idToken,'fresh.line.token');assert.equal(q.device,device);
    secret=q.deviceKey;active=true;issued++;
    const start=Date.now();result={code:'ISSUED',id:session,start,until:start+(device==='personal'?720:12)*3600000};
   }else{
    assert.equal(q.command,'CLOSE');assert.equal(q.tag,h(secret,'CLOSE.'+session+'.'+q.nonce));
    if(offline){offline=false;return r.fulfill({body:'<html></html>',contentType:'text/html'})}
    active=false;closed++;result={code:'CLOSED'};
   }
   const type='TLH_SESSION_V1',nonce=q.nonce,data=JSON.stringify(result),mac=h(q.responseKey,[type,nonce,data].join('\n'));
   return r.fulfill({contentType:'text/html',body:'<script>window.top.postMessage('+JSON.stringify({type,nonce,data,mac})+',"'+host+'")</script>'});
  }
  const token=q.idToken||q.proof||'',parts=token.split('.');
  const ok=active&&parts[0]==='TLH1'&&parts[1].startsWith(session+'_')&&parts[2]===h(secret,parts.slice(0,2).join('.'));
  ledger.push({ok,action:q.action||q.role});
  return r.fulfill({contentType:'text/html',body:'<html></html>'});
 });
 try{
  const one=await context.newPage();one.setDefaultTimeout(6000);await one.goto(host+pages[first]);
  await one.locator(['#account-login','#home-line-login','#line-login','main button'][first]).first().click();
  await one.locator('#tlh-device button').nth(device==='personal'?1:0).click();
  await one.locator('#tlh-session button').waitFor({state:'visible'});
  assert.match(await one.locator('#tlh-session').innerText(),device==='personal'?/個人端末/:/共用端末/);
  for(const url of pages){
   const p=await context.newPage();p.setDefaultTimeout(6000);
   const n=ledger.length;
   await p.goto(host+url);
   await p.locator('#tlh-session button').waitFor({state:'visible'});
   await p.waitForFunction(()=>document.querySelector('#tlh-session')?.innerText.includes('ログアウト'));
   for(let i=0;i<60&&ledger.length===n;i++)await new Promise(r=>setTimeout(r,40));
   assert.ok(ledger.slice(n).some(x=>x.ok),url+' proof missing');
   assert.ok(await p.evaluate(()=>document.querySelector('#tlh-session').scrollWidth<=document.documentElement.clientWidth));
   assert.ok(await p.evaluate(()=>[...Object.values(sessionStorage),...Object.values(localStorage)].every(v=>!v.includes('fresh.line.token')&&!v.includes('TLH1.'))));
  }
  assert.equal(issued,1);assert.ok(ledger.every(x=>x.ok));
  const last=screens.at(-1);await last.locator('#tlh-session button').click();
  await one.locator('body[data-tlh-locked]').waitFor({state:'attached',timeout:6000});
  if(first===3){await last.getByText('再試行',{exact:true}).click({timeout:24000})}
  for(let i=0;i<50&&!closed;i++)await new Promise(r=>setTimeout(r,40));
  assert.equal(closed,1);assert.equal(active,false);
  await one.goto(host+pages[0]);await one.locator('#account-login').waitFor({state:'visible'});
  assert.equal(await one.locator('#tlh-session').count(),0);
  assert.deepEqual(problems,[]);
  console.log('SSO OK',pages[first],device,ledger.map(x=>x.action).join(','));
 }catch(error){console.log('failed',first,issued,closed,ledger,problems);for(const p of screens)console.log(new URL(p.url()).pathname,(await p.locator('body').innerText()).slice(0,120));throw error}
 finally{await context.close()}
}
try{for(const i of (process.argv[2]?[Number(process.argv[2])]:[0,1,2,3]))await scenario(i,i%2?'shared':'personal',i===3)}finally{await browser.close()}
