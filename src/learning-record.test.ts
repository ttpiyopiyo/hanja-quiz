import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createAnswerHandler, getLearningTotals, getReviewTargets, loadRecords } from "./learning-record";

const key = "hanja-quiz:learning:v1";
const id = "학교_學校";
const data = new Map<string, string>();
const storage = {
  getItem: (name: string) => data.get(name) ?? null,
  setItem: (name: string, value: string) => data.set(name, value),
};

beforeEach(() => {
  data.clear();
  vi.stubGlobal("localStorage", storage);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function answer(correct: boolean) {
  return createAnswerHandler(id, "ko-ja")(correct ? id : "別の単語");
}

it("間違えた方向だけを復習し、2連続正解で外れ、再度の誤答で戻る", () => {
  answer(true);
  expect(getReviewTargets()).toEqual([]);
  answer(false);
  createAnswerHandler(id, "ja-ko")(id);
  answer(true);
  expect(getReviewTargets()).toMatchObject([{ wordId: id, direction: "ko-ja", streak: 1 }]);
  answer(false);
  answer(true);
  expect(getReviewTargets()).toHaveLength(1);
  answer(true);
  expect(getReviewTargets()).toEqual([]);
  answer(false);
  expect(getReviewTargets()).toMatchObject([{ streak: 0 }]);
});

it("復習対象なしと記録の破損を区別する", () => {
  expect(getReviewTargets()).toEqual([]);
  data.set(key, "{");
  expect(getReviewTargets()).toBeNull();
});

it("初回の回答を指定キーに保存し、日時を含めて読み直せる", () => {
  const now = new Date("2026-12-12T10:00:00.000Z");
  vi.useFakeTimers();
  vi.setSystemTime(now);
  expect(loadRecords()).toEqual([]);
  expect(answer(true)).toEqual({ isCorrect: true, warning: null });
  expect(data.has(key)).toBe(true);
  expect(loadRecords()).toEqual([{
    wordId: id, direction: "ko-ja", answers: 1, correct: 1, incorrect: 0,
    streak: 1, lastCorrect: true, lastAnsweredAt: now.toISOString(),
  }]);
});

it("モジュール再読み込み後も保存済みの回答数と連続正解回数を引き継ぐ", async () => {
  answer(true);
  createAnswerHandler(id, "ja-ko")("誤答");

  // ブラウザの再読み込みを想定し、保存データを残してモジュールを初期化する。
  vi.resetModules();
  const reloaded = await import("./learning-record");
  expect(reloaded.getLearningTotals()).toEqual({ answers: 2, accuracy: "50.0" });
  expect(reloaded.createAnswerHandler(id, "ko-ja")(id)?.warning).toBeNull();
  expect(reloaded.loadRecords()).toMatchObject([
    { direction: "ko-ja", answers: 2, correct: 2, streak: 2 },
    { direction: "ja-ko", answers: 1, incorrect: 1, streak: 0 },
  ]);
  expect(reloaded.getLearningTotals()).toEqual({ answers: 3, accuracy: "66.7" });
});

it("正解を連続で数え、誤答でリセットし、次の正解から再開する", () => {
  answer(true);
  answer(true);
  expect(loadRecords()?.[0].streak).toBe(2);
  answer(false);
  expect(loadRecords()?.[0]).toMatchObject({
    answers: 3, correct: 2, incorrect: 1, streak: 0, lastCorrect: false,
  });
  answer(true);
  expect(loadRecords()?.[0]).toMatchObject({ answers: 4, streak: 1, lastCorrect: true });
});

it("単語と方向ごとに独立して記録し、全回答から正答率を計算する", () => {
  answer(true);
  answer(true);
  createAnswerHandler(id, "ja-ko")("誤答");
  createAnswerHandler("학생_學生", "ko-ja")("誤答");
  expect(loadRecords()).toMatchObject([
    { wordId: id, direction: "ko-ja", answers: 2, streak: 2 },
    { wordId: id, direction: "ja-ko", incorrect: 1 },
    { wordId: "학생_學生", direction: "ko-ja", incorrect: 1 },
  ]);
  expect(getLearningTotals()).toEqual({ answers: 4, accuracy: "50.0" });
});

it("同じ問題で別の選択肢を続けて押しても二重登録しない", () => {
  const submit = createAnswerHandler(id, "ko-ja");
  submit("誤答");
  expect(submit(id)).toBeUndefined();
  expect(loadRecords()?.[0]).toMatchObject({ answers: 1, incorrect: 1, correct: 0 });
});

it.each(["{", "null", '{"version":2,"records":[]}', '{"version":1,"records":[{}]}'])(
  "破損または未対応のデータを上書きしない (%s)", (raw) => {
    data.set(key, raw);
    expect(answer(true)?.warning).toBeTruthy();
    expect(getLearningTotals()).toBeNull();
    expect(data.get(key)).toBe(raw);
  }
);

it("回答数の矛盾、重複、無効な日時を検出する", () => {
  answer(true);
  const record = loadRecords()?.[0];
  for (const records of [[record, record], [{ ...record, answers: 2 }], [{ ...record, lastAnsweredAt: "不明" }]]) {
    data.set(key, JSON.stringify({ version: 1, records }));
    expect(loadRecords()).toBeNull();
  }
});

it("読み取りが拒否されても採点し、保存できないことを通知する", () => {
  vi.stubGlobal("localStorage", { getItem() { throw new Error("SecurityError"); } });
  expect(answer(true)).toMatchObject({ isCorrect: true, warning: expect.stringContaining("保存していません") });
  expect(getLearningTotals()).toBeNull();
});

it("容量不足なら既存の累計を維持し、失敗した回答を含めない", () => {
  answer(false);
  vi.stubGlobal("localStorage", { ...storage, setItem() { throw new Error("QuotaExceededError"); } });
  expect(answer(true)?.warning).toContain("保存できません");
  expect(getLearningTotals()).toEqual({ answers: 1, accuracy: "0.0" });
});
