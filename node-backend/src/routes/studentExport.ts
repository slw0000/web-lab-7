import { once } from "node:events";
import { pipeline } from "node:stream/promises";
import { stringify } from "csv-stringify";
import express from "express";
import { getStudentExportPage } from "../clients/javaApi.js";
import { studentCsvColumns, toStudentCsvRow } from "../csv/studentExport.js";
import { HttpError } from "../errors/HttpError.js";

const router = express.Router();

type CsvWriter = ReturnType<typeof stringify>;
type ExportPage = Awaited<ReturnType<typeof getStudentExportPage>>;

async function writeRow(
    csv: CsvWriter,
    row: string[],
    signal: AbortSignal,
): Promise<void> {
    if (!csv.write(row)) {
        await once(csv, "drain", { signal });
    }
}

async function writeRows(
    csv: CsvWriter,
    firstPage: ExportPage,
    authorization: string,
    signal: AbortSignal,
): Promise<void> {
    await writeRow(csv, studentCsvColumns, signal);

    let page = firstPage;
    while (true) {
        for (const student of page.students) {
            await writeRow(csv, toStudentCsvRow(student), signal);
        }

        if (page.nextAfter === null) break;

        page = await getStudentExportPage(
            page.nextAfter,
            authorization,
            signal,
        );
    }

    csv.end();
}

router.get("/student-exports", async (req, res) => {
    const authorization = req.get("Authorization");
    if (!authorization) {
        throw new HttpError(401, "Authorization required");
    }

    const firstPage = await getStudentExportPage("0", authorization);
    if (res.destroyed) return;

    res.set({
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="students.csv"',
        "Cache-Control": "no-store",
        "X-Accel-Buffering": "no",
    });

    const csv = stringify({
        record_delimiter: "\r\n",
        quoted_match: /[\r\n]/,
    });

    const controller = new AbortController();
    const onClose = () => controller.abort();
    res.once("close", onClose);

    try {
        await Promise.all([
            pipeline(csv, res),
            writeRows(csv, firstPage, authorization, controller.signal),
        ]);
    } catch (error) {
        controller.abort();
        csv.destroy();
        console.warn("Student CSV download ended early", error);
    } finally {
        res.off("close", onClose);
    }
});

export default router;
