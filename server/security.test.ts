import test from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import {
  extractXmlTextNodes,
  parseDocumentToChunks,
  sanitizeFileName,
  validateUploadedFile,
} from "./documentParser.ts";
import {
  createUserAccount,
  deleteDocumentForUser,
  getDocumentForUser,
  listDocumentsForUser,
  resolvePrivateUploadPath,
  upsertDocumentForUser,
} from "./db.ts";
import { hashPassword, verifyPassword } from "./auth.ts";
import { resolveServerGeminiApiKey } from "./gemini.ts";

function buildMinimalValidPdf(text: string): Buffer {
  const safeText = text.replace(/[()\\]/g, " ");
  const streamContent = `BT\n/F1 12 Tf\n72 720 Td\n(${safeText}) Tj\nET`;
  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n",
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    `5 0 obj\n<< /Length ${Buffer.byteLength(streamContent, "utf8")} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += obj;
  }
  const xrefPos = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(pdf, "utf8");
}

async function buildMinimalValidDocx(paragraphs: string[]): Promise<Buffer> {
  const zip = new JSZip();
  const body = paragraphs
    .map((p) => `<w:p><w:r><w:t>${p}</w:t></w:r></w:p>`)
    .join("");
  zip.file(
    "[Content_Types].xml",
    '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  );
  zip.file(
    "word/document.xml",
    `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p/>${body}</w:body></w:document>`,
  );
  return zip.generateAsync({ type: "nodebuffer" });
}

test("sanitizeFileName strips path traversal and control characters", () => {
  assert.equal(sanitizeFileName("../../etc/passwd"), "passwd");
  assert.equal(
    sanitizeFileName("..\\..\\secret<script>.pdf"),
    "secret_script_.pdf",
  );
});

test("validateUploadedFile rejects disguised non-PDF or non-DOCX payloads via magic bytes", () => {
  assert.throws(
    () =>
      validateUploadedFile(
        "fake-notes.pdf",
        32,
        Buffer.from("Just plain text pretending to be PDF"),
      ),
    /Signature file PDF tidak valid/,
  );
  assert.throws(
    () =>
      validateUploadedFile(
        "fake-doc.docx",
        32,
        Buffer.from("Not a zip OOXML file"),
      ),
    /Signature file \.DOCX tidak valid/,
  );
  assert.throws(
    () =>
      validateUploadedFile("binary.txt", 10, Buffer.from([0x41, 0x00, 0x42])),
    /data biner/,
  );
});

test("extractXmlTextNodes handles self-closing tags without swallowing subsequent paragraphs", () => {
  const xml =
    "<w:body><w:p/><w:p><w:r><w:t>Algoritma Dijkstra &amp; Struktur Data</w:t></w:r></w:p></w:body>";
  const out = extractXmlTextNodes(xml, "w:p");
  assert.equal(out, "Algoritma Dijkstra & Struktur Data");
});

test("parseDocumentToChunks extracts text deterministically from valid PDF and DOCX files", async () => {
  const pdfBuf = buildMinimalValidPdf(
    "Basis Data Relasional Universitas Budi Luhur",
  );
  const pdfCheck = validateUploadedFile("kuliah-bd.pdf", pdfBuf.length, pdfBuf);
  assert.equal(pdfCheck.ext, "pdf");
  const pdfParsed = await parseDocumentToChunks(
    "doc-test-pdf",
    pdfCheck.safeTitle,
    "pdf",
    pdfBuf,
    pdfCheck.safeFileName,
  );
  assert.ok(pdfParsed.chunks.length >= 1);
  assert.match(pdfParsed.chunks[0].content, /Basis Data Relasional/);
  assert.match(pdfParsed.chunks[0].pageOrSection, /Halaman 1/);

  const docxBuf = await buildMinimalValidDocx([
    "Bab 1 Pengantar Kecerdasan Buatan",
    "Pencarian Heuristik A-Star menggunakan fungsi evaluasi f(n) = g(n) + h(n).",
  ]);
  const docxCheck = validateUploadedFile(
    "materi-ai.docx",
    docxBuf.length,
    docxBuf,
  );
  assert.equal(docxCheck.ext, "docx");
  const docxParsed = await parseDocumentToChunks(
    "doc-test-docx",
    docxCheck.safeTitle,
    "docx",
    docxBuf,
    docxCheck.safeFileName,
  );
  assert.ok(docxParsed.chunks.length >= 1);
  assert.match(docxParsed.chunks[0].content, /Pencarian Heuristik/);
});

test("password hashing and user data isolation prevent cross-user document access", async () => {
  const hash = hashPassword("Rahasia123!");
  assert.equal(verifyPassword("Rahasia123!", hash), true);
  assert.equal(verifyPassword("SalahBanget", hash), false);

  const uniqueA = `isolasi-a-${Date.now()}@budiluhur.ac.id`;
  const uniqueB = `isolasi-b-${Date.now()}@budiluhur.ac.id`;
  const userA = await createUserAccount({
    email: uniqueA,
    passwordHash: hash,
    name: "Mahasiswa A",
    nim: "2511509901",
    studyProgram: "Teknik Informatika",
  });
  const userB = await createUserAccount({
    email: uniqueB,
    passwordHash: hash,
    name: "Mahasiswa B",
    nim: "2511509902",
    studyProgram: "Sistem Informasi",
  });

  const docId = `doc-iso-${Date.now()}`;
  await upsertDocumentForUser(userA.id, {
    id: docId,
    courseId: "crs-1",
    title: "Catatan Rahasia User A",
    fileName: "rahasia-a.pdf",
    fileType: "pdf",
    fileSizeBytes: 1200,
    uploadedAt: new Date().toISOString(),
    stage: "Completed",
    pageCount: 1,
    chunks: [
      {
        id: `${docId}-c0`,
        documentId: docId,
        documentTitle: "Catatan Rahasia User A",
        pageOrSection: "Halaman 1",
        chunkIndex: 0,
        content: "Konten privat milik mahasiswa A.",
      },
    ],
    summaries: {},
    offlineSaved: true,
  });

  assert.ok(await getDocumentForUser(userA.id, docId));
  assert.equal(await getDocumentForUser(userB.id, docId), null);
  assert.equal(
    (await listDocumentsForUser(userB.id)).some((d) => d.id === docId),
    false,
  );
  assert.equal(await deleteDocumentForUser(userB.id, docId), false);
  assert.equal(await deleteDocumentForUser(userA.id, docId), true);

  const privatePath = resolvePrivateUploadPath(userA.id, "../evil", "pdf");
  assert.ok(!privatePath.includes(".."));
});

test("resolveServerGeminiApiKey supports standard env keys and ignores placeholders", () => {
  assert.equal(
    resolveServerGeminiApiKey({ GEMINI_API_KEY: "MY_GEMINI_API_KEY" }),
    null,
  );
  assert.equal(resolveServerGeminiApiKey({ GEMINI_API_KEY: "   " }), null);
  assert.equal(
    resolveServerGeminiApiKey({
      GEMINI_API_KEY: "MY_GEMINI_API_KEY",
      API_KEY: "valid-fallback-key",
    }),
    "valid-fallback-key",
  );
  assert.equal(
    resolveServerGeminiApiKey({
      GEMINI_API_KEY: "primary-key",
      API_KEY: "fallback-key",
    }),
    "primary-key",
  );
});
