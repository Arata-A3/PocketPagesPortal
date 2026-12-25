# PocketPagesPortal（PPP）

開く: https://arata-a3.github.io/PocketPagesPortal/ （画面の下に今の版 v1.16 を出している。押すと変更の記録）

GitHub Pages で公開しているアプリ・ゲーム・ツールの入口になるポータル（PWA）。スマホのホーム画面に追加して、ここから各アプリを開けるようにする。

## 決まっていること

- 公開 URL: `https://arata-a3.github.io/PocketPagesPortal/`（GitHub Pages。リポジトリは公開）
- 直下の URL（`https://arata-a3.github.io/`）は使わない。将来「公開しているもの全部」のページを置くために空けておく。
- 略称: PPP（Pocket Pages Portal の頭文字）。ホーム画面のアイコン名（PWA の short_name）やロゴに使う。
- PWA にして、スマホの「ホーム画面に追加」で全画面のアプリとして開けるようにする。
- 見た目: `docs/mock/mock2.png` の「案 A」をもとにする。
  - 色はグラデーション（暗めの青紫から紫。`docs/mock/background.png` の案 1）の背景。リスト表示のカードも暗い色。アイコンを 4 列で並べる。
  - 上にアプリの検索欄を置き、「ツール」「ゲーム」「ゲームのおとも」の見出しで分ける（この順）。「ゲームのおとも」は攻略・チェックリスト・ログ・ビルド計算など、ゲームを遊ぶときに使うもの。アプリは別のタブで開く。
  - 開発中のアプリ（版が v0 のもの）には「開発中」の印を付ける（`config.json` の `dev`）。
  - 右上の更新ボタンで、一覧（`apps.json`）を読み直す。PPP の新しい版があれば開き直す。
  - 右上のボタンで、リスト表示（アイコン、名前、説明文）に切り替えられる。選んだ表示は次に開いたときも覚えておく。
  - 「案 B」のタブ（すべて・ゲーム・ツール）は使わない。
- 並べ替え: 検索欄の下のボタンで「登場順」（初めの並び。リポジトリを作った日が古いものが先）「更新順」（最後にプッシュしたものが先）「A-Z」（表示名で。英語の名前が先、日本語の名前が後）を選ぶ。選んだ並びは次に開いたときも残す。日付は `apps.json` の `created`・`updated`。
- 固定: アプリを長押し（PC では右クリック）して「上に固定」を選ぶと、一番上の「固定したアプリ」の欄に出る（検索中は出さない）。`config.json` の `pinned`（リポジトリ名の配列）に書いたものは、どの端末でも最初から固定する。端末で足した固定・外した固定は、その端末に保存する（`ppp.pins`）。iPhone の Safari では 7 日開かないと端末の保存が消えることがあるが、`pinned` の分は残る。
- オフライン: PPP は一度開けばオフラインでも開ける（サービスワーカー）。アイコンは一覧を読んだときにまとめて保存する（`ppp-icons`）。オフラインのときは「オフライン」と出し、この端末にアプリの画面が保存されていない（オフラインに対応していないか、まだ開いたことがない）アプリを薄くして、押すと理由を出す。判定は、同じドメインの保存（Cache Storage）にアプリの URL があるかどうか。
- 一覧の管理: GitHub の API から、Pages を公開しているリポジトリ（ユーザー `Arata-A3`）を自動で集める。説明文、アイコン、ゲーム・ツールの分類、表示しないものは、設定ファイルで手で上書きできるようにする。
  - ポータル自身（PocketPagesPortal）は一覧に出さない。
- 表示名・説明文・アイコンは、各アプリの公開ページの `<head>` から取る。
  - 表示名: `<title>`（各アプリの title はアプリ名だけにしてある）。変えたいときは設定ファイルの `name` で上書きする。
  - 説明文: `<meta name="description">`。
  - アイコン: `apple-touch-icon` を優先し、無ければ manifest のアイコン、`icon` の順。どれも無いアプリには、名前の頭文字の仮のアイコンを出す。
  - 各アプリに入れるものの決まりは、Claude Code の pagespublish スキルに書いてある。
- 一覧の更新: `apps.json`（集めた一覧）を作り直すスクリプトを置き、次の 2 つで動かす。
  - アプリを初めて公開したとき、または名前・説明・アイコンを変えたときに、Claude Code がその場で動かしてプッシュする（pagespublish スキルの手順）。
  - GitHub Actions で 1 日 1 回、自動で動かす（更新し忘れを拾うため）。手動でも動かせるようにする。

## 一覧の更新

pagespublish スキルはこの節を見る。

1. 新しいアプリなら、`config.json` の `apps` に分類を書き足す（`"<リポジトリ名>": { "category": "game" }`。ツールは `"tool"`、ゲームのおともは `"companion"`）。版が v0 なら `"dev": true` も足し、v1 になったら消す。
2. `python tools/update_apps.py` を実行する。`apps.json` が作り直される。
3. `config.json` と `apps.json` をコミットしてプッシュする。1〜2 分で公開ページに反映される。

- 自動の更新: GitHub Actions（`.github/workflows/update-apps.yml`）が毎日 3:00（日本時間）に同じスクリプトを動かし、変わっていればコミットする。`config.json` か `tools/update_apps.py` をプッシュしたときと、Actions の画面の「Run workflow」でも動く。Actions がコミットするので、ローカルで作業する前に `git pull` する。
- `config.json` で上書きできるもの（アプリごと）: `category`（`tool` / `game` / `companion`（ゲームのおとも。攻略・チェックリスト・ビルド計算など）。無ければ「その他」に出る）、`dev`（`true` で「開発中」の印）、`name`、`description`、`icon`（画像の URL）、`hidden`（`true` で出さない）。出さないリポジトリは `hidden` の配列にも書ける。
- リポジトリの下の別のページ（試作など）も 1 つのアプリとして出せる: `config.json` の `pages` に `"<一覧での名前>": { "repo": "<リポジトリ名>", "path": "proto/", "category": "game" }` と書く。`name` などの上書きも同じように書ける。
- 公開ページが一時的に読めなかったアプリは、前の `apps.json` の内容を使う。

## ファイル

| ファイル | 内容 |
|---|---|
| `index.html`・`css/style.css`・`js/app.js` | 画面。`apps.json` を読んで並べる |
| `apps.json` | 集めた一覧（スクリプトが作る。手で直さない） |
| `config.json` | 分類・名前などの手での上書き |
| `tools/update_apps.py` | 一覧を集めるスクリプト（Python の標準ライブラリだけ） |
| `version.json` | 版と変更の記録（`js/app.js` の `APP_VERSION`、`index.html` の `?v=` とそろえる） |
| `sw.js`・`manifest.webmanifest`・`icons/` | ホーム画面に追加（PWA）とオフライン用。アイコンは仮のデザイン（`icons/icon.svg` から書き出し）。`icon-192.png`・`icon-512.png` は PC のスタートなどで使われるので角を丸くして外側を透明に、`apple-touch-icon.png`・`icon-maskable-512.png` は端末が角を丸めるので四角のまま |

## 公開されているアプリ（26 個）

| 分類 | アプリ |
|---|---|
| ツール | ImageCompressor / LargeTextApp / LuckyRoulette / MenuPlanner / RandomNameMaker / SimpleCounter / TierListMaker / TimelyBus |
| ゲーム | AddAll / AddMultiply / AquaNetwork（開発中） / BreakforgeRPG（開発中） / DbdEvolution / DiceAcademy / FusionCore / LifeJourney（開発中） / LifeMaker（開発中） / MiniGameBox（開発中） / Nagareboshi / NpcCoopGame（開発中） / RankUp（開発中） / UmaGame |
| ゲームのおとも | AnimalCrossingGuide / DailyLoginLog / GranblueGuide / LolBuildLab（開発中） |

- 2026-11-29 の点検のときにあった 13 個は、pagespublish スキルの決まり（アプリ名だけの title、description、アイコン、manifest）に合わせてある。AquaNetwork も公開したときに合わせた。

## 参考

- `docs/mock/mock.png`: 最初に出した 3 つの案（1. ホーム画面ふう、2. カードで紹介、3. 検索つきリスト）。
- `docs/mock/mock2.png`: 案 1 と案 3 を組み合わせた案（A と B）。
- `docs/mock/app-icons.png`: アイコンが無かった FUSION CORE と Simple Counter のアイコン案（1 と 8 に決定）。
- `docs/mock/names.png`: 略称が PPP になる名前の案（案 1 の PocketPagesPortal に決定）。
