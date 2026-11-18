import Papa from "papaparse";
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

export async function loadWords(): Promise<Word[]> {
    const url =
        import.meta.env.BASE_URL + "topik3_hanja_all.csv";
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`Failed to fetch CSV file: ${response.statusText}`);
    }

    const csvText = await response.text();

    const result = Papa.parse<CsvRow>(csvText, {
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

    if (!requiredHeaders.every(
        (name) => result.meta.fields?.includes(name)
    )) {
        throw new Error("CSV file is missing required headers");
    }

    const words: Word[] = result.data.map((row) => {
        if (row.分類 !== "①" && row.分類 !== "②") {
            throw new Error("不明な分類があります。");
        }

        return {
            id: `${row.韓国語}_${row.漢字表記}`,
            category: row.分類 === "①" ? "common" : "caution",
            subcategory: row.分類の詳細,
            field: row.分野,
            korean: row.韓国語,
            hanja: row.漢字表記,
            japanese: row.日本語の意味,
            note: row.注意点・用例,
            level: row.学習範囲の目安,
        };
    });

    return words;
}