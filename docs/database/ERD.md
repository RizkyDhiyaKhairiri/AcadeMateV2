# AcadeMate — Entity Relationship Diagram & Database Specification

Dokumen ini mendefinisikan:
1. **Implementasi Aktif (Preview/Local Server):** SQLite privat (`node:sqlite`, `.data/academate.sqlite`) dengan WAL mode, `PRAGMA foreign_keys = ON`, dan isolasi kepemilikan `user_id`.
2. **Skema Relasional Target Produksi:** **PostgreSQL + pgvector** (dikelola melalui SQLAlchemy + Alembic + jaringan privat + SSL `sslmode=require`).

## 1. Entity Relationship Diagram (Mermaid)

```mermaid
erDiagram
    users ||--o{ sessions : authenticates
    users ||--|| workspaces : owns
    users ||--o{ documents : uploads
    users ||--o{ ai_usage_logs : generates
    documents ||--o{ document_chunks : splits_into
```

*(Target ekspansi PostgreSQL + pgvector juga memecah `workspaces` menjadi tabel ternormalisasi `student_profiles`, `courses`, `assignments`, `study_sessions`, `conversations`, `messages`, `semester_records`, `grade_entries`, dan `summaries`.)*

## 2. Spesifikasi Tabel Aktif (`server/db.ts`)

| Tabel | Kunci Utama | Kolom Penting & Indeks | Catatan Keamanan |
| :--- | :--- | :--- | :--- |
| `users` | `id (TEXT)` | `email (UNIQUE)`, `password_hash`, `nim`, `auth_provider`, `created_at` | Kata sandi di-hash dengan `scrypt` per-user salt |
| `sessions` | `token_hash (TEXT)` | `user_id (FK CASCADE)`, `expires_at`, indeks `idx_sessions_user_id` | Hanya hash SHA-256 token yang disimpan di DB |
| `workspaces` | `user_id (FK CASCADE)` | `payload_json`, `updated_at` | Isolasi ketat per `req.authUser.id` |
| `documents` | `id (TEXT)` | `user_id (FK CASCADE)`, `course_id`, `storage_path`, `stage`, `page_count`, `summaries_json` | `storage_path` mengarah ke `.data/uploads/<userId>/` (non-publik) |
| `document_chunks` | `id (TEXT)` | `document_id (FK CASCADE)`, `user_id (FK CASCADE)`, `page_or_section`, `chunk_index`, `content` | Indeks `(document_id, user_id)` mencegah akses silang antar akun |
| `ai_usage_logs` | `id (TEXT)` | `user_id (FK CASCADE)`, `endpoint`, `prompt_tokens`, `output_tokens`, `created_at` | Audit penggunaan API AI |

## 3. Catatan Keamanan & Backup Produksi PostgreSQL
- Wajib mengaktifkan TLS (`?sslmode=require`) dan membatasi akses port `5432` hanya melalui Private VPC / Cloud SQL Auth Proxy (tanpa eksposur `0.0.0.0/0`).
- Backup otomatis harian terenkripsi (*automated snapshots* + WAL PITR) untuk PostgreSQL produksi, serta endpoint ekspor mandiri `GET /api/account/backup` untuk pengguna.
