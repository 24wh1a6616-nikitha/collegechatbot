import { GoogleGenAI } from '@google/genai';
import { db } from './db.ts';

export interface RetrievedChunk {
  chunkId: number;
  documentId: number;
  documentTitle: string;
  filename: string;
  category: string;
  chunkIndex: number;
  content: string;
  score: number;
}

function getGenAIClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || b.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

function lexicalOverlapScore(query: string, text: string): number {
  const stopWords = new Set([
    'what', 'when', 'where', 'which', 'who', 'whom', 'whose', 'why', 'how',
    'the', 'is', 'are', 'was', 'were', 'can', 'could', 'would', 'should',
    'for', 'with', 'from', 'into', 'about', 'that', 'this', 'have', 'has',
    'does', 'did', 'and', 'or', 'not', 'you', 'your', 'our', 'college', 'nits',
  ]);

  const queryTokens = query
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1 && !stopWords.has(t));

  if (queryTokens.length === 0) return 0;

  const lowerText = text.toLowerCase();
  let matched = 0;
  for (const token of queryTokens) {
    if (lowerText.includes(token)) {
      matched += 1;
    }
  }
  return matched / queryTokens.length;
}

export async function generateEmbedding(text: string): Promise<number[] | null> {
  const ai = getGenAIClient();
  if (!ai) return null;

  try {
    const result = await ai.models.embedContent({
      model: 'gemini-embedding-2',
      contents: text.slice(0, 4000),
    });
    const values = result.embeddings?.[0]?.values;
    return Array.isArray(values) && values.length > 0 ? values : null;
  } catch (err) {
    console.warn('Embedding call skipped/failed:', err instanceof Error ? err.message : err);
    return null;
  }
}

export async function embedDocumentChunks(documentId: number): Promise<number> {
  const rows = db
    .prepare(
      `SELECT id, content FROM document_chunks WHERE document_id = ? AND embedding_json IS NULL`
    )
    .all(documentId) as Array<{ id: number; content: string }>;

  if (rows.length === 0) return 0;

  const updateStmt = db.prepare(`UPDATE document_chunks SET embedding_json = ? WHERE id = ?`);
  let embedded = 0;

  for (const row of rows) {
    const vec = await generateEmbedding(row.content);
    if (vec) {
      updateStmt.run(JSON.stringify(vec), row.id);
      embedded += 1;
    }
  }
  return embedded;
}

export async function backfillMissingEmbeddings(limit = 12): Promise<void> {
  const missing = db
    .prepare(
      `SELECT id, content FROM document_chunks WHERE embedding_json IS NULL LIMIT ?`
    )
    .all(limit) as Array<{ id: number; content: string }>;

  if (missing.length === 0) return;

  const updateStmt = db.prepare(`UPDATE document_chunks SET embedding_json = ? WHERE id = ?`);
  for (const row of missing) {
    const vec = await generateEmbedding(row.content);
    if (vec) {
      updateStmt.run(JSON.stringify(vec), row.id);
    } else {
      break;
    }
  }
}

export async function retrieveRelevantChunks(
  query: string,
  topK = 5
): Promise<RetrievedChunk[]> {
  // Backfill any un-embedded seeded chunks lazily when Gemini API key is active
  await backfillMissingEmbeddings(10);

  const queryVector = await generateEmbedding(query);

  const rows = db
    .prepare(
      `SELECT dc.id as chunk_id, dc.document_id, dc.chunk_index, dc.content, dc.embedding_json,
              d.title as document_title, d.filename, d.category
       FROM document_chunks dc
       JOIN documents d ON d.id = dc.document_id`
    )
    .all() as Array<{
    chunk_id: number;
    document_id: number;
    chunk_index: number;
    content: string;
    embedding_json: string | null;
    document_title: string;
    filename: string;
    category: string;
  }>;

  const scored: RetrievedChunk[] = rows.map((row) => {
    let semantic = 0;
    if (queryVector && row.embedding_json) {
      try {
        const chunkVector = JSON.parse(row.embedding_json) as number[];
        semantic = Math.max(0, cosineSimilarity(queryVector, chunkVector));
      } catch {
        semantic = 0;
      }
    }
    const lexical = lexicalOverlapScore(query, `${row.document_title} ${row.content}`);
    const combinedScore = queryVector && row.embedding_json ? semantic * 0.72 + lexical * 0.28 : lexical;

    return {
      chunkId: row.chunk_id,
      documentId: row.document_id,
      documentTitle: row.document_title,
      filename: row.filename,
      category: row.category,
      chunkIndex: row.chunk_index,
      content: row.content,
      score: Number(combinedScore.toFixed(4)),
    };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.filter((item) => item.score > 0.14).slice(0, topK);
}

export function searchDocumentChunksLocal(query: string, topK = 8): RetrievedChunk[] {
  const rows = db
    .prepare(
      `SELECT dc.id as chunk_id, dc.document_id, dc.chunk_index, dc.content,
              d.title as document_title, d.filename, d.category
       FROM document_chunks dc
       JOIN documents d ON d.id = dc.document_id`
    )
    .all() as Array<{
    chunk_id: number;
    document_id: number;
    chunk_index: number;
    content: string;
    document_title: string;
    filename: string;
    category: string;
  }>;

  const scored: RetrievedChunk[] = rows.map((row) => {
    const score = lexicalOverlapScore(query, `${row.document_title} ${row.category} ${row.content}`);
    return {
      chunkId: row.chunk_id,
      documentId: row.document_id,
      documentTitle: row.document_title,
      filename: row.filename,
      category: row.category,
      chunkIndex: row.chunk_index,
      content: row.content,
      score: Number(score.toFixed(4)),
    };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.filter((item) => item.score > 0).slice(0, topK);
}
