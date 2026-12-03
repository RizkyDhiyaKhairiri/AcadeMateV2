import { GoogleGenAI, Type } from "@google/genai";
import type {
  AssistantLearningMode,
  DocumentChunk,
  DocumentSummary,
  FlashcardItem,
  QuizQuestionItem,
  SummaryDetailLevel,
} from "../src/types/academic.ts";

const GEMINI_MODEL = "gemini-3.1-flash-lite";
const GEMINI_FALLBACK_MODEL = "gemini-4-hydrogen";

export class GeminiServiceError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(
    message: string,
    statusCode: number = 500,
    code: string = "GEMINI_ERROR",
  ) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

const PLACEHOLDER_KEYS = new Set([
  "MY_GEMINI_API_KEY",
  "MY_API_KEY",
  "YOUR_GEMINI_API_KEY",
]);

export function resolveServerGeminiApiKey(
  env: Record<string, string | undefined> = process.env,
): string | null {
  const candidates = [
    env.GEMINI_API_KEY,
    env.GOOGLE_GEMINI_API_KEY,
    env.GOOGLE_API_KEY,
    env.API_KEY,
  ];
  for (const raw of candidates) {
    const trimmed = typeof raw === "string" ? raw.trim() : "";
    if (trimmed && !PLACEHOLDER_KEYS.has(trimmed)) {
      return trimmed;
    }
  }
  return null;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = resolveServerGeminiApiKey();
  if (!apiKey) {
    throw new GeminiServiceError(
      "GEMINI_API_KEY belum tersedia di server. Silakan atur melalui Settings > Secrets pada AI Studio, lalu muat ulang atau terbitkan ulang aplikasi.",
      503,
      "API_KEY_MISSING",
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: 16000,
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function isTransientGeminiError(error: unknown): boolean {
  const msg =
    error instanceof Error
      ? error.message.toLowerCase()
      : String(error).toLowerCase();
  return (
    msg.includes("503") ||
    msg.includes("429") ||
    msg.includes("unavailable") ||
    msg.includes("resource_exhausted") ||
    msg.includes("timeout") ||
    msg.includes("abort")
  );
}

async function withRetry<T>(
  operation: (model: string) => Promise<T>,
): Promise<T> {
  let lastError: unknown;
  const plan: Array<{ model: string; waitMs: number }> = [
    { model: GEMINI_MODEL, waitMs: 0 },
    { model: GEMINI_FALLBACK_MODEL, waitMs: 400 },
  ];

  for (const step of plan) {
    if (step.waitMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, step.waitMs));
    }
    try {
      return await operation(step.model);
    } catch (error: unknown) {
      lastError = error;
      if (!isTransientGeminiError(error)) {
        break;
      }
    }
  }
  throw lastError;
}

function mapGeminiError(error: unknown): never {
  if (error instanceof GeminiServiceError) {
    throw error;
  }
  const message = error instanceof Error ? error.message : "";
  if (
    message.includes("API_KEY_INVALID") ||
    message.includes("PERMISSION_DENIED")
  ) {
    throw new GeminiServiceError(
      "Konfigurasi layanan AI belum valid atau tidak memiliki izin akses.",
      403,
      "API_KEY_INVALID",
    );
  }
  if (message.includes("RESOURCE_EXHAUSTED") || message.includes("429")) {
    throw new GeminiServiceError(
      "Batas kuota Gemini API sementara tercapai. Silakan tunggu beberapa detik lalu coba lagi.",
      429,
      "RATE_LIMITED",
    );
  }
  // Never expose raw upstream SDK/network error details to end users
  console.error("[AcadeMate Gemini Error]", message.slice(0, 240));
  throw new GeminiServiceError(
    "Layanan AI sementara mengalami gangguan saat memproses permintaan. Silakan coba lagi.",
    502,
    "UPSTREAM_ERROR",
  );
}

function parseGeminiJson<T>(rawText: string | undefined): T {
  const cleaned = (rawText ?? "")
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  return JSON.parse(cleaned || "{}") as T;
}

export interface AssistantPromptInput {
  question: string;
  mode: AssistantLearningMode;
  history: Array<{ role: "user" | "assistant"; content: string }>;
  retrievedChunks: DocumentChunk[];
  courseName?: string;
}

export interface AssistantResult {
  answer: string;
  groundingType: "grounded" | "mixed" | "general";
  flashcards?: FlashcardItem[];
  quiz?: QuizQuestionItem[];
  usage: {
    promptTokens: number;
    outputTokens: number;
  };
}

const MODE_INSTRUCTIONS: Record<AssistantLearningMode, string> = {
  qa: "Jawab pertanyaan mahasiswa secara akurat, terstruktur, dan akademis dalam Bahasa Indonesia yang jelas.",
  simple:
    "Jelaskan konsep dengan bahasa sederhana, analogi sehari-hari yang mudah dipahami mahasiswa, namun tetap akurat secara ilmiah.",
  step_by_step:
    "Berikan penjelasan bertahap langkah demi langkah (Langkah 1, Langkah 2, dst.) agar mahasiswa memahami alur berpikirnya.",
  quiz: "Buat 3 soal latihan pilihan ganda beserta pembahasan singkat yang relevan dengan materi.",
  flashcards:
    "Buat 4 kartu belajar (flashcard) dengan sisi depan berupa pertanyaan/istilah singkat dan sisi belakang berupa jawaban ringkas.",
  citation:
    "Bantu menyusun sitasi akademik (APA edisi 7 dan IEEE) serta parafrase etis berdasarkan konteks materi.",
};

export async function generateLearningAssistantResponse(
  input: AssistantPromptInput,
): Promise<AssistantResult> {
  try {
    const ai = getGeminiClient();

    const contextBlock =
      input.retrievedChunks.length > 0
        ? input.retrievedChunks
            .map(
              (c, idx) =>
                `[Sumber ${idx + 1}: ${c.documentTitle} | ${c.pageOrSection}]\n${c.content}`,
            )
            .join("\n\n---\n\n")
        : "Tidak ada potongan dokumen yang cocok atau dipilih.";

    const historyBlock = input.history
      .slice(-6)
      .map(
        (m) =>
          `${m.role === "user" ? "Mahasiswa" : "AcadeMate AI"}: ${m.content}`,
      )
      .join("\n");

    const systemInstruction = `Anda adalah AcadeMate AI Learning Assistant untuk mahasiswa Indonesia (fokus awal Universitas Budi Luhur).
Aturan wajib:
1. Bedakan secara eksplisit antara fakta yang berasal dari materi kuliah yang diunggah ("Berdasarkan materi...") dan pengetahuan umum akademik ("Pengetahuan umum...").
2. Jangan pernah mengarang nomor halaman atau kutipan dokumen yang tidak ada di blok Konteks Dokumen.
3. Untuk perhitungan IP/IPK atau angka eksak, tekankan verifikasi menggunakan kalkulator deterministik AcadeMate.
4. Mode pembelajaran aktif: ${MODE_INSTRUCTIONS[input.mode]}
${input.courseName ? `Mata kuliah aktif: ${input.courseName}.` : ""}`;

    const prompt = `Konteks Dokumen Terambil (RAG):
${contextBlock}

Riwayat Percakapan Singkat:
${historyBlock || "(Percakapan baru)"}

Pertanyaan Mahasiswa:
${input.question}`;

    if (input.mode === "flashcards") {
      const response = await withRetry((model) =>
        ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            systemInstruction,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                answer: {
                  type: Type.STRING,
                  description: "Pengantar singkat dalam Bahasa Indonesia.",
                },
                groundingType: {
                  type: Type.STRING,
                  description: "grounded, mixed, or general",
                },
                flashcards: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      front: { type: Type.STRING },
                      back: { type: Type.STRING },
                    },
                    required: ["front", "back"],
                  },
                },
              },
              required: ["answer", "groundingType", "flashcards"],
            },
          },
        }),
      );

      const parsed = parseGeminiJson(response.text) as {
        answer?: string;
        groundingType?: "grounded" | "mixed" | "general";
        flashcards?: FlashcardItem[];
      };

      return {
        answer:
          parsed.answer ??
          "Berikut kartu belajar (flashcards) yang disusun dari materi Anda.",
        groundingType:
          input.retrievedChunks.length > 0
            ? (parsed.groundingType ?? "grounded")
            : "general",
        flashcards: Array.isArray(parsed.flashcards) ? parsed.flashcards : [],
        usage: {
          promptTokens: response.usageMetadata?.promptTokenCount ?? 0,
          outputTokens: response.usageMetadata?.candidatesTokenCount ?? 0,
        },
      };
    }

    if (input.mode === "quiz") {
      const response = await withRetry((model) =>
        ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            systemInstruction,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                answer: {
                  type: Type.STRING,
                  description: "Pengantar singkat latihan soal.",
                },
                groundingType: {
                  type: Type.STRING,
                  description: "grounded, mixed, or general",
                },
                quiz: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      question: { type: Type.STRING },
                      options: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                      correctIndex: { type: Type.INTEGER },
                      explanation: { type: Type.STRING },
                    },
                    required: [
                      "question",
                      "options",
                      "correctIndex",
                      "explanation",
                    ],
                  },
                },
              },
              required: ["answer", "groundingType", "quiz"],
            },
          },
        }),
      );

      const parsed = parseGeminiJson(response.text) as {
        answer?: string;
        groundingType?: "grounded" | "mixed" | "general";
        quiz?: QuizQuestionItem[];
      };

      return {
        answer:
          parsed.answer ?? "Berikut latihan soal untuk menguji pemahaman Anda.",
        groundingType:
          input.retrievedChunks.length > 0
            ? (parsed.groundingType ?? "grounded")
            : "general",
        quiz: Array.isArray(parsed.quiz) ? parsed.quiz : [],
        usage: {
          promptTokens: response.usageMetadata?.promptTokenCount ?? 0,
          outputTokens: response.usageMetadata?.candidatesTokenCount ?? 0,
        },
      };
    }

    const response = await withRetry((model) =>
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction,
        },
      }),
    );

    const text = response.text?.trim();
    if (!text) {
      throw new GeminiServiceError(
        "Model mengembalikan respons kosong.",
        502,
        "EMPTY_RESPONSE",
      );
    }

    return {
      answer: text,
      groundingType: input.retrievedChunks.length > 0 ? "grounded" : "general",
      usage: {
        promptTokens: response.usageMetadata?.promptTokenCount ?? 0,
        outputTokens: response.usageMetadata?.candidatesTokenCount ?? 0,
      },
    };
  } catch (error) {
    mapGeminiError(error);
  }
}

export async function generateStructuredDocumentSummary(
  title: string,
  chunks: DocumentChunk[],
  detailLevel: SummaryDetailLevel,
): Promise<{
  summary: DocumentSummary;
  usage: { promptTokens: number; outputTokens: number };
}> {
  try {
    const ai = getGeminiClient();

    const detailDirective =
      detailLevel === "short"
        ? "Buat rangkuman ringkas (overview 2-3 kalimat, maksimal 3 poin per bagian)."
        : detailLevel === "medium"
          ? "Buat rangkuman seimbang untuk persiapan kuis/kuliah mingguan (overview 1 paragraf, cakupan tiap bab utama)."
          : "Buat rangkuman komprehensif dan mendetail untuk persiapan UTS/UAS beserta definisi lengkap dan rumus penting jika ada.";

    // Bound context safely across chunks so large documents don't overflow
    const selectedContent = chunks
      .slice(0, 18)
      .map((c) => `[${c.pageOrSection}]\n${c.content}`)
      .join("\n\n");

    const response = await withRetry((model) =>
      ai.models.generateContent({
        model,
        contents: `Judul Dokumen: ${title}\n\nIsi Dokumen:\n${selectedContent}`,
        config: {
          systemInstruction: `Anda adalah AI Document Summarizer AcadeMate. ${detailDirective}
Gunakan Bahasa Indonesia akademis yang bersih dan hanya ekstrak konsep, definisi, dan rumus yang benar-benar ada dalam dokumen. Jika tidak ada rumus matematis/teknis di dokumen, kembalikan array formulas kosong [].`,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              overview: { type: Type.STRING },
              chapterSummaries: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    chapter: { type: Type.STRING },
                    summary: { type: Type.STRING },
                  },
                  required: ["chapter", "summary"],
                },
              },
              keyConcepts: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              definitions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    term: { type: Type.STRING },
                    definition: { type: Type.STRING },
                  },
                  required: ["term", "definition"],
                },
              },
              formulas: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    expression: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                  },
                  required: ["name", "expression", "explanation"],
                },
              },
              conclusion: { type: Type.STRING },
              groundingNote: { type: Type.STRING },
            },
            required: [
              "overview",
              "chapterSummaries",
              "keyConcepts",
              "definitions",
              "formulas",
              "conclusion",
              "groundingNote",
            ],
          },
        },
      }),
    );

    const parsed = parseGeminiJson(response.text) as Omit<
      DocumentSummary,
      "detailLevel" | "generatedAt"
    >;

    return {
      summary: {
        detailLevel,
        generatedAt: new Date().toISOString(),
        overview: parsed.overview ?? "",
        chapterSummaries: Array.isArray(parsed.chapterSummaries)
          ? parsed.chapterSummaries
          : [],
        keyConcepts: Array.isArray(parsed.keyConcepts)
          ? parsed.keyConcepts
          : [],
        definitions: Array.isArray(parsed.definitions)
          ? parsed.definitions
          : [],
        formulas: Array.isArray(parsed.formulas) ? parsed.formulas : [],
        conclusion: parsed.conclusion ?? "",
        groundingNote:
          parsed.groundingNote ??
          `Dirangkum langsung dari ${chunks.length} segmen dokumen "${title}".`,
      },
      usage: {
        promptTokens: response.usageMetadata?.promptTokenCount ?? 0,
        outputTokens: response.usageMetadata?.candidatesTokenCount ?? 0,
      },
    };
  } catch (error) {
    mapGeminiError(error);
  }
}

export async function extractPdfTextWithGemini(
  base64Pdf: string,
  fileName: string,
): Promise<{ extractedText: string; pageEstimate: number }> {
  try {
    const ai = getGeminiClient();
    const response = await withRetry((model) =>
      ai.models.generateContent({
        model,
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: "application/pdf",
                data: base64Pdf,
              },
            },
            {
              text: `Ekstrak seluruh teks penting dari dokumen PDF "${fileName}" secara akurat per halaman. Tandai setiap pergantian halaman dengan format persis seperti [Halaman 1], [Halaman 2], dst. Pertahankan judul bab, poin, istilah, dan rumus tanpa menambah informasi di luar PDF.`,
            },
          ],
        },
      }),
    );

    const extractedText = response.text?.trim() ?? "";
    if (!extractedText) {
      throw new GeminiServiceError(
        "Tidak ada teks yang dapat diekstrak dari PDF.",
        422,
        "PDF_EMPTY",
      );
    }
    const pageMatches = extractedText.match(/\[Halaman\s+\d+\]/gi);
    return {
      extractedText,
      pageEstimate: pageMatches ? pageMatches.length : 1,
    };
  } catch (error) {
    mapGeminiError(error);
  }
}

const ALLOWED_OCR_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

export async function performImageOcrWithGemini(
  base64DataUrl: string,
): Promise<{ text: string; confidenceNote: string }> {
  try {
    const ai = getGeminiClient();
    const match = base64DataUrl.match(
      /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/,
    );
    if (!match) {
      throw new GeminiServiceError(
        "Format gambar tidak valid untuk proses OCR.",
        400,
        "INVALID_IMAGE",
      );
    }
    const rawMime = match[1].toLowerCase();
    if (!ALLOWED_OCR_MIMES.has(rawMime)) {
      throw new GeminiServiceError(
        "Jenis gambar OCR harus berupa JPG, PNG, atau WEBP.",
        400,
        "UNSUPPORTED_IMAGE_MIME",
      );
    }
    const mimeType = rawMime === "image/jpg" ? "image/jpeg" : rawMime;
    const data = match[2];
    if (data.length > 10 * 1024 * 1024) {
      throw new GeminiServiceError(
        "Ukuran gambar OCR melebihi batas. Perkecil atau potong area scan terlebih dahulu.",
        413,
        "IMAGE_TOO_LARGE",
      );
    }

    const response = await withRetry((model) =>
      ai.models.generateContent({
        model,
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data,
              },
            },
            {
              text: "Transkripsikan seluruh teks yang terbaca dari hasil pindai halaman dokumen ini secara rapi dalam format teks biasa. Jika ada bagian tulisan tangan atau teks buram yang berpotensi keliru, tandai dengan [kurang jelas].",
            },
          ],
        },
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              text: { type: Type.STRING },
              confidenceNote: { type: Type.STRING },
            },
            required: ["text", "confidenceNote"],
          },
        },
      }),
    );

    const rawText = (response.text ?? "").trim();
    let parsed: { text?: string; confidenceNote?: string } = {};
    try {
      parsed = parseGeminiJson<{ text?: string; confidenceNote?: string }>(
        rawText,
      );
    } catch {
      parsed = {
        text: rawText,
        confidenceNote:
          "Hasil OCR dapat memiliki kekeliruan pada tulisan tangan atau simbol matematis. Periksa kembali sebelum digunakan.",
      };
    }

    return {
      text: parsed.text ?? "",
      confidenceNote:
        parsed.confidenceNote ??
        "Hasil OCR dapat memiliki kekeliruan pada tulisan tangan atau simbol matematis. Periksa kembali sebelum digunakan.",
    };
  } catch (error) {
    mapGeminiError(error);
  }
}
