# AcadeMate — Project Status

**Project:** AcadeMate  
**Tagline:** Your Academic Journey, Powered by AI.  
**Current Phase:** Sprint 2 — Security Hardening, Bug Fixing & Analytics Refinement  

## Completed
- **SEC-001 (Security Audit & Hardening):**
  - Autentikasi sesi server-side (`scrypt` password hashing, HMAC-signed session token, cookie `HttpOnly; SameSite; Secure; Partitioned`).
  - Isolasi data pengguna pada SQLite privat (`.data/academate.sqlite`) dan penyimpanan unggahan privat (`.data/uploads/<userId>/`).
  - Validasi unggahan file dengan sanitasi path + pemeriksaan *magic bytes* (PDF/DOCX/PPTX/TXT/MD).
  - Pembatasan origin CORS, guard CSRF `Sec-Fetch-Site`, bounded rate limiter, dan sanitized production error handler.
  - Dependency audit (`bun audit`: 0 vulnerabilities).
- **BUG-001 (Landing Page & Login Routing):**
  - `/` publik menampilkan Landing Page tanpa memerlukan login.
  - `/login` menyediakan login email/kata sandi, registrasi akun baru, dan login 1-klik akun demo UBL.
  - `/dashboard` dilindungi guard autentikasi server-verified dengan redirect kembali pasca-login.
- **BUG-002 (Document Upload & Extraction):**
  - Progress transfer XHR riil (`0–100%` + bytes) terpisah dari status pemrosesan server (`Uploaded` → `Validating` → `Extracting` → `Completed`/`Failed`), disertai tombol Batal dan Coba Ulang.
  - Ekstraksi PDF deterministik per halaman via `pdfjs-dist` dan perbaikan XML self-closing tag DOCX/PPTX.
- **BUG-003 (AI Learning Assistant RAG End-to-End):**
  - Retrieval dan validasi kepemilikan dokumen dijalankan di server (`/api/ai/chat`) hanya pada dokumen `Completed` milik pengguna; terverifikasi dengan dokumen PDF dan DOCX valid beserta sitasi halaman/bagian.
- **BUG-004 (Smart Scanner OCR):**
  - Validasi MIME raster strict (`JPG`, `PNG`, `WEBP`), opsi pilih gambar terproses vs asli untuk OCR, tombol Coba Ulang OCR, Salin Teks, serta ekspor `.TXT` & `.MD` di luar ekspor PDF Mode 1.
- **FEAT-001 (Combined IPS & IPK Analytics Chart):**
  - Grafik garis gabungan responsif skala `0.00–4.00` menampilkan `IPS Semester` dan `IPK Kumulatif` berbobot SKS dalam satu chart dengan legenda, tooltip interaktif desktop/mobile, serta unit test `node:test`.

## Pending External Infrastructure (Production Deployment)
- Provisioning instance Managed PostgreSQL + `pgvector` (VPC privat, `sslmode=require`, Alembic migrations, dan automated PITR backups) saat deployment ke lingkungan produksi.
- Google OAuth 2.0 production client credentials & Google Cloud Storage private bucket.
- Integrasi resmi LMS Universitas Budi Luhur (menunggu akses API resmi kampus).

## Last Verification
- `tsc --noEmit`: Lulus (0 error).
- `npm run build` (`compile_applet`): Lulus.
- `npx --yes tsx --test`: 13/13 unit & security test lulus.
- `bun audit`: 0 vulnerabilities.
- Verifikasi browser Playwright (`1440×900` dan `390×844`): Landing, Login redirect, Upload PDF & DOCX, Scanner OCR + ekspor, dan Combined GPA Chart terverifikasi.
