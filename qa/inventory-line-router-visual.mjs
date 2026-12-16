/** Exact published entry + login bundle, no live traffic or real credentials. */
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';

export async function checkInventoryLineRouting({browser,root,mime}){
 const origin='https://tealabhokkaido.com',entry='/software/inventory/',callback='/software/worktime/inventory/auth/return/';
 const pc='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/128.0.0.0 Safari/537.36';
 const cases=[{name:'standard desktop',ua:pc,mode:'browser'},{name:'mobile browser',ua:'Mozilla/5.0 (Linux; Android 15) Chrome/128 Mobile',mode:'browser'},{name:'standalone',ua:pc,mode:'standalone'},{name:'LINE in-app',ua:pc+' Line/15.11.0',mode:'browser'}];
 for(const item of cases){
  const context=await browser.newContext({userAgent:item.ua,viewport:{width:item.name==='standard desktop'?1280:390,height:800},serviceWorkers:'block'});
  try{
   await context.addInitScript(mode=>{
    const previous=window.matchMedia.bind(window);
    window.matchMedia=query=>query.startsWith('(display-mode:')?{matches:query==='(display-mode: '+mode+')'}:previous(query);
    window.fixturePopup=[];
    window.open=(url)=>{window.fixturePopup.push(url);return null;};
   },item.mode);
   const page=await context.newPage(),seen=[],posts=[],errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await context.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url());
    if(u.hostname==='script.google.com'&&req.method()==='POST'){
     posts.push({fields:new URLSearchParams(req.postData()||''),path:page.url()});
     return route.abort();
    }
    if(u.href==='https://static.line-scdn.net/liff/edge/2/sdk.js')return route.fulfill({contentType:'application/javascript',body:`window.liff={init:async()=>{},isInClient:()=>${item.name==='LINE in-app'},isLoggedIn:()=>${item.name==='LINE in-app'}||new URLSearchParams(location.search).has('code'),login:o=>location.assign(o.redirectUri+'&code=synthetic-local-only&state=fixture'),getIDToken:()=> 'synthetic.header.proof',logout:()=>{}};`});
    if(u.origin!==origin||req.method()!=='GET')return route.abort();
    if(!(u.pathname.startsWith(entry)||u.pathname===callback))return route.abort();
    seen.push(u.pathname);
    const file=path.join(root,u.pathname.replace(/^\//,''),u.pathname.endsWith('/')?'index.html':'');
    return route.fulfill({contentType:mime[path.extname(file)]||'application/octet-stream',body:await fs.readFile(file)});
   });
   await page.goto(origin+entry);await page.locator('#line-login').waitFor({state:'visible'});
   assert.equal(await page.evaluate(()=>window.TlhInventoryEntryMode.sameTab),true,item.name);
   const desired='employee-login-same-tab.js',excluded='employee-login.js';
   assert.ok(seen.includes(entry+desired),item.name+' missing expected bundle');
   assert.ok(!seen.includes(entry+excluded),item.name+' mixed bundles');
   assert.equal(await page.locator('.entry-primary').getAttribute('target'),null);
   assert.equal(context.pages().length,1);
   await page.locator('#line-login').click();
   {
    await page.waitForFunction(()=>location.pathname==='/software/inventory/'&&window.TlhInventoryLogin?.getToken()==='synthetic.header.proof');
    await page.waitForFunction(()=>document.querySelector('#status')?.textContent.includes('在庫を読み込んで'));
    const deadline=Date.now()+6000;while(posts.length===0&&Date.now()<deadline)await new Promise(r=>setTimeout(r,25));
    assert.equal(posts.length,1);assert.equal(posts[0].fields.get('command'),'ACCOUNT');assert.equal(new URL(posts[0].path).pathname,entry);
    assert.deepEqual(await page.evaluate(()=>window.fixturePopup),[]);assert.ok(seen.filter(p=>p===callback).length>=(item.name==='LINE in-app'?1:2));
    assert.equal(context.pages().length,1);
   }
   if(item.name==='mobile browser'){
    // 模擬認証から別のタブに戻った場合、元の情報を使い回さない。
    await page.goto(origin+callback+'?request='+'0'.repeat(32)+'&code=synthetic-local-only');
    await page.getByText(/L02/).waitFor({timeout:5000});
    assert.equal(posts.length,1);assert.equal(page.url(),origin+entry);
    // 同じブラウザの新しいタブ相当。Cookieを残してタブの一時保存だけを失わせる。
    let returned;
    page.on('framenavigated',frame=>{if(frame===page.mainFrame()&&frame.url().includes('state=fixture'))returned=frame.url()});
    await page.addInitScript(()=>{if(location.search.includes('state=fixture'))sessionStorage.clear()});
    await page.getByText('この画面でログインをやり直す').click({timeout:5000});
    await page.waitForFunction(()=>location.pathname==='/software/inventory/'&&window.TlhInventoryLogin?.getToken()==='synthetic.header.proof');
    await page.waitForFunction(()=>document.querySelector('#status')?.textContent.includes('在庫を読み込んで'));
    const deadline=Date.now()+6000;while(posts.length<2&&Date.now()<deadline)await new Promise(r=>setTimeout(r,25));
    assert.equal(posts.length,2);assert.equal(posts[1].fields.get('command'),'ACCOUNT');
    assert.equal(context.pages().length,1);assert.deepEqual(await page.evaluate(()=>window.fixturePopup),[]);
    assert.ok(returned);
    assert.equal((await context.cookies()).some(c=>c.name.startsWith('__Host-tlh-return-')),false);
    await page.goto(returned);
    await page.getByText(/L02/).waitFor({timeout:5000});
    assert.equal(posts.length,2);
   }
   assert.deepEqual(errors,[],item.name);
  }finally{await context.close();}
 }
 console.log('INVENTORY_LINE_ROUTING_OK '+cases.length+' synthetic desktop/mobile/standalone/LINE states');
}
