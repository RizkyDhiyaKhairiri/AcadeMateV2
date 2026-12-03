# AcadeMate — API Specification

Base Path: `/api` (dijalankan oleh Express server pada port `3000`)

Semua endpoint privat mewajibkan sesi terautentikasi melalui cookie `HttpOnly` (`academate_sid`) atau header `Authorization: Bearer <token>`, serta dilindungi pembatasan origin CORS dan rate limiter per pengguna/IP.

## 1. Health & Session
- **`GET /api/health`** (Publik, minimal)
  - **Response `200`:** `{ status: "ok", service: "AcadeMate API", geminiConfigured: boolean }`
- **`GET /api/auth/session`** (Cek sesi non-error untuk hidrasi frontend)
  - **Response `200`:** `{ authenticated: boolean, user: AuthUser | null }`
- **`GET /api/auth/me`** (Terproteksi)
  - **Response `200`:** `{ user: AuthUser }` | **`401`** jika belum masuk.
- **`POST /api/auth/register`** — Registrasi akun baru (`scrypt` salted password hash, minimal 8 karakter).
- **`POST /api/auth/login`** — Autentikasi email + kata sandi.
- **`POST /api/auth/demo`** — Masuk ke akun demo Universitas Budi Luhur (`stu-ubl-2511502094`).
- **`POST /api/auth/logout`** — Mencabut token sesi dari database dan menghapus cookie.

## 2. Workspace & Backup (Terisolasi per `user_id`)
- **`GET /api/workspace`** — Mengambil seluruh workspace dan dokumen milik pengguna yang sedang login.
- **`PUT /api/workspace`** — Menyimpan perubahan profil, mata kuliah, tugas, sesi belajar, percakapan, semester, dan halaman scan milik pengguna.
- **`POST /api/workspace/reset-demo`** — Mengembalikan data demo (khusus akun `campus_demo`).
- **`GET /api/account/backup`** — Mengunduh cadangan workspace + dokumen milik pengguna dalam format JSON.

## 3. Private Document Management
- **`GET /api/documents`** — Daftar dokumen milik pengguna.
- **`POST /api/documents/extract`** (`multipart/form-data`, field `file`, maks `15 MB`)
  - **Validasi Server:** Sanitasi nama file, ekstensi (`.pdf`, `.docx`, `.pptx`, `.txt`, `.md`), verifikasi signature *magic bytes*, serta penyimpanan biner di direktori privat `.data/uploads/<userId>/` (`0o700`/`0o600`).
  - **Ekstraksi:** PDF diekstrak per halaman secara deterministik (`pdfjs-dist`, fallback Gemini multimodal hanya untuk PDF hasil scan/gambar), DOCX (`word/document.xml`), PPTX (`ppt/slides/slideN.xml`).
  - **Response `200`:** `{ document: MaterialDocument, documentId, title, fileName, fileType, fileSizeBytes, pageCount, chunks: DocumentChunk[] }`
  - **Errors:** `400` (format/signature tidak valid), `401` (belum login), `413` (>15 MB), `429` (rate limit / kuota), `502`/`503`.
- **`PATCH /api/documents/:id`** — Pembaruan metadata milik sendiri (`offlineSaved`, `title`, `courseId`).
- **`DELETE /api/documents/:id`** — Menghapus dokumen, chunk, dan berkas privat milik sendiri.

## 4. AI Learning Assistant (Server-Side RAG + Ownership Check)
- **`POST /api/ai/chat`**
  - **Body:** `{ question: string, mode: "qa"|"simple"|"step_by_step"|"quiz"|"flashcards"|"citation", history: Array, documentIds: string[], courseName?: string }`
  - **Proteksi:** Server memuat chunk hanya dari tabel `document_chunks` milik `req.authUser.id` dengan `stage === 'Completed'`. Mengembalikan `403` untuk akses lintas pengguna atau `409` jika dokumen belum berstatus `Completed`.
  - **Response `200`:** `{ answer: string, groundingType: "grounded"|"mixed"|"general", citations: SourceCitation[], flashcards?: FlashcardItem[], quiz?: QuizQuestionItem[], usage: { promptTokens, outputTokens } }`

## 5. AI Document Summarizer
- **`POST /api/ai/summarize`**
  - **Body:** `{ documentId: string, detailLevel: "short"|"medium"|"detailed" }`
  - **Proteksi:** Verifikasi kepemilikan `documentId` dan status `Completed` di server sebelum memanggil Gemini dan menyimpan hasil rangkuman ke SQLite.
  - **Response `200`:** `{ summary: DocumentSummary }`

## 6. Smart Scanner OCR
- **`POST /api/ai/ocr`**
  - **Body:** `{ imageDataUrl: string }` (validasi strict MIME `image/jpeg`, `image/png`, `image/webp`, maks 10 MB base64)
  - **Response `200`:** `{ text: string, confidenceNote: string }`

## 7. Engineering Documentation Viewer
- **`GET /api/docs/:slug`** (`prd`, `srs`, `sad`, `erd`, `api`, `design`, `status`, `changelog`)
  - **Response `200`:** `{ slug, path, content }`
