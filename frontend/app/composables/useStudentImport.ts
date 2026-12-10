import { FetchError } from 'ofetch';
import { Subscription } from 'rxjs';
import { onMounted, onScopeDispose, ref } from 'vue';
import { useUserStore } from '~/stores/user';
import type { StudentImportJob } from '~/types/studentRealtime';

const path = '/student-imports';

export function useStudentImport() {
    const nuxtApp = useNuxtApp();
    const userStore = useUserStore();
    const job = ref<StudentImportJob | null>(null);
    const isBusy = ref(false);
    const error = ref('');

    const subscriptions = new Subscription();
    const controller = new AbortController();
    const options = { baseURL: '/realtime/api', signal: controller.signal };

    let jobId: string | null = null;
    let storageKey: string | null = null;
    let refreshQueued = false;

    function setJob(next: StudentImportJob | null) {
        job.value = next;
        jobId = next?.jobId ?? null;

        if (storageKey === null) return;
        if (jobId === null) {
            sessionStorage.removeItem(storageKey);
        } else {
            sessionStorage.setItem(storageKey, jobId);
        }
    }

    async function run(request: () => Promise<StudentImportJob>) {
        if (isBusy.value || controller.signal.aborted) return;

        isBusy.value = true;
        error.value = '';

        try {
            const next = await request();
            if (!controller.signal.aborted) setJob(next);
        } catch (cause: unknown) {
            if (controller.signal.aborted) return;
            error.value = cause instanceof Error ? cause.message : 'Ошибка импорта';
            if (cause instanceof FetchError && cause.status === 409) {
                refreshQueued = true;
            }
        } finally {
            isBusy.value = false;
            if (refreshQueued && !controller.signal.aborted) {
                refreshQueued = false;
                void refresh();
            }
        }
    }

    async function refresh() {
        const id = jobId;
        if (id === null || controller.signal.aborted) return;
        if (isBusy.value) {
            refreshQueued = true;
            return;
        }

        await run(async () => {
            try {
                return await nuxtApp.$api<StudentImportJob>(`${path}/${id}`, options);
            } catch (cause: unknown) {
                if (
                    !controller.signal.aborted &&
                    cause instanceof FetchError &&
                    cause.status === 404
                ) {
                    setJob(null);
                }
                throw cause;
            }
        });
    }

    function upload(file: File) {
        return run(() =>
            nuxtApp.$api<StudentImportJob>(path, {
                ...options,
                method: 'POST',
                headers: { 'Content-Type': 'text/csv' },
                body: file,
            }),
        );
    }

    function skipLine() {
        const current = job.value;
        const line = current?.currentErrors[0]?.line;
        if (current?.status !== 'awaiting_decision' || line === undefined) return;

        return run(() =>
            nuxtApp.$api<StudentImportJob>(`${path}/${current.jobId}/skip/${line}`, {
                ...options,
                method: 'POST',
            }),
        );
    }

    function cancel() {
        const current = job.value;
        if (current?.status !== 'awaiting_decision') return;

        return run(() =>
            nuxtApp.$api<StudentImportJob>(`${path}/${current.jobId}/cancel`, {
                ...options,
                method: 'POST',
            }),
        );
    }

    onMounted(() => {
        const adminId = userStore.user?.id;
        if (!userStore.isAdmin || adminId === undefined) return;

        storageKey = `student-import:${adminId}`;
        jobId = sessionStorage.getItem(storageKey);

        subscriptions.add(
            nuxtApp.$studentImportUpdates$.subscribe((updatedId) => {
                if (updatedId === jobId) void refresh();
            }),
        );
        subscriptions.add(
            nuxtApp.$studentSocketReady$.subscribe(() => {
                void refresh();
            }),
        );

        void refresh();
    });

    onScopeDispose(() => {
        subscriptions.unsubscribe();
        controller.abort();
    });

    return { job, isBusy, error, upload, skipLine, cancel };
}
