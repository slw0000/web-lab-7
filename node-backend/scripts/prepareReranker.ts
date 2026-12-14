import { open } from "node:fs/promises";

const template = `<|im_start|>system
Judge relevance. Answer only "yes" or "no".<|im_end|>
<|im_start|>user
<Instruct>: For a product name, price or buy request, find sellers offering it. Reject buyers, questions and sold items. If asked who wants to buy, find buyers instead.
<Query>: {query}
<Document>: {document}<|im_end|>
<|im_start|>assistant
<think>

</think>

`;

// models.sh проверяет SHA-256 исходной GGUF-сборки до изменения метаданных.
const file = await open(process.argv[2], "r+");
try {
    const header = Buffer.alloc(4096);
    await file.read(header, 0, header.length, 0);
    const key = "tokenizer.chat_template.rerank";
    const offset = header.indexOf(key);
    const typeOffset = offset + key.length;
    if (offset < 0 || header.readUInt32LE(typeOffset) !== 8) {
        throw new Error("Missing GGUF rerank template");
    }

    // GGUF хранит длину строки в байтах. Сохраняем её и смещения всех тензоров.
    const length = Number(header.readBigUInt64LE(typeOffset + 4));
    const padding = length - Buffer.byteLength(template);
    if (padding < 0 || length > header.length - typeOffset - 12) {
        throw new Error("Unexpected GGUF template length");
    }
    const prompt = template.replace("\n<Query>", " ".repeat(padding) + "\n<Query>");
    await file.write(prompt, typeOffset + 12, "utf8");
} finally {
    await file.close();
}
