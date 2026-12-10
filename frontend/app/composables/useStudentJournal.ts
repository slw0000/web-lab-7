import { Subscription } from 'rxjs';
import { computed, onMounted, onScopeDispose, ref, shallowRef } from 'vue';
import type { StudentJournalEntry } from '~/types/studentRealtime';

const pageSize = 20;
const numTemplate = /^[1-9]\d*$/;

function nextCursor(page: StudentJournalEntry[]): string | null {
    if (page.length !== pageSize) return null;
    return page.at(-1)?.eventId ?? null;
}

function isJournalEntry(value: unknown): value is StudentJournalEntry {
    if (typeof value !== 'object' || value === null) return false;

    const entry = value as Partial<StudentJournalEntry>;
    return (
        typeof entry.eventId === 'string' &&
        numTemplate.test(entry.eventId) &&
        ['CREATED', 'UPDATED', 'DELETED'].includes(entry.action ?? '') &&
        typeof entry.studentId === 'string' &&
        typeof entry.actorId === 'string' &&
        typeof entry.occurredAt === 'string' &&
        (entry.actorUsername === null || typeof entry.actorUsername === 'string') &&
        (entry.studentIsuId === null || typeof entry.studentIsuId === 'string')
    );
}

export function useStudentJournal() {
    const nuxtApp = useNuxtApp();
    const entries = shallowRef<StudentJournalEntry[]>([]);
    const isLoading = ref(false);
    const error = ref('');
    const olderCursor = ref<string | null>(null);
    const hasMore = computed(() => olderCursor.value !== null);

    const subscriptions = new Subscription();
    const controller = new AbortController();

    let syncedHead: string | null = null;
    let refreshQueued = false;

    function mergeEntries(incoming: StudentJournalEntry[]) {
        const byId = new Map(entries.value.map((entry) => [entry.eventId, entry]));
        for (const entry of incoming) {
            byId.set(entry.eventId, entry);
        }

        entries.value = [...byId.values()].sort((a, b) => {
            if (a.eventId === b.eventId) return 0;
            return BigInt(a.eventId) > BigInt(b.eventId) ? -1 : 1;
        });
    }

    function getPage(before?: string) {
        return nuxtApp.$api<StudentJournalEntry[]>('/student-journal', {
            baseURL: '/realtime/api',
            query: { limit: pageSize, ...(before === undefined ? {} : { before }) },
            signal: controller.signal,
        });
    }

    async function run(load: () => Promise<void>) {
        if (isLoading.value || controller.signal.aborted) return;

        isLoading.value = true;
        error.value = '';

        try {
            await load();
        } catch (cause: unknown) {
            if (!controller.signal.aborted) {
                error.value =
                    cause instanceof Error ? cause.message : 'Не удалось загрузить журнал';
            }
        } finally {
            isLoading.value = false;
            if (refreshQueued && !controller.signal.aborted) {
                refreshQueued = false;
                void refresh();
            }
        }
    }

    async function refresh() {
        if (controller.signal.aborted) return;
        if (isLoading.value) {
            refreshQueued = true;
            return;
        }

        await run(async () => {
            const previousHead = syncedHead;
            const first = await getPage();
            if (controller.signal.aborted) return;

            mergeEntries(first);

            if (previousHead === null) {
                olderCursor.value = nextCursor(first);
            } else {
                let cursor = nextCursor(first);

                while (cursor !== null && BigInt(cursor) > BigInt(previousHead)) {
                    const page = await getPage(cursor);
                    if (controller.signal.aborted) return;

                    mergeEntries(page);
                    cursor = nextCursor(page);
                }
            }
            syncedHead = first[0]?.eventId ?? previousHead;
        });
    }

    function loadMore() {
        const before = olderCursor.value;
        if (before === null) return;

        return run(async () => {
            const page = await getPage(before);
            if (controller.signal.aborted) return;

            mergeEntries(page);
            olderCursor.value = nextCursor(page);
        });
    }

    onMounted(() => {
        subscriptions.add(
            nuxtApp.$studentEvents$.subscribe((event) => {
                if (isJournalEntry(event)) mergeEntries([event]);
            }),
        );
        subscriptions.add(
            nuxtApp.$studentSocketReady$.subscribe(() => {
                void refresh();
            }),
        );

        void refresh();
    });

    onUnmounted(() => {
        subscriptions.unsubscribe();
        controller.abort();
    });

    return { entries, isLoading, error, hasMore, loadMore, refresh };
}
