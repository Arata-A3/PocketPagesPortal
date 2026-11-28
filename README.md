# PocketPagesPortal（PPP）

GitHub Pages で公開しているアプリ・ゲーム・ツールの入口になるポータル（PWA）。スマホのホーム画面に追加して、ここから各アプリを開けるようにする。

## 決まっていること

- 公開 URL: `https://arata-a3.github.io/PocketPagesPortal/`（GitHub Pages。リポジトリは公開）
- 直下の URL（`https://arata-a3.github.io/`）は使わない。将来「公開しているもの全部」のページを置くために空けておく。
- 略称: PPP（Pocket Pages Portal の頭文字）。ホーム画面のアイコン名（PWA の short_name）やロゴに使う。
- PWA にして、スマホの「ホーム画面に追加」で全画面のアプリとして開けるようにする。
- 見た目: `docs/mock/mock2.png` の「案 A」をもとにする。
  - 色はグラデーション（青紫から紫）の背景。アイコンを 4 列で並べる。
  - 上にアプリの検索欄を置き、「ゲーム」「ツール」の見出しで分ける。
  - 右上のボタンで、リスト表示（アイコン、名前、説明文）に切り替えられる。選んだ表示は次に開いたときも覚えておく。
  - 「案 B」のタブ（すべて・ゲーム・ツール）は使わない。
- 一覧の管理: GitHub の API から、Pages を公開しているリポジトリ（ユーザー `Arata-A3`）を自動で集める。説明文、アイコン、ゲーム・ツールの分類、表示しないものは、設定ファイルで手で上書きできるようにする。
  - ポータル自身（PocketPagesPortal）は一覧に出さない。
- 表示名・説明文・アイコンは、各アプリの公開ページの `<head>` から取る。
  - 表示名: `<title>`。長いものは設定ファイルで短くする（「FUSION CORE - 理論的インクリメンタルゲーム」は「FUSION CORE」、「TimelyBus - 徳島バス時刻データ」は「TimelyBus」）。
  - 説明文: `<meta name="description">`。
  - アイコン: `apple-touch-icon` を優先し、無ければ `icon`。どちらも無いアプリ（FusionIncremental、SimpleCounter）は仮のアイコンを出す。
  - 各アプリに入れるものの決まりは、Claude Code の pagespublish スキルに書いてある。
- 一覧の更新: `apps.json`（集めた一覧）を作り直すスクリプトを置き、次の 2 つで動かす。
  - アプリを初めて公開したとき、または名前・説明・アイコンを変えたときに、Claude Code がその場で動かしてプッシュする（pagespublish スキルの手順）。
  - GitHub Actions で 1 日 1 回、自動で動かす（更新し忘れを拾うため）。手動でも動かせるようにする。

## 一覧の更新

（スクリプトを作ったら、ここに動かし方を書く。pagespublish スキルはこの節を見る。）

## 公開されているアプリ（13 個）

| 分類 | アプリ |
|---|---|
| ゲーム | AddAll / DbdEvolution / DiceAcademy / FusionIncremental / LifeMaker / MiniGameBox / UmaGame |
| ツール | LargeTextApp / LuckyRoulette / MenuPlanner / RandomNameMaker / SimpleCounter / TimelyBus |

- 13 個とも meta description がある（2026-11-29 に、無かったものと薄かったもの 6 個を書き足した）。

## 参考

- `docs/mock/mock.png`: 最初に出した 3 つの案（1. ホーム画面ふう、2. カードで紹介、3. 検索つきリスト）。
- `docs/mock/mock2.png`: 案 1 と案 3 を組み合わせた案（A と B）。
- `docs/mock/names.png`: 略称が PPP になる名前の案（案 1 の PocketPagesPortal に決定）。
