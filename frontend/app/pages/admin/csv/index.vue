<script setup lang="ts">
import ErrorMessage from '~/components/ErrorMessage/ErrorMessage.vue';
import CsvExportButton from '~/components/CsvExportButton/CsvExportButton.vue';
import CsvImportForm from '~/components/CsvImportForm/CsvImportForm.vue';
import { useStudentImport } from '~/composables/useStudentImport';
import { useStudentExport } from '~/composables/useStudentExport';

definePageMeta({
    middleware: ['auth'],
    adminOnly: true,
});

const { job, isBusy, error: importError, upload, skipLine, cancel } = useStudentImport();
const { isDownloading, error: exportError, download } = useStudentExport();
</script>

<template>
    <section class="csv-page">
        <h1>Импорт и экспорт CSV</h1>

        <div class="csv-panel">
            <section aria-labelledby="csv-import-heading">
                <h2 id="csv-import-heading">Импорт студентов</h2>

                <CsvImportForm
                    :job="job"
                    :is-busy="isBusy"
                    :error="importError"
                    @import="upload"
                    @skip="skipLine"
                    @cancel="cancel"
                />
            </section>

            <section class="csv-panel__export" aria-labelledby="csv-export-heading">
                <h2 id="csv-export-heading">Экспорт студентов</h2>
                <CsvExportButton :preparing="isDownloading" @export="download" />
                <ErrorMessage :error-message="exportError" />
            </section>
        </div>
    </section>
</template>

<style scoped src="./csv.css"></style>
