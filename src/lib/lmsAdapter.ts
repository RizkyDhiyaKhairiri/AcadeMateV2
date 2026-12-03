import type { Assignment, Course } from '../types/academic';

export interface LmsSyncPayload {
  providerName: string;
  courses: Course[];
  assignments: Assignment[];
  syncedAt: string;
  mode: 'manual_import' | 'official_api';
}

export interface LmsAdapter {
  readonly id: string;
  readonly name: string;
  readonly mode: 'manual_import' | 'official_api';
  readonly requiresUniversityApproval: boolean;
  getStatus(): {
    connected: boolean;
    message: string;
    supportsAutoSync: boolean;
  };
  parseImportJson(rawJson: string): LmsSyncPayload;
}

/**
 * MVP Manual Import Adapter.
 * Allows students to import structured course/assignment JSON without storing
 * external LMS credentials or scraping unauthorized portals.
 */
export class ManualLmsAdapter implements LmsAdapter {
  readonly id = 'manual-import-v1';
  readonly name = 'Manual Upload & Structured Import (MVP)';
  readonly mode = 'manual_import' as const;
  readonly requiresUniversityApproval = false;

  getStatus() {
    return {
      connected: true,
      message: 'Aktif untuk MVP. Mendukung upload dokumen dan impor jadwal JSON terstruktur tanpa menyimpan kredensial LMS.',
      supportsAutoSync: false,
    };
  }

  parseImportJson(rawJson: string): LmsSyncPayload {
    const parsed = JSON.parse(rawJson) as Partial<LmsSyncPayload>;
    if (!Array.isArray(parsed.courses) && !Array.isArray(parsed.assignments)) {
      throw new Error('Format JSON tidak valid: sertakan array "courses" atau "assignments".');
    }
    return {
      providerName: this.name,
      courses: Array.isArray(parsed.courses) ? parsed.courses : [],
      assignments: Array.isArray(parsed.assignments) ? parsed.assignments : [],
      syncedAt: new Date().toISOString(),
      mode: 'manual_import',
    };
  }
}

/**
 * Future Official Campus API / LTI 1.3 Adapter Blueprint (Universitas Budi Luhur).
 * Strictly awaits official university API / SSO authorization.
 */
export class OfficialCampusLmsAdapter implements LmsAdapter {
  readonly id = 'ubl-official-lms-adapter';
  readonly name = 'Universitas Budi Luhur Official LMS / LTI Adapter';
  readonly mode = 'official_api' as const;
  readonly requiresUniversityApproval = true;

  getStatus() {
    return {
      connected: false,
      message: 'Siap diintegrasikan saat API resmi / LTI 1.3 / Campus SSO tersedia dari pihak universitas. Tidak ada scraping atau penyimpanan kata sandi.',
      supportsAutoSync: true,
    };
  }

  parseImportJson(): LmsSyncPayload {
    throw new Error('Official Campus API belum diaktifkan — gunakan Manual Import atau hubungi admin integrasi universitas.');
  }
}

export const activeLmsAdapters: LmsAdapter[] = [
  new ManualLmsAdapter(),
  new OfficialCampusLmsAdapter(),
];
