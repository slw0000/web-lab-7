<script setup lang="ts">
import { computed, onScopeDispose, ref } from 'vue';
import { useUserStore } from '~/stores/user';
import type { AnswerResult } from '~/types/rag';
import RagAnswer from '~/components/RagAnswer/RagAnswer.vue';
import RagIndexPanel from '~/components/RagIndexPanel/RagIndexPanel.vue';

definePageMeta({ middleware: ['auth'] });

const userStore = useUserStore();
const { $api } = useNuxtApp();
const controller = new AbortController();
const maxQuestionLength = 1000;
const examples = ['Кто продаёт холодильник?', 'Сколько стоит микроволновка?'];
const input = ref<HTMLTextAreaElement | null>(null);
const question = ref('');
const questionLength = computed(() => Array.from(question.value.trim()).length);
const submitted = ref('');
const result = ref<AnswerResult | null>(null);
const pending = ref(false);
const error = ref('');
const canAsk = computed(
    () => !pending.value && questionLength.value > 0 && questionLength.value <= maxQuestionLength,
);

function useExample(example: string) {
    question.value = example;
    input.value?.focus();
}

function resetAnswer() {
    submitted.value = '';
    result.value = null;
    error.value = '';
}

async function ask() {
    if (!canAsk.value) return;
    const text = question.value.trim();

    submitted.value = text;
    pending.value = true;
    result.value = null;
    error.value = '';
    try {
        const answer = await $api<AnswerResult>('/rag/ask', {
            baseURL: '/realtime/api',
            method: 'POST',
            body: { question: text },
            signal: controller.signal,
        });
        if (submitted.value === text) result.value = answer;
    } catch (reason) {
        if (submitted.value !== text) return;
        error.value = reason instanceof Error ? reason.message : 'Не удалось получить ответ';
    } finally {
        pending.value = false;
    }
}

onScopeDispose(() => controller.abort());
</script>

<template>
    <div class="rag">
        <h1>Поиск по чату</h1>
        <form @submit.prevent="ask">
            <label for="question">Задайте вопрос об объявлениях в Telegram</label>
            <div class="query">
                <textarea
                    id="question"
                    ref="input"
                    v-model="question"
                    rows="2"
                    placeholder="Задайте вопрос по переписке"
                    :readonly="pending"
                    :aria-invalid="questionLength > maxQuestionLength"
                    aria-describedby="question-length privacy"
                    @keydown.enter.exact.prevent="ask"
                ></textarea>
                <button class="buttons" :disabled="!canAsk">
                    <svg
                        aria-hidden="true"
                        width="19"
                        height="19"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                    >
                        <circle cx="10" cy="10" r="7" />
                        <path d="M15 15l6 6" />
                    </svg>
                    {{ pending ? 'Ищем…' : 'Спросить' }}
                </button>
            </div>
            <div id="question-length">
                <span v-if="questionLength > maxQuestionLength" class="error" role="alert">
                    Сократите вопрос до {{ maxQuestionLength }} символов. Сейчас
                    {{ questionLength }}.
                </span>
                <span v-else>{{ questionLength }} / {{ maxQuestionLength }}</span>
            </div>
            <div v-if="!result && !pending" class="examples">
                <button
                    v-for="example in examples"
                    :key="example"
                    type="button"
                    @click="useExample(example)"
                >
                    {{ example }}
                </button>
            </div>
            <p id="privacy">
                В Groq отправляются вопрос, тексты и ID найденных сообщений, даты и имена авторов.
            </p>
        </form>
        <div aria-live="polite">
            <p v-if="pending">Ищем сообщения и готовим ответ…</p>
            <p v-else-if="error" class="error" role="alert">{{ error }}</p>
            <RagAnswer v-else-if="result" :result="result" :question="submitted" />
        </div>
        <RagIndexPanel v-if="userStore.isAdmin" @cleared="resetAnswer" />
    </div>
</template>

<style scoped src="./rag.css"></style>
