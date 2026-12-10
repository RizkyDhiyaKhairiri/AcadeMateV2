import React, { useEffect, useState } from 'react';
import { ArrowLeft, GraduationCap } from 'lucide-react';

interface PolicyPageProps {
  slug: 'privacy' | 'cookies';
  onNavigate: (path: string) => void;
}

const TITLES: Record<PolicyPageProps['slug'], string> = {
  privacy: 'Kebijakan Privasi',
  cookies: 'Kebijakan Cookie',
};

export function PolicyPage({ slug, onNavigate }: PolicyPageProps) {
  const [content, setContent] = useState<string>('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`/api/docs/${slug}`)
      .then((res) => res.json())
      .then((data) => {
        if (active) setContent(data.content ?? '');
      })
      .catch(() => {
        if (active) setContent('Gagal memuat dokumen. Silakan coba lagi nanti.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] py-10 px-4 sm:px-6">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#0F172A] min-h-[44px]"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Kembali ke Beranda</span>
          </button>
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-[#172554] text-white flex items-center justify-center">
              <GraduationCap className="w-4 h-4" aria-hidden="true" />
            </span>
            <span className="font-display font-bold text-base text-[#172554]">AcadeMate</span>
          </div>
        </div>

        <section className="bg-white border border-[#E2E8F0] rounded-xl p-6 sm:p-7">
          <h1 className="font-display text-xl font-bold mb-4">{TITLES[slug]}</h1>
          {loading ? (
            <p className="text-sm text-slate-500">Memuat...</p>
          ) : (
            <pre className="whitespace-pre-wrap font-sans text-sm text-slate-700 leading-relaxed">
              {content}
            </pre>
          )}
        </section>
      </div>
    </div>
  );
}