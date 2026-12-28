import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Database,
  FileCode2,
  PanelRightClose,
  Sparkles,
} from 'lucide-react';
import { getFileBadgeColor } from '../utils/formatters';

function SourceCard({ source, index }) {
  const [expanded, setExpanded] = useState(index === 0);
  const pct = Math.round((source.score || 0) * 100);
  const scoreColor =
    pct >= 65
      ? 'bg-emerald-500'
      : pct >= 40
      ? 'bg-blue-500'
      : 'bg-amber-500';

  return (
    <div className="rounded-lg border border-charcoal-700/90 bg-charcoal-850 overflow-hidden transition-colors hover:border-charcoal-700">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full items-start gap-2 p-2.5 text-left"
      >
        <div className="mt-0.5 text-zinc-500 shrink-0">
          {expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-medium text-zinc-100">
              {source.document_name}
            </span>
            <span
              className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase ${getFileBadgeColor(
                source.file_type
              )}`}
            >
              {source.file_type}
            </span>
          </div>

          <div className="mt-1.5 flex items-center gap-2">
            <span className="text-[10.5px] font-mono text-zinc-400">
              Chunk #{source.chunk_index}
            </span>
            <div className="flex-1 h-1 rounded-full bg-charcoal-750 overflow-hidden">
              <div
                className={`h-full rounded-full ${scoreColor} transition-all`}
                style={{ width: `${Math.max(4, Math.min(100, pct))}%` }}
              />
            </div>
            <span className="text-[10.5px] font-mono font-medium text-zinc-300 tabular-nums">
              {(source.score || 0).toFixed(2)}
            </span>
          </div>
        </div>
      </button>

      {expanded && (
        <div className="border-t border-charcoal-750 bg-charcoal-950/60 px-3 py-2.5">
          <pre className="whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-zinc-300 max-h-56 overflow-y-auto">
            {source.content}
          </pre>
          {source.metadata && (
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 border-t border-charcoal-750/70 pt-2 text-[10px] text-zinc-500">
              {source.metadata.page_count && <span>Pages: {source.metadata.page_count}</span>}
              {source.metadata.line_count && <span>Lines: {source.metadata.line_count}</span>}
              <span>Chars: {source.content?.length || 0}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function SourcesPanel({
  sources,
  collapsed,
  onToggleCollapse,
  activeSettings,
  hasContext,
}) {
  if (collapsed) return null;

  return (
    <aside className="hidden md:flex h-full w-80 shrink-0 flex-col border-l border-charcoal-750 bg-charcoal-900">
      <div className="flex items-center justify-between px-4 py-3.5 border-b border-charcoal-750/80">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-indigo-400" />
          <h2 className="text-sm font-semibold text-zinc-100">Retrieved Sources</h2>
          {sources.length > 0 && (
            <span className="rounded-md bg-indigo-500/15 border border-indigo-500/25 px-1.5 py-0.5 text-[10.5px] font-medium text-indigo-300 tabular-nums">
              {sources.length}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onToggleCollapse}
          className="rounded p-1 text-zinc-400 hover:bg-charcoal-800 hover:text-zinc-200 transition-colors"
          title="Collapse sources panel"
          aria-label="Collapse sources panel"
        >
          <PanelRightClose className="h-4 w-4" />
        </button>
      </div>

      {/* Retrieval parameters strip */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-charcoal-750/60 bg-charcoal-950/40 text-[11px] text-zinc-400">
        <span>
          Top-K: <strong className="text-zinc-200 font-mono">{activeSettings?.topK ?? 5}</strong>
        </span>
        <span>
          Min score:{' '}
          <strong className="text-zinc-200 font-mono">
            {(activeSettings?.threshold ?? 0.10).toFixed(2)}
          </strong>
        </span>
        <span className="inline-flex items-center gap-1">
          <Database className="h-3 w-3 text-zinc-500" />
          FAISS
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {sources.length === 0 ? (
          <div className="mt-12 px-4 text-center">
            <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-charcoal-700 bg-charcoal-850 text-zinc-500">
              <FileCode2 className="h-5 w-5" />
            </div>
            <p className="text-xs font-medium text-zinc-300">
              {hasContext === false ? 'No matching chunks found' : 'No sources selected yet'}
            </p>
            <p className="mt-1 text-[11.5px] leading-relaxed text-zinc-500">
              {hasContext === false
                ? 'Try lowering the similarity threshold in Settings or upload documentation covering this topic.'
                : 'Ask a question or click any assistant message to inspect the exact retrieved chunks and cosine similarity scores.'}
            </p>
          </div>
        ) : (
          sources.map((src, idx) => (
            <SourceCard key={`${src.chunk_id}-${idx}`} source={src} index={idx} />
          ))
        )}
      </div>
    </aside>
  );
}
