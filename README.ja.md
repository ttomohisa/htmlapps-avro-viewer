# Avro Viewer

Apache Avro Object Container Fileを外部へアップロードせず、スキーマ・メタデータ・ブロック構成・Logical Type・レコードをブラウザ内だけで確認できる単一HTMLビューアです。

[![GitHub Pages](https://github.com/ttomohisa/htmlapps-avro-viewer/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/ttomohisa/htmlapps-avro-viewer/actions/workflows/deploy-pages.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Single HTML](https://img.shields.io/badge/distribution-single%20HTML-0ea5e9)](https://ttomohisa.github.io/htmlapps-avro-viewer/)

[English README](README.md)

## 🚀 デモ

### [GitHub PagesでAvro Viewerを開く](https://ttomohisa.github.io/htmlapps-avro-viewer/)

GitHub Pagesから最初のHTMLを読み込んだ後、選択したファイルは端末内で読み込み・処理されます。アプリからファイル内容を外部サーバーへアップロードしません。

[![Avro Viewerの画面](assets/screenshot.png)](https://ttomohisa.github.io/htmlapps-avro-viewer/)

## 主な機能

- **Avroコンテナ構造を確認** — 埋め込みスキーマ、ファイルメタデータ、Codec、レコード数、ブロック構成を確認できます。
- **SchemaをTree / Rawで確認** — record / array / map / unionの枝を個別または一括で開閉でき、開閉状態はファイルごとに保持します。再帰型は参照先を表示し、Raw JSONとスキーマのコピーは完全なスキーマを保持します。
- **必要なブロックだけデコード** — ファイル全体を一括展開せず、現在ページに重なるブロックだけ読み込みます。
- **主要なLogical Typeを読みやすく表示** — date / timestamp / time-millis / decimalなどを人が確認しやすい値で表示します。decimal列は、nullを含む型や名前付きfixed型も、現在ページ内で精度を落とさず数値順に並べます。表示・CSVの表記と同値の元の順序を保ち、昇順・降順ともnullは末尾に置きます。通常の文字列は文字順のままです。null以外の分岐が複数あるunionは、デコード後に分岐情報を保持しないため従来の比較を使います。
- **一般的なCodecに対応** — `null` / `deflate` / `snappy` に対応し、ブラウザに対応デコーダーがある場合は `zstandard` も試します。
- **現在ページを確認・出力** — Table / Record、表示列、現在ページソート、Cell Inspector、CSVコピー／保存に対応します。表のバイト値は短く表示し、CSV・Record詳細・Cell Inspector／値をコピーでは、入れ子の`bytes`や`fixed`も含めて全バイトを空白区切りの16進数で出力します。`__value`という名前の通常のレコードフィールドも正しく扱います。
- **複数ファイルを安全に扱う** — 1ファイルが壊れていても他ファイルは開き、状態・Schema・Metadata・Blocks・Dataはタブごとに分離されます。

## すぐに使う

### Webで使う

[デモを開く](https://ttomohisa.github.io/htmlapps-avro-viewer/)だけで利用できます。インストールやアカウント登録は不要です。

### 単一HTMLをダウンロードして使う

1. GitHubで [`avro-viewer.html`](avro-viewer.html) を開き、ファイル上部の **Download raw file** を選びます。
2. 保存した `avro-viewer.html` を最新のChromiumベースブラウザ、Firefox、Safariで直接開きます。オフラインでも使えます。

[GitHub Pagesの自己展開版](https://ttomohisa.github.io/htmlapps-avro-viewer/index.self-extract.html) は、圧縮したHTMLをブラウザ内で復元して起動します。ローカルでビルドすると、通常版と自己展開版の両方が `dist/` に生成されます。

### ローカルでビルドする

1. このリポジトリをダウンロードまたはクローンします。
2. Windowsで `build-standalone.bat` をダブルクリックします。
3. `dist/index.html` と `dist/index.self-extract.html` が生成され、単一HTMLとして検証されます。
4. 生成されたHTMLを端末上で直接開きます。

Python、Node.js、ローカルWebサーバーは不要です。Windows PowerShellと標準の `tar.exe` を使用します。

## 使い方

1. `.avro` Object Container Fileを1つ以上追加します。空ファイルの場合は、保存内容を確認するか、別のファイルを選んでください。
2. レコード数、Codec、ブロック数、ファイルサイズ、カスタムメタデータを確認します。
3. 埋め込みSchemaをTree / Rawで確認します。項目の矢印や「すべて展開 / すべて折りたたむ」で必要な部分に絞れます。スキーマのコピーは元の埋め込みテキストを保持します。
4. ページ操作でレコードを確認します。読み込み中にページを切り替えた場合も、Table・Record・CSVには最後に選んだページの内容が反映されます。
5. Table / Recordを切り替え、ネスト値は必要に応じてCell Inspectorで確認します。
6. 現在ページの読み込みが成功すると、CSVをコピーまたは保存できます。有効な0レコードのファイルでは列見出しだけを出力できます。

### ファイルの切り替えと閉じ方

スマートフォンでは一覧からファイルを選び、隣の「閉じる」を押します。閉じた後は一覧にフォーカスが戻り、残ったファイルを切り替えられます。「追加」で別のファイルを開けます。PCではTabキーでファイル名と閉じるボタンに順に移動できます。最後の1件を閉じると、最初のドロップ画面に戻ります。

### キーボード操作と言語の切り替え

表はTabで出入りし、矢印キー・Home・Endでセルを移動します。Enterでセルの詳細を確認できます。列見出しでEnterまたはSpaceを押すと、現在ページの並び順が昇順・降順・元の順序に切り替わります。ダイアログ内は背景のページと独立してスクロールできます。言語はヘッダーの **EN** または **JA** で切り替えます。

## GitHub Pagesで公開する

このリポジトリには、単一HTMLをビルドして `dist/` をGitHub Pagesへ自動公開するワークフローが含まれています。

1. リポジトリ名を `htmlapps-avro-viewer` としてGitHubへプッシュします。
2. **Settings → Pages → Build and deployment → Source** で **GitHub Actions** を選択します。
3. `main` ブランチへプッシュするか、Actions画面から **Deploy standalone app to GitHub Pages** を手動実行します。
4. ビルド成功後、`https://ttomohisa.github.io/htmlapps-avro-viewer/` で公開されます。

`main` へのプッシュ時にはリポジトリ検査、単一HTMLの再生成、検証を行い、GitHub Pagesが有効な場合に確認済みの `dist/` を公開します。

## 開発とビルド

```text
.
├─ src/index.template.html       # アプリ本体のテンプレート
├─ app.config.json               # アプリ情報・バージョン・ビルド設定
├─ dependencies.json             # 実行時依存の宣言
├─ dependencies.lock.json        # 依存ロック情報
├─ build-standalone.bat          # Windows用ビルド入口
├─ build-standalone.ps1          # 単一HTMLビルダー
├─ scripts/check-repository.ps1  # リポジトリ／ビルド検査
├─ avro-viewer.html              # Gitで管理する配布用の単一HTML
├─ dist/index.html               # ビルドで生成する可読版
├─ dist/index.self-extract.html  # ビルドで生成する自己展開版
└─ .github/workflows/
   ├─ build-standalone.yml       # ビルド検証
   └─ deploy-pages.yml           # GitHub Pages自動公開
```

### ビルドと検査

```bat
build-standalone.bat
```

ソース変更後はビルドし、`Copy-Item dist/index.html avro-viewer.html` で配布用ファイルを更新してからリポジトリ検査を実行してください。検査にはNode.js 24以降が必要です。ソース・可読版・自己展開版の復元内容・配布用ファイルを対象に、値とCSV、ページ読み込みの競合、スキーマの操作、言語切り替えなどを検査します。ブラウザでの操作は別途確認してください。

```powershell
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File .\scripts\check-repository.ps1
```

ビルド／検査では、依存ロック、未置換プレースホルダー、実行時通信の制約、単一HTML生成、Self-extract版の生成・復元検証などを確認します。

## プライバシーと通信防止

生成された単一HTMLには `connect-src 'none'` を含むContent Security Policyがあります。選択したファイルはブラウザのFile APIで読み込まれ、端末内に留まります。アプリはAnalytics、Telemetry、外部API、実行時CDNを必要としません。

GitHub Pages版では最初のHTML配信だけ通信が発生します。その後、選択したファイルはアプリ内でローカル処理されます。ネットワークを完全に切って使う場合は、保存した `avro-viewer.html` を直接開いてください。

Apache AvroはApache Software Foundationのプロジェクトです。本ツールは公開されているAvroコンテナ／バイナリ仕様の一部を実装する独立したツールで、Apache Software Foundationの公式ツールではありません。

## 制限事項

- 閲覧専用です。Avroファイルを編集・再生成する機能はありません。
- Object Container Fileヘッダーを持たないRaw Avro binaryには対応していません。
- RPC payloadの解析は対象外です。
- CSV保存はファイル全体ではなく現在ページが対象です。
- `zstandard` の利用可否はブラウザ機能に依存します。

## 依存関係

Avro Viewerは、実行時のサードパーティJavaScriptライブラリを同梱していません。

形式・プロジェクトに関する補足は [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) を確認してください。

## コントリビューション

バグ報告や機能提案はGitHub Issuesからお願いします。開発への参加方法は [CONTRIBUTING.md](CONTRIBUTING.md) を確認してください。

## ライセンス

Copyright © 2026 ttomohisa

このプロジェクトは [MIT License](LICENSE) で公開されています。

## バージョンとライセンス

ヘルプの「アプリ情報」で、このファイルの版、生成日時（UTC）、本体のライセンス全文とソースコードの入手先を確認できます。オフラインでも、画面幅が820px以下で情報フッターが非表示のときも利用できます。「バージョン情報をコピー」に含まれるのは公開ビルド情報だけです。入力内容やファイル名は含みません。
