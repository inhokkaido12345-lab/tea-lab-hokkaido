// 管理入口を開けない時だけ、台帳を含まない案内を返す。
// scope 配下のページから送られる他の通信も届くため、対象をURLとメソッドで限定する。
const entry=self.registration.scope;
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET'||req.mode!=='navigate'||![entry,entry+'index.html'].includes(req.url))return;
  event.respondWith(fetch(req,{cache:'no-store'}).catch(()=>new Response(`<!doctype html>
    <html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>The TEA　予約台帳</title>
    <style>body{margin:12vh auto;padding:0 24px;max-width:30em;background:#f7f2ea;color:#362318;font:16px/1.8 sans-serif}
    h1{font:600 1.6em serif}a{display:inline-block;padding:10px 20px;background:#362318;color:white;text-decoration:none}</style></head>
    <body><h1>The TEA　予約台帳</h1><p>予約台帳に接続できませんでした。通信環境をご確認のうえ、もう一度お試しください。</p>
    <a href="./">再読み込み</a></body></html>`,{
    headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
      'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"}
  })));
});
