# Security Summary

**Reviewed Files**: 14
**Issues Resolved**: 8

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Unauthenticated API & Workspace Access | `server.ts` | 178 | Protected data, document extraction, and AI routes lacked session authentication and relied on client-side state. | High | Fixed | Added server-verified sessions (`server/auth.ts`) with `scrypt` password hashing, HMAC-signed tokens, and `requireAuth` checks on all `/api/workspace`, `/api/documents`, and `/api/ai/*` routes. |
| Cross-User Document Isolation | `server.ts`, `server/db.ts` | 458 | AI retrieval accepted client-supplied document chunks without confirming server-side document ownership or completion status. | High | Fixed | Stored documents and RAG chunks per `user_id` in private SQLite (`server/db.ts`) and moved chunk lookup into `/api/ai/chat`, rejecting cross-user IDs with `403` and incomplete docs with `409`. |
| File Upload Extension Spoofing | `server/documentParser.ts` | 47 | Upload validation relied only on filename extensions and lacked binary header verification or Windows path normalization. | High | Fixed | Added magic-byte inspection (`%PDF-`, OOXML ZIP `PK`, NUL-byte rejection for text), sanitized path separators/control chars, and confined uploads to `.data/uploads/<userId>/`. |
| Unrestricted CORS & Cross-Site Mutations | `server.ts` | 76 | API routes did not enforce an explicit origin allowlist or reject cross-site mutation requests. | Medium | Fixed | Added strict `isAllowedOrigin` CORS allowlist (`APP_URL`, `ALLOWED_ORIGINS`, same-host match) plus `Sec-Fetch-Site: cross-site` rejection on state-changing routes. |
| Public Endpoint Metadata Exposure | `server.ts` | 166 | `GET /api/health` exposed internal AI request and token counters publicly. | Low | Fixed | Removed `usageStats` from `/api/health` and moved usage tracking strictly into the private `ai_usage_logs` database table. |
| Session Key Persistence & Cookie Scope | `server/auth.ts` | 17 | Ephemeral session signing fallback previously wrote a key file inside `.data/` and omitted `Partitioned` on HTTPS cookies. | Low | Fixed | Kept fallback signing key purely in memory when `SESSION_SECRET` env var is unset and added `Partitioned` alongside `HttpOnly; SameSite=None; Secure` for HTTPS frames. |
| Production PostgreSQL Network, TLS & Backups | `.env.example`, `docs/database/ERD.md` | 18 | Production PostgreSQL + pgvector instance is not provisioned in this local preview runtime; only preview SQLite storage is active locally. | Medium | Needs Follow-Up | Documented SSL (`?sslmode=require`), private VPC/Auth Proxy access, and automated PITR backups in `.env.example` and `ERD.md`, and added `GET /api/account/backup` for user data export. |
| Unbounded Rate Limiter & Raw Error Leaks | `server.ts`, `server/gemini.ts` | 127 | Rate-limit buckets lacked size bounds and upstream JSON/API errors could trigger opaque `502` failures. | Low | Fixed | Added bounded bucket eviction in `checkRateLimit`, sanitized `mapGeminiError` responses, and added 16s SDK timeouts with safe JSON parsing. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Secrets | `server/gemini.ts` | `GEMINI_API_KEY` is read strictly from server `process.env` and never sent to browser code or UI inputs. |
| Database Queries | `server/db.ts` | Every SQLite read and write uses parameterized prepared statements with foreign-key cascading enabled. |
| Private File Storage | `server/db.ts` | Uploaded binaries are stored in `.data/uploads/<userId>/` outside `public/` and `dist/` with `0o700`/`0o600` permissions and path boundary checks. |
| Scanner OCR Input Validation | `server/gemini.ts` | Only validated raster image MIME types (`image/jpeg`, `image/png`, `image/webp`) under 10 MB base64 are accepted for OCR. |

## PoC Verification

### Unauthenticated API & Cross-User Document Access
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Sign-In Guard & Cross-User Data Access |
| Impact | High |
| Affected File | `server.ts:458`, `server/db.ts:574` |
| Test Scenario | Send unauthenticated requests to `/api/workspace`, `/api/documents`, and `/api/ai/chat`, then register User B and request Demo User A's PDF `documentId` via `POST /api/ai/chat`. |

#### How It Was Fixed
Protected endpoints enforce `requireAuth` using server-stored hashed session tokens, and `/api/ai/chat` queries `document_chunks` filtered by `req.authUser.id` and `stage = 'Completed'`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unauthenticated requests arrive at `GET /api/workspace`, `GET /api/documents`, and `POST /api/ai/chat`. | Blocked at `requireAuth` (`server/auth.ts:151`) with HTTP `401`. |
| 2 | Registered User B sends `POST /api/ai/chat` passing User A's `documentId`. | `listDocumentsForUser(userB.id)` excludes User A's records (`server.ts:513`). |
| 3 | Server detects requested ID is missing from User B's owned documents. | **Rejected with HTTP `403`** |

#### Conclusion
**Fix Verified** - Neither unauthenticated callers nor authenticated users can inspect or query another student's uploaded documents.

### Spoofed PDF/DOCX Upload Validation
#### Summary
| Field | Value |
|---|---|
| Issue Type | File Type Spoofing & Path Traversal in Filename |
| Impact | High |
| Affected File | `server/documentParser.ts:42` |
| Test Scenario | Upload plain text disguised as `spoof.pdf` to `POST /api/documents/extract` and sanitize `..\..\secret<script>.pdf`. |

#### How It Was Fixed
`validateUploadedFile` normalizes Windows and POSIX separators before taking the basename, enforces allowed extensions and 15 MB size bounds, and verifies binary magic-byte signatures.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `spoof.pdf` with plain text bytes reaches `POST /api/documents/extract` (`server.ts:366`). | Enters `validateUploadedFile` (`server/documentParser.ts:80`). |
| 2 | `verifyMagicBytes` inspects the first 8 bytes for `%PDF-` (`server/documentParser.ts:52`). | Fails signature check and throws validation error. |
| 3 | Handler returns sanitized client error without storing the file. | **Rejected with HTTP `400`** |

#### Conclusion
**Fix Verified** - Disguised payloads and traversal filenames are rejected or stripped before storage or parsing occurs.
