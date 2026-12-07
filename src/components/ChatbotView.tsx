import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  ChevronDown,
  ChevronUp,
  FileText,
  MessageSquarePlus,
  Send,
  ThumbsDown,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import type { ChatMessage, ChatSession, RetrievedSource, User } from '../types';
import { MarkdownRenderer } from './MarkdownRenderer';

interface ChatbotViewProps {
  user: User;
}

const QUICK_PROMPTS = [
  'When are the Odd Semester end-semester exams and what is the attendance rule?',
  'Explain the B.Tech tuition fee structure, hostel fees, and scholarships.',
  'What were the 2025-26 placement statistics and top recruiters?',
  'What are the Central Library timings during examinations?',
  'Explain Database Normalization (1NF to BCNF) with a clear example.',
  'Create a focused 5-day revision strategy for Operating Systems.',
];

function parseSources(sourcesJson: string): RetrievedSource[] {
  try {
    const parsed = JSON.parse(sourcesJson);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const ChatbotView: React.FC<ChatbotViewProps> = ({ user }) => {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [followUps, setFollowUps] = useState<string[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [error, setError] = useState('');
  const [expandedSources, setExpandedSources] = useState<Record<number, boolean>>({});
  const [savedNoticeId, setSavedNoticeId] = useState<number | null>(null);

  const bottomRef = useRef<HTMLDivElement>(null);

  const loadSessions = async () => {
    try {
      const data = await apiRequest<{ sessions: ChatSession[] }>('/api/chat/sessions');
      setSessions(data.sessions);
      if (data.sessions.length > 0 && activeSessionId === null) {
        setActiveSessionId(data.sessions[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load chat history.');
    }
  };

  useEffect(() => {
    loadSessions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!activeSessionId) {
      setMessages([]);
      return;
    }
    setLoadingMessages(true);
    apiRequest<{ messages: ChatMessage[] }>(`/api/chat/sessions/${activeSessionId}/messages`)
      .then((data) => {
        setMessages(data.messages);
        setFollowUps([]);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to load messages.');
      })
      .finally(() => setLoadingMessages(false));
  }, [activeSessionId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const handleNewChat = () => {
    setActiveSessionId(null);
    setMessages([]);
    setFollowUps([]);
    setError('');
  };

  const handleDeleteSession = async (sessionId: number, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await apiRequest(`/api/chat/sessions/${sessionId}`, { method: 'DELETE' });
      const remaining = sessions.filter((s) => s.id !== sessionId);
      setSessions(remaining);
      if (activeSessionId === sessionId) {
        setActiveSessionId(remaining.length > 0 ? remaining[0].id : null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete conversation.');
    }
  };

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || sending) return;

    setError('');
    setSending(true);
    if (!textOverride) setInput('');

    const optimisticUserMsg: ChatMessage = {
      id: Date.now(),
      role: 'user',
      content: text,
      intent: 'pending',
      sources_json: '[]',
      model_used: 'pending',
      is_unknown: 0,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUserMsg]);

    try {
      const data = await apiRequest<{
        sessionId: number;
        userMessage: ChatMessage;
        assistantMessage: ChatMessage;
        suggestedFollowUps: string[];
      }>('/api/chat/send', {
        method: 'POST',
        body: JSON.stringify({
          sessionId: activeSessionId,
          message: text,
        }),
      });

      if (activeSessionId !== data.sessionId) {
        setActiveSessionId(data.sessionId);
      }
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== optimisticUserMsg.id),
        data.userMessage,
        data.assistantMessage,
      ]);
      setFollowUps(data.suggestedFollowUps || []);
      await loadSessions();
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticUserMsg.id));
      setError(err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleFeedback = async (messageId: number, rating: 1 | -1) => {
    try {
      await apiRequest('/api/chat/feedback', {
        method: 'POST',
        body: JSON.stringify({ messageId, rating }),
      });
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, user_feedback: rating } : m))
      );
    } catch {
      // ignore transient error
    }
  };

  const handleSaveResponse = async (msg: ChatMessage) => {
    const firstLine = msg.content.split('\n').find((l) => l.trim()) || 'Saved CampusAI Answer';
    const cleanTitle = firstLine.replace(/[#*`]/g, '').trim().slice(0, 80);
    try {
      await apiRequest('/api/saved-responses', {
        method: 'POST',
        body: JSON.stringify({
          messageId: msg.id,
          title: cleanTitle,
          content: msg.content,
          sourcesJson: msg.sources_json,
        }),
      });
      setSavedNoticeId(msg.id);
      setTimeout(() => setSavedNoticeId(null), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save response.');
    }
  };

  return (
    <div className="grid h-[calc(100vh-8.5rem)] min-h-[560px] grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Chat History Panel */}
      <aside className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 p-4 dark:border-slate-800">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Conversations
          </h2>
          <button
            type="button"
            onClick={handleNewChat}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 whitespace-nowrap"
          >
            <MessageSquarePlus className="h-3.5 w-3.5" />
            New Chat
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2">
          {sessions.length === 0 ? (
            <p className="p-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              No saved conversations yet. Ask a campus or academic question to start.
            </p>
          ) : (
            <ul className="space-y-1">
              {sessions.map((session) => {
                const isActive = session.id === activeSessionId;
                return (
                  <li key={session.id}>
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => setActiveSessionId(session.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          setActiveSessionId(session.id);
                        }
                      }}
                      className={`group flex cursor-pointer items-center justify-between rounded-lg px-3 py-2.5 text-left transition-colors ${
                        isActive
                          ? 'bg-blue-50 text-blue-900 dark:bg-blue-950/50 dark:text-blue-100'
                          : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="min-w-0 flex-1 pr-2">
                        <div className="truncate text-xs font-medium">{session.title}</div>
                        <div className="mt-0.5 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {session.intent_summary || 'general'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteSession(session.id, e)}
                        aria-label={`Delete conversation ${session.title}`}
                        className="rounded p-1 text-slate-400 opacity-0 transition-opacity hover:bg-red-50 hover:text-red-600 group-hover:opacity-100 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>

      {/* Main Chatbot Area */}
      <section className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-9 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div>
            <h1 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              CampusAI Assistant
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {user.department} · Semester {user.semester} · Grounded in official college manuals
            </p>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5">
          {loadingMessages ? (
            <div className="space-y-4">
              <div className="h-16 w-2/3 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
              <div className="h-28 w-4/5 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
            </div>
          ) : messages.length === 0 ? (
            <div className="mx-auto max-w-2xl py-6">
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                How can I help with your academics or campus questions today?
              </h2>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                Ask about examination schedules, fees, scholarships, hostel facilities, placements,
                or step-by-step subject explanations.
              </p>

              <div className="mt-6 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => sendMessage(q)}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-left text-xs leading-relaxed font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/60 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300 dark:hover:border-blue-700 dark:hover:bg-blue-950/30"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {messages.map((msg) => {
                const sources = parseSources(msg.sources_json);
                const isExpanded = Boolean(expandedSources[msg.id]);

                if (msg.role === 'user') {
                  return (
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-2xl rounded-2xl rounded-br-sm bg-blue-600 px-4 py-3 text-sm leading-relaxed text-white">
                        {msg.content}
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={msg.id} className="flex justify-start">
                    <div className="w-full max-w-3xl rounded-2xl rounded-bl-sm border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-950/60">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                        <div className="flex items-center gap-2 font-mono">
                          <span className="font-semibold text-blue-700 dark:text-blue-400">
                            CampusAI
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>Intent: {msg.intent}</span>
                          <span aria-hidden="true">·</span>
                          <span>{msg.model_used}</span>
                          {msg.is_unknown === 1 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-amber-700 dark:text-amber-400">
                                Policy Info Unavailable
                              </span>
                            </>
                          )}
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleFeedback(msg.id, 1)}
                            aria-label="Mark answer helpful"
                            className={`rounded p-1 transition-colors ${
                              msg.user_feedback === 1
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400'
                                : 'text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200'
                            }`}
                          >
                            <ThumbsUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleFeedback(msg.id, -1)}
                            aria-label="Mark answer unhelpful"
                            className={`rounded p-1 transition-colors ${
                              msg.user_feedback === -1
                                ? 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-400'
                                : 'text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200'
                            }`}
                          >
                            <ThumbsDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveResponse(msg)}
                            className="ml-1 inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                          >
                            <Bookmark className="h-3.5 w-3.5" />
                            {savedNoticeId === msg.id ? 'Saved' : 'Save'}
                          </button>
                        </div>
                      </div>

                      <MarkdownRenderer content={msg.content} />

                      {sources.length > 0 && (
                        <div className="mt-3 border-t border-slate-200 pt-2.5 dark:border-slate-800">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedSources((prev) => ({
                                ...prev,
                                [msg.id]: !isExpanded,
                              }))
                            }
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-700 hover:underline dark:text-violet-400"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            {sources.length} Retrieved Source{sources.length > 1 ? 's' : ''}
                            {isExpanded ? (
                              <ChevronUp className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                          </button>

                          {isExpanded && (
                            <div className="mt-2 space-y-2">
                              {sources.map((src, idx) => (
                                <div
                                  key={`${src.documentId}-${src.chunkIndex}-${idx}`}
                                  className="rounded-lg border border-slate-200 bg-white p-2.5 text-xs dark:border-slate-800 dark:bg-slate-900"
                                >
                                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                                    <span className="font-semibold text-slate-900 dark:text-white">
                                      {src.filename}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span>Chunk #{src.chunkIndex + 1}</span>
                                    <span aria-hidden="true">·</span>
                                    <span className="tabular-nums">
                                      Relevance {(src.score * 100).toFixed(0)}%
                                    </span>
                                  </div>
                                  <p className="mt-1 leading-relaxed text-slate-600 dark:text-slate-300">
                                    {src.excerpt}
                                  </p>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {sending && (
                <div className="flex justify-start">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                    Searching college documents and drafting response...
                  </div>
                </div>
              )}

              {followUps.length > 0 && !sending && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Follow-up:
                  </span>
                  {followUps.map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => sendMessage(f)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-blue-400 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-blue-500"
                    >
                      {f}
                    </button>
                  ))}
                </div>
              )}

              <div ref={bottomRef} />
            </div>
          )}
        </div>

        {/* Input Bar */}
        <div className="border-t border-slate-200 p-4 dark:border-slate-800">
          {error && (
            <div className="mb-2.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              {error}
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="flex items-center gap-2.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about exams, fees, scholarships, hostel, placements, or any course topic..."
              className="flex-1 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
            <button
              type="submit"
              disabled={!input.trim() || sending}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Send className="h-4 w-4" />
              Send
            </button>
          </form>
        </div>
      </section>
    </div>
  );
};
