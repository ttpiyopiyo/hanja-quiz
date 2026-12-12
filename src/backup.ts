import { exportRecords, importRecords } from "./learning-record";

function downloadBackup(): void {
  const file = new Blob([exportRecords()], { type: "application/json" });
  const link = document.createElement("a");
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  link.download = `hanja-quiz-${timestamp}.json`;
  link.href = URL.createObjectURL(file);
  try {
    document.body.appendChild(link);
    link.click();
  } finally {
    link.remove();
    // ブラウザがダウンロードを開始できるよう、少し待って解放する。
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  }
}

export function setupBackup(root: HTMLElement): void {
  const download = root.querySelector<HTMLButtonElement>("#backup");
  const input = root.querySelector<HTMLInputElement>("#restore");
  const status = root.querySelector("#backup-status");
  if (!download || !input || !status) {
    throw new Error("学習データの管理欄が見つかりません。");
  }

  download.addEventListener("click", () => {
    try {
      downloadBackup();
      status.textContent = "ダウンロードを開始しました。保存先をご確認ください。";
    } catch {
      status.textContent = "バックアップを作成できませんでした。学習記録とブラウザの設定をご確認ください。";
    }
  });

  input.addEventListener("change", async () => {
    const file = input.files?.[0];
    if (!file) return;
    input.disabled = true;
    status.textContent = "ファイルを読み込んでいます…";
    try {
      const raw = await file.text();
      if (!input.isConnected) return;
      const count = importRecords(raw, (current, incoming) => window.confirm(
        `現在の学習記録：${current}件\n復元する学習記録：${incoming}件\n\n` +
        (incoming === 0 ? "復元すると記録は0件になります。\n" : "") +
        "現在の記録をすべて置き換えます。元に戻せません。復元しますか？"
      ));
      status.textContent = count === null
        ? "復元をキャンセルしました。現在の記録は変更していません。"
        : `学習記録を${count}件復元しました。`;
    } catch (error) {
      status.textContent = error instanceof Error && !(error instanceof DOMException)
        ? error.message
        : "ファイルを読み込めませんでした。ファイルを選び直してください。";
    } finally {
      input.value = "";
      input.disabled = false;
    }
  });
}
