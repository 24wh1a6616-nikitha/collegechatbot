import React from 'react';

interface MarkdownRendererProps {
  content: string;
}

function renderInlineFormatting(text: string): React.ReactNode[] {
  // Split by **bold**, `code`, and [Source: filename]
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`|\[Source:\s*[^\]]+\])/g;
  const parts = text.split(tokenRegex);

  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-slate-900 dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-blue-700 dark:bg-slate-800 dark:text-blue-300"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('[Source:') && part.endsWith(']')) {
      return (
        <span
          key={idx}
          className="mx-0.5 font-mono text-xs font-medium text-violet-700 underline decoration-violet-300 underline-offset-2 dark:text-violet-300 dark:decoration-violet-700"
        >
          {part}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ content }) => {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const elements: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Code block
    if (line.trim().startsWith('```')) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      elements.push(
        <pre
          key={`code-${i}`}
          className="my-3 overflow-x-auto rounded-lg border border-slate-200 bg-slate-900 p-3.5 font-mono text-xs leading-relaxed text-slate-100 dark:border-slate-700 dark:bg-slate-950"
        >
          <code>{codeLines.join('\n')}</code>
        </pre>
      );
      i += 1;
      continue;
    }

    // Headings
    if (line.startsWith('### ')) {
      elements.push(
        <h4
          key={`h3-${i}`}
          className="mt-4 mb-1.5 font-display text-sm font-semibold text-slate-900 dark:text-white"
        >
          {renderInlineFormatting(line.slice(4))}
        </h4>
      );
      i += 1;
      continue;
    }
    if (line.startsWith('## ')) {
      elements.push(
        <h3
          key={`h2-${i}`}
          className="mt-4 mb-2 font-display text-base font-semibold text-slate-900 dark:text-white"
        >
          {renderInlineFormatting(line.slice(3))}
        </h3>
      );
      i += 1;
      continue;
    }
    if (line.startsWith('# ')) {
      elements.push(
        <h2
          key={`h1-${i}`}
          className="mt-4 mb-2 font-display text-lg font-bold text-slate-900 dark:text-white"
        >
          {renderInlineFormatting(line.slice(2))}
        </h2>
      );
      i += 1;
      continue;
    }

    // Bullet list
    if (/^\s*[-*]\s+/.test(line)) {
      const listItems: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        listItems.push(lines[i].replace(/^\s*[-*]\s+/, ''));
        i += 1;
      }
      elements.push(
        <ul key={`ul-${i}`} className="my-2 space-y-1.5 pl-5 text-sm leading-relaxed list-disc marker:text-blue-600 dark:marker:text-blue-400">
          {listItems.map((item, idx) => (
            <li key={idx} className="text-slate-700 dark:text-slate-300">
              {renderInlineFormatting(item)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Numbered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const listItems: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        listItems.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
        i += 1;
      }
      elements.push(
        <ol key={`ol-${i}`} className="my-2 space-y-1.5 pl-5 text-sm leading-relaxed list-decimal marker:font-medium marker:text-blue-600 dark:marker:text-blue-400">
          {listItems.map((item, idx) => (
            <li key={idx} className="text-slate-700 dark:text-slate-300">
              {renderInlineFormatting(item)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Blank line
    if (!line.trim()) {
      i += 1;
      continue;
    }

    // Paragraph
    elements.push(
      <p key={`p-${i}`} className="my-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
        {renderInlineFormatting(line)}
      </p>
    );
    i += 1;
  }

  return <div className="space-y-1">{elements}</div>;
};
