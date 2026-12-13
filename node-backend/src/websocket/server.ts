import type { Server } from "node:http";
import { WebSocket, WebSocketServer } from "ws";
import type { IndexingJob } from "../types/Indexing.js";
import type { StudentImportSnapshot } from "../services/studentImport.js";
import type { StudentEvent } from "../types/StudentEvent.js";
import { getAdminSession, type AdminSocketSession } from "./auth.js";
import { heartbeat } from "./heartbeat.js";

export function attachWebSocket(server: Server) {
    const allowedOrigin =
        process.env.WS_ALLOWED_ORIGIN ?? "http://localhost:2000";

    const subscribers = new Map<WebSocket, AdminSocketSession>();
    const wss = new WebSocketServer({
        server,
        path: "/ws",
        maxPayload: 4096,
    });

    wss.on("connection", (socket, req) => {
        socket.on("error", (error) => {
            console.warn("WebSocket error", error.message);
        });

        if (req.headers.origin !== allowedOrigin) {
            socket.close(1008, "Origin not allowed");
            return;
        }

        handleConnection(socket, subscribers);
    });

    heartbeat(wss);

    function send(message: string, adminId?: number): void {
        const now = Date.now();

        for (const [socket, session] of subscribers) {
            if (
                socket.readyState === WebSocket.OPEN &&
                session.expiresAt > now &&
                (adminId === undefined || session.adminId === adminId)
            ) {
                socket.send(message);
            }
        }
    }

    return {
        publishStudentEvent(event: StudentEvent): void {
            send(JSON.stringify({ type: "student.changed", event }));
        },

        publishIndexUpdate(adminId: number, job: IndexingJob): void {
            send(JSON.stringify({ type: "rag-index.updated", job }), adminId);
        },

        publishImportUpdate(adminId: number, job: StudentImportSnapshot): void {
            if (
                job.status !== "awaiting_decision" ||
                job.currentErrors.length === 0
            ) {
                return;
            }

            send(
                JSON.stringify({ type: "student-import.updated", job }),
                adminId,
            );
        },
    };
}

function handleConnection(
    socket: WebSocket,
    subscribers: Map<WebSocket, AdminSocketSession>,
): void {
    const authTimer = setTimeout(() => {
        socket.close(1008, "Authentication timeout");
    }, 5000);

    let expiryTimer: ReturnType<typeof setTimeout> | undefined;

    socket.once("close", () => {
        subscribers.delete(socket);
        clearTimeout(authTimer);
        if (expiryTimer !== undefined) clearTimeout(expiryTimer);
    });

    socket.once("message", async (data, isBinary) => {
        try {
            const session = isBinary
                ? null
                : await getAdminSession(data.toString());

            if (socket.readyState !== WebSocket.OPEN) return;

            clearTimeout(authTimer);

            if (session === null || session.expiresAt <= Date.now()) {
                socket.close(1008, "Admin access required");
                return;
            }

            expiryTimer = setTimeout(() => {
                socket.close(1008, "Token expired");
            }, session.expiresAt - Date.now());

            socket.send(JSON.stringify({ type: "auth.ok" }));
            subscribers.set(socket, session);
        } catch {
            if (socket.readyState === WebSocket.OPEN) {
                socket.close(1011, "Authentication service unavailable");
            }
        }
    });
}
