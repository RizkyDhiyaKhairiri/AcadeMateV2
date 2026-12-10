import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import {
  SEED_ASSIGNMENTS,
  SEED_CONVERSATIONS,
  SEED_COURSES,
  SEED_DOCUMENTS,
  SEED_PROFILE,
  SEED_SEMESTERS,
  SEED_STUDY_SESSIONS,
} from '../src/data/seedData.ts';
import type {
  Assignment,
  AuthUser,
  ChatConversation,
  Course,
  DocumentChunk,
  DocumentSummary,
  MaterialDocument,
  ProcessingStage,
  ScannedPage,
  SemesterRecord,
  StudentProfile,
  StudySession,
  SummaryDetailLevel,
} from '../src/types/academic.ts';

const { Pool } = pg;

export interface WorkspacePayload {
  profile: StudentProfile;
  courses: Course[];
  assignments: Assignment[];
  studySessions: StudySession[];
  conversations: ChatConversation[];
  semesters: SemesterRecord[];
  scannedPages: ScannedPage[];
}

export interface StoredUserRow {
  id: string;
  email: string;
  password_hash: string | null;
  name: string;
  nim: string;
  university: string;
  faculty: string;
  study_program: string;
  auth_provider: 'google' | 'campus_demo' | 'email';
  created_at: string;
  failed_attempts: number;
  locked_until: string | null; // epoch ms as string (bigint from pg)
}

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  throw new Error('DATABASE_URL belum diatur. Set variabel environment ini sebelum menjalankan server.');
}

const pool = new Pool({ connectionString: DATABASE_URL });

// File storage masih lokal (disk) — HANYA berfungsi di lingkungan dengan disk persisten
// (laptop, atau Render/SnapDeploy). Di Vercel serverless, folder ini TIDAK permanen.
const DATA_ROOT = path.resolve(process.cwd(), process.env.ACAD_STORAGE_DIR || '.data');
const UPLOADS_ROOT = path.resolve(DATA_ROOT, 'uploads');

function ensurePrivateStorageDirs(): void {
  fs.mkdirSync(DATA_ROOT, { recursive: true, mode: 0o700 });
  fs.mkdirSync(UPLOADS_ROOT, { recursive: true, mode: 0o700 });
}
ensurePrivateStorageDirs();

const LOCK_THRESHOLD = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000; // 15 menit

async function ensureSchema(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT,
      name TEXT NOT NULL,
      nim TEXT NOT NULL,
      university TEXT NOT NULL,
      faculty TEXT NOT NULL,
      study_program TEXT NOT NULL,
      auth_provider TEXT NOT NULL DEFAULT 'email',
      created_at TEXT NOT NULL,
      failed_attempts INTEGER NOT NULL DEFAULT 0,
      locked_until BIGINT
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at BIGINT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);

    CREATE TABLE IF NOT EXISTS workspaces (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      payload_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      course_id TEXT NOT NULL,
      title TEXT NOT NULL,
      file_name TEXT NOT NULL,
      file_type TEXT NOT NULL,
      file_size_bytes INTEGER NOT NULL,
      storage_path TEXT,
      stage TEXT NOT NULL,
      error_message TEXT,
      page_count INTEGER NOT NULL DEFAULT 1,
      offline_saved BOOLEAN NOT NULL DEFAULT true,
      summaries_json TEXT NOT NULL DEFAULT '{}',
      uploaded_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_documents_user_id ON documents(user_id);

    CREATE TABLE IF NOT EXISTS document_chunks (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      document_title TEXT NOT NULL,
      page_or_section TEXT NOT NULL,
      chunk_index INTEGER NOT NULL,
      content TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_chunks_doc_user ON document_chunks(document_id, user_id);

    CREATE TABLE IF NOT EXISTS ai_usage_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      endpoint TEXT NOT NULL,
      prompt_tokens INTEGER NOT NULL DEFAULT 0,
      output_tokens INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
  `);
}

export const DEMO_USER_ID = SEED_PROFILE.id;

export function getPrivateDataRoot(): string {
  return DATA_ROOT;
}

export function resolvePrivateUploadPath(userId: string, docId: string, ext: string): string {
  const safeUser = userId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeDoc = docId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeExt = ext.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
  const userDir = path.resolve(UPLOADS_ROOT, safeUser);
  if (!userDir.startsWith(UPLOADS_ROOT + path.sep)) {
    throw new Error('Jalur direktori penyimpanan tidak valid.');
  }
  fs.mkdirSync(userDir, { recursive: true, mode: 0o700 });
  const target = path.resolve(userDir, `${safeDoc}.${safeExt}`);
  if (!target.startsWith(userDir + path.sep)) {
    throw new Error('Jalur berkas penyimpanan tidak valid.');
  }
  return target;
}

export function savePrivateUploadedBytes(userId: string, docId: string, ext: string, buffer: Buffer): string {
  const target = resolvePrivateUploadPath(userId, docId, ext);
  fs.writeFileSync(target, buffer, { mode: 0o600 });
  return path.relative(DATA_ROOT, target);
}

export function deletePrivateUploadedFile(storagePath: string | null | undefined): void {
  if (!storagePath) return;
  const resolved = path.resolve(DATA_ROOT, storagePath);
  if (!resolved.startsWith(UPLOADS_ROOT + path.sep)) return;
  try {
    if (fs.existsSync(resolved)) fs.unlinkSync(resolved);
  } catch {
    // Ignore file cleanup failure after DB record removal
  }
}

export function rowToAuthUser(row: StoredUserRow): AuthUser {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    nim: row.nim,
    university: row.university,
    faculty: row.faculty,
    studyProgram: row.study_program,
    authProvider: row.auth_provider,
  };
}

export async function ensureDemoSeeded(): Promise<void> {
  const existing = await pool.query('SELECT id FROM users WHERE id = $1', [DEMO_USER_ID]);
  if (existing.rows.length > 0) return;

  const now = new Date().toISOString();
  await pool.query(
    `INSERT INTO users (id, email, password_hash, name, nim, university, faculty, study_program, auth_provider, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [
      SEED_PROFILE.id,
      SEED_PROFILE.email.toLowerCase(),
      null,
      SEED_PROFILE.name,
      SEED_PROFILE.nim,
      SEED_PROFILE.university,
      SEED_PROFILE.faculty,
      SEED_PROFILE.studyProgram,
      'campus_demo',
      now,
    ]
  );

  const initialWorkspace: WorkspacePayload = {
    profile: SEED_PROFILE,
    courses: SEED_COURSES,
    assignments: SEED_ASSIGNMENTS,
    studySessions: SEED_STUDY_SESSIONS,
    conversations: SEED_CONVERSATIONS,
    semesters: SEED_SEMESTERS,
    scannedPages: [],
  };
  await pool.query(
    `INSERT INTO workspaces (user_id, payload_json, updated_at) VALUES ($1,$2,$3)`,
    [DEMO_USER_ID, JSON.stringify(initialWorkspace), now]
  );

  for (const doc of SEED_DOCUMENTS) {
    await pool.query(
      `INSERT INTO documents (id, user_id, course_id, title, file_name, file_type, file_size_bytes, storage_path, stage, error_message, page_count, offline_saved, summaries_json, uploaded_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
      [
        doc.id, DEMO_USER_ID, doc.courseId, doc.title, doc.fileName, doc.fileType,
        doc.fileSizeBytes, null, doc.stage, null, doc.pageCount,
        doc.offlineSaved, JSON.stringify(doc.summaries ?? {}), doc.uploadedAt,
      ]
    );
    for (const chunk of doc.chunks) {
      await pool.query(
        `INSERT INTO document_chunks (id, document_id, user_id, document_title, page_or_section, chunk_index, content)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [`${DEMO_USER_ID}:${chunk.id}`, doc.id, DEMO_USER_ID, chunk.documentTitle, chunk.pageOrSection, chunk.chunkIndex, chunk.content]
      );
    }
  }
}

await ensureSchema();
await ensureDemoSeeded();

export async function findUserByEmail(email: string): Promise<StoredUserRow | null> {
  const res = await pool.query('SELECT * FROM users WHERE email = $1', [email.trim().toLowerCase()]);
  return (res.rows[0] as StoredUserRow) ?? null;
}

export async function findUserById(userId: string): Promise<StoredUserRow | null> {
  const res = await pool.query('SELECT * FROM users WHERE id = $1', [userId]);
  return (res.rows[0] as StoredUserRow) ?? null;
}

export async function createUserAccount(input: {
  email: string;
  passwordHash: string;
  name: string;
  nim: string;
  studyProgram: string;
}): Promise<StoredUserRow> {
  const userId = `stu-${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  const cleanEmail = input.email.trim().toLowerCase();
  const cleanName = input.name.trim().slice(0, 100);
  const cleanNim = input.nim.trim().slice(0, 32) || '2511500000';
  const cleanProgram = input.studyProgram.trim().slice(0, 100) || 'Teknik Informatika (S1)';

  await pool.query(
    `INSERT INTO users (id, email, password_hash, name, nim, university, faculty, study_program, auth_provider, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [userId, cleanEmail, input.passwordHash, cleanName, cleanNim, 'Universitas Budi Luhur', 'Fakultas Teknologi Informasi', cleanProgram, 'email', now]
  );

  const starterProfile: StudentProfile = {
    id: userId,
    name: cleanName,
    email: cleanEmail,
    nim: cleanNim,
    university: 'Universitas Budi Luhur',
    faculty: 'Fakultas Teknologi Informasi',
    studyProgram: cleanProgram,
    currentSemester: 1,
    targetIpk: 3.75,
    authProvider: 'email',
  };
  const starterWorkspace: WorkspacePayload = {
    profile: starterProfile,
    courses: [],
    assignments: [],
    studySessions: [],
    conversations: [],
    semesters: [{ id: `sem-${Date.now()}`, semesterNumber: 1, label: 'Semester 1', courses: [] }],
    scannedPages: [],
  };
  await pool.query(
    `INSERT INTO workspaces (user_id, payload_json, updated_at) VALUES ($1,$2,$3)`,
    [userId, JSON.stringify(starterWorkspace), now]
  );

  return (await findUserById(userId))!;
}

// ---------- Lockout login (brute-force protection) ----------

export async function recordFailedLogin(userId: string): Promise<{ lockedUntil: number | null }> {
  const res = await pool.query(
    `UPDATE users SET failed_attempts = failed_attempts + 1 WHERE id = $1 RETURNING failed_attempts`,
    [userId]
  );
  const attempts = res.rows[0]?.failed_attempts ?? 0;
  if (attempts >= LOCK_THRESHOLD) {
    const lockedUntil = Date.now() + LOCK_DURATION_MS;
    await pool.query(
      `UPDATE users SET locked_until = $1, failed_attempts = 0 WHERE id = $2`,
      [lockedUntil, userId]
    );
    return { lockedUntil };
  }
  return { lockedUntil: null };
}

export async function resetLoginAttempts(userId: string): Promise<void> {
  await pool.query('UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = $1', [userId]);
}

// ---------- Sessions ----------

export async function createSessionRecord(userId: string, tokenHash: string, ttlMs: number): Promise<void> {
  const nowIso = new Date().toISOString();
  const expiresAt = Date.now() + ttlMs;
  await pool.query('DELETE FROM sessions WHERE expires_at <= $1', [Date.now()]);
  await pool.query(
    `INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES ($1,$2,$3,$4)`,
    [tokenHash, userId, expiresAt, nowIso]
  );
}

export async function findUserBySessionTokenHash(tokenHash: string): Promise<StoredUserRow | null> {
  const res = await pool.query(
    `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = $1 AND s.expires_at > $2`,
    [tokenHash, Date.now()]
  );
  return (res.rows[0] as StoredUserRow) ?? null;
}

export async function deleteSessionByTokenHash(tokenHash: string): Promise<void> {
  await pool.query('DELETE FROM sessions WHERE token_hash = $1', [tokenHash]);
}

// ---------- Workspace ----------

export async function getWorkspaceForUser(userId: string): Promise<WorkspacePayload> {
  const res = await pool.query('SELECT payload_json FROM workspaces WHERE user_id = $1', [userId]);
  if (res.rows[0]) {
    return JSON.parse(res.rows[0].payload_json) as WorkspacePayload;
  }
  const user = await findUserById(userId);
  const fallback: WorkspacePayload = {
    profile: {
      id: userId,
      name: user?.name ?? 'Mahasiswa',
      email: user?.email ?? '',
      nim: user?.nim ?? '',
      university: user?.university ?? 'Universitas Budi Luhur',
      faculty: user?.faculty ?? 'Fakultas Teknologi Informasi',
      studyProgram: user?.study_program ?? 'Teknik Informatika (S1)',
      currentSemester: 1,
      targetIpk: 3.75,
      authProvider: user?.auth_provider ?? 'email',
    },
    courses: [],
    assignments: [],
    studySessions: [],
    conversations: [],
    semesters: [],
    scannedPages: [],
  };
  await saveWorkspaceForUser(userId, fallback);
  return fallback;
}

export async function saveWorkspaceForUser(userId: string, payload: WorkspacePayload): Promise<void> {
  const safePayload: WorkspacePayload = { ...payload, profile: { ...payload.profile, id: userId } };
  await pool.query(
    `INSERT INTO workspaces (user_id, payload_json, updated_at) VALUES ($1,$2,$3)
     ON CONFLICT (user_id) DO UPDATE SET payload_json = EXCLUDED.payload_json, updated_at = EXCLUDED.updated_at`,
    [userId, JSON.stringify(safePayload), new Date().toISOString()]
  );
}

export async function resetDemoWorkspaceForUser(userId: string): Promise<WorkspacePayload> {
  if (userId !== DEMO_USER_ID) {
    return getWorkspaceForUser(userId);
  }

  const existingDocs = await pool.query('SELECT storage_path FROM documents WHERE user_id = $1', [userId]);
  for (const row of existingDocs.rows as Array<{ storage_path: string | null }>) {
    deletePrivateUploadedFile(row.storage_path);
  }
  await pool.query('DELETE FROM document_chunks WHERE user_id = $1', [userId]);
  await pool.query('DELETE FROM documents WHERE user_id = $1', [userId]);

  for (const doc of SEED_DOCUMENTS) {
    await pool.query(
      `INSERT INTO documents (id, user_id, course_id, title, file_name, file_type, file_size_bytes, storage_path, stage, error_message, page_count, offline_saved, summaries_json, uploaded_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
      [
        doc.id, DEMO_USER_ID, doc.courseId, doc.title, doc.fileName, doc.fileType,
        doc.fileSizeBytes, null, doc.stage, null, doc.pageCount,
        doc.offlineSaved, JSON.stringify(doc.summaries ?? {}), doc.uploadedAt,
      ]
    );
    for (const chunk of doc.chunks) {
      await pool.query(
        `INSERT INTO document_chunks (id, document_id, user_id, document_title, page_or_section, chunk_index, content)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [`${DEMO_USER_ID}:${chunk.id}`, doc.id, DEMO_USER_ID, chunk.documentTitle, chunk.pageOrSection, chunk.chunkIndex, chunk.content]
      );
    }
  }

  const reset: WorkspacePayload = {
    profile: SEED_PROFILE,
    courses: SEED_COURSES,
    assignments: SEED_ASSIGNMENTS,
    studySessions: SEED_STUDY_SESSIONS,
    conversations: SEED_CONVERSATIONS,
    semesters: SEED_SEMESTERS,
    scannedPages: [],
  };
  await saveWorkspaceForUser(userId, reset);
  return reset;
}

// ---------- Documents ----------

export async function upsertDocumentForUser(
  userId: string,
  doc: MaterialDocument,
  storagePath: string | null = null
): Promise<void> {
  await pool.query(
    `INSERT INTO documents (
       id, user_id, course_id, title, file_name, file_type, file_size_bytes,
       storage_path, stage, error_message, page_count, offline_saved, summaries_json, uploaded_at
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
     ON CONFLICT (id) DO UPDATE SET
       course_id = EXCLUDED.course_id,
       title = EXCLUDED.title,
       file_name = EXCLUDED.file_name,
       file_type = EXCLUDED.file_type,
       file_size_bytes = EXCLUDED.file_size_bytes,
       storage_path = COALESCE(EXCLUDED.storage_path, documents.storage_path),
       stage = EXCLUDED.stage,
       error_message = EXCLUDED.error_message,
       page_count = EXCLUDED.page_count,
       offline_saved = EXCLUDED.offline_saved,
       summaries_json = EXCLUDED.summaries_json
     WHERE documents.user_id = EXCLUDED.user_id`,
    [
      doc.id, userId, doc.courseId, doc.title, doc.fileName, doc.fileType, doc.fileSizeBytes,
      storagePath, doc.stage, doc.errorMessage ?? null, doc.pageCount, doc.offlineSaved,
      JSON.stringify(doc.summaries ?? {}), doc.uploadedAt,
    ]
  );

  await pool.query('DELETE FROM document_chunks WHERE document_id = $1 AND user_id = $2', [doc.id, userId]);

  for (const chunk of doc.chunks) {
    await pool.query(
      `INSERT INTO document_chunks (id, document_id, user_id, document_title, page_or_section, chunk_index, content)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [`${userId}:${chunk.id}`, doc.id, userId, chunk.documentTitle, chunk.pageOrSection, chunk.chunkIndex, chunk.content]
    );
  }
}

export async function listDocumentsForUser(userId: string): Promise<MaterialDocument[]> {
  const docRes = await pool.query('SELECT * FROM documents WHERE user_id = $1 ORDER BY uploaded_at DESC', [userId]);
  const chunkRes = await pool.query('SELECT * FROM document_chunks WHERE user_id = $1 ORDER BY chunk_index ASC', [userId]);

  const chunksByDoc = new Map<string, DocumentChunk[]>();
  for (const ch of chunkRes.rows) {
    const arr = chunksByDoc.get(ch.document_id) ?? [];
    arr.push({
      id: String(ch.id).replace(`${userId}:`, ''),
      documentId: ch.document_id,
      documentTitle: ch.document_title,
      pageOrSection: ch.page_or_section,
      chunkIndex: ch.chunk_index,
      content: ch.content,
    });
    chunksByDoc.set(ch.document_id, arr);
  }

  return docRes.rows.map((row: any) => ({
    id: row.id,
    courseId: row.course_id,
    title: row.title,
    fileName: row.file_name,
    fileType: row.file_type as MaterialDocument['fileType'],
    fileSizeBytes: row.file_size_bytes,
    uploadedAt: row.uploaded_at,
    stage: row.stage as ProcessingStage,
    errorMessage: row.error_message ?? undefined,
    pageCount: row.page_count,
    chunks: chunksByDoc.get(row.id) ?? [],
    summaries: JSON.parse(row.summaries_json || '{}') as Partial<Record<SummaryDetailLevel, DocumentSummary>>,
    offlineSaved: Boolean(row.offline_saved),
  }));
}

export async function getDocumentForUser(userId: string, documentId: string): Promise<MaterialDocument | null> {
  const docRes = await pool.query('SELECT * FROM documents WHERE id = $1 AND user_id = $2', [documentId, userId]);
  const doc = docRes.rows[0];
  if (!doc) return null;

  const chunkRes = await pool.query(
    'SELECT * FROM document_chunks WHERE document_id = $1 AND user_id = $2 ORDER BY chunk_index ASC',
    [documentId, userId]
  );

  return {
    id: doc.id,
    courseId: doc.course_id,
    title: doc.title,
    fileName: doc.file_name,
    fileType: doc.file_type as MaterialDocument['fileType'],
    fileSizeBytes: doc.file_size_bytes,
    uploadedAt: doc.uploaded_at,
    stage: doc.stage as ProcessingStage,
    errorMessage: doc.error_message ?? undefined,
    pageCount: doc.page_count,
    chunks: chunkRes.rows.map((ch: any) => ({
      id: String(ch.id).replace(`${userId}:`, ''),
      documentId: ch.document_id,
      documentTitle: ch.document_title,
      pageOrSection: ch.page_or_section,
      chunkIndex: ch.chunk_index,
      content: ch.content,
    })),
    summaries: JSON.parse(doc.summaries_json || '{}') as Partial<Record<SummaryDetailLevel, DocumentSummary>>,
    offlineSaved: Boolean(doc.offline_saved),
  };
}

export async function updateDocumentSummaryForUser(
  userId: string,
  documentId: string,
  summary: DocumentSummary
): Promise<MaterialDocument | null> {
  const doc = await getDocumentForUser(userId, documentId);
  if (!doc) return null;
  const nextSummaries = { ...doc.summaries, [summary.detailLevel]: summary };
  await pool.query(
    `UPDATE documents SET summaries_json = $1, stage = 'Completed' WHERE id = $2 AND user_id = $3`,
    [JSON.stringify(nextSummaries), documentId, userId]
  );
  return getDocumentForUser(userId, documentId);
}

export async function patchDocumentForUser(
  userId: string,
  documentId: string,
  patch: { offlineSaved?: boolean; title?: string; courseId?: string }
): Promise<MaterialDocument | null> {
  const existing = await getDocumentForUser(userId, documentId);
  if (!existing) return null;

  await pool.query(
    `UPDATE documents SET offline_saved = $1, title = $2, course_id = $3 WHERE id = $4 AND user_id = $5`,
    [
      patch.offlineSaved !== undefined ? patch.offlineSaved : existing.offlineSaved,
      patch.title !== undefined ? patch.title.trim().slice(0, 160) : existing.title,
      patch.courseId !== undefined ? patch.courseId : existing.courseId,
      documentId,
      userId,
    ]
  );
  return getDocumentForUser(userId, documentId);
}

export async function deleteDocumentForUser(userId: string, documentId: string): Promise<boolean> {
  const row = await pool.query('SELECT storage_path FROM documents WHERE id = $1 AND user_id = $2', [documentId, userId]);
  if (!row.rows[0]) return false;

  const result = await pool.query('DELETE FROM documents WHERE id = $1 AND user_id = $2', [documentId, userId]);
  if ((result.rowCount ?? 0) > 0) {
    deletePrivateUploadedFile(row.rows[0].storage_path);
    return true;
  }
  return false;
}

export async function logAiUsage(
  userId: string,
  endpoint: string,
  promptTokens: number,
  outputTokens: number
): Promise<void> {
  await pool.query(
    `INSERT INTO ai_usage_logs (id, user_id, endpoint, prompt_tokens, output_tokens, created_at) VALUES ($1,$2,$3,$4,$5,$6)`,
    [crypto.randomUUID(), userId, endpoint, promptTokens, outputTokens, new Date().toISOString()]
  );
}