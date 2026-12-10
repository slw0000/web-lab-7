import express from "express";
import { HttpError } from "../errors/HttpError.js";
import { parseStudentEvent } from "../validation/studentEvents.js";
import type { StudentEvent } from "../types/StudentEvent.js";

export function createStudentEventsRouter(
    publish: (event: StudentEvent) => void,
) {
    const router = express.Router();

    router.post(
        "/student-events",
        express.json({ limit: "4kb" }),
        (req, res) => {
            const event = parseStudentEvent(req.body);
            if (!event) throw new HttpError(400, "Invalid student event");

            publish(event);
            return res.status(204).end();
        },
    );

    return router;
}
