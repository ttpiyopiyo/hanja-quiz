import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  createAnswerHandler, exportRecords, getLearningTotals, getReviewTargets, importRecords, loadRecords,
} from "./learning-record";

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

it("v1のJSONを出力し、確認後に方向別の記録と復習状態を復元する", () => {
  answer(true);
  createAnswerHandler(id, "ja-ko")("誤答");
  const saved = loadRecords();
  const backup = exportRecords();
  expect(JSON.parse(backup)).toEqual({ version: 1, records: saved });

  createAnswerHandler("別の語", "ko-ja")("別の語");
  const before = data.get(key);
  const confirm = vi.fn(() => {
    expect(data.get(key)).toBe(before);
    return true;
  });
  expect(importRecords(backup, confirm)).toBe(2);
  expect(confirm).toHaveBeenCalledWith(3, 2);
  expect(loadRecords()).toEqual(saved);
  expect(getReviewTargets()).toMatchObject([{ wordId: id, direction: "ja-ko" }]);
});

it("0件の復元も確認が必要で、キャンセル時は書き込まない", () => {
  const empty = exportRecords();
  answer(true);
  const before = data.get(key);
  const confirm = vi.fn(() => false);
  expect(importRecords(empty, confirm)).toBeNull();
  expect(confirm).toHaveBeenCalledWith(1, 0);
  expect(data.get(key)).toBe(before);
});

it("不正JSON、別バージョン、重複、集計の矛盾は確認前に拒否する", () => {
  answer(true);
  const before = data.get(key);
  const record = loadRecords()?.[0];
  const confirm = vi.fn(() => true);
  for (const raw of [
    "{", '{"version":2,"records":[]}',
    JSON.stringify({ version: 1, records: [record, record] }),
    JSON.stringify({ version: 1, records: [{ ...record, incorrect: 2 }] }),
  ]) {
    expect(() => importRecords(raw, confirm)).toThrow(/無効/);
    expect(data.get(key)).toBe(before);
  }
  expect(confirm).not.toHaveBeenCalled();
});

it("現在の記録が破損している場合は空のバックアップ作成も上書きも拒否する", () => {
  const backup = exportRecords();
  data.set(key, "{");
  expect(() => exportRecords()).toThrow();
  expect(() => importRecords(backup, () => true)).toThrow();
  expect(data.get(key)).toBe("{");
});

it("確認中に新しい回答が保存された場合は復元を中止する", () => {
  const backup = exportRecords();
  expect(() => importRecords(backup, () => {
    answer(false);
    return true;
  })).toThrow(/確認中/);
  expect(loadRecords()).toMatchObject([{ incorrect: 1 }]);
});

it("復元時の容量不足を通知し、既存の記録を残す", () => {
  const backup = exportRecords();
  answer(true);
  const before = data.get(key);
  vi.stubGlobal("localStorage", { ...storage, setItem() { throw new Error("QuotaExceededError"); } });
  expect(() => importRecords(backup, () => true)).toThrow(/空き容量/);
  expect(data.get(key)).toBe(before);
});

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
