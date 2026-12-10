import type { ErrorRequestHandler } from "express";
import { HttpError } from "../errors/HttpError.js";

export const errorHandler: ErrorRequestHandler = (
    error: unknown,
    _req,
    res,
    next,
) => {
    if (res.headersSent) {
        next(error);
        return;
    }

    if (error instanceof HttpError) {
        if (error.status >= 500) console.error(error);
        res.status(error.status).json({ message: error.message });
        return;
    }

    if (typeof error === "object" && error !== null && "status" in error) {
        const status = error.status;
        if (
            typeof status === "number" &&
            Number.isInteger(status) &&
            status >= 400 &&
            status < 500
        ) {
            const message =
                status === 413
                    ? "Request body is too large"
                    : "Invalid request";
            res.status(status).json({ message });
            return;
        }
    }

    console.error(error);
    res.status(500).json({ message: "Internal server error" });
};
