import type { DocumentChunk, MaterialDocument } from '../types/academic.ts';

const STOP_WORDS = new Set([
  'yang', 'dan', 'di', 'ke', 'dari', 'untuk', 'pada', 'dengan', 'adalah',
  'atau', 'ini', 'itu', 'dalam', 'sebagai', 'oleh', 'akan', 'juga', 'dapat',
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was', 'into',
  'apa', 'bagaimana', 'jelaskan', 'mengapa', 'siapa', 'kapan', 'dimana',
]);

export function tokenizeText(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 2 && !STOP_WORDS.has(token));
}

/**
 * Splits extracted document text into overlapping RAG chunks while preserving
 * page/slide/section markers for grounded citations.
 */
export function chunkDocumentText(
  documentId: string,
  documentTitle: string,
  rawText: string,
  maxChunkChars: number = 900
): DocumentChunk[] {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  // Split by explicit page/slide markers if present, e.g., [Halaman 2] or [Slide 3]
  const markerRegex = /(\[(?:Halaman|Page|Slide|Bagian)\s+[^\]]+\])/gi;
  const parts = normalized.split(markerRegex).filter((p) => p.trim().length > 0);

  const chunks: DocumentChunk[] = [];
  let currentMarker = 'Bagian 1';
  let chunkIndex = 0;

  const pushTextBlocks = (textBlock: string, marker: string) => {
    const paragraphs = textBlock.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
    let buffer = '';

    for (const para of paragraphs) {
      if (buffer.length + para.length + 2 <= maxChunkChars) {
        buffer = buffer ? `${buffer}\n\n${para}` : para;
      } else {
        if (buffer) {
          chunks.push({
            id: `${documentId}-chunk-${chunkIndex}`,
            documentId,
            documentTitle,
            pageOrSection: marker,
            chunkIndex,
            content: buffer,
          });
          chunkIndex++;
        }
        if (para.length > maxChunkChars) {
          for (let i = 0; i < para.length; i += maxChunkChars - 120) {
            const slice = para.slice(i, i + maxChunkChars).trim();
            if (slice) {
              chunks.push({
                id: `${documentId}-chunk-${chunkIndex}`,
                documentId,
                documentTitle,
                pageOrSection: marker,
                chunkIndex,
                content: slice,
              });
              chunkIndex++;
            }
          }
          buffer = '';
        } else {
          buffer = para;
        }
      }
    }

    if (buffer) {
      chunks.push({
        id: `${documentId}-chunk-${chunkIndex}`,
        documentId,
        documentTitle,
        pageOrSection: marker,
        chunkIndex,
        content: buffer,
      });
      chunkIndex++;
    }
  };

  for (const part of parts) {
    if (/^\[(?:Halaman|Page|Slide|Bagian)\s+[^\]]+\]$/i.test(part.trim())) {
      currentMarker = part.trim().slice(1, -1);
    } else {
      pushTextBlocks(part, currentMarker);
    }
  }

  return chunks;
}

export interface RetrievedChunk {
  chunk: DocumentChunk;
  score: number;
}

/**
 * Deterministic TF-IDF-style lexical retrieval across selected documents.
 */
export function retrieveRelevantChunks(
  query: string,
  documents: MaterialDocument[],
  selectedDocumentIds?: string[],
  topK: number = 5
): RetrievedChunk[] {
  const targetDocs = selectedDocumentIds && selectedDocumentIds.length > 0
    ? documents.filter((d) => selectedDocumentIds.includes(d.id))
    : documents;

  const allChunks = targetDocs.flatMap((d) => d.chunks);
  if (allChunks.length === 0) return [];

  const queryTokens = tokenizeText(query);
  if (queryTokens.length === 0) {
    return allChunks.slice(0, topK).map((chunk) => ({ chunk, score: 0.5 }));
  }

  const docFreq = new Map<string, number>();
  const chunkTokenLists = allChunks.map((chunk) => {
    const tokens = tokenizeText(`${chunk.documentTitle} ${chunk.pageOrSection} ${chunk.content}`);
    const unique = new Set(tokens);
    for (const t of unique) {
      docFreq.set(t, (docFreq.get(t) ?? 0) + 1);
    }
    return tokens;
  });

  const N = allChunks.length;
  const scored: RetrievedChunk[] = allChunks.map((chunk, idx) => {
    const tokens = chunkTokenLists[idx];
    const tfMap = new Map<string, number>();
    for (const t of tokens) {
      tfMap.set(t, (tfMap.get(t) ?? 0) + 1);
    }

    let score = 0;
    for (const qt of queryTokens) {
      const tf = tfMap.get(qt) ?? 0;
      if (tf > 0) {
        const df = docFreq.get(qt) ?? 1;
        const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
        score += (tf / Math.max(1, Math.sqrt(tokens.length))) * idf;
      }
      // Bonus for exact phrase/substring match
      if (chunk.content.toLowerCase().includes(qt)) {
        score += 0.35;
      }
    }

    return { chunk, score };
  });

  const positive = scored
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);

  if (positive.length > 0) return positive;

  // If user selected specific docs and asked a broad question ("rangkum materi ini"),
  // return the leading chunks from those selected docs so Gemini stays grounded.
  if (selectedDocumentIds && selectedDocumentIds.length > 0) {
    return allChunks.slice(0, topK).map((chunk) => ({ chunk, score: 0.25 }));
  }

  return [];
}
