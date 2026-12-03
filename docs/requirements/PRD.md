# AcadeMate — Product Requirements Document (PRD)

**Versi:** 1.0 (MVP Foundation)  
**Produk:** AcadeMate — AI-Powered Academic Productivity Platform  
**Tagline:** *"Your Academic Journey, Powered by AI."*  
**Target Awal:** Mahasiswa Universitas Budi Luhur (Fakultas Teknologi Informasi & lintas fakultas)

---

## 1. Latar Belakang & Masalah Pengguna
Mahasiswa menghadapi empat tantangan utama dalam satu semester:
1. **Materi kuliah tersebar dan padat** (PDF modul dosen, slide PPTX, dokumen DOCX) yang sulit diringkas cepat menjelang kuis/ujian.
2. **Kebutuhan pemahaman konsep adaptif** — mahasiswa sering membutuhkan penjelasan ulang dengan bahasa sederhana, langkah bertahap, contoh soal, dan flashcards yang tetap terikat pada bahan ajar kampus.
3. **Manajemen deadline dan jadwal kuliah** yang terpecah antara portal akademik, grup pesan, dan catatan pribadi.
4. **Pemantauan IP/IPK** dan simulasi target nilai sering dilakukan secara manual tanpa transparansi perhitungan SKS.

## 2. Visi & Tujuan Produk
Membangun satu ekosistem belajar akademik yang terorganisasi, responsif lintas perangkat (desktop hingga smartphone 320px+), dan didukung kecerdasan buatan Google Gemini secara aman di sisi server.

## 3. Ruang Lingkup MVP & Prioritas
- **P0 (Core MVP):** Academic Dashboard, AI Learning Assistant (Q&A, Simple Explanation, Step-by-Step, Quiz, Flashcards, Citations), Document Upload & Extraction (PDF/DOCX/PPTX/TXT), AI Document Summarizer (Short/Medium/Detailed + Bab + Konsep + Definisi + Rumus), Academic Planner & Deadline Prioritization, Responsive Layout (Desktop Sidebar + Mobile 5-Tab Bottom Navigation).
- **P1 (Academic Intelligence):** Deterministic GPA Calculator (IPS/IPK), Target IPK Simulator, Academic Trajectory Visualization, Study Strategy Recommendations.
- **P2 (Extended Features):** Smart Document Scanner (Camera & Gallery, Perspective/Crop/Contrast Enhancement, Multi-page PDF Export, Optional Gemini OCR dengan peringatan akurasi), Export Study Report, Offline Saved Materials.
- **P3 (Future Integration):** Official Campus LMS Adapter (menunggu API resmi / LTI 1.3 / Campus SSO Universitas Budi Luhur; tanpa scraping dan tanpa menyimpan kata sandi LMS).

## 4. Kriteria Keberhasilan (Acceptance Criteria)
1. Mahasiswa dapat mengunggah dokumen kuliah, melihat hasil ekstraksi segmen halaman/slide, dan merangkum dalam 3 tingkat kedalaman.
2. Mahasiswa dapat bertanya ke AI Assistant dengan konteks dokumen terpilih dan menerima jawaban beserta rujukan halaman/bagian serta pemisahan tegas antara fakta materi dan pengetahuan umum.
3. Perhitungan IPS, IPK, simulasi target IPK, dan skor urgensi deadline berjalan 100% deterministik di modul teruji tanpa mengandalkan LLM.
4. Antarmuka dapat digunakan penuh pada layar `360px–390px` (mobile), `768px` (tablet), dan `1440px` (desktop) dengan touch target minimal `44×44px` di mobile.
