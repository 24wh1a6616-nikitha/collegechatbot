import express from 'express';
import fs from 'fs';
import multer from 'multer';
import {
  getAdminSetupState,
  hashPassword,
  loadUserById,
  requireAdmin,
  requireAuth,
  signToken,
  verifyAdminEnvPasscode,
  verifyPassword,
  type AuthenticatedRequest,
} from './auth.ts';
import { db, splitIntoChunks } from './db.ts';
import {
  extractTextFromFile,
  resolveSafeUploadPath,
  validateUploadedFile,
} from './documentProcessor.ts';
import { embedDocumentChunks, searchDocumentChunksLocal } from './rag.ts';
import {
  formatGeminiError,
  generateAcademicMaterial,
  runCampusChat,
  type AcademicMode,
} from './aiService.ts';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

export function createApiRouter(): express.Router {
  const router = express.Router();

  router.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'campusai-api' });
  });

  // Public overview for Landing Page
  router.get('/public/overview', (_req, res) => {
    const docsCount = (
      db.prepare('SELECT COUNT(*) as c FROM documents').get() as { c: number }
    ).c;
    const announcements = db
      .prepare(
        `SELECT id, title, content, category, priority, event_date, created_at
         FROM announcements ORDER BY id DESC LIMIT 4`
      )
      .all();
    const sampleDocs = db
      .prepare(
        `SELECT id, title, filename, category, chunk_count FROM documents ORDER BY id ASC LIMIT 6`
      )
      .all();
    res.json({
      institution: 'Novawood Institute of Technology & Sciences',
      documentsIndexed: docsCount,
      announcements,
      sampleDocs,
    });
  });

  // Auth routes
  router.get('/auth/admin/status', (_req, res) => {
    res.json(getAdminSetupState());
  });

  router.post('/auth/admin/setup', (req, res) => {
    const { adminExists, envPasscodeConfigured } = getAdminSetupState();
    if (adminExists || envPasscodeConfigured) {
      res.status(409).json({
        error: 'Administrator access is already configured. Please sign in instead.',
      });
      return;
    }

    const fullName = String(req.body?.fullName || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!fullName || !email || !email.includes('@') || password.length < 8) {
      res.status(400).json({
        error: 'Provide a valid full name, email, and a password of at least 8 characters.',
      });
      return;
    }

    const existing = db.prepare(`SELECT id FROM users WHERE email = ?`).get(email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const passwordHash = hashPassword(password);
    const info = db
      .prepare(
        `INSERT INTO users (full_name, email, password_hash, role, student_id, department, semester)
         VALUES (?, ?, ?, 'admin', 'ADMIN-01', 'Administration', 0)`
      )
      .run(fullName, email, passwordHash);

    const user = loadUserById(Number(info.lastInsertRowid));
    if (!user) {
      res.status(500).json({ error: 'Failed to create administrator account.' });
      return;
    }

    const token = signToken(user);
    res.status(201).json({ token, user });
  });

  router.post('/auth/register', (req, res) => {
    const fullName = String(req.body?.fullName || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const studentId = String(req.body?.studentId || '').trim() || `NITS-${Math.floor(10000 + Math.random() * 89999)}`;
    const department = String(req.body?.department || 'Computer Science & Engineering').trim();
    const semester = Math.min(8, Math.max(1, Number(req.body?.semester || 5)));

    if (!fullName || !email || !email.includes('@') || password.length < 6) {
      res.status(400).json({
        error: 'Full name, valid college email, and password (min 6 characters) are required.',
      });
      return;
    }

    const existing = db.prepare(`SELECT id FROM users WHERE email = ?`).get(email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email is already registered.' });
      return;
    }

    const passwordHash = hashPassword(password);
    const info = db
      .prepare(
        `INSERT INTO users (full_name, email, password_hash, role, student_id, department, semester)
         VALUES (?, ?, ?, 'student', ?, ?, ?)`
      )
      .run(fullName, email, passwordHash, studentId, department, semester);

    const newUserId = Number(info.lastInsertRowid);

    // Seed starter reminders for the newly registered student
    const insertRem = db.prepare(
      `INSERT INTO student_reminders (user_id, title, course_code, category, due_date, priority)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    insertRem.run(
      newUserId,
      'Review End-Semester Exam Timetable & Hall Ticket',
      'GEN-101',
      'exam',
      '2026-12-06',
      'high'
    );
    insertRem.run(
      newUserId,
      'Complete DBMS Indexing & B+ Tree Assignment',
      'CS302',
      'assignment',
      '2026-12-10',
      'medium'
    );
    insertRem.run(
      newUserId,
      'Evening Revision Block: Operating Systems Deadlocks',
      'CS301',
      'study',
      '2026-12-08',
      'medium'
    );

    const user = loadUserById(newUserId);
    if (!user) {
      res.status(500).json({ error: 'Registration failed.' });
      return;
    }

    const token = signToken(user);
    res.status(201).json({ token, user });
  });

  router.post('/auth/login', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const loginMode = req.body?.mode === 'admin' ? 'admin' : 'student';

    if (!password) {
      res.status(400).json({ error: 'Password is required.' });
      return;
    }

    // Optional ADMIN_PASSCODE env override login
    if (loginMode === 'admin' && verifyAdminEnvPasscode(password)) {
      let adminRow = db
        .prepare(`SELECT id FROM users WHERE role = 'admin' LIMIT 1`)
        .get() as { id: number } | undefined;

      if (!adminRow) {
        const adminEmail = email && email.includes('@') ? email : 'admin@nits.edu.in';
        const info = db
          .prepare(
            `INSERT INTO users (full_name, email, password_hash, role, student_id, department, semester)
             VALUES ('Campus Administrator', ?, ?, 'admin', 'ADMIN-01', 'Administration', 0)`
          )
          .run(adminEmail, hashPassword(password));
        adminRow = { id: Number(info.lastInsertRowid) };
      }

      const user = loadUserById(adminRow.id);
      if (user) {
        res.json({ token: signToken(user), user });
        return;
      }
    }

    if (!email) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const row = db
      .prepare(
        `SELECT id, password_hash, role, is_active FROM users WHERE email = ?`
      )
      .get(email) as
      | { id: number; password_hash: string; role: string; is_active: number }
      | undefined;

    if (!row || !verifyPassword(password, row.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (row.is_active !== 1) {
      res.status(403).json({ error: 'This account has been deactivated by an administrator.' });
      return;
    }

    if (loginMode === 'admin' && row.role !== 'admin') {
      res.status(403).json({ error: 'This account does not have administrator permissions.' });
      return;
    }

    const user = loadUserById(row.id);
    if (!user) {
      res.status(401).json({ error: 'Account unavailable.' });
      return;
    }

    res.json({ token: signToken(user), user });
  });

  router.get('/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const profile = db
      .prepare(
        `SELECT id, full_name, email, role, student_id, department, semester, cgpa, bio, created_at
         FROM users WHERE id = ?`
      )
      .get(req.user!.id);
    res.json({ user: profile });
  });

  router.patch('/auth/profile', requireAuth, (req: AuthenticatedRequest, res) => {
    const fullName = String(req.body?.fullName || req.user!.fullName).trim();
    const department = String(req.body?.department || req.user!.department).trim();
    const semester = Math.min(8, Math.max(0, Number(req.body?.semester ?? req.user!.semester)));
    const cgpa = Math.min(10, Math.max(0, Number(req.body?.cgpa ?? 8.5)));
    const bio = String(req.body?.bio || '').slice(0, 400);

    db.prepare(
      `UPDATE users SET full_name = ?, department = ?, semester = ?, cgpa = ?, bio = ? WHERE id = ?`
    ).run(fullName, department, semester, cgpa, bio, req.user!.id);

    const updated = db
      .prepare(
        `SELECT id, full_name, email, role, student_id, department, semester, cgpa, bio, created_at
         FROM users WHERE id = ?`
      )
      .get(req.user!.id);

    res.json({ user: updated });
  });

  // Announcements
  router.get('/announcements', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT a.id, a.title, a.content, a.category, a.priority, a.event_date, a.created_at,
                u.full_name as author_name
         FROM announcements a
         LEFT JOIN users u ON u.id = a.created_by
         ORDER BY a.id DESC`
      )
      .all();
    res.json({ announcements: rows });
  });

  router.post('/announcements', requireAdmin, (req: AuthenticatedRequest, res) => {
    const title = String(req.body?.title || '').trim();
    const content = String(req.body?.content || '').trim();
    const category = ['exam', 'event', 'deadline', 'academic', 'general'].includes(req.body?.category)
      ? req.body.category
      : 'general';
    const priority = ['high', 'normal', 'low'].includes(req.body?.priority)
      ? req.body.priority
      : 'normal';
    const eventDate = req.body?.eventDate ? String(req.body.eventDate).trim() : null;

    if (!title || !content) {
      res.status(400).json({ error: 'Announcement title and content are required.' });
      return;
    }

    const info = db
      .prepare(
        `INSERT INTO announcements (title, content, category, priority, event_date, created_by)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(title, content, category, priority, eventDate, req.user!.id);

    const created = db
      .prepare(`SELECT * FROM announcements WHERE id = ?`)
      .get(Number(info.lastInsertRowid));
    res.status(201).json({ announcement: created });
  });

  router.delete('/announcements/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    db.prepare(`DELETE FROM announcements WHERE id = ?`).run(id);
    res.json({ deleted: true });
  });

  // Documents (RAG knowledge base)
  router.get('/documents', requireAuth, (_req, res) => {
    const docs = db
      .prepare(
        `SELECT d.id, d.title, d.filename, d.file_type, d.category, d.char_count, d.chunk_count, d.is_sample, d.created_at,
                (SELECT COUNT(*) FROM document_chunks dc WHERE dc.document_id = d.id AND dc.embedding_json IS NOT NULL) as embedded_chunks
         FROM documents d
         ORDER BY d.id DESC`
      )
      .all();
    res.json({ documents: docs });
  });

  router.get('/documents/search', requireAuth, (req, res) => {
    const q = String(req.query?.q || '').trim();
    if (!q) {
      res.json({ results: [] });
      return;
    }
    const results = searchDocumentChunksLocal(q, 8).map((c) => ({
      documentId: c.documentId,
      title: c.documentTitle,
      filename: c.filename,
      category: c.category,
      chunkIndex: c.chunkIndex,
      score: c.score,
      excerpt: c.content,
    }));
    res.json({ results });
  });

  router.post(
    '/documents/upload',
    requireAdmin,
    upload.single('file'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const file = req.file;
        if (!file) {
          res.status(400).json({ error: 'Please select a PDF, DOCX, or TXT file to upload.' });
          return;
        }

        const validation = validateUploadedFile(file);
        if (!validation.valid) {
          res.status(400).json({ error: validation.error });
          return;
        }

        const safePath = resolveSafeUploadPath(file.originalname);
        fs.writeFileSync(safePath, file.buffer);

        const extractedText = await extractTextFromFile(file.buffer, validation.ext);
        if (!extractedText || extractedText.length < 20) {
          res.status(400).json({
            error: 'Could not extract readable text from this file. Ensure it is not a scanned image-only PDF.',
          });
          return;
        }

        const title =
          String(req.body?.title || '').trim() ||
          file.originalname.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
        const category = String(req.body?.category || 'general').trim();
        const chunks = splitIntoChunks(extractedText);

        const insertDoc = db.prepare(
          `INSERT INTO documents (title, filename, file_type, category, uploaded_by, char_count, chunk_count, is_sample)
           VALUES (?, ?, ?, ?, ?, ?, ?, 0)`
        );
        const insertChunk = db.prepare(
          `INSERT INTO document_chunks (document_id, chunk_index, content, embedding_json)
           VALUES (?, ?, ?, NULL)`
        );

        let docId = 0;
        const tx = db.transaction(() => {
          const info = insertDoc.run(
            title,
            file.originalname,
            validation.ext.replace('.', ''),
            category,
            extractedText.length,
            chunks.length
          );
          docId = Number(info.lastInsertRowid);
          chunks.forEach((chunk, index) => {
            insertChunk.run(docId, index, chunk);
          });
        });
        tx();

        const embeddedCount = await embedDocumentChunks(docId);

        const created = db
          .prepare(`SELECT * FROM documents WHERE id = ?`)
          .get(docId);

        res.status(201).json({
          document: created,
          embeddedChunks: embeddedCount,
        });
      } catch (err) {
        console.error('Upload error:', err);
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to process uploaded document.',
        });
      }
    }
  );

  router.delete('/documents/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    db.prepare(`DELETE FROM documents WHERE id = ?`).run(id);
    res.json({ deleted: true });
  });

  // Chat sessions & messages
  router.get('/chat/sessions', requireAuth, (req: AuthenticatedRequest, res) => {
    const sessions = db
      .prepare(
        `SELECT id, title, intent_summary, created_at, updated_at
         FROM chat_sessions WHERE user_id = ?
         ORDER BY updated_at DESC, id DESC`
      )
      .all(req.user!.id);
    res.json({ sessions });
  });

  router.post('/chat/sessions', requireAuth, (req: AuthenticatedRequest, res) => {
    const title = String(req.body?.title || 'New Campus Conversation').trim().slice(0, 100);
    const info = db
      .prepare(`INSERT INTO chat_sessions (user_id, title) VALUES (?, ?)`)
      .run(req.user!.id, title);
    const session = db
      .prepare(`SELECT * FROM chat_sessions WHERE id = ?`)
      .get(Number(info.lastInsertRowid));
    res.status(201).json({ session });
  });

  router.get('/chat/sessions/:id/messages', requireAuth, (req: AuthenticatedRequest, res) => {
    const sessionId = Number(req.params.id);
    const session = db
      .prepare(`SELECT id, user_id, title FROM chat_sessions WHERE id = ?`)
      .get(sessionId) as { id: number; user_id: number; title: string } | undefined;

    if (!session || session.user_id !== req.user!.id) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }

    const messages = db
      .prepare(
        `SELECT m.id, m.role, m.content, m.intent, m.sources_json, m.model_used, m.is_unknown, m.created_at,
                (SELECT rating FROM feedback f WHERE f.message_id = m.id AND f.user_id = ? LIMIT 1) as user_feedback
         FROM chat_messages m
         WHERE m.session_id = ?
         ORDER BY m.id ASC`
      )
      .all(req.user!.id, sessionId);

    res.json({ session, messages });
  });

  router.delete('/chat/sessions/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const sessionId = Number(req.params.id);
    const session = db
      .prepare(`SELECT user_id FROM chat_sessions WHERE id = ?`)
      .get(sessionId) as { user_id: number } | undefined;
    if (!session || session.user_id !== req.user!.id) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    db.prepare(`DELETE FROM chat_sessions WHERE id = ?`).run(sessionId);
    res.json({ deleted: true });
  });

  router.post('/chat/send', requireAuth, async (req: AuthenticatedRequest, res) => {
    const startedAt = Date.now();
    try {
      const message = String(req.body?.message || '').trim();
      let sessionId = req.body?.sessionId ? Number(req.body.sessionId) : 0;

      if (!message) {
        res.status(400).json({ error: 'Message text cannot be empty.' });
        return;
      }

      if (sessionId > 0) {
        const existing = db
          .prepare(`SELECT id, user_id FROM chat_sessions WHERE id = ?`)
          .get(sessionId) as { id: number; user_id: number } | undefined;
        if (!existing || existing.user_id !== req.user!.id) {
          res.status(404).json({ error: 'Conversation not found.' });
          return;
        }
      } else {
        const autoTitle = message.slice(0, 56) + (message.length > 56 ? '...' : '');
        const info = db
          .prepare(`INSERT INTO chat_sessions (user_id, title) VALUES (?, ?)`)
          .run(req.user!.id, autoTitle);
        sessionId = Number(info.lastInsertRowid);
      }

      // Check if first user message in this session to refine title
      const msgCountRow = db
        .prepare(`SELECT COUNT(*) as c FROM chat_messages WHERE session_id = ?`)
        .get(sessionId) as { c: number };
      if (msgCountRow.c === 0) {
        const title = message.slice(0, 56) + (message.length > 56 ? '...' : '');
        db.prepare(`UPDATE chat_sessions SET title = ? WHERE id = ?`).run(title, sessionId);
      }

      const result = await runCampusChat({
        userId: req.user!.id,
        sessionId,
        message,
        studentContext: {
          fullName: req.user!.fullName,
          department: req.user!.department,
          semester: req.user!.semester,
        },
      });

      const userMsgInfo = db
        .prepare(
          `INSERT INTO chat_messages (session_id, user_id, role, content, intent)
           VALUES (?, ?, 'user', ?, ?)`
        )
        .run(sessionId, req.user!.id, message, result.intent);

      const assistantMsgInfo = db
        .prepare(
          `INSERT INTO chat_messages (session_id, user_id, role, content, intent, sources_json, model_used, is_unknown)
           VALUES (?, ?, 'assistant', ?, ?, ?, ?, ?)`
        )
        .run(
          sessionId,
          req.user!.id,
          result.answer,
          result.intent,
          JSON.stringify(result.sources),
          result.modelUsed,
          result.isUnknown ? 1 : 0
        );

      db.prepare(
        `UPDATE chat_sessions SET intent_summary = ?, updated_at = datetime('now') WHERE id = ?`
      ).run(result.topic, sessionId);

      const elapsed = Date.now() - startedAt;
      db.prepare(
        `INSERT INTO query_analytics (user_id, query_text, intent, topic, is_unknown, response_ms)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(
        req.user!.id,
        message.slice(0, 240),
        result.intent,
        result.topic,
        result.isUnknown ? 1 : 0,
        elapsed
      );

      res.json({
        sessionId,
        userMessage: db
          .prepare(`SELECT * FROM chat_messages WHERE id = ?`)
          .get(Number(userMsgInfo.lastInsertRowid)),
        assistantMessage: db
          .prepare(`SELECT * FROM chat_messages WHERE id = ?`)
          .get(Number(assistantMsgInfo.lastInsertRowid)),
        suggestedFollowUps: result.suggestedFollowUps,
      });
    } catch (err) {
      console.error('Chat error:', err);
      res.status(500).json({
        error: formatGeminiError(err),
      });
    }
  });

  router.post('/chat/feedback', requireAuth, (req: AuthenticatedRequest, res) => {
    const messageId = Number(req.body?.messageId);
    const rating = req.body?.rating === 1 ? 1 : -1;
    const comment = String(req.body?.comment || '').slice(0, 300);

    if (!messageId) {
      res.status(400).json({ error: 'Message ID is required.' });
      return;
    }

    const existing = db
      .prepare(`SELECT id FROM feedback WHERE user_id = ? AND message_id = ?`)
      .get(req.user!.id, messageId) as { id: number } | undefined;

    if (existing) {
      db.prepare(`UPDATE feedback SET rating = ?, comment = ? WHERE id = ?`).run(
        rating,
        comment,
        existing.id
      );
    } else {
      db.prepare(
        `INSERT INTO feedback (user_id, message_id, rating, comment) VALUES (?, ?, ?, ?)`
      ).run(req.user!.id, messageId, rating, comment);
    }

    res.json({ saved: true, rating });
  });

  // Saved responses
  router.get('/saved-responses', requireAuth, (req: AuthenticatedRequest, res) => {
    const rows = db
      .prepare(
        `SELECT * FROM saved_responses WHERE user_id = ? ORDER BY id DESC`
      )
      .all(req.user!.id);
    res.json({ savedResponses: rows });
  });

  router.post('/saved-responses', requireAuth, (req: AuthenticatedRequest, res) => {
    const title = String(req.body?.title || 'Saved CampusAI Answer').trim().slice(0, 120);
    const content = String(req.body?.content || '').trim();
    const messageId = req.body?.messageId ? Number(req.body.messageId) : null;
    const sourcesJson = typeof req.body?.sourcesJson === 'string' ? req.body.sourcesJson : '[]';

    if (!content) {
      res.status(400).json({ error: 'Response content is required.' });
      return;
    }

    const info = db
      .prepare(
        `INSERT INTO saved_responses (user_id, message_id, title, content, sources_json)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(req.user!.id, messageId, title, content, sourcesJson);

    const saved = db
      .prepare(`SELECT * FROM saved_responses WHERE id = ?`)
      .get(Number(info.lastInsertRowid));
    res.status(201).json({ savedResponse: saved });
  });

  router.delete('/saved-responses/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    db.prepare(`DELETE FROM saved_responses WHERE id = ? AND user_id = ?`).run(id, req.user!.id);
    res.json({ deleted: true });
  });

  // Student reminders & study planner
  router.get('/reminders', requireAuth, (req: AuthenticatedRequest, res) => {
    const rows = db
      .prepare(
        `SELECT * FROM student_reminders WHERE user_id = ? ORDER BY completed ASC, due_date ASC`
      )
      .all(req.user!.id);
    res.json({ reminders: rows });
  });

  router.post('/reminders', requireAuth, (req: AuthenticatedRequest, res) => {
    const title = String(req.body?.title || '').trim();
    const courseCode = String(req.body?.courseCode || '').trim();
    const category = ['assignment', 'exam', 'study', 'deadline'].includes(req.body?.category)
      ? req.body.category
      : 'study';
    const dueDate = String(req.body?.dueDate || new Date().toISOString().slice(0, 10)).trim();
    const priority = ['high', 'medium', 'low'].includes(req.body?.priority)
      ? req.body.priority
      : 'medium';

    if (!title) {
      res.status(400).json({ error: 'Reminder title is required.' });
      return;
    }

    const info = db
      .prepare(
        `INSERT INTO student_reminders (user_id, title, course_code, category, due_date, priority)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(req.user!.id, title, courseCode, category, dueDate, priority);

    const created = db
      .prepare(`SELECT * FROM student_reminders WHERE id = ?`)
      .get(Number(info.lastInsertRowid));
    res.status(201).json({ reminder: created });
  });

  router.patch('/reminders/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const existing = db
      .prepare(`SELECT * FROM student_reminders WHERE id = ? AND user_id = ?`)
      .get(id, req.user!.id) as { completed: number } | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Reminder not found.' });
      return;
    }

    const completed =
      typeof req.body?.completed === 'boolean'
        ? req.body.completed
          ? 1
          : 0
        : existing.completed;

    db.prepare(`UPDATE student_reminders SET completed = ? WHERE id = ? AND user_id = ?`).run(
      completed,
      id,
      req.user!.id
    );

    const updated = db.prepare(`SELECT * FROM student_reminders WHERE id = ?`).get(id);
    res.json({ reminder: updated });
  });

  router.delete('/reminders/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    db.prepare(`DELETE FROM student_reminders WHERE id = ? AND user_id = ?`).run(id, req.user!.id);
    res.json({ deleted: true });
  });

  // Smart Academic Assistant
  router.get('/academics/materials', requireAuth, (req: AuthenticatedRequest, res) => {
    const rows = db
      .prepare(
        `SELECT * FROM study_materials WHERE user_id = ? ORDER BY id DESC LIMIT 30`
      )
      .all(req.user!.id);
    res.json({ materials: rows });
  });

  router.post('/academics/generate', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const modeRaw = String(req.body?.mode || 'notes');
      const allowedModes: AcademicMode[] = [
        'notes',
        'summary',
        'mcq',
        'practice',
        'explain',
        'study_plan',
      ];
      const mode: AcademicMode = allowedModes.includes(modeRaw as AcademicMode)
        ? (modeRaw as AcademicMode)
        : 'notes';

      const subject = String(req.body?.subject || 'Computer Science').trim();
      const inputText = String(req.body?.inputText || '').trim();
      const documentId = req.body?.documentId ? Number(req.body.documentId) : undefined;

      const generated = await generateAcademicMaterial({
        mode,
        subject,
        inputText,
        documentId,
        studentContext: {
          department: req.user!.department,
          semester: req.user!.semester,
        },
      });

      const info = db
        .prepare(
          `INSERT INTO study_materials (user_id, title, subject, mode, source_text, output_content)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
        .run(
          req.user!.id,
          generated.title,
          subject,
          mode,
          inputText.slice(0, 1000),
          generated.outputContent
        );

      const saved = db
        .prepare(`SELECT * FROM study_materials WHERE id = ?`)
        .get(Number(info.lastInsertRowid));

      res.status(201).json({
        material: saved,
        mcqs: generated.mcqs,
      });
    } catch (err) {
      console.error('Academic generation error:', err);
      res.status(500).json({
        error: formatGeminiError(err),
      });
    }
  });

  router.delete('/academics/materials/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    db.prepare(`DELETE FROM study_materials WHERE id = ? AND user_id = ?`).run(id, req.user!.id);
    res.json({ deleted: true });
  });

  // Admin analytics, student management & AI model settings
  router.get('/admin/analytics', requireAdmin, (_req, res) => {
    const totalStudents = (
      db.prepare(`SELECT COUNT(*) as c FROM users WHERE role = 'student'`).get() as { c: number }
    ).c;
    const totalQueries = (
      db.prepare(`SELECT COUNT(*) as c FROM query_analytics`).get() as { c: number }
    ).c;
    const totalDocuments = (
      db.prepare(`SELECT COUNT(*) as c FROM documents`).get() as { c: number }
    ).c;
    const unknownQueries = (
      db.prepare(`SELECT COUNT(*) as c FROM query_analytics WHERE is_unknown = 1`).get() as {
        c: number;
      }
    ).c;

    const positiveFeedback = (
      db.prepare(`SELECT COUNT(*) as c FROM feedback WHERE rating = 1`).get() as { c: number }
    ).c;
    const negativeFeedback = (
      db.prepare(`SELECT COUNT(*) as c FROM feedback WHERE rating = -1`).get() as { c: number }
    ).c;

    const popularTopics = db
      .prepare(
        `SELECT topic, COUNT(*) as count
         FROM query_analytics
         GROUP BY topic
         ORDER BY count DESC
         LIMIT 6`
      )
      .all();

    const topFaqs = db
      .prepare(
        `SELECT query_text as question, topic, COUNT(*) as ask_count, MAX(created_at) as last_asked
         FROM query_analytics
         GROUP BY LOWER(query_text)
         ORDER BY ask_count DESC, last_asked DESC
         LIMIT 8`
      )
      .all();

    const dailyActivity = db
      .prepare(
        `SELECT DATE(created_at) as day, COUNT(*) as queries
         FROM query_analytics
         WHERE created_at >= datetime('now', '-7 days')
         GROUP BY DATE(created_at)
         ORDER BY day ASC`
      )
      .all();

    const providerRow = db
      .prepare(`SELECT value FROM system_settings WHERE key = 'ai_provider'`)
      .get() as { value: string } | undefined;
    const ollamaModelRow = db
      .prepare(`SELECT value FROM system_settings WHERE key = 'ollama_model'`)
      .get() as { value: string } | undefined;

    res.json({
      totalStudents,
      totalQueries,
      totalDocuments,
      unknownQueries,
      feedbackStats: {
        positive: positiveFeedback,
        negative: negativeFeedback,
      },
      popularTopics,
      topFaqs,
      dailyActivity,
      aiSettings: {
        provider: providerRow?.value || 'gemini',
        ollamaModel: ollamaModelRow?.value || 'llama3.2',
        ollamaConfigured: Boolean(process.env.OLLAMA_BASE_URL?.trim()),
      },
    });
  });

  router.get('/admin/students', requireAdmin, (_req, res) => {
    const students = db
      .prepare(
        `SELECT id, full_name, email, student_id, department, semester, cgpa, is_active, created_at,
                (SELECT COUNT(*) FROM chat_messages cm WHERE cm.user_id = users.id AND cm.role = 'user') as query_count
         FROM users
         WHERE role = 'student'
         ORDER BY id DESC`
      )
      .all();
    res.json({ students });
  });

  router.patch('/admin/students/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    const isActive = req.body?.isActive ? 1 : 0;
    db.prepare(`UPDATE users SET is_active = ? WHERE id = ? AND role = 'student'`).run(
      isActive,
      id
    );
    res.json({ updated: true, isActive: Boolean(isActive) });
  });

  router.patch('/admin/settings', requireAdmin, (req, res) => {
    const provider = req.body?.provider === 'ollama' ? 'ollama' : 'gemini';
    const ollamaModel = String(req.body?.ollamaModel || 'llama3.2').trim() || 'llama3.2';

    const upsert = db.prepare(
      `INSERT INTO system_settings (key, value, updated_at)
       VALUES (?, ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
    );
    upsert.run('ai_provider', provider);
    upsert.run('ollama_model', ollamaModel);

    res.json({
      provider,
      ollamaModel,
      ollamaConfigured: Boolean(process.env.OLLAMA_BASE_URL?.trim()),
    });
  });

  return router;
}
