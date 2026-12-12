import "dotenv/config";
import express, {
  type NextFunction,
  type Request,
  type Response,
} from "express";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import multer from "multer";
import {
  clearSessionCookie,
  extractSessionToken,
  hashPassword,
  hashSessionToken,
  issueSessionForUser,
  requireAuth,
  revokeSessionToken,
  setSessionCookie,
  verifyPassword,
  type AuthenticatedRequest,
} from "./server/auth.ts";
import {
  DEMO_USER_ID,
  createUserAccount,
  deleteDocumentForUser,
  findUserByEmail,
  findUserById,
  findUserBySessionTokenHash,
  getDocumentForUser,
  getWorkspaceForUser,
  listDocumentsForUser,
  logAiUsage,
  patchDocumentForUser,
  recordFailedLogin,
  resetDemoWorkspaceForUser,
  resetLoginAttempts,
  rowToAuthUser,
  savePrivateUploadedBytes,
  saveWorkspaceForUser,
  updateDocumentSummaryForUser,
  upsertDocumentForUser,
  type WorkspacePayload,
} from "./server/db.ts";
import {
  MAX_UPLOAD_BYTES,
  parseDocumentToChunks,
  validateUploadedFile,
} from "./server/documentParser.ts";
import {
  GeminiServiceError,
  generateLearningAssistantResponse,
  generateStructuredDocumentSummary,
  performImageOcrWithGemini,
  resolveServerGeminiApiKey,
} from "./server/gemini.ts";
import { retrieveRelevantChunks } from "./src/lib/rag.ts";
import type {
  AssistantLearningMode,
  MaterialDocument,
  SourceCitation,
  SummaryDetailLevel,
} from "./src/types/academic.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.set("trust proxy", 1);
app.disable("x-powered-by");
app.use(express.json({ limit: "12mb" }));

// Security headers
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(self), microphone=()");
  next();
});

// Strict Origin / CORS allowlist for API routes
function isAllowedOrigin(origin: string, req: Request): boolean {
  const normalizedOrigin = origin.replace(/\/+$/, "");
  const configured = new Set<string>([
    "http://localhost:3000",
    "http://127.0.0.1:3000",
  ]);
  if (process.env.APP_URL && process.env.APP_URL !== "MY_APP_URL") {
    configured.add(process.env.APP_URL.trim().replace(/\/+$/, ""));
  }
  if (process.env.ALLOWED_ORIGINS) {
    for (const item of process.env.ALLOWED_ORIGINS.split(",")) {
      const clean = item.trim().replace(/\/+$/, "");
      if (clean) configured.add(clean);
    }
  }
  if (configured.has(normalizedOrigin)) return true;

  // Allow exact same-host requests (handles dynamic Cloud Run preview URLs)
  const reqHost = req.headers["x-forwarded-host"] || req.headers.host;
  if (typeof reqHost === "string" && reqHost.trim()) {
    try {
      const parsed = new URL(normalizedOrigin);
      if (parsed.host === reqHost.split(",")[0].trim()) {
        return true;
      }
    } catch {
      return false;
    }
  }
  return false;
}

app.use("/api", (req: Request, res: Response, next: NextFunction) => {
  const origin = req.headers.origin;
  if (typeof origin === "string" && origin.length > 0) {
    if (!isAllowedOrigin(origin, req)) {
      return res.status(403).json({
        error: "Origin permintaan tidak diizinkan oleh kebijakan CORS.",
      });
    }
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader(
      "Access-Control-Allow-Methods",
      "GET,POST,PUT,PATCH,DELETE,OPTIONS",
    );
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization",
    );
  } else if (
    ["POST", "PUT", "PATCH", "DELETE"].includes(req.method) &&
    req.headers["sec-fetch-site"] === "cross-site"
  ) {
    return res.status(403).json({ error: "Permintaan lintas-situs ditolak." });
  }
  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }
  return next();
});

// Bounded sliding-window rate limiter with periodic eviction
const rateBucket = new Map<string, { count: number; resetAt: number }>();
const MAX_RATE_BUCKETS = 5000;

function checkRateLimit(maxRequests: number, scope: string) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const now = Date.now();
    const windowMs = 60 * 1000;

    if (rateBucket.size > MAX_RATE_BUCKETS) {
      for (const [k, v] of rateBucket.entries()) {
        if (v.resetAt <= now) rateBucket.delete(k);
      }
    }

    const identity = req.authUser?.id ?? req.ip ?? "local";
    const key = `${scope}:${identity}`;
    const entry = rateBucket.get(key);

    if (!entry || entry.resetAt <= now) {
      rateBucket.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (entry.count >= maxRequests) {
      return res.status(429).json({
        error:
          "Terlalu banyak permintaan dalam 1 menit. Silakan tunggu sebentar.",
        code: "RATE_LIMITED",
      });
    }
    entry.count += 1;
    return next();
  };
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES },
});

// Minimal public health endpoint (no usage stats or secrets exposed)
app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "AcadeMate API",
    geminiConfigured: Boolean(resolveServerGeminiApiKey()),
  });
});

// ==================== AUTHENTICATION ROUTES ====================

app.get("/api/auth/session", async (req: Request, res: Response) => {
  const token = extractSessionToken(req);
  if (!token) {
    return res.json({ authenticated: false, user: null });
  }
  const userRow = await findUserBySessionTokenHash(hashSessionToken(token));
  if (!userRow) {
    return res.json({ authenticated: false, user: null });
  }
  return res.json({ authenticated: true, user: rowToAuthUser(userRow) });
});

app.get(
  "/api/auth/me",
  requireAuth,
  (req: AuthenticatedRequest, res: Response) => {
    return res.json({ user: req.authUser });
  },
);

app.post(
  "/api/auth/register",
  checkRateLimit(15, "auth"),
  async (req: Request, res: Response) => {
    const { email, password, name, nim, studyProgram } = req.body as {
      email?: string;
      password?: string;
      name?: string;
      nim?: string;
      studyProgram?: string;
    };

    if (
      !email ||
      typeof email !== "string" ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
    ) {
      return res
        .status(400)
        .json({ error: "Format alamat email tidak valid." });
    }
    if (!password || typeof password !== "string" || password.length < 8) {
      return res
        .status(400)
        .json({ error: "Kata sandi minimal harus 8 karakter." });
    }
    if (!name || typeof name !== "string" || name.trim().length < 2) {
      return res
        .status(400)
        .json({ error: "Nama lengkap minimal 2 karakter." });
    }

    const existing = await findUserByEmail(email);
    if (existing) {
      return res
        .status(409)
        .json({ error: "Email sudah terdaftar. Silakan masuk." });
    }

    const userRow = await createUserAccount({
      email,
      passwordHash: hashPassword(password),
      name,
      nim: typeof nim === "string" ? nim : "",
      studyProgram: typeof studyProgram === "string" ? studyProgram : "",
    });

    const token = await issueSessionForUser(userRow.id);
    setSessionCookie(req, res, token);
    return res.status(201).json({ user: rowToAuthUser(userRow) });
  },
);

app.post(
  "/api/auth/login",
  checkRateLimit(20, "auth"),
  async (req: Request, res: Response) => {
    const { email, password } = req.body as {
      email?: string;
      password?: string;
    };
    if (
      !email ||
      typeof email !== "string" ||
      !password ||
      typeof password !== "string"
    ) {
      return res
        .status(400)
        .json({ error: "Email dan kata sandi wajib diisi." });
    }

    const userRow = await findUserByEmail(email);
    if (!userRow) {
      return res.status(401).json({ error: "Email atau kata sandi salah." });
    }

    if (userRow.locked_until && Number(userRow.locked_until) > Date.now()) {
      const remainingMin = Math.ceil(
        (Number(userRow.locked_until) - Date.now()) / 60000,
      );
      return res.status(429).json({
        error: `Terlalu banyak percobaan gagal. Coba lagi dalam ${remainingMin} menit.`,
        code: "ACCOUNT_LOCKED",
      });
    }

    if (!verifyPassword(password, userRow.password_hash)) {
      const { lockedUntil } = await recordFailedLogin(userRow.id);
      if (lockedUntil) {
        const remainingMin = Math.ceil((lockedUntil - Date.now()) / 60000);
        return res.status(429).json({
          error: `Terlalu banyak percobaan gagal. Akun dikunci selama ${remainingMin} menit.`,
          code: "ACCOUNT_LOCKED",
        });
      }
      return res.status(401).json({ error: "Email atau kata sandi salah." });
    }

    await resetLoginAttempts(userRow.id);
    const token = await issueSessionForUser(userRow.id);
    setSessionCookie(req, res, token);
    return res.json({ user: rowToAuthUser(userRow) });
  },
);

app.post(
  "/api/auth/demo",
  checkRateLimit(20, "auth"),
  async (req: Request, res: Response) => {
    const demoUser = await findUserById(DEMO_USER_ID);
    if (!demoUser) {
      return res.status(500).json({ error: "Akun demo belum tersedia." });
    }
    const token = await issueSessionForUser(demoUser.id);
    setSessionCookie(req, res, token);
    return res.json({ user: rowToAuthUser(demoUser) });
  },
);

app.post("/api/auth/logout", (req: Request, res: Response) => {
  const token = extractSessionToken(req);
  revokeSessionToken(token);
  clearSessionCookie(req, res);
  return res.json({ ok: true });
});

// ==================== WORKSPACE ROUTES (OWNER ISOLATED) ====================

app.get(
  "/api/workspace",
  requireAuth,
  checkRateLimit(60, "workspace"),
  async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.authUser!.id;
    const workspace = await getWorkspaceForUser(userId);
    const documents = await listDocumentsForUser(userId);
    return res.json({ workspace, documents });
  },
);

app.put(
  "/api/workspace",
  requireAuth,
  checkRateLimit(60, "workspace"),
  async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.authUser!.id;
    const body = req.body as Partial<WorkspacePayload>;
    if (!body || typeof body !== "object" || !body.profile) {
      return res.status(400).json({ error: "Payload workspace tidak valid." });
    }
    const existing = await getWorkspaceForUser(userId);
    const nextPayload: WorkspacePayload = {
      profile: {
        ...existing.profile,
        ...body.profile,
        id: userId,
      },
      courses: Array.isArray(body.courses) ? body.courses : existing.courses,
      assignments: Array.isArray(body.assignments)
        ? body.assignments
        : existing.assignments,
      studySessions: Array.isArray(body.studySessions)
        ? body.studySessions
        : existing.studySessions,
      conversations: Array.isArray(body.conversations)
        ? body.conversations
        : existing.conversations,
      semesters: Array.isArray(body.semesters)
        ? body.semesters
        : existing.semesters,
      scannedPages: Array.isArray(body.scannedPages)
        ? body.scannedPages
        : existing.scannedPages,
    };

    await saveWorkspaceForUser(userId, nextPayload);
    return res.json({ workspace: nextPayload });
  },
);

app.post(
  "/api/workspace/reset-demo",
  requireAuth,
  checkRateLimit(15, "workspace"),
  async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.authUser!.id;
    const workspace = await resetDemoWorkspaceForUser(userId);
    const documents = await listDocumentsForUser(userId);
    return res.json({ workspace, documents });
  },
);

app.get(
  "/api/account/backup",
  requireAuth,
  checkRateLimit(15, "workspace"),
  async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.authUser!.id;
    const workspace = await getWorkspaceForUser(userId);
    const documents = await listDocumentsForUser(userId);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="academate-backup-${req.authUser!.nim || "student"}.json"`,
    );
    return res.json({
      exportedAt: new Date().toISOString(),
      user: req.authUser,
      workspace,
      documents,
    });
  },
);

// ==================== PRIVATE DOCUMENT ROUTES ====================

app.get(
  "/api/documents",
  requireAuth,
  checkRateLimit(60, "docs"),
  async (req: AuthenticatedRequest, res: Response) => {
    const documents = await listDocumentsForUser(req.authUser!.id);
    return res.json({ documents });
  },
);

app.post(
  "/api/documents/extract",
  requireAuth,
  checkRateLimit(30, "upload"),
  upload.single("file"),
  async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.authUser!.id;
    try {
      if (!req.file) {
        return res
          .status(400)
          .json({ error: "Berkas dokumen wajib disertakan." });
      }

      const { ext, safeTitle, safeFileName } = validateUploadedFile(
        req.file.originalname,
        req.file.size,
        req.file.buffer,
      );

      const rawDocId =
        typeof req.body?.documentId === "string" && req.body.documentId.trim()
          ? req.body.documentId
              .trim()
              .replace(/[^a-zA-Z0-9_-]/g, "")
              .slice(0, 80)
          : "";
      const documentId = rawDocId || `doc-${Date.now()}`;
      const courseId =
        typeof req.body?.courseId === "string" && req.body.courseId.trim()
          ? req.body.courseId.trim().slice(0, 64)
          : "crs-general";

      // Store uploaded binary in private user-scoped directory (outside dist/public).
      // Non-fatal di lingkungan tanpa disk permanen (mis. Vercel serverless) —
      // ekstraksi tetap berjalan dari buffer di memori, file asli tidak dibaca ulang.
      let relativeStoragePath: string | null = null;
      try {
        relativeStoragePath = savePrivateUploadedBytes(
          userId,
          documentId,
          ext,
          req.file.buffer,
        );
      } catch {
        relativeStoragePath = null;
      }

      const result = await parseDocumentToChunks(
        documentId,
        safeTitle,
        ext,
        req.file.buffer,
        safeFileName,
      );

      const doc: MaterialDocument = {
        id: documentId,
        courseId,
        title: safeTitle,
        fileName: safeFileName,
        fileType: ext,
        fileSizeBytes: req.file.size,
        uploadedAt: new Date().toISOString(),
        stage: "Completed",
        pageCount: result.pageCount,
        chunks: result.chunks,
        summaries: {},
        offlineSaved: true,
      };

      await upsertDocumentForUser(userId, doc, relativeStoragePath);

      return res.json({
        document: doc,
        documentId: doc.id,
        title: doc.title,
        fileName: doc.fileName,
        fileType: doc.fileType,
        fileSizeBytes: doc.fileSizeBytes,
        pageCount: doc.pageCount,
        chunks: doc.chunks,
      });
    } catch (error: unknown) {
      if (error instanceof GeminiServiceError) {
        return res
          .status(error.statusCode)
          .json({ error: error.message, code: error.code });
      }
      const msg =
        error instanceof Error ? error.message : "Gagal memproses berkas.";
      return res.status(400).json({ error: msg });
    }
  },
);

app.patch(
  "/api/documents/:id",
  requireAuth,
  checkRateLimit(60, "docs"),
  async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.authUser!.id;
    const docId = String(req.params.id || "");
    const { offlineSaved, title, courseId } = req.body as {
      offlineSaved?: boolean;
      title?: string;
      courseId?: string;
    };
    const updated = await patchDocumentForUser(userId, docId, {
      offlineSaved:
        typeof offlineSaved === "boolean" ? offlineSaved : undefined,
      title: typeof title === "string" ? title : undefined,
      courseId: typeof courseId === "string" ? courseId : undefined,
    });
    if (!updated) {
      return res
        .status(404)
        .json({ error: "Dokumen tidak ditemukan atau bukan milik Anda." });
    }
    return res.json({ document: updated });
  },
);

app.delete(
  "/api/documents/:id",
  requireAuth,
  checkRateLimit(60, "docs"),
  async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.authUser!.id;
    const docId = String(req.params.id || "");
    const deleted = await deleteDocumentForUser(userId, docId);
    if (!deleted) {
      return res
        .status(404)
        .json({ error: "Dokumen tidak ditemukan atau bukan milik Anda." });
    }
    return res.json({ ok: true });
  },
);

// ==================== AI ENDPOINTS (AUTH + SERVER-SIDE RAG) ====================

app.post(
  "/api/ai/chat",
  requireAuth,
  checkRateLimit(25, "ai"),
  async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.authUser!.id;
    try {
      const { question, mode, history, documentIds, courseName } = req.body as {
        question?: string;
        mode?: AssistantLearningMode;
        history?: Array<{ role: "user" | "assistant"; content: string }>;
        documentIds?: string[];
        courseName?: string;
      };

      if (
        !question ||
        typeof question !== "string" ||
        question.trim().length === 0
      ) {
        return res
          .status(400)
          .json({ error: "Pertanyaan tidak boleh kosong." });
      }
      if (question.length > 4000) {
        return res
          .status(400)
          .json({ error: "Pertanyaan maksimal 4000 karakter." });
      }

      const allowedModes = new Set<AssistantLearningMode>([
        "qa",
        "simple",
        "step_by_step",
        "quiz",
        "flashcards",
        "citation",
      ]);
      const safeMode: AssistantLearningMode =
        mode && allowedModes.has(mode) ? mode : "qa";
      const safeHistory = Array.isArray(history)
        ? history
            .filter(
              (m) =>
                m &&
                (m.role === "user" || m.role === "assistant") &&
                typeof m.content === "string",
            )
            .slice(-8)
        : [];

      // Server-side owner isolation + Completed status guard
      const userDocs = await listDocumentsForUser(userId);
      const requestedIds = Array.isArray(documentIds)
        ? documentIds.filter((id): id is string => typeof id === "string")
        : [];

      const completedUserDocs = userDocs.filter(
        (d) => d.stage === "Completed" && d.chunks.length > 0,
      );

      if (requestedIds.length > 0) {
        const ownedCompletedSet = new Set(completedUserDocs.map((d) => d.id));
        const unauthorizedOrPending = requestedIds.filter(
          (id) => !ownedCompletedSet.has(id),
        );
        if (unauthorizedOrPending.length > 0) {
          // Check if the document exists for this user but is not Completed
          const ownedButNotCompleted = userDocs.some(
            (d) =>
              unauthorizedOrPending.includes(d.id) && d.stage !== "Completed",
          );
          return res.status(ownedButNotCompleted ? 409 : 403).json({
            error: ownedButNotCompleted
              ? "Dokumen belum selesai diproses atau gagal diekstrak sehingga belum dapat digunakan AI."
              : "Anda tidak memiliki izin mengakses dokumen yang diminta.",
          });
        }
      }

      const retrieved =
        requestedIds.length > 0
          ? retrieveRelevantChunks(
              question.trim(),
              completedUserDocs,
              requestedIds,
              5,
            )
          : [];

      const citations: SourceCitation[] = retrieved.map((r) => ({
        documentId: r.chunk.documentId,
        documentTitle: r.chunk.documentTitle,
        pageOrSection: r.chunk.pageOrSection,
        excerpt:
          r.chunk.content.slice(0, 160) +
          (r.chunk.content.length > 160 ? "..." : ""),
      }));

      const result = await generateLearningAssistantResponse({
        question: question.trim(),
        mode: safeMode,
        history: safeHistory,
        retrievedChunks: retrieved.map((r) => r.chunk),
        courseName:
          typeof courseName === "string" ? courseName.slice(0, 120) : undefined,
      });

      await logAiUsage(
        userId,
        "/api/ai/chat",
        result.usage.promptTokens,
        result.usage.outputTokens,
      );

      return res.json({
        ...result,
        citations,
      });
    } catch (error: unknown) {
      if (error instanceof GeminiServiceError) {
        return res
          .status(error.statusCode)
          .json({ error: error.message, code: error.code });
      }
      console.error("[AcadeMate Chat Error]", error);
      return res
        .status(500)
        .json({ error: "Gagal menghasilkan jawaban AI. Silakan coba lagi." });
    }
  },
);

app.post(
  "/api/ai/summarize",
  requireAuth,
  checkRateLimit(25, "ai"),
  async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.authUser!.id;
    try {
      const { documentId, detailLevel } = req.body as {
        documentId?: string;
        detailLevel?: SummaryDetailLevel;
      };

      if (!documentId || typeof documentId !== "string") {
        return res.status(400).json({ error: "ID dokumen diperlukan." });
      }

      const doc = await getDocumentForUser(userId, documentId);
      if (!doc) {
        return res
          .status(404)
          .json({ error: "Dokumen tidak ditemukan atau bukan milik Anda." });
      }
      if (doc.stage !== "Completed" || doc.chunks.length === 0) {
        return res.status(409).json({
          error:
            "Dokumen belum selesai diproses sehingga belum dapat dirangkum.",
        });
      }

      const level: SummaryDetailLevel =
        detailLevel === "short" ||
        detailLevel === "medium" ||
        detailLevel === "detailed"
          ? detailLevel
          : "medium";

      const { summary, usage } = await generateStructuredDocumentSummary(
        doc.title,
        doc.chunks.slice(0, 24),
        level,
      );

      await updateDocumentSummaryForUser(userId, doc.id, summary);
      await logAiUsage(
        userId,
        "/api/ai/summarize",
        usage.promptTokens,
        usage.outputTokens,
      );

      return res.json({ summary });
    } catch (error: unknown) {
      if (error instanceof GeminiServiceError) {
        return res
          .status(error.statusCode)
          .json({ error: error.message, code: error.code });
      }
      console.error("[AcadeMate Summarize Error]", error);
      return res
        .status(500)
        .json({ error: "Gagal merangkum dokumen. Silakan coba lagi." });
    }
  },
);

app.post(
  "/api/ai/ocr",
  requireAuth,
  checkRateLimit(20, "ai"),
  async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.authUser!.id;
    try {
      const { imageDataUrl } = req.body as { imageDataUrl?: string };
      if (!imageDataUrl || typeof imageDataUrl !== "string") {
        return res
          .status(400)
          .json({ error: "Data gambar scan wajib disertakan." });
      }
      const result = await performImageOcrWithGemini(imageDataUrl);
      await logAiUsage(userId, "/api/ai/ocr", 0, 0);
      return res.json(result);
    } catch (error: unknown) {
      if (error instanceof GeminiServiceError) {
        return res
          .status(error.statusCode)
          .json({ error: error.message, code: error.code });
      }
      console.error("[AcadeMate OCR Error]", error);
      return res
        .status(500)
        .json({ error: "Proses OCR gagal. Silakan coba lagi." });
    }
  },
);

// Serve AcadeMate architecture/requirements markdown docs safely via strict allowlist
const DOC_MAP: Record<string, string> = {
  prd: "requirements/PRD.md",
  srs: "requirements/SRS.md",
  sad: "architecture/SAD.md",
  erd: "database/ERD.md",
  api: "api/API_SPECIFICATION.md",
  design: "design-system/UI_UX_GUIDELINES.md",
  status: "project-management/PROJECT_STATUS.md",
  changelog: "project-management/CHANGELOG.md",
  privacy: "policies/PRIVACY_POLICY.md",
  cookies: "policies/COOKIES_POLICY.md",
};

app.get("/api/docs/:slug", async (req: Request, res: Response) => {
  const slug = String(req.params.slug || "");
  const relativeFile = DOC_MAP[slug];
  if (!relativeFile) {
    return res.status(404).json({ error: "Dokumen tidak ditemukan." });
  }
  const docsRoot = path.resolve(__dirname, "docs");
  const resolvedPath = path.resolve(docsRoot, relativeFile);
  if (!resolvedPath.startsWith(docsRoot + path.sep)) {
    return res.status(403).json({ error: "Akses ditolak." });
  }
  try {
    const content = await fs.readFile(resolvedPath, "utf-8");
    return res.json({ slug, path: `docs/${relativeFile}`, content });
  } catch {
    return res
      .status(404)
      .json({ error: "Berkas dokumentasi belum tersedia." });
  }
});

// Sanitized production error handler (Multer, malformed JSON, unexpected errors)
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      return res
        .status(413)
        .json({ error: "Ukuran berkas melebihi batas maksimal 15 MB." });
    }
    return res.status(400).json({
      error: "Kesalahan unggah berkas. Periksa ukuran dan format file.",
    });
  }
  if (
    err instanceof SyntaxError &&
    "status" in err &&
    (err as { status?: number }).status === 400
  ) {
    return res
      .status(400)
      .json({ error: "Format JSON permintaan tidak valid." });
  }
  console.error("[AcadeMate Unhandled Error]", err);
  return res
    .status(500)
    .json({ error: "Terjadi kesalahan internal pada server." });
});

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.resolve(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`AcadeMate server running on http://localhost:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  startServer();
}

export default app;
