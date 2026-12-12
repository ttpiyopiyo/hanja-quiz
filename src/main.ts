import "./style.css";
import { loadWords } from "./data";
import { createQuestion, getEligibleWords } from "./quiz";
import type { QuizScope } from "./quiz-settings";
import type { Word } from "./types";

const TOTAL_QUESTIONS = 10;

async function main(): Promise<void> {
  const app = document.querySelector<HTMLDivElement>("#app");

  if (!app) {
    throw new Error("表示先の要素が見つかりません。");
  }

  const root = app;
  root.textContent = "Loading words...";

  try {
    const words = getEligibleWords(await loadWords());
    const labels = { all: "全語彙", common: "①共通語", caution: "②要注意語" };
    let category: QuizScope = "all";
    let quizWords: Word[] = [];

    const userIDs = new Set<string>();
    let answeredCount = 0;
    let correctCount = 0;

    function showSettings(): void {
      root.innerHTML = `
        <main class="quiz-container">
          <h1>韓国語漢字語クイズ</h1>
          <p class="progress">全${TOTAL_QUESTIONS}問・五択</p>
          <form>
            <fieldset class="range-options">
              <legend>出題範囲を選んでください</legend>
              <label class="choice-button">
                <input type="radio" name="category" value="all"
                  ${category === "all" ? "checked" : ""}>
                ${labels.all}
              </label>
              <label class="choice-button">
                <input type="radio" name="category" value="common"
                  ${category === "common" ? "checked" : ""}>
                ${labels.common}
              </label>
              <label class="choice-button">
                <input type="radio" name="category" value="caution"
                  ${category === "caution" ? "checked" : ""}>
                ${labels.caution}
              </label>
            </fieldset>
            <button class="action-button" type="submit">クイズを開始する</button>
          </form>
        </main>
      `;

      const form = root.querySelector("form");
      if (!form) {
        throw new Error("設定フォームが見つかりません。");
      }
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        const selected = new FormData(form).get("category");
        if (selected === "all" || selected === "common" || selected === "caution") {
          category = selected;
          quizWords = selected === "all"
            ? words
            : words.filter((word) => word.category === selected);
          startQuiz();
        }
      });
    }

    function startQuiz(): void {
      answeredCount = 0;
      correctCount = 0;
      userIDs.clear();
      showQuestion();
    }

    // 最終結果の表示
    function showResult(): void {
      root.innerHTML = `
        <main class="quiz-container">
        <h1>クイズ終了！</h1>
        <p class="progress">${labels[category]}</p>
        <p class="result-score">
          ${TOTAL_QUESTIONS}問中、${correctCount}問正解でした。
        </p>
        <button id="restart" class="action-button">もう一度挑戦する</button>
        <button id="settings" class="choice-button">出題範囲を変更する</button>
      </main>
        `;
    
      root.querySelector("#restart")?.addEventListener("click", startQuiz);
      root.querySelector("#settings")?.addEventListener("click", showSettings);
    }

    // クイズの問題を表示
    function showQuestion(): void {
      if (answeredCount >= TOTAL_QUESTIONS) {
        showResult();
        return;
      }
      
      const question = createQuestion(quizWords, userIDs);
      userIDs.add(question.correct.id);

      root.innerHTML = `
        <main class="quiz-container">
          <h1>韓国語漢字語クイズ</h1>

          <p class="progress">
            ${labels[category]}<br>
            第 ${answeredCount + 1}問 /
            ${TOTAL_QUESTIONS}問
            正解 ${correctCount}問
          </p>

          <section class="question-card">
            <p>次の韓国語の意味は？</p>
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

      wordElement.textContent = question.correct.korean;

      const buttons: HTMLButtonElement[] = [];
      let answered = false;

      // 5つの選択肢を表示
      question.choices.forEach((choice,index) => {
        const button = document.createElement("button");

        button.type = "button";
        button.className = "choice-button";
        button.textContent = `${index + 1}. ${choice.japanese}`;

        choicesElement.appendChild(button);
        buttons.push(button);

        // 選択肢がクリックされたときの処理
        button.addEventListener("click", () => {
          if (answered) {
            return;
          }

          answered = true;
          answeredCount++;

          const isCorrect = choice.id === question.correct.id;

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
          explanation.textContent =
            `${question.correct.korean} ` +
            `（${question.correct.hanja}）` +
            `＝ ${question.correct.japanese}`;
          feedbackElement.append(verdict, explanation);

          if (question.correct.note.trim()) {
            const note = document.createElement("p");
            note.textContent= `注意: ${question.correct.note}`;
            feedbackElement.appendChild(note);
          }

          nextButton.hidden = false;
          nextButton.textContent = answeredCount === TOTAL_QUESTIONS ? "結果を見る" : "次の問題";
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
