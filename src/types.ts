export interface Word {
    id : string;
    category : "common" | "caution";
    subcategory : string;
    field: string;
    korean: string;
    hanja: string;
    japanese: string;
    note: string;
    level: string;
}