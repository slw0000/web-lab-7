import express from "express";
import { getJavaJson } from "../clients/javaApi.js";
import { HttpError } from "../errors/HttpError.js";

const router = express.Router();
const numTemplate = /^[1-9]\d*$/;

router.get("/student-journal", async (req, res) => {
    const authorization = req.get("Authorization");
    if (!authorization) throw new HttpError(401, "Authorization required");

    const query = new URLSearchParams();
    for (const name of ["before", "limit"]) {
        const value = req.query[name];
        if (value === undefined) continue;
        if (typeof value !== "string" || !numTemplate.test(value)) {
            throw new HttpError(400, "Invalid journal pagination");
        }
        query.set(name, value);
    }

    const entries = await getJavaJson(
        "internal/student-journal",
        authorization,
        query,
    );
    res.set("Cache-Control", "no-store").json(entries);
});

export default router;
