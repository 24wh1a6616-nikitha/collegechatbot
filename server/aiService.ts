import { GoogleGenAI, Type } from '@google/genai';
import { db } from './db.ts';
import { retrieveRelevantChunks, type RetrievedChunk } from './rag.ts';

export type AcademicMode = 'notes' | 'summary' | 'mcq' | 'practice' | 'explain' | 'study_plan';

export interface ChatTurnResult {
  answer: string;
  intent: string;
  topic: string;
  isUnknown: boolean;
  sources: Array<{
    documentId: number;
    title: string;
    filename: string;
    category: string;
    chunkIndex: number;
    score: number;
    excerpt: string;
  }>;
  modelUsed: string;
  suggestedFollowUps: string[];
}

export interface MCQItem {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

function getGenAIClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Add your key in Settings > Secrets to enable AI responses.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function formatGeminiError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || 'Unknown AI service error.');
  if (
    raw.includes('PERMISSION_DENIED') ||
    raw.includes('free tier is not available') ||
    raw.includes('billing')
  ) {
    return 'Gemini API access requires a billing-enabled API key for this project. Please select or update your API key in Settings > Secrets, or configure a local Ollama model in the Admin Console.';
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('API key not valid')) {
    return 'The configured Gemini API key appears invalid. Please check your key in Settings > Secrets.';
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return 'Gemini API quota limit reached. Please wait a moment or switch to a billing-enabled key in Settings > Secrets.';
  }
  return raw;
}

function getActiveAiConfig(): { provider: 'gemini' | 'ollama'; ollamaModel: string } {
  const providerRow = db
    .prepare(`SELECT value FROM system_settings WHERE key = 'ai_provider'`)
    .get() as { value: string } | undefined;
  const modelRow = db
    .prepare(`SELECT value FROM system_settings WHERE key = 'ollama_model'`)
    .get() as { value: string } | undefined;

  return {
    provider: providerRow?.value === 'ollama' ? 'ollama' : 'gemini',
    ollamaModel: modelRow?.value || 'llama3.2',
  };
}

function getValidatedOllamaUrl(): string | null {
  const raw = process.env.OLLAMA_BASE_URL?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (parsed.hostname !== '127.0.0.1' && parsed.hostname !== 'localhost') {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

async function callOllamaChat(model: string, systemPrompt: string, userPrompt: string): Promise<string> {
  const baseUrl = getValidatedOllamaUrl();
  if (!baseUrl) {
    throw new Error(
      'Local Ollama mode is selected, but OLLAMA_BASE_URL is not configured to a local Ollama endpoint (e.g. http://127.0.0.1:11434).'
    );
  }
  const resp = await fetch(`${baseUrl}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      stream: false,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  });
  if (!resp.ok) {
    throw new Error(`Ollama server responded with status ${resp.status}.`);
  }
  const data = (await resp.json()) as { message?: { content?: string } };
  if (!data.message?.content) {
    throw new Error('Empty response returned from local Ollama model.');
  }
  return data.message.content;
}

export async function runCampusChat(params: {
  userId: number;
  sessionId: number;
  message: string;
  studentContext: {
    fullName: string;
    department: string;
    semester: number;
  };
}): Promise<ChatTurnResult> {
  const { sessionId, message, studentContext } = params;

  // Fetch recent conversation history (last 8 messages) for follow-up context
  const historyRows = db
    .prepare(
      `SELECT role, content FROM chat_messages
       WHERE session_id = ?
       ORDER BY id DESC LIMIT 8`
    )
    .all(sessionId) as Array<{ role: 'user' | 'assistant'; content: string }>;
  const history = historyRows.reverse();

  // Retrieve top relevant college document chunks via semantic + lexical RAG
  const chunks: RetrievedChunk[] = await retrieveRelevantChunks(message, 5);

  // Also include latest 3 active announcements for time-sensitive awareness
  const announcements = db
    .prepare(
      `SELECT title, content, category, event_date FROM announcements ORDER BY id DESC LIMIT 4`
    )
    .all() as Array<{ title: string; content: string; category: string; event_date: string | null }>;

  const contextBlock =
    chunks.length > 0
      ? chunks
          .map(
            (c, i) =>
              `[Document ${i + 1}: ${c.filename} | Title: ${c.documentTitle} | Score: ${c.score}]\n${c.content}`
          )
          .join('\n\n---\n\n')
      : 'No matching sections found in uploaded college documents.';

  const announcementBlock = announcements
    .map(
      (a) => `- [${a.category.toUpperCase()}${a.event_date ? ` · ${a.event_date}` : ''}] ${a.title}: ${a.content}`
    )
    .join('\n');

  const conversationBlock =
    history.length > 0
      ? history
          .map((h) => `${h.role === 'user' ? 'Student' : 'CampusAI'}: ${h.content}`)
          .join('\n\n')
      : 'No prior messages in this conversation.';

  const systemInstruction = `You are CampusAI, the official Intelligent College Chatbot & Student Assistant for Novawood Institute of Technology & Sciences (NITS).

Student Profile:
- Name: ${studentContext.fullName}
- Department: ${studentContext.department}
- Semester: ${studentContext.semester}

Strict Grounding & Policy Rules:
1. For college-specific facts (fees, deadlines, exams, rules, hostel, faculty, scholarships, placements, facilities), rely ONLY on the Retrieved College Documents and Active Announcements provided below.
2. Whenever you use facts from a document, cite the source filename inline like [Source: filename].
3. If the student asks a college-specific question whose answer is NOT present in the Retrieved College Documents or Active Announcements, DO NOT fabricate or guess college policies, dates, or fees. Clearly state that the official document does not contain that detail, set "isUnknown" to true, and guide them to contact the appropriate NITS office (Admissions, Examinations, or Student Support).
4. If the student asks an academic/subject question (algorithms, DBMS, OS, ML, math, study planning, exam prep), give a clear, structured, step-by-step educational explanation tailored to their semester and department.
5. Classify the query intent accurately as one of: college_info, document_rag, academic_concept, study_planning, exam_prep, announcement_query, unknown_out_of_scope.
6. Keep responses well-formatted in clean Markdown with short headings, bullet points, and clear actionable steps.`;

  const prompt = `Recent Conversation History:
${conversationBlock}

Active College Announcements:
${announcementBlock}

Retrieved College Documents (RAG Context):
${contextBlock}

Current Student Question:
${message}`;

  const config = getActiveAiConfig();
  let modelUsed = 'gemini-4-hydrogen';

  if (config.provider === 'ollama') {
    modelUsed = `ollama:${config.ollamaModel}`;
    const rawAnswer = await callOllamaChat(
      config.ollamaModel,
      systemInstruction,
      `${prompt}\n\nProvide a helpful, well-structured Markdown response citing [Source: filename] whenever referencing documents.`
    );
    return {
      answer: rawAnswer,
      intent: chunks.length > 0 ? 'document_rag' : 'academic_concept',
      topic: chunks[0]?.category || 'General Inquiry',
      isUnknown: false,
      sources: chunks.map((c) => ({
        documentId: c.documentId,
        title: c.documentTitle,
        filename: c.filename,
        category: c.category,
        chunkIndex: c.chunkIndex,
        score: c.score,
        excerpt: c.content.slice(0, 220) + (c.content.length > 220 ? '...' : ''),
      })),
      modelUsed,
      suggestedFollowUps: [
        'Can you summarize the key deadlines for this?',
        'Generate 3 practice questions on this topic',
      ],
    };
  }

  const ai = getGenAIClient();
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          answer: {
            type: Type.STRING,
            description: 'Well-structured Markdown response for the student with inline [Source: filename] citations.',
          },
          intent: {
            type: Type.STRING,
            description:
              'One of: college_info, document_rag, academic_concept, study_planning, exam_prep, announcement_query, unknown_out_of_scope',
          },
          topic: {
            type: Type.STRING,
            description:
              'Short 1-3 word topic category such as Examinations, Fees & Scholarships, Campus Facilities, Placements, Computer Science, Study Planning, or General Inquiry.',
          },
          isUnknown: {
            type: Type.BOOLEAN,
            description:
              'True only if the student asked for college-specific info that is missing from the retrieved documents/announcements.',
          },
          suggestedFollowUps: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '2-3 concise follow-up questions the student might ask next.',
          },
        },
        required: ['answer', 'intent', 'topic', 'isUnknown', 'suggestedFollowUps'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    answer?: string;
    intent?: string;
    topic?: string;
    isUnknown?: boolean;
    suggestedFollowUps?: string[];
  };

  return {
    answer:
      parsed.answer ||
      'I could not generate a response for that query. Please try rephrasing your question.',
    intent: parsed.intent || 'general_campus',
    topic: parsed.topic || 'General Inquiry',
    isUnknown: Boolean(parsed.isUnknown),
    sources: chunks.map((c) => ({
      documentId: c.documentId,
      title: c.documentTitle,
      filename: c.filename,
      category: c.category,
      chunkIndex: c.chunkIndex,
      score: c.score,
      excerpt: c.content.slice(0, 220) + (c.content.length > 220 ? '...' : ''),
    })),
    modelUsed,
    suggestedFollowUps: Array.isArray(parsed.suggestedFollowUps)
      ? parsed.suggestedFollowUps.slice(0, 3)
      : [],
  };
}

export async function generateAcademicMaterial(params: {
  mode: AcademicMode;
  subject: string;
  inputText: string;
  documentId?: number;
  studentContext: {
    department: string;
    semester: number;
  };
}): Promise<{ title: string; outputContent: string; mcqs?: MCQItem[] }> {
  const { mode, subject, inputText, documentId, studentContext } = params;

  let docContext = '';
  let docTitle = '';
  if (documentId) {
    const doc = db
      .prepare(`SELECT title FROM documents WHERE id = ?`)
      .get(documentId) as { title: string } | undefined;
    if (doc) {
      docTitle = doc.title;
      const chunks = db
        .prepare(
          `SELECT content FROM document_chunks WHERE document_id = ? ORDER BY chunk_index ASC LIMIT 10`
        )
        .all(documentId) as Array<{ content: string }>;
      docContext = chunks.map((c) => c.content).join('\n\n');
    }
  }

  const combinedSource = [docContext, inputText].filter(Boolean).join('\n\n---\n\n').slice(0, 14000);
  if (!combinedSource.trim()) {
    throw new Error('Provide a topic, study notes, or select a document to generate material.');
  }

  const ai = getGenAIClient();

  if (mode === 'mcq') {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Subject: ${subject}
Student Level: ${studentContext.department}, Semester ${studentContext.semester}
Source Material:
${combinedSource}

Generate 5 rigorous, well-crafted multiple-choice questions testing conceptual understanding and application.`,
      config: {
        systemInstruction:
          'You are an expert university professor creating conceptual multiple-choice assessments.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  question: { type: Type.STRING },
                  options: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  correctIndex: { type: Type.INTEGER },
                  explanation: { type: Type.STRING },
                },
                required: ['question', 'options', 'correctIndex', 'explanation'],
              },
            },
          },
          required: ['title', 'questions'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      title?: string;
      questions?: MCQItem[];
    };
    const questions = Array.isArray(parsed.questions) ? parsed.questions : [];
    return {
      title: parsed.title || `${subject} — Interactive Practice Quiz`,
      outputContent: JSON.stringify(questions),
      mcqs: questions,
    };
  }

  const modeInstructions: Record<Exclude<AcademicMode, 'mcq'>, string> = {
    notes:
      'Generate crisp, high-yield revision notes using clean Markdown headings, key definitions, formulas/pseudocode where relevant, and bullet takeaways.',
    summary:
      'Write a clear, structured executive summary of the material with Core Themes, Key Policies/Facts, and Actionable Takeaways.',
    practice:
      'Create 6 exam-style practice questions (3 short-answer 2-mark questions and 3 analytical 5-mark questions) along with concise model answer outlines.',
    explain:
      'Explain the concept in plain, intuitive language using a step-by-step progression: Intuition -> Core Mechanism -> Worked Example -> Common Mistakes to Avoid.',
    study_plan:
      'Create a realistic, structured 7-day daily study and exam preparation schedule with focused time blocks, active recall tasks, and break intervals.',
  };

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Subject: ${subject}
Mode: ${mode}
${docTitle ? `Reference Document: ${docTitle}\n` : ''}Student Level: ${studentContext.department}, Semester ${studentContext.semester}

Source / Prompt:
${combinedSource}`,
    config: {
      systemInstruction: `You are CampusAI Smart Academic Assistant. ${modeInstructions[mode]}`,
    },
  });

  const output = (response.text ?? '').trim();
  const modeLabelMap: Record<Exclude<AcademicMode, 'mcq'>, string> = {
    notes: 'Short Notes',
    summary: 'Document Summary',
    practice: 'Practice Questions',
    explain: 'Step-by-Step Explanation',
    study_plan: 'Study Plan',
  };

  return {
    title: `${subject} — ${modeLabelMap[mode]}`,
    outputContent: output,
  };
}
