# 韓国語漢字語クイズをCaddyでVPSに公開する

対象は `ttpiyopiyo/hanja-quiz` の本番ビルドと、systemdを使うDebian/Ubuntu系の既存VPS。専用ドメインの `/` で公開する。これは手動作業の手順書。リポジトリに置くだけではVPSに変更は生じない。

**初回は1〜9、更新は4〜6と8〜9、切り戻しは10** を使う。WindowsのコードはPowerShell 7、VPSのコードは既存の一般ユーザーでログインしたBashで実行する。各ブロックの結果を確認し、エラーや想定外の既存設定があればその場で中止する。作業中はSSHセッションとVPS事業者の復旧コンソールを確保しておく。

- `example.com` は管理下の公開用ドメインに置き換える。`hanja-vps` はWindowsで既に利用しているSSH接続先の別名を想定。SSHの鍵・ポート・WireGuard経路は変更しない。ホスト鍵の警告が出たら接続を中断して確認する。
- 公開するのは `dist` の中身だけ。CSVも一般公開されるため配布権と内容を確認する。秘密情報、ソース一式、個人のバックアップJSONは公開ディレクトリに置かない。
- `vite.config.ts` の `base`、Manifestの `start_url` と `scope` はすべて `/`。`src/data.ts` は `BASE_URL` からCSVを取得する。ドメイン全体がService Workerの対象になるため、別のアプリと同じオリジンを共有しない。VPS上にNode.jsやデータベースは不要。

## 1. VPSの現状を調べる（読み取りのみ）

```bash
cat /etc/os-release
ps -p 1 -o comm=
id
systemctl list-units --type=service --state=running
sudo wg show interfaces
sudo fail2ban-client status
sudo ufw status verbose
sudo ss -ltnp '( sport = :80 or sport = :443 or sport = :2019 )'
sudo ss -lunp 'sport = :443'
command -v caddy
```

上からOS名と版、PID 1がsystemdか、作業ユーザー、稼働サービス、VPN・侵入対策・ファイアウォール、待受ポートとプロセス、Caddyの有無を確認する。未導入なら最後のコマンドは何も表示しない。SSHの現在の許可元とポート、WireGuardの経路も控える。2019はCaddyのローカル管理用。UDP 443はHTTP/3用で、この手順では開放しない。

**競合、既存のCaddy設定、コンテナによるポート公開、既存サイトがあれば新規導入手順を止める。** サービスの停止・設定の置き換えは行わず、管理者と既存構成への統合を検討する。特にWireGuardがUDP 443を使用していれば、CaddyのHTTP/3との競合を先に解決する。OSが異なる場合も以下のapt手順を実行しない。

## 2. DNSと外部経路を確認する

DNS事業者の管理画面で専用ホスト名のAレコードをVPSの公開IPv4へ向ける。AAAAはIPv6でもVPSに到達できる場合だけ設定する。古いAAAAや他の配信先、プロキシが残っている場合は先に整理する。既存サイトがある名前を転用しない。

Windowsで公開DNSの応答を照合する。以下は照会のみ。IPv4専用ならAAAAの回答なしでよい。

```powershell
$Domain = 'example.com'
Resolve-DnsName $Domain -Type A -DnsOnly
Resolve-DnsName $Domain -Type AAAA -DnsOnly
```

VPS事業者側のファイアウォールやNATでも、公開予定の全アドレスについてTCP 80・443がVPSへ届く構成を確認。証明書発行には外向きのDNS・HTTPS通信も必要。**初期サイトを外部に露出させないため、本番設定の準備まで外部からの受信は閉じておく。** 既に開いている場合は自動起動の影響を管理者と確認してから進む。

## 3. Caddyの公式安定版を導入する（初回だけ）

[Caddy公式のDebian/Ubuntu手順](https://caddyserver.com/docs/install#debian-ubuntu-raspbian)で対象OSと配布元を再確認する。以下はパッケージ一覧を更新し、署名検証とHTTPS取得に使うツールを追加する。既存パッケージの削除が提案されたら中止する。

```bash
sudo apt update
sudo apt install debian-keyring debian-archive-keyring apt-transport-https curl gnupg
```

次のブロックは公式安定版の署名鍵と配布元リストを一時領域へ取得し、APTに登録する。既存の同名ファイルがある場合は上書きしない。最後に候補バージョンと取得元を表示する。

```bash
(
  set -euo pipefail
  key=/usr/share/keyrings/caddy-stable-archive-keyring.gpg
  list=/etc/apt/sources.list.d/caddy-stable.list
  test ! -e "$key" && test ! -e "$list" || { echo "既存の配布元を確認してください"; exit 1; }
  tmp=$(mktemp -d)
  curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor > "$tmp/key.gpg"
  curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt -o "$tmp/stable.list"
  sudo install -m 0644 "$tmp/key.gpg" "$key"
  sudo install -m 0644 "$tmp/stable.list" "$list"
  sudo apt update
  apt-cache policy caddy
)
```

候補が公式のstableであれば導入する。パッケージは通常systemdサービスを自動起動する。版、実行ユーザー、状態を順に確認し、`User=caddy` であることを確かめる。rootで常駐させない。

```bash
sudo apt install caddy
caddy version
systemctl show caddy -p User -p Group
sudo systemctl status caddy --no-pager
```

## 4. Windowsでビルドし、公開領域の外へ転送する

リポジトリ直下で実行する。Node.js 24を推奨。`npm ci` はローカルの依存パッケージをロックファイルから再構築する。テスト・型検査・本番ビルドの順に成功を確認し、生成物とCSVのプリキャッシュ登録を確認する。

```powershell
npm ci && npm test && npm run build
if ($LASTEXITCODE -ne 0) { throw 'ビルド前後の処理に失敗しました' }
Get-ChildItem dist -Recurse -File
if (!(Select-String -Path dist/sw.js -SimpleMatch 'topik3_hanja_all.csv' -Quiet)) { throw 'CSVが未登録です' }
```

次は日時と乱数で新しいリリース名を作り、SSH経由で一般ユーザーのホームに専用フォルダーを作る。`scp` は `dist` と設定例を別々に格納する。転送中は公開内容に影響しない。初回以外もリリース名を再利用しない。

```powershell
$Vps = 'hanja-vps'
$Release = (Get-Date -Format 'yyyyMMdd-HHmmss') + '-' + [guid]::NewGuid().ToString('N').Substring(0,8)
$Upload = "hanja-$Release"
ssh $Vps "mkdir -m 700 '$Upload'"
if ($LASTEXITCODE -ne 0) { throw '転送先を作成できません' }
scp -r ./dist ./deploy/Caddyfile.example "${Vps}:$Upload/"
if ($LASTEXITCODE -ne 0) { throw '転送失敗。切り替えを中止してください' }
$Release
Get-FileHash dist/index.html,dist/sw.js,dist/topik3_hanja_all.csv -Algorithm SHA256
```

表示されたリリース名とハッシュを控える。以後VPSでは同じ一般ユーザーのBashセッションを使う。

## 5. リリースごとに独立した配信先を用意する

```text
/srv/hanja-quiz/
├── current -> releases/公開中のリリース名
└── releases/
    ├── 前版のリリース名/
    └── 新版のリリース名/
        ├── index.html、sw.js、workbox-*.js、manifest.webmanifest
        ├── pwa-192x192.png、pwa-512x512.png、topik3_hanja_all.csv
        └── assets/  （ハッシュ付きJS・CSS）
```

`release` を手順4の値に置き換える。次は転送物の一覧と主要ファイルのハッシュを確認するだけ。Windows側と一致し、不審なファイルやリンクがないことを確認する。初回に `/srv/hanja-quiz` が既にあれば用途を調べ、他用途なら中止する。

```bash
release='YYYYMMDD-HHMMSS-xxxxxxxx'
base=/srv/hanja-quiz
upload="$HOME/hanja-$release"
dest="$base/releases/$release"
ls -ld /srv "$base"
find "$upload/dist" -ls
sha256sum "$upload/dist"/{index.html,sw.js,topik3_hanja_all.csv}
```

初回だけ、専用ディレクトリを作る。所有者rootが管理し、caddyグループは参照と通過のみ可能にする。既存の `/srv` 全体の権限は変更しない。

```bash
sudo install -d -o root -g caddy -m 0750 "$base" "$base/releases"
```

毎回、未使用のディレクトリに転送物をコピーし、ディレクトリを750、ファイルを640にそろえる。リンクや特殊ファイルは拒否する。最後にコピー内容と、サービスユーザーからの読み取りを検査する。失敗したリリースは公開しない。

```bash
(
  set -euo pipefail
  [[ "$release" =~ ^[0-9]{8}-[0-9]{6}-[a-f0-9]{8}$ ]]
  test -d "$upload/dist" && test ! -L "$upload/dist" || exit 1
  test -z "$(find "$upload/dist" ! -type d ! -type f -print -quit)"
  sudo mkdir -m 0750 "$dest"
  sudo cp -R -- "$upload/dist/." "$dest/"
  sudo chown -R root:caddy "$dest"
  sudo find "$dest" -type d -exec chmod 0750 {} +
  sudo find "$dest" -type f -exec chmod 0640 {} +
  sudo diff -qr "$upload/dist" "$dest"
  for file in index.html sw.js manifest.webmanifest topik3_hanja_all.csv pwa-192x192.png pwa-512x512.png; do
    sudo -u caddy test -r "$dest/$file"
    sudo test -s "$dest/$file"
  done
  sudo -u caddy grep -q topik3_hanja_all.csv "$dest/sw.js"
  sudo -u caddy find "$dest" -type f -exec sha256sum {} +
)
```

## 6. currentを切り替える（初回・更新共通）

同時に複数人で切り替えない。以下の関数をBashで定義する。引数には手順5を通過した版だけを指定する。現在のリンク先を記録し、同じ親ディレクトリに作った一時リンクをGNU `mv -T` で一度に差し替える。既存の実ディレクトリや、別の作業が残した一時リンクがあれば中止する。

```bash
switch_release() (
  set -euo pipefail
  local root=/srv/hanja-quiz target=$1
  [[ "$target" =~ ^[0-9]{8}-[0-9]{6}-[a-f0-9]{8}$ ]]
  sudo -u caddy test -r "$root/releases/$target/index.html"
  if sudo test -L "$root/current"; then
    echo "切替前のリンク先を控えてください"
    sudo readlink "$root/current"
  elif sudo test -e "$root/current"; then
    echo "current がリンクではありません"
    exit 1
  fi
  sudo ln -sT "releases/$target" "$root/.next-$target"
  sudo mv -Tf "$root/.next-$target" "$root/current"
  sudo readlink -f "$root/current"
)
```

次の1行が公開先を変更する。更新時はこの瞬間に新版へ移る。静的ファイルのみの変更ならCaddyの再読み込みは不要。前版を残し、手順8へ進む。初回は手順7へ。

```bash
switch_release "$release"
```

リンクの差し替えでコピー途中の公開を避けられる。ただし複数のHTTP要求が切替時刻をまたぐと、旧HTMLが参照する旧ハッシュのファイルが404になる場合がある。利用の少ない時間に切り替え、問題が起きたら再読み込みや手順10を行う。

## 7. Caddyfileを検証して反映する（初回）

[設定例](../deploy/Caddyfile.example)はパッケージの初期設定だけが存在するVPS向け。`sudo cat` で内容を確認し、既存サイトがある場合は置き換えない。転送した例を一般ユーザーの権限で編集し、先頭のサイト名を実際のドメインに変更する。`https://` の指定や証明書のパスは不要。

```bash
sudo cat /etc/caddy/Caddyfile
nano "$upload/Caddyfile.example"
```

次は候補を専用ファイルとして配置し、実行ユーザーで構文と設定の読み込みを検証する。`Valid configuration` を確認する。これはDNSや証明書取得の成功を保証しない。

```bash
candidate="/etc/caddy/Caddyfile.$release"
sudo install -o root -g caddy -m 0640 "$upload/Caddyfile.example" "$candidate"
sudo -u caddy caddy validate --config "$candidate" --adapter caddyfile
```

検証成功後、初期設定を退避してから候補を本番パスに移す。退避先が使用済みなら別名を選ぶ。既に起動中なら再読み込み、未起動の場合だけ起動する。

```bash
(
  set -eu
  backup="/etc/caddy/Caddyfile.before-$release"
  sudo test ! -e "$backup"
  sudo cp -p /etc/caddy/Caddyfile "$backup"
  sudo mv -T "$candidate" /etc/caddy/Caddyfile
  if systemctl is-active --quiet caddy; then
    sudo systemctl reload caddy
  else
    sudo systemctl start caddy
  fi
)
sudo systemctl status caddy --no-pager
systemctl is-enabled caddy
sudo ss -ltnp 'sport = :2019'
```

`active (running)` と自動起動状態を確認。必要時のみ `sudo systemctl enable caddy` で次回OS起動時の自動起動を有効にする。管理APIはループバック限定を維持し、外部へ転送・開放しない。再読み込みに失敗したらログを確認し、設定を修正して再検証する。誤った設定のまま再起動しない。

### UFWで公開を許可する

管理者が公開を承認し、設定反映に成功してから実施。`sudo ufw status numbered` で現在の順序とSSH・VPNの許可を確認する。既に許可済みのルールは追加しない。UFWが無効、拒否ルールと競合、または別のポリシーがある場合は、ここで止めて管理者と調整する。

```bash
sudo ufw status numbered
sudo ufw --dry-run allow 80/tcp
sudo ufw --dry-run allow 443/tcp
```

上の予行結果を確認後、以下の2行でHTTP・HTTPSの受信を許可する。末尾のコマンドで適用後の状態を確認。事業者側も同じTCPポートだけを公開し、AAAAがある場合はIPv6側も確認する。UFWの初期化・無効化、SSH・WireGuard・fail2banの変更は不要。

```bash
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw status verbose
```

[Automatic HTTPS](https://caddyserver.com/docs/automatic-https) が公開ドメインの管理権限を認証局に証明し、証明書の取得・更新とHTTPからHTTPSへの転送を行う。受信許可前に初回認証が失敗した場合、開通後の再試行をログで確認する。証明書や鍵を保持するCaddyのデータ領域をリリースごとに消さない。Certbotは不要。

## 8. 本番の応答・証明書・ログを確認する

VPSとは別の回線からWindowsで確認する。`$Domain` は手順2の値。`curl.exe` はブラウザのService Workerを経由しない。証明書検証を無効にするオプションは使わない。

```powershell
curl.exe -I "http://$Domain/"
curl.exe -vI "https://$Domain/"
$Paths = @('/', '/sw.js', '/manifest.webmanifest', '/topik3_hanja_all.csv',
  '/pwa-192x192.png', '/pwa-512x512.png', '/assets/', '/missing.csv',
  '/missing-sw.js', '/assets/missing-12345678.js')
$Paths += Get-ChildItem dist/assets -File | ForEach-Object { "/assets/$($_.Name)" }
$Paths += Get-ChildItem dist -Filter 'workbox-*.js' | ForEach-Object { "/$($_.Name)" }
foreach ($Path in $Paths) {
  Write-Output $Path
  curl.exe -sSI "https://$Domain$Path"
}
curl.exe -fsS "https://$Domain/sw.js" | Select-String -SimpleMatch 'topik3_hanja_all.csv'
```

最初の2行でHTTPの転送先とTLS接続を確認し、その後に各URLのヘッダーを取得する。最後の行は公開したSWにCSVが登録されているかの確認。ローカルの `dist` は確認する版に合わせる。ブラウザの証明書画面で対象ドメイン、発行者、有効期限も見る。AAAAを設定した場合はIPv6対応回線から `curl.exe -6I` と `curl.exe -4I` でも確認する。

| 対象 | 期待する応答 |
|---|---|
| HTTPのルート | HTTPSの同じドメインへリダイレクト（通常308） |
| HTTPSの `/` | 200、text/html、no-cache。`/index.html` は正規URL `/` へ転送される場合もある |
| `/sw.js` と `/workbox-*.js` | 200、JavaScript、no-cache |
| Manifest | 200、application/manifest+json、no-cache |
| 語彙CSV | 200、text/csv、charset=utf-8、no-cache |
| 2つのアイコン | 200、image/png |
| `/assets/` 内のハッシュ付きJS・CSS | 200、適切なJS・CSS形式、max-age=31536000、immutable |
| `/assets/` 自体、存在しないCSV・JS | 404。ディレクトリ一覧やクイズのHTMLを返さない |

`file_server` は指定したルートからファイルを返す。SPAの一律フォールバックと `browse` は使わない。`header ?Cache-Control` は未設定の応答に既定値を与える。`no-cache` は保存を許し、通常のHTTPキャッシュの再利用前に再検証を求める。実在する末尾8文字のハッシュ付きJS・CSSだけはURL変更を前提に1年保存する。命名が変わればマッチ条件を見直す。

VPSで直近のサービスログを確認する。2行目は追跡表示で、Ctrl+Cで表示のみ終了する。証明書取得・更新、ファイル権限、設定読み込みのエラーを探す。設定例では個別のアクセスログは有効にしていない。

```bash
sudo journalctl -u caddy --since "30 minutes ago" --no-pager
sudo journalctl -u caddy -f
```

## 9. Androidで検証する

実際の学習記録の上書きを避けるため、空のテスト用ブラウザ環境を使う。作業前に必要な記録をJSONで退避する。

- [ ] ChromeでHTTPSのルートを開き、証明書警告がなく「オフライン学習の準備ができました」と表示されることを初回に確認する。
- [ ] Chromeのメニューから「ホーム画面に追加」または「インストール」を選ぶ。アイコンから起動して通常のアドレスバーがないstandalone表示を確認する。
- [ ] オンラインで一度起動後にアプリと関連タブを閉じる。機内モードにしてWi-Fiも切り、アイコンから再起動する。
- [ ] 通常学習の全語彙・韓→日で実際の単語と異なる五択が表示されることを確認。意図的な誤答を1件作り、正解語を控える。10問終了時の累計を記録する。
- [ ] オフラインのまま終了・再起動し、同じ範囲・方向の苦手語復習でその語が出ることを確認。正解して再挑戦し、同じ方向で2連続正解後に対象から外れることを確認する。通常の混合でも両方向を試す。
- [ ] 「学習データの管理」でJSONを出力し、回答数・方向・連続正解を確認。別の空のテスト環境で復元件数を確認し、まずキャンセル、次に明示的に承認して再起動後の累計と復習状態を照合する。
- [ ] 通信を戻し、実際に内容が異なる新版の公開後に再度開く。更新通知をキャンセルして学習を継続できること、承認または全タブ終了後の起動で新版になることを確認。CSV変更時は新版のCSV内容と再度のオフライン起動も確認する。

`localStorage` の `hanja-quiz:learning:v1` はスキーム・ホスト・ポートの組み合わせごとに分かれる。localhost、本番ドメイン、別端末の記録は自動共有されない。手動移行はJSONを使う。復元は全件置換なので既存記録のある端末で安易に試さない。

## 10. 更新とロールバック

更新時は手順4〜6を新しいリリース名で繰り返し、旧リンク先を控えて手順8〜9を確認する。CSVだけの変更でも必ず再ビルドし、対応する `sw.js` と全資産をまとめて公開する。公開中のCSVだけを上書きするとWorkboxのリビジョンと食い違う。

新版の配信に失敗したら、控えた `releases/旧版名` の末尾の名前だけを指定する。別セッションなら手順6の関数定義を先に実行する。次のコマンドは旧版の存在を確認し、リンクを旧版へ戻す。戻した後に手順8を再確認する。初回で旧版がない場合、この操作は使えない。

```bash
previous='YYYYMMDD-HHMMSS-xxxxxxxx'
sudo -u caddy test -r "/srv/hanja-quiz/releases/$previous/sw.js" && switch_release "$previous"
```

これは静的ファイルの復旧だけを行う。Caddyfile自体の変更を戻す場合は、退避した設定のサイトと公開内容を確認し、手順7と同様に候補として検証してから反映する。パッケージ初期サイトを意図せず公開しない。

**端末のService Workerは即時には戻らない。** WorkboxはHTTPキャッシュとは別にCache Storageから応答できる。端末をオンラインにし、再訪して更新を確認し、学習終了後に更新の承認または関連タブをすべて閉じて再起動する。オフラインの端末は接続まで旧キャッシュを使う。必要なら旧内容を修正リリースとして再ビルドする。サイトデータの一括消去は学習記録も失うため、更新手順には含めない。

### 参照先

- [Caddy公式のsystemd運用](https://caddyserver.com/docs/running#using-the-service) と [設定検証](https://caddyserver.com/docs/command-line#caddy-validate)
- [file_server](https://caddyserver.com/docs/caddyfile/directives/file_server) と [header](https://caddyserver.com/docs/caddyfile/directives/header)
- [Vite PWAの更新確認](https://vite-pwa-org.netlify.app/guide/prompt-for-update.html)
