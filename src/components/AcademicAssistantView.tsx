import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Circle,
  Plus,
  Trash2,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import type { AcademicMode, DocumentRecord, MCQItem, Reminder, StudyMaterial } from '../types';
import { MarkdownRenderer } from './MarkdownRenderer';

const ACADEMIC_MODES: Array<{ id: AcademicMode; label: string; desc: string }> = [
  { id: 'notes', label: 'Short Notes', desc: 'Concise revision sheet with formulas & key points' },
  { id: 'summary', label: 'Document Summary', desc: 'Distill lengthy notes or college documents' },
  { id: 'mcq', label: 'MCQ Quiz', desc: 'Interactive 5-question conceptual quiz' },
  { id: 'practice', label: 'Practice Questions', desc: 'Short & long exam questions with answer outlines' },
  { id: 'explain', label: 'Step-by-Step', desc: 'Plain-language breakdown with worked example' },
  { id: 'study_plan', label: '7-Day Study Plan', desc: 'Daily schedule and active recall blocks' },
];

export const AcademicAssistantView: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'generator' | 'planner'>('generator');

  // Smart Academic Generator state
  const [mode, setMode] = useState<AcademicMode>('notes');
  const [subject, setSubject] = useState('Operating Systems (CS301)');
  const [documentId, setDocumentId] = useState<number | ''>('');
  const [inputText, setInputText] = useState('');
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [materials, setMaterials] = useState<StudyMaterial[]>([]);
  const [selectedMaterial, setSelectedMaterial] = useState<StudyMaterial | null>(null);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState('');

  // Interactive MCQ state
  const [mcqAnswers, setMcqAnswers] = useState<Record<number, number>>({});
  const [mcqSubmitted, setMcqSubmitted] = useState(false);

  // Study Planner & Reminders state
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [remFilter, setRemFilter] = useState<'all' | 'pending' | 'completed'>('all');
  const [remTitle, setRemTitle] = useState('');
  const [remCourse, setRemCourse] = useState('');
  const [remCategory, setRemCategory] = useState<'assignment' | 'exam' | 'study' | 'deadline'>('assignment');
  const [remPriority, setRemPriority] = useState<'high' | 'medium' | 'low'>('medium');
  const [remDueDate, setRemDueDate] = useState('2026-12-12');
  const [remError, setRemError] = useState('');

  useEffect(() => {
    apiRequest<{ documents: DocumentRecord[] }>('/api/documents')
      .then((d) => setDocuments(d.documents))
      .catch(() => {});
    apiRequest<{ materials: StudyMaterial[] }>('/api/academics/materials')
      .then((d) => {
        setMaterials(d.materials);
        if (d.materials.length > 0) setSelectedMaterial(d.materials[0]);
      })
      .catch(() => {});
    apiRequest<{ reminders: Reminder[] }>('/api/reminders')
      .then((d) => setReminders(d.reminders))
      .catch(() => {});
  }, []);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenError('');
    setGenerating(true);
    setMcqAnswers({});
    setMcqSubmitted(false);
    try {
      const data = await apiRequest<{ material: StudyMaterial }>('/api/academics/generate', {
        method: 'POST',
        body: JSON.stringify({
          mode,
          subject,
          inputText,
          documentId: documentId || undefined,
        }),
      });
      setMaterials((prev) => [data.material, ...prev]);
      setSelectedMaterial(data.material);
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Generation failed.');
    } finally {
      setGenerating(false);
    }
  };

  const handleDeleteMaterial = async (id: number) => {
    try {
      await apiRequest(`/api/academics/materials/${id}`, { method: 'DELETE' });
      const next = materials.filter((m) => m.id !== id);
      setMaterials(next);
      if (selectedMaterial?.id === id) {
        setSelectedMaterial(next[0] || null);
      }
    } catch {
      // ignore
    }
  };

  const handleAddReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    setRemError('');
    try {
      const data = await apiRequest<{ reminder: Reminder }>('/api/reminders', {
        method: 'POST',
        body: JSON.stringify({
          title: remTitle,
          courseCode: remCourse,
          category: remCategory,
          priority: remPriority,
          dueDate: remDueDate,
        }),
      });
      setReminders((prev) => [data.reminder, ...prev]);
      setRemTitle('');
      setRemCourse('');
    } catch (err) {
      setRemError(err instanceof Error ? err.message : 'Unable to add reminder.');
    }
  };

  const handleToggleReminder = async (rem: Reminder) => {
    try {
      const data = await apiRequest<{ reminder: Reminder }>(`/api/reminders/${rem.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ completed: rem.completed === 0 }),
      });
      setReminders((prev) => prev.map((r) => (r.id === rem.id ? data.reminder : r)));
    } catch {
      // ignore
    }
  };

  const handleDeleteReminder = async (id: number) => {
    try {
      await apiRequest(`/api/reminders/${id}`, { method: 'DELETE' });
      setReminders((prev) => prev.filter((r) => r.id !== id));
    } catch {
      // ignore
    }
  };

  const parsedMcqs: MCQItem[] | null = (() => {
    if (!selectedMaterial || selectedMaterial.mode !== 'mcq') return null;
    try {
      const list = JSON.parse(selectedMaterial.output_content);
      return Array.isArray(list) ? list : null;
    } catch {
      return null;
    }
  })();

  const mcqScore =
    parsedMcqs?.reduce((acc, q, idx) => (mcqAnswers[idx] === q.correctIndex ? acc + 1 : acc), 0) ??
    0;

  const filteredReminders = reminders.filter((r) => {
    if (remFilter === 'pending') return r.completed === 0;
    if (remFilter === 'completed') return r.completed === 1;
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Smart Academic Assistant
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Generate revision notes, interactive MCQ quizzes, concept breakdowns, and manage study
            deadlines.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setActiveTab('generator')}
            className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'generator'
                ? 'bg-white text-blue-700 shadow-xs dark:bg-slate-900 dark:text-blue-400'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            Study Material Generator
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('planner')}
            className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'planner'
                ? 'bg-white text-blue-700 shadow-xs dark:bg-slate-900 dark:text-blue-400'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <CalendarClock className="h-3.5 w-3.5" />
            Study Planner &amp; Deadlines
          </button>
        </div>
      </div>

      {activeTab === 'generator' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Generator Form */}
          <div className="space-y-4 lg:col-span-5">
            <form
              onSubmit={handleGenerate}
              className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-slate-900"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Assistant Mode
                </label>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {ACADEMIC_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMode(m.id)}
                      className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                        mode === m.id
                          ? 'border-blue-600 bg-blue-50 text-blue-900 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-200'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="text-xs font-semibold">{m.label}</div>
                    </button>
                  ))}
                </div>
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                  {ACADEMIC_MODES.find((m) => m.id === mode)?.desc}
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Subject / Course
                </label>
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. Data Structures & Algorithms"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Reference College Document (Optional)
                </label>
                <select
                  value={documentId}
                  onChange={(e) =>
                    setDocumentId(e.target.value ? Number(e.target.value) : '')
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  <option value="">None (use topic or pasted notes below)</option>
                  {documents.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.title} ({d.filename})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Topic or Paste Lecture Material
                </label>
                <textarea
                  rows={5}
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="Describe a concept (e.g., Process Synchronization, Deadlocks & Banker's Algorithm) or paste study notes to summarize..."
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              {genError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                  {genError}
                </div>
              )}

              <button
                type="submit"
                disabled={generating}
                className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60"
              >
                {generating ? 'Generating Study Material...' : 'Generate Material'}
              </button>
            </form>

            {/* Saved History */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Generated Library
              </h2>
              {materials.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  Your generated notes, summaries, and MCQ quizzes will appear here.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-slate-200 dark:divide-slate-800">
                  {materials.slice(0, 8).map((mat) => (
                    <li
                      key={mat.id}
                      className="flex items-center justify-between gap-2 py-2.5"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedMaterial(mat);
                          setMcqAnswers({});
                          setMcqSubmitted(false);
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div
                          className={`truncate text-xs font-semibold ${
                            selectedMaterial?.id === mat.id
                              ? 'text-blue-600 dark:text-blue-400'
                              : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {mat.title}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {mat.mode} · {mat.subject}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteMaterial(mat.id)}
                        aria-label={`Delete ${mat.title}`}
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Output Stage */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
            {!selectedMaterial ? (
              <div className="flex h-full min-h-[360px] flex-col items-center justify-center text-center">
                <BookOpen className="h-10 w-10 text-slate-300 dark:text-slate-700" />
                <h3 className="mt-3 font-display text-base font-semibold text-slate-900 dark:text-white">
                  Ready to build study materials
                </h3>
                <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  Pick a mode on the left, enter a topic or select an indexed college document, and
                  generate notes, MCQs, or a 7-day study plan.
                </p>
              </div>
            ) : (
              <div>
                <div className="border-b border-slate-200 pb-4 dark:border-slate-800">
                  <div className="font-mono text-xs text-violet-700 dark:text-violet-400">
                    {selectedMaterial.mode.toUpperCase()} · {selectedMaterial.subject}
                  </div>
                  <h2 className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white">
                    {selectedMaterial.title}
                  </h2>
                </div>

                {parsedMcqs ? (
                  <div className="mt-5 space-y-6">
                    {parsedMcqs.map((q, qIdx) => {
                      const chosen = mcqAnswers[qIdx];
                      return (
                        <div
                          key={qIdx}
                          className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/60"
                        >
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">
                            <span className="mr-2 font-mono text-blue-600 tabular-nums dark:text-blue-400">
                              Q{qIdx + 1}.
                            </span>
                            {q.question}
                          </p>

                          <div className="mt-3 space-y-2">
                            {q.options.map((opt, optIdx) => {
                              const isSelected = chosen === optIdx;
                              const isCorrect = q.correctIndex === optIdx;
                              let stateClass =
                                'border-slate-200 bg-white text-slate-700 hover:border-blue-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300';

                              if (mcqSubmitted) {
                                if (isCorrect) {
                                  stateClass =
                                    'border-emerald-500 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200';
                                } else if (isSelected && !isCorrect) {
                                  stateClass =
                                    'border-red-500 bg-red-50 text-red-900 dark:bg-red-950/40 dark:text-red-200';
                                }
                              } else if (isSelected) {
                                stateClass =
                                  'border-blue-600 bg-blue-50 text-blue-900 dark:border-blue-500 dark:bg-blue-950/40 dark:text-blue-200';
                              }

                              return (
                                <button
                                  key={optIdx}
                                  type="button"
                                  disabled={mcqSubmitted}
                                  onClick={() =>
                                    setMcqAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))
                                  }
                                  className={`w-full rounded-lg border px-3.5 py-2.5 text-left text-xs font-medium transition-colors ${stateClass}`}
                                >
                                  <span className="mr-2 font-mono">
                                    {String.fromCharCode(65 + optIdx)}.
                                  </span>
                                  {opt}
                                </button>
                              );
                            })}
                          </div>

                          {mcqSubmitted && (
                            <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                              <strong className="text-slate-900 dark:text-white">
                                Explanation:
                              </strong>{' '}
                              {q.explanation}
                            </p>
                          )}
                        </div>
                      );
                    })}

                    <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-4 dark:border-slate-800">
                      {mcqSubmitted ? (
                        <div className="font-mono text-sm font-semibold text-blue-700 tabular-nums dark:text-blue-400">
                          Score: {mcqScore} / {parsedMcqs.length} Correct
                        </div>
                      ) : (
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          Select an answer for each question, then grade your quiz.
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          if (mcqSubmitted) {
                            setMcqSubmitted(false);
                            setMcqAnswers({});
                          } else {
                            setMcqSubmitted(true);
                          }
                        }}
                        className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                      >
                        {mcqSubmitted ? 'Retake Quiz' : 'Submit & Grade Quiz'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-5">
                    <MarkdownRenderer content={selectedMaterial.output_content} />
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Study Planner & Reminders Tab */
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleAddReminder}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 lg:col-span-4 dark:border-slate-800 dark:bg-slate-900"
          >
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Add Study Task or Reminder
            </h2>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Task Title
              </label>
              <input
                type="text"
                required
                value={remTitle}
                onChange={(e) => setRemTitle(e.target.value)}
                placeholder="e.g. Complete OS Lab Record 5"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Course Code
                </label>
                <input
                  type="text"
                  value={remCourse}
                  onChange={(e) => setRemCourse(e.target.value)}
                  placeholder="CS301"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Due Date
                </label>
                <input
                  type="date"
                  required
                  value={remDueDate}
                  onChange={(e) => setRemDueDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Category
                </label>
                <select
                  value={remCategory}
                  onChange={(e) =>
                    setRemCategory(
                      e.target.value as 'assignment' | 'exam' | 'study' | 'deadline'
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  <option value="assignment">Assignment</option>
                  <option value="exam">Exam Prep</option>
                  <option value="study">Study Block</option>
                  <option value="deadline">College Deadline</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Priority
                </label>
                <select
                  value={remPriority}
                  onChange={(e) =>
                    setRemPriority(e.target.value as 'high' | 'medium' | 'low')
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>
            </div>

            {remError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                {remError}
              </div>
            )}

            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              Add Reminder
            </button>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-8 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Upcoming Tasks &amp; Deadlines
              </h2>

              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                {(['all', 'pending', 'completed'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setRemFilter(f)}
                    className={`rounded-md px-3 py-1 text-xs font-medium capitalize transition-colors ${
                      remFilter === f
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            {filteredReminders.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                No study reminders match this filter.
              </p>
            ) : (
              <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredReminders.map((rem) => (
                  <li
                    key={rem.id}
                    className="flex items-center justify-between gap-4 py-3.5"
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleReminder(rem)}
                      className="flex min-w-0 flex-1 items-start gap-3 text-left"
                    >
                      {rem.completed === 1 ? (
                        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <Circle className="mt-0.5 h-5 w-5 shrink-0 text-slate-400 hover:text-blue-600" />
                      )}
                      <div className="min-w-0">
                        <div
                          className={`text-sm font-medium ${
                            rem.completed === 1
                              ? 'line-through text-slate-400 dark:text-slate-500'
                              : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {rem.title}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                          {rem.course_code && <span>{rem.course_code}</span>}
                          {rem.course_code && <span aria-hidden="true">·</span>}
                          <span className="capitalize">{rem.category}</span>
                          <span aria-hidden="true">·</span>
                          <span>Due {rem.due_date}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`capitalize ${
                              rem.priority === 'high'
                                ? 'font-semibold text-amber-700 dark:text-amber-400'
                                : ''
                            }`}
                          >
                            {rem.priority} priority
                          </span>
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteReminder(rem.id)}
                      aria-label={`Delete ${rem.title}`}
                      className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
