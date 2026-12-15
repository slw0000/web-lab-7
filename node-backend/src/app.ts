import { setTimeout } from "node:timers/promises";
import { getEmbedding, rerank } from "./clients/llama.js";
import { cleanupThreadCollections } from "./clients/qdrant.js";
import express from "express";
import { createStudentEventsRouter } from "./routes/studentEvents.js";
import studentJournalRouter from "./routes/studentJournal.js";
import { createServer } from "node:http";
import { attachWebSocket } from "./websocket/server.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { createStudentImportsRouter } from "./routes/studentImports.js";
import { createRagRouter } from "./routes/rag.js";
import studentExportsRouter from "./routes/studentExport.js";

const app = express();
const port = 3001;

const server = createServer(app);
const { publishStudentEvent, publishImportUpdate, publishIndexUpdate } = attachWebSocket(server);

app.get("/realtime/api/health", (_req, res) => {
    res.json({ status: "ok" });
});

app.use("/internal", createStudentEventsRouter(publishStudentEvent));
app.use("/realtime/api", studentJournalRouter);
app.use("/realtime/api", createStudentImportsRouter(publishImportUpdate));
app.use("/realtime/api", studentExportsRouter);
app.use("/realtime/api/rag", createRagRouter(publishIndexUpdate));

app.use(errorHandler);

for (let attempt = 1; attempt <= 5; attempt++) {
    try {
        await cleanupThreadCollections();
        break;
    } catch (error) {
        if (attempt === 5) console.warn("Skipping index cleanup", error);
        else await setTimeout(1000);
    }
}

if (process.env.MODEL_RUNNER_URL) {
    try {
        await getEmbedding("проверка");
        await rerank("проверка", ["проверка"], 1);
    } catch (error) {
        console.warn("Model Runner warm-up failed", error);
    }
}

server.listen(port, "0.0.0.0", () => {
    console.log(`Node backend listening on port ${port}`);
});
