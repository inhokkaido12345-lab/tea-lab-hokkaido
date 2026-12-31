利用者向けの勤怠アプリは **https://tealabhokkaido.com/software/worktime/** です。[URL・LINE・PWAの移行と再生成](workforce/URL-MIGRATION.md)。コードの編集元は`workforce/`のままです。

**[TLH Inventory の使い方ガイド](software/inventory/README.md)**　[在庫管理](https://tealabhokkaido.com/software/inventory/)の「使い方ガイド・困ったとき」から、9種類の作業手順と実在庫を変更しない練習3問を開けます。店舗iPadでの初回説明、業務中の確認、通信が切れたときの対処に使います。

**2026年12月31日　[TLH Device](https://tealabhokkaido.com/device/)**　[在庫管理](https://tealabhokkaido.com/software/inventory/)に店舗iPad専用の入口を追加しました。LINEを入れていない端末も、所有者が発行する1回限りのコードで登録できます。個人PINの要否と入荷・棚卸・消費計測の許可は端末ごとに変更できます。[初回登録と交代・紛失時の手順](software/inventory/README.md)を参照してください。個人PINはTLH Accountの店舗所属と在庫権限を毎回照合します。退職時は所属または該当店舗の在庫権限を一度停止すれば、個人PINの解除操作は不要です。対象は在庫だけで、勤怠や共通ログインの認証には使えません。

**2026年12月16日の業務アプリ共通ログイン**　同じブラウザでは発行から共用12時間・個人30日間。ログイン中も権限は各操作で確認します。交代時は上部の「ログアウト」で同じブラウザの4画面を終了します。[ログイン保持とログアウトの手順](https://github.com/inhokkaido12345-lab/tea-lab-hokkaido/blob/main/account/README.md)を参照してください。

# TLH Work Timeと公式サイト

公開済み：[同じ日の訂正申請](workforce/LATEST-DAY-REVIEW.md)。最新申請の審査と日単位の明示更新を追加し、旧申請は履歴へ残します。GAS v91→画面PR #103の順に公開し、実画面の内容確認まで成功。実申請の承認はしていません。

従業員向けアプリは[最新状態](workforce/CURRENT-STATUS.md)、[利用・保守手順](workforce/README.md)、[説明書索引](workforce/DOCUMENTS.md)へ。運営画面は公開済み・専用台帳未設定です。

# ティーラボラトリー北海道 公式Webサイト

[最初の改造実験](#最初の改造実験) ・ [表示と単体版の作り方](#手元で表示して1ファイルにまとめる) ・ [実績とプロフィールの編集](#実績とプロフィールを公開用に差し替える) ・ [魔改造MAP](#魔改造map)

`tealabhokkaido.com` で公開するための、最小構成の静的サイトです。GitHub Pagesでそのまま配信できるよう、HTML、CSS、ドメイン設定用の `CNAME` を中心に構成しています。

公式トップはHTML、CSS、SVG、WOFF2で表示する静的ページです。勤怠や在庫と共用するのは書体ファイルです。業務アプリのJavaScriptやログイン処理は読み込みません。

このREADMEはサイトの設計図と改造時の診断書です。コードにはその場所の設計理由を、ここには概念のつながり・公開までの流れ・故障の調べ方をまとめます。ロゴ原本の扱いは [ブランドアセットの説明](assets/brand/README.md) を参照してください。

## 最初の改造実験

**今すぐ触るなら**、フォルダを丸ごと複製し、コピー側の **index.html** をダブルクリックしてブラウザで開く。同じファイルを右クリックし「プログラムから開く」でメモ帳などのエディターでも開く。見た目を変えるときは隣の **style.css** をエディターで開く。ファイルを保存してブラウザで再読み込みする。編集にはネット接続も Node.js も要らない。

まず HTML で `[M06]` を検索して直後の「準備中」だけを「試しに書いた自己紹介です。」に変える。Windows なら検索は Ctrl+F、保存は Ctrl+S、ブラウザの再読み込みは Ctrl+R。実績の「準備中」が残り、写真の横の一文だけが変われば成功。戻すにはエディターで Ctrl+Z を押して保存し直す。迷ったら元のコピーから触ったファイルだけ戻す。

### どこを探すか

番号を角括弧ごと検索する。HTML は本文と構造、CSS は配置と見た目。同じ番号が両方の対応箇所にある。単体版の変換だけは JavaScript にある。

| 検索 | 変えてみる箇所 | 別のページでも使える考え方 |
| --- | --- | --- |
| `[M01]` | ナビの表示名と移動先 | 同じ行き先へのリンクは複数置ける。行き先の id はページ内で一意 |
| `[M02]` | 書体と色 | 定義を変えると参照先に波及する。対象を絞れば一部だけ変えられる |
| `[M03]` | 見出しと説明の幅 | 子の大きさと親が割り当てる列の幅は別々に調整できる |
| `[M04]` | 活動項目を増やす | 1件分を単位として複製する。表示順の番号と固定の識別子を区別する |
| `[M05]` | 実績の数と列数 | 何件あるかは HTML、何列に流すかは CSS で決める |
| `[M06]` | 写真と紹介文 | 一緒に動く要素を1つの親にまとめる。狭い画面用は CSS の `[M06-mobile]` |
| `[M07]` | 活動記録の日付と本文 | 人が読む表記と機械が読む値を揃える。HTML 順がそのまま掲載順 |
| `[M08]` | 単体版への変換 | HTML の読み込み指定と `scripts/export-homepage.mjs` 内の置換条件を一緒に点検する |
| `[M09]` | 段落・行間・縦罫 | 文のまとまりと段組の境界をそれぞれ別の規則で調整する |
| `[M10]` | 章番号・罫線・背景 | 番号を目次と節の対応に使い、情報の階層に合わせて線の太さを変える |

### 写真と文章の並べ方をゼロから作る

空のフォルダを作り、下のコードだけを UTF-8 で `practice.html` として保存して開く。メモ帳で保存するときはファイルの種類を「すべてのファイル」にする。末尾が `.html.txt` だとブラウザでページにならない。写真ファイルがなくても色の付いた枠で配置を確認できる。

```html
<!doctype html>
<html lang="ja">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>練習用｜写真と紹介文</title>
  <style>
    body { margin: 20px; background: #F3EFE7; color: #252829; font-family: sans-serif; }
    /* 親が決めるのは列幅、列間の空白、縦の揃え方。 */
    .pair {
      display: grid;
      grid-template-columns: min(36%, 320px) minmax(0, 1fr);
      gap: 32px;
      align-items: center;
      max-width: 1120px;
      margin: 48px auto;
    }
    .photo { width: min(100%, 320px); aspect-ratio: 4 / 5; background: rgb(47 84 82 / .12); }
    .text { overflow-wrap: anywhere; }
    /* 同じ親に後から条件付きで指定する。HTMLを2組用意する必要はない。 */
    @media (max-width: 820px) {
      .pair { grid-template-columns: minmax(0, 1fr); }
    }
  </style>
</head>
<body>
  <section class="pair">
    <div class="photo"></div>
    <div class="text">
      <h1>プロフィール</h1>
      <p>ここに自己紹介を入れます。</p>
    </div>
  </section>
</body>
</html>
```

**一度に変えるのは一つ。** 下の順で試し、結果を確かめてから元に戻す。

1. `<p>二段落目です。</p>` を最初の段落の直後に足す。右側に文章が増える。今度はその行を `</div>` の後、`</section>` の前に移す。広い画面では写真の下に現れる。Grid が配置する単位は親の**直下の子**なので、外に出した段落は3個目のマスに入る。
2. `align-items: center` の `center` を `start` にする。短い紹介が写真の上側に寄る。列の幅は同じ。練習用の見出しにはブラウザ標準の余白があるので、上端を正確に合わせたければ `h1 { margin-top: 0; }` も試す。
3. ブラウザの幅を狭くする。820px以下で写真の下に文章が移る。境界を `600px` に変え、幅700pxで2列に戻るか見る。判断基準は端末の種類ではなく、ブラウザがページに使える幅。
4. 商品紹介に転用するなら、見出しを商品名、段落を説明に変更する。親と2つの子は共通。実際のサイトでは `.pair` が `.profile-layout`、`.photo` が `.profile__photo`、`.text` が `.profile__introduction` に当たる。サイト内の一節なので見出しは h2 を使う。

本体と同じように2ファイルに分けるには、`<style>` と `</style>` の**間だけ**を同じフォルダの `practice.css` に保存する。HTML側の style 要素全体を `<link rel="stylesheet" href="practice.css">` で置き換える。再読み込みして見た目が変わらなければ成功。色も列も同時に消えたら、最初にファイル名と置き場所を調べる。

### 本体で変更範囲を選ぶ

- **色を局所的に変える**　`style.css` の末尾に `#profile .section-kicker { color: var(--color-point); }` を足す。Profile の英字だけが赤茶になる。`#profile` とその後ろの空白を消すと、同じクラスの英字見出し全体に広がる。空白は「この要素の内側」という意味。実験後は追加した規則を消す。
- **カードの数と列数を切り分ける**　幅が820pxを超える状態で `[M05]` の空の li を1つ複製する。10件目が4行目の左に出る。次に CSS の `.works-grid` で `repeat(3,` を `repeat(4,` に変えると、10件のまま4・4・2件の3行になる。画面が狭い場合は末尾の条件が列数を上書きする。
- **見えない変更を追う**　写真の幅は `min(36%, 320px)`。画面幅840pxで親幅が800pxなら288pxなので、上限を400pxに変えても動かない。親幅が1120pxなら36%は403.2pxで、上限を変えた効果が見える。F12 で要素を選び Computed の `grid-template-columns` から実際の列幅を確認できる。


## 1. 作成・変更したファイル

- `scripts/export-homepage.mjs` は、CSSと画像を含めた確認用HTMLを1個作る。サイトの公開・表示には不要。

- `index.html`: 1ページサイト本体。SEO、OGP、Hero、About、Activities、Works、Profile、Information、Updates、Contactを含みます。
- `style.css`: レスポンシブ対応のスタイル。配色、フォント、余白はCSS Custom Propertiesで管理しています。
- `CNAME`: GitHub Pagesで `tealabhokkaido.com` を独自ドメインとして使うためのファイルです。
- `README.md`: サイト構造、公開方法、DNS設定、設計思想、魔改造MAPをまとめた説明です。
- `assets/brand/logo-mark.svg`: faviconや小さな識別表示に使う正式シンボルです。
- `assets/brand/logo-horizontal.svg`: Headerで使う正式横ロゴです。
- `assets/brand/logo-vertical.svg`: 縦組み用の正式ロゴです。現在のトップページでは予備です。
- `assets/brand/README.md`: ブランドアセット管理の使い方です。

## 2. サイト構造

現在は1ページ構成のブランド公式サイトです。

- Hero: 2行のコピーと活動概要を並べた二段組
- About: 活動概要
- Activities: 主な活動領域6項目。写真がない項目は文字のみ
- Works：実績写真のグリッド。未掲載の9枠には位置を示す仮番号だけを表示
- Profile は写真を左、見出しと自己紹介を右に配置。現在は準備中
- Information: 2026年8月以降、The TEAとは独立した活動であることの明示
- Updates: 公式サイト自身が管理する静的な活動記録。現在は掲載準備中のplaceholderを表示
- Contact: 正式なEmailとXプロフィール
- Footer: サイト名と著作権表記

## 学習用：このサイトの設計思想

### 教材の読み方

コメントは、A:ファイル冒頭の役割、B:Component / Section前の設計理由と改造ポイント、C:特殊な指定の近くにある注意、の3階層です。WHAT(何をするか)、WHY(なぜ選ぶか)、FAILURE MODE(どう壊れるか)を手がかりに読みます。普通の余白や色指定は逐語説明せず、共通概念をこのREADMEに集約しています。

「現在」と書かれた説明はこのリポジトリ内の実装についてです。公開サイトへの反映は、別途GitHubのファイルとPagesのdeployを確認してください。

### HTML / CSSの役割分担

このサイトは、Web制作の基本的な役割分担をそのまま使っています。

| 種類 | 役割 | このサイトでの使い方 |
| --- | --- | --- |
| HTML | 情報と構造 | 見出し、本文、セクション、ナビゲーション、活動項目、静的なUpdates、Contactを定義しています。 |
| CSS | 視覚表現とレイアウト | 色、余白、文字サイズ、Header/Hero/Grid、レスポンシブ表示を定義しています。 |
| JavaScript | 動作・状態変化・インタラクション | 現在は使用していません。将来、HTML/CSSだけでは表現できない明確な動作が必要になった時点で検討します。 |

HTMLは「何が書かれているか」、CSSは「どう見せるか」、JavaScriptは「ユーザー操作や状態変化に応じて何を動かすか」を担当します。

現在はサイト独自の動作・状態管理も外部Widgetもないため、JavaScriptやFrameworkを追加していません。機能が不要な段階で依存を増やさないことは、読み込み・故障診断・将来の編集を単純に保つ設計判断です。

### 現在の設計

このサイトは1ページのStatic Siteです。Static Siteとは、サーバー側で毎回ページを生成するのではなく、あらかじめ用意したHTML/CSSなどのファイルをそのまま配信するサイトです。

ブラウザで表示される流れはシンプルです。

```text
ブラウザ
↓
index.htmlを読む
├─ workforce/fonts/ibm-plex-sans-jp.css を読み、使用する文字と太さに対応するWOFF2を取得
└─ style.cssとロゴSVGを読む
↓
画面へ描画する
```

これは読み込みの概念図です。実際にはブラウザがHTMLを解析しながらCSSやSVGも取得して描画します。手元でビルドして別の成果物を作る工程はなく、編集したファイルが公開の元データになります。ただし、ローカルで保存しただけではGitHubや公開サイトは更新されません。

### Static Siteのできること・境界

| HTML/CSSだけで得意なこと | 別の仕組みが必要になりやすいこと |
| --- | --- |
| 情報掲載、ロゴ、静的画像、ページ内リンク、レスポンシブ表示 | 問い合わせ内容の受信・保存、Login、database、管理画面、EC、会員機能 |

HTMLの`form`は入力欄や送信先を定義できますが、送られた情報を受け取り保存する処理は別です。現在のContactは`mailto:`とXへのリンクであり、Webサイト内に受信・保存処理はありません。GitHub Pagesは任意のサーバー処理をこのHTML内で実行する場所ではないため、フォームを作る段階でBackendや外部サービスを選びます。

Dynamic SearchもHTML/CSSだけでは実現しません。小さな静的データをブラウザ内で検索するならJavaScriptで対応でき、常に変わる大きなデータを検索するならAPI等が候補です。Static SiteだからJavaScriptが禁止なのではなく、必要性が生じた部分だけ追加する方針です。

### Updatesの設計

当初はXのEmbedded Timelineを利用しましたが、外部サービスの応答不安定やHTTP 429が観測されたため、活動記録を自サイト管理のStatic Contentへ変更しました。これは「埋め込みを消した」だけではなく、外部依存を減らし、公式記録の所有場所を明確にした設計判断です。

#### Source of TruthとContent Ownership

Source of Truth / Single Source of Truthは、「どの情報を正として扱うか」を定める考え方です。このサイトでは活動記録の本文をTEA LABORATORY HOKKAIDO公式サイトのHTMLへ置き、ここを一次情報源とします。Xは告知、拡散、短文投稿、補足記録の場であり、個別投稿へのリンクはOptional Dataです。

Content Ownershipの観点では、自サイトに置くことでURL、HTML、情報構造、見せ方を自分で管理できます。外部SNSだけに記録を置くと、サービス障害、API・埋め込み仕様の変更、アカウント制限、サービス終了の影響を直接受けます。Xが利用できない場合でも、公式サイト内の日付・タイトル・説明は残る設計です。

#### Platform DependencyとPOSSE

Vendor Lock-in / Platform Dependencyは、特定事業者のWidgetやAPIに依存し、その仕様変更が自サイトの機能変更になってしまう状態です。プロフィール埋め込みからStatic Updatesへ変えたことで、ページ表示時のExternal Dependencyを減らしました。

POSSEは`Publish (on your) Own Site, Syndicate Elsewhere`の略で、まず自分のサイトへ公開し、その内容をSNSなどへ展開するWeb Publishingの考え方です。現在は自動投稿やAPI連携を実装していませんが、`TLH公式サイト = Own Site`、`X = Elsewhere`という役割分担はこの思想に近いものです。

```text
旧Dependency Graph
Browser
├─ TLH HTML/CSS
└─ Xの外部Widget
   └─ X servers

新Dependency Graph
Browser
└─ TLH HTML/CSS/SVG

必要なときだけ
User clicks X link
└─ X
```

Reliabilityは期待どおり動き続ける度合い、Availabilityは利用可能な時間・状態の度合いです。旧構成ではXが429、500、timeout等を返すとUpdates表示へ影響しました。新構成はGitHub PagesがHTMLを配信できる限り活動記録も同じページ内へ表示されます。依存先が増えるほど故障点も増えるため、主要情報を同じFailure Domainへまとめ、X障害の影響をリンク先だけへ局所化しています。

#### Static ContentとComponent / Data

Static ContentとしてHTMLへ直接記録する長所は、外部APIとJavaScriptが不要、読み込みが安定、Gitで履歴管理できる、GitHub Pagesと相性がよい、検索・保存しやすいことです。短所は、追加のたびにHTML編集が必要で、投稿管理画面がなく、大量になると管理負荷が増えることです。

`article.update-entry`は活動記録1件のComponentです。構造と見た目がComponent、日付・タイトル・説明・URLがDataです。現在は両方をHTML内に持つ最小構成ですが、件数が増えたらDataだけをJSONやMarkdownへ分離し、Templateから生成するStatic Site GeneratorまたはCMSへ発展できます。XリンクはOptional Dataなので、投稿がない記録では`a`を省略しても記事が成立します。

`<time datetime="2026-09-10">2026.09.10</time>`はHTML time elementの例です。画面には人が読みやすい表記を出し、`datetime`には機械が解釈しやすいISO形式を置けます。存在しない日付をtemplateのまま公開せず、実際の日付へ両方を更新します。

件数に応じた発展の目安は次のとおりです。現時点ではPhase 1を維持し、過剰設計しません。

| 段階 | 管理方法 |
| --- | --- |
| Phase 1 | HTMLへ`article.update-entry`を直接追加 |
| Phase 2 | 年ごとのarchive HTMLへ分割 |
| Phase 3 | Markdown / JSONへDataを分離 |
| Phase 4 | Static Site GeneratorまたはCMSを導入 |

将来はRSS / Atom Feedも候補です。SNSのアルゴリズムに依存せず、サイト側から更新情報を配信できますが、今回は`feed.xml`や自動生成処理を実装していません。

#### Progressive Enhancementとの違い

Progressive Enhancementは最低限のHTMLを基礎にCSSやJavaScriptで体験を強化する考え方、Graceful Degradationは高機能版が失敗しても最低限利用可能な状態へ劣化させる考え方です。現在のUpdatesはさらに依存を減らし、主要情報を最初から静的HTMLに置いています。Xへの任意リンクが利用不能でも本文は読めるため、外部リンクに依存しない情報設計です。

### GitHub Pages

GitHub Pagesは、GitHub上のリポジトリに置いたファイルをWebサーバーから配信する仕組みです。

このサイトでは、リポジトリのルートにある `index.html` がトップページとして配信されます。`style.css` も同じ場所にあるため、HTML内の `<link rel="stylesheet" href="style.css">` から読み込まれます。

GitHub Pages自体の設定方法は、このREADMEの「公開方法」と「独自ドメイン設定の確認項目」にまとめています。

### Git / GitHub / GitHub Pages

| 名前 | 役割 | 混同しやすい点 |
| --- | --- | --- |
| Git | ファイルの変更履歴をcommitとして管理する仕組み | 手元のcommitは、まだGitHub上にない場合があります。 |
| GitHub | Git repositoryを置いて共有するホスティングサービス | ファイルがあることと、Pagesで配信済みであることは別です。 |
| GitHub Pages | repository内の静的ファイルをWeb配信する機能 | このサイトは`main`の`/ (root)`を公開元とする構成です。 |

Gitの内部やGitHub APIで見かける名前は、次の関係です。

```text
file contents -> blob (ファイル内容。名前や置き場所は含まない)
directory structure -> tree (名前・モード・blobや子treeへの参照)
snapshot + metadata -> commit (ルートtree・親commit・作者・日時・メッセージ)
main branch -> commitを指す更新可能な参照
GitHub上のmain更新 -> GitHub Pages build/deploy -> 公開サイト
```

Commit SHAはcommitを識別するIDです。同じ内容でも親やメッセージなどが変わると別のcommitになります。`main`という名前は特定のcommitを指しており、新しいcommitを反映すると指す先が進みます。blobやtreeを作っただけでは、まだ`main`を更新したことにはなりません。これは仕組みの説明であり、特定SHAの反映済みを保証するものではありません。[Git公式: Git Objects](https://git-scm.com/book/en/v2/Git-Internals-Git-Objects)

### CommitとDeployは別

```text
手元のファイルを保存
↓ Gitでcommitし、pushしてGitHubへ反映
GitHub上のmainが更新される
↓ GitHub Pagesのbuild/deployが実行される
公開サイトが更新される
↓ ブラウザが取得・表示する
```

GitHubの画面やAPIで直接commitする場合は手元からのpushを省略できますが、deployの段階は残ります。手元のビルド工程がなくても、Pages側の配信準備は別にあります。

`main`更新と公開更新は同時とは限りません。GitHubでは新しくても、deployが実行待ち・実行中・失敗なら公開サイトは古いままの場合があります。GitHubの`Actions`でPagesの実行結果と対象commitを確認し、`Settings` → `Pages`で公開状況を確認します。成功後も古い場合に調べる別要因がBrowser Cacheです。[GitHub Docs: 公開元とdeploy](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

### 独自ドメイン

独自ドメイン公開では、`CNAME`、DNS、GitHub Pagesがそれぞれ別の役割を持ちます。

```text
利用者
↓
tealabhokkaido.com
↓ DNS
GitHub Pages
↓
このリポジトリのindex.html
```

- `CNAME`: GitHub Pages側に、このサイトで使う独自ドメインが `tealabhokkaido.com` であることを伝えるファイルです。
- DNS: ドメイン管理サービス側で、`tealabhokkaido.com` や `www.tealabhokkaido.com` の行き先をGitHub Pagesへ向ける設定です。
- GitHub Pages: GitHub上のファイルをWebサイトとして配信する場所です。

`CNAME` ファイルの中身は `tealabhokkaido.com` の1行だけにします。`www` 側はDNSで `inhokkaido12345-lab.github.io` に向ける想定です。

リポジトリの`CNAME`ファイルとDNSのCNAMEレコードは同じものではありません。ファイルを書くだけでドメイン管理サービスのDNSまで変更されるわけではありません。DNSは接続先、Pagesは配信元、HTMLのcanonicalは検索エンジン向けの代表URLを担当します。

### Information Architecture

Information Architectureは、読む人が知りたいことへ順番にたどり着けるよう情報を配置する設計です。今は「誰か」「何をするか」「The TEAとの関係」「現在の活動」「どう連絡するか」という構造です。

| 現在の位置 | 読む人の疑問に対する役割 |
| --- | --- |
| Identity / Hero | どの活動主体のサイトか。正式ロゴとh1が名前を伝えます。 |
| About | 何をする活動で、どう取り組むか。 |
| Activities | どの領域を扱うか。能力・活動範囲を具体化します。 |
| Information | The TEAとの関係は何か。誤認防止のため本文中に明示します。 |
| Updates | 実際に何をしているか。公式サイトが保有する時系列の活動記録です。 |
| Contact | どう連絡するか。EmailとXプロフィールを示します。 |

最初にサイト名と活動概要を示し、活動領域、実績、プロフィールを並べる。The TEAとの関係、日付付きの記録、連絡先にはフッターからも移動できる。

Activitiesは「こういう領域を扱う」というCapability、Updatesは「実際にこれを行った」というEvidenceです。Capabilityだけでは自己申告に留まるため、今後、検証可能なEvidenceを少しずつ蓄積することに価値があります。ただし、公開できない活動や架空の実績を数合わせで追加しません。

Updatesには活動の進捗を日付順で、Worksには選んだ実績を写真で掲載する。

### Class / id / BEM風命名

現在の`<section class="section section--ruled" id="activities" aria-labelledby="activities-title">`は、共通スタイルと派生スタイルを使い、`activities`という固有の住所を持っています。

| 仕組み | 現在の例 | 改造時に合わせて見る場所 |
| --- | --- | --- |
| `class` | `section`や`activity-card`は複数要素へ再利用するスタイル・Component識別 | CSSの`.section`や`.activity-card`。名前を変えただけでは新しいスタイルは生まれません。 |
| `id` | `activities`はページ内で一意の識別子 | `href="#activities"`というFragment Linkの行き先です。 |
| `aria-labelledby` | `activities-title`というh2のidを参照 | 章の名前をその見出しから取得します。sectionのidとは参照の役割が違います。 |

章をコピーしたらidを重複させず、navの`href`と`aria-labelledby`も対応させます。`id`をCSSで指定することも可能ですが、現在は共通classをスタイルの中心にして、住所と見た目を分けています。

命名はBEM完全準拠ではなく、考え方を部分的に借りています。Blockは`brand` / `hero` / `activity-card`のような部品、Elementは`brand__logo` / `hero__layout` / `activity-card__media`のような部品内の部分、Modifierは`section--ruled`のような派生です。`__`や`--`がブラウザに特別な機能を与えるわけではありません。

## CSSを読むための基礎

### Logical Propertiesと単位

CSS Logical Propertiesは物理的な上下左右ではなく、文章の流れに基づく指定です。現在の日本語横書きでは`inline-size ≒ width`、`block-size ≒ height`、`margin-inline ≒ 左右margin`です。`writing-mode`や`direction`に応じて意味が対応しやすく、縦書き・多言語・RTL言語対応の出発点になります。ただしこのCSSには`width`や`border-left`等も残るので、言語設定だけで完全対応するわけではありません。

`rem`はルート要素の文字サイズを基準にした単位、`px`はCSSピクセル、`vw`はブラウザのviewport幅の1%です。文字設定に追従させたいサイズにはrem、線や上限などにはpx、画面幅に連動する余白・幅にはvwを使っています。`%`はプロパティごとの基準で決まり、現在のロゴ幅の`100%`は親の幅です。vwとは基準が違います。

### CSS関数とfr

以下のpx換算例は`1rem = 16px`の場合です。これは説明用の仮定で、サイトでルートの文字サイズを16pxに固定しているわけではありません。

| 正式名称と入力 | どう決まるか | このサイトでの意図・注意 |
| --- | --- | --- |
| CSS math function `min(48vw, 15rem)` | viewportが1000pxなら`min(480px, 240px)`から240pxを採用 | Headerロゴの巨大化を防ぎnavの場所を残します。820px以下では式自体が上書きされます。 |
| CSS math function `clamp(3rem, 6.8vw, 6.5rem)` | 同じ幅なら `clamp(48px, 68px, 104px)` で68px | 冒頭の上下の余白。820px以下では別指定 |
| Grid sizing function `minmax(0, 1fr)` | 0まで縮められ、残り幅を比率で分ける | Heroの右列や実績欄が内容によって広がるのを防ぐ。 |
| Grid notation `repeat(2, minmax(0, 1fr))` | 同じ列定義を2回繰り返す | タブレット幅の実績グリッドに使用します。 |

`fr`はfraction、Gridの余剰空間を分配する比率です。`1fr 1fr`は基本的に等分、`1fr 2fr`なら1:2です。まず固定列や`gap`などを考慮するため、`1fr`は画面幅の一定割合という意味ではありません。

冒頭の `.hero__layout` は左が `1.04fr`、右が `1fr`。例えば表示幅1000px、親幅960px、間隔50pxなら残りは910px。左に約464px、右に約446pxを割り当てる。右列の内側に縦罫と余白を取るため、文章に使える幅は右列の幅より狭くなる。

### Automatic Minimum Size

Flex/Grid itemは、既定の最小サイズが内容由来になる場合があります。長い文字列やSVGがあると「幅を縮めたはずなのに縮まず、横へはみ出す」原因になります。Headerの`.brand`にある`min-inline-size: 0`は、「必要なら内容より小さく縮んでよい」という許可で、幅を常に0にする指定ではありません。

`minmax(0, 1fr)`は同じ問題をGridの列側で避ける指定です。itemの最小幅と列の最小幅は別の階層なので、どちらが広がっているかを調べます。これだけで文字の折返しまで作られるわけではなく、画像の幅や長いURLも確認します。原因を見ずに`overflow: hidden`で隠すと、文章やフォーカス枠を切り落とし得ます。[MDN: min-width](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/min-width)

### Cascade / Specificity / Source Order / Inheritance

| 用語 | つまり何か | 現在の実装で読む場所 |
| --- | --- | --- |
| Cascade | 適用条件・出所・重要度などから、競合する宣言の優先順位を決める仕組み全体 | `@media`の条件が合うか、`!important`があるかも関わります。単に上から下ではありません。 |
| Specificity | 同じ優先段階でSelectorの詳細度を比べること | 通常はID、class等、要素名の順に数を比較します。`.activity-card h3` は `h3` より詳細です。 |
| Source Order | 詳細度なども同じ場合、後に書いた宣言が勝つこと | 基本指定とMedia Query内の`.brand__logo`。 |
| Inheritance | その要素で値が決まっていない継承プロパティを親から引き継ぐこと | 本文の`font-family`や`line-height`。marginやwidthは通常継承しません。 |

このサイトの`.brand__logo`は、基本の`min(48vw, 18rem)`を820px以下で`min(70vw, 16rem)`、460px以下で`min(78vw, 14rem)`へ上書きします。400pxでは両Media Queryが成立し、同じSelectorの後の指定が勝ちます。`block-size: auto`は再指定していないので基本ルールが適用され続けます。親から継承しているのとは違います。[MDN: Cascade](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Cascade/Introduction)

「CSSを変更したのに効かない」ときは、まずDevToolsで対象要素を選び、次の順に調べます。

1. Stylesで、後ろのルールから上書きされていないかを見る。
2. Media Queryに同じプロパティの別指定がないか、現在幅で条件が合うかを見る。
3. Specificityの高いSelectorや`!important`が優先していないかを見る。
4. 親からInheritanceされた値か、その要素へ直接指定された値かを見る。

候補のルール自体が出ないなら、Selectorの綴り、CSS構文、stylesheetのパス・読み込みを確認します。修正用の`!important`を足し続けると優先順位を追いにくくなります。

## 相対パスと別ページ化

現在は`base`要素を使っていないので、Relative URLはHTMLのURLを基準に解決されます。

| 種類 | 例 | 基準 |
| --- | --- | --- |
| Relative URL | `assets/brand/logo-horizontal.svg`、`style.css` | 現在のHTMLがあるディレクトリ。今はrootのindex.htmlからassets/brandへ進みます。 |
| Root-relative URL | `/assets/brand/logo-horizontal.svg` | 同じorigin(スキーム・ホスト・ポート)のルート。先頭の`/`が目印です。 |
| Absolute URL | `https://tealabhokkaido.com/` | スキームとホストを含むURL。canonicalはこの形式です。 |

将来`/projects/example.html`へ同じ`src="assets/brand/logo-horizontal.svg"`をコピーすると、`/projects/assets/brand/logo-horizontal.svg`を探してしまいます。その階層からなら`../assets/brand/logo-horizontal.svg`が候補です。

Root-relative URLは深さに依存しませんが、独自ドメインを使わないGitHub Pagesの`/tea-lab-hokkaido/`のようなサブパス公開では、そのサブパスを飛ばしてしまいます。Multi-page化時は公開URLとフォルダ構造を合わせて判断します。CSSの`url(...)`はHTMLではなくCSSファイルの位置を基準にする点も違います。

## ブランドアセット

ブランドロゴは `assets/brand/` で管理します。正式SVGはAffinity Designerから書き出したデータをそのまま配置しており、パス、色、viewBox、文字形状はサイト側で改変していません。

現在の構成:

| ファイル | 役割 |
| --- | --- |
| `assets/brand/logo-mark.svg` | Symbol / favicon / very small identity。ブラウザタブや小さな識別表示に使います。 |
| `assets/brand/logo-horizontal.svg` | Header / 横長スペース。ページ上部のCompact Brandに使います。 |
| `assets/brand/logo-vertical.svg` | 縦組みが必要な場合の予備。現在は読み込まない。 |

SVGを使う理由:

- ベクター形式なので、拡大縮小しても基本的にぼやけません。
- `viewBox`から固有の縦横比を得られ、CSSで幅と高さを適切に指定すると比率を保って表示できます。
- PNG/JPGなどのraster imageより、ロゴや記号のような形状に向いています。
- 文字はカーブ化済みのため、閲覧環境に同じフォントがなくてもロゴ形状が保たれます。

Asset Variantの考え方:

同じブランドでも、使う場所によって適した形が違います。Headerには横長ロゴ、faviconにはマーク単体を使います。`logo.svg` のような曖昧な重複ファイルは作らず、用途がファイル名から分かる命名にしています。

Responsive SVG / Intrinsic Size:

`style.css`では`width`で表示幅を決め、`height: auto`で高さを自動にしています。SVG内部の座標系である`viewBox`と、CSSで与える画面上のサイズは別物です。現在のSVGは`width="100%" height="100%"`を持ち、固定pxのIntrinsic Sizeに頼らず、`viewBox`から得られるIntrinsic Aspect Ratioを利用しています。

`viewBox` / SVG viewport / vector graphics / pathの対応と実測値は [ブランドアセットのSVG解説](assets/brand/README.md#svgの内部座標と表示サイズ) にまとめています。Asset Managementとして原本を`assets/brand/`に分け、将来の写真は`assets/images/`、共有画像は`assets/og/`、実績画像は`assets/works/`などへ分離できます。これらの将来用ディレクトリはまだ作成していません。

### 外部SVGとInline SVG

| 形式 | 特徴 | このサイトでの判断 |
| --- | --- | --- |
| 外部SVG: `<img src="assets/brand/logo-horizontal.svg">` | 独立したファイルを画像として読み込みます。同じファイルを複数箇所から参照でき、HTMLに大量のpathを含めずに済みます。 | Affinity書き出しデータをそのまま保管し、正式ブランド原本を保護しやすいため採用しています。 |
| Inline SVG: HTML内へ`<svg>...</svg>`を書く | 内部のpathもページのDOMになり、CSSのSelectorや`currentColor`、JavaScriptで操作できます。 | 色・形状を動的に変える用途には便利ですが、現在のロゴでは必要ありません。 |

外部SVGの内部pathへ、ページの`.brand__logo path`のようなCSSは届きません。親の`color`を変えてもロゴ内部の色は自動連動しません。今後monochromeやdark背景用の正式データができたら、別のAsset Variantとして追加して`src`を切り替えます。

ロゴ差し替え方法:

1. 同じファイル名で `assets/brand/` 内のSVGを差し替えます。
2. Headerのロゴサイズは `style.css` の `.brand__logo` を調整します。
3. faviconを別データにする場合は、`index.html` の `<link rel="icon">` の `href` を変更します。

注意:

- SVGのパス形状、ブランドカラー、viewBox、日本語文字形状、シンボル形状をサイト側で改変しないでください。
- SVGの `viewBox` は削除しないでください。
- 固定 `width` / `height` に依存しすぎず、CSS側の `max-inline-size` や `inline-size` で制御します。
- OGP画像には今回のSVGロゴをそのまま指定しません。SNS互換性を考えると、将来 `assets/og/` などへ1200x630程度のPNG/JPEGを別途用意する方針が安全です。
- faviconは現在 `logo-mark.svg` をそのまま使っています。小さなブラウザタブで細部が潰れる場合、将来favicon専用の簡略マークを追加できます。

## ブランドカラー

v1.1では正式ブランドパレットへ移行しています。CSSでは主に`:root`のSemantic Tokenを参照し、部品ごとに色の意味を管理しています。

| ブランド色 | CSS上の主なToken | 役割 |
| --- | --- | --- |
| `#F3EFE7` | `--color-bg`, `--color-surface` | Base / Background。サイト全体の基底面です。 |
| `#252829` | `--color-text` | Primary Text。本文と最重要文字です。 |
| `#2F5452` | `--color-brand` | Primary Brand。見出し、小ラベル、主要な線などに使います。 |
| `#8E3F35` | `--color-point` | Point / Signal。番号、強調、識別記号などに小さく使います。 |
| `#495C63` | `--color-muted`, `--color-steel` | Steel Dark。補助見出し、英字、Secondary Textに使います。 |
| `#7C908E` | `--color-steel-light`, `--color-line` | Steel Light。線、境界、弱い補助情報に使います。 |

`--color-brand` は「緑系の色」ではなく「ブランドの主要アクセント」という役割名です。将来ブランド色を変える場合も、変数名ではなく値を変更します。

ただし変数を変えると連動するのは`var(...)`で参照している箇所だけです。SVG内部の色、headの`theme-color`、CSS内の一部の半透明背景は個別指定です。`--color-line`と`--color-brand-soft`もRGB値を直接持っており、他のTokenから自動計算していません。`--color-steel-light`は現在パレット記録として定義され、`var()`での使用箇所はありません。全配色を変えるときは、これらと文字・背景のコントラストも確認します。

## 公式サイトの書体と配色

[Sharpening Sapporo](https://sharpening-sapporo.com/) から参考にしたのは、活動領域と実績を分け、実績写真と人物紹介から問い合わせに進める情報構成。書体と色はTLHの既存サイトを基準にする。背景・面・ボタンなどに白や別のグレーを直書きせず、上表の6色を使う。章の背景や写真枠の薄い色は、指定色を半透明にして生成りの上に重ねている。

| 対象 | 書体 | 変更箇所 |
| --- | --- | --- |
| 本文・説明・補助の英字 | IBM Plex Sans JP Regular（400） | `body` と `.activity-card h3 span` |
| 冒頭コピー・見出し・ナビ・英字の章名 | IBM Plex Sans JP SemiBold（600） | `.hero__lead`、`h1,h2,h3`、`.site-nav a`、`.section-kicker` |
| 正式ロゴの文字 | SVGに輪郭を保存済み | 原本から再出力。本文の書体変更には連動しない |

CSSの `font-family` は左から候補を探す。最初の書体が端末にない場合や、特定の文字を収録していない場合、後ろの候補で表示する。ブラウザ開発者ツールのElementsで本文と見出しをそれぞれ選択し、ComputedのRendered Fontsを見ると、実際に描画した書体が分かる。

書体の読み込みと適用は別工程。まず `index.html` が [共通のフォント定義](workforce/fonts/ibm-plex-sans-jp.css) を読み、次に `style.css` の `--font-sans` がそのファミリーを選ぶ。和文・欧文・数字の第一候補はすべて IBM Plex Sans JP。読み込み中は端末の書体で先に表示し、取得後に切り替わる。文字が変わらない場合は、NetworkのFont欄でWOFF2の取得エラーを確認する。フォントの出所と復元方法は [書体の説明](workforce/fonts/README.md) を参照。

別の書体を試す場合は、トップ専用のフォント定義を別の場所に置き、トップの `link` と `--font-sans` を組み合わせて変更する。共通の定義を直接変更すると勤怠・在庫にも影響する。単体版を作る場合は `scripts/export-homepage.mjs` の `embedFonts` と置換対象のリンクも合わせて変更する。

## Hero構造

生成りの地に見出しと概要を並べ、ヘッダー下の二重罫と段間の縦罫で読む順序を示す。トップで使う画像は正式ロゴとタブ用のマークだけ。本文は文字だけで成立する。書体の再配布に必要な OFL.txt は残す。

| 変えたいもの | 検索する場所 | どう変わるか |
| --- | --- | --- |
| 冒頭の2行 | `.hero__lead` | `<br>` の位置で改行。長い文章はさらに折り返す |
| 左右の幅 | `.hero__layout` | 左の `1.04fr` を `1fr` に変えると両列が同じ幅になる |
| 上の二重罫 | `.site-header__inner` | `3px double` を `1px solid` に変えると細い1本線になる |
| 右の段落 | `.hero__content` | 末尾のリンクの前に `<p>追加する文章</p>` を挿入する |
| 段間の縦罫 | `border-inline-start` | `.hero__content` の指定を変える。820px以下では1列になり、縦罫も消える |

### 行間と段落の実験

`[M09]` を検索。`line-height: 2` を `1.6` に変えると、段落の中が詰まる。元に戻し、今度は `.hero__content > p + p` の `margin-top` を `.875rem` から `2rem` に変えると、段落の間だけが広がる。`>` は親の直下、`+` はすぐ次の兄弟要素を選ぶ。最初の段落や末尾のリンクにはこの規則がかからない。商品説明と注意書きを別段落にする場面でも同じ仕組みを使える。

### 章と項目の違いを作る

`[M10]` を検索。ヘッダーの01〜04は本文の同じ番号を探す手掛かり。案内や活動記録を挟んでも章番号は動かない。章を入れ替えるならヘッダーと本文の `.chapter` を同時に直す。A-01 と W-01 は表示順から決まる。顧客に伝える管理番号には使わない。

試しに `style.css` の `--color-wash` の不透明度を `.105` から `0` にして再読み込みする。章の背景が生成りに戻っても、太い境界線から章の切れ目を追える。次に色を戻し、`border-top: 2px solid var(--color-brand)` の太さだけ1pxに変える。一度に一つずつ試すと、色面と罫線のどちらが読みやすさに影響するかを比べられる。

## Activities拡張

`#activities` の `.activity-list` に6件の `article.activity-card` がある。1件追加するときは開始タグから閉じタグまで複製して英語見出し、和文見出し、本文を変える。CSSの `counter-reset` で親要素の番号を初期化し、`counter-increment` で各記事を数える。途中に追加しても手で振り直す必要はない。

PCは2列、820px以下は1列。各活動の `<div class="activity-card__media"></div>` に画像がない場合は `:not(:has(img))` が枠を畳む。写真を入れる場合はその中に次のように書く。例の画像パスと代替テキストは実物に合わせる。

```html
<img src="assets/activities/tea.webp" alt="茶葉の試作風景" loading="lazy">
```

## 実績とプロフィールを公開用に差し替える

1. `index.html` の `id="works"` を検索する。W-01〜09はレイアウト確認用の空欄。掲載する分だけ残し、下の例のように `li` ごと入れ替える。空欄用の `aria-hidden="true"` を残すと支援技術から画像やリンクが見えなくなる。
2. 実績が入ったら `p.works-status` を削除する。詳細ページがない場合は `img` だけを入れ、ページを作成したらその画像を `<a href="works/tea.html">…</a>` で囲む。画像だけのリンクでは `alt` がリンク名になる。
3. `assets` フォルダの中に `profile` フォルダを作り、公開用の写真を入れる。写真の位置情報を確認する。例のファイル名は実際の拡張子と大文字・小文字を含めて合わせる。
4. `[M06]` 直後の空の `<div class="profile__photo"></div>` を下の写真枠の例で置き換える。次に、見出しの下の `<p>準備中</p>` だけを氏名と自己紹介の例に差し替える。`id="profile-title"` は見出しと節を結び付けているので残す。

実績1件の例

```html
<li class="work-card">
  <figure>
    <img src="assets/works/tea.webp" alt="写真に写っている内容を記入" loading="lazy">
    <figcaption>ここに実績名と制作年を記入</figcaption>
  </figure>
</li>
```

写真枠の例。画像未用意で試すなら一時的に `src="assets/brand/logo-mark.svg"`、`alt="練習用ロゴ"` に変えられる。

```html
<div class="profile__photo">
  <img src="assets/profile/hoshina.webp" alt="保科の写真" loading="lazy">
</div>
```

氏名と自己紹介の例。段落を増やすときは p の行だけ繰り返す。

```html
<h3>ここに氏名を記入</h3>
<p>ここに自己紹介を記入</p>
```

枠の幅と高さは4対5。`object-fit: cover` は隙間ができない倍率まで写真を拡大・縮小する。縦長で頭が切れたら `style.css` に `.profile__photo img { object-position: 50% 20%; }` を追加する。枠より横長の写真なら上下には動けないので、最初の数値を変えて左右を合わせる。写真の全体を残すには同じセレクターに `object-fit: contain` を指定する。余った部分には枠の背景が見える。

| 画面幅 | Worksの列数 | Profileの順序 |
| --- | --- | --- |
| 821px以上 | 3 | 左に写真、右に見出しと紹介 |
| 461〜820px | 2 | 写真の下に紹介 |
| 460px以下 | 1 | 写真の下に紹介 |

列数を変えるには `.works-grid` の `repeat` の最初の数を変更する。各列の幅を均等にする指定が `minmax(0, 1fr)`。写真は幅4対高さ3。説明文が長くなっても写真を押し縮めないよう、縦横比は img にだけ指定する。空欄は小さな番号付きの枠で、`aria-hidden="true"` を外すと仮番号は消える。縦横の間隔は `gap: 20px`、820px以下は14pxに指定する。画面幅の境界では両側の数値で確認する。

## 手元で表示して1ファイルにまとめる

**編集用と閲覧用の区別**　普段開くのは `index.html`。書き出した1枚には HTML の教材コメントがなく、画像とフォントが長い文字列になっている。CSS を編集しても以前の単体版には反映されない。変更後にもう一度書き出す。

新しいフォルダに `index.html`、`style.css`、`assets/brand` 内の3種類のSVG、`workforce/fonts` フォルダ一式を同じ階層でコピーする。単体版も作るなら `scripts/export-homepage.mjs` もコピーする。新しく追加した写真は指定したフォルダに置く。

通常のサイトでは必要な文字の分割だけを取得する。単体版では次のコマンドで246個のWOFF2と著作権表記・OFLライセンスを自動で埋め込む。これでオフラインでも書体を再現できる。

別のPCにHTMLだけを渡すと、相対パスで指定したCSSと画像が見つからない。単体版が必要なら、Node.jsを使って次のように書き出せる。エクスプローラーで `index.html` のあるフォルダを開き、アドレス欄に `powershell` と入力してEnter。次を1行ずつ実行する。

```powershell
node --version
node scripts/export-homepage.mjs TLH-preview.html
```

Node.js が未導入で `node` が認識されない場合でも、通常の編集と表示はできる。単体版が必要なときだけ [Node.js](https://nodejs.org/ja) をインストールし、PowerShell を開き直す。

出力先はこのフォルダ。既存ファイルを上書きしないため、2回目は末尾を `TLH-preview-2.html` などに変える。スクリプトはCSSを `style` に入れ、画像を文字列にしたデータURLへ変換する。元のHTML・CSS・画像を編集して再出力する。出力ファイルは確認用で、公開用の `index.html` へ上書きしない。別ページや連絡先のリンク先までは同梱されない。

単体版だけ失敗したら、`[M08]` の変換条件を確認する。`EEXIST` は出力名の重複、`ENOENT` は読み込むファイルや保存先フォルダの不足を示す。素材は `assets/` 以下に置き、パスは半角英数字、ハイフン、下線、ドット、スラッシュを使う。画像の src は半角の二重引用符で囲む。変換はこのHTMLの書き方に合わせているため、リンクタグを書き換えた場合はスクリプト内の検索文字列も照合する。

確認時には320pxと390pxでロゴ下のナビからWorksへ移動し、横スクロールや文字切れがないかを見る。PCではヘッダーとフッターのリンクにTabで順に移動し、Enterで対象の見出しが表示されることを確かめる。実画像を入れた後はトリミングも確認する。

## 魔改造MAP

| やりたいこと | 主に触る場所 | 関係する概念 |
| --- | --- | --- |
| ロゴを変更する | `assets/brand/` と `index.html` のHeader | SVG / Asset Management / Asset Variant |
| Headerだけマーク単体にする | `index.html` の `.brand` と `.brand__logo` | Decorative Image / Accessible Name |
| 文章の間隔を変える | `style.css` の `[M09]` | 行の高さと段落の余白 |
| monochromeロゴを追加する | `assets/brand/` と参照元の `src` | Asset Management / Design System |
| dark background用ロゴを追加する | `assets/brand/` と背景を使うsection | Theme / Contrast / Asset Variant |
| favicon専用簡略マークを追加する | `assets/brand/` または `assets/favicon/` と `head` | favicon / SVG / Browser Metadata |
| ロゴサイズを変更する | `style.css` の `.brand__logo` | Intrinsic Size / max-inline-size / Responsive SVG |
| ブランド色を変更する | `style.css` の `:root` | CSS Custom Properties / Design Token / Semantic Token |
| Heroレイアウトを変更する | `style.css` の `.hero__layout` | CSS Grid / Responsive Design |
| Heroに写真を入れる | `index.html` の `.hero` 周辺と `style.css` の `.hero__layout` | HTML `img` / Responsive Image / Layout |
| HeroにCTAボタンを入れる | `index.html` の `.hero__content` | Link / Button / Above the Fold |
| Activitiesを追加する | `index.html` の `article.activity-card` | Component / Semantic HTML |
| 写真の右にプロフィールの文字をまとめる | `[M06]` の `.profile__introduction` 内に見出しと段落を置く | CSS Grid の直下の子、文書順 |
| 写真と文章の縦位置を揃える | `.profile-layout` の `align-items` を `start` で上揃え、`center` で中央揃え | Grid のブロック軸の配置 |
| 実績の列数を変更する | `style.css` の `.works-grid` | CSS Grid / Grid Layout |
| スマホ表示を変更する | `style.css` の `@media` | Responsive Design / Breakpoint / Cascade |
| OGP画像を追加する | `index.html` の `head` | OGP / Twitter Card / Social Metadata |
| 実績を追加する | `index.html` の `.works-grid` | Semantic HTML / Information Architecture |
| 別ページ化する | 新規HTMLファイルとナビゲーション | Multi-page Static Site |
| サイト独自の動きを追加する | `style.css` または将来の自作`script.js` | Animation / Interaction / prefers-reduced-motion |
| 問い合わせフォームを作る | `index.html` の `#contact` | Form / Backend / Privacy |
| ダークモードを作る | `style.css` の `:root` とMedia Query等 | Theme / CSS variables / color-scheme |
| ゲーム事業を将来追加する | Activitiesまたは新規section | Information Architecture / Content Strategy |
| 本文幅を変える | `style.css` の `--container` と `.container` | Layout / max-width / margin-inline |
| フォントを変える | `index.html` の書体CSSと `style.css` の `--font-sans` | Font Stack / CSS Inheritance |
| 見出し階層を整理する | `index.html` の `h1` / `h2` / `h3` | Semantic HTML / Accessibility |
| ナビ項目を増やす | `index.html` の `nav` と対応する `section id` | Fragment Link / id / href |
| メールアドレスを変更する | `index.html` の`#contact`にある表示文字と`mailto:` | URI Scheme / Contact Information |
| Xアカウントを変更する | `#contact`のXリンクと、該当する活動記録の任意リンク | External Link / Content Audit |
| 活動記録を1件追加する | `#updates`の`.updates-list` | `article` / Component / Static Content |
| 活動日を変更する | `.update-entry__date`の表示と`datetime` | Semantic HTML / HTML time element |
| X投稿リンクを追加する | 該当`.update-entry`内の`a` | External Link / Optional Data |
| X投稿リンクを削除する | 該当`.update-entry`内の`a`だけ | Optional Data / Content Ownership |
| 活動記録の並びを変更する | `.updates-list`内の`article`順 | Source Order / Chronological Log |
| 日付列の幅を変更する | `style.css`の`.update-entry` | CSS Grid / `minmax()` / `fr` |
| スマホのUpdatesを変更する | 460px以下の`.update-entry` | Responsive Design / Breakpoint |
| 代表実績を掲載する | `#works` の `.work-card` | Information Architecture / Evidence |
| 100件以上を管理する | UpdatesのData管理方式 | JSON / Markdown / SSG / CMS |
| X埋め込みを再導入する | 原則非推奨。目的と障害時の影響から再検討 | External Dependency / Vendor Lock-in |
| X以外のSNSを追加する | Contactまたは新しいsection | External Link / Information Architecture |
| RSSを将来追加する | `feed.xml`または将来の生成処理 | RSS / Atom / Syndication |
| 深い階層へページを増やす | 新規HTMLの`src` / `href`とCSSの`url()` | Relative URL / Multi-page Static Site |
| 縦書き・RTLへ対応する | Logical Propertiesと残っている物理方向の指定 | writing-mode / direction / Internationalization |
| CSSが効かない理由を調べる | DevToolsのStyles / Computed | Cascade / Specificity / Source Order |
| 公開が更新されない理由を調べる | GitHubの対象commit、Pagesのdeploy、Network | Git / Deployment / Browser Cache |

## Browser DevToolsで実験する

Browser DevTools / Developer Toolsは、表示中のページを調べて試しに変更するブラウザの開発者ツールです。Chrome / EdgeではF12で開けます。端末によってはFn+F12、または右クリックの「検証」から開きます。

1. 要素選択ツールでHeaderロゴなどを選び、`Elements`でHTML構造とclassを見る。
2. `Styles`で適用されるCSSを見る。打消し線は上書きの手がかり、プロパティのチェックボックスは一時的に無効化する実験に使えます。
3. `Computed`でブラウザが最終的に計算した幅や色を見る。式を書いた場所と、実際に決まった値を区別できます。
4. `Device Toolbar`のResponsiveモードで幅を変える。821px / 820px、461px / 460pxの両側を見るとBreakpointによる差が分かります。

例えば`.brand__logo`の幅を一時的に変えて、navがどう折り返すかを観察します。外部SVGの内部pathはこのページのElementsには現れないので、ロゴの形状ではなく画像の表示枠を選びます。

通常のDevTools編集は、その場のブラウザ表示だけの変更です。再読み込みで戻り、ローカルのHTML/CSSやGitHub上のファイルは変更されません。永続化機能を別途設定しない限り、壊して試せる実験場として使えます。結果を採用するときに初めて実ファイルを編集します。端末シミュレーションだけで実機のフォントや操作まで完全再現できるわけではありません。[Chrome DevTools: CSSの確認と変更](https://developer.chrome.com/docs/devtools/css)

## Browser Cacheと更新確認

ブラウザはCSS、SVG、画像などをcacheして再利用する場合があります。ただし「古い表示」の原因がcacheとは限らないので、次の順で切り分けます。

1. GitHub上の`main`で目的のファイルとcommitを確認する。ローカル保存だけで止まっていないかを見る。
2. その更新に対応したPages deployが成功したかを見る。実行待ちや失敗なら、cacheを消しても更新されません。
3. 公開ページを通常リロードし、まだ古ければChrome / EdgeのCtrl+Shift+Rで強制再読み込みを試す。
4. DevToolsの`Network`を開いて再読み込みし、CSS/SVGのRequest URL、Status、Response、cache利用表示を確認する。404はまずパスを、200/304は内容や再検証の結果を調べます。

Networkの`Disable cache`は通常DevToolsを開いている間の診断に使えます。全履歴やCookieの削除から始める必要はありません。faviconは独自にcacheされる場合があるため、`link rel="icon"`の参照と実ファイルを確認してから、タブを開き直す等で確かめます。

## 困ったときの診断表

| 症状 | 最初に見る場所 | 切り分け方 |
| --- | --- | --- |
| ロゴが出ない | `src` / `assets/brand/` / GitHub上のfile | 名前の大文字小文字や階層を照合し、Networkで404を確認。Windowsでは気付かない綴りの差も公開先では影響し得ます。 |
| CSSが効かない | DevTools Styles / Cascade / Media Query | 読み込まれているか、Selectorが一致するか、後から上書きされるかを調べる。 |
| スマホだけ崩れる | `@media` | 820pxと460pxの条件を確認。460px以下では両方のブロックが適用候補です。 |
| 横スクロールが出る | width / min-size / overflow | はみ出す要素をElementsで特定し、固定幅・Automatic Minimum Size・長い文字列を確認。bodyは現在320pxの最小幅を持ちます。 |
| GitHubでは変わったがサイトが古い | Pages deploy / Browser Cache | mainの対象commit、deploy成功、ブラウザ取得内容の順に見る。 |
| faviconが変わらない | favicon cache / `link rel="icon"` | 参照先とGitHub上のSVGを先に確認し、タブの再表示等を試す。 |
| ページ内リンクが飛ばない | `href="#..."` / `id` | 参照先の綴りとidの一意性を確認。ARIAが参照する見出しidとの混同にも注意。 |
| 色を一括変更したい | `:root` Design Token | var()の参照範囲を確認。外部SVGや直接指定の色まで自動では変わりません。 |
| Activitiesを増やしたい | `article.activity-card` | `activity-list`内へコピーし、h3・説明文・写真を更新。番号は自動。 |
| ロゴ比率がおかしい | SVG viewBox / `block-size: auto` | 原本を修正する前にCSSの幅と高さ、親の制約、viewBox内の余白を確認。 |
| h1の文字設定を変えてもロゴが変わらない | `h1.visually-hidden` / SVG | 見出しは意味、ロゴは視覚表現を担当。SVGの文字はカーブ化済みです。 |
| h1が見えない | `.visually-hidden` | 現在は意図した動作。削除やdisplay:noneにせず、支援技術に残る見出しかを確認。 |
| フォームの内容が届かない | Contact / formの送信先 | 入力画面と受信・保存処理は別。現在はフォーム自体を実装していません。 |
| メールリンクで何も起きない | `mailto:` / OS・ブラウザの既定メールアプリ | Webサイトが直接送信する機能ではありません。hrefの綴りと端末設定を切り分けます。 |
| Xリンク先が違う | `#contact`または該当`.update-entry`の`href` | プロフィールリンクと個別投稿リンクを区別し、実URLと表示名を照合します。 |
| 活動記録が出ない | `index.html`の`#updates` / `.update-entry` | templateがHTMLコメント内のままでは表示されません。実データを入れたarticleがコメント外にあるか確認します。 |
| 活動記録のXリンクだけ開かない | 該当`a`の`href` | placeholder URLのままではないか、実際の投稿URLかを確認します。本文表示とは別の故障です。 |
| 日付と本文がずれる | `style.css`の`.update-entry` | Gridの列定義、gap、子要素のclassを確認します。 |
| スマホでUpdatesが横にはみ出す | 460px以下の`@media` / `min-inline-size` / Grid | 1列への上書きが効くか、長いURLや固定幅が追加されていないかを確認します。 |
| 削除したX Widgetの空白が残る | 旧埋め込み用wrapperやCSS | 現在のコードには専用wrapperを置きません。公開先が古い場合はPages deployとcacheも確認します。 |

## 教材として学ぶ順序

1. `index.html`のmainを読み、Hero → About → Activities → Works → Profile → Information → Updates → Contactの情報順と見出し階層を追う。
2. classとidを手がかりに`style.css`を検索し、`:root`から部品へのvar()参照を追う。
3. DevToolsで1つの値を試し、min() / clamp() / Grid / min-sizeが実サイズにどう効くかを見る。
4. 820px / 460pxの前後を試し、StylesとComputedで上書きを確かめる。
5. Updatesのコメント内templateを読み、ComponentとData、必須項目とOptional Dataの境界を見る。
6. ブランドアセットの説明を読み、SVG原本とCSSの表示サイズ、h1と画像の意味分担を理解する。
7. ファイル保存 → commit → GitHubへの反映 → Pages deploy → cacheの順を確認し、小さな変更を1つずつ履歴に残す。

## 3. 公開方法

このサイトはGitHub Pagesで公開する想定です。現在の公開URLは `https://tealabhokkaido.com/` です。

1. GitHubリポジトリ `inhokkaido12345-lab/tea-lab-hokkaido` のルートにファイルを配置します。
2. GitHubのリポジトリ画面で `Settings` → `Pages` を開きます。
3. `Build and deployment` の `Source` を `Deploy from a branch` にします。
4. Branchを `main`、フォルダを `/ (root)` に設定します。
5. `Custom domain` に `tealabhokkaido.com` を設定します。
6. DNS反映後、`Enforce HTTPS` が選択可能になったら有効化します。

既に公開済みの場合は、上記設定を変更せず、`index.html`、`style.css`、`README.md`、`assets/brand/README.md` などのファイル更新だけを反映します。

## 4. 独自ドメイン設定の確認項目

GitHub Pagesの公式ドキュメントに基づく設定です。既に公開済みで問題なく動いている場合、DNSを不用意に変更する必要はありません。

### GitHubで確認する操作

- GitHubアカウントまたはOrganizationで、可能であれば `tealabhokkaido.com` のドメイン所有確認を行う。
- リポジトリの `Settings` → `Pages` でCustom domainが `tealabhokkaido.com` になっていることを確認する。
- `Enforce HTTPS` が有効になっていることを確認する。

### ドメイン管理サービスで確認するDNSレコード

apexドメイン `tealabhokkaido.com`:

| 種別 | ホスト名 | 値 |
| --- | --- | --- |
| A | `@` | `185.199.108.153` |
| A | `@` | `185.199.109.153` |
| A | `@` | `185.199.110.153` |
| A | `@` | `185.199.111.153` |

IPv6も使う場合:

| 種別 | ホスト名 | 値 |
| --- | --- | --- |
| AAAA | `@` | `2606:50c0:8000::153` |
| AAAA | `@` | `2606:50c0:8001::153` |
| AAAA | `@` | `2606:50c0:8002::153` |
| AAAA | `@` | `2606:50c0:8003::153` |

`www.tealabhokkaido.com`:

| 種別 | ホスト名 | 値 |
| --- | --- | --- |
| CNAME | `www` | `inhokkaido12345-lab.github.io` |

注意:

- ワイルドカードDNSレコード（例: `*.tealabhokkaido.com`）は設定しないでください。
- `www` のCNAME値にはリポジトリ名を含めません。
- DNS反映には最大24時間程度かかる場合があります。

参考:

- [GitHub Docs: Managing a custom domain for your GitHub Pages site](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site)
- [GitHub Docs: Verifying your custom domain for GitHub Pages](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/verifying-your-custom-domain-for-github-pages)

## 5. 今後拡張する場合の場所

### サイト名

`index.html` 内の以下を更新してください。

- `<title>`
- `og:title`
- `twitter:title`
- ヘッダーの `.brand`
- Hero内の `<h1>`
- Footer

### About文章

`index.html` の `id="about"` セクション内にあるコメント `About文章` の直後を編集してください。

### Activities

`index.html` の `id="activities"` セクション内にある `article.activity-card` を追加・編集してください。

### Contact

`index.html`の`id="contact"`にある`contact-list`を編集します。メールアドレスは画面上の文字と`href="mailto:..."`をセットで変更し、Xは`href`と表示中のハンドルをセットで変更します。既存の活動記録に同じアカウントの個別投稿リンクがある場合は、必要に応じて別途監査します。

`mailto:`はメール作成を要求するURI Schemeです。端末の既定メールアプリに依存し、サイトから直接送信する処理ではありません。問い合わせフォームに変える場合は、HTMLの入力欄とは別に受信・保存先を用意します。

### Updates / 活動記録

活動記録を1件追加する手順は次のとおりです。

1. `index.html`の`id="updates"`へ移動し、`.updates-list`内の「活動記録追加テンプレート」をコピーする。
2. コピーした`article.update-entry`をHTMLコメントの外へ置く。
3. 最初の1件を公開する場合は、`p.updates-placeholder`を削除する。
4. `time`の画面表示を実際の日付にし、`datetime`を`YYYY-MM-DD`形式にする。
5. `h3`へ活動タイトル、`p`へ短い説明を入れる。
6. 実在するX投稿を補足参照させる場合だけリンクを残し、正しいURLへ変更する。投稿がなければ`a`を削除する。
7. 架空情報やtemplateの`YYYY`、仮URLが残っていないことを確認し、DesktopとMobileで表示する。

新しい記録は原則として新しい順に並べます。並びはHTMLのSource Orderそのものであり、CSSは日付順へ自動整列しません。日付列と本文列の見た目は`style.css`の`.update-entry`、スマートフォンの1列化は460px以下のMedia Queryで管理しています。

10件程度なら直接追加、50件前後では年別archive、100件以上ではMarkdown / JSONへのData分離やStatic Site Generator / CMSを検討します。ただし、件数だけを理由に直ちに道具を増やさず、更新頻度と作業負荷を見て移行します。

### 配色・フォント・余白

`style.css` 先頭の `:root` にあるCSS変数を編集してください。

主な変数:

- `--color-bg`
- `--color-surface`
- `--color-text`
- `--color-muted`
- `--color-line`
- `--color-brand`
- `--color-point`
- `--color-steel`
- `--color-steel-light`
- `--color-brand-soft`
- `--font-sans`
- `--container`
- `--space-*`

### セクション追加

`index.html` 内のコメント `セクション追加位置` の下に、新しい `section` 要素を追加してください。

## 将来の拡張候補

今回は実装していませんが、将来的に次のようなセクションやページを追加できます。

- Projects
- Products
- Research Notes
- Equipment
- Software
- Games
- News
- About詳細
- Contact Form

追加時は、まず `index.html` に新しい `section` を作り、必要になった段階で複数HTMLファイルへ分けるのが単純です。フォームの受信処理やCMSの管理機能は、現在のHTML/CSSだけでは賄えません。静的ページと外部サービスを組み合わせる構成も可能なので、導入前に公開ページと処理側の役割を分けて検討してください。

## 公開前に確認したい点

2026-09-09のコメント監査では、説明の誤りと実コードの確認事項を分けました。`.visually-hidden`の未使用説明、HeroとFirst Viewの混同、BreakpointやCascadeの不正確な説明は訂正済みです。以下は当時の記録です。

| 区分 | 現在の状態と確認事項 |
| --- | --- |
| 実コード上の不整合 | 活動番号の`.activity-card__code`は`--color-point`を指定していますが、`.activity-card p`の方がSpecificityが高いため、実際には`--color-muted`が優先します。番号へPoint色を使う意図かどうかを確認してから修正する箇所です。 |
| 変更済み | キーボード操作のフォーカス枠にはブランドの深緑を使い、暗いフッターでは生成り色に切り替えます。 |

コメント量に起因する点として、元の文字コード宣言は先頭1024バイトの範囲をわずかに超えていました。今回、その前のコメントを短くして範囲内へ戻しました。`meta charset`要素の位置関係・属性・値は変更していません。今後も冒頭に長い説明を追加せず、詳細はREADMEへ置きます。[HTML Standard: 文字コード宣言](https://html.spec.whatwg.org/multipage/semantics.html#charset)



<details>
<summary>過去のWorkforce開発・公開記録（当時の状態）</summary>

> **2026-11-03の現在地**：LINE勤怠の通常打刻・日別一覧・直接訂正・本人申請/承認は公開済みで、架空社員の保存を確認済みです。実社員開始は別、打刻受付は最後の確認でOFF。[現行の説明と改造入口](workforce/README.md)を優先してください。

> **TLH勤怠管理のプログラムを読む人へ**：現役LINE画面の説明は [workforce/README.md](workforce/README.md)、GASの各ファイルと削除時の影響は [TLHコード構造と魔改造ガイド](https://github.com/inhokkaido12345-lab/tlh-platform/blob/main/docs/コード構造と魔改造ガイド.md) にあります。旧試作・未採用コードは現役と区別してください。

> **現在の操作順・設定・改造レシピ**は[Workforceの作業入口](workforce/README.md)から参照。日付付き説明は履歴です。GAS一時編集案は取り下げ、安全な新環境初期管理者入口は未整備。本登録保留・打刻受付閉鎖を維持します。

> **学習用**：[Workforce画面テストの説明](tests/README.md)は架空DOMでの練習用です。本物の登録/打刻を作る必要はありません。

## 過去のWorkforce開発記録（当時の到達点）

> **2026-10-15 UI1**: 所有者の了承により、勤務状態・打刻を上、完了分集計を下、管理者操作を別tabへ簡易整理。機能はD16のまま、通信/認可/計算/保存は変更しません。本登録保留・受付閉鎖を維持。[配置・改造箇所・確認方法](workforce/README.md)。

> **2026-10-13：Workforce D17はGASの修正合成の計算基礎（本番経路へ未接続）。** 全267テスト成功。画面ソースはD16のまま、LINE操作不要。実承認/実修正/再修正は未実装、既存の修正拒否・本登録保留・受付閉鎖を維持。[制約と開発状況](workforce/README.md)。

> **2026-10-13：Workforce D16の有効社員なし拒否をLINEで利用者確認済み。** 正常暦月集計は模擬検査のみ。無書込、本登録/受付開放/給与保存なし。10月12日の公開記録はGAS版30/Pages公開・全237テスト成功。[結果と制約](workforce/README.md)。

> **2026-10-12：Workforce D15の有効社員なし拒否をLINE実機で確認（利用者報告）。** GAS版29/Pages公開・全217テスト成功。正常な完了勤務集計は模擬検査のみ。無書込、本登録/受付開放/給与計算なし。[結果と制約](workforce/README.md)。

> **2026-10-12：Workforce D14の受付停止表示をLINE実機で確認（利用者報告）。** GAS版28/Pages公開・全194テスト成功。本登録/実受付開放なし、実打刻保存は未確認。状態別4コマンド・固定ID再送・原簿追記/読戻し。[操作と制約](workforce/README.md)。

> **2026-10-12：Workforce D13の有効従業員なし拒否がLINE実機で成功（利用者報告）。** 本登録/打刻書込なし。正常な勤務外/勤務中/休憩中は模擬検査のみ。全164テスト成功。[結果・手順・制約](workforce/README.md)。

> **2026-10-12：Workforce D12の事前登録データの氏名訂正・停止がLINE実機で成功（利用者報告）。** 訂正/停止後の読み直しと両監査action行を確認。本登録は保留、ACTIVE従業員の操作は実機未確認。全136テスト成功。[結果・手順・制約](workforce/README.md)。

> **2026-10-12：Workforce D11の管理者確認・招待発行・未使用取消しがLINE実機で成功（利用者報告）。** 本人の招待受取りは未確認。管理者の事前登録・24時間招待・取消し・本人のLINE登録。D9/D10診断も残す。[結果と手順](workforce/README.md)。

> **D8実機成功。** GitHub ActionsからGASへの配布・公開更新が復旧し、LINEで「管理者権限：有効です」を確認済み。両リポジトリのmainが正本です。GAS手動ソース編集や新しい外部サービスは使っていません。


### Workforce LINE MINI App

TLH WorkforceのLINE MINI App frontend smoke testは、
既存のGitHub Pages配信基盤を再利用する。

公開パス:

```text
https://tealabhokkaido.com/workforce/
```

実ファイル:

```text
workforce/index.html
```

構成:

```text
LINE MINI App
→ GitHub Pages
→ LIFF SDK
→ GAS backend
```

最初の段階では認証tokenや勤怠APIをまだ送らず、
GitHub Pages上で `liff.init()` が成功することだけをsmoke testする。

LIFF IDは公開識別子なので、現在のsmoke testでは
`workforce/index.html` に本番用LIFF IDを直接設定する。

これにより、LIFF初期化の確認から
GitHub Pages → GAS publicConfig という余計な依存を外している。

Channel Secret、LINE ID token、LINE userId、従業員情報、
勤怠、給与、銀行情報などの秘密/個人データは
静的HTMLへ置かない。


### Workforce LIFF診断版 D2（2026-10-09）

MINI Appのブラウザ上で `/workforce/` が開いた後、
「GitHub Pagesを読み込みました / LIFFを初期化しています。」の表示のまま止まる場合があった。

この2文はもともとHTMLに書かれた初期値と、JavaScriptの初期表示が同じだったため、
ページのキャッシュ・JavaScript未起動・LIFF SDKの初期化待機を画面だけで区別できなかった。

診断版D2では次を追加した。

- 画面上に `診断版 D2 (2026-10-09)` を常時表示する。表示されないなら古いHTMLの可能性
- JavaScriptが実行されたら `診断 1/3`、LIFF SDKを検出したら `診断 2/3`
- `liff.init()` が成功したら `診断 3/3`
- `liff.init()` が15秒以内にsettleしなければ `LIFF_INIT_TIMEOUT` を表示
- SDK未読込なら `LIFF_SDK_MISSING` を表示
- URLのquery/hashはLIFFの認証情報を含み得るので画面やログへ表示しない

`Promise.race` のtimeoutは診断用で、LIFF SDK内の通信を中断しない。
また本画面はまだID token取得・打刻・給与処理を行わない。

テストするURL:
`https://miniapp.line.me/2011940133-JXUDzLnG`

ページキャッシュが疑わしい場合は、LINE内のMINI Appを閉じてから改めて開き、
まず診断版D2が表示されているか確認する。


### 2026-10-09: LIFF初期化成功 → 次段階のID token取得を検証

スマートフォンのLINE MINI Appで診断版D2が次を確認した。

```text
診断 3/3 — LIFF初期化に成功しました
liff.init: 成功
LINEアプリ内: true
LINEログイン済み: true
LIFF SDK: 2.31.2
OS: android
初期化所要時間: 1073ms
```

これで、GitHub PagesのWeb表示、LINE MINI AppからのEndpoint起動、
LIFF SDK初期化、LINEログイン状態確認は成功した。

**注意:** これはLIFF側の初期化成功であり、TLHバックエンドで本人確認したわけではない。

診断版D3を実装し、`liff.getIDToken()` の取得可否を次に確認する。
ID tokenは公開してはいけない認証情報なので、画面・ログ・localStorage等に
tokenの値や一部を出してはいけない。診断版では存在確認の結果だけを表示する。
LINE公式によると、取得には `openid` スコープが必要。

期待する画面:

```text
診断 4/4 — LINE ID tokenの取得に成功しました
LINEアプリ内: true
LINEログイン済み: true
LINE ID token取得: 成功（token値は非表示）
GAS側の本人確認: 未実施
```

もし `ID_TOKEN_MISSING` なら、LINE Developersの本番用LIFFの
`openid` 権限が利用可能か確認する。

今後のサーバー本人確認は別工程。GitHub PagesのJavaScriptや
LIFFのログイン済みフラグをサーバー認可根拠にせず、
raw ID tokenを**安全な送信経路**でGASへ渡し、
LINE公式のID token検証APIと対象チャネルID照合を行う。
旧The TEAチェックインのJSONPは、tokenの送信や勤怠・給与APIへ流用しない。

LINE公式参照: https://developers.line.biz/ja/reference/liff/


### 2026-10-10: D3 実機テスト成功 — LINE ID token取得まで完了

利用者のAndroid端末上で、本番用 LINE MINI App の診断版D3を実行し、次を確認した。

```text
診断 4/4 — LINE ID tokenの取得に成功しました
liff.init: 成功
LINEアプリ内: true
LINEログイン済み: true
LINE ID token取得: 成功（token値は非表示）
GAS側の本人確認: 未実施
LIFF SDK: 2.31.2
OS: android
初期化所要時間: 1047ms
```

これでクライアント側の起動経路:

```text
LINE MINI App
→ GitHub Pages /workforce/
→ LIFF SDK
→ LINEログイン状態確認
→ 生ID token取得
```

までは実機で成功した。tokenそのものは画面・ログに表示していない。

**未完了:** LINE ID tokenのGAS側検証・TLH Accountとの照合。クライアントの
`liff.isLoggedIn()` だけを本人確認や打刻権限の根拠として扱ってはいけない。

**次の技術課題:** GitHub Pagesは静的ホスティングで、GAS ContentServiceは
ブラウザからのcross-origin POSTに対してCORS/redirectの制約がある。
旧The TEAチェックインのJSONP方式をID token送信や業務処理に流用しない。

現在の構成を維持しつつ認証APIを接続するには、GASにPOSTしそのJSON応答を返す
小さなサーバー側ゲートウェイ（同一origin APIを用意できる外部ホストなど）、
または同等の安全な通信経路を設計する必要がある。
追加ホストの採用・費用/運用条件は別途決定する。

さらに、本番用LIFF IDを使用中なので、GASの `LINE_CHANNEL_ID` は
**本番用内部チャネルのChannel ID** と一致させる必要がある。
Developing Channel IDのままだと、LINE verify APIの
`client_id` 照合で失敗する可能性が高い。
Channel IDは公開識別子だが、Channel Secretをソースやチャットに貼らない。


### 2026-10-10: 最小構成へ方針固定 — GitHub Pages + GAS（通信の往復PoC）

利用者の決定は「初心者でも役割を理解できる、最小構成」。
Cloudflare / Vercel / 新規hosting / 新たな契約は追加しない。

最終的な役割は、LINE＝ログイン入口、GitHub Pages＝画面、
GAS＝本人確認・業務処理、Sheets/Drive＝保存のみ。

ただしブラウザのCORS制約により、GitHub PagesからGASへ
`fetch()` し直接レスポンスを読むことは簡単ではない。
CORS回避のためにLINE ID tokenをURL/JSONPへ載せることは禁止。

Google公式にHtmlServiceの外部iframe埋込み機能
`setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)` がある。
ただしGoogleのiframe sandboxやブラウザ制約があるため、
**この方式がLINE MINI App内で動くかはまだ未確認**。

まず、機密情報を送らない小規模PoC:

```text
GitHub Pages /workforce/bridge-test.html
        │
        ├─ フォーム POST（action=bridgePing + ランダムnonce）
        ↓
GAS Web App / doPost()
        │
        ├─ 固定値PONGのHtmlServiceレスポンスを生成
        ↓
別origin iframe（画面には表示しない）
        │
        └─ window.top.postMessage(PONG, "https://tealabhokkaido.com")
        ↓
GitHub Pagesでnonceを照合して画面へ表示
```

※フォームにLINE token・従業員情報・給与情報は**一切含めない**。
frameの `load` だけで成功判定はせず、正しいnonceを含むPONGを確認する。
`window.postMessage` の通信元とnonce検証はPoC用の暫定。
機密APIへ流用する前に、Google iframeのorigin挙動を実機で確認し、
メッセージ認証・期限・リプレイ対策・クリックジャッキング防止を設計する。

Google公式:
- https://developers.google.com/apps-script/reference/html/x-frame-options-mode
- https://developers.google.com/apps-script/guides/html/reference/run

関連コード:
- backend: `tlh-platform/gas/workforce/Api.gs` の `serveBridgePing_`
- frontend: `tea-lab-hokkaido/workforce/bridge-test.html`

Google Apps Script のクラウド反映は別工程。
GitHub mainへコードがあるだけではWeb Appデプロイは更新されない。
現状 `clasp push` がGoogle OAuth `invalid_rapt` で停止するため、
再認証復旧後にGAS Web Appへ新コードを反映する必要がある。
その後 `https://tealabhokkaido.com/workforce/bridge-test.html` のボタンからP1をテスト。

P1が失敗した場合はiframe内のGoogle側制約が原因候補。
未検証のまま個人情報・ID tokenを使った本番APIを実装しない。


### 2026-10-10: GitHub Pages ↔ GAS 往復疎通 P1成功、LINE内検査D4を追加

使用者がPCの通常ブラウザで
`https://tealabhokkaido.com/workforce/bridge-test.html` を操作し、
次の結果を確認した。

```text
通信成功 — PONGを受信しました
GitHub Pages → GAS（POST）→ HTMLのpostMessage → GitHub Pages
往復所要時間: 3017ms
送信したのはPINGとランダムな検査IDだけ
```

この結果により、「新しい中継サービスがなければGASから応答を返せない」
という当初の想定は**少なくとも通常ブラウザの非機密往復通信については誤り**と判明した。

現在の最小構成:

```text
LINE MINI App
   └─ GitHub Pages：画面・LIFF SDK
           └─ HTML form POST（隠しiframeへ）
                   └─ 既存GAS doPost
                           └─ HtmlServiceからpostMessageで返事
                                   └─ GitHub Pages画面更新
```

**注意:** P1ではまだLINE内の動作も、ID tokenの安全な送信も確認していない。
単なる公開PING/PONG成功は、安全な給与・勤怠APIが完成したという意味ではない。

次に `tea-lab-hokkaido/workforce/index.html` を
診断版D4へ更新し、LIFF初期化・LINE ID token存在確認（D3成功済み）のあとに、
**GASにPINGを送る** ボタンを追加した。

- LINE MINI App内からのみ実機確認する。入口 `https://miniapp.line.me/2011940133-JXUDzLnG`
- ボタンから送るのは `action=bridgePing` とランダムなnonceだけ
- ID tokenは本番GASへ**まだ送らない**
- PONG成功なら往復時間とLINEアプリ内=trueを表示
- 15秒を超えたらタイムアウト診断を表示する

次の作業はLINE MINI App内でD4を開き、実際にボタンを押して結果を確認すること。
それまで認証用のform POSTを実装しない。

重要なセキュリティ注記:
P1/D4の `event.origin === 'null'` 許容・nonce照合は公開PONG向けの診断。
このまま機密情報の受信へ拡張しない。
本人確認経路を実装するときはiframeのwindow階層、認証メッセージの送信元、
Origin/source検証、stateを変更するAPIへのCSRF対策、UIのclickjacking対策を
改めて設計する。

新規Cloudflare Workerは公開していない。既存の
`workers/workforce-api` は採用していない代替案のまま。


### 2026-10-10: LINE MINI App実機でGASとの双方向通信D4成功

Android版LINE MINI Appで診断版D4を開き、
ログイン済みLIFFから「GASにPINGを送る」ボタンを押した。

実機スクリーンショットで次の結果を確認した。

```text
診断 4/4 — LINE ID tokenの取得に成功しました
liff.init: 成功
LINEアプリ内: true
LINEログイン済み: true
GAS通信テスト（PING/PONG）
通信成功 — PONGを受信しました。
往復所要時間: 3337ms
LINEアプリ内: true
LINEの認証情報は送信していません。
```

確定した動作経路:

```text
LINE MINI App / GitHub Pages
    → HTML form POST (action=bridgePing, nonce)
    → GAS doPost
    → HtmlService
    → postMessage
    → 元のLINE MINI App画面でPONG表示
```

**成果:** Cloudflareなどの新規外部サービスを追加しなくても、
既存のGitHub PagesとGASの間で、非機密情報の双方向通信が
LINEアプリ内で実際に成立することを証明した。

**未検証:** ID tokenをGASへ安全に送信すること、GASでLINE公式検証を
完了すること、TLH Account照合、従業員権限、打刻記録、給与計算。
PONGは利用者本人確認の証拠ではない。

次工程では「tokenを含むPOST」の機密性および、
Google HtmlServiceの埋込みとpostMessageの送信元検証、
応答をどのframeへ送るか、リプレイ／CSRF／クリックジャッキング対策を
設計・確認する。現行D4のnonceとevent.origin='null'容認は
公開PING応答に限る暫定的な判定であり、
そのまま機密データのレスポンスに転用しない。

現時点でユーザーによる新規サービス登録やCloudflareの導入は不要。


### 2026-10-10: D5 — GASサーバー側LINE本人確認の実装完了・実機待ち

前回D4で、LINE MINI AppからGitHub Pages ↔ GASの非機密PING/PONG往復が
実機成功（3,337ms）した。

今回は同じ既存通信路を利用し、**LINE ID tokenのサーバー検証だけ**を追加。
Cloudflareなどの新しいサービスは使っていない。

```text
本番LINE MINI App（LINEアプリ）
 → GitHub Pages /workforce/ （診断版 D5）
 → liff.getIDToken()（ユーザーがボタンを押した時だけ）
 → HTML form HTTPS POST（body: action/nonce/idToken）
 → GAS /exec doPost() → BridgeAuth.gs
 → LINE公式 POST /oauth2/v2.1/verify
      client_id = GASのLINE_CHANNEL_ID
 → GAS HtmlServiceで成否のみのHTMLを生成
 → postMessage（固定origin指定）
 → MINI App画面へ「GAS側のLINE本人確認: 成功/未成功」
```

本番用LINE Channel IDとGAS Script Propertyの`LINE_CHANNEL_ID`が一致していなければ、
LINE公式の検証は`Invalid IdToken Audience`等で拒否する。
現在のGASには本番用Channel IDが設定されていることを**まだ実機検証していない**。

実装位置:

- `tlh-platform/gas/workforce/BridgeAuth.gs` — tokenの形式検査、LINE検証、非機密応答作成
- `tlh-platform/gas/workforce/Api.gs` — `bridgeVerifyLine` のPOSTルート
- `tlh-platform/gas/workforce/LineAuthService.gs` — LINE公式Verify API呼び出し
- `tea-lab-hokkaido/workforce/index.html` — D5本人確認テストボタン

検証用のCI `Test TLH LINE Auth Bridge` は **6件すべて成功**。
Google Apps Script Web AppのデプロイもGitHub Actions `success`。
GitHub PagesのD5デプロイも`success`。

**注意:** CIはmockであり、実際のLINE token・正しいChannel IDの組合せで
本人確認できたことを意味しない。ユーザーのLINE実機操作が次の工程。

実機での手順:

1. LINE MINI App `https://miniapp.line.me/2011940133-JXUDzLnG` を再度開く。
2. 画面が「診断版D5」であることを確認。
3. 「LINE本人確認を試す」を押す。
4. 「GAS側のLINE本人確認: 成功」または固定エラーコードを確認。
5. 結果のスクリーンショットを送る。生のtokenは絶対に送らない。

セキュリティ境界:

- 生ID tokenはフォームPOST bodyにだけ入れる。URL、console、Spreadsheet、ログ、READMEへ保存しない。
- GASの応答へLINE userId、token、氏名、個人情報を含めない。
- この成否表示は画面上の診断であり、打刻権限やTLH Accountの登録・閲覧を許可しない。
- postMessageの`origin='null'`許容＋nonceはこの非機密診断の相関確認専用。
  仕事・給与・個人情報を返すときにはframe検証、CSRF、クリックジャッキング、
  情報漏えいへの別設計が必要。
- 現段階ではGASからGoogle Sheetsの登録情報を取得・変更しない。

LINE公式：https://developers.line.biz/ja/reference/line-login/#verify-id-token


### 2026-10-10: D5実機成功 — LINE公式APIによるID token検証／GASの意味

Android端末のLINE MINI Appから診断版D5で「LINE本人確認を試す」を押し、
次の結果を実機画面で確認した。

```text
診断版 D5 (2026-10-10)
liff.init: 成功
LINEアプリ内: true
LINEログイン済み: true
LINE ID token取得: 成功（token値は非表示）

GAS通信テスト:
通信成功 — PONGを受信しました
往復所要時間: 1945ms

LINE本人確認テスト（GAS側）:
GAS側のLINE本人確認: 成功
LINE公式APIがID tokenを検証しました
往復所要時間: 3321ms
TLH Account照合: 未実施
従業員情報・給与情報: 未取得
```

したがって、以下の経路が実機で成立した。

```text
LINE MINI App（LIFF）
  → GitHub Pages（画面）
  → HTTPS form POST（ID tokenはbodyのみ）
  → Google Apps Script（GAS）
  → LINE公式 Verify ID token API
  → GAS HtmlService（固定の成功フラグのみ）
  → postMessage
  → GitHub Pages画面へ表示
```

重要: この結果は**LINEアカウントの認証成功**である。
特定の従業員本人であること、TLH Accountへの紐付け、勤務権限を
証明したわけではない。今後、検証済みの`sub`とTLH Identities/Usersの紐付け、
招待による登録、従業員権限の検査を順に進める。

#### 初学者向け：GASとは

GAS = Google Apps Script（Googleが運営するクラウドのスクリプト実行環境）。
JavaScriptベースで、Google SheetsやDriveへアクセスしたりWebアプリの
サーバー処理を担当できる。ユーザー側PCの常時起動は不要。

- LINE MINI App: 従業員がアプリを開き、LINEでログインする入口
- GitHub Pages: HTML/CSS/JavaScriptの画面を配信する「フロントエンド」
- GAS: LINE tokenのサーバー検証・打刻・集計等の「バックエンド」
- Google Sheets/Drive: 業務記録の保存先
- GitHub: GASや画面のコードの変更履歴と正本
- clasp: GitHub内のGASコードをGoogle Apps Scriptへアップロードする開発ツール
- CLASP_AUTH_JSON: claspがGoogleへデプロイするためのOAuth認証情報であり、
  LINE従業員本人確認用tokenとは無関係

`clasp push`はコードの転送、`update-deployment`は既存Web Appの
公開版更新。GASのデプロイ認証`invalid_rapt`の再発可能性は依然残る。

#### セキュリティと次の実装

D5は読み取り専用の本人確認診断。給与、銀行口座、従業員の個人情報、
打刻データをまだ返していない。これをそのまま業務APIへ拡張せず、
GAS側でTLH Account照合・招待・権限判定を追加する前に
CSRF・iframe clickjacking・postMessage origin/source検証・
秘密データのレスポンス方針を再評価する。

### 2026-10-10: D6 — TLH Account・従業員紐付け状態の読み取り専用診断

D5でLINE公式による本人確認が実機成功した後の工程。
**LINEログインだけで従業員登録を自動作成しない。** 設計決定稿に従い、初回登録は管理者による招待制とする。

#### 現在実装した処理

```text
LINE MINI App（診断版D6）
 → GitHub Pagesで「登録状態を確認する」を押す
 → LINE ID tokenをHTTPS form POST bodyへ入れてGASへ送る
 → GASでLINE公式verify APIによる本人確認
 → IdentitiesでLINEの認証済みsubを検索
 → UsersでTLH Accountを特定
 → EmployeeProfilesで有効な従業員情報を確認
 → 固定の状態コードのみpostMessageで返す
```

返す4つの状態:

- UNREGISTERED: LINE本人確認は成功しているがTLH Accountは未登録。招待が必要
- ACCOUNT_ONLY: TLH Accountはあるが、有効な従業員情報はない
- EMPLOYEE_LINKED: TLH Accountと有効な従業員情報が紐付いている
- ACCOUNT_INACTIVE: 登録済みだがTLH Accountが無効

エラー: INVALID_NONCE / INVALID_ID_TOKEN_FORMAT / LINE_VERIFY_REJECTED / ACCOUNT_STATUS_UNAVAILABLE。
コード以外の内部エラーやLINE userId・従業員ID・氏名・給与情報は返さない。

#### 正本のソースとテスト

- backend: tlh-platform/gas/workforce/BridgeAccountStatus.gs
- backendルータ: tlh-platform/gas/workforce/Api.gs の bridgeAccountStatus
- データ参照: AccountService.gs と WorkforceService.gs
- frontend: tea-lab-hokkaido/workforce/index.html
- テスト: tlh-platform/tests/bridge-account-status.test.mjs
- Actions: Test TLH Account Status Bridge（成功）、Deploy GAS Workforce DEV（成功）

Google Sheetsの書込みや招待発行は今回一切行わない。LINE実機でのD6成功はまだ未確認。

#### 次の設計工程

招待登録の際は管理者が先にEmployeeProfilesを用意し、従業員専用の招待を発行する。
招待の生トークンはSheetへ保存せずハッシュを保存し、有効期限・一度だけの使用・対象従業員・本人確認を検査する。
同時登録時のLockServiceや、途中失敗時の整合性・管理者権限も必須。

注意: 今回のiframe/postMessage通信は登録状態の診断用。LINE本人確認とクライアントのnonceは将来の業務認可の代わりではない。
給与・勤怠・個人情報の返却や更新を実装する際には、送信元の検証、opaque origin 'null'、CSRF、クリックジャッキング、応答漏えい対策を別途設計する。

初学者向け: LINEのAuthenticationは『誰がログインしたか』、TLH Account/Identitiesは『TLHの誰に対応するか』、EmployeeProfileは『従業員として存在するか』。


### 2026-10-10: D6 LINE実機でTLH Account未登録を正常判定

Android版LINE MINI Appの診断版D6にて「登録状態を確認する」を実行。
実機画面で次を確認した。

```text
TLH Account登録状態テスト
登録状態の確認: 成功
LINE認証済みですが、TLH Accountは未登録です。
招待コードによる登録が必要です。
GASでLINE ID tokenを再検証済み
往復所要時間: 3886ms
今回のテストではデータの追加・変更をしていません。
```

これで、次の読み取り経路がLINE実機で完走した。

```text
LINE MINI App → LIFF ID token取得
→ GitHub Pages → HTTPS form POST
→ GAS / LINE公式ID token検証
→ Identities・Usersを検索
→ 未登録（UNREGISTERED）を固定の状態コードで返す
→ postMessage → LINE MINI Appへ結果表示
```

未登録という結果はエラーではなく、LINE認証が済んでいる一方で
TLH Accountのデータがまだ作られていないことを正しく表す。

**この確認だけでは招待による新規アカウント発行・EmployeeProfileとの
紐付け・管理者権限の付与・打刻の実施は一切していない。**

次工程は新規アカウント作成と従業員招待の設計・実装。
初心者が理解できる最低限の構造、管理者による事前登録、
一度だけ使える招待コード、LINE公式本人確認、重複防止、
同時更新時の整合性保護を必須条件とする。
将来の自由登録TLH Accountと、勤怠への従業員権限付与は独立させる。


### 2026-10-10: D7 — 自分のTLH共通アカウントを作り、あとから初期管理者へ設定

利用者は「まず自分のTLHアカウントを作成し、実際にログインして確認する」方針を選択した。
アカウント作成と初期管理者権限の付与を**別々の操作**にする。

- **一般登録**: LINE ID tokenをサーバー側で検証し、UsersとIdentitiesに新しいTLH IDを作る。RoleAssignmentsとEmployeeProfilesには書かない
- **初期管理者の付与**: 所有者がGAS編集画面で特定のTLH IDを指定し、`grantFirstTlhAdmin_` を手動実行してTLH_ADMINを1件付与する
- **従業員登録**: 招待制。管理者だからといってEmployeeProfileを勝手に作らない
- **将来の一般向け登録**: Users/Identitiesと従業員権限が分かれているので、既存コードを拡張可能

D7のLINE画面:
`https://miniapp.line.me/2011940133-JXUDzLnG`

新しいボタン:
`自分のTLHアカウントを作成する`

安全上の理由で、登録は初期状態で**無効**。
GASスクリプトプロパティ`TLH_ACCOUNT_SIGNUP_ENABLED`が完全に`true`と一致した時だけ、
LINE公式本人確認が成功した人物本人のTLHアカウントを新規作成する。

最初のテストでは管理者が短時間だけ`true`へ変更し、
登録したらすぐ`false`へ戻す。設定が開いている間は他のLINE利用者も一般アカウントを作成できるため、
初期段階では開けたまま放置しない。ただし一般登録では管理者権限を得られない。

実装:
- `tlh-platform/gas/workforce/RegistrationService.gs`: SheetsへUsers/Identitiesのみ追加、排他制御と二重登録防止
- `tlh-platform/gas/workforce/BridgeRegistration.gs`: token検証と固定コード応答
- `tlh-platform/gas/workforce/FirstAdminSetup.gs`: 所有者だけがエディタから行う初期管理者付与
- `tea-lab-hokkaido/workforce/index.html`: 新規登録用D7診断UI
- `tlh-platform/tests/registration.test.mjs`: Mockによる11件の単体テスト

初期管理者の操作は
`tlh-platform/gas/workforce/README.md` の「10. 初めてのTLHアカウント作成と初期管理者設定（D7）」に、
初心者向けの具体的な画面操作として記録した。

今回のGitHub Actionsの単体テスト11件とGASデプロイは成功。
LINEの実機からUsers/Identitiesへ正しく登録できたかはまだ未確認。
登録が成功したら、D6の「登録状態を確認する」で`ACCOUNT_ONLY`へ変わることを確認する。


## 初学者向け：サイト全体のファイル役割・削除影響

TLHのホームページとLINE勤怠管理は同じGitHub Pages上にあるが、実行されるHTMLは別。

| ファイル | 司ること | 削除したらどうなるか | 一般化・魔改造 |
| --- | --- | --- | --- |
| `index.html` | TLH公式サイトの文章・ページ構造・SEO/OGP | `https://tealabhokkaido.com/`のトップページが失われる。勤怠の`/workforce/`は別HTML | Semantic HTML。文章・セクションはこちら |
| `style.css` | トップページのブランド配色・見た目・レスポンシブ | ページの文章は残るが見た目・余白・配置が崩れる | CSS Custom Properties。色は`:root` |
| `CNAME` | GitHub Pagesと`tealabhokkaido.com`独自ドメインの関連付け | GitHub Pagesのカスタムドメイン設定・公開URLへ影響し得る。変更はDNSとGitHub Pages設定の確認が必要 | DNS/Hosting configuration。むやみに削除しない |
| `assets/brand/logo-mark.svg` | ブラウザfaviconなどの小さいブランド識別 | マーク画像を参照する表示が欠ける | Vector asset。原本のpath編集は禁止 |
| `assets/brand/logo-horizontal.svg` | ヘッダーの横長ロゴ | ヘッダーロゴが表示されなくなる | Asset variant。CSSから表示サイズ調整 |
| `assets/brand/logo-vertical.svg` | トップHeroの主ロゴ | Heroの主ブランド表現が消える | SVGのviewBoxと表示幅を区別 |
| `workforce/index.html` | **現役LINE MINI App画面** | LINE勤怠管理のボタン・LIFF起動が壊れる | 詳細は[workforce/README.md](workforce/README.md) |
| `workforce/bridge-test.html` | GAS PING/PONGの単独試験 | 現役のMINI Appは変わらないが試験画面が失われる | Cross-origin integration smoke test |
| `assets/brand/README.md` | ロゴSVGの保護・配置・サイズ調整手順 | プログラムは動くが、原本を誤って加工する危険が増す | Asset management |

**ファイルを物理削除する前に**、その名前が参照されている場所をGitHub全体で検索し、
代替の実装へ参照を差し替えてから削除する。PNG/JPEGやSVGをコピーする場合でも、
同じ名前の異なる版が複数混ざらないよう整理する。

別リポジトリのGAS処理ファイルと削除影響の全体図：
[TLHコード構造と魔改造ガイド](https://github.com/inhokkaido12345-lab/tlh-platform/blob/main/docs/コード構造と魔改造ガイド.md)。


### 2026-10-11: D8 — LINE実機の初期管理者権限の読み取り診断

`workforce/index.html`をD8へ更新し、`自分の管理者権限を確認する`ボタンを追加。

処理はLINE ID tokenをHTTPS form POST bodyへ送信し、GASがLINE公式による本人確認と`RoleAssignments`内の`TLH_ADMIN/GLOBAL/ACTIVE`・有効期間を再検査する。返すのは`ACTIVE_TLH_ADMIN`など固定コードのみで、個人ID・給与情報・Sheetのレコード内容は返信しない。

D8は**診断用**であり、管理者表示を今後の書込APIの認可代わりに使ってはならない。

**公開履歴：** 2026-10-11はGAS配布が`invalid_rapt`で停止していたが、2026-10-12に配布・既存Web Appの更新が復旧し、LINEで「管理者権限：有効です」を確認した。Google Cloud scopeを含めない認可を検証し、CIが認証情報を更新してから配布する検証も成功。GASの正本14ファイルと公開版の一致、既存URLの維持を確認済み。詳しい経緯は[配布認証の復旧記録](https://github.com/inhokkaido12345-lab/tlh-platform/blob/main/docs/GAS-配布認証修復.md)。翌日以降の再配布は未検証。

削除すると：`workforce/index.html`内のD8カード・専用iframe・対応イベント処理を消すと管理者権限の診断のみ使えなくなる。既存の`RoleAssignments`は削除されない。

</details>

## TLH Account 共通入口

全体設計は[2026-11-17の現行適用ガイド](https://github.com/inhokkaido12345-lab/tlh-platform/blob/main/docs/TLH_PLATFORM_ARCHITECTURE.md)から参照します。共通所属API・一般登録受付・全アプリSSOの完成と、登録画面の公開は別に判定します。

在庫アプリだけを使う人も、`/account/` で本人情報の確認とThe TEAの従業員招待・受取を行えます。[利用手順・再構築・APIの境界](account/README.md)。打刻・在庫の業務処理や既存ID・保存先は変更しません。一般登録の受付開始は別の判断で、この画面の追加だけでは開放しません。

## 焼き菓子予約の実機試験

本人限定の通知試験を実施すると、管理画面に試験中の予約番号とLINE受付件数を表示する。終了後は「通知予定・履歴」で確認する。試験では従業員向けの文面も試験担当者本人だけに送り、グループには送らない。試験設定は予約専用サーバーで管理し、公開サイトには送信先や認証情報を置かない。

お客様へのLINE通知は1行目に【お申し込み受付・未確定】【ご予約確定】などを表示する。「LINEでご連絡」は定型文の1行目の【見出し】を変更できる。自由入力で見出しを省いた場合は【店舗からのご連絡】が付く。確認画面で送信前の文面を確認する。

予約台帳の上部で未回答の予約番号を押すと該当の明細を開ける。承認前に商品別の製造見込みを確認する。回答日の19時30分から「まもなく期限」、20時以降は「承認漏れ・要対応」を表示する。期限後はお客様にご連絡のうえ、見送りを記録する。変更を見送った場合は元の確定予約が残る。試験中のLINE配信は停止している。

試験中の電話番号は架空の固定値を使う。予約台帳の「全予約」で予約番号または受取名を探し、「LINEでご連絡」を開く。定型文または自由入力から予約番号と日時を含む文面を確認できる。配信停止中はプレビューまで。実際の電話番号を自由記入欄に入力しない。

店舗の休業日は予約台帳のカレンダーで日付を選び「休業日にする」から登録する。その日の受取だけが対象。製造不可日は設けず、他の日の予約や既存の確定分、通知予定は変更しない。対象の予約がある場合は店舗から個別に連絡する。

予約台帳の「商品設定」で味ごとに「編集」を押し、「商品情報」を開くと原材料・アレルゲン・消費期限・保存方法を登録できる。空欄は未登録として表示する。予約画面には選択した受取日に販売する味の情報、予約履歴にはお申し込み時の情報が表示される。実際のレシピと一致するかは店舗で照合する。

店舗スタッフは [管理入口](https://tealabhokkaido.com/software/commerce/admin/) をブラウザで開き、ログイン前に「The TEA 予約台帳」をアプリとして追加できる。iPhone・iPadはSafariの共有メニューで「ホーム画面に追加」を選ぶ。アプリの範囲は `software/commerce/admin/` 内に限定する。管理入口の通信断には再読み込みを案内し、予約や認証情報はService Workerに保存しない。権限確認と通信は引き続き必要。お客様用と認証復帰用のページには設定を付けない。

software/commerce/ はThe TEAのLINEから開く試験画面。店舗用は [予約台帳](https://tealabhokkaido.com/software/commerce/admin/) から入り、既存の従業員用LIFFの下にある software/worktime/commerce/ を通って同じタブで台帳を表示する。実際の注文は受け付けない。

画面の変更はTLH Commerceのソース側で行う。Node.js 24で `node --test` の後、`node scripts/build-gas.mjs` に予約専用のLIFF IDとウェブアプリURLの順で渡す。生成した dist/site/software/commerce/ と dist/site/software/worktime/commerce/ をそれぞれ同じパスに配置し、Google用コード、店舗許可、台帳と認証情報は含めない。試験用の店舗画面で「予約サーバーの接続を確認」を押すと、ログイン前の要求が拒否されることを確認できる。

お取り置き期限の案内では、期限までに受け取れない場合のキャンセル扱いと、ご用意した商品の店頭販売を二文で伝える。予約画面とLINE通知の文面はTLH Commerceの `src/rules.mjs` にある `pickupTerms` から生成する。取り置きは受取予定から1時間。試験中のLINE通知は停止したままにする。

[The TEA ORDER](https://tealabhokkaido.com/software/commerce/) と[店舗用の予約台帳](https://tealabhokkaido.com/software/commerce/admin/) は、上から「The TEA」「ORDER」「COCONOSUSUKINO」の3行で構成するロゴをヘッダー左側に置く。ロゴの中で3行を中央揃えにして、操作ボタンは右側に置く。台帳のログイン案内・認証復帰先・ログイン後の画面も共通の透過画像 `/software/commerce/Order.png` を読み込み、ORDER の文字から背景を透かす。色を変えるときは TLH Commerce の `web/theme.css` で `.order-brand` の `--order-ink` を調整する。既定は本文と同じ濃茶（#362318）。原稿を更新する場合は `node scripts/build-order-logo.mjs "原本のパス"` で `web/Order.png` を作り、`web/brand.mjs` の画像寸法と代替テキストを確認する。営業用ファイルを再生成し、画像も同じ階層に公開する。

商品のこだわりは[予約台帳](https://tealabhokkaido.com/software/commerce/admin/)の「商品設定」で味ごとに「編集」を押し、「キュレーション（任意）」に240文字以内で入力し「設定を保存」。新商品・味の追加時にも入力できる。写真の有無を問わず、次に注文画面を読み込むと価格と数量の下に表示される。3行に収まらない場合は「続きを読む」で全文を開ける。空欄で保存すると紹介文だけを消せる。原材料、アレルゲン、消費期限、保存方法は「商品情報」に記入する。紹介文は予約明細や通知には入らない。

商品写真は[予約台帳](https://tealabhokkaido.com/software/commerce/admin/)の「商品設定」で、登録済みの味ごとに「写真を追加」を押し、正方形の範囲を確認して「写真を保存」。差し替えと削除は「写真を変更」から行う。JPEG・PNG・WebPに対応。予約サイトはスマホで72px、PCで96pxの写真を表示し、タップで拡大する。画像は予約専用のApps Scriptが別ファイルで管理する。商品の写真をこの公開リポジトリに追加する必要はない。実装更新時は非公開の TLH Commerce のREADMEに従い、サーバーの固定版を先に更新し、同じビルドで生成した予約画面と台帳を配置する。

お客様用の `commerce.js` と店舗用の `admin/ledger.js` は内容が異なる。両者をコピーして使い回さず、店舗入口とログイン復帰先のHTMLは同じ版の `admin/ledger.js` を参照させる。画面の組み立てはTLH Commerceの `src/bundle.mjs`、日別製造数と承認後の見込みは `src/production.mjs` で管理する。公開サイトを更新してもGoogle側の処理は更新されない。

お客様の「ご予約」と「ご予約一覧」は同じタブで本人確認した内容を使って表示する。取得後30秒以上での画面移動・復帰時には裏で再取得する。お急ぎの場合は一覧の「更新する」を使う。初回読取、更新中、送信中はTimeと同じリングが表示される。変更時は `node scripts/connected-qa.mjs --gas` で模擬試験後、上記の生成手順でHTML、JavaScript、スタイルを同時に配置する。

### 従業員のLINEログイン

#### スマートフォンのログインが途中で止まる場合（2026年12月16日）

スマホのホーム画面から起動し、L02が繰り返される場合は「LINEアプリで予約台帳を開く」または「LINEアプリで在庫管理を開く」を押す。LINEの中でそのまま操作する。元のアプリにはログイン状態を転送しない。共通の認証画面に「TLH Work Time」と表示される場合がある。

固定の入口は [予約台帳](https://miniapp.line.me/2011940133-JXUDzLnG/commerce/?launch=line) と [在庫管理](https://miniapp.line.me/2011940133-JXUDzLnG/inventory/auth/return/?launch=line)。LINE Developersの本番用エンドポイント `/software/worktime/` からの相対パスを [LINEミニアプリのパーマネントリンク](https://developers.line.biz/ja/docs/line-mini-app/develop/permanent-links/) に付ける。LINE内で新しく本人確認を始めるので、元のブラウザのCookieや一時保存が共有されなくてもよい。`?launch=line` 単独の入口ではSDK初期化後にLINE内・ログイン済み・IDトークン取得を確認し、サーバーで従来どおり権限を確認する。ブラウザ認証の応答が混ざったURLや営業準備用の画面では使えない。

ブラウザで続ける場合は「この画面でログインをやり直す」を一度押す。前の応答を再利用せず、新しい照合番号で本人確認を始める。繰り返す場合は「入口URLをコピー」でアプリの入口だけをコピーし、AndroidはChrome、iPhoneはSafariのアドレス欄に貼り付けて最初から開く。問い合わせには確認コードと端末、開いたアプリ名だけを伝える。ログイン途中のURLは送らない。

| コード | 確認箇所 |
| --- | --- |
| L01 | タブの一時記録の保存・読み出し・消去 |
| L02 | 開始時の記録なし。ブラウザの切替や、復帰先を直接開いていないか確認 |
| L03・L04 | 照合番号の不一致や10分の期限切れ。予約側の開始時点で期限切れならL04 |
| L05 | LINEの認証中断・エラー応答 |
| L06 | LINEのログイン機能の読み込み・初期化 |
| L07・L08 | 本人確認結果の取得・認証処理 |
| L09 | LINE専用の入口を外部で開いた。LINEアプリで開くか通常のブラウザ認証を選ぶ |
| R01・R02 | 予約側で台帳の応答確認・画面表示に失敗。R01なら入口の「予約サーバーの接続を確認」で通信を切り分ける |

スマホでL02の発生を確認した。従来の `sessionStorage` はタブごとに別のため、LINEから新しいタブに戻ると、本人が開始したかを照合できなかった。同じブラウザでタブが作り直されても照合できるよう、予約と在庫の `transitFor` はサービスごとに名前を分けた一時Cookieを使う。照合番号のSHA-256ハッシュ、開始時刻、認証の段階だけを記録し、LINEのトークンや氏名は書き込まない。HTTPSの同じホストに限定し、開始から10分を超えて延長しない。同じサービスで並行してログインした場合は直近の開始記録を使う。

復帰時はWeb Locksで照合と消去を順番に実行し、同じ記録を2つのタブで消費できないようにする。新しいタブからのLINE復帰時には認証応答の有無も確認する。照合できてもLINEの本人確認とサーバー側の所属・権限検査は必要。CookieまたはWeb Locksが使えない場合は同じタブでの照合に限る。アプリ内とChromeのように保存領域が別の場合はL02で停止する。

再試験は予約側の `node scripts/connected-qa.mjs --gas` と公開サイトの `qa/inventory-line-router-visual.mjs` で行う。模擬認証から戻る直前にタブの記録だけを消し、初回の読み込みが成功すること、同じURLをもう一度開いても読み込みが増えないことを確認する。実機でのアプリ切替は別途試験する。

#### 配置と再試験

PC・スマートフォン・ホーム画面起動・LINE内で共通の手順を使う。従業員用LIFFのURL配下で本人確認した後、同じタブに元のURLを表示する。アプリごとに一時的な乱数を照合し、本人・所属・操作権限は各サービスが確認する。ログインボタンを押しても別窓が開く場合は、古いHTMLや端末別の分岐が戻っていないかを確認する。

| 入口 | 本人確認を終えるページ |
| --- | --- |
| [予約台帳](software/commerce/admin/) | software/worktime/commerce/ |
| [在庫管理](software/inventory/) | software/worktime/inventory/auth/return/ |
| [TLH Account](account/) | software/worktime/inventory/auth/account-return/ |

アカウントの画面を変えたら `node scripts/sync-account-assets.mjs` の後に `node scripts/sync-account-line-return.mjs` を実行する。在庫の再配布では入口と復帰先の両方で同じ版の `employee-login-same-tab.js`、`employee-transport-same-tab.js`、`app-same-tab.js` を使う。予約台帳とTLH Accountでは、店舗の共用PCでログインを押すたびにLINEで本人確認する。LINE内で認証済みなら自動で進む。旧 `employee-login.js` を直接読み込むと別窓が再発する。配布前に qa/inventory-line-router-visual.mjs と qa/account-line-return-ci.mjs で複数の表示環境を試験する。端末内でのアプリ切替は実機でも確認する。

手元では `node --test tests/account-line-login.test.mjs tests/inventory-pwa.mjs` で同一タブへの復帰、タブ内の一時記録が使えない場合の停止、在庫用の読み込みファイルを確認できる。以前は別窓を開くことを期待する試験が残っていたため、端末別の試験でも別窓が0件であることを確認する。
