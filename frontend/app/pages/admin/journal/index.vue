<script setup lang="ts">
import ActionLogTable from '~/components/ActionLogTable/ActionLogTable.vue';
import { useStudentJournal } from '~/composables/useStudentJournal';

definePageMeta({
    middleware: ['auth'],
    adminOnly: true,
});

const { entries, isLoading, error, hasMore, loadMore } = useStudentJournal();
</script>

<template>
    <section>
        <h1>Журнал действий</h1>

        <ActionLogTable :entries="entries" :loading="isLoading" :error="error" />

        <div v-if="hasMore" class="buttons-container">
            <button type="button" class="buttons" :disabled="isLoading" @click="loadMore">
                Загрузить ещё
            </button>
        </div>
    </section>
</template>
