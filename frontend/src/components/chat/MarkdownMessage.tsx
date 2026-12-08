import { AlertTriangle } from 'lucide-react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';

const SAFETY_KEYWORD_REGEX =
  /CẢNH BÁO|NGUY HIỂM|NGẮT NGUỒN|TẮT NGUỒN|CHỐNG TĨNH ĐIỆN|ESD|LOCKOUT|WARNING|CAUTION/i;

const markdownComponents: Components = {
  p: ({ children }) => (
    <p className="text-sm text-slate-200 leading-relaxed mb-2.5 last:mb-0">{children}</p>
  ),
  h1: ({ children }) => (
    <h3 className="text-base font-bold text-white mt-3 mb-2 border-b border-slate-700/80 pb-1">
      {children}
    </h3>
  ),
  h2: ({ children }) => (
    <h4 className="text-sm font-bold text-sky-300 mt-3 mb-1.5">{children}</h4>
  ),
  h3: ({ children }) => (
    <h5 className="text-xs font-bold uppercase tracking-wider text-cyan-300 mt-2.5 mb-1 font-mono">
      {children}
    </h5>
  ),
  ul: ({ children }) => (
    <ul className="list-disc pl-5 space-y-1 text-sm text-slate-200 mb-2.5">{children}</ul>
  ),
  ol: ({ children }) => (
    <ol className="list-decimal pl-5 space-y-1.5 text-sm text-slate-200 mb-2.5">{children}</ol>
  ),
  li: ({ children }) => <li className="leading-relaxed">{children}</li>,
  strong: ({ children }) => <strong className="font-semibold text-white">{children}</strong>,
  blockquote: ({ children }) => (
    <blockquote className="border-l-2 border-brand-400 bg-sky-950/30 pl-3 py-1.5 pr-2 my-2 rounded-r-lg text-slate-300 italic text-xs">
      {children}
    </blockquote>
  ),
  code: ({ children, className }) => {
    const isBlock = Boolean(className?.includes('language-'));
    if (isBlock) {
      return (
        <code className="block bg-factory-darkest border border-slate-800 rounded-lg p-3 text-xs font-mono text-cyan-300 overflow-x-auto my-2">
          {children}
        </code>
      );
    }
    return (
      <code className="px-1.5 py-0.5 rounded bg-sky-950/90 border border-sky-500/30 text-cyan-300 font-mono text-xs font-semibold">
        {children}
      </code>
    );
  },
  table: ({ children }) => (
    <div className="my-3 overflow-x-auto rounded-xl border border-slate-700/80 bg-factory-darkest/80">
      <table className="w-full text-left border-collapse text-xs">{children}</table>
    </div>
  ),
  thead: ({ children }) => (
    <thead className="bg-slate-900/95 text-sky-300 font-mono uppercase tracking-wider text-[11px]">
      {children}
    </thead>
  ),
  th: ({ children }) => (
    <th className="px-3 py-2 border-b border-slate-700 font-semibold whitespace-nowrap">
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="px-3 py-2 border-b border-slate-800/80 text-slate-200 align-top">
      {children}
    </td>
  ),
  a: ({ href, children }) => (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="text-brand-400 hover:text-cyan-300 underline underline-offset-2"
    >
      {children}
    </a>
  ),
};

interface MarkdownMessageProps {
  content: string;
  isRefused?: boolean;
}

export function MarkdownMessage({ content, isRefused = false }: MarkdownMessageProps) {
  const hasSafetyAlert = !isRefused && SAFETY_KEYWORD_REGEX.test(content);

  return (
    <div className="space-y-2.5">
      {hasSafetyAlert && (
        <div className="flex items-start gap-2.5 px-3 py-2 rounded-xl bg-amber-950/60 border border-amber-500/40 text-amber-200 text-xs">
          <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
          <div>
            <span className="font-mono font-bold uppercase tracking-wider text-amber-300">
              Lưu ý an toàn vận hành (Safety &amp; ESD):{' '}
            </span>
            <span>
              Tài liệu có yêu cầu biện pháp an toàn nguồn điện / chống tĩnh điện trước khi thao tác.
            </span>
          </div>
        </div>
      )}

      <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
        {content}
      </ReactMarkdown>
    </div>
  );
}
