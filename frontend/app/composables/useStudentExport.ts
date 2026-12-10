import { onScopeDispose, ref } from 'vue';

export function useStudentExport() {
    const { $api } = useNuxtApp();
    const isDownloading = ref(false);
    const error = ref('');
    const controller = new AbortController();

    async function download() {
        if (isDownloading.value || controller.signal.aborted) return;

        isDownloading.value = true;
        error.value = '';

        try {
            const file = await $api<Blob, 'blob'>('/student-exports', {
                baseURL: '/realtime/api',
                responseType: 'blob',
                signal: controller.signal,
            });
            if (controller.signal.aborted) return;

            const url = URL.createObjectURL(file);
            const link = document.createElement('a');
            link.href = url;
            link.download = 'students.csv';
            document.body.append(link);
            link.click();
            link.remove();
            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch (cause: unknown) {
            if (!controller.signal.aborted) {
                error.value = cause instanceof Error ? cause.message : 'Не удалось скачать CSV';
            }
        } finally {
            isDownloading.value = false;
        }
    }

    onScopeDispose(() => controller.abort());

    return { isDownloading, error, download };
}
