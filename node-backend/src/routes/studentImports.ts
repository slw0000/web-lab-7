import express, { type Request } from "express";
import { getJavaAdminId } from "../clients/javaApi.js";
import { maxCsvBytes } from "../csv/parseStudents.js";
import { HttpError } from "../errors/HttpError.js";
import {
    cancelImport,
    getImport,
    skipImportRow,
    startImport,
    type StudentImportSnapshot,
} from "../services/studentImport.js";

const path = "/student-imports";

async function requireAdmin(req: Request) {
    const authorization = req.get("Authorization");
    if (!authorization) {
        throw new HttpError(401, "Authorization required");
    }

    const ownerId = await getJavaAdminId(authorization);
    return { ownerId, authorization };
}

export function createStudentImportsRouter(
    publishImportUpdate: (adminId: number, job: StudentImportSnapshot) => void,
) {
    const router = express.Router();

    router.use(path, (_req, res, next) => {
        res.set("Cache-Control", "no-store");
        next();
    });

    router.post(
        path,
        express.raw({ type: "text/csv", limit: maxCsvBytes }),
        async (req, res) => {
            const { ownerId, authorization } = await requireAdmin(req);

            if (!req.is("text/csv")) {
                throw new HttpError(415, "Expected text/csv");
            }
            if (!Buffer.isBuffer(req.body)) {
                throw new HttpError(400, "CSV body is required");
            }

            const job = await startImport(req.body, ownerId, authorization);
            publishImportUpdate(ownerId, job);
            res.status(201).json(job);
        },
    );

    router.get(`${path}/:jobId`, async (req, res) => {
        const { ownerId } = await requireAdmin(req);
        res.json(getImport(req.params.jobId, ownerId));
    });

    router.post(`${path}/:jobId/skip/:line`, async (req, res) => {
        const { ownerId, authorization } = await requireAdmin(req);
        const job = await skipImportRow(
            req.params.jobId,
            ownerId,
            req.params.line,
            authorization,
        );

        publishImportUpdate(ownerId, job);
        res.json(job);
    });

    router.post(`${path}/:jobId/cancel`, async (req, res) => {
        const { ownerId } = await requireAdmin(req);
        res.json(cancelImport(req.params.jobId, ownerId));
    });

    return router;
}
