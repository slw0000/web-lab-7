import { FetchError } from 'ofetch';
import { Subscription } from 'rxjs';
import { computed, onMounted, onScopeDispose, ref } from 'vue';
import { useUserStore } from '~/stores/user';
import type { IndexingJob } from '~/types/rag';

const baseURL = '/realtime/api';
const path = '/rag/index';

function isIndexingJob(value: unknown): value is IndexingJob {
    if (!value || typeof value !== 'object') return false;
    const job = value as Partial<IndexingJob>;
    return (
        typeof job.jobId === 'string' &&
        ['queued', 'running', 'completed', 'failed'].includes(job.status ?? '') &&
        (job.stage === null ||
            ['reading', 'embedding', 'saving', 'finalizing'].includes(job.stage ?? '')) &&
        Number.isSafeInteger(job.processed) &&
        Number.isSafeInteger(job.total) &&
        (job.error === null || typeof job.error === 'string')
    );
}

export function useRagIndex() {
    const nuxtApp = useNuxtApp();
    const key = 'rag-index:' + useUserStore().user?.id;
    const subscriptions = new Subscription();
    const controller = new AbortController();
    const options = { baseURL, signal: controller.signal };
    const ready = ref<boolean | null>(null);
    const job = ref<IndexingJob | null>(null);
    const activeId = ref<string | null>(null);
    const starting = ref(false);
    const clearing = ref(false);
    const error = ref('');
    const busy = computed(() => clearing.value || starting.value || activeId.value !== null);
    let timer: ReturnType<typeof setTimeout> | undefined;
    let checkNumber = 0;

    async function checkIndex() {
        const check = ++checkNumber;
        try {
            const state = await nuxtApp.$api<{ ready: boolean }>(path, options);
            if (check === checkNumber) ready.value = state.ready;
        } catch {
            if (check === checkNumber) ready.value = null;
        }
    }

    function scheduleRefresh() {
        clearTimeout(timer);
        if (activeId.value && !controller.signal.aborted) {
            timer = setTimeout(refresh, 10000);
        }
    }

    function update(snapshot: IndexingJob) {
        job.value = snapshot;
        error.value = '';
        if (snapshot.status === 'completed' || snapshot.status === 'failed') {
            activeId.value = null;
            sessionStorage.removeItem(key);
            void checkIndex();
        }
        scheduleRefresh();
    }

    async function refresh() {
        const id = activeId.value;
        if (!id) return;
        const previous = job.value;
        try {
            const current = await nuxtApp.$api<IndexingJob>(
                path + '/' + encodeURIComponent(id),
                options,
            );
            if (activeId.value === id && previous === job.value) update(current);
        } catch (reason) {
            if (activeId.value !== id || previous !== job.value || controller.signal.aborted)
                return;
            if (reason instanceof FetchError && reason.status === 404) {
                activeId.value = null;
                job.value = null;
                sessionStorage.removeItem(key);
                error.value = 'Задание больше не доступно. Проверьте состояние индекса.';
                void checkIndex();
            } else {
                error.value = 'Не удалось получить прогресс. Повторим запрос через 10 секунд.';
                scheduleRefresh();
            }
        }
    }

    async function clearIndex() {
        if (busy.value || !ready.value) return false;
        clearing.value = true;
        error.value = '';
        try {
            await nuxtApp.$api(path, { ...options, method: 'DELETE' });
            checkNumber++;
            ready.value = false;
            job.value = null;
            sessionStorage.removeItem(key);
            return true;
        } catch (reason) {
            error.value = reason instanceof Error ? reason.message : 'Не удалось удалить индекс';
            void checkIndex();
            return false;
        } finally {
            clearing.value = false;
        }
    }

    async function start(file: File | null) {
        if (busy.value) return;
        starting.value = true;
        error.value = '';
        job.value = null;
        try {
            const snapshot = await nuxtApp.$api<IndexingJob>(path, {
                ...options,
                method: 'POST',
                ...(file ? { body: file, headers: { 'Content-Type': 'application/json' } } : {}),
            });
            activeId.value = snapshot.jobId;
            sessionStorage.setItem(key, snapshot.jobId);
            update(snapshot);
            void refresh();
        } catch (reason) {
            if (reason instanceof FetchError && reason.status === 429) {
                error.value = 'Очередь заполнена. Попробуйте позже.';
            } else {
                error.value =
                    reason instanceof Error ? reason.message : 'Не удалось начать индексацию';
            }
        } finally {
            starting.value = false;
        }
    }

    onMounted(() => {
        activeId.value = sessionStorage.getItem(key);
        subscriptions.add(
            nuxtApp.$ragIndexUpdates$.subscribe((value: unknown) => {
                if (isIndexingJob(value) && value.jobId === activeId.value) update(value);
            }),
        );
        subscriptions.add(
            nuxtApp.$studentSocketReady$.subscribe(() => {
                void refresh();
                void checkIndex();
            }),
        );
        void checkIndex();
        void refresh();
    });

    onScopeDispose(() => {
        controller.abort();
        clearTimeout(timer);
        subscriptions.unsubscribe();
    });

    return { ready, job, starting, clearing, busy, error, start, clearIndex };
}
