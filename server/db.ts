import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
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
}

const DATA_ROOT = path.resolve(process.cwd(), process.env.ACAD_STORAGE_DIR || '.data');
const UPLOADS_ROOT = path.resolve(DATA_ROOT, 'uploads');
const DB_PATH = path.resolve(DATA_ROOT, 'academate.sqlite');

function ensurePrivateStorageDirs(): void {
  fs.mkdirSync(DATA_ROOT, { recursive: true, mode: 0o700 });
  fs.mkdirSync(UPLOADS_ROOT, { recursive: true, mode: 0o700 });
}

ensurePrivateStorageDirs();

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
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
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL,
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
    offline_saved INTEGER NOT NULL DEFAULT 1,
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
  if (!resolved.startsWith(UPLOADS_ROOT + path.sep)) {
    return;
  }
  try {
    if (fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
    }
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

export function ensureDemoSeeded(): void {
  const existing = db
    .prepare('SELECT id FROM users WHERE id = ?')
    .get(DEMO_USER_ID) as { id: string } | undefined;

  if (existing) {
    return;
  }

  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO users (id, email, password_hash, name, nim, university, faculty, study_program, auth_provider, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    SEED_PROFILE.id,
    SEED_PROFILE.email.toLowerCase(),
    null,
    SEED_PROFILE.name,
    SEED_PROFILE.nim,
    SEED_PROFILE.university,
    SEED_PROFILE.faculty,
    SEED_PROFILE.studyProgram,
    'campus_demo',
    now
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

  db.prepare(`
    INSERT INTO workspaces (user_id, payload_json, updated_at)
    VALUES (?, ?, ?)
  `).run(DEMO_USER_ID, JSON.stringify(initialWorkspace), now);

  const insertDoc = db.prepare(`
    INSERT INTO documents (id, user_id, course_id, title, file_name, file_type, file_size_bytes, storage_path, stage, error_message, page_count, offline_saved, summaries_json, uploaded_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertChunk = db.prepare(`
    INSERT INTO document_chunks (id, document_id, user_id, document_title, page_or_section, chunk_index, content)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  for (const doc of SEED_DOCUMENTS) {
    insertDoc.run(
      doc.id,
      DEMO_USER_ID,
      doc.courseId,
      doc.title,
      doc.fileName,
      doc.fileType,
      doc.fileSizeBytes,
      null,
      doc.stage,
      null,
      doc.pageCount,
      doc.offlineSaved ? 1 : 0,
      JSON.stringify(doc.summaries ?? {}),
      doc.uploadedAt
    );

    for (const chunk of doc.chunks) {
      insertChunk.run(
        `${DEMO_USER_ID}:${chunk.id}`,
        doc.id,
        DEMO_USER_ID,
        chunk.documentTitle,
        chunk.pageOrSection,
        chunk.chunkIndex,
        chunk.content
      );
    }
  }
}

ensureDemoSeeded();

export function findUserByEmail(email: string): StoredUserRow | null {
  const row = db
    .prepare('SELECT * FROM users WHERE email = ?')
    .get(email.trim().toLowerCase()) as StoredUserRow | undefined;
  return row ?? null;
}

export function findUserById(userId: string): StoredUserRow | null {
  const row = db
    .prepare('SELECT * FROM users WHERE id = ?')
    .get(userId) as StoredUserRow | undefined;
  return row ?? null;
}

export function createUserAccount(input: {
  email: string;
  passwordHash: string;
  name: string;
  nim: string;
  studyProgram: string;
}): StoredUserRow {
  const userId = `stu-${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  const cleanEmail = input.email.trim().toLowerCase();
  const cleanName = input.name.trim().slice(0, 100);
  const cleanNim = input.nim.trim().slice(0, 32) || '2511500000';
  const cleanProgram = input.studyProgram.trim().slice(0, 100) || 'Teknik Informatika (S1)';

  db.prepare(`
    INSERT INTO users (id, email, password_hash, name, nim, university, faculty, study_program, auth_provider, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    userId,
    cleanEmail,
    input.passwordHash,
    cleanName,
    cleanNim,
    'Universitas Budi Luhur',
    'Fakultas Teknologi Informasi',
    cleanProgram,
    'email',
    now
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
    semesters: [
      {
        id: `sem-${Date.now()}`,
        semesterNumber: 1,
        label: 'Semester 1',
        courses: [],
      },
    ],
    scannedPages: [],
  };

  db.prepare(`
    INSERT INTO workspaces (user_id, payload_json, updated_at)
    VALUES (?, ?, ?)
  `).run(userId, JSON.stringify(starterWorkspace), now);

  return findUserById(userId)!;
}

export function createSessionRecord(userId: string, tokenHash: string, ttlMs: number): void {
  const nowIso = new Date().toISOString();
  const expiresAt = Date.now() + ttlMs;
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now());
  db.prepare(`
    INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
    VALUES (?, ?, ?, ?)
  `).run(tokenHash, userId, expiresAt, nowIso);
}

export function findUserBySessionTokenHash(tokenHash: string): StoredUserRow | null {
  const row = db
    .prepare(`
      SELECT u.*
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.expires_at > ?
    `)
    .get(tokenHash, Date.now()) as StoredUserRow | undefined;
  return row ?? null;
}

export function deleteSessionByTokenHash(tokenHash: string): void {
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
}

export function getWorkspaceForUser(userId: string): WorkspacePayload {
  const row = db
    .prepare('SELECT payload_json FROM workspaces WHERE user_id = ?')
    .get(userId) as { payload_json: string } | undefined;

  if (row) {
    return JSON.parse(row.payload_json) as WorkspacePayload;
  }

  const user = findUserById(userId);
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
  saveWorkspaceForUser(userId, fallback);
  return fallback;
}

export function saveWorkspaceForUser(userId: string, payload: WorkspacePayload): void {
  const safePayload: WorkspacePayload = {
    ...payload,
    profile: {
      ...payload.profile,
      id: userId,
    },
  };
  db.prepare(`
    INSERT INTO workspaces (user_id, payload_json, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET payload_json = excluded.payload_json, updated_at = excluded.updated_at
  `).run(userId, JSON.stringify(safePayload), new Date().toISOString());
}

export function resetDemoWorkspaceForUser(userId: string): WorkspacePayload {
  if (userId !== DEMO_USER_ID) {
    return getWorkspaceForUser(userId);
  }

  const existingDocs = db
    .prepare('SELECT storage_path FROM documents WHERE user_id = ?')
    .all(userId) as Array<{ storage_path: string | null }>;
  for (const row of existingDocs) {
    deletePrivateUploadedFile(row.storage_path);
  }
  db.prepare('DELETE FROM document_chunks WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM documents WHERE user_id = ?').run(userId);

  const insertDoc = db.prepare(`
    INSERT INTO documents (id, user_id, course_id, title, file_name, file_type, file_size_bytes, storage_path, stage, error_message, page_count, offline_saved, summaries_json, uploaded_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertChunk = db.prepare(`
    INSERT INTO document_chunks (id, document_id, user_id, document_title, page_or_section, chunk_index, content)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  for (const doc of SEED_DOCUMENTS) {
    insertDoc.run(
      doc.id,
      DEMO_USER_ID,
      doc.courseId,
      doc.title,
      doc.fileName,
      doc.fileType,
      doc.fileSizeBytes,
      null,
      doc.stage,
      null,
      doc.pageCount,
      doc.offlineSaved ? 1 : 0,
      JSON.stringify(doc.summaries ?? {}),
      doc.uploadedAt
    );

    for (const chunk of doc.chunks) {
      insertChunk.run(
        `${DEMO_USER_ID}:${chunk.id}`,
        doc.id,
        DEMO_USER_ID,
        chunk.documentTitle,
        chunk.pageOrSection,
        chunk.chunkIndex,
        chunk.content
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
  saveWorkspaceForUser(userId, reset);
  return reset;
}

export function upsertDocumentForUser(
  userId: string,
  doc: MaterialDocument,
  storagePath: string | null = null
): void {
  db.prepare(`
    INSERT INTO documents (
      id, user_id, course_id, title, file_name, file_type, file_size_bytes,
      storage_path, stage, error_message, page_count, offline_saved, summaries_json, uploaded_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      course_id = excluded.course_id,
      title = excluded.title,
      file_name = excluded.file_name,
      file_type = excluded.file_type,
      file_size_bytes = excluded.file_size_bytes,
      storage_path = COALESCE(excluded.storage_path, documents.storage_path),
      stage = excluded.stage,
      error_message = excluded.error_message,
      page_count = excluded.page_count,
      offline_saved = excluded.offline_saved,
      summaries_json = excluded.summaries_json
    WHERE documents.user_id = excluded.user_id
  `).run(
    doc.id,
    userId,
    doc.courseId,
    doc.title,
    doc.fileName,
    doc.fileType,
    doc.fileSizeBytes,
    storagePath,
    doc.stage,
    doc.errorMessage ?? null,
    doc.pageCount,
    doc.offlineSaved ? 1 : 0,
    JSON.stringify(doc.summaries ?? {}),
    doc.uploadedAt
  );

  db.prepare('DELETE FROM document_chunks WHERE document_id = ? AND user_id = ?').run(doc.id, userId);

  const insertChunk = db.prepare(`
    INSERT INTO document_chunks (id, document_id, user_id, document_title, page_or_section, chunk_index, content)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  for (const chunk of doc.chunks) {
    insertChunk.run(
      `${userId}:${chunk.id}`,
      doc.id,
      userId,
      chunk.documentTitle,
      chunk.pageOrSection,
      chunk.chunkIndex,
      chunk.content
    );
  }
}

export function listDocumentsForUser(userId: string): MaterialDocument[] {
  const docRows = db
    .prepare('SELECT * FROM documents WHERE user_id = ? ORDER BY uploaded_at DESC')
    .all(userId) as Array<{
      id: string;
      course_id: string;
      title: string;
      file_name: string;
      file_type: MaterialDocument['fileType'];
      file_size_bytes: number;
      stage: ProcessingStage;
      error_message: string | null;
      page_count: number;
      offline_saved: number;
      summaries_json: string;
      uploaded_at: string;
    }>;

  const chunkRows = db
    .prepare('SELECT * FROM document_chunks WHERE user_id = ? ORDER BY chunk_index ASC')
    .all(userId) as Array<{
      id: string;
      document_id: string;
      document_title: string;
      page_or_section: string;
      chunk_index: number;
      content: string;
    }>;

  const chunksByDoc = new Map<string, DocumentChunk[]>();
  for (const ch of chunkRows) {
    const arr = chunksByDoc.get(ch.document_id) ?? [];
    arr.push({
      id: ch.id.replace(`${userId}:`, ''),
      documentId: ch.document_id,
      documentTitle: ch.document_title,
      pageOrSection: ch.page_or_section,
      chunkIndex: ch.chunk_index,
      content: ch.content,
    });
    chunksByDoc.set(ch.document_id, arr);
  }

  return docRows.map((row) => ({
    id: row.id,
    courseId: row.course_id,
    title: row.title,
    fileName: row.file_name,
    fileType: row.file_type,
    fileSizeBytes: row.file_size_bytes,
    uploadedAt: row.uploaded_at,
    stage: row.stage,
    errorMessage: row.error_message ?? undefined,
    pageCount: row.page_count,
    chunks: chunksByDoc.get(row.id) ?? [],
    summaries: JSON.parse(row.summaries_json || '{}') as Partial<Record<SummaryDetailLevel, DocumentSummary>>,
    offlineSaved: Boolean(row.offline_saved),
  }));
}

export function getDocumentForUser(userId: string, documentId: string): MaterialDocument | null {
  const doc = db
    .prepare('SELECT * FROM documents WHERE id = ? AND user_id = ?')
    .get(documentId, userId) as {
      id: string;
      course_id: string;
      title: string;
      file_name: string;
      file_type: MaterialDocument['fileType'];
      file_size_bytes: number;
      stage: ProcessingStage;
      error_message: string | null;
      page_count: number;
      offline_saved: number;
      summaries_json: string;
      uploaded_at: string;
    } | undefined;

  if (!doc) return null;

  const chunkRows = db
    .prepare('SELECT * FROM document_chunks WHERE document_id = ? AND user_id = ? ORDER BY chunk_index ASC')
    .all(documentId, userId) as Array<{
      id: string;
      document_id: string;
      document_title: string;
      page_or_section: string;
      chunk_index: number;
      content: string;
    }>;

  return {
    id: doc.id,
    courseId: doc.course_id,
    title: doc.title,
    fileName: doc.file_name,
    fileType: doc.file_type,
    fileSizeBytes: doc.file_size_bytes,
    uploadedAt: doc.uploaded_at,
    stage: doc.stage,
    errorMessage: doc.error_message ?? undefined,
    pageCount: doc.page_count,
    chunks: chunkRows.map((ch) => ({
      id: ch.id.replace(`${userId}:`, ''),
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

export function updateDocumentSummaryForUser(
  userId: string,
  documentId: string,
  summary: DocumentSummary
): MaterialDocument | null {
  const doc = getDocumentForUser(userId, documentId);
  if (!doc) return null;
  const nextSummaries = { ...doc.summaries, [summary.detailLevel]: summary };
  db.prepare(`
    UPDATE documents
    SET summaries_json = ?, stage = 'Completed'
    WHERE id = ? AND user_id = ?
  `).run(JSON.stringify(nextSummaries), documentId, userId);

  return getDocumentForUser(userId, documentId);
}

export function patchDocumentForUser(
  userId: string,
  documentId: string,
  patch: { offlineSaved?: boolean; title?: string; courseId?: string }
): MaterialDocument | null {
  const existing = getDocumentForUser(userId, documentId);
  if (!existing) return null;

  db.prepare(`
    UPDATE documents
    SET offline_saved = ?, title = ?, course_id = ?
    WHERE id = ? AND user_id = ?
  `).run(
    patch.offlineSaved !== undefined ? (patch.offlineSaved ? 1 : 0) : existing.offlineSaved ? 1 : 0,
    patch.title !== undefined ? patch.title.trim().slice(0, 160) : existing.title,
    patch.courseId !== undefined ? patch.courseId : existing.courseId,
    documentId,
    userId
  );

  return getDocumentForUser(userId, documentId);
}

export function deleteDocumentForUser(userId: string, documentId: string): boolean {
  const row = db
    .prepare('SELECT storage_path FROM documents WHERE id = ? AND user_id = ?')
    .get(documentId, userId) as { storage_path: string | null } | undefined;

  if (!row) return false;

  const result = db
    .prepare('DELETE FROM documents WHERE id = ? AND user_id = ?')
    .run(documentId, userId);

  if (result.changes > 0) {
    deletePrivateUploadedFile(row.storage_path);
    return true;
  }
  return false;
}

export function logAiUsage(
  userId: string,
  endpoint: string,
  promptTokens: number,
  outputTokens: number
): void {
  db.prepare(`
    INSERT INTO ai_usage_logs (id, user_id, endpoint, prompt_tokens, output_tokens, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(crypto.randomUUID(), userId, endpoint, promptTokens, outputTokens, new Date().toISOString());
}
