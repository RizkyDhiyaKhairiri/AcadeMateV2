# AcadeMate — Software Requirements Specification (SRS)

## 1. Kebutuhan Fungsional (Functional Requirements)

### FR-01: Academic Overview Dashboard
- Menampilkan ringkasan KPI: IPK kumulatif, total SKS tempuh, tugas aktif, dan jadwal hari ini.
- Menampilkan daftar prioritas deadline terurut otomatis berdasarkan skor urgensi deterministik.
- Menyediakan shortcut langsung ke AI Learning Assistant, Upload Dokumen, dan Smart Scanner.

### FR-02: AI Learning Assistant & RAG Q&A
- Mendukung 6 mode belajar: Tanya Jawab (`qa`), Bahasa Sederhana (`simple`), Langkah Bertahap (`step_by_step`), Latihan Soal (`quiz`), Kartu Belajar (`flashcards`), dan Sitasi Akademik (`citation`).
- Mengambil potongan teks relevan (chunk retrieval) dari dokumen yang dipilih mahasiswa.
- Menyertakan sitasi sumber (judul dokumen dan nomor halaman/slide) di bawah jawaban.
- Menampilkan status grounding (`Grounded`, `Mixed`, `General`) dan menangani error/retry dengan jujur jika API key belum tersedia atau terjadi batas kuota.

### FR-03: Document Upload & AI Summarizer
- Validasi sisi server untuk tipe file (`.pdf`, `.docx`, `.pptx`, `.txt`, `.md`) dan ukuran maksimal `15 MB`.
- Menampilkan status pemrosesan nyata: `Uploaded` -> `Validating` -> `Extracting` -> `Analyzing with Gemini` -> `Generating summary` -> `Completed` / `Failed`.
- Menghasilkan ringkasan terstruktur: Overview, Rangkuman Per Bab, Konsep Penting, Istilah & Definisi, Rumus (bila ada), dan Kesimpulan.
- Mendukung ekspor ringkasan ke Markdown.

### FR-04: Academic Management & Smart Planner
- CRUD Mata Kuliah (Kode, Nama, SKS, Dosen, Ruangan, Hari, Jam).
- CRUD Tugas & Ujian dengan perhitungan skor urgensi deterministik (`computeUrgencyScore`).
- Study Planner harian untuk alokasi blok belajar.
- Di viewport mobile, tabel jadwal dan tugas otomatis beralih menjadi daftar kartu satu kolom.

### FR-05: Deterministic GPA & Analytics
- Menghitung IPS per semester dan IPK kumulatif menggunakan skala bobot 4.00 (`A=4.00`, `A-=3.75`, `B+=3.50`, `B=3.00`, `B-=2.75`, `C+=2.50`, `C=2.00`, `D=1.00`, `E=0.00`).
- Simulasi Target IPK menampilkan IPS minimal yang dibutuhkan pada semester berikutnya serta status kelayakan (`feasible` / melebihi 4.00).

### FR-06: Smart Document Scanner
- Mendukung pengambilan gambar via kamera (`getUserMedia`) maupun unggah galeri.
- Menyediakan pratinjau penyesuaian tepi halaman (crop inset), peningkatan kontras, grayscale, dan hitam-putih dokumen.
- Mendukung antrean multi-halaman dan ekspor langsung menjadi berkas PDF multi-halaman.
- Menyediakan OCR opsional berbasis Gemini dengan pemisahan visual tegas antara **Hasil Scan Gambar** dan **Teks OCR (Dapat Diedit)** serta catatan potensi kekeliruan OCR.

## 2. Kebutuhan Non-Fungsional (Non-Functional Requirements)
- **Keamanan:** `GEMINI_API_KEY` hanya berada di environment server (`process.env`). Validasi file, pembatasan ukuran upload, rate limiting `40 req/menit`, dan isolasi jalur pembacaan dokumentasi (`/api/docs/:slug`).
- **Aksesibilitas:** Kontras minimal WCAG AA, navigasi keyboard, `focus-visible`, dukungan `prefers-reduced-motion`, dan touch target mobile `>= 44px`.
- **Performa:** Angka metrik menggunakan `tabular-nums`, pemuatan aset ringan, tanpa polling palsu.
