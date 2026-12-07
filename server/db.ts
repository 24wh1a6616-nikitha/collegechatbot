import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'campusai.db');
export const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function splitIntoChunks(text: string, chunkSize = 850, overlap = 150): string[] {
  const normalized = text.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!normalized) return [];
  if (normalized.length <= chunkSize) return [normalized];

  const chunks: string[] = [];
  let start = 0;
  while (start < normalized.length) {
    let end = Math.min(start + chunkSize, normalized.length);
    if (end < normalized.length) {
      const lastParagraph = normalized.lastIndexOf('\n\n', end);
      const lastNewline = normalized.lastIndexOf('\n', end);
      const lastSpace = normalized.lastIndexOf(' ', end);
      if (lastParagraph > start + chunkSize * 0.45) {
        end = lastParagraph;
      } else if (lastNewline > start + chunkSize * 0.55) {
        end = lastNewline;
      } else if (lastSpace > start + chunkSize * 0.65) {
        end = lastSpace;
      }
    }
    const slice = normalized.slice(start, end).trim();
    if (slice) chunks.push(slice);
    if (end >= normalized.length) break;
    start = Math.max(end - overlap, start + 1);
  }
  return chunks;
}

export function initializeDatabase(): void {
  const schemaPath = path.resolve(process.cwd(), 'database', 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf-8');
  db.exec(schemaSql);

  seedDefaultSettings();
  seedSampleDocuments();
  seedSampleAnnouncements();
  seedBaselineAnalytics();
}

function seedDefaultSettings(): void {
  const upsert = db.prepare(
    `INSERT OR IGNORE INTO system_settings (key, value) VALUES (?, ?)`
  );
  upsert.run('ai_provider', 'gemini');
  upsert.run('ollama_model', 'llama3.2');
  upsert.run('rag_top_k', '5');
  upsert.run('strict_grounding', 'true');
}

function seedSampleDocuments(): void {
  const existingCount = db
    .prepare('SELECT COUNT(*) as count FROM documents WHERE is_sample = 1')
    .get() as { count: number };

  if (existingCount.count > 0) return;

  const sampleDocs = [
    {
      filename: 'college_handbook_2026.txt',
      title: 'Official College Handbook & Facilities Guide 2026-27',
      category: 'facilities',
    },
    {
      filename: 'admissions_fees_scholarships_2026.txt',
      title: 'Admissions, Fee Structure & Scholarships 2026-27',
      category: 'admissions',
    },
    {
      filename: 'academic_calendar_exams_2026.txt',
      title: 'Academic Calendar & Examination Schedule 2026-27',
      category: 'examinations',
    },
    {
      filename: 'departments_placements_2026.txt',
      title: 'Departments, Courses, Faculty & Placements 2026-27',
      category: 'academics',
    },
  ];

  const insertDoc = db.prepare(
    `INSERT INTO documents (title, filename, file_type, category, uploaded_by, char_count, chunk_count, is_sample)
     VALUES (?, ?, ?, ?, NULL, ?, ?, 1)`
  );
  const insertChunk = db.prepare(
    `INSERT INTO document_chunks (document_id, chunk_index, content, embedding_json)
     VALUES (?, ?, ?, NULL)`
  );

  const docsDir = path.resolve(process.cwd(), 'documents');
  const seedTx = db.transaction(() => {
    for (const doc of sampleDocs) {
      const filePath = path.join(docsDir, doc.filename);
      if (!fs.existsSync(filePath)) continue;
      const content = fs.readFileSync(filePath, 'utf-8');
      const chunks = splitIntoChunks(content);
      const info = insertDoc.run(
        doc.title,
        doc.filename,
        'txt',
        doc.category,
        content.length,
        chunks.length
      );
      const docId = Number(info.lastInsertRowid);
      chunks.forEach((chunk, index) => {
        insertChunk.run(docId, index, chunk);
      });
    }
  });
  seedTx();
}

function seedSampleAnnouncements(): void {
  const existing = db.prepare('SELECT COUNT(*) as count FROM announcements').get() as {
    count: number;
  };
  if (existing.count > 0) return;

  const insert = db.prepare(
    `INSERT INTO announcements (title, content, category, priority, event_date, created_by)
     VALUES (?, ?, ?, ?, ?, NULL)`
  );

  const items = [
    {
      title: 'End-Semester Theory Examination Timetable Published',
      content:
        'Odd Semester End-Semester Theory Examinations run from December 7 to December 21, 2026. Hall tickets can be downloaded from the Examination Cell portal starting December 2. Minimum 75% course attendance is required.',
      category: 'exam',
      priority: 'high',
      event_date: '2026-12-07',
    },
    {
      title: 'Even Semester Tuition Installment Window Open',
      content:
        'Students are advised to complete Even Semester tuition and hostel fee installments on or before December 20, 2026 to avoid late fees of INR 100 per day after the 7-day grace period.',
      category: 'deadline',
      priority: 'high',
      event_date: '2026-12-20',
    },
    {
      title: 'Central Library 24-Hour Exam Reading Room Access',
      content:
        'Beginning December 1 through December 21, the Central Library reading atrium and digital research wing will remain open 24 hours daily with valid student ID cards.',
      category: 'academic',
      priority: 'normal',
      event_date: '2026-12-01',
    },
    {
      title: 'Chancellor Merit & Need-Based Scholarship Verification',
      content:
        'Eligible students applying for NITS Chancellor Merit or Need-Based Tuition Assistance must submit income and CGPA transcripts at Scholarship Cell Room A-104 before December 18, 2026.',
      category: 'deadline',
      priority: 'normal',
      event_date: '2026-12-18',
    },
    {
      title: 'Spring Semester Placement Readiness Bootcamp Registration',
      content:
        'Semester 5 and 6 students across CSE, AI & ML, IT, and ECE can register for weekly DSA and mock technical interview tracks hosted by the Training & Placement Cell (Block B, Room 202).',
      category: 'event',
      priority: 'normal',
      event_date: '2027-01-08',
    },
  ];

  const tx = db.transaction(() => {
    for (const item of items) {
      insert.run(item.title, item.content, item.category, item.priority, item.event_date);
    }
  });
  tx();
}

function seedBaselineAnalytics(): void {
  const existing = db.prepare('SELECT COUNT(*) as count FROM query_analytics').get() as {
    count: number;
  };
  if (existing.count > 0) return;

  const insert = db.prepare(
    `INSERT INTO query_analytics (user_id, query_text, intent, topic, is_unknown, response_ms, created_at)
     VALUES (NULL, ?, ?, ?, 0, ?, datetime('now', ?))`
  );

  const seedRows = [
    ['When do odd semester end-semester exams start?', 'college_info', 'Examinations', 420, '-6 days'],
    ['What is the B.Tech CSE annual tuition and hostel fee?', 'college_info', 'Fees & Scholarships', 510, '-5 days'],
    ['How do I apply for the Chancellor Merit Scholarship?', 'document_rag', 'Fees & Scholarships', 480, '-5 days'],
    ['Explain Dijkstra shortest path algorithm step by step', 'academic_concept', 'Computer Science', 620, '-4 days'],
    ['What are the Central Library hours during exams?', 'document_rag', 'Campus Facilities', 390, '-3 days'],
    ['Who is the HOD of AI & Machine Learning?', 'college_info', 'Departments & Faculty', 360, '-3 days'],
    ['What was the highest placement package in 2025-26?', 'document_rag', 'Placements', 440, '-2 days'],
    ['Create a 5-day study plan for Operating Systems', 'study_planning', 'Study Planning', 580, '-1 days'],
    ['What is the minimum attendance rule for exams?', 'document_rag', 'Examinations', 350, '-1 days'],
  ];

  const tx = db.transaction(() => {
    for (const row of seedRows) {
      insert.run(row[0], row[1], row[2], row[3], row[4]);
    }
  });
  tx();
}
