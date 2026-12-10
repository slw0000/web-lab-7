<script setup lang="ts">
import type { StudentJournalAction, StudentJournalEntry } from '~/types/studentRealtime';

defineProps<{
    entries: StudentJournalEntry[];
    loading?: boolean;
    error?: string | null;
}>();

const ACTION_LABELS: Record<StudentJournalAction, string> = {
    CREATED: 'Создание',
    UPDATED: 'Изменение',
    DELETED: 'Удаление',
};

const formatter = new Intl.DateTimeFormat('ru-RU', {
    dateStyle: 'short',
    timeStyle: 'medium',
});

function formatTime(iso: string): string {
    const date = new Date(iso);
    return Number.isNaN(date.getTime()) ? iso : formatter.format(date);
}
</script>

<template>
    <section class="action-log" aria-label="Журнал действий">
        <p v-if="loading" class="action-log__state" role="status">Загрузка журнала...</p>

        <p v-if="error" class="action-log__state action-log__state--error" role="alert">
            {{ error }}
        </p>

        <p v-if="!loading && !error && entries.length === 0" class="action-log__state">
            В журнале пока нет записей.
        </p>

        <div v-if="entries.length > 0" class="action-log__scroll">
            <table class="action-log__table">
                <thead>
                    <tr>
                        <th scope="col">Действие</th>
                        <th scope="col">ИСУ студента</th>
                        <th scope="col">Автор</th>
                        <th scope="col">Время</th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="entry in entries" :key="entry.eventId">
                        <td data-label="Действие">
                            <span class="badge" :class="`badge--${entry.action.toLowerCase()}`">
                                {{ ACTION_LABELS[entry.action] }}
                            </span>
                        </td>
                        <td data-label="ИСУ студента">
                            {{ entry.studentIsuId ?? `ID ${entry.studentId}` }}
                        </td>
                        <td data-label="Автор">
                            {{ entry.actorUsername ?? `ID ${entry.actorId}` }}
                        </td>
                        <td data-label="Время">
                            <time :datetime="entry.occurredAt">{{
                                formatTime(entry.occurredAt)
                            }}</time>
                        </td>
                    </tr>
                </tbody>
            </table>
        </div>
    </section>
</template>

<style scoped src="./style.css"></style>
