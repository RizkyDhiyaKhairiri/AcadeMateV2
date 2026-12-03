# AcadeMate — Software Architecture Document (SAD)

## 1. Gambaran Umum Arsitektur
AcadeMate memisahkan lapisan presentasi klien, logika domain deterministik, persistensi SQLite privat di server (untuk runtime preview/local) serta layanan server-side untuk pemrosesan dokumen dan integrasi Google Gemini API.

```
[Browser Client: React 19 + TypeScript + Tailwind v4 + Motion]
   ├── Public Routes (/ Landing Page, /login Auth)
   ├── Protected Route (/dashboard/* via Server-Verified Session)
   ├── Feature Modules (dashboard, assistant, materials, planner, gpa, scanner, profile)
   └── Deterministic Pure Engines (src/lib/gpa.ts, planner.ts, rag.ts, lmsAdapter.ts)
          │
          ▼  Authenticated REST API (/api/* + HttpOnly Cookie / Bearer)
[Backend Server: Node.js + Express + Multer + JSZip + pdfjs-dist]
   ├── Auth & Session Security (server/auth.ts: scrypt + HMAC SHA-256 + Cookie/Bearer)
   ├── Private Storage & DB (server/db.ts: node:sqlite .data/academate.sqlite + .data/uploads/<userId>/)
   ├── File Validation & Extraction (Magic Bytes + pdfjs-dist + OOXML parser)
   ├── Strict CORS Allowlist + Sliding-Window Rate Limiter + Sanitized Errors
   └── Centralized Gemini Service (server/gemini.ts -> @google/genai gemini-4-hydrogen / fallback gemini-3.1-flash-lite)
```

## 2. Keputusan Arsitektural Utama
1. **Pemisahan AI vs Logika Deterministik:** Seluruh kalkulasi IP/IPK (termasuk IPK kumulatif berbobot SKS per semester pada grafik gabungan), proyeksi target IPK, dan peringkat urgensi tugas dieksekusi oleh fungsi TypeScript murni yang diuji melalui `node:test`. LLM tidak pernah diberi otoritas menghitung nilai numerik akademik.
2. **Server-Side AI Proxy & Timeout Guard:** Seluruh panggilan `@google/genai` dilakukan dari `server/gemini.ts` menggunakan `gemini-4-hydrogen` dengan fallback `gemini-3.1-flash-lite` bila terjadi kuota/timeout transien, tervalidasi melalui schema JSON (`Type`), dan tanpa membocorkan raw error upstream ke klien.
3. **Autentikasi & Isolasi Kepemilikan Data (`SEC-001`):**
   - Kata sandi di-hash dengan `scrypt` + salt acak 16-byte (`timingSafeEqual`).
   - Setiap dokumen, chunk RAG, rangkuman, dan workspace terikat ke `user_id` di server. Endpoint AI (`/api/ai/chat`, `/api/ai/summarize`) hanya mengambil chunk milik pengguna yang sudah berstatus `Completed` langsung dari database server.
   - Biner unggahan disimpan di direktori privat `.data/uploads/<userId>/` di luar `dist/` dan `public/` dengan izin `0o700`/`0o600`.
4. **Ekstraksi Dokumen Terstruktur (`BUG-002`):**
   - Validasi *magic bytes* di server menolak file palsu (misalnya teks biasa yang diganti ekstensi `.pdf`/`.docx`).
   - `.pdf` diekstrak secara deterministik per halaman dengan `pdfjs-dist` (`[Halaman N]`), dan hanya memakai Gemini multimodal jika PDF tidak memiliki layer teks (scan gambar).
   - `.docx` & `.pptx` membersihkan tag self-closing (`<w:p/>`, `<a:p/>`) sebelum ekstraksi XML.
5. **LMS Adapter Pattern:** `src/lib/lmsAdapter.ts` mendefinisikan antarmuka `LmsAdapter` sehingga MVP menggunakan `ManualLmsAdapter`, sedangkan integrasi resmi Universitas Budi Luhur (`OfficialCampusLmsAdapter`) dapat dipasang tanpa mengubah logika bisnis akademik.

## 3. Target Deployment Produksi (Roadmap)
- **Frontend:** Vercel / Cloud Run Static Edge
- **Backend API & Workers:** Google Cloud Run + Redis/ARQ
- **Database & Vector Search:** Managed PostgreSQL + `pgvector` dengan SSL wajib (`sslmode=require`, jaringan privat VPC, lihat `docs/database/ERD.md`)
- **Object Storage:** Private Bucket (Google Cloud Storage / Supabase Storage)
