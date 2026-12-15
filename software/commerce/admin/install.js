// 管理入口だけで実行。相対パスにより、Google版でもNode.js版でも管理用ディレクトリが上限になる。
(()=>{
  if(window!==window.top)return;
  if('serviceWorker' in navigator){
    navigator.serviceWorker.register('./worker.js',{scope:'./',updateViaCache:'none'}).catch(()=>{
      // アプリの登録が制限された端末でも通常のログインと台帳操作は継続できる。
    });
  }
  if(matchMedia('(display-mode: standalone)').matches||navigator.standalone)return;
  const footer=document.querySelector('.license');
  if(!footer)return;
  const area=document.createElement('div');
  area.id='install-ledger';
  area.style.marginBlock='12px 20px';
  footer.prepend(area);
  const help=document.createElement('details');
  help.innerHTML='<summary>予約台帳をアプリとして追加する</summary>'+
    '<p>iPhone・iPadでは、Safariの共有メニューから「ホーム画面に追加」を選びます。</p>'+
    '<p>パソコン・Androidでは、Chromeのアドレスバーまたはメニューからインストールできます。LINE内で開いている場合は、ブラウザで予約台帳を開いてください。</p>'+
    '<p>起動時には通信とTLH Accountでのログインが必要です。</p>';
  area.prepend(help);
  const button=document.createElement('button');
  button.type='button';
  button.textContent='予約台帳をインストール';
  button.hidden=true;
  area.prepend(button);
  // ブラウザが許可したときだけボタンを出す。インストール確認は1回の操作で1回だけ使える。
  let invitation;
  window.addEventListener('beforeinstallprompt',event=>{
    event.preventDefault();
    invitation=event;
    button.hidden=false;
    help.hidden=true;
  });
  button.onclick=async()=>{
    const current=invitation;
    if(!current)return;
    invitation=null;
    button.hidden=true;
    try{
      await current.prompt();
      if((await current.userChoice).outcome!=='accepted')help.hidden=false;
    }catch{help.hidden=false}
  };
  window.addEventListener('appinstalled',()=>{
    invitation=null;
    area.remove();
  });
})();
