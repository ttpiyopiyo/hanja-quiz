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

// ブラウザの保存データとバックアップに同じ検証を適用する。
function parseRecords(raw: string): LearningRecord[] | null {
  try {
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

function serializeRecords(records: LearningRecord[]): string {
  return JSON.stringify({ version: VERSION, records });
}

// 未保存は空配列、読み取り不能・破損・未対応形式は null として区別する。
export function loadRecords(): LearningRecord[] | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw === null ? [] : parseRecords(raw);
  } catch {
    return null;
  }
}

export function exportRecords(): string {
  const records = loadRecords();
  if (!records) throw new Error("現在の学習記録を読み込めません。");
  return serializeRecords(records);
}

export function importRecords(
  raw: string,
  confirmReplace: (currentCount: number, incomingCount: number) => boolean,
): number | null {
  const incoming = parseRecords(raw);
  if (!incoming) {
    throw new Error("バックアップが無効です。形式、バージョン、記録の重複や数値を確認してください。");
  }
  const currentRecords = loadRecords();
  if (!currentRecords) throw new Error("現在の学習記録を確認できません。");
  if (!confirmReplace(currentRecords.length, incoming.length)) return null;
  if (exportRecords() !== serializeRecords(currentRecords)) {
    throw new Error("確認中に学習記録が変わりました。もう一度ファイルを選択してください。");
  }
  try {
    // 先に削除せず、確認後に1回だけ書き込む。
    localStorage.setItem(STORAGE_KEY, serializeRecords(incoming));
  } catch {
    throw new Error("復元できませんでした。ブラウザの保存設定と空き容量を確認してください。");
  }
  return incoming.length;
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
    localStorage.setItem(STORAGE_KEY, serializeRecords(records));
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
