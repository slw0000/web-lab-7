export function parseAuthToken(message: string): string | null {
    let payload: unknown;

    try {
        payload = JSON.parse(message);
    } catch {
        return null;
    }

    if (
        typeof payload !== "object" ||
        payload === null ||
        !("type" in payload) ||
        payload.type !== "auth" ||
        !("token" in payload) ||
        typeof payload.token !== "string" ||
        payload.token.length === 0
    ) {
        return null;
    }

    return payload.token;
}
