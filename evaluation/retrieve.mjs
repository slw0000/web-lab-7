import { QdrantClient } from '@qdrant/js-client-rest';
import { getActiveIndex, searchThreads } from './dist/clients/qdrant.js';
import { getEmbedding, rerank } from './dist/clients/llama.js';

const db = new QdrantClient({ url: process.env.QDRANT_URL });
const { name } = await getActiveIndex();
const questions = JSON.parse(process.env.QUESTIONS);
for (const question of questions) {
    if ((await getActiveIndex()).name !== name) throw Error('Index changed');
    const vector = await getEmbedding(question);
    const { points } = await db.query(name, {
        using: 'dense', query: vector, limit: 10, with_payload: false,
    });
    const candidates = await searchThreads(question, vector, 100);
    const indices = await rerank(question, candidates.map(t => t.text), 10);
    console.log(JSON.stringify({
        question, name, dense: points.map(p => p.id),
        hybrid: candidates.slice(0, 10).map(t => t.rootId),
        current: indices.map(i => candidates[i].rootId),
        pool: candidates.map(t => t.rootId),
    }));
}
