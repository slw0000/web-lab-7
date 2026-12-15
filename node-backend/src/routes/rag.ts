import express, { type RequestHandler } from "express";
import { getJavaAdminId, getJavaUser } from "../clients/javaApi.js";
import { clearIndex, getActiveIndex } from "../clients/qdrant.js";
import { HttpError } from "../errors/HttpError.js";
import {
    checkIndexCapacity,
    enqueueIndexing,
    getIndexJob,
    hasIndexingJobs,
} from "../queue/indexingQueue.js";
import { answerQuestion } from "../services/answer.js";
import { readQuestion } from "../validation/rag.js";
import type { IndexingSource, PublishIndexUpdate } from "../types/Indexing.js";

const readJson = express.raw({
    type: "application/json",
    limit: "100mb",
    inflate: false,
});
let receiving = 0;
let clearing = false;

const readSource: RequestHandler = (req, res, next) => {
    if (clearing) throw new HttpError(409, "Идёт удаление индекса");
    const hasBody =
        req.headers["transfer-encoding"] !== undefined ||
        Number(req.headers["content-length"] ?? 0) > 0;
    if (!hasBody && !req.get("Content-Type")) {
        checkIndexCapacity(receiving);
        next();
        return;
    }
    if (!hasBody) throw new HttpError(400, "Пустой файл Telegram");
    if (!req.is("application/json"))
        throw new HttpError(415, "Expected application/json");

    checkIndexCapacity(receiving);
    receiving++;
    readJson(req, res, (error) => {
        receiving--;
        next(error);
    });
};

export function createRagRouter(publish: PublishIndexUpdate) {
    const router = express.Router();

    router.use("/index", async (req, res, next) => {
        res.set("Cache-Control", "no-store");
        const authorization = req.get("Authorization");
        if (!authorization) throw new HttpError(401, "Authorization required");
        res.locals.ownerId = await getJavaAdminId(authorization);
        next();
    });

    router.post("/index", readSource, (req, res) => {
        let source: IndexingSource = { type: "default" };
        if (req.get("Content-Type")) {
            if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
                throw new HttpError(400, "Пустой файл Telegram");
            }
            source = { type: "upload", data: req.body };
        }

        const job = enqueueIndexing(res.locals.ownerId, source, publish);
        res.status(202).json(job);
    });

    router.delete("/index", async (_req, res) => {
        if (clearing || receiving > 0 || hasIndexingJobs()) {
            throw new HttpError(
                409,
                "Дождитесь завершения индексации или удаления",
            );
        }
        clearing = true;
        try {
            await clearIndex();
            res.sendStatus(204);
        } finally {
            clearing = false;
        }
    });

    router.get("/index", async (_req, res) => {
        const active = await getActiveIndex();
        res.json({ ready: active !== null });
    });

    router.get("/index/:jobId", (req, res) => {
        res.json(getIndexJob(req.params.jobId, res.locals.ownerId));
    });

    router.post("/ask", express.json(), async (req, res) => {
        res.set("Cache-Control", "no-store");
        const authorization = req.get("Authorization");
        if (!authorization) throw new HttpError(401, "Authorization required");
        await getJavaUser(authorization);

        if (!req.is("application/json"))
            throw new HttpError(415, "Expected application/json");
        const question = readQuestion(req.body);
        const controller = new AbortController();
        const onClose = () => controller.abort();
        if (res.destroyed) return;
        res.once("close", onClose);
        try {
            const answer = await answerQuestion(question, controller.signal);
            if (!res.destroyed) res.json(answer);
        } catch (error) {
            if (!controller.signal.aborted) throw error;
        } finally {
            res.off("close", onClose);
        }
    });

    return router;
}
