import { describe, expect, it } from "vitest";
import { createQuestion, createQuiz, getEligibleWords } from "./quiz";
import type { Word } from "./types";

function word(korean: string, hanja: string, japanese: string): Word {
  return {
    id: `${korean}_${hanja}`, korean, hanja, japanese,
    category: "common", subcategory: "", field: "", note: "", level: "",
  };
}

const unique = [
  word("학교", "學校", "学校"),
  word("학생", "學生", "学生"),
  word("교실", "敎室", "教室"),
  word("도서관", "圖書館", "図書館"),
];
const sameKorean = [word("수도", "首都", "首都"), word("수도", "水道", "水道")];
const sameJapanese = [word("시작", "始作", "開始"), word("개시", "開始", "開始")];
const words = [...unique, ...sameKorean, ...sameJapanese];

describe("苦手語復習", () => {
  const settings = { direction: "mixed", scope: "common" } as const;
  const forward = unique.map(({ id }) => ({ wordId: id, direction: "ko-ja" as const }));
  const reverse = { wordId: sameKorean[0].id, direction: "ja-ko" } as const;

  it("対象がない場合や逆方向の記録しかない場合は通常問題を補充しない", () => {
    expect(createQuiz(words, settings, [])).toEqual([]);
    expect(createQuiz(words, { ...settings, direction: "ko-ja" }, [reverse])).toEqual([]);
  });

  it("対象が1語でも通常語彙で五択を作る", () => {
    const quiz = createQuiz(words, settings, [reverse]);
    expect(quiz).toHaveLength(1);
    const [q] = quiz;
    expect(q.direction).toBe("ja-ko");
    expect(q.correct.id).toBe(reverse.wordId);
    expect(q.choices).toHaveLength(5);
    expect(q.choices.filter((w) => w.id === reverse.wordId)).toHaveLength(1);
    expect(new Set(q.choices.map((w) => w.korean)).size).toBe(5);
  });

  it("混合で4対1の偏りを保ち、範囲外の語と重複する問題文は除く", () => {
    const other: Word = { ...word("시간", "時間", "時間"), category: "caution" };
    const quiz = createQuiz([...words, other], settings, [
      ...forward, reverse, { wordId: other.id, direction: "ko-ja" },
      { wordId: sameKorean[1].id, direction: "ko-ja" },
    ]);
    expect(quiz).toHaveLength(5);
    expect(quiz.filter((q) => q.direction === "ko-ja")).toHaveLength(4);
    expect(quiz.every((q) => q.choices.every((w) => w.category === "common"))).toBe(true);
  });

  it("同じIDが両方向で対象でも1セットに1回だけ出す", () => {
    const quiz = createQuiz(words, settings, [...forward, { ...forward[0], direction: "ja-ko" }]);
    expect(quiz).toHaveLength(4);
    expect(new Set(quiz.map((q) => q.correct.id)).size).toBe(4);
  });

  it("片方向のみでも最大10問まで出題する", () => {
    const pool = Array.from({ length: 12 }, (_, i) => word(`단어${i}`, "單語", `単語${i}`));
    const targets = pool.map((w) => ({ wordId: w.id, direction: "ja-ko" as const }));
    const quiz = createQuiz(pool, settings, targets);
    expect(quiz).toHaveLength(10);
    expect(quiz.every((q) => q.direction === "ja-ko")).toBe(true);
  });
});

// 各方向で問題文の重複を除くと、6語・選択肢の表記は5種類になる。
const cases = [
  { direction: "ko-ja", answer: "japanese", retained: sameJapanese },
  { direction: "ja-ko", answer: "korean", retained: sameKorean },
] as const;

describe.each(cases)("$direction", ({ direction, answer, retained }) => {
  const eligible = getEligibleWords(words, direction);

  it("問題文が重複する語をすべて除外し、訳だけが重複する語は残す", () => {
    const expected = [...unique, ...retained];
    expect(eligible).toHaveLength(expected.length);
    expect(eligible).toEqual(expect.arrayContaining(expected));
  });

  it("どの語が正解でも、正解を1件だけ含む重複のない五択になる", () => {
    for (const correct of eligible) {
      // 未出題を1語だけにして、ランダムな並び順に関係なく全候補を検証する。
      const used = new Set(eligible.map((item) => item.id));
      used.delete(correct.id);
      const question = createQuestion(eligible, used, direction);
      expect(question.correct.id).toBe(correct.id);
      expect(question.choices).toHaveLength(5);
      expect(question.choices.filter((item) => item.id === correct.id)).toHaveLength(1);
      const labels = question.choices.map((item) => item[answer].trim());
      expect(new Set(labels).size).toBe(5);
    }
  });

  it("使用済みIDを再出題せず、全問出題後はエラーになる", () => {
    const used = new Set<string>();
    for (let i = 0; i < eligible.length; i++) {
      const { correct } = createQuestion(eligible, used, direction);
      expect(used.has(correct.id)).toBe(false);
      used.add(correct.id);
    }
    expect(() => createQuestion(eligible, used, direction)).toThrow(/出題可能/);
  });

  it("候補が5語あっても、選択肢が4種類しかなければエラーになる", () => {
    const candidates = [...unique.slice(0, 3), ...retained];
    expect(() => createQuestion(candidates, new Set(), direction)).toThrow(/誤答候補/);
  });
});

describe("双方向混合", () => {
  const settings = { scope: "all", direction: "mixed" } as const;
  // 両方向で使える6語と、各方向でしか使えない2語ずつ。
  const common = [...words, word("시간", "時間", "時間"), word("가족", "家族", "家族")];
  const caution = Array.from({ length: 10 }, (_, i): Word => ({
    ...word(`주의${i}`, "注意", `注意${i}`), category: "caution",
  }));

  it("各方向5問ずつ、異なる10個の正解IDを割り当てる", () => {
    const quiz = createQuiz(common, settings);
    for (const { direction } of cases) {
      expect(quiz.filter((q) => q.direction === direction)).toHaveLength(5);
    }
    expect(new Set(quiz.map((q) => q.correct.id)).size).toBe(10);
  });

  it("全問で選択肢の表記が5種類あり、正答は1件だけになる", () => {
    for (const { direction, correct, choices } of createQuiz(common, settings)) {
      const answer = direction === "ko-ja" ? "japanese" : "korean";
      expect(choices).toHaveLength(5);
      expect(choices.filter((item) => item.id === correct.id)).toHaveLength(1);
      expect(new Set(choices.map((item) => item[answer].trim())).size).toBe(5);
    }
  });

  it("韓→日は同音異義語、日→韓は同訳語を候補から除外する", () => {
    for (const { direction, choices } of createQuiz(common, settings)) {
      const excluded = direction === "ko-ja" ? sameKorean : sameJapanese;
      for (const item of excluded) expect(choices).not.toContainEqual(item);
    }
  });

  it.each(["common", "caution"] as const)("%s の範囲を正解と誤答の両方に適用する", (scope) => {
    const quiz = createQuiz([...common, ...caution], { ...settings, scope });
    for (const { correct, choices } of quiz) {
      expect(correct.category).toBe(scope);
      expect(choices.every((item) => item.category === scope)).toBe(true);
    }
  });

  it("各方向に5語以上あっても合計で10個のIDがなければ開始しない", () => {
    expect(() => createQuiz(words, settings)).toThrow(/出題可能/);
  });

  it("片方の方向で選択肢が4種類しかない場合は開始しない", () => {
    const pool = [
      ...unique.slice(0, 3), ...sameKorean, ...sameJapanese,
      word("이상", "以上", "以上"), word("이상", "理想", "理想"),
      word("착수", "着手", "開始"),
    ];
    expect(() => createQuiz(pool, settings)).toThrow(/誤答候補/);
  });
});
