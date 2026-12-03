# AcadeMate — Changelog

## [0.2.0] - 2026-12-02
### Security & Architecture (`SEC-001`)
- Menambahkan lapisan autentikasi server (`server/auth.ts`) dengan hash `scrypt` + token sesi tertandatangani HMAC dan cookie `HttpOnly` (`SameSite=None; Secure; Partitioned` pada HTTPS).
- Menambahkan database privat SQLite (`server/db.ts`, `.data/academate.sqlite`) dengan isolasi penuh per `user_id` serta direktori biner unggahan privat `.data/uploads/<userId>/`.
- Menerapkan validasi *magic bytes* dan sanitasi path pada `server/documentParser.ts`, CORS allowlist + guard `Sec-Fetch-Site` di `server.ts`, rate limiter bounded, serta penanganan error ter-sanitasi.
- Menghapus paparan `usageStats` dari endpoint publik `/api/health` dan menambahkan endpoint ekspor mandiri `GET /api/account/backup`.

### Fixed (`BUG-001`, `BUG-002`, `BUG-003`, `BUG-004`)
- **BUG-001:** Memisahkan rute publik `/` (Landing Page) dan `/login` dari rute terproteksi `/dashboard` beserta guard redirect.
- **BUG-002:** Mengganti request upload menjadi XHR ber-progress riil dengan dukungan Batal & Coba Ulang, memperbaiki ekstraksi XML self-closing tags, serta menambahkan ekstraksi PDF lokal deterministik via `pdfjs-dist`.
- **BUG-003:** Memindahkan retrieval RAG dan pemeriksaan kepemilikan serta status `Completed` ke backend `/api/ai/chat`.
- **BUG-004:** Menambahkan opsi sumber gambar OCR (hasil proses vs asli), tombol Coba Ulang OCR, Salin Teks, ekspor `.TXT`/`.MD`, serta ketahanan parsing JSON pada `server/gemini.ts`.

### Added (`FEAT-001`)
- Mengubah grafik GPA Analytics menjadi grafik garis gabungan IPS per semester dan IPK kumulatif berbobot SKS pada skala Y `0.00–4.00` dengan legenda, tooltip interaktif desktop/mobile, dan cakupan unit test `src/lib/gpa.test.ts`.

## [0.1.0] - 2026-12-02
### Added
- Initial AcadeMate engineering documentation suite (`PRD`, `SRS`, `SAD`, `ERD`, `API_SPECIFICATION`, `UI_UX_GUIDELINES`, `PROJECT_STATUS`).
- Deterministic domain engines (`gpa.ts`, `planner.ts`, `rag.ts`, `lmsAdapter.ts`) with automated `node:test` coverage.
- Express backend server with server-side `@google/genai`, multipart upload validation, and initial workspace modules.
