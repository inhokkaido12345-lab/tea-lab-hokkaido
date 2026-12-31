# TLH Work Time：利用・開発・保守

勤務欄の「希望休」だけが×です。「公休」は非公開備考に何があっても斜線です。希望休の入力例は [正本シートの入力と公開](SHEET-INPUT.md) を参照。全日公休で requestedOff が true のときだけ×を描きます。線の向きは schedule-report.js の offLines で画面・PDF・PNGに共通化しています。CSVと読み上げには記号の代わりに「希望休」が残ります。

確定シフトでは、有給は「有給」、通常の公休は斜線（／）、希望休は対角線2本（×）、その他の休暇は「休暇」と表示します。勤務と有給が同じ日にある場合は時刻と「有給」を併記します。 画面・印刷・PNGは schedule-view.js の shiftLabel、CSVの休暇列は同じファイルの leaveLabel を使用します。旧応答に有給の印がない場合は「休暇」を維持します。確認は node --test tests/schedule-report.test.mjs を実行します。

起動時の管理者確認・打刻準備・日別記録が同時に止まった場合は、再読込み前に[接続診断の見方](AUTO-READ.md)を確認してください。

起動直後の[通知とタブの読取順](AUTO-READ.md#notice-order)を確認できます。管理権限は起動時に確認します。通知の取得中でも、初回の「記録」は日次と月次をまとめて先に送れます。「その他」は本人情報、共通所属、会社一覧を初回の1通信で表示し、手動更新は押した項目だけを読み直します。[「その他」の読取エラーと復帰手順](AUTO-READ.md)も確認してください。

起動中やタブ切替中に同じ通信が続く場合は、[初回読取と手動更新の重なり](AUTO-READ.md#queued-reads)を確認してください。通常の起動、手動更新、保存後の読戻しを区別し、架空データで送信順を再現できます。

**2026年12月16日の業務アプリ共通ログイン**　同じブラウザでは発行から共用12時間・個人30日間。ログイン中も権限は各操作で確認します。交代時は上部の「ログアウト」で同じブラウザの4画面を終了します。[ログイン保持とログアウトの手順](https://github.com/inhokkaido12345-lab/tea-lab-hokkaido/blob/main/account/README.md)を参照してください。

起動直後のシフト表示は[自動取得の順番と確認手順](AUTO-READ.md#first-month)を参照。初回の従業員シフトは起動や通知の完了前に読み始められます。通知中は「記録」と先着順で1枠を共有し、タブを開かなければシフト取得は発生しません。

公開入口は https://tealabhokkaido.com/software/worktime/ 。制作元は **TEA LABORATORY HOKKAIDO/SOFTWARE/xxx**（部門名未定のためxxx）。コード正本はGitHub main、シフト編集データの正本は専用Sheet。GAS編集画面や生成HTMLを手で直しません。

## まず読む場所

| 目的 | 資料 |
|---|---|
| 現在の公開版・未完了 | [現在地](CURRENT-STATUS.md) |
| 従業員の登録・打刻・訂正・PWA | [従業員ヘルプ](employee-help.html) |
| 従業員管理・承認・月次提出・シフト作成 | [管理者ガイド](admin-guide.html) |
| シフトの入力と公開 | [シフト](SCHEDULE.md) / [管理操作](SCHEDULE-MANAGEMENT.md) / [入力形式](SHEET-INPUT.md) |
| ファイルごとの詳説 | [説明書索引](DOCUMENTS.md) |

## 利用できる範囲

LINEログイン、招待による従業員登録、出勤・休憩開始/終了・退勤、同日複数勤務、日別/月次記録、本人の訂正申請、管理者の直接訂正/承認を扱います。本社提出PDFは全勤務・全休憩の打刻明細と実働/休憩合計、CSVも出力できます。未退勤は未確定、記録なしを休日や0時間とみなしません。

従業員の「シフト」は全員の確定月暦と本人申請/同意。管理は「従業員の管理」「出退勤の管理」「シフトの管理」に分かれ、管理者本人の申請も従業員側から行います。「その他」には本人情報を自動表示します。

シフトはSheetで勤務/公開備考/非公開備考/用事/休暇/共有イベントを編集し、アプリの「公開」1回で**月全体を公開**。希望休は任意の日付範囲と締切を設定し、設定のない日は申請可。管理者が本人と確認済みの変更に、アプリ内の重複同意・必須理由は求めません。本人起点の未処理申請は保護し、競合すれば停止します。空欄は削除指定、未設定と公休は別。月別従業員メモは初回だけ直近過去月から継承し、その後は月ごとに独立します。

独自パスワード/メール/SMS、オフライン打刻、給与/法定割増の完全計算、複数会社の実切替、新環境の完全復元は未達。遠隔復旧と運営専用機能は、配布と受付/初期権限の有効化を区別してください。

## ゼロから開発環境を作る

Git、Node.js 22、Python 3を用意します。通常の画面検査・再生成にGoogle認証やnpm installは不要です。既存フォルダがある場合は先にgit statusを確認し、resetしません。

```powershell
git clone https://github.com/inhokkaido12345-lab/tea-lab-hokkaido.git tea-lab-hokkaido-work
Set-Location tea-lab-hokkaido-work
git status --short
python scripts/sync-schedule-workspace.py
python scripts/build-workforce-design-preview.py
python scripts/sync-worktime-url.py
python scripts/sync-worktime-url.py --check
node scripts/audit-worktime-assets.mjs
node --test tests/*.mjs
```

ファイルを開くだけの見本はdesign/以下の操作不能プレビュー。実LINE/GASは公開HTTPSが必要で、見本を開いたことを実保存の成功と扱いません。backendは隣にtlh-platform-workを取得し、そのREADMEの固定UI clone/WORKFORCE_UI_SOURCE_DIR手順で連結検査します。hash不一致を消すだけの上書きはしません。

## 責務と魔改造MAP

| 変更するもの | 編集元 | 連動・削除の影響 |
|---|---|---|
| 5タブと管理の分類 | index.html / layout.js | 表示通知だけ。hidden/disabledを認可の代わりにしない |
| 打刻と起動READ | punch.js / home-read.js / auto-read.js | 保存確認/固定ID/署名を維持。背景概要より表示タブを優先 |
| シフト画面の接続 | schedule-workspace.js | 初めて表示する役割だけ初期化。1役割1controllerを保持し、入力/通信を作り直さない |
| 本人シフト | schedule.js / schedule-view.js / schedule-report.js | 月暦/本人希望と共有印刷。私的情報を共有へ混ぜない |
| 管理シフト | schedule-management.js / contract | 公開クリック→正本READ→digest固定sheetPublish。希望受付は別の設定 |
| 記録・本社提出 | attendance-journal.js / monthly-report.js / monthly-report.css | 全打刻と合計。専用CSSを外すとPDFの明細が欠落する |
| 訂正と承認 | day-change.js / 役割別HTML | 原打刻を残しSELF/DIRECT/REVIEWを分離 |
| 配色・タイポグラフィ | app.css / schedule.css | 共通画面と印刷へ波及。提出PDFの専用指定と回帰確認 |
| 公開HTML生成 | scripts/sync-schedule-workspace.py / sync-worktime-url.py | 単独シフトHTML→indexの生成ブロック→software/worktime。生成物を手編集しない |
| 旧CSV/一括編集 | schedule-sheet.js / schedule-bulk*.js | 通常HTMLからは読まない。互換試験の参照を確認せず削除しない |

コメントは責務・呼出先・削除影響・一般概念・改造箇所・秘密の境界・検査を記します。名称/文言の整理でaction/DOM id/iframe/HMACを変えません。削除前はscript/init/DOM/試験の参照を検索します。

## 印刷の検査

通常のnode検査に加え、開発用Playwrightがある環境で `node qa/verify-monthly-report-print.mjs`、pypdfがあるPythonで `python qa/check-monthly-report-pdf.py`。既存モジュール/Chromeを使う場合はTLH_PLAYWRIGHT_MODULE / TLH_CHROME_EXECUTABLEを指定できます。アプリ本体の実行依存は増えません。[提出PDFの仕様と再現](MONTHLY-REPORT.md)。架空データだけで、明細・合計・改ページと、未認可時にhiddenが維持されることを確認します。

## 公開と障害対応

差分確認→対象/全体/固定UI連結検査→必要な公開承認→main/既存配布→配信一致/実READ確認。UIだけなら不要なGAS再配布やSecret再認証はしません。最新の公開状態は[現在地](CURRENT-STATUS.md)で分けています。

結果不明の保存は同じ操作ID/入力で再確認し、新規送信を重ねません。原打刻・内部ID・履歴を消して復旧せず、token/鍵/個人情報をURL/console/Storageへ出しません。遅いからといって最新認可や保存後の全行読戻しを省略しません。[性能](PERFORMANCE.md)、[起動](STARTUP.md)、[自動読取](AUTO-READ.md)、[URL移行](URL-MIGRATION.md)。

公開の経緯と旧説明は[今回の整理前README](history/20261110-before-maintenance-README.md)に保存しました。履歴に残る半月公開/CSV入力/未公開という記述を現行指示へ戻さないでください。

## 要確認表示と直し方

`status-guidance.js` は既存の状態文を残し、主要な入力・認証・権限・通信・競合エラーに褐色の要確認表示と次の操作を添える表示専用処理です。追加通信や保存、ログ、個人情報の永続化は行いません。色は `app.css` の `--status-warning`、案内は `guides` を変更します。成功文や保存結果の判定をこの装飾で変更しないでください。

シフトは署名済み管理者READのセル番地を表示します。修正後に公開操作から差分確認をやり直します。保存結果不明時は送信を重ねず、同じ操作で確認します。検査は `node --test tests/status-guidance.test.mjs tests/schedule-management.test.mjs`、全体は `node --test tests/*.mjs`。HTML変更後は既存の二つの同期スクリプトを実行してください。

## 確定シフトの共有出力

社員×日付の二表、祝日色、公休斜線、PDF/PNG/CSVと配色・画像上限・魔改造箇所は[SHIFT-EXPORT](SHIFT-EXPORT.md)へ集約しました。保存や原打刻とは別の表示処理です。

### 管理直行の初期読取候補（未配備）

`#manager` / `#manager-schedule`でホームを開いた場合のみ、起動READは現在の管理権限確認を先に行う。非表示の打刻状態・今日の勤怠を同じ返信へ含めず、管理シフト読取の前で待たせない。通常ホーム起動は従来どおり。管理者拒否/通信失敗時は従業員画面の読取へ戻り、後で従業員画面を開いた際にも既存のonce/readガードで取得する。確認中・退場中にはフォールバック読取を開始しない。

変わるのは初期1 POST内の子処理3件→1件で、3 POST→1 POSTではない。更新、差分確認、公開、既存PNG、保存、署名、最新権限照合は変更しない。実端末/実GASの秒数と各1秒以内は未検証。通常ホームから手動で管理へ進む場合の待機短縮は保証しない。検証はadmin-entry-startup/startup-loading/auto-read/home-read試験。次は公式CIと管理直行時の要求区間計測です。


## 単一の公開操作（候補・未配備）

管理者はSheet編集後に「公開」を1回押します。更新/取込み/下書き/追加確認/必須変更理由を要求しません。裏側のsheetRead→sheetPublishは2往復です。新たなボタンや保存先は作らず、毎回の権限・正本/保存先digest・一体保存・固定操作IDを保持します。結果不明は同じ操作で照合し、失敗時は異なる正本を自動で公開しません。

既存PNGのみを維持。管理公開開始時に旧共有出力を失効し、最新の署名済み従業員READまで再開しません。未送信の本人希望は保持します。失効前に開始されたREADやPNG処理で旧出力を復活させません。

再現検査：`WORKTIME_BACKEND_SOURCE_DIR=<対応backend> node scripts/verify-direct-sheet-publish.mjs`。実Bridge/HMAC→UIを接続し、架空Sheet初回公開30回・一致manager pending・employee pending拒否を検査します。CPU/仮想DOM測定であり、ネットワーク/Android/GAS実時間ではありません。各待機1秒以内の目標は未達成確認。次は対応backendとのexact-head CIと、承認された環境で実往復時間を測定することです。

### 公開結果の後着返信対策（未配備ドラフト）

- 公開の保存POSTが30秒を超えた場合も、現在の同じ要求に対する署名付き返信をメモリ内で待つ。30秒は失敗判定ではない。再送開始・ページ退場で以前の返信待ちは失効する。
- 送信元・nonce・command・HMAC・店舗・月・DTO検査を維持し、遅延返信では現在のLINE tokenとの一致、月版の後退拒否も行う。保存や再送を自動化しない。token、返信鍵、入力はログ/Storageへ保存しない。
- 公開ボタン直下へ対象月・公開確認結果・サーバーの前後半公開時刻を残す。変更なし、結果未確認、保存取り消しは区別。既存PNG用データの取得は別であり、公開成功だけでPNGの更新完了とは表示しない。
- この対策は『正しい返信が遅れて到着したのに捨てられる』挙動への対処。GAS処理時間、通信断、返信が届かない原因の解消・1秒以内の実証ではない。現行の再確認ボタンは同じ保存操作の再送で、読取専用ではない。read-only receipt照会は別設計で本差分に含めない。
- 検証: `node --test tests/schedule-late-reply.test.mjs tests/schedule-management.test.mjs`。全体: `node --test tests/*.mjs`。本番データへの公開試験なし。
