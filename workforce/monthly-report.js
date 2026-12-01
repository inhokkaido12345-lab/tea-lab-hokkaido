/**
 * 現役・本社提出用の社員別/暦月レポート。検証済みV3→区間別表→明示CSV保存/印刷。
 * 削除影響: 月次出力だけ停止。打刻原簿/訂正/給与データは変更しない。
 * 概念: immutable read snapshot / presentation export。氏名と番号もGASの同じ署名付き結果から取る。
 * 初歩: CSVは全セルを引用符で囲む。セル内の引用符は2つにし、数式として開かれ得る文字列を保護する。
 * 魔改造: buildの列順と見出し、print CSSを同期。丸め/法定残業/給与計算をここに足さない。
 * 境界: 印刷/ダウンロードだけ。HQへの送信、Storage/外部送信/認証情報出力はない。対象変更/失権/退場で破棄。
 * 検証: monthly-report.test.mjs→実GAS連結→全UI。未退勤/未打刻/夜勤/複数勤務/CSV数式対策を確認。
 */
(function(global){'use strict';
  const headers=['対象月','社員番号','氏名','勤務開始日','勤務区間','出勤日時（日本時間）','退勤日時（日本時間）','休憩開始・終了（日本時間）','休憩時間（時:分:秒.ミリ秒）','実働時間（時:分:秒.ミリ秒）','状態','取得日時（日本時間）'];
  /** タイムゾーンを日本時間に固定。元のUTC値/ミリ秒は書き換えない。 */
  function stamp(iso){return iso?new Date(Date.parse(iso)+9*3600000).toISOString().replace('T',' ').replace('Z',''):'';}
  function duration(ms){if(ms===null)return'未確定';return Math.floor(ms/3600000)+':'+String(Math.floor(ms/60000)%60).padStart(2,'0')+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+'.'+String(ms%1000).padStart(3,'0');}
  /**
   * @param {Object} value controllerが署名・対象を検証したV3 DTO。ここでも型と集計の整合を検査する。
   * @return {Object} 元データのコピー＋区間別の表示行/完了区間だけの合計。中抜けは足さない。
   * @throws {Error} REPORT_INVALID。不正を空の正常レポートに変えない。
   * 変更時は月全体の欠落日/未退勤/夜勤と、画面・CSVの両方を確認する。
   */
  function build(value){
    const r=global.TlhAttendanceJournal.parseReport(JSON.stringify(value),value?.month,value?.employeeCode);if(!r)throw Error('REPORT_INVALID');
    const rows=[];let workedMs=0,breakMs=0,completed=0,open=0;
    for(const day of r.days){
      if(!day.sessions.length){rows.push([day.day,'','','','','','','記録なし（休日判定なし）']);continue;}
      day.sessions.forEach((s,index)=>{const closed=!!s.clockOut;if(closed){workedMs+=s.workedMs;breakMs+=s.breakMs;completed++;}else open++;
        const breaks=s.breaks.map(b=>stamp(b.start)+' ～ '+(b.end?stamp(b.end):'未終了')).join('\n');
        rows.push([day.day,String(index+1),stamp(s.clockIn),stamp(s.clockOut),breaks,closed?duration(s.breakMs):'未確定',duration(s.workedMs),closed?'退勤済み':day.state==='BREAK'?'休憩中・未退勤':'勤務中・未退勤']);
      });
    }
    return{...r,rows,workedMs,breakMs,completed,open};
  }
  /** Excel等の数式開始文字は空白の後ろも検査。引用符だけでは数式実行を防げない。 */
  function cell(value){let text=String(value);if(/^[\s\uFEFF]*[=+\-@]/u.test(text))text="'"+text;return'"'+text.replaceAll('"','""')+'"';}
  /** buildの表示モデルをBOM付きCSV文字列へ。保存先/送信先を決めず、給与計算もしない。 */
  function csv(report){return'\uFEFF'+[headers,...report.rows.map(row=>[report.month,report.employeeCode,report.employeeName,...row,stamp(report.generatedAt)])].map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n';}
  const reportKind='月次勤務記録・日別打刻明細';
  const reportNotice='「記録なし」は休日・勤務なしの確定ではありません。この明細は給与額・法定時間外の確定値ではありません。';
  const paperColumns=['勤務開始日','区間','出勤（日本時間）','退勤（日本時間）','休憩開始・終了','休憩時間','実働時間','状態'];
  const paperWidths=[.11,.05,.14,.14,.23,.10,.10,.13];
  function reportIdentity(r){const [year,month]=r.month.split('-');return r.employeeName+' ／ '+year+'年'+Number(month)+'月';}
  function reportMeta(r){return [['社員番号',r.employeeCode],['取得日時（日本時間）',stamp(r.generatedAt)]];}
  function reportSummary(r){return [['実働合計',duration(r.workedMs)],['休憩合計',duration(r.breakMs)],['退勤済み',r.completed+'区間'],['未退勤',r.open+'区間']];}
  function reportScope(r){return (r.open?'未退勤 '+r.open+'区間：実働・休憩は未確定です。提出前に確認してください。':'')+(r.open?' ':'')+'合計には退勤済みの区間のみを含みます。';}
  function reportEmployment(r){return r.employeeStatus==='INACTIVE'?'従業員の利用停止済み':'';}
  function setKeyTable(table,fields){
    const head=document.createElement('thead'),body=document.createElement('tbody'),labels=document.createElement('tr'),values=document.createElement('tr');
    for(const [label,value] of fields){
      const th=document.createElement('th'),td=document.createElement('td');th.scope='col';th.textContent=label;td.textContent=value;labels.appendChild(th);values.appendChild(td);
    }
    head.appendChild(labels);body.appendChild(values);table.replaceChildren(head,body);
  }
  /** Verify all row text before painting a single, local A4 portrait PNG; no captured UI or network. */
  function drawPng(canvas,r,workplace=''){
    canvas.width=2480;canvas.height=3508;
    const ctx=canvas.getContext('2d');if(!ctx)throw Error('PNG_UNAVAILABLE');
    const w=794,h=1123,pad=38,span=w-pad*2,font='"IBM Plex Sans JP", sans-serif';
    const widths=paperWidths.map(f=>f*span);
    const setFont=(size,bold=false)=>{ctx.font=(bold?'700 ':'400 ')+size+'px '+font;};
    function wrap(value,max,size,bold=false){
      setFont(size,bold);const out=[];
      for(const part of String(value).split('\n')){
        let line='';
        for(const token of part.match(/[^\s]+\s*|\s+/gu)||[]){
          if(line&&ctx.measureText(line+token.trimEnd()).width>max){out.push(line.trimEnd());line='';}
          for(const c of token){
            if(line&&ctx.measureText(line+c.trimEnd()).width>max){out.push(line.trimEnd());line='';}
            line+=c;
          }
        }
        out.push(line.trimEnd());
      }
      return out;
    }
    const heading=[[workplace,12,true],[reportKind,12,true],[reportIdentity(r),30,true]];
    const notes=[[reportEmployment(r),10,true],[reportScope(r),10,r.open>0],[reportNotice,10,false]];
    const blocks=entries=>entries.filter(([v])=>v).map(([v,size,bold])=>({lines:wrap(v,span,size,bold),size,bold}));
    const top=blocks(heading),foot=blocks(notes);
    const table=[paperColumns,...r.rows].map((cells,i)=>{
      const lines=cells.map((v,x)=>wrap(v,widths[x]-6,10,i===0));return{lines,bold:i===0,height:Math.max(...lines.map(a=>a.length))*12+4};
    });
    function grid(fields,fractions,valueSize){
      const cols=fractions.map(f=>f*span);
      const rows=[0,1].map(i=>{
        const size=i?valueSize:10,bold=!i||valueSize>12;
        const lines=fields.map((field,x)=>wrap(field[i],cols[x]-14,size,bold));
        return {lines,size,bold,height:Math.max(...lines.map(a=>a.length))*(size+3)+6};
      });
      return {cols,rows,height:rows.reduce((n,row)=>n+row.height,0)+6};
    }
    const meta=grid(reportMeta(r),[.38,.62],12),summary=grid(reportSummary(r),[.30,.30,.20,.20],14);
    const textHeight=blocks=>blocks.reduce((n,b)=>n+(b.size+4)*b.lines.length+3,0);
    const contentHeight=textHeight(top)+meta.height+summary.height+textHeight(foot)+7+table.reduce((n,row)=>n+row.height,0);
    const scale=Math.min(1,(h-pad*2-2)/contentHeight);
    ctx.scale(canvas.width/w,canvas.height/h);ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);
    ctx.translate(pad,pad);ctx.scale(scale,scale);ctx.textBaseline='top';let y=0;
    function put(text,x,y,size,bold=false){setFont(size,bold);ctx.fillStyle='#182121';ctx.fillText(text,x,y);}
    function textBlocks(blocks){for(const b of blocks){for(const line of b.lines){put(line,0,y,b.size,b.bold);y+=b.size+4;}y+=3;}}
    function drawGrid({cols,rows}){
      for(const [rowIndex,row] of rows.entries()){
        let x=0;
        for(const [i,lines] of row.lines.entries()){
          if(rowIndex===0){ctx.fillStyle='#e5ebe9';ctx.fillRect(x,y,cols[i],row.height);}
          ctx.strokeStyle='#b5bcbc';ctx.lineWidth=.6;ctx.strokeRect(x,y,cols[i],row.height);
          for(const [n,line] of lines.entries())put(line,x+7,y+3+n*(row.size+3),row.size,row.bold);
          x+=cols[i];
        }
        y+=row.height;
      }
      y+=6;
    }
    textBlocks(top);drawGrid(meta);drawGrid(summary);textBlocks(foot);y+=7;
    for(const row of table){let x=0;row.lines.forEach((lines,index)=>{
      if(row.bold){ctx.fillStyle='#e5ebe9';ctx.fillRect(x,y,widths[index],row.height);}
      ctx.strokeStyle='#b5bcbc';ctx.lineWidth=.6;ctx.strokeRect(x,y,widths[index],row.height);
      for(const [lineIndex,line] of lines.entries())put(line,x+3,y+2+lineIndex*12,10,row.bold);
      x+=widths[index];
    });y+=row.height;}
    return canvas;
  }
  /** initは無通信。setReportでのみ出力を開き、clearは既存ObjectURLと人物情報を破棄する。 */
  function init(){
    const n=Object.fromEntries(['csv','print','png','status','title','meta','summary','scope','employment','rows'].map(k=>[k,document.getElementById('report-'+k)])),section=document.getElementById('monthly-report');let report=null,url=null,pngUrl=null,pngBusy=false,generation=0,stopped=false;
    const printClass='report-paper-mode';
    function resetPaper(){section.classList?.remove(printClass);section.style?.removeProperty('--report-print-scale');}
    function fitPaper(){
      if(!report||stopped||section.hidden||!section.classList||!section.style)return;
      section.style.removeProperty('--report-print-scale');section.classList.add(printClass);
      const height=section.getBoundingClientRect().height;
      // A4 portrait minus 10 mm margins, with room above for the workplace line and rounding.
      if(height>0)section.style.setProperty('--report-print-scale',String(Math.min(1,(254*96/25.4)/height)));
    }
    function clear(){generation++;pngBusy=false;resetPaper();if(pngUrl){URL.revokeObjectURL(pngUrl);pngUrl=null;}report=null;section.hidden=true;n.rows.replaceChildren();for(const key of ['title','scope','employment'])n[key].textContent='';n.employment.hidden=true;n.meta.replaceChildren();n.summary.replaceChildren();n.csv.disabled=true;n.print.disabled=true;n.png.disabled=true;if(url){URL.revokeObjectURL(url);url=null;}n.status.textContent='記録の取得後に出力できます。';}
    function setReport(value){if(stopped)return;clear();report=build(value);n.title.textContent=reportIdentity(report);setKeyTable(n.meta,reportMeta(report));
      setKeyTable(n.summary,reportSummary(report));n.scope.textContent=reportScope(report);n.scope.className=report.open?'report-scope report-scope-warning':'report-scope';
      n.employment.textContent=reportEmployment(report);n.employment.hidden=!n.employment.textContent;
      for(const row of report.rows){const tr=document.createElement('tr');for(const value of row){const td=document.createElement('td');td.textContent=value;tr.appendChild(td);}n.rows.appendChild(tr);}section.hidden=false;n.csv.disabled=false;n.print.disabled=false;n.png.disabled=false;n.status.textContent=report.open?'未退勤の区間があります。未確定部分を確認してから提出してください。':'取得時点の記録を出力できます。内容を確認してから提出してください。';
    }
    n.csv.addEventListener('click',()=>{if(!report||stopped)return;try{if(url)URL.revokeObjectURL(url);url=URL.createObjectURL(new Blob([csv(report)],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='timecard_'+report.employeeCode+'_'+report.month+'.csv';document.body.appendChild(a);a.click();a.remove();n.status.textContent='CSVの保存を開始しました。保存先と内容を確認してください。';}catch(_e){n.status.textContent='CSVを保存できません。印刷・PDF保存か、もう一度CSV保存を選んでください。';}});
    n.print.addEventListener('click',()=>{if(!report||stopped)return;try{if(typeof global.print!=='function')throw Error('PRINT_UNAVAILABLE');global.print();}catch(_e){n.status.textContent='印刷画面を開けません。CSV保存、または印刷できるブラウザで開き直してください。';}});
    n.png.addEventListener('click',async()=>{
      if(!report||stopped||pngBusy)return;
      const current=report,token=generation;let canvas;pngBusy=true;n.png.disabled=true;n.status.textContent='PNG画像を作成しています…';
      try{
        if(document.fonts?.ready)await document.fonts.ready;
        if(stopped||generation!==token||report!==current)return;
        const workplace=document.querySelector?.('.current-workplace-mark')?.innerText?.trim().replace(/\s*\n\s*/g,' ／ ')||'';
        canvas=drawPng(document.createElement('canvas'),current,workplace);
        const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('PNG_UNAVAILABLE')),'image/png'));
        if(stopped||generation!==token||report!==current)return;
        if(pngUrl)URL.revokeObjectURL(pngUrl);pngUrl=URL.createObjectURL(blob);
        const a=document.createElement('a');a.href=pngUrl;a.download='timecard_'+current.employeeCode+'_'+current.month+'.png';document.body.appendChild(a);a.click();a.remove();
        n.status.textContent='PNGの保存を開始しました。';
        const link=document.createElement('a');link.href=pngUrl;link.target='_blank';link.rel='noopener';link.textContent='画像を開く';n.status.appendChild(link);
      }catch(_e){if(generation===token&&report===current)n.status.textContent='PNGを保存できません。印刷・PDF保存をお試しください。';}
      finally{if(canvas){canvas.width=0;canvas.height=0;}if(generation===token){pngBusy=false;n.png.disabled=!report||stopped;}}
    });
    global.addEventListener('beforeprint',fitPaper);
    global.addEventListener('afterprint',resetPaper);
    global.addEventListener('pagehide',()=>{stopped=true;clear();});clear();return Object.freeze({clear,setReport});
  }
  global.TlhMonthlyReport=Object.freeze({init,build,csv,stamp,duration,drawPng});
})(window);
