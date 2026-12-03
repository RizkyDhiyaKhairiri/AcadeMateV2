import test from 'node:test';
import assert from 'node:assert/strict';
import { chunkDocumentText, retrieveRelevantChunks } from './rag';
import type { MaterialDocument } from '../types/academic';

test('chunkDocumentText preserves page markers for citation traceability', () => {
  const text = `
[Halaman 1]
Algoritma A* menggunakan fungsi evaluasi f(n) = g(n) + h(n).

[Halaman 2]
Heuristik admissible tidak pernah melebihi biaya sebenarnya ke tujuan.
`;
  const chunks = chunkDocumentText('doc-1', 'Modul AI', text, 400);
  assert.equal(chunks.length, 2);
  assert.equal(chunks[0].pageOrSection, 'Halaman 1');
  assert.equal(chunks[1].pageOrSection, 'Halaman 2');
});

test('retrieveRelevantChunks ranks matching document sections highest', () => {
  const docs: MaterialDocument[] = [
    {
      id: 'doc-ai',
      courseId: 'c1',
      title: 'Pengantar Pencarian Heuristik',
      fileName: 'heuristik.pdf',
      fileType: 'pdf',
      fileSizeBytes: 1024,
      uploadedAt: '2026-12-01T00:00:00Z',
      stage: 'Completed',
      pageCount: 2,
      offlineSaved: true,
      summaries: {},
      chunks: chunkDocumentText(
        'doc-ai',
        'Pengantar Pencarian Heuristik',
        '[Halaman 1]\nAlgoritma A* menggabungkan biaya aktual g(n) dan heuristik h(n).\n[Halaman 2]\nBreadth-First Search menelusuri simpul level demi level.',
        500
      ),
    },
    {
      id: 'doc-db',
      courseId: 'c2',
      title: 'Normalisasi Basis Data',
      fileName: 'normalisasi.pdf',
      fileType: 'pdf',
      fileSizeBytes: 1024,
      uploadedAt: '2026-12-01T00:00:00Z',
      stage: 'Completed',
      pageCount: 1,
      offlineSaved: false,
      summaries: {},
      chunks: chunkDocumentText(
        'doc-db',
        'Normalisasi Basis Data',
        '[Halaman 1]\nBentuk normal ketiga (3NF) menghilangkan ketergantungan transitif.',
        500
      ),
    },
  ];

  const hits = retrieveRelevantChunks('Bagaimana cara kerja algoritma heuristik A*?', docs);
  assert.ok(hits.length >= 1);
  assert.equal(hits[0].chunk.documentId, 'doc-ai');
  assert.equal(hits[0].chunk.pageOrSection, 'Halaman 1');
});
