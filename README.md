# 5歳児健診 保護者問診（学会展示版 v0.1）

国問診票44問をスマートフォンで入力し、回答を既存のK5Q1形式のQRコードとして表示する体験版です。

## GitHub Pagesで公開

1. 新規リポジトリを作成します（例：`kenshin-mobile`）。
2. ZIPを展開し、**index.html がリポジトリ直下になるように**内容をアップロードします。static フォルダ、questions.json、.nojekyll も含めてください。
3. Settings → Pages → Build and deployment → Source: Deploy from a branch → main / (root) → Save。
4. デプロイ後に表示された GitHub Pages URL をスマートフォンで開いて確認します。
5. その実際のURLをポスター掲載用QRコードにします。回答データQRとは別物です。

リポジトリはこの公開用ZIPの内容だけで構成してください。LANアプリ本体や運用データ、認証情報は公開対象ではありません。

## PCで確認

展開したフォルダをターミナル（Windowsならコマンドプロンプト）で開き、次を実行します。

```sh
python -m http.server 8877
```

ブラウザで http://localhost:8877/ を開きます。終了は Ctrl+C。直接 index.html をダブルクリックする方式では questions.json の読込がブラウザで制限される場合があるため、HTTP配信で確認します。

## 展示時の動作

- 「問診を始める」：未回答状態から44問（条件分岐により42〜44問）を9ステップで入力。
- 「サンプル回答で体験する」：架空の回答を一括設定し、確認・修正・QR生成へ進めます。
- Q2、Q38は設問の条件に応じて表示し、非対象化した回答は消去します。Q44の排他選択も維持します。
- 入力内容はページ内のメモリのみで扱います。外部への回答通信や自動保存はなく、再読み込み時は初期状態です。利用者がQR画像保存を選んだ場合は画像が端末に残ります。
- K5Q1形式（event_id=DEMO-K5、child_id=DEMO-001、44問の96bit回答、完了時刻、CRC32）。自由記載は実装しません。
- 展示用の固定IDであり、実際の健診・受診者への使用は不可です。公開URLでは個別案内QRや実氏名等を受け付けません。

## LANとの接続について

同時提供されたLAN Python版の questions.json とこの問診定義は完全一致しています。
9月版の保護者QR生成コードをそのまま使用しましたが、同時提供されたLAN ZIPの展開済みソースおよび内包app.zipでは、保護者回答K5Q1/K5Q2の取込機能を確認できませんでした。
したがって、QR形式の検証済みとLAN受入確認済みは区別してください。
本番または学会でLAN連携を紹介する場合は、受取側での実機試験が別途必要です。

## 構成

- index.html：画面
- questions.json：元ファイルから無変更の問診定義
- static/app.css / app.js：展示用UI・進行
- static/k5q_codec.js / pwa_state.js / qr_browser.js：提供元の既存実装
- static/vendor/qrcode-terminal-LICENSE.txt：元QRライブラリのライセンス

追加サービス、外部CDN、PWA更新キャッシュは使っていません。
