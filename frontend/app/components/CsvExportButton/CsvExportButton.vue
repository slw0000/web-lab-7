<script setup lang="ts">
defineProps<{
    /** true, пока выгрузка готовится */
    preparing?: boolean;
}>();

const emit = defineEmits<{
    (e: 'export'): void;
}>();
</script>

<template>
    <button
        type="button"
        class="csv-export"
        :disabled="preparing"
        :aria-busy="preparing ? 'true' : 'false'"
        @click="emit('export')"
    >
        {{ preparing ? 'Готовим файл...' : 'Скачать CSV' }}
    </button>
</template>

<style scoped src="./style.css"></style>
