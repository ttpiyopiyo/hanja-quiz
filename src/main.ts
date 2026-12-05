import "./style.css";
import { loadWords } from "./data";

async function main() {
  const app = document.querySelector<HTMLDivElement>("#app");
  if (!app) {
    throw new Error("表示先の要素が見つかりません。");
  }

  app.textContent = "Loading words...";

  try {
    const words = await loadWords();

    const commonCount = words.filter(
      word => word.category === "common"
    ).length;
    
    const cautionCount = words.filter(
      word => word.category === "caution"
    ).length;

    app.innerHTML = `

          <h1>韓国語漢字語トレーニング</h1>

      <div class="summary">
        <div>全語彙<strong>${words.length}</strong></div>
        <div>① 共通語<strong>${commonCount}</strong></div>
        <div>② 要注意語<strong>${cautionCount}</strong></div>
      </div>

      <h2>語彙データ（最初の10件）</h2>

      <table>
        <thead>
          <tr>
            <th>韓国語</th>
            <th>漢字表記</th>
            <th>日本語</th>
          </tr>
        </thead>
        <tbody></tbody>
      </table>

      <p class="success">語彙データの読み込みに成功しました。</p>
    `;

    const tbody = app.querySelector("tbody");

    if (!tbody) {
      throw new Error("表を生成できませんでした。");
    }

    for (const word of words.slice(0, 10)) {
      const tr = document.createElement("tr");

      for (const value of [word.korean, word.hanja, word.japanese]) {
        const td = document.createElement("td");
        td.textContent = value;
        tr.appendChild(td);
      }

      tbody.appendChild(tr);
    }

  console.log("Words loaded:", words);

  } catch (error) {
    console.error(error);
    app.textContent = `エラー: ${String(error)}`;
  }
}

main();
