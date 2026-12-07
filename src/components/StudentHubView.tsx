import React, { useEffect, useState } from 'react';
import { Bell, Bookmark, FileText, Search, Trash2, UserCheck } from 'lucide-react';
import { apiRequest } from '../api/client';
import type { Announcement, RetrievedSource, SavedResponse, User } from '../types';
import { MarkdownRenderer } from './MarkdownRenderer';

interface StudentHubViewProps {
  user: User;
  onUserUpdated: (user: User) => void;
}

const DEPARTMENTS = [
  'Computer Science & Engineering',
  'CSE (AI & Machine Learning)',
  'Information Technology',
  'Electronics & Communication Engineering',
  'Mechanical Engineering',
];

export const StudentHubView: React.FC<StudentHubViewProps> = ({ user, onUserUpdated }) => {
  const [tab, setTab] = useState<'announcements' | 'search' | 'saved' | 'profile'>('announcements');
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [catFilter, setCatFilter] = useState<string>('all');
  const [savedResponses, setSavedResponses] = useState<SavedResponse[]>([]);
  const [docQuery, setDocQuery] = useState('');
  const [docResults, setDocResults] = useState<RetrievedSource[]>([]);
  const [searchingDocs, setSearchingDocs] = useState(false);

  // Profile form state
  const [fullName, setFullName] = useState(user.fullName);
  const [department, setDepartment] = useState(user.department);
  const [semester, setSemester] = useState(user.semester);
  const [cgpa, setCgpa] = useState(user.cgpa ?? 8.5);
  const [bio, setBio] = useState(user.bio ?? '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState('');

  useEffect(() => {
    apiRequest<{ announcements: Announcement[] }>('/api/announcements')
      .then((d) => setAnnouncements(d.announcements))
      .catch(() => {});
    apiRequest<{ savedResponses: SavedResponse[] }>('/api/saved-responses')
      .then((d) => setSavedResponses(d.savedResponses))
      .catch(() => {});
    apiRequest<{
      user: {
        full_name: string;
        department: string;
        semester: number;
        cgpa: number;
        bio: string;
      };
    }>('/api/auth/me')
      .then((d) => {
        setFullName(d.user.full_name);
        setDepartment(d.user.department);
        setSemester(d.user.semester);
        setCgpa(d.user.cgpa ?? 8.5);
        setBio(d.user.bio ?? '');
      })
      .catch(() => {});
  }, []);

  const handleDeleteSaved = async (id: number) => {
    try {
      await apiRequest(`/api/saved-responses/${id}`, { method: 'DELETE' });
      setSavedResponses((prev) => prev.filter((item) => item.id !== id));
    } catch {
      // ignore
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileNotice('');
    try {
      const data = await apiRequest<{
        user: {
          id: number;
          email: string;
          full_name: string;
          role: 'student' | 'admin';
          student_id: string | null;
          department: string;
          semester: number;
          cgpa: number;
          bio: string;
        };
      }>('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ fullName, department, semester, cgpa, bio }),
      });
      onUserUpdated({
        id: data.user.id,
        email: data.user.email,
        fullName: data.user.full_name,
        role: data.user.role,
        studentId: data.user.student_id,
        department: data.user.department,
        semester: data.user.semester,
        cgpa: data.user.cgpa,
        bio: data.user.bio,
      });
      setProfileNotice('Profile saved successfully.');
    } catch (err) {
      setProfileNotice(err instanceof Error ? err.message : 'Could not update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const filteredAnnouncements =
    catFilter === 'all'
      ? announcements
      : announcements.filter((a) => a.category === catFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Student Hub &amp; Notices
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Campus announcements, saved chatbot answers, and your academic profile.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setTab('announcements')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold whitespace-nowrap ${
              tab === 'announcements'
                ? 'bg-white text-blue-700 shadow-xs dark:bg-slate-900 dark:text-blue-400'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
            }`}
          >
            <Bell className="h-3.5 w-3.5" />
            Announcements
          </button>
          <button
            type="button"
            onClick={() => setTab('search')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold whitespace-nowrap ${
              tab === 'search'
                ? 'bg-white text-blue-700 shadow-xs dark:bg-slate-900 dark:text-blue-400'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
            }`}
          >
            <Search className="h-3.5 w-3.5" />
            Policy Search
          </button>
          <button
            type="button"
            onClick={() => setTab('saved')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold whitespace-nowrap ${
              tab === 'saved'
                ? 'bg-white text-blue-700 shadow-xs dark:bg-slate-900 dark:text-blue-400'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
            }`}
          >
            <Bookmark className="h-3.5 w-3.5" />
            Saved Answers ({savedResponses.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('profile')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold whitespace-nowrap ${
              tab === 'profile'
                ? 'bg-white text-blue-700 shadow-xs dark:bg-slate-900 dark:text-blue-400'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
            }`}
          >
            <UserCheck className="h-3.5 w-3.5" />
            Profile
          </button>
        </div>
      </div>

      {tab === 'search' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!docQuery.trim()) return;
              setSearchingDocs(true);
              try {
                const data = await apiRequest<{ results: RetrievedSource[] }>(
                  `/api/documents/search?q=${encodeURIComponent(docQuery.trim())}`
                );
                setDocResults(data.results);
              } finally {
                setSearchingDocs(false);
              }
            }}
            className="flex flex-wrap items-center gap-2.5"
          >
            <input
              type="text"
              value={docQuery}
              onChange={(e) => setDocQuery(e.target.value)}
              placeholder="Search college handbooks, fees, scholarships, exams, hostel, placements..."
              className="flex-1 min-w-[240px] rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
            <button
              type="submit"
              disabled={searchingDocs}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              <Search className="h-4 w-4" />
              {searchingDocs ? 'Searching...' : 'Search Manuals'}
            </button>
          </form>

          <div className="space-y-3">
            {docResults.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                Enter keywords like "hostel fee", "attendance", "scholarship", or "placement" to
                search indexed college documents directly.
              </div>
            ) : (
              docResults.map((res, idx) => (
                <article
                  key={`${res.documentId}-${res.chunkIndex}-${idx}`}
                  className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-slate-500 dark:text-slate-400">
                    <FileText className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {res.title}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{res.filename}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      Match {(res.score * 100).toFixed(0)}%
                    </span>
                  </div>
                  <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                    {res.excerpt}
                  </p>
                </article>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'announcements' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {['all', 'exam', 'deadline', 'academic', 'event', 'general'].map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCatFilter(c)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                  catFilter === c
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white px-6 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
            {filteredAnnouncements.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                No announcements in this category.
              </p>
            ) : (
              filteredAnnouncements.map((item) => (
                <article key={item.id} className="py-5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold capitalize text-blue-700 dark:text-blue-400">
                      {item.category}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {item.event_date || item.created_at.slice(0, 10)}
                    </span>
                    {item.priority === 'high' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-amber-700 dark:text-amber-400">
                          High Priority
                        </span>
                      </>
                    )}
                  </div>
                  <h2 className="mt-1.5 font-display text-base font-semibold text-slate-900 dark:text-white">
                    {item.title}
                  </h2>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {item.content}
                  </p>
                </article>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'saved' && (
        <div className="space-y-4">
          {savedResponses.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
              <Bookmark className="mx-auto h-9 w-9 text-slate-300 dark:text-slate-700" />
              <p className="mt-3 text-sm font-medium text-slate-900 dark:text-white">
                No saved chatbot answers yet
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Click Save on any CampusAI response in the chatbot to bookmark it here.
              </p>
            </div>
          ) : (
            savedResponses.map((saved) => (
              <div
                key={saved.id}
                className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-3 dark:border-slate-800">
                  <div>
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                      {saved.title}
                    </h3>
                    <div className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                      Saved {saved.created_at.slice(0, 10)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteSaved(saved.id)}
                    aria-label={`Delete saved response ${saved.title}`}
                    className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-3">
                  <MarkdownRenderer content={saved.content} />
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'profile' && (
        <form
          onSubmit={handleSaveProfile}
          className="max-w-2xl rounded-xl border border-slate-200 bg-white p-6 space-y-4 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="border-b border-slate-200 pb-3 dark:border-slate-800">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Academic Profile
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              CampusAI tailors explanations and study schedules using your department and semester.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Full Name
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Institutional Email
              </label>
              <input
                type="email"
                disabled
                value={user.email}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-400"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Department
              </label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Semester
                </label>
                <select
                  value={semester}
                  onChange={(e) => setSemester(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                    <option key={s} value={s}>
                      Sem {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Current CGPA
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="10"
                  value={cgpa}
                  onChange={(e) => setCgpa(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Academic Goals &amp; Focus Areas
              </label>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="e.g. Preparing for GATE CS and campus AI engineering placements..."
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
          </div>

          {profileNotice && (
            <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
              {profileNotice}
            </p>
          )}

          <button
            type="submit"
            disabled={savingProfile}
            className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {savingProfile ? 'Saving...' : 'Save Profile'}
          </button>
        </form>
      )}
    </div>
  );
};
