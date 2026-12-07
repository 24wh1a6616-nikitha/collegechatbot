# CampusAI — Intelligent College Chatbot & Student Assistant System

CampusAI is a full-stack, document-grounded AI college assistant platform designed for students and university administrators.

## Architecture Overview
- **Frontend**: React 19, TypeScript, Tailwind CSS v4 (Light & Dark dual theme), Lucide Icons.
- **Backend**: Node.js, Express (`server.ts`), REST APIs (`server/routes.ts`).
- **Database**: SQLite (`better-sqlite3`) with full relational schema (`database/schema.sql`).
- **AI & RAG Pipeline**:
  - `@google/genai` (`gemini-4-hydrogen`) for conversational Q&A, intent classification, unknown-query detection, and Smart Academic generation (notes, summaries, interactive MCQs, practice questions, step-by-step explanations, study plans).
  - `@google/genai` (`gemini-embedding-2`) for vector embeddings + hybrid cosine similarity and lexical search (`server/rag.ts`).
  - Document ingestion (`server/documentProcessor.ts`) supporting PDF (`pdf-parse`), DOCX (`mammoth`), and TXT/MD files.
  - Optional local **Ollama** model routing configurable from the Admin Settings panel (`OLLAMA_BASE_URL`).

## Project Structure
- `server.ts` — Express server entry point (port 3000) with Vite middleware in dev and static serving in production.
- `server/` — Modular backend (`db.ts`, `auth.ts`, `documentProcessor.ts`, `rag.ts`, `aiService.ts`, `routes.ts`).
- `database/schema.sql` — Relational database tables (`users`, `chat_sessions`, `chat_messages`, `saved_responses`, `documents`, `document_chunks`, `announcements`, `student_reminders`, `study_materials`, `feedback`, `query_analytics`, `system_settings`).
- `documents/` — Pre-loaded sample college handbook, admissions & fees, academic calendar, and placement documents for RAG.
- `src/` — Modular React frontend (`App.tsx`, `types.ts`, `api/client.ts`, `components/`).

## Local Development & Deployment
1. Configure `GEMINI_API_KEY` in your environment (or AI Studio Settings > Secrets).
2. Install dependencies: `npm install`
3. Start dev server: `npm run dev` (runs on `http://localhost:3000`).
4. Build for production: `npm run build`
5. Start production server: `npm start`
