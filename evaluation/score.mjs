import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8');
const bank = JSON.parse(read('questions.json'));
const runs = read('runs.jsonl').trim().split('\n').map(line => JSON.parse(line));
const names = { dense: 'Dense', hybrid: 'Hybrid', current: 'Hybrid + Qwen3' };
const methods = Object.keys(names);
const count = bank.length;
assert.equal(runs.length, count);
assert.equal(new Set(bank.map(q => q.question)).size, count);
assert.equal(new Set(runs.map(r => r.name)).size, 1);
const rows = bank.map(({ question, relevant }, index) => {
    const run = runs[index];
    assert.equal(run.question, question);
    const gold = new Set(relevant);
    assert.ok(gold.size && gold.size === relevant.length);
    assert.equal(new Set(run.pool).size, 100);
    assert.deepEqual(run.hybrid, run.pool.slice(0, 10));
    assert.ok(run.current.every(id => run.pool.includes(id)));
    const hits = {};
    for (const key of [...methods, 'pool']) {
        if (key !== 'pool') {
            assert.equal(run[key].length, 10);
            assert.equal(new Set(run[key]).size, 10);
        }
        hits[key] = run[key].filter(id => gold.has(id)).length;
    }
    return { question, gold, hits, run };
});

const pct = n => (n * 100).toFixed(2).replace('.', ',') + '%';
const mean = fn => rows.reduce((sum, row) => sum + fn(row), 0) / count;
const report = [
    '# Поиск по Telegram · ' + count + ' вопросов',
    '',
    'Срез до генерации ответа. Единица оценки — уникальная ветка по rootId. Каждый вопрос имеет одинаковый вес. Эталон составлен вручную по локальному архиву и может быть неполным.',
    '',
    '| Поиск | Precision@10 | Recall@10 | Hit Rate@10 | Вопросы с попаданием |',
    '|---|---:|---:|---:|---:|',
];
for (const key of methods) {
    const ok = rows.filter(r => r.hits[key] > 0).length;
    report.push('| ' + [names[key], pct(mean(r => r.hits[key] / 10)),
        pct(mean(r => r.hits[key] / r.gold.size)), pct(ok / count), ok + ' / ' + count].join(' | ') + ' |');
}
report.push('', 'Максимум при идеальной сортировке для этого банка — ' +
    pct(mean(r => Math.min(r.gold.size, 10) / 10)) + ' по Precision@10 и ' +
    pct(mean(r => Math.min(10 / r.gold.size, 1))) + ' по Recall@10.',
    '', '## Попадания по вопросам', '',
    'В столбцах поиска указано число подходящих веток из десяти. Последний столбец показывает, сколько таких веток было среди ста кандидатов перед реранкингом.', '',
    '| № | Вопрос | Эталон | Dense | Hybrid | С Qwen3 | В 100 |',
    '|---|---|---:|---:|---:|---:|---:|');
rows.forEach(({ question, gold, hits }, i) => {
    report.push('| ' + [i + 1, question, gold.size, hits.dense, hits.hybrid, hits.current, hits.pool].join(' | ') + ' |');
});
report.push('', '## Детали выдачи', '', 'Жирным выделены совпадения с эталоном. Порядок соответствует рангу.', '');
rows.forEach(({ question, gold, run }, i) => {
    report.push('<details><summary>' + (i + 1) + '. ' + question + '</summary>', '',
        'Эталон · ' + [...gold].join(', '), '');
    for (const key of methods) {
        report.push(names[key] + ' · ' + run[key].map(id => gold.has(id) ? '**' + id + '**' : id).join(', '), '');
    }
    report.push('</details>', '');
});
writeFileSync(new URL('results.md', import.meta.url), report.join('\n'));
console.log(report.slice(0, 10).join('\n'));
