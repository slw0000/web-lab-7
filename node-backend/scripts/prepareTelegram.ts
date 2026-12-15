import { readFile, rename, rm, writeFile } from "node:fs/promises";
import { prepareTelegramThreads } from "../src/services/telegram.ts";

const input = new URL("../../data/result.json", import.meta.url);
const output = new URL("../../data/telegram-threads.json", import.meta.url);
const temporaryFile = new URL(`./telegram-threads.${process.pid}.tmp`, output);
const json: unknown = JSON.parse(await readFile(input, "utf8"));
const threads = prepareTelegramThreads(json);

try {
    await writeFile(temporaryFile, JSON.stringify(threads, null, 2) + "\n", {
        mode: 0o600,
    });
    await rename(temporaryFile, output);
} finally {
    await rm(temporaryFile, { force: true });
}

const messageCount = threads.reduce(
    (count, thread) => count + thread.sources.length,
    0,
);
console.log(
    `data/telegram-threads.json: ${threads.length} фрагментов, ${messageCount} сообщений`,
);
