// [M08] Node.js で手元の素材を1枚の確認用HTMLにまとめる。ブラウザでサイトを開くときは動かない。
// 原稿を読む → 参照を実データに置き換える → 未変換を点検 → 新規保存。原稿は毎回残す。
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, extname } from "node:path";

// 入力の基準はこのスクリプトのURL。../ は scripts フォルダの一つ上を表す。
// read はパスを引数に取る短い関数。テキストは UTF-8、画像や書体はバイト列のまま読む。
const root = new URL("../", import.meta.url);
const read = path => readFileSync(new URL(path, root), "utf8");
// 拡張子からブラウザに伝える種類（MIMEタイプ）を引く対応表。画像形式を増やすなら
// ここに追加し、該当の画像を置いて単体版でも開けるかを確認する。拡張子変更だけでは形式は変わらない。
const types = { ".svg": "image/svg+xml", ".webp": "image/webp", ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg", ".png": "image/png", ".avif": "image/avif" };

// 外部ファイルを本文に持たせる「データURL」。Base64はバイト列を文字に変えるので
// ファイルはおよそ4/3倍になる。暗号化ではなく、受け取った人は元の画像を復元できる。
// 通常版は必要な文字範囲だけを読み、単体版は全範囲と配布元のライセンスを持ち歩く。
function embedFonts() {
  const dir = "workforce/fonts/";
  const license = read(dir + "OFL.txt");
  // replace は一致するたびに関数を呼び、その戻り値に置き換えた新しい文字列を返す。
  // g は全件。_ は一致全体を使わないという命名慣習、name は最初の捕捉グループの値。
  // (?:400|600) は太さの選択だけを行い、引数を増やさない。太さ追加時は書体CSSと実ファイルも必要。
  const fonts = read(dir + "ibm-plex-sans-jp.css").replace(
    /url\((plex-(?:400|600)-\d{3}\.woff2)\)/g, (_, name) => {
      const file = readFileSync(new URL(dir + name, root));
      return "url(data:font/woff2;base64," + file.toString("base64") + ")";
    });
  return "<style>\n/* " + license + " */\n" + fonts + "\n</style>";
}

// ここからはこのサイトの書式に合わせた文字列置換。汎用のHTML解析器ではない。
// 先にコメント中の作例を除き、2本の link を置換。embedFonts は関数自体を渡し、一致した時に呼ぶ。
// HTMLの引用符・空白・属性順を変えたら、対応する検索文字列も更新する。
const html = read("index.html")
  .replace(/<!--[\s\S]*?-->/g, "")
  .replace("index, follow", "noindex, nofollow")
  .replace('<link rel="stylesheet" href="workforce/fonts/ibm-plex-sans-jp.css">', embedFonts)
  .replace('<link rel="stylesheet" href="style.css">', () => "<style>\n" + read("style.css") + "\n</style>")
  .replace(/(src|href)="(assets\/[\w./-]+)"/g, (_, attr, name) => {
    // attr には src か href、name には assets/ からのパスが入る。
    // 半角英数字・下線・ハイフン・ドット・/ で命名する。.. を含むパスは親への移動を避けるため拒否。
    // リンク先の実体までは検査しない。信頼できる手元のファイルだけを使うこと。
    const type = types[extname(name).toLowerCase()];
    if (!type || name.includes("..")) throw Error("画像の種類・場所を確認 " + name);
    const data = readFileSync(new URL(name, root)).toString("base64");
    return attr + '="data:' + type + ';base64,' + data + '"';
  });
// 検査はこの原稿で想定した形式に限る。書き出した1枚を別の空フォルダで開くと参照漏れが分かる。
// 別ページへのリンクやメールの送信先は埋め込みの対象外。
if (!html.includes("data:font/woff2;base64,") ||
    /<link rel="stylesheet"|<img\b[^>]*src="(?!data:)|\bsrcset|\burl\((?!data:font\/woff2;base64,)/.test(html)) {
  throw Error("外部ファイルの参照が残っています。画像とCSSを確認してください。");
}
// 出力の基準はコマンドを打ったフォルダ。argv[2] は自分で指定した最初の引数。省略時は || の右を使う。
// wx は新規作成専用。EEXIST なら元のファイルを残したまま別名で再実行する。
const output = resolve(process.argv[2] || "TLH-preview.html");
if (extname(output) !== ".html") throw Error("保存名の末尾に .html が必要です");
writeFileSync(output, html, {flag:"wx"});
console.log("書き出し完了", output);
