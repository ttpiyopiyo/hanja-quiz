import type { Word } from './types';

interface CsvRow {
    "分類": string;
    "分類の詳細": string;
    "分野": string;
    "韓国語": string;
    "漢字表記": string;
    "日本語の意味": string;
    "注意点・用例": string;
    "学習範囲の目安": string;
}

export async function loadWords() : Promise<Word[]> {
    const url =
        import.meta.env.BASE_URL + "topik3_hanja_all.csv";
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`Failed to fetch CSV file: ${response.statusText}`);
    }

    const csvText = await response.text();

    const result: Papa.parse<CsvRow>(csvText, {
        header: true,
        skipEmptyLines: true,
    });

    if (result.errors.length > 0) {
        console.error(result.errors);
        throw new Error("Failed to parse CSV file");
    }

  const requiredHeaders = [
    "分類", "分類の詳細", "分野", "韓国語",
    "漢字表記", "日本語の意味",
    "注意点・用例", "学習範囲の目安",
  ];