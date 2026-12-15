<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRagIndex } from '~/composables/useRagIndex';
import type { IndexingStage } from '~/types/rag';

const emit = defineEmits<{ cleared: [] }>();
const { ready, job, starting, clearing, busy, error, start, clearIndex } = useRagIndex();
const custom = ref(false);
const file = ref<File | null>(null);
const fileError = ref('');
const stages: Record<IndexingStage, string> = {
    reading: 'Чтение переписки',
    embedding: 'Вычисление эмбеддингов',
    saving: 'Запись в Qdrant',
    finalizing: 'Публикация индекса',
};

const progress = computed(() => {
    if (clearing.value) return '';
    if (starting.value) return 'Отправляем задание…';
    if (!job.value) return busy.value ? 'Получаем состояние задания…' : '';
    switch (job.value.status) {
        case 'queued':
            return 'В очереди';
        case 'running':
            return job.value.stage ? stages[job.value.stage] : 'Подготовка';
        case 'completed':
            return 'Индекс обновлён';
        case 'failed':
            return 'Ошибка индексации';
    }
});

async function confirmClear() {
    const confirmed = window.confirm(
        'Удалить индекс чата для всех пользователей? Поиск будет недоступен до новой индексации. Исходный JSON сохранится.',
    );
    if (!confirmed) return;
    if (await clearIndex()) emit('cleared');
}

function selectFile(event: Event) {
    const selected = (event.target as HTMLInputElement).files?.[0];
    file.value = null;
    fileError.value = '';
    if (!selected) return;

    if (!selected.name.toLowerCase().endsWith('.json') || !selected.size) {
        fileError.value = 'Выберите непустой JSON-файл.';
    } else if (selected.size > 100 * 1024 * 1024) {
        fileError.value = 'Размер файла превышает 100 МиБ.';
    } else {
        file.value = selected;
    }
}
</script>

<template>
    <section>
        <details>
            <summary>
                <strong>Индексация чата</strong>
                <span v-if="ready" class="ready">Индекс активен</span>
                <span v-else-if="ready === false">Индекс отсутствует</span>
                <span v-else>Статус неизвестен</span>
            </summary>
            <p>
                После успешной индексации выбранная переписка заменит текущую для всех
                пользователей.
            </p>
            <form @submit.prevent="start(custom ? file : null)">
                <fieldset :disabled="busy">
                    <legend>Источник сообщений</legend>
                    <label
                        ><input v-model="custom" type="radio" :value="false" /> Стандартный
                        архив</label
                    >
                    <label><input v-model="custom" type="radio" :value="true" /> Свой JSON</label>
                    <label v-show="custom" class="upload">
                        result.json из Telegram Desktop, до 100 МиБ
                        <input type="file" accept=".json,application/json" @change="selectFile" />
                    </label>
                    <p v-if="custom && fileError" role="alert">{{ fileError }}</p>
                    <button class="buttons" :disabled="busy || (custom && !file)">
                        Запустить индексацию
                    </button>
                    <button
                        v-if="ready"
                        type="button"
                        class="buttons delete-button"
                        :disabled="busy"
                        @click="confirmClear"
                    >
                        {{ clearing ? 'Удаляем…' : 'Удалить индекс' }}
                    </button>
                </fieldset>
            </form>
        </details>
        <div v-if="progress" role="status">
            <strong>{{ progress }}</strong>
            <span v-if="job && job.total">
                · Веток обработано {{ job.processed }} из {{ job.total }}</span
            >
            <progress
                v-if="busy"
                aria-label="Индексация"
                :max="job?.total || 1"
                :value="job?.total ? job.processed : undefined"
            ></progress>
            <small v-if="job">ID задания {{ job.jobId }}</small>
            <p v-if="job?.error" role="alert">{{ job.error }}</p>
        </div>
        <p v-if="error" role="alert">{{ error }}</p>
    </section>
</template>

<style scoped src="./RagIndexPanel.css"></style>
