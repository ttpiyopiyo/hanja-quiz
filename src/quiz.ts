import type { Word } from './types';
import type { QuizDirection } from "./quiz-settings";

export type ActiveDirection = Exclude<QuizDirection, "mixed">;

// 問題の生成と画面表示で同じ言語を使う
export const directions = {
    "ko-ja": { prompt: "korean", answer: "japanese", label: "韓国語→日本語" },
    "ja-ko": { prompt: "japanese", answer: "korean", label: "日本語→韓国語" },
} as const satisfies Record<ActiveDirection, {
    prompt: "korean" | "japanese";
    answer: "korean" | "japanese";
    label: string;
}>;

export interface QuizQuestion {
correct: Word;
choices: Word[];
}

// 配列の順番をランダムに並べ替える
function shuffled<T>(items: T[]): T[] {
const result = [...items];

for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));

    [result[i], result[j]] = [result[j], result[i]];
}

return result;
}

// 出題範囲を絞る前に、問題文が重複する単語を全体から除外する
export function getEligibleWords(words: Word[], direction: ActiveDirection): Word[] {
    const { prompt } = directions[direction];
    const counts = new Map<string, number>();

    for (const word of words) {
        const text = word[prompt].trim();
        counts.set(text, (counts.get(text) ?? 0) + 1);
    }

    return words.filter(
        (word) => 
            word.korean.trim() !== "" &&
            word.japanese.trim() !== "" &&
            counts.get(word[prompt].trim()) === 1
        );

}

// 選択した範囲の単語から五択問題を一つ生成する
export function createQuestion(
    eligible: Word[],
    userIDs: ReadonlySet<string>,
    direction: ActiveDirection
): QuizQuestion {
    // 今回まだ出題していない単語に絞る
    const unseen = eligible.filter(
        (word) => !userIDs.has(word.id)
    );

    if (unseen.length === 0) {
        throw new Error("出題可能な残っていません。");
    }

    // 正解となる単語を選択
    const correct = shuffled(unseen)[0];

    // 選択肢に表示する言語で重複を判定する
    const { answer } = directions[direction];
    const usedLabels = new Set<string>([
        correct[answer].trim()
    ]);

    const wrongChoices: Word[] = [];

    // 誤答を4件集める。
    for (const candidate of shuffled(eligible)) {
        const label = candidate[answer].trim();

        if (
            candidate.id === correct.id ||
            usedLabels.has(label)
        ) {
            continue;
        }
        wrongChoices.push(candidate);
        usedLabels.add(label);

        if (wrongChoices.length === 4) {
            break;
        }
    }

    if (wrongChoices.length < 4) {
        throw new Error("誤答候補が4未満です。");
    }
        
        // 正答1件と誤答4件をランダムに並べる
        return {
            correct,
            choices: shuffled([correct, ...wrongChoices])
        };
    }
