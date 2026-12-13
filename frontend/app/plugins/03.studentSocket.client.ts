import { Subject } from 'rxjs';
import { watch } from 'vue';
import { useUserStore } from '~/stores/user';
import type { User } from '~/types/auth';

export default defineNuxtPlugin((nuxtApp) => {
    const userStore = useUserStore();
    const events = new Subject<unknown>();
    const importUpdates = new Subject<string>();
    const indexUpdates = new Subject<unknown>();
    const ready = new Subject<void>();

    const url = new URL('/ws', window.location.href);
    url.protocol = 'ws:';

    watch(
        () => (userStore.isAdmin ? userStore.accessToken : null),
        (token, _previousToken, onCleanup) => {
            if (!token) return;

            let socket: WebSocket | undefined;
            let retryTimer: ReturnType<typeof setTimeout> | undefined;
            let stopped = false;

            function connect(): void {
                const connection = new WebSocket(url);
                socket = connection;

                connection.onopen = () => {
                    if (stopped) return;
                    connection.send(JSON.stringify({ type: 'auth', token }));
                };

                connection.onmessage = ({ data }) => {
                    if (stopped || typeof data !== 'string') return;

                    let message: unknown;
                    try {
                        message = JSON.parse(data);
                    } catch {
                        return;
                    }

                    if (typeof message !== 'object' || message === null || !('type' in message)) {
                        return;
                    }

                    if (message.type === 'auth.ok') {
                        ready.next();
                    } else if (message.type === 'student.changed' && 'event' in message) {
                        events.next(message.event);
                    } else if (message.type === 'rag-index.updated' && 'job' in message) {
                        indexUpdates.next(message.job);
                    } else if (message.type === 'student-import.updated' && 'job' in message) {
                        const job = message.job;
                        if (
                            typeof job === 'object' &&
                            job !== null &&
                            'jobId' in job &&
                            typeof job.jobId === 'string'
                        ) {
                            importUpdates.next(job.jobId);
                        }
                    }
                };

                connection.onclose = async ({ code, reason }) => {
                    if (stopped) return;

                    if (code === 1008) {
                        if (reason === 'Token expired' || reason === 'Admin access required') {
                            try {
                                const user = await nuxtApp.$api<User>('/auth/me');
                                if (!stopped) userStore.setUser(user);
                            } catch (error) {
                                console.warn('Не удалось восстановить доступ к WebSocket', error);
                            }
                        }
                        return;
                    }

                    retryTimer = setTimeout(connect, 3000);
                };
            }

            onCleanup(() => {
                stopped = true;
                clearTimeout(retryTimer);
                socket?.close(1000, 'Session changed');
            });

            connect();
        },
        { immediate: true },
    );

    return {
        provide: {
            studentEvents$: events.asObservable(),
            studentSocketReady$: ready.asObservable(),
            ragIndexUpdates$: indexUpdates.asObservable(),
            studentImportUpdates$: importUpdates.asObservable(),
        },
    };
});
