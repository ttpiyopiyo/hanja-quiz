import { registerSW } from "virtual:pwa-register";

const status = document.querySelector<HTMLElement>("#pwa-status");
function notify(message: string): void {
  if (!status) return;
  status.textContent = message;
  status.hidden = false;
}

// 他のタブで更新した場合も、この画面で同意するまで再読み込みしない。
let accepted = false;
const updateSW = registerSW({
  onOfflineReady() {
    notify("オフライン学習の準備ができました。");
  },
  onNeedRefresh() {
    accepted = window.confirm(
      "新しいバージョンがあります。今すぐ更新すると進行中のクイズは終了します。更新しますか？"
    );
    if (accepted) void updateSW();
    else notify("学習後にアプリのタブをすべて閉じ、開き直すと更新されます。");
  },
  onNeedReload() {
    if (accepted) window.location.reload();
    else notify("更新されました。学習後にアプリを開き直してください。");
  },
  onRegisterError() {
    notify("オフライン学習の準備に失敗しました。通信環境を確認して開き直してください。");
  },
});
