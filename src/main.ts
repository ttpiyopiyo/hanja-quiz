import "./style.css";
import "./pwa";
import { setupBackup } from "./backup";
import { loadWords } from "./data";
import { createAnswerHandler, getLearningTotals, getReviewTargets } from "./learning-record";
import { createQuiz, directions, TOTAL_QUESTIONS, type QuizQuestion } from "./quiz";
import type { QuizSettings } from "./quiz-settings";

async function main(): Promise<void> {
  const app = document.querySelector<HTMLDivElement>("#app");

  if (!app) {
    throw new Error("表示先の要素が見つかりません。");
  }

  const root = app;
  root.textContent = "Loading words...";

  try {
    const words = await loadWords();
    const labels = { all: "全語彙", common: "①共通語", caution: "②要注意語" };
    let settings: QuizSettings = {
      scope: "all",
      direction: "ko-ja",
    };
    let isReview = false;
    let questions: QuizQuestion[] = [];
    let answeredCount = 0;
    let correctCount = 0;
    let unsavedCount = 0;

    function showSettings(errorMessage = ""): void {
      root.innerHTML = `
        <main class="quiz-container">
          <h1>韓国語漢字語クイズ</h1>
          <p class="progress">最大${TOTAL_QUESTIONS}問・五択</p>
          <form>
            <fieldset class="range-options">
              <legend>学習モードを選んでください</legend>
              <label class="choice-button">
                <input type="radio" name="mode" value="normal" ${isReview ? "" : "checked"}>
                通常学習（10問）
              </label>
              <label class="choice-button">
                <input type="radio" name="mode" value="review" ${isReview ? "checked" : ""}>
                苦手語復習（最大10問）
              </label>
              <p>間違えた語を、同じ方向で2回連続正解するまで復習します。</p>
            </fieldset>
            <fieldset class="range-options">
              <legend>出題範囲を選んでください</legend>
              <label class="choice-button">
                <input type="radio" name="category" value="all"
                  ${settings.scope === "all" ? "checked" : ""}>
                ${labels.all}
              </label>
              <label class="choice-button">
                <input type="radio" name="category" value="common"
                  ${settings.scope === "common" ? "checked" : ""}>
                ${labels.common}
              </label>
              <label class="choice-button">
                <input type="radio" name="category" value="caution"
                  ${settings.scope === "caution" ? "checked" : ""}>
                ${labels.caution}
              </label>
            </fieldset>
            <fieldset class="range-options">
              <legend>出題方向を選んでください</legend>
              <label class="choice-button">
                <input type="radio" name="direction" value="ko-ja"
                  ${settings.direction === "ko-ja" ? "checked" : ""}>
                ${directions["ko-ja"].label}
              </label>
              <label class="choice-button">
                <input type="radio" name="direction" value="ja-ko"
                  ${settings.direction === "ja-ko" ? "checked" : ""}>
                ${directions["ja-ko"].label}
              </label>
              <label class="choice-button">
                <input type="radio" name="direction" value="mixed"
                  ${settings.direction === "mixed" ? "checked" : ""}>
                双方向混合（通常学習は各5問）
              </label>
            </fieldset>
            ${errorMessage ? '<p role="alert"></p>' : ""}
            <button class="action-button" type="submit">クイズを開始する</button>
          </form>
          <details class="feedback">
            <summary>学習データの管理</summary>
            <p>単語と出題方向の組み合わせを1件として保存します。</p>
            <button type="button" class="action-button" id="backup">JSONをダウンロード</button>
            <p>復元すると現在の記録をすべて置き換えます。先にバックアップを取ることをおすすめします。</p>
            <label>復元するJSONファイル
              <input class="choice-button" type="file" id="restore" accept=".json,application/json">
            </label>
            <p id="backup-status" role="status"></p>
          </details>
        </main>
      `;

      setupBackup(root);
      const alert = root.querySelector('[role="alert"]');
      if (alert) alert.textContent = errorMessage;
      const form = root.querySelector("form");
      if (!form) {
        throw new Error("設定フォームが見つかりません。");
      }
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        const data = new FormData(form);
        const scope = data.get("category");
        const direction = data.get("direction");
        if (scope !== "all" && scope !== "common" && scope !== "caution") return;
        if (direction !== "ko-ja" && direction !== "ja-ko" && direction !== "mixed") return;

        isReview = data.get("mode") === "review";
        settings = { scope, direction };
        startQuiz();
      });
    }

    function startQuiz(): void {
      try {
        const targets = isReview ? getReviewTargets() : undefined;
        if (targets === null) {
          showSettings("学習記録を読み込めません。通常学習は続けられます。");
          return;
        }
        questions = createQuiz(words, settings, targets);
        if (questions.length === 0) {
          showSettings("選択した範囲・方向に復習対象の単語はありません。");
          return;
        }
      } catch (error) {
        const count = isReview ? "" : settings.direction === "mixed" ? "各方向5問ずつ" : "10問";
        const reason = error instanceof Error ? error.message : String(error);
        showSettings(`${reason} 五択問題を${count}作れません。出題範囲か方向を変更してください。`);
        return;
      }
      answeredCount = 0;
      correctCount = 0;
      unsavedCount = 0;
      showQuestion();
    }

    // 最終結果の表示
    function showResult(): void {
      const totals = getLearningTotals();
      const summary = totals
        ? `累計回答数 ${totals.answers}問・累計正答率 ${totals.answers ? totals.accuracy + "%" : "—"}`
        : "学習記録を読み込めないため、累計を表示できません。";
      root.innerHTML = `
        <main class="quiz-container">
        <h1>${isReview ? "苦手語復習" : "クイズ"}終了！</h1>
        <p class="progress">${labels[settings.scope]}・${settings.direction === "mixed" ? "双方向混合" : directions[settings.direction].label}</p>
        <p class="result-score">
          ${questions.length}問中、${correctCount}問正解でした。
        </p>
        <p class="progress">${summary}</p>
        ${unsavedCount ? `<p role="alert">今回の${unsavedCount}問は保存できず、累計に含まれていません。</p>` : ""}
        <button id="restart" class="action-button">もう一度挑戦する</button>
        <button id="settings" class="choice-button">出題設定を変更する</button>
      </main>
        `;
    
      root.querySelector("#restart")?.addEventListener("click", startQuiz);
      root.querySelector("#settings")?.addEventListener("click", () => showSettings());
    }

    // クイズの問題を表示
    function showQuestion(): void {
      if (answeredCount >= questions.length) {
        showResult();
        return;
      }
      
      const question = questions[answeredCount];
      const { prompt, answer, label } = directions[question.direction];

      root.innerHTML = `
        <main class="quiz-container">
          <h1>韓国語漢字語クイズ</h1>

          <p class="progress">
            ${isReview ? "苦手語復習・" : ""}${labels[settings.scope]}・${label}<br>
            第 ${answeredCount + 1}問 /
            ${questions.length}問
            正解 ${correctCount}問
          </p>

          <section class="question-card">
            <p>${prompt === "korean" ? "次の韓国語の意味は？" : "次の日本語に合う韓国語は？"}</p>
            <div id="question-word"></div>
          </section>
          
          <div id="choices" class="choices"></div>

          <div id="feedback" class="feedback" hidden></div>

          <button id="next" class="action-button" hidden>次の問題へ</button>

        </main>
      `;

      const wordElement = root.querySelector<HTMLDivElement>("#question-word");
      const choicesElement = root.querySelector<HTMLDivElement>("#choices");
      const feedbackElement = root.querySelector<HTMLDivElement>("#feedback");
      const nextButton = root.querySelector<HTMLButtonElement>("#next");

      // 必要なHTML要素が存在するか確認
      if (
        !wordElement ||
        !choicesElement ||
        !feedbackElement ||
        !nextButton
      ) {
        throw new Error("必要なHTML要素が見つかりません。");
      }

      wordElement.textContent = question.correct[prompt];

      const buttons: HTMLButtonElement[] = [];
      const answerOnce = createAnswerHandler(question.correct.id, question.direction);

      // 5つの選択肢を表示
      question.choices.forEach((choice,index) => {
        const button = document.createElement("button");

        button.type = "button";
        button.className = "choice-button";
        button.textContent = `${index + 1}. ${choice[answer]}`;

        choicesElement.appendChild(button);
        buttons.push(button);

        // 選択肢がクリックされたときの処理
        button.addEventListener("click", () => {
          const result = answerOnce(choice.id);
          if (!result) return;
          answeredCount++;
          const { isCorrect, warning } = result;

          if (isCorrect) {
            correctCount++;
          }

          // ボタンの色分け
          buttons.forEach((item, i) => {
            item.disabled = true;

            if (
              question.choices[i].id === question.correct.id
            ) {
              item.classList.add("correct");
            }
            else if (item === button) {
              item.classList.add("incorrect");
            }
          });

          // 正誤と解説の表示
          feedbackElement.hidden = false;

          const verdict = document.createElement("strong");
          verdict.textContent = isCorrect ? "正解！" : "不正解";

          const explanation = document.createElement("p");
          const { korean, hanja, japanese } = question.correct;
          explanation.textContent = prompt === "korean"
            ? `${korean}（${hanja}）＝ ${japanese}`
            : `${japanese} ＝ ${korean}（${hanja}）`;
          feedbackElement.append(verdict, explanation);
          if (warning) {
            unsavedCount++;
            const notice = document.createElement("p");
            notice.setAttribute("role", "alert");
            notice.textContent = warning;
            feedbackElement.appendChild(notice);
          }

          if (question.correct.note.trim()) {
            const note = document.createElement("p");
            note.textContent= `注意: ${question.correct.note}`;
            feedbackElement.appendChild(note);
          }

          nextButton.hidden = false;
          nextButton.textContent = answeredCount === questions.length ? "結果を見る" : "次の問題";
        });
      });
      
      nextButton.addEventListener("click", () => {
        showQuestion();
      });
    }

    showSettings();
  } catch (error) {
    root.textContent = `エラーが発生しました: ${String(error)}`;
  }
}

void main();
