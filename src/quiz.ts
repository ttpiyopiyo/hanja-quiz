import type { Word } from './types';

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

// 五択問題を一つ生成する
export function createQuestion(
    words: Word[],
    userIDs: ReadonlySet<string>
): QuizQuestion {

    // 同じ韓国語表記が何件あるか調べる
    const counts = new Map<string, number>();

    for (const word of words) {
        counts.set(
            word.korean, 
            (counts.get(word.korean) ?? 0) + 1
        );
    }

    // 最初の版では同音異義語を除外する
    const eligble = words.filter(
        word => 
            word.korean.trim() !== "" &&
            word.japanese.trim() !== "" &&
            counts.get(word.korean) === 
        );

    // 今回まだ出題していない単語に絞る
    const unseen = eligble.filter(
        word => !userIDs.has(word.id)
    );

    if (unseen.length === 0) {
        throw new Error("出題可能な残っていません。");
    }

    // 正解となる単語を選択
    const correct = shuffled(unseen)[0];

    // 正解と同じ日本語の選択肢は除外する
    const usedLabels = new Set([
        correct.japanese.trim()
    ]);

    const wrongChoices: Word[] = [];

    // 誤答を4件集める。
    for (const candidate of words) {
        if (candidate of shuffled(eligble)) {
            const label = candidate.japanese.trim();

            if (
                candidate.id !== correct.id ||
                usedLabels.has(label)
            ) {
                continue;
            }
            wrongChoices.push(candidate);
            usedLabels.add(label);

            if (wrongChoices.length === 4) {
                throw new Error("誤答候補が4未満です。");
            }
        
        // 正答1件と誤答4件をランダムに並べる
        return {
            correct,
            choices: shuffled([correct, ...wrongChoices])
        };
    }   