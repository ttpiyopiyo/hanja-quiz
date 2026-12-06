import "./style.css";
import { loadWords } from "./data";
import { createQuestion } from "./quiz";

const TOTAL_QUESTIONS = 10;

async function main(): Promise<void> {
  const app = document.querySelector<HTMLDivElement>("#app");

  if (!app) {
    throw new Error("表示先の要素が見つかりません。");
  }

  const root = app;
  root.textContent = "Loading words...";

  try {
    const words = await loadWords();

    const userIDs = new Set<string>();
    let answeredCount = 0;
    let correctCount = 0;

    // 最終結果の表示
    function showResult(): void {
      root.innerHTML = `
        <main class="quiz-container">
        <h1>クイズ終了！</h1>
        <p class="result-score">
          ${TOTAL_QUESTIONS}問中、${correctCount}問正解でした。
        </p>
        <button id="restart" class="action-button">もう一度挑戦する</button>
      </main>
        `;
    
        root.querySelector("#restart")!.addEventListener("click", () => {
          answeredCount = 0;
          correctCount = 0;
          userIDs.clear();
          showQuestion();
        });
    }

    // クイズの問題を表示
    function showQuestion(): void {
      if (answeredCount >= TOTAL_QUESTIONS) {
        showResult();
        return;
      }
      
      const question = createQuestion(words, userIDs);
      userIDs.add(question.correct.id);

      root.innerHTML = `
        <main class="quiz-container">
          <h1>韓国語漢字語クイズ</h1>

          <p class="progress">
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

    //　クイズ開始
    showQuestion();
  } catch (error) {
    root.textContent = `エラーが発生しました: ${String(error)}`;
  }
}

void main();