import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Cpu,
  FileUp,
  Megaphone,
  Trash2,
  Users,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import type {
  AnalyticsData,
  Announcement,
  DocumentRecord,
  StudentRecord,
} from '../types';

export const AdminDashboardView: React.FC = () => {
  const [tab, setTab] = useState<'analytics' | 'documents' | 'announcements' | 'students'>(
    'analytics'
  );

  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);

  // Document upload form
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState('academics');
  const [docFile, setDocFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [docNotice, setDocNotice] = useState('');
  const [docError, setDocError] = useState('');

  // Announcement form
  const [annTitle, setAnnTitle] = useState('');
  const [annContent, setAnnContent] = useState('');
  const [annCategory, setAnnCategory] = useState<'exam' | 'event' | 'deadline' | 'academic' | 'general'>('exam');
  const [annPriority, setAnnPriority] = useState<'high' | 'normal' | 'low'>('normal');
  const [annDate, setAnnDate] = useState('2026-12-15');
  const [annBusy, setAnnBusy] = useState(false);

  // AI settings
  const [aiProvider, setAiProvider] = useState<'gemini' | 'ollama'>('gemini');
  const [ollamaModel, setOllamaModel] = useState('llama3.2');
  const [settingsSaved, setSettingsSaved] = useState('');

  const loadAll = async () => {
    try {
      const [ana, docs, anns, studs] = await Promise.all([
        apiRequest<AnalyticsData>('/api/admin/analytics'),
        apiRequest<{ documents: DocumentRecord[] }>('/api/documents'),
        apiRequest<{ announcements: Announcement[] }>('/api/announcements'),
        apiRequest<{ students: StudentRecord[] }>('/api/admin/students'),
      ]);
      setAnalytics(ana);
      setAiProvider(ana.aiSettings.provider);
      setOllamaModel(ana.aiSettings.ollamaModel);
      setDocuments(docs.documents);
      setAnnouncements(anns.announcements);
      setStudents(studs.students);
    } catch {
      // handled per view
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleUploadDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docFile) {
      setDocError('Select a PDF, DOCX, TXT, or MD file.');
      return;
    }
    setDocError('');
    setDocNotice('');
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', docFile);
      formData.append('title', docTitle);
      formData.append('category', docCategory);

      const res = await apiRequest<{ document: DocumentRecord; embeddedChunks: number }>(
        '/api/documents/upload',
        {
          method: 'POST',
          body: formData,
        }
      );
      setDocTitle('');
      setDocFile(null);
      setDocNotice(
        `Indexed "${res.document.title}" (${res.document.chunk_count} chunks, ${res.embeddedChunks} vector embeddings).`
      );
      await loadAll();
    } catch (err) {
      setDocError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteDocument = async (id: number) => {
    try {
      await apiRequest(`/api/documents/${id}`, { method: 'DELETE' });
      await loadAll();
    } catch {
      // ignore
    }
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setAnnBusy(true);
    try {
      await apiRequest('/api/announcements', {
        method: 'POST',
        body: JSON.stringify({
          title: annTitle,
          content: annContent,
          category: annCategory,
          priority: annPriority,
          eventDate: annDate,
        }),
      });
      setAnnTitle('');
      setAnnContent('');
      await loadAll();
    } finally {
      setAnnBusy(false);
    }
  };

  const handleDeleteAnnouncement = async (id: number) => {
    await apiRequest(`/api/announcements/${id}`, { method: 'DELETE' });
    await loadAll();
  };

  const handleToggleStudent = async (student: StudentRecord) => {
    await apiRequest(`/api/admin/students/${student.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: student.is_active !== 1 }),
    });
    await loadAll();
  };

  const handleSaveAiSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsSaved('');
    await apiRequest('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify({ provider: aiProvider, ollamaModel }),
    });
    setSettingsSaved('AI model routing updated.');
    await loadAll();
  };

  const totalFeedback =
    (analytics?.feedbackStats.positive ?? 0) + (analytics?.feedbackStats.negative ?? 0);
  const approvalRate =
    totalFeedback > 0
      ? Math.round(((analytics?.feedbackStats.positive ?? 0) / totalFeedback) * 100)
      : 100;
  const maxDaily = Math.max(
    1,
    ...(analytics?.dailyActivity.map((d) => d.queries) ?? [1])
  );
  const maxTopic = Math.max(
    1,
    ...(analytics?.popularTopics.map((t) => t.count) ?? [1])
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Administrator Console
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Manage RAG knowledge base documents, campus announcements, student accounts, and usage
            analytics.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
          {[
            { id: 'analytics', label: 'Analytics', icon: BarChart3 },
            { id: 'documents', label: 'Documents (RAG)', icon: FileUp },
            { id: 'announcements', label: 'Announcements', icon: Megaphone },
            { id: 'students', label: 'Students & AI Model', icon: Users },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as typeof tab)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                  tab === item.id
                    ? 'bg-white text-violet-700 shadow-xs dark:bg-slate-900 dark:text-violet-400'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {tab === 'analytics' && (
        <div className="space-y-6">
          {/* 4 KPI Strip */}
          <div className="grid grid-cols-2 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
            <div className="p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Registered Students
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
                {analytics?.totalStudents ?? 0}
              </div>
            </div>
            <div className="p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Total Chatbot Queries
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-blue-700 tabular-nums dark:text-blue-400">
                {analytics?.totalQueries ?? 0}
              </div>
            </div>
            <div className="p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Indexed Knowledge Docs
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-violet-700 tabular-nums dark:text-violet-400">
                {analytics?.totalDocuments ?? 0}
              </div>
            </div>
            <div className="p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Feedback Approval
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
                {approvalRate}%
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                {analytics?.feedbackStats.positive ?? 0} helpful ·{' '}
                {analytics?.feedbackStats.negative ?? 0} unhelpful
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Daily Activity */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Daily Chatbot Activity (Last 7 Days)
              </h2>
              <div className="mt-5 flex h-44 items-end gap-3">
                {(analytics?.dailyActivity || []).map((day) => {
                  const pct = Math.max(8, Math.round((day.queries / maxDaily) * 100));
                  return (
                    <div key={day.day} className="flex flex-1 flex-col items-center gap-2">
                      <span className="font-mono text-xs font-medium text-slate-700 tabular-nums dark:text-slate-300">
                        {day.queries}
                      </span>
                      <div className="flex h-28 w-full items-end rounded-t-md bg-slate-100 p-1 dark:bg-slate-800">
                        <div
                          className="w-full rounded-sm bg-blue-600 dark:bg-blue-500"
                          style={{ height: `${pct}%` }}
                        />
                      </div>
                      <span className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                        {day.day.slice(5)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Popular Topics */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Popular Academic &amp; Campus Topics
              </h2>
              <div className="mt-4 space-y-3.5">
                {(analytics?.popularTopics || []).map((t) => {
                  const widthPct = Math.round((t.count / maxTopic) * 100);
                  return (
                    <div key={t.topic}>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {t.topic}
                        </span>
                        <span className="font-mono text-slate-500 tabular-nums dark:text-slate-400">
                          {t.count} queries
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-violet-600 dark:bg-violet-500"
                          style={{ width: `${widthPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Top FAQs Table */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Most Frequently Asked Questions
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                  <tr>
                    <th className="px-5 py-3 font-medium">Question</th>
                    <th className="px-5 py-3 font-medium">Topic</th>
                    <th className="px-5 py-3 text-right font-medium">Count</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {(analytics?.topFaqs || []).map((faq, idx) => (
                    <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-5 py-3 text-xs font-medium text-slate-900 dark:text-white">
                        {faq.question}
                      </td>
                      <td className="px-5 py-3 text-xs text-slate-600 dark:text-slate-400">
                        {faq.topic}
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums dark:text-white">
                        {faq.ask_count}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'documents' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleUploadDocument}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 lg:col-span-4 dark:border-slate-800 dark:bg-slate-900"
          >
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Upload College Document
            </h2>
            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Supports PDF, DOCX, TXT, and MD up to 10 MB. Text is automatically chunked and
              embedded for RAG retrieval.
            </p>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Document Title
              </label>
              <input
                type="text"
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder="e.g. Hostel Rules & Mess Menu 2026"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Category
              </label>
              <select
                value={docCategory}
                onChange={(e) => setDocCategory(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value="academics">Academics &amp; Syllabus</option>
                <option value="admissions">Admissions &amp; Fees</option>
                <option value="examinations">Examinations &amp; Calendar</option>
                <option value="facilities">Facilities &amp; Hostel</option>
                <option value="general">General Policy</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Document File
              </label>
              <input
                type="file"
                accept=".pdf,.docx,.txt,.md"
                onChange={(e) => setDocFile(e.target.files?.[0] || null)}
                className="mt-1 block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-blue-700 hover:file:bg-blue-100 dark:text-slate-300 dark:file:bg-blue-950 dark:file:text-blue-300"
              />
            </div>

            {docError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                {docError}
              </div>
            )}
            {docNotice && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                {docNotice}
              </div>
            )}

            <button
              type="submit"
              disabled={uploading}
              className="w-full rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-60"
            >
              {uploading ? 'Extracting & Embedding...' : 'Upload & Index Document'}
            </button>
          </form>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-8 dark:border-slate-800 dark:bg-slate-900">
            <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Indexed Knowledge Base ({documents.length})
              </h2>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {documents.map((doc) => (
                <div
                  key={doc.id}
                  className="flex items-center justify-between gap-4 px-5 py-4"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                      {doc.title}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                      <span>{doc.filename}</span>
                      <span aria-hidden="true">·</span>
                      <span className="uppercase">{doc.file_type}</span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{doc.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{doc.chunk_count} chunks</span>
                      <span aria-hidden="true">·</span>
                      <span>{doc.char_count.toLocaleString()} chars</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteDocument(doc.id)}
                    aria-label={`Delete ${doc.title}`}
                    className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'announcements' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleCreateAnnouncement}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Publish Announcement
            </h2>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Headline
              </label>
              <input
                type="text"
                required
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                placeholder="e.g. Mid-Term Examination Seating Arrangement"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Category
                </label>
                <select
                  value={annCategory}
                  onChange={(e) =>
                    setAnnCategory(
                      e.target.value as 'exam' | 'event' | 'deadline' | 'academic' | 'general'
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  <option value="exam">Exam</option>
                  <option value="deadline">Deadline</option>
                  <option value="academic">Academic</option>
                  <option value="event">Event</option>
                  <option value="general">General</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Priority
                </label>
                <select
                  value={annPriority}
                  onChange={(e) =>
                    setAnnPriority(e.target.value as 'high' | 'normal' | 'low')
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  <option value="high">High</option>
                  <option value="normal">Normal</option>
                  <option value="low">Low</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Date
                </label>
                <input
                  type="date"
                  value={annDate}
                  onChange={(e) => setAnnDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-2 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Announcement Body
              </label>
              <textarea
                rows={4}
                required
                value={annContent}
                onChange={(e) => setAnnContent(e.target.value)}
                placeholder="Write clear instructions, room numbers, or deadline details..."
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <button
              type="submit"
              disabled={annBusy}
              className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {annBusy ? 'Publishing...' : 'Publish Announcement'}
            </button>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="border-b border-slate-200 pb-3 font-display text-base font-semibold text-slate-900 dark:border-slate-800 dark:text-white">
              Active Campus Notices ({announcements.length})
            </h2>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {announcements.map((a) => (
                <div key={a.id} className="flex items-start justify-between gap-4 py-4">
                  <div>
                    <div className="flex items-center gap-2 font-mono text-xs text-slate-500 dark:text-slate-400">
                      <span className="capitalize text-blue-700 dark:text-blue-400">
                        {a.category}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{a.event_date || a.created_at.slice(0, 10)}</span>
                    </div>
                    <h3 className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                      {a.title}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {a.content}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteAnnouncement(a.id)}
                    aria-label={`Delete ${a.title}`}
                    className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'students' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-8 dark:border-slate-800 dark:bg-slate-900">
            <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Registered Student Accounts ({students.length})
              </h2>
            </div>
            {students.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No students have registered yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3 font-medium">Student</th>
                      <th className="px-4 py-3 font-medium">Department</th>
                      <th className="px-4 py-3 font-medium">Sem</th>
                      <th className="px-4 py-3 text-right font-medium">Queries</th>
                      <th className="px-4 py-3 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {students.map((st) => (
                      <tr key={st.id}>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {st.full_name}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            {st.email} · {st.student_id || 'N/A'}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                          {st.department}
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums">Sem {st.semester}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">
                          {st.query_count}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleToggleStudent(st)}
                            className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                              st.is_active === 1
                                ? 'border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                                : 'border-emerald-500 text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400'
                            }`}
                          >
                            {st.is_active === 1 ? 'Disable' : 'Activate'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <form
            onSubmit={handleSaveAiSettings}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 lg:col-span-4 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center gap-2">
              <Cpu className="h-4 w-4 text-violet-600 dark:text-violet-400" />
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                AI Model Provider
              </h2>
            </div>
            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Select Gemini cloud inference or route chat queries to a locally hosted Ollama model.
            </p>

            <div className="space-y-2">
              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                <input
                  type="radio"
                  name="provider"
                  checked={aiProvider === 'gemini'}
                  onChange={() => setAiProvider('gemini')}
                  className="mt-0.5"
                />
                <div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    Gemini API (Recommended)
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Uses server-side Gemini 4 Hydrogen + Gemini Embedding 2
                  </div>
                </div>
              </label>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                <input
                  type="radio"
                  name="provider"
                  checked={aiProvider === 'ollama'}
                  onChange={() => setAiProvider('ollama')}
                  className="mt-0.5"
                />
                <div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    Local Ollama Model
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Requires OLLAMA_BASE_URL set to local Ollama endpoint
                  </div>
                </div>
              </label>
            </div>

            {aiProvider === 'ollama' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Ollama Model Name
                </label>
                <input
                  type="text"
                  value={ollamaModel}
                  onChange={(e) => setOllamaModel(e.target.value)}
                  placeholder="llama3.2"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
            )}

            {settingsSaved && (
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                {settingsSaved}
              </p>
            )}

            <button
              type="submit"
              className="w-full rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              Save Model Configuration
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
