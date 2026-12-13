export type TelegramMessage = {
    id: number;
    author: string | null;
    authorId: string | null;
    date: string;
    replyToId: number | null;
    text: string;
};

export type TelegramThread = {
    rootId: number;
    text: string;
    sources: TelegramMessage[];
};

export type TelegramSearchResult = TelegramThread & {
    score: number;
};
