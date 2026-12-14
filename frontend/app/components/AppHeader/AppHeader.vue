<script setup lang="ts">
import { ref, watch } from 'vue';
import { useUserStore } from '~/stores/user';
import ErrorMessage from '~/components/ErrorMessage/ErrorMessage.vue';

const userStore = useUserStore();
const route = useRoute();
const userMenu = ref<HTMLDetailsElement | null>(null);

watch(
    () => route.path,
    () => {
        if (userMenu.value) {
            userMenu.value.open = false;
        }
    },
);

const { logout } = useAuthApi();
const { $resetSessionRestore } = useNuxtApp();

const isLoggingOut = ref(false);
const errorMessage = ref('');

async function submitLogout(): Promise<void> {
    if (isLoggingOut.value) return;

    errorMessage.value = '';
    isLoggingOut.value = true;

    try {
        await logout();
        $resetSessionRestore();

        await navigateTo('/login', { replace: true });
    } catch (error: unknown) {
        errorMessage.value =
            error instanceof Error ? error.message : 'Не удалось выйти из аккаунта';
    } finally {
        isLoggingOut.value = false;
    }
}
</script>

<template>
    <header class="app-header">
        <NuxtLink to="/students" class="app-title"> Управление студентами </NuxtLink>

        <details v-if="userStore.user" id="user-menu" ref="userMenu" class="user-menu">
            <summary>
                <span aria-hidden="true">👤</span>
                <span id="menu-username">{{ userStore.user.username }}</span>
            </summary>

            <nav class="user-menu-actions" aria-label="Меню пользователя">
                <NuxtLink to="/profile" class="buttons"> Мой профиль </NuxtLink>
                <NuxtLink to="/rag" class="buttons">Поиск по чату</NuxtLink>
                <NuxtLink v-if="userStore.isAdmin" to="/admin/journal" class="buttons"
                    >Журнал действий</NuxtLink
                >
                <NuxtLink v-if="userStore.isAdmin" to="/admin/csv" class="buttons"
                    >Импорт и экспорт CSV</NuxtLink
                >
                <button
                    id="logout-button"
                    type="button"
                    class="buttons"
                    :disabled="isLoggingOut"
                    @click="submitLogout"
                >
                    {{ isLoggingOut ? 'Выходим...' : 'Выйти' }}
                </button>
            </nav>
        </details>
    </header>
    <ErrorMessage :error-message="errorMessage" />
</template>

<style scoped src="./AppHeader.css"></style>
