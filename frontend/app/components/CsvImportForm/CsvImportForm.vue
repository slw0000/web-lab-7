<script setup lang="ts">
import { computed, ref } from 'vue';
import type { StudentImportJob } from '~/types/studentRealtime';

const props = defineProps<{
    job: StudentImportJob | null;
    isBusy: boolean;
    error: string;
}>();

const emit = defineEmits<{
    import: [file: File];
    skip: [];
    cancel: [];
}>();

const selectedFile = ref<File | null>(null);
const fileError = ref<string | null>(null);

const uploadDisabled = computed(
    () =>
        props.isBusy ||
        props.job?.status === 'awaiting_decision' ||
        props.job?.status === 'committing',
);

function onFileChange(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;

    selectedFile.value = null;
    fileError.value = null;

    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.csv')) {
        fileError.value = 'Выберите файл с расширением .csv';
        input.value = '';
        return;
    }

    selectedFile.value = file;
}

function onSubmit(): void {
    if (!selectedFile.value || uploadDisabled.value) return;
    emit('import', selectedFile.value);
}
</script>

<template>
    <section class="csv-import" aria-label="Импорт студентов из CSV">
        <div class="csv-import__controls">
            <label class="csv-import__file">
                <input
                    class="csv-import__input"
                    type="file"
                    accept=".csv,text/csv"
                    :disabled="uploadDisabled"
                    @change="onFileChange"
                />
                <span class="csv-import__file-button">Выбрать CSV</span>
            </label>

            <span class="csv-import__filename" :title="selectedFile?.name">
                {{ selectedFile?.name ?? 'Файл не выбран' }}
            </span>

            <button
                type="button"
                class="buttons csv-import__submit"
                :disabled="!selectedFile || uploadDisabled"
                :aria-busy="isBusy"
                @click="onSubmit"
            >
                Импортировать
            </button>
        </div>

        <p v-if="fileError" class="csv-import__error" role="alert">{{ fileError }}</p>

        <p v-if="error" class="csv-import__error" role="alert">{{ error }}</p>

        <p v-if="isBusy || job?.status === 'committing'" role="status">Обработка импорта…</p>

        <div v-if="job?.status === 'awaiting_decision'" class="csv-import__result">
            <ul class="csv-import__errors">
                <li
                    v-for="item in job.currentErrors"
                    :key="`${item.line}-${item.field}-${item.code}-${item.message}`"
                >
                    Строка {{ item.line }}: {{ item.message }}
                </li>
            </ul>

            <div class="buttons-container">
                <button type="button" class="buttons" :disabled="isBusy" @click="emit('skip')">
                    Пропустить строку
                </button>
                <button
                    type="button"
                    class="buttons delete-button"
                    :disabled="isBusy"
                    @click="emit('cancel')"
                >
                    Отменить импорт
                </button>
            </div>
        </div>

        <p v-else-if="job?.status === 'completed'" role="status">
            Добавлено студентов: {{ job.created }} из {{ job.total }}.
        </p>

        <p v-else-if="job?.status === 'cancelled'" role="status">
            Импорт отменён. Студенты не добавлены.
        </p>

        <p v-else-if="job?.status === 'commit_unknown'" role="alert">
            Сервер не подтвердил результат сохранения. Проверь список студентов перед повторной
            загрузкой.
        </p>
    </section>
</template>

<style scoped src="./style.css"></style>
