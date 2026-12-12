import type { Word } from "./types";

export type QuizScope = Word["category"] | "all";

export type QuizDirection = "ko-ja" | "ja-ko" | "mixed";

export interface QuizSettings {
  scope: QuizScope;
  direction: QuizDirection;
}
