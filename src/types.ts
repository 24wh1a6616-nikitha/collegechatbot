export type UserRole = 'student' | 'admin';

export interface User {
  id: number;
  email: string;
  fullName: string;
  role: UserRole;
  studentId: string | null;
  department: string;
  semester: number;
  cgpa?: number;
  bio?: string;
}

export interface ChatSession {
  id: number;
  title: string;
  intent_summary: string;
  created_at: string;
  updated_at: string;
}

export interface RetrievedSource {
  documentId: number;
  title: string;
  filename: string;
  category: string;
  chunkIndex: number;
  score: number;
  excerpt: string;
}

export interface ChatMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  intent: string;
  sources_json: string;
  model_used: string;
  is_unknown: number;
  created_at: string;
  user_feedback?: number | null;
}

export interface DocumentRecord {
  id: number;
  title: string;
  filename: string;
  file_type: string;
  category: string;
  char_count: number;
  chunk_count: number;
  embedded_chunks?: number;
  is_sample: number;
  created_at: string;
}

export interface Announcement {
  id: number;
  title: string;
  content: string;
  category: 'exam' | 'event' | 'deadline' | 'academic' | 'general';
  priority: 'high' | 'normal' | 'low';
  event_date: string | null;
  created_at: string;
  author_name?: string | null;
}

export interface Reminder {
  id: number;
  title: string;
  course_code: string;
  category: 'assignment' | 'exam' | 'study' | 'deadline';
  due_date: string;
  priority: 'high' | 'medium' | 'low';
  completed: number;
  created_at: string;
}

export type AcademicMode = 'notes' | 'summary' | 'mcq' | 'practice' | 'explain' | 'study_plan';

export interface MCQItem {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface StudyMaterial {
  id: number;
  title: string;
  subject: string;
  mode: AcademicMode;
  source_text: string;
  output_content: string;
  created_at: string;
}

export interface SavedResponse {
  id: number;
  message_id: number | null;
  title: string;
  content: string;
  sources_json: string;
  created_at: string;
}

export interface AnalyticsData {
  totalStudents: number;
  totalQueries: number;
  totalDocuments: number;
  unknownQueries: number;
  feedbackStats: {
    positive: number;
    negative: number;
  };
  popularTopics: Array<{ topic: string; count: number }>;
  topFaqs: Array<{
    question: string;
    topic: string;
    ask_count: number;
    last_asked: string;
  }>;
  dailyActivity: Array<{ day: string; queries: number }>;
  aiSettings: {
    provider: 'gemini' | 'ollama';
    ollamaModel: string;
    ollamaConfigured: boolean;
  };
}

export interface StudentRecord {
  id: number;
  full_name: string;
  email: string;
  student_id: string | null;
  department: string;
  semester: number;
  cgpa: number;
  is_active: number;
  created_at: string;
  query_count: number;
}
