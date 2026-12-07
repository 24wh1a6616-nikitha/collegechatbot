import { useEffect, useState } from 'react';
import {
  Bell,
  BookOpen,
  Home,
  LogOut,
  MessageSquare,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { setAuthToken } from './api/client';
import { AcademicAssistantView } from './components/AcademicAssistantView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { AuthModal } from './components/AuthModal';
import { ChatbotView } from './components/ChatbotView';
import { LandingPage } from './components/LandingPage';
import { StudentHubView } from './components/StudentHubView';
import type { User } from './types';

type WorkspaceSection = 'chatbot' | 'academics' | 'hub' | 'admin';

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [user, setUser] = useState<User | null>(null);
  const [viewMode, setViewMode] = useState<'landing' | 'workspace'>('landing');
  const [section, setSection] = useState<WorkspaceSection>('chatbot');

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authInitialTab, setAuthInitialTab] = useState<'student' | 'admin'>('student');

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  const handleOpenAuth = (tab: 'student' | 'admin' = 'student') => {
    setAuthInitialTab(tab);
    setAuthModalOpen(true);
  };

  const handleAuthenticated = (authenticatedUser: User) => {
    setUser(authenticatedUser);
    setAuthModalOpen(false);
    setViewMode('workspace');
    setSection(authenticatedUser.role === 'admin' ? 'admin' : 'chatbot');
  };

  const handleLogout = () => {
    setAuthToken(null);
    setUser(null);
    setViewMode('landing');
    setSection('chatbot');
  };

  if (viewMode === 'landing' || !user) {
    return (
      <>
        <LandingPage
          user={user}
          theme={theme}
          onToggleTheme={toggleTheme}
          onOpenAuth={handleOpenAuth}
          onEnterWorkspace={() => {
            if (user) {
              setViewMode('workspace');
            } else {
              handleOpenAuth('student');
            }
          }}
        />
        <AuthModal
          isOpen={authModalOpen}
          initialTab={authInitialTab}
          onClose={() => setAuthModalOpen(false)}
          onAuthenticated={handleAuthenticated}
        />
      </>
    );
  }

  const navItems: Array<{
    id: WorkspaceSection;
    label: string;
    icon: typeof MessageSquare;
    adminOnly?: boolean;
  }> = [
    { id: 'chatbot', label: 'AI Chatbot', icon: MessageSquare },
    { id: 'academics', label: 'Academic Assistant', icon: BookOpen },
    { id: 'hub', label: 'Student Hub', icon: Bell },
    { id: 'admin', label: 'Admin Console', icon: ShieldCheck, adminOnly: true },
  ];

  const sectionLabelMap: Record<WorkspaceSection, string> = {
    chatbot: 'AI College Chatbot',
    academics: 'Smart Academic Assistant',
    hub: 'Student Hub & Notices',
    admin: 'Administrator Console',
  };

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      {/* Sidebar Navigation */}
      <aside className="hidden w-64 shrink-0 flex-col justify-between border-r border-slate-200 bg-white p-4 md:flex dark:border-slate-800 dark:bg-slate-900">
        <div>
          <div className="px-2 py-2">
            <button
              type="button"
              onClick={() => setViewMode('landing')}
              className="font-display text-xl font-bold tracking-tight text-blue-700 dark:text-blue-400"
            >
              CampusAI
            </button>
          </div>

          <nav className="mt-6 space-y-1">
            {navItems
              .filter((item) => !item.adminOnly || user.role === 'admin')
              .map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSection(item.id)}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {item.label}
                  </button>
                );
              })}
          </nav>
        </div>

        <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
          <div className="px-2">
            <div className="truncate text-xs font-semibold text-slate-900 dark:text-white">
              {user.fullName}
            </div>
            <div className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
              {user.role === 'admin' ? 'Administrator' : `${user.department} · Sem ${user.semester}`}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setViewMode('landing')}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Home className="h-3.5 w-3.5" />
              Home
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-red-50 hover:text-red-700 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-red-950/40 dark:hover:text-red-400"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-6 py-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 text-sm">
            <span className="font-medium text-slate-500 dark:text-slate-400">CampusAI</span>
            <span aria-hidden="true" className="text-slate-400">
              /
            </span>
            <span className="font-semibold text-slate-900 dark:text-white">
              {sectionLabelMap[section]}
            </span>
          </div>

          <div className="flex items-center gap-3">
            {/* Mobile Section Switcher */}
            <select
              aria-label="Switch workspace view"
              value={section}
              onChange={(e) => setSection(e.target.value as WorkspaceSection)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium md:hidden dark:border-slate-700 dark:bg-slate-950"
            >
              {navItems
                .filter((item) => !item.adminOnly || user.role === 'admin')
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
            </select>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle light or dark theme"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {theme === 'light' ? (
                <>
                  <Moon className="h-3.5 w-3.5" />
                  Dark
                </>
              ) : (
                <>
                  <Sun className="h-3.5 w-3.5" />
                  Light
                </>
              )}
            </button>
          </div>
        </header>

        <main className="flex-1 p-5 lg:p-6">
          {section === 'chatbot' && <ChatbotView user={user} />}
          {section === 'academics' && <AcademicAssistantView />}
          {section === 'hub' && (
            <StudentHubView user={user} onUserUpdated={(updated) => setUser(updated)} />
          )}
          {section === 'admin' && user.role === 'admin' && <AdminDashboardView />}
        </main>
      </div>
    </div>
  );
}
