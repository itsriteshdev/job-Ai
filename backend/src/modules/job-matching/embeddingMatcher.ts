import { GoogleGenAI } from '@google/genai';
import { getEnv } from '../../config/env';
import { logger } from '../../config/logger';

export interface EmbeddingProvider {
  embedTexts(texts: string[]): Promise<number[][]>;
}

export class GeminiEmbeddingProvider implements EmbeddingProvider {
  async embedTexts(texts: string[]): Promise<number[][]> {
    const env = getEnv();
    if (!env.USE_EMBEDDING_MATCHING || !env.GEMINI_API_KEY || texts.length === 0) {
      return [];
    }

    try {
      const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
      const vectors: number[][] = [];
      for (const text of texts) {
        const res = await ai.models.embedContent({
          model: env.GEMINI_EMBEDDING_MODEL,
          contents: text,
        });
        const values = res.embeddings?.[0]?.values ?? [];
        vectors.push(values);
      }
      return vectors;
    } catch {
      logger.warn('Gemini embeddings unavailable; falling back to deterministic taxonomy matching');
      return [];
    }
  }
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
