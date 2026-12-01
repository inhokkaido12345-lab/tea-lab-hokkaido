/** Headless print regression using the actual HTML/CSS/controllers and fictitious records only.
 * No app server, real LINE session, employee data or internet access. Requires development-only Playwright.
 * Run: node qa/verify-monthly-report-print.mjs (see workforce/README.md for bundled module/executable options).
 * Removing this test loses browser cascade/PDF coverage: text-model tests alone cannot detect hidden tables.
 */
import fs from 'node:fs/promises';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';import {fileURLToPath,pathToFileURL} from 'node:url';
import {sampleReport} from '../tests/helpers/monthly-report-harness.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),require=createRequire(import.meta.url);
const {chromium}=require(process.env.TLH_PLAYWRIGHT_MODULE||'playwright');
const out=path.resolve(process.env.TLH_REPORT_OUTPUT_DIR||path.join(root,'.sandbox-work/monthly-report-print'));await fs.mkdir(out,{recursive:true});
const report=sampleReport(),s=report.days[0].sessions[0];s.breaks.push({start:'2026-11-01T02:00:00.000Z',end:'2026-11-01T02:15:00.000Z'});s.breakMs+=900000;s.workedMs-=900000;report.days[0].breakMs+=900000;report.days[0].workedMs-=900000;
let html=await fs.readFile(path.join(root,'workforce/admin-timecard-records.html'),'utf8');
html=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/href="([^"#]+\.css)(?:\?[^" ]*)?"/g,(_m,p)=>'href="'+pathToFileURL(path.join(root,'workforce',p)).href+'"');
for(const file of ['monthly-report.js','attendance-journal.js'])html=html.replace('</body>','<script>'+await fs.readFile(path.join(root,'workforce',file),'utf8')+'</script></body>');
html=html.replace('</body>','<script>window.TlhMonthlyReport.init().setReport('+JSON.stringify(report)+');</script></body>');
const input=path.join(out,'fixture.html');await fs.writeFile(input,html);
const browser=await chromium.launch({headless:true,...(process.env.TLH_CHROME_EXECUTABLE?{executablePath:process.env.TLH_CHROME_EXECUTABLE}:{}),args:['--allow-file-access-from-files']});
try{
 const page=await browser.newPage({viewport:{width:1280,height:900}});await page.route('**/*',route=>route.request().url().startsWith('file:')?route.continue():route.abort());
 await page.goto(pathToFileURL(input).href);await page.evaluate(()=>document.fonts.ready);
 await page.emulateMedia({media:'print'});
 await page.evaluate(()=>document.querySelector('link[href*="monthly-report.css"]').disabled=true);
 assert.equal(await page.locator('#monthly-report .table-scroll').isVisible(),false,'Reproduce old PDF: summary visible but detail hidden');
 await page.evaluate(()=>document.querySelector('link[href*="monthly-report.css"]').disabled=false);
 await page.locator('#monthly-report .table-scroll').waitFor({state:'visible'});
 assert.equal(await page.locator('#report-title').innerText(),'架空提出社員 ／ 2026年11月');
 await page.evaluate(()=>window.dispatchEvent(new Event('beforeprint')));
 const pointSizes=await page.evaluate(()=>['#report-title','.report-kind','#report-meta th'].map(s=>parseFloat(getComputedStyle(document.querySelector(s)).fontSize)));
 assert.ok(pointSizes[0]>pointSizes[1]*1.8 && pointSizes[1]>pointSizes[2],JSON.stringify(pointSizes));
 assert.deepEqual(await page.locator('#report-summary th').allTextContents(),['実働合計','休憩合計','退勤済み','未退勤']);
 assert.deepEqual(await page.locator('#report-summary td').allTextContents(),['18:15:00.000','0:45:00.000','3区間','1区間']);
 assert.ok(await page.locator('#report-meta th[scope=col]').count()===2);
 assert.match(await page.locator('#report-scope').innerText(),/未退勤 1区間.*退勤済みの区間のみ/);
 assert.equal(await page.locator('#report-rows tr').count(),31);
 const text=await page.locator('#report-rows').innerText();
 for(const value of ['2026-11-01 09:00:00.000','2026-11-01 10:00:00.000','2026-11-01 10:30:00.000','2026-11-01 11:00:00.000','2026-11-01 11:15:00.000','2026-11-01 14:00:00.000','2026-11-01 17:00:00.000','2026-11-03 11:00:00.123','2026-11-30'])assert.ok(text.includes(value),value);
 await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
 await page.pdf({path:path.join(out,'monthly-attendance-details-sample.pdf'),printBackground:true,preferCSSPageSize:true});
 await page.evaluate(()=>{window.fixturePngText=[];const original=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=function(text,...args){window.fixturePngText.push(String(text));return original.call(this,text,...args);};});
 const pngWait=page.waitForEvent('download');
 await page.emulateMedia({media:'screen'});
 await page.locator('#report-png').click();
 const png=await pngWait;assert.equal(png.suggestedFilename(),'timecard_RPT001_2026-11.png');
 const pngPath=path.join(out,'monthly-attendance-details-sample.png');await png.saveAs(pngPath);
 const bytes=await fs.readFile(pngPath);assert.equal(bytes.toString('ascii',12,16),'IHDR');assert.equal(bytes.readUInt32BE(16),2480);assert.equal(bytes.readUInt32BE(20),3508);
 const pngText=await page.evaluate(()=>window.fixturePngText);
 for(const value of ['社員番号','取得日時（日本時間）','実働合計','休憩合計','退勤済み','未退勤','18:15:00.000','0:45:00.000','3区間','1区間','2026-11-30'])assert.ok(pngText.includes(value),value);
 for(const width of [390,1280]){await page.emulateMedia({media:'screen'});await page.setViewportSize({width,height:900});assert.equal(await page.locator('#monthly-report .table-scroll').isVisible(),true);}
 const dense=sampleReport();dense.generatedAt='2026-12-01T04:00:00.000Z';
 for(const day of dense.days){
   const sessions=[['00','03'],['05','08']].map(([start,end])=>({clockIn:day.day+'T'+start+':00:00.000Z',clockOut:day.day+'T'+end+':00:00.000Z',breaks:[],breakMs:0,workedMs:10800000}));
   Object.assign(day,{sessions,state:'COMPLETED',clockIn:sessions[0].clockIn,clockOut:sessions[1].clockOut,breakMs:0,workedMs:21600000});
 }
 await page.evaluate(report=>window.TlhMonthlyReport.init().setReport(report),dense);
 assert.equal(await page.locator('#report-rows tr').count(),60);
 assert.deepEqual(await page.locator('#report-summary td').allTextContents(),['180:00:00.000','0:00:00.000','60区間','0区間']);
 await page.emulateMedia({media:'print'});
 await page.pdf({path:path.join(out,'monthly-attendance-dense-sample.pdf'),printBackground:true,preferCSSPageSize:true});
 await page.evaluate(()=>document.getElementById('monthly-report').hidden=true);assert.equal(await page.locator('#monthly-report').isVisible(),false,'Hidden/unverified report must stay hidden in print');
 await fs.writeFile(path.join(out,'verified.json'),JSON.stringify({fixture:'FAKE_EMPLOYEE_ONLY',oldBugReproduced:true,detailedRows:31,screenWidths:[390,1280],printDetailsVisible:true,hiddenReportRemainsHidden:true,network:'FILE_ONLY',pdf:path.join(out,'monthly-attendance-details-sample.pdf')},null,2));
 console.log(JSON.stringify({code:'MONTHLY_REPORT_PRINT_VERIFIED',rows:31,pdf:path.join(out,'monthly-attendance-details-sample.pdf')}));
}finally{await browser.close();}
