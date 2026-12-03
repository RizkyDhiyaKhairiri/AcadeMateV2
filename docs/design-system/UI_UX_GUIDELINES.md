# AcadeMate — UI/UX & Responsive Design Guidelines

## 1. Filosofi Visual: Academic Future & Clean Minimalist
Antarmuka dirancang untuk menjaga fokus belajar mahasiswa tanpa kebisingan visual:
- **Kanvas Utama (60%):** Snow `#F8FAFC` dan putih `#FFFFFF` dengan hairline border `#E2E8F0`.
- **Struktur & Teks (30%):** Deep Navy `#172554` untuk identitas akademik, Ink `#0F172A` untuk tipografi utama, Slate `#475569` untuk teks sekunder.
- **Aksen Terarah (10%):** Academic Blue `#2563EB` untuk CTA utama dan tab aktif, serta Violet `#8B5CF6`, Teal `#14B8A6`, Amber `#F59E0B`, Coral `#EF4444` khusus untuk penanda semantik dan urgensi yang selalu disertai label teks.

## 2. Tipografi & Tabular Discipline
- **Display & Headings:** `Plus Jakarta Sans` (`font-semibold` / `font-bold`, `text-wrap: balance`).
- **Body Prose:** `DM Sans` (15px–16px, line-height 1.5–1.65).
- **Data Numerik & Teknis:** `JetBrains Mono` dengan `tabular-nums` pada seluruh skor IPK, SKS, NIM, jam kuliah, dan hitung mundur deadline.

## 3. Aturan Komponen & Anti-Slop
- Tidak menggunakan kapsul/pill statis bertumpuk untuk metadata (metadata menggunakan pemisah tipografi `·` atau `/`).
- Tidak menggunakan garis aksen tebal di sisi kiri kartu (`border-l-4`).
- Elevasi kartu tunggal (permukaan flat putih + border `1px solid #E2E8F0`), tanpa kartu bersarang di dalam kartu.
- Animasi transisi singkat (`<= 200ms`) dan menghormati `prefers-reduced-motion`.

## 4. Spesifikasi Responsif
- **Desktop (`>= 1024px`):** Sidebar kiri persisten (`256px`), top bar kontekstual 3-zona, grid multi-kolom.
- **Tablet (`640px–1023px`):** Sidebar dapat diciutkan / drawer, grid adaptif 2 kolom.
- **Mobile (`320px–639px`):** Layout 1 kolom, tabel diganti daftar kartu, AI chat fullscreen sadar-keyboard, scanner camera-first, dan Bottom Navigation 5 menu (`Home`, `AI`, `Planner`, `Files`, `Profile`) dengan touch target `>= 44×44px` serta `env(safe-area-inset-bottom)`.
