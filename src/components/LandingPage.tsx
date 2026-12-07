import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  FileText,
  GraduationCap,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import type { Announcement, User } from '../types';

interface LandingPageProps {
  user: User | null;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onOpenAuth: (initialTab?: 'student' | 'admin') => void;
  onEnterWorkspace: () => void;
}

interface PublicOverview {
  institution: string;
  documentsIndexed: number;
  announcements: Announcement[];
  sampleDocs: Array<{
    id: number;
    title: string;
    filename: string;
    category: string;
    chunk_count: number;
  }>;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  user,
  theme,
  onToggleTheme,
  onOpenAuth,
  onEnterWorkspace,
}) => {
  const [overview, setOverview] = useState<PublicOverview | null>(null);
  const [heroImgError, setHeroImgError] = useState(false);
  const [studyImgError, setStudyImgError] = useState(false);

  useEffect(() => {
    apiRequest<PublicOverview>('/api/public/overview')
      .then(setOverview)
      .catch(() => setOverview(null));
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-950/95">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4">
          <a
            href="#overview"
            className="font-display text-xl font-bold tracking-tight text-blue-700 whitespace-nowrap shrink-0 dark:text-blue-400"
          >
            CampusAI
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a
              href="#overview"
              className="whitespace-nowrap shrink-0 hover:text-blue-600 hover:underline underline-offset-4 dark:hover:text-blue-400"
            >
              Overview
            </a>
            <a
              href="#capabilities"
              className="whitespace-nowrap shrink-0 hover:text-blue-600 hover:underline underline-offset-4 dark:hover:text-blue-400"
            >
              Capabilities
            </a>
            <a
              href="#announcements"
              className="whitespace-nowrap shrink-0 hover:text-blue-600 hover:underline underline-offset-4 dark:hover:text-blue-400"
            >
              Announcements
            </a>
            <a
              href="#knowledge-base"
              className="whitespace-nowrap shrink-0 hover:text-blue-600 hover:underline underline-offset-4 dark:hover:text-blue-400"
            >
              Knowledge Base
            </a>
          </nav>

          <div className="shrink-0">
            {user ? (
              <button
                type="button"
                onClick={onEnterWorkspace}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              >
                Open Workspace
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenAuth('student')}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      <main>
        {/* Hero Split */}
        <section id="overview" className="mx-auto max-w-7xl px-6 pt-12 pb-10 lg:pt-16">
          <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
            <div className="flex flex-col justify-between lg:col-span-6">
              <div>
                <p className="text-sm font-medium text-violet-700 dark:text-violet-400">
                  Novawood Institute of Technology &amp; Sciences
                </p>
                <h1 className="mt-3 max-w-2xl font-display text-4xl font-bold tracking-tight text-slate-900 [text-wrap:balance] sm:text-5xl dark:text-white">
                  Intelligent campus guidance, grounded in official documents.
                </h1>
                <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 dark:text-slate-300">
                  CampusAI connects students to verified handbook policies, exam schedules,
                  admissions rules, study note generators, and live college announcements through
                  semantic document retrieval.
                </p>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => (user ? onEnterWorkspace() : onOpenAuth('student'))}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 whitespace-nowrap shrink-0"
                >
                  {user ? 'Go to Student Dashboard' : 'Launch Student Assistant'}
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => (user ? onEnterWorkspace() : onOpenAuth('admin'))}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <ShieldCheck className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                  Admin Console
                </button>
                <button
                  type="button"
                  onClick={onToggleTheme}
                  aria-label="Toggle light or dark theme"
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  {theme === 'light' ? (
                    <>
                      <Moon className="h-4 w-4" />
                      Dark Mode
                    </>
                  ) : (
                    <>
                      <Sun className="h-4 w-4" />
                      Light Mode
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-72 w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 lg:h-full lg:min-h-[380px] dark:border-slate-800 dark:bg-slate-900">
                {!heroImgError ? (
                  <img
                    src="/src/assets/images/hero_campus_library_1796633096060.jpg"
                    alt="Novawood Institute Central Library and Student Commons"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgError(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-blue-50 to-violet-50 p-8 text-center dark:from-slate-900 dark:to-slate-800">
                    <GraduationCap className="h-12 w-12 text-blue-600 dark:text-blue-400" />
                    <p className="mt-3 font-display text-lg font-semibold">
                      Novawood Central Academic Commons
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Full-width 4-Column Institutional Metrics Strip */}
          <div className="mt-10 grid grid-cols-2 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
            <div className="p-5">
              <div className="font-mono text-2xl font-semibold text-blue-700 tabular-nums dark:text-blue-400">
                {overview?.documentsIndexed ?? 4}
              </div>
              <div className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Indexed College Manuals
              </div>
            </div>
            <div className="p-5">
              <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-white">
                93.4%
              </div>
              <div className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Campus Placement Rate
              </div>
            </div>
            <div className="p-5">
              <div className="font-mono text-2xl font-semibold text-violet-700 tabular-nums dark:text-violet-400">
                68,000+
              </div>
              <div className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Library Print &amp; Digital Volumes
              </div>
            </div>
            <div className="p-5">
              <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-white">
                148
              </div>
              <div className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Recruiting Companies (2025-26)
              </div>
            </div>
          </div>
        </section>

        {/* Capabilities & Smart Study Showcase */}
        <section
          id="capabilities"
          className="border-t border-slate-200 bg-white py-16 dark:border-slate-800 dark:bg-slate-900/50"
        >
          <div className="mx-auto max-w-7xl px-6">
            <div className="grid grid-cols-1 items-stretch gap-12 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <div className="h-72 w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 lg:h-full lg:min-h-[420px] dark:border-slate-800 dark:bg-slate-900">
                  {!studyImgError ? (
                    <img
                      src="/src/assets/images/campus_study_space_1796633096093.jpg"
                      alt="Student study desk with structured notes and geometric diagrams"
                      referrerPolicy="no-referrer"
                      onError={() => setStudyImgError(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center p-8 text-center">
                      <BookOpen className="h-10 w-10 text-blue-600 dark:text-blue-400" />
                      <p className="mt-2 font-medium">Smart Academic Workspace</p>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-col justify-center lg:col-span-7">
                <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance] dark:text-white">
                  Built for academic clarity and verifiable campus answers
                </h2>
                <p className="mt-3 text-base text-slate-600 dark:text-slate-300">
                  Every module connects directly to SQLite storage, vector document retrieval, and
                  server-side AI orchestration.
                </p>

                <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2">
                  <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                      01. Document-Grounded RAG
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                      Semantic vector search over uploaded PDF, DOCX, and TXT handbooks with inline
                      source citations and unknown-query protection.
                    </p>
                  </div>

                  <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                      02. Smart Academic Tools
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                      Generate concise revision notes, document summaries, interactive MCQ quizzes,
                      and step-by-step concept breakdowns.
                    </p>
                  </div>

                  <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                      03. Study Planner &amp; Deadlines
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                      Track assignment due dates, exam schedules, and personalized 7-day study
                      plans inside your student hub.
                    </p>
                  </div>

                  <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                      04. Admin Analytics &amp; Control
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                      Monitor frequently asked questions, manage student accounts, publish
                      announcements, and switch between Gemini or local Ollama models.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Live Announcements & Indexed Knowledge Base */}
        <section id="announcements" className="mx-auto max-w-7xl px-6 py-16">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
                <div>
                  <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                    Campus Announcements
                  </h2>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                    Official examination schedules, fee windows, and academic notices.
                  </p>
                </div>
                <Calendar className="h-5 w-5 text-blue-600 dark:text-blue-400" />
              </div>

              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {(overview?.announcements || []).map((item) => (
                  <article key={item.id} className="py-5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-medium capitalize text-blue-700 dark:text-blue-400">
                        {item.category}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {item.event_date || item.created_at.slice(0, 10)}
                      </span>
                      {item.priority === 'high' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-amber-700 dark:text-amber-400">
                            Priority Notice
                          </span>
                        </>
                      )}
                    </div>
                    <h3 className="mt-1.5 font-display text-base font-semibold text-slate-900 dark:text-white">
                      {item.title}
                    </h3>
                    <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      {item.content}
                    </p>
                  </article>
                ))}
              </div>
            </div>

            <div id="knowledge-base" className="lg:col-span-5">
              <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
                  <div>
                    <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                      Indexed Knowledge Base
                    </h2>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                      Verified documents searched by CampusAI RAG.
                    </p>
                  </div>
                  <FileText className="h-5 w-5 text-violet-600 dark:text-violet-400" />
                </div>

                <ul className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
                  {(overview?.sampleDocs || []).map((doc) => (
                    <li key={doc.id} className="py-3.5">
                      <div className="text-sm font-medium text-slate-900 dark:text-white">
                        {doc.title}
                      </div>
                      <div className="mt-1 flex items-center gap-2 font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        <span>{doc.filename}</span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{doc.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{doc.chunk_count} chunks</span>
                      </div>
                    </li>
                  ))}
                </ul>

                <div className="mt-6">
                  <button
                    type="button"
                    onClick={() => (user ? onEnterWorkspace() : onOpenAuth('student'))}
                    className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
                  >
                    {user ? 'Ask Questions in Chatbot' : 'Sign In to Query Documents'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-8 dark:border-slate-800 dark:bg-slate-950">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-6 sm:flex-row">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            CampusAI · Novawood Institute of Technology &amp; Sciences
          </p>
          <div className="flex items-center gap-6 text-sm text-slate-600 dark:text-slate-400">
            <button
              type="button"
              onClick={onToggleTheme}
              className="hover:text-slate-900 dark:hover:text-white"
            >
              Switch to {theme === 'light' ? 'Dark' : 'Light'} Theme
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('admin')}
              className="hover:text-slate-900 dark:hover:text-white"
            >
              Admin Access
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
