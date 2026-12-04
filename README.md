# マーケ合宿 — Webスライド

黒・赤・白、明朝体と縦長の英字を使った49画面の講習資料。元の44画面に5枚の章扉を追加。講義原文57項目、Git関連5画面、視線誘導の実演、Git操作デモ、Before/After比較を含みます。

公開URL: https://159265moneys.github.io/marketing-bootcamp-live/

## ビジュアル方針

人物は写真・イラスト・シルエット・3Dを含めて使用しません。物・自然・建築・幾何学など、各スライドの内容に合う被写体を選びます。白黒・カラーのどちらも使用可能です。詳細は `AGENTS.md` に記載しています。

## 編集と実行

- `src/slides.js`: 文言と順序。`source`は元原稿の項目番号。
- `src/main.js`: HTML、ナビゲーション、Git・Before/Afterデモ。
- `src/styles.css`: 配色、組版、レイアウト、レスポンシブ表示。
- `src/scene.js`: Three.jsの砂丘・立体文字・地形図・幾何学レリーフ。GSAPでカメラを移動。
- `public/fonts/`: ローカルフォント、ライセンス、出典。3D用Antonも同梱。
- `public/assets/flag.webp`: 以前に生成した旗の背景を再利用。

```sh
npm ci
npm run dev
npm run check
npm run build
```

開発表示は `http://127.0.0.1:4173/`。生成される `docs/` が公開物です。Three.js、GSAP、フォントを同梱し、実行時の外部CDN読み込みはありません。研究用の公式動画や人物写真は含めていません。

## 操作

スクロール、矢印キー、PageUp / PageDown、Space、前へ・次へで移動。目次または `I` でジャンプ、`F` で全画面、Home / Endで最初・最後。URLハッシュで直接開けます。「動き」でアニメーションを停止。初回はOSの設定を反映します。小さい画面では必要なページだけ内部で縦にスクロールします。

WebGLが使えない場合もHTMLのタイトルと本文、ナビゲーション、操作デモは利用できます。

## 公開

GitHub Pagesの公開元は `main` ブランチの `/docs`。更新時はビルドした `docs/` もコミットします。

```sh
npm run check
npm run build
git status
git add src public index.html package.json package-lock.json vite.config.js docs README.md
git commit -m "Update lecture slides"
git push origin main
```

`.env`等の秘密情報は含めないでください。Git操作画面はシミュレーションで、利用者のリポジトリを変更しません。

## デザイン調査

- [AiMY × VIVANT](https://www.aimy-net.com/special/vivant-recovery/): 黒/赤/白の切替、Noto Serif JP・Noto Sans JP・Montserrat、細い区切り、非対称構成。公開CSS/JSからhero 6秒ズーム、16pxテキスト移動、0.08秒stagger、写真mask約1.1秒を確認。
- [TBS公式特報](https://www.youtube.com/watch?v=0gGBVV4YZgE): 赤い太字ロゴ、砂漠の広い稜線、暗い背景の明朝字幕、静かなカメラ移動を実再生とフレームで確認。
- [TBS公式予告](https://www.youtube.com/watch?v=EaB0ksiCkq4)、[公式NEXT映像](https://www.youtube.com/watch?v=4cC5dtJTzkg): ロゴと背景の切替、暗部の色調を比較。
- ユーザーの参考フォルダ: 黒赤の幾何学パターン、公式映画サイトの白黒赤構成、VIVANT BOARDの地図/赤い線。

忠実な部分は色、書体の役割、画面切替、動きの速度。砂丘/地形図/レリーフ/立体MARKETINGはこの教材用に作成した3Dであり、公式素材そのものではありません。

## 評価基準

1. AI定型デザインになっていないか。
2. 視認性、改行、コントラスト、操作性。
3. 実3Dとカメラ移動、静止の切替、動きを止められること。
4. レイアウト・書体・色の一貫性と完成度。
5. 自然な日本語、意味の一貫性、AIが作りがちなコピーの不在。
6. 参考デザイン/映像との整合。

用語の列挙は講師の口頭説明を前提とするため許容。文章を増やすための改稿はしません。視線誘導の実演は文字サイズの差自体が教材です。

数値95.1%/489/209%は原稿由来の表現例。ファネルの幅は概念図。LTVは利益ベースで扱います。
