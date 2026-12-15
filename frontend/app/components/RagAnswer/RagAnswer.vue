<script setup lang="ts">
import { computed } from 'vue';
import type { AnswerResult, AnswerStatus } from '~/types/rag';

const props = defineProps<{ result: AnswerResult; question: string }>();

const metrics = computed(() => props.result.metrics);
const stages = computed(() => [
    { name: 'Эмбеддинг вопроса', ms: metrics.value.embeddingMs },
    { name: 'Гибридный поиск', ms: metrics.value.hybridMs },
    { name: 'Реранкинг', ms: metrics.value.rerankingMs },
    { name: 'Генерация ответа', ms: metrics.value.generationMs },
]);

const titles: Record<AnswerStatus, string> = {
    complete: 'Ответ',
    partial: 'Частичный ответ',
    not_found: 'Ответ не найден',
};

const dateFormat = new Intl.DateTimeFormat('ru-RU', {
    dateStyle: 'medium',
    timeStyle: 'short',
});
</script>

<template>
    <section>
        <h2>{{ titles[result.status] }}</h2>
        <p class="question">{{ question }}</p>
        <p class="answer">{{ result.answer }}</p>
        <details v-if="metrics" class="metrics">
            <summary>Метрики поиска · {{ metrics.totalMs.toLocaleString('ru-RU') }} мс</summary>
            <div v-for="stage in stages" :key="stage.name" class="stage">
                <span>{{ stage.name }}</span>
                <span class="track" aria-hidden="true">
                    <span
                        :style="{ width: (stage.ms / Math.max(metrics.totalMs, 1)) * 100 + '%' }"
                    ></span>
                </span>
                <span>{{ stage.ms.toLocaleString('ru-RU') }} мс</span>
            </div>
            <p>
                Кандидатов из Qdrant — {{ metrics.candidates }}.
                Веток в контексте — {{ metrics.selected }}.
                Источников в ответе — {{ result.sources.length }}.
            </p>
        </details>
        <h3 v-if="result.sources.length">Источники · {{ result.sources.length }}</h3>
        <article v-for="source in result.sources" :key="source.id">
            <header>
                <strong>{{ source.author || 'Автор неизвестен' }}</strong>
                <time :datetime="source.date">{{ dateFormat.format(new Date(source.date)) }}</time>
                <span>ID {{ source.id }}</span>
            </header>
            <blockquote>{{ source.quote }}</blockquote>
        </article>
    </section>
</template>

<style scoped src="./RagAnswer.css"></style>
