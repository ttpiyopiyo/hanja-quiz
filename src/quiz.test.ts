import { describe, expect, it } from "vitest";
import { createQuestion, getEligibleWords } from "./quiz";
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
