# 第三者のライセンスと権利表示

第三者のソフトウェアや素材には、それぞれの権利者が定めた利用条件が適用されます。本プロジェクトのMIT LicenseやCC0によって、これらの条件が変わることはありません。

## 配布物に関係するソフトウェア

各パッケージの著作権表示とMITの許諾文を [配布用ライセンス全文](public/licenses.txt) に収録しています。Viteのビルド時にこのファイルは `dist/licenses.txt` にコピーされます。ビルド済みのアプリを再配布する際も一緒に配布してください。

| ソフトウェア | 用途 | ライセンス |
| --- | --- | --- |
| [Papa Parse](https://github.com/mholt/PapaParse) | CSVの解析 | MIT |
| [Workbox](https://github.com/GoogleChrome/workbox) | Service Workerの生成、登録、オフラインキャッシュ | MIT |
| [Vite](https://github.com/vitejs/vite) | ビルドとブラウザ向け補助コード | MIT |
| [vite-plugin-pwa](https://github.com/vite-pwa/vite-plugin-pwa) | PWAのビルドと登録処理 | MIT |

開発環境では [TypeScript](https://github.com/microsoft/TypeScript)（Apache-2.0）と [Vitest](https://github.com/vitest-dev/vitest)（MIT）も使用しています。開発ツール自体や依存パッケージを再配布する場合は、各パッケージに同梱されたライセンスも確認してください。

## テンプレート素材・ロゴ・フォント

以下は初期テンプレート由来の素材で、[CC0の適用対象](LICENSE-DATA.md) から除外しています。

- `public/favicon.svg`、`public/icons.svg`
- `src/assets/hero.png`、`src/assets/typescript.svg`、`src/assets/vite.svg`

Vite、TypeScript、GitHubなどの名称やロゴの権利は各権利者に帰属します。これらを利用する場合は、それぞれの利用条件やブランドガイドラインを確認してください。

本アプリ専用のPNGアイコンは、MeiryoとMalgun Gothicで文字を描画した画像です。フォントファイルは同梱していません。[Microsoftのフォント利用に関するFAQ](https://learn.microsoft.com/en-us/typography/fonts/font-faq) も参照してください。

## メンテナンス

依存関係や配布素材を変更した際は、実際のビルド内容と各パッケージのライセンスを照合し、この一覧と `public/licenses.txt` を更新してください。Viteについては `node_modules/vite/LICENSE.md` 冒頭のコア部分、ほかの上記MITパッケージについては各 `LICENSE` を参照しています。
