"""Verify the generated fictitious monthly PDF, not just the pre-print DOM. No live data."""
from pathlib import Path
import re, sys, json
from pypdf import PdfReader
path = Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).resolve().parents[1]/'.sandbox-work/monthly-report-print/monthly-attendance-details-sample.pdf'
reader=PdfReader(path)
text=re.sub(r'\s+','', '\n'.join(page.extract_text() for page in reader.pages))
values=[f'2026-11-{day:02}' for day in range(1,31)]+['2026-11-01 09:00:00.000','2026-11-01 10:00:00.000','2026-11-01 10:30:00.000','2026-11-01 11:00:00.000','2026-11-01 11:15:00.000','2026-11-01 12:00:00.000','2026-11-01 14:00:00.000','2026-11-01 17:00:00.000','2026-11-03 11:00:00.123','18:15:00.000','0:45:00.000','RPT001']
values+=['社員番号','取得日時（日本時間）','実働合計','休憩合計','退勤済み','未退勤','合計には退勤済みの区間のみを含みます。']
for value in values:
    assert re.sub(r'\s+','',value) in text, 'Missing PDF value: '+value
for index, page in enumerate(reader.pages, start=1):
    page_text = re.sub(r'\s+', '', page.extract_text())
    assert '架空提出社員' in page_text and '2026年11月' in page_text and 'RPT001' in page_text, f'Missing report identity on page {index}'
assert len(reader.pages)==1, 'Submission must be exactly one page'
assert reader.pages[0].mediabox.width < reader.pages[0].mediabox.height, 'Expected portrait A4'
assert 594 < float(reader.pages[0].mediabox.width) < 596 and 841 < float(reader.pages[0].mediabox.height) < 843, 'Expected A4 size'
print(json.dumps({'code':'MONTHLY_PDF_TEXT_VERIFIED','days':30,'pages':len(reader.pages),'allPunchTimesAndTotals':True}))

dense=path.with_name('monthly-attendance-dense-sample.pdf')
if dense.exists():
    days=PdfReader(dense).pages
    assert len(days)==1, 'Dense 60-row report needs exactly one page'
    whole=re.sub(r'\s+','',days[0].extract_text())
    for day in range(1,31):
        for time in ('09','12','14','17'):
            assert f'2026-11-{day:02}{time}:00:00.000' in whole
    assert '180:00:00.000' in whole and '60区間' in whole
    print(json.dumps({'code':'MONTHLY_DENSE_PDF_VERIFIED','days':30,'intervals':60,'pages':1}))
