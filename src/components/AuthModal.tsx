import React, { useEffect, useState } from 'react';
import { Lock, ShieldCheck, UserPlus, X } from 'lucide-react';
import { apiRequest, setAuthToken } from '../api/client';
import type { User } from '../types';

interface AuthModalProps {
  isOpen: boolean;
  initialTab: 'student' | 'admin';
  onClose: () => void;
  onAuthenticated: (user: User) => void;
}

const DEPARTMENTS = [
  'Computer Science & Engineering',
  'CSE (AI & Machine Learning)',
  'Information Technology',
  'Electronics & Communication Engineering',
  'Mechanical Engineering',
];

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  initialTab,
  onClose,
  onAuthenticated,
}) => {
  const [roleTab, setRoleTab] = useState<'student' | 'admin'>(initialTab);
  const [studentMode, setStudentMode] = useState<'login' | 'register'>('login');
  const [adminStatus, setAdminStatus] = useState<{
    adminExists: boolean;
    envPasscodeConfigured: boolean;
  } | null>(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [studentId, setStudentId] = useState('');
  const [department, setDepartment] = useState(DEPARTMENTS[0]);
  const [semester, setSemester] = useState(5);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setRoleTab(initialTab);
    setError('');
  }, [initialTab, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    apiRequest<{ adminExists: boolean; envPasscodeConfigured: boolean }>('/api/auth/admin/status')
      .then(setAdminStatus)
      .catch(() => setAdminStatus(null));
  }, [isOpen]);

  if (!isOpen) return null;

  const needsFirstRunAdminSetup =
    roleTab === 'admin' &&
    adminStatus !== null &&
    !adminStatus.adminExists &&
    !adminStatus.envPasscodeConfigured;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (roleTab === 'student') {
        if (studentMode === 'register') {
          const data = await apiRequest<{ token: string; user: User }>('/api/auth/register', {
            method: 'POST',
            body: JSON.stringify({
              fullName,
              email,
              password,
              studentId,
              department,
              semester,
            }),
          });
          setAuthToken(data.token);
          onAuthenticated(data.user);
        } else {
          const data = await apiRequest<{ token: string; user: User }>('/api/auth/login', {
            method: 'POST',
            body: JSON.stringify({ email, password, mode: 'student' }),
          });
          setAuthToken(data.token);
          onAuthenticated(data.user);
        }
      } else if (needsFirstRunAdminSetup) {
        const data = await apiRequest<{ token: string; user: User }>('/api/auth/admin/setup', {
          method: 'POST',
          body: JSON.stringify({ fullName, email, password }),
        });
        setAuthToken(data.token);
        onAuthenticated(data.user);
      } else {
        const data = await apiRequest<{ token: string; user: User }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password, mode: 'admin' }),
        });
        setAuthToken(data.token);
        onAuthenticated(data.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
          <div>
            <h2
              id="auth-modal-title"
              className="font-display text-lg font-bold text-slate-900 dark:text-white"
            >
              CampusAI Portal Access
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Sign in or create an account to save sessions and study tools.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication dialog"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Role Segmented Control */}
        <div className="mt-4 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => {
              setRoleTab('student');
              setError('');
            }}
            className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              roleTab === 'student'
                ? 'bg-white text-blue-700 shadow-xs dark:bg-slate-900 dark:text-blue-400'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            Student Account
          </button>
          <button
            type="button"
            onClick={() => {
              setRoleTab('admin');
              setError('');
            }}
            className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              roleTab === 'admin'
                ? 'bg-white text-violet-700 shadow-xs dark:bg-slate-900 dark:text-violet-400'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            Administrator
          </button>
        </div>

        {roleTab === 'student' && (
          <div className="mt-3 flex items-center justify-between text-xs">
            <span className="text-slate-500 dark:text-slate-400">
              {studentMode === 'login' ? 'New to CampusAI?' : 'Already registered?'}
            </span>
            <button
              type="button"
              onClick={() => {
                setStudentMode(studentMode === 'login' ? 'register' : 'login');
                setError('');
              }}
              className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
            >
              {studentMode === 'login' ? 'Create Student Account' : 'Sign In Instead'}
            </button>
          </div>
        )}

        {needsFirstRunAdminSetup && (
          <div className="mt-4 rounded-lg border border-violet-200 bg-violet-50 p-3 text-xs text-violet-900 dark:border-violet-800 dark:bg-violet-950/40 dark:text-violet-200">
            <div className="flex items-center gap-2 font-semibold">
              <ShieldCheck className="h-4 w-4 text-violet-600 dark:text-violet-400" />
              First-Run Administrator Claim
            </div>
            <p className="mt-1 leading-relaxed">
              No administrator account has been configured yet. Create the primary administrator
              credential below to lock and manage the console.
            </p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          {(roleTab === 'student' && studentMode === 'register') || needsFirstRunAdminSetup ? (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Full Name
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Aarav Sharma"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
          ) : null}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              {roleTab === 'admin' && adminStatus?.envPasscodeConfigured
                ? 'Administrator Email (optional with passcode)'
                : 'Institutional Email'}
            </label>
            <input
              type="email"
              required={!(roleTab === 'admin' && adminStatus?.envPasscodeConfigured)}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={roleTab === 'admin' ? 'admin@nits.edu.in' : 'student@nits.edu.in'}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>

          {roleTab === 'student' && studentMode === 'register' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Student Roll ID
                </label>
                <input
                  type="text"
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  placeholder="24WH1A6616"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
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
                      Semester {s}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Department
                </label>
                <select
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  {DEPARTMENTS.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              {needsFirstRunAdminSetup
                ? 'Choose Administrator Password (min 8 chars)'
                : roleTab === 'admin' && adminStatus?.envPasscodeConfigured
                ? 'Password or Admin Passcode'
                : 'Password'}
            </label>
            <input
              type="password"
              required
              minLength={needsFirstRunAdminSetup ? 8 : 6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className={`flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-white transition-colors disabled:opacity-60 ${
              roleTab === 'admin'
                ? 'bg-violet-600 hover:bg-violet-700'
                : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            {roleTab === 'student' ? (
              studentMode === 'register' ? (
                <>
                  <UserPlus className="h-4 w-4" />
                  {loading ? 'Creating Account...' : 'Register & Enter CampusAI'}
                </>
              ) : (
                <>
                  <Lock className="h-4 w-4" />
                  {loading ? 'Signing In...' : 'Sign In as Student'}
                </>
              )
            ) : needsFirstRunAdminSetup ? (
              <>
                <ShieldCheck className="h-4 w-4" />
                {loading ? 'Claiming Admin...' : 'Claim Administrator Access'}
              </>
            ) : (
              <>
                <ShieldCheck className="h-4 w-4" />
                {loading ? 'Verifying...' : 'Sign In as Administrator'}
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
