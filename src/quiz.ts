import type { Word } from './types';
import type { QuizDirection, QuizSettings } from "./quiz-settings";

export const TOTAL_QUESTIONS = 10;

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
direction: ActiveDirection;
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
        throw new Error("出題可能な単語が残っていません。");
    }

    // 正解となる単語を選択
    return buildQuestion(shuffled(unseen)[0], eligible, direction);
}

// 復習でも誤答は出題範囲内の通常語彙から選ぶ。
function buildQuestion(correct: Word, eligible: Word[], direction: ActiveDirection): QuizQuestion {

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
        direction,
        correct,
        choices: shuffled([correct, ...wrongChoices])
    };
}

// 開始前に全問を生成し、途中で候補が足りなくなるのを防ぐ。
export function createQuiz(
    words: Word[],
    settings: QuizSettings,
    reviewTargets?: ReadonlyArray<{ wordId: string; direction: ActiveDirection }>
): QuizQuestion[] {
    const { scope, direction } = settings;
    const questions: QuizQuestion[] = [];

    function candidatesFor(mode: ActiveDirection): Word[] {
        return getEligibleWords(words, mode).filter(
            (word) => scope === "all" || word.category === scope
        );
    }

    // 未指定なら通常学習。空配列は復習対象が0件の状態。
    if (reviewTargets !== undefined) {
        const modes: ActiveDirection[] = direction === "mixed" ? ["ko-ja", "ja-ko"] : [direction];
        const candidates = modes.flatMap((mode) => {
            const pool = candidatesFor(mode);
            const ids = new Set(reviewTargets.filter((r) => r.direction === mode).map((r) => r.wordId));
            return pool.filter((word) => ids.has(word.id)).map((word) => ({ word, mode, pool }));
        });
        const used = new Set<string>();
        for (const { word, mode, pool } of shuffled(candidates)) {
            if (used.has(word.id)) continue;
            questions.push(buildQuestion(word, pool, mode));
            used.add(word.id);
            if (questions.length === TOTAL_QUESTIONS) break;
        }
        return questions;
    }

    function addQuestions(mode: ActiveDirection, pool: Word[], count: number, reserved: string[] = []) {
        const excluded = new Set([...reserved, ...questions.map((q) => q.correct.id)]);
        for (let i = 0; i < count; i++) {
            const question = createQuestion(pool, excluded, mode);
            questions.push(question);
            excluded.add(question.correct.id);
        }
    }

    if (direction !== "mixed") {
        addQuestions(direction, candidatesFor(direction), TOTAL_QUESTIONS);
        return questions;
    }

    const half = TOTAL_QUESTIONS / 2;
    const korean = candidatesFor("ko-ja");
    const japanese = candidatesFor("ja-ko");
    const koreanIds = new Set(korean.map((word) => word.id));
    const japaneseIds = [...new Set(japanese.map((word) => word.id))];
    const shared = japaneseIds.filter((id) => koreanIds.has(id));

    // 日→韓専用の語だけで足りない分を、共通のIDから予約する。
    const japaneseOnly = japaneseIds.length - shared.length;
    const reserved = shuffled(shared).slice(0, Math.max(0, half - japaneseOnly));
    addQuestions("ko-ja", korean, half, reserved);
    addQuestions("ja-ko", japanese, half);
    return shuffled(questions);
}
