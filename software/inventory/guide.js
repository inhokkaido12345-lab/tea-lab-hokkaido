/**
 * 店舗作業のガイド。通常入口とLINE認証復帰画面で同じファイルを読む。
 * 実データに触れるのは避け、現在のタブと表示状態だけでおすすめを決める。
 * 練習の選択肢はこのダイアログの中だけで完結。保存・認証・画面切替の関数を呼ばない。
 * 改造時は topics の手順・完了条件と app-same-tab.js のボタン名を照合し、
 * 2つのHTMLで同じ版を指定する。説明に実在庫、アカウント名、PINを書かない。
 */
(function () {
 'use strict';
 const help=document.getElementById('inventory-help');
 const trigger=help?.querySelector('summary');
 if(!trigger||!window.HTMLDialogElement?.prototype.showModal||!Element.prototype.attachShadow)return;

 const topics={
  start:{title:'初めて在庫を開く',hint:'店舗iPadと個人のLINE',icon:'M4 3h16v18H4z M9 17h6 M9 10l2 2 4-5',
   intro:'最初に店舗と作業者を確認します。',
   steps:[
    ['店舗のiPadで開く','登録済みなら、名前を選んで6桁の個人PINを入力します。「端末名義」と表示されるiPadはそのまま利用できます。'],
    ['個人のスマホから使う場合','「LINEでログインして在庫を開く」を押します。初めての人は「初めて使う」の「店舗で利用を始める」から所属を確認します。'],
    ['作業先を確認','店舗名を確認し、「最新の記録を読みました。」と表示されたら準備完了です。個人用の在庫に店舗の記録を入れないでください。']],
   example:'「業務端末として登録」は初回設定用です。未登録のiPadは所有者に10分間有効な登録コードの発行を依頼します。',
   note:'PIN端末は5分間通信がないとロックされます。長い説明を読む前や交代前は保存結果を確認し、交代時は「交代・ロック」を押します。',next:'stock'},
  stock:{title:'在庫と発注の見通し',hint:'残量・要発注・発注済み',icon:'M3 7l9-4 9 4v10l-9 4-9-4z M3 7l9 4 9-4 M12 11v10 M8 5l9 4',
   intro:'発注の前に、現物と未入荷の注文を確認します。',
   steps:[
    ['「在庫」で探す','「品目を探す・絞り込む」で品名、店内通称、商品コードを検索できます。全体で見るときは「要発注」で候補を絞ります。'],
    ['棚を見て確かめる','表示量は棚卸や入荷、消費の記録に基づく推定です。実物とずれていたら「棚卸」で数え直します。'],
    ['「発注済み」を確認','届いていない注文の数量と到着予定日を見てから、追加で発注するか決めます。']],
   example:'星の数は確認できた条件の数です。星が多くても、実際の残量と一致する保証はありません。',
   note:'発注済みの数量は、入荷を登録するまで在庫に加算されません。',next:'order'},
  order:{title:'発注を記録する',hint:'仕入先に注文した後の作業',icon:'M6 5H4v16h16V5h-2 M9 3h6v4H9z M8 12h8 M8 16h5',
   intro:'先に、いつもの方法で仕入先へ注文してください。アプリから注文は送信されません。',
   steps:[
    ['「在庫」で品目を選ぶ','発注済みの注文を確認し、同じ注文がない場合に「発注を記録」を押します。'],
    ['数量と到着予定日を確認','分かる範囲で入力します。数量の単位が「袋」か「ケース」かを確認してください。'],
    ['「発注済みにする」を押す','保存完了を待ち、「発注済み」で注文が表示されることを確認します。']],
   example:'茶葉を2袋注文して、まだ届いていない場合は発注だけを記録します。',
   note:'端末名義・個人PINの店舗iPadからは発注を記録できません。発注権限のある担当者がLINEで行います。',next:'receiving'},
  receiving:{title:'届いた分を入荷する',hint:'納品・分納・受取完了',icon:'M12 3v11 M7 9l5 5 5-5 M4 13v7h16v-7',
   intro:'「入荷」では、今回届いた分だけを足します。',
   steps:[
    ['届いた日と品目を選ぶ','下の「入荷」を開き、実際の納品日、品目、包装単位、数量を確認します。複数ある場合は「品目を追加」を押します。'],
    ['全量が届いたか確認','1件の注文が一度に全量届いた場合だけ「今回で受取完了」で該当の注文を選びます。確認欄が出たら伝票と照合します。分納・複数注文の合算は未選択のままにします。'],
    ['「入荷をまとめて保存」を1回押す','保存完了を待って「在庫」の「記録履歴」で品目と数量を確認します。']],
   example:'4ケース注文し、今日は2ケースだけ届いたら、入荷数量は2ケース。「今回で受取完了」は「選択しない」のままです。',
   note:'「入荷は保存しました。注文は未完了です。」なら再入力は不要です。発注担当者に「登録済みの入荷と照合」を依頼します。',next:'history'},
  counting:{title:'棚卸で今の量を記録する',hint:'満タンの数・使いかけ・総量',icon:'M3 5h3v3H3z M10 6.5h11 M3 11h3v3H3z M10 12.5h11 M3 17h3v3H3z M10 18.5h11',
   intro:'「棚卸」には、今ある量を入力します。品目を選び、表示された欄に合わせて A・B のどちらかを使います。',
   steps:[
    ['「棚卸」で品目を選ぶ','保管場所をすべて確認します。届いた分を入荷にも登録する場合は、先に入荷の保存を確認してから数えます。'],
    ['「満タンの数」が出る場合','表示された単位で満タンの包装だけを数えます。「使いかけの残り」を選んで「棚卸を保存」を押します。'],
    ['「今ある量」が出る場合','使いかけも含めて実測し、表示単位で総量を入力。「数えた量を保存」を押します。']],
   example:'未開封が3袋、使いかけが1袋なら「満タンの数」は3、「残りあり（量は未計測）」を選びます。4袋とは入力しません。',
   note:'残りありの場合、満タンの数だけを記録し、在庫の基準量は補正しません。不明な量を0で埋めないでください。',next:'receiving'},
  sampling:{title:'消費速度を測る',hint:'使い始め・使い切り・取消',icon:'M10 2h4 M12 6v-4 M18 8l2-2 M12 10v4l3 1 M20 14a8 8 0 1 1-16 0 8 8 0 1 1 16 0',
   intro:'未使用の1袋や1ケースが、何日でなくなるかを測ります。',
   steps:[
    ['「消費計測」で品目を選ぶ','これから開ける包装を選び、表示された内容量がその袋やケースと合うか確かめます。'],
    ['使い始めに記録','「この1袋・1ケースの使用開始を記録」を押します。日時は日本時間で、空欄なら現在時刻です。'],
    ['使い切ったら終了','同じ品目で終了日時を確認し「全量を使い切った：計測を終了」を押します。「最近の計測結果」で確認できます。']],
   example:'測っている茶葉の袋を使い切るまでは、別の袋から継ぎ足さずに使います。毎回の使用量の入力は不要です。',
   note:'途中で混ぜたら「この計測を取り消す」。終了後は「最近の計測結果」の「この計測結果を取り消す」で計算対象から外せます。',next:'counting'},
  catalog:{title:'仕入品情報を整える',hint:'新しい品目と包装の設定',icon:'M4 3h12l4 4v14H4z M15 3v5h5 M8 12h8 M8 16h6',
   intro:'同じ商品を重複登録しないよう、まず品名や通称で検索します。',
   steps:[
    ['「仕入品情報」を開く','既存品なら該当品を選びます。見つからない場合に「新しい仕入品を登録」を選びます。'],
    ['規格を現物と照合','品名・主分類・基準単位を確認し、メーカーや仕入先、包装の内容量を入力します。包装で数える品目は棚卸に使う単位を1つ選びます。'],
    ['登録・更新する','新規は「仕入品を登録」、既存品は「仕入品情報と規格を更新」を押します。実際の数量は入荷か棚卸で記録します。']],
   example:'1袋500gの茶葉を袋で数えたい場合は、基準単位をg、1袋を500gに設定し、「棚卸では『袋』で数える」にチェックします。',
   note:'履歴のある品目は基準単位を変更できません。仕入品の編集は権限のある担当者がLINEで行います。',next:'counting'},
  history:{title:'保存できたか確認する',hint:'通信切れ・二重登録の防止',icon:'M3 11a9 9 0 1 1 2 7 M3 5v6h6 M12 7v5l4 2',
   intro:'保存中に通信が切れたら、同じ内容を新しく登録せず、先に前回の結果を確認します。',
   steps:[
    ['同じ端末・同じ担当者で確認','店舗の切替、担当者の交代、ブラウザのデータ消去は保留します。本人確認が出たら同じ人で入り直します。'],
    ['画面にある確認ボタンを押す','「保存済みか確認する（再送しない）」または「同じ操作を再確認」を使います。保存ボタンの連打は避けてください。'],
    ['確定したら「記録履歴」を見る','「在庫」の下にある「記録履歴」を開いて、品目・数量・日時を確認します。']],
   example:'「最新の記録を読みました。」は読込の完了です。前回の保存が不明という案内が残っている場合は、確認を続けてください。',
   note:'結果が不明のままなら「問い合わせ用の詳細」の店舗IDと操作IDを管理者に伝えます。PINや登録コードは送らないでください。',next:'access'},
  access:{title:'品目・ボタンが見つからない',hint:'店舗・権限・端末の確認',icon:'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0 M9 9a3 3 0 1 1 4 3c-1 1-1 1-1 2 M12 17h.01',
   intro:'店舗の選択、検索条件、担当者と端末の権限を順番に確認します。',
   steps:[
    ['店舗名と絞り込みを確認','「在庫」で「すべて」に戻し、検索文字とカテゴリの指定を解除します。未確認の保存がある場合はそちらが先です。'],
    ['担当者の権限を確認','管理者にTLH Accountの「店舗管理」で所属と在庫権限を確認してもらいます。閲覧だけの権限では保存できません。'],
    ['店舗のiPadは端末設定も確認','個人PINを使う端末では本人と端末の両方が許可する操作だけが使えます。PINを5回間違えたときは5分待ちます。']],
   example:'本人に棚卸権限があっても、iPadの設定が「閲覧のみ」なら保存できません。',
   note:'発注と仕入品の編集は店舗端末の権限に含まれません。担当者のLINEログインで行います。',next:'start'}
 };
 // 正解番号は0始まり。選んだ理由が分かるよう、どの回答でも解説を表示する。
 const practice=[
  {topic:'receiving',q:'茶葉が棚に3袋。今、2袋届きました。入荷に入力するのは？',choices:['合計の5袋','届いた2袋'],answer:1,why:'「入荷」は届いた分を加算します。5袋と入力すると、もともと棚にあった3袋を二重に数えます。'},
  {topic:'counting',q:'袋で棚卸します。満タンが3袋、使いかけが半袋。どう記録する？',choices:['満タン3袋・残りあり','満タン4袋・残りなし','満タン3袋・残りなし'],answer:0,why:'満タンは3袋です。使いかけは「残りあり」で区別します。総量が未計測なので、在庫の基準量は補正されません。'},
  {topic:'receiving',q:'注文した4ケースのうち、2ケースだけ到着。受取完了はどうする？',choices:['4ケース入荷して受取完了','2ケース入荷して受取完了','2ケース入荷して受取完了は未選択'],answer:2,why:'分納なので、実際に届いた2ケースだけを登録し、注文は未完了のままにします。'}
 ];
 // Shadow DOMで作業フォームの一括ロックとスタイルから分離。ガイドに実際の送信ボタンを置かない。
 const host=document.createElement('div');
 const shadow=host.attachShadow({mode:'open'});
 document.body.append(host);
 const skin=document.createElement('style');
 skin.textContent=`
 :host{color-scheme:light}
 *{box-sizing:border-box}
 dialog{--pine:#244f4b;--rule:#d6e0dc;--ink:#1f3432;position:fixed;margin:auto;border:none;padding:0;background:#f7f7f1;color:var(--ink);font:16px/1.65 system-ui,sans-serif;width:min(690px,96vw);max-width:96vw;max-height:92vh;max-height:92dvh;border-radius:20px;overflow:hidden;box-shadow:0 15px 80px #15282540}
 dialog[open]{display:flex;flex-direction:column}
 dialog::backdrop{background:#10282699}
 button{font:inherit;color:inherit;text-align:left;min-height:46px;cursor:pointer;touch-action:manipulation;border:0;background:none;padding:8px 12px;border-radius:10px;font-weight:620}
 button:focus-visible{outline:3px solid #bc7023;outline-offset:2px}
 button:disabled{cursor:default}
 .bar{background:var(--pine);color:white;display:flex;align-items:center;justify-content:space-between;padding:8px 18px;gap:6px;flex:none}
 .bar button{color:white;border:1px solid #ffffff63;min-height:44px;font-size:14px}
 .bar strong{font-size:17px;letter-spacing:.04em}
 .sheet{overflow-y:auto;overscroll-behavior:contain;padding:22px 24px 24px;scrollbar-gutter:stable}
 h2{font-size:clamp(21px,4vw,26px);margin:0 0 8px;line-height:1.45;letter-spacing:.01em}
 h2:focus{outline:none}
 p{margin:0 0 14px}small{display:block;font-size:13px;color:#506662;line-height:1.5;font-weight:460;margin-top:3px}
 .grid{display:grid;gap:10px;grid-template-columns:repeat(2,minmax(0,1fr))}
 .topic,.quiz,.choice{background:white;border:1px solid var(--rule);display:flex;align-items:center;gap:12px;width:100%;padding:13px;border-radius:13px;color:#1b4340}
 .topic span,.quiz span{flex:1}
 .topic::after,.quiz::after{content:'›';font:24px/1 system-ui;color:#52716c}
 .topic svg{width:23px;height:23px;flex:none;color:#386962}
 .quiz{background:#e0ede5;border-color:#c0d8cb;margin:12px 0 18px}
 .quiz b{font-size:13px;padding:5px 10px;background:var(--pine);color:white;border-radius:20px;flex:none}
 .label{font-size:13px;display:inline-block;font-weight:680;letter-spacing:.05em;margin:18px 0 8px;color:#446661}
 .first{margin-top:0}
 .current{border-color:#729890;background:#eef5ef}
 .minor{color:var(--pine);text-decoration:underline;text-underline-offset:4px;font-size:14px;margin-top:10px}
 ol{list-style:none;padding:0;margin:20px 0;background:white;border:1px solid var(--rule);border-radius:15px}
 li{display:flex;align-items:flex-start;gap:12px;padding:16px}
 li+li{border-top:1px solid var(--rule)}
 li b{border-radius:50%;background:#dcebe2;display:grid;place-items:center;color:#214e45;font-size:14px;width:29px;height:29px;flex:none}
 li p{margin:4px 0 0;color:#334945;font-size:15px;line-height:1.75}
 .example,.note,.result{padding:14px 16px;margin:12px 0;background:#e5efe9;border-radius:12px;font-size:15px}
 .note,.review{background:#f8ebd8;color:#624116}
 .example strong,.note strong,.result strong{display:block;font-size:14px;margin-bottom:3px}
 .choice{margin:10px 0;font-weight:540}
 .correct{border:2px solid var(--pine);background:#e4f1e9}
 .wrong{border:2px solid #976635;background:#fbf0e5}
 .primary{display:block;width:100%;background:var(--pine);color:white;text-align:center;padding:13px 16px;margin:16px 0 0}
 .track{display:flex;gap:6px;margin:0 0 22px}
 .track span{height:5px;border-radius:10px;background:#d7e2dc;flex:1}
 .track .on{background:#347465}
 @media(hover:hover){.topic:hover,.quiz:hover,.choice:enabled:hover{border-color:#447c70;background:#e9f1eb}}
 @media(max-width:610px){.grid{grid-template-columns:1fr;gap:8px}.sheet{padding:16px;scrollbar-gutter:auto}.topic,.quiz{padding:12px}.bar{padding:7px 14px}li{padding:13px;gap:9px}dialog{width:100vw;max-width:100vw;max-height:96vh;max-height:96dvh;margin:auto auto 0;border-radius:18px 18px 0 0}.sheet{padding-bottom:calc(18px + env(safe-area-inset-bottom))}}
 `;
 function el(tag,text,cls){
  const n=document.createElement(tag);
  if(text)n.textContent=text;
  if(cls)n.className=cls;
  return n;
 }
 function button(text,fn,cls){
  const node=el('button',text,cls);node.type='button';node.addEventListener('click',fn);return node;
 }
 const dialog=el('dialog'),bar=el('div',null,'bar'),body=el('div',null,'sheet');
 dialog.setAttribute('aria-label','在庫管理の使い方ガイド');
 const exit=()=>dialog.close();
 const close=button('閉じる ×',exit);close.setAttribute('aria-label','ガイドを閉じる');
 bar.append(el('strong','使い方ガイド'),close);
 dialog.append(bar,body);shadow.append(skin,dialog);
 let lastScroll=0,fromMenu=null,previousOverflow='';
 function page(title,menuPage=false){
  bar.firstChild.replaceWith(menuPage?el('strong','使い方ガイド'):button('‹　ガイド一覧',()=>menu(true)));
  const h=el('h2',title);h.tabIndex=-1;
  body.replaceChildren(h);body.scrollTop=0;h.focus({preventScroll:true});
 }
 function icon(path){
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),line=document.createElementNS(ns,'path');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
  line.setAttribute('fill','none');line.setAttribute('stroke','currentColor');line.setAttribute('stroke-width','1.65');
  line.setAttribute('stroke-linecap','round');line.setAttribute('stroke-linejoin','round');
  line.setAttribute('d',path);svg.append(line);return svg;
 }
 function jump(id,run,cls){
  const b=button('',()=>{lastScroll=body.scrollTop;fromMenu=id;run();},cls);b.dataset.guide=id;return b;
 }
 function topicCard(id,current=false){
  const t=topics[id],b=jump(id,()=>article(id),'topic'+(current?' current':''));
  const label=el('span',t.title);
  label.append(el('small',t.hint));b.append(icon(t.icon),label);
  return b;
 }
 function currentTopic(){
  if(document.querySelector('#recovery:not([hidden]),#operation-recovery:not(:empty)'))return 'history';
  if(document.querySelector('#line-login:not([hidden])')||document.body.classList.contains('td-locked'))return 'start';
  if(document.querySelector('#history:not([hidden])'))return 'history';
  const id=document.querySelector('body > nav button[aria-current="page"]')?.dataset.tab;
  return Object.hasOwn(topics,id)?id:'start';
 }
 function menu(restore=false){
  page('何をしたいですか？',true);
  const quiz=jump('quiz',()=>question(0,0),'quiz');
  const title=el('span','初めての方へ　入力の練習');
  title.append(el('small','練習では実在庫は変わりません。'));
  quiz.append(el('b','全3問'),title);body.append(quiz);
  const selected=currentTopic();
  body.append(el('div','今の画面に関連する手順','label first'),topicCard(selected,true));
  for(const [group,keys] of [['日々の作業',['stock','order','receiving','counting','sampling','catalog']],['初回設定・困ったとき',['start','history','access']]]){
   const grid=el('div',null,'grid');
   for(const key of keys)if(key!==selected)grid.append(topicCard(key));
   body.append(el('div',group,'label'),grid);
  }
  body.append(button('計算方法・端末管理・作業へのショートカット',()=>{
   exit();help.open=true;trigger.focus({preventScroll:true});help.scrollIntoView({block:'start'});
  },'minor'));
  if(restore&&fromMenu){
   body.scrollTop=lastScroll;body.querySelector('[data-guide="'+fromMenu+'"]')?.focus({preventScroll:true});
  }
 }
 function panel(label,text,cls){
  const n=el('div',null,cls);n.append(el('strong',label),document.createTextNode(text));return n;
 }
 function article(id){
  const t=topics[id];page(t.title);
  const list=el('ol');
  t.steps.forEach(([label,text],i)=>{
   const row=el('li'),copy=el('div');
   copy.append(el('strong',label),el('p',text));row.append(el('b',id==='counting'?['1','A','B'][i]:String(i+1)),copy);list.append(row);
  });
  body.append(el('p',t.intro),list,panel('覚えておくこと',t.example,'example'),panel('ここに注意',t.note,'note'),
   button('元の画面に戻る',exit,'primary'),
   button('関連　'+topics[t.next].title+' ›',()=>article(t.next),'minor'));
 }
 function question(index,score){
  const q=practice[index];page(q.q);
  const track=el('div',null,'track');
  practice.forEach((_,i)=>track.append(el('span',null,i<=index?'on':'')));
  body.prepend(el('div','入力の練習　'+(index+1)+' / '+practice.length,'label first'),track);
  body.append(el('small','練習用の例です。選んでも保存されません。'));
  const choices=q.choices.map((label,i)=>button(label,()=>{
   const ok=i===q.answer,final=index===practice.length-1;
   choices.forEach((n,k)=>{n.disabled=true;if(k===q.answer)n.classList.add('correct');else if(k===i)n.classList.add('wrong');});
   const result=panel(ok?'正解です':'正解は「'+q.choices[q.answer]+'」',q.why,ok?'result':'result review');
   result.tabIndex=-1;
   const total=score+Number(ok);
   body.append(result,button(final?'練習結果を見る':'次の問題へ',()=>final?finish(total):question(index+1,total),'primary'));
   result.focus({preventScroll:true});body.scrollTop=body.scrollHeight;
  },'choice'));
  body.append(...choices);
 }
 function finish(score){
  page('練習完了　'+score+' / '+practice.length+'問正解');
  body.append(el('p','実在庫への登録はありません。'),
   panel('届いたときは「入荷」','届いた分だけを足す。分納なら受取完了は未選択。','example'),
   panel('今の量を確かめるときは「棚卸」','満タンの数と使いかけを区別する。総量入力の場合は使いかけも含めて量る。','example'),
   button('元の画面に戻る',exit,'primary'),button('もう一度練習する',()=>question(0,0),'minor'));
 }
 // dialogだけを閉じる。下のタブを選び直すと未保存の編集欄が再生成される場合がある。
 dialog.addEventListener('close',()=>{document.documentElement.style.overflow=previousOverflow;body.replaceChildren();});
 window.addEventListener('pagehide',()=>{if(dialog.open)exit();});
 trigger.textContent='使い方ガイド・困ったとき';
 const caption=el('span','作業別の手順と、在庫を変えずに試せる練習3問');
 caption.style.cssText='display:block;font-size:13px;font-weight:400;color:#4c6762;line-height:1.6;margin:3px 0 0 1.1em';
 trigger.append(caption);
 trigger.setAttribute('aria-haspopup','dialog');
 trigger.addEventListener('click',event=>{
  if(help.open||dialog.open)return;
  try{
   dialog.showModal();
   previousOverflow=document.documentElement.style.overflow;
   document.documentElement.style.overflow='hidden';
   fromMenu=null;menu();event.preventDefault();
  }catch(_){if(dialog.open)exit();} // 非対応環境では元のdetailsをそのまま展開
 });
})();
