import type { ActiveDirection } from "./quiz";

const STORAGE_KEY = "hanja-quiz:learning:v1";
const VERSION = 1;

export interface LearningRecord {
  wordId: string;
  direction: ActiveDirection;
  answers: number;
  correct: number;
  incorrect: number;
  streak: number;
  lastCorrect: boolean;
  lastAnsweredAt: string;
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isRecord(value: unknown): value is LearningRecord {
  if (!value || typeof value !== "object") return false;
  const record = value as Partial<LearningRecord>;
  const { wordId, direction, answers, correct, incorrect, streak, lastCorrect, lastAnsweredAt } = record;
  return typeof wordId === "string" && wordId.trim() !== "" &&
    (direction === "ko-ja" || direction === "ja-ko") &&
    isCount(answers) && answers > 0 && isCount(correct) && isCount(incorrect) &&
    answers === correct + incorrect &&
    isCount(streak) && streak <= correct && (incorrect > 0 || streak === answers) &&
    lastCorrect === (streak > 0) &&
    typeof lastAnsweredAt === "string" && Number.isFinite(Date.parse(lastAnsweredAt)) &&
    new Date(lastAnsweredAt).toISOString() === lastAnsweredAt;
}

// 未保存は空配列、読み取り不能・破損・未対応形式は null として区別する。
export function loadRecords(): LearningRecord[] | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return [];
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== "object" ||
        !("version" in data) || data.version !== VERSION ||
        !("records" in data) || !Array.isArray(data.records)) return null;

    const records: unknown[] = data.records;
    if (!records.every(isRecord)) return null;
    const keys = new Set(records.map((r) => `${r.direction}:${r.wordId}`));
    return keys.size === records.length ? records : null;
  } catch {
    return null;
  }
}

function saveAnswer(wordId: string, direction: ActiveDirection, isCorrect: boolean): string | null {
  const records = loadRecords();
  if (!records) {
    return "学習記録を読み込めないため、この回答は保存していません。ブラウザの設定や保存データを確認してください。";
  }
  const index = records.findIndex((r) => r.wordId === wordId && r.direction === direction);
  const previous = records[index];
  const record: LearningRecord = {
    wordId,
    direction,
    answers: (previous?.answers ?? 0) + 1,
    correct: (previous?.correct ?? 0) + (isCorrect ? 1 : 0),
    incorrect: (previous?.incorrect ?? 0) + (isCorrect ? 0 : 1),
    streak: isCorrect ? (previous?.streak ?? 0) + 1 : 0,
    lastCorrect: isCorrect,
    lastAnsweredAt: new Date().toISOString(),
  };
  if (!isRecord(record)) return "記録の形式または件数に問題があり、この回答を保存できませんでした。";
  if (index === -1) records.push(record);
  else records[index] = record;

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: VERSION, records }));
    return null;
  } catch {
    return "この回答を保存できませんでした。ブラウザの保存設定と空き容量を確認してください。";
  }
}

// 1問の全ボタンで共有し、最初のクリックだけを採点・記録する。
export function createAnswerHandler(wordId: string, direction: ActiveDirection) {
  let answered = false;
  return (choiceId: string) => {
    if (answered) return;
    answered = true;
    const isCorrect = choiceId === wordId;
    return { isCorrect, warning: saveAnswer(wordId, direction, isCorrect) };
  };
}

export function getReviewTargets() {
  const records = loadRecords();
  if (!records) return null;
  return records.filter((record) => record.incorrect > 0 && record.streak < 2);
}

export function getLearningTotals() {
  const records = loadRecords();
  if (!records) return null;
  let answers = 0;
  let correct = 0;
  for (const record of records) {
    answers += record.answers;
    correct += record.correct;
  }
  return { answers, accuracy: answers ? (correct / answers * 100).toFixed(1) : "—" };
}
