<script setup lang="ts">
import type { AnswerResult, AnswerStatus } from '~/types/rag';

defineProps<{ result: AnswerResult; question: string }>();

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
