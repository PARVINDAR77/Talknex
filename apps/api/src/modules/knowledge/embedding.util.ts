import * as crypto from 'node:crypto';

export const EMBEDDING_DIMENSIONS = 1536;

/**
 * Deterministic unit-normalized 1536-dim embedding via SHA-256 expansion.
 * Matches Python `deterministic_sandbox_embed` in `services/voice-engine/app/rag/hybrid_retriever.py`.
 */
export function deterministicSandboxEmbed(
  text: string,
  dims = EMBEDDING_DIMENSIONS
): number[] {
  const normalized = text.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!normalized) {
    const vec = new Array<number>(dims).fill(0);
    vec[0] = 1.0;
    return vec;
  }

  let tokens = normalized.match(/[\p{L}\p{M}\p{N}_\u0900-\u097f\u0a80-\u0aff]+/gu) ?? [];
  if (tokens.length === 0) {
    tokens = [normalized];
  }

  const vec = new Float64Array(dims);

  for (const token of tokens) {
    const digest = crypto.createHash('sha256').update(token, 'utf8').digest();
    for (let block = 0; block < 32; block += 4) {
      const idx = digest.readUInt16BE(block) % dims;
      const sign = (digest[block + 2] & 1) === 0 ? 1.0 : -1.0;
      const weight = 1.0 + digest[block + 3] / 255.0;
      vec[idx] += sign * weight;
    }
  }

  const seed = crypto.createHash('sha256').update(normalized, 'utf8').digest();
  const stepBuf = Buffer.alloc(2);
  for (let step = 0; step < 48; step++) {
    stepBuf.writeUInt16BE(step, 0);
    const block = crypto
      .createHash('sha256')
      .update(Buffer.concat([seed, stepBuf]))
      .digest();
    for (let j = 0; j < 32; j++) {
      const coord = (step * 32 + j) % dims;
      vec[coord] += (block[j] / 127.5 - 1.0) * 0.15;
    }
  }

  let sumSq = 0;
  for (let i = 0; i < dims; i++) {
    sumSq += vec[i] * vec[i];
  }
  const norm = Math.sqrt(sumSq) || 1.0;

  const normalizedVec = new Array<number>(dims);
  for (let i = 0; i < dims; i++) {
    normalizedVec[i] = vec[i] / norm;
  }
  return normalizedVec;
}

export function formatPgVectorLiteral(embedding: number[]): string {
  return '[' + embedding.map((v) => v.toFixed(6)).join(',') + ']';
}

export function chunkDocumentText(
  rawText: string,
  maxWordsPerChunk = 360,
  overlapWords = 45
): string[] {
  const cleaned = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\u0000/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (!cleaned) {
    return [];
  }

  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length <= maxWordsPerChunk) {
    return [cleaned];
  }

  const chunks: string[] = [];
  const step = Math.max(1, maxWordsPerChunk - overlapWords);

  for (let start = 0; start < words.length; start += step) {
    const slice = words.slice(start, start + maxWordsPerChunk);
    if (slice.length > 0) {
      chunks.push(slice.join(' '));
    }
    if (start + maxWordsPerChunk >= words.length) {
      break;
    }
  }

  return chunks;
}
