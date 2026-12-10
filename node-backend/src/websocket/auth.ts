import { jwtDecode } from "jwt-decode";
import { getJavaAdminId } from "../clients/javaApi.js";
import { HttpError } from "../errors/HttpError.js";
import { parseAuthToken } from "../validation/wsAuth.js";

export interface AdminSocketSession {
    adminId: number;
    expiresAt: number;
}

export async function getAdminSession(
    message: string,
): Promise<AdminSocketSession | null> {
    const token = parseAuthToken(message);
    if (token === null) return null;

    let adminId: number;
    try {
        adminId = await getJavaAdminId(`Bearer ${token}`);
    } catch (error) {
        if (
            error instanceof HttpError &&
            [401, 403, 404].includes(error.status)
        ) {
            return null;
        }
        throw error;
    }

    try {
        const { exp } = jwtDecode(token);
        if (typeof exp !== "number" || !Number.isFinite(exp)) return null;

        return { adminId, expiresAt: exp * 1000 };
    } catch {
        return null;
    }
}
