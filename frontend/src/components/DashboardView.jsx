import React from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Database,
  FileText,
  Layers,
  MessageSquare,
  Upload,
  AlertTriangle,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { formatBytes, formatRelativeTime, getFileBadgeColor } from '../utils/formatters';

function StatCard({ label, value, sub, icon: Icon, accent = 'text-indigo-400' }) {
  return (
    <div className="rounded-xl border border-charcoal-750 bg-charcoal-900 p-4 transition-colors hover:border-charcoal-700">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-zinc-400">{label}</span>
        <Icon className={`h-4 w-4 ${accent}`} />
      </div>
      <div className="mt-2.5 text-2xl font-semibold tracking-tight text-zinc-100 tabular-nums">
        {value}
      </div>
      {sub && <div className="mt-1 text-[11.5px] text-zinc-500">{sub}</div>}
    </div>
  );
}

export function DashboardView({
  stats,
  loading,
  onNewChat,
  onGoToDocuments,
  onSelectConversation,
}) {
  if (loading && !stats) {
    return (
      <div className="flex-1 overflow-y-auto p-6 bg-charcoal-950">
        <div className="mx-auto max-w-5xl space-y-6">
          <div className="h-8 w-56 rounded bg-charcoal-850 animate-pulse" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-28 rounded-xl bg-charcoal-900 animate-pulse" />
            ))}
          </div>
          <div className="h-64 rounded-xl bg-charcoal-900 animate-pulse" />
        </div>
      </div>
    );
  }

  const kb = stats?.knowledge_base;
  const statusMap = {
    ready: { label: 'Ready', color: 'text-emerald-400', dot: 'bg-emerald-400', icon: CheckCircle2 },
    indexing: { label: 'Indexing', color: 'text-blue-400', dot: 'bg-blue-400', icon: Loader2 },
    degraded: { label: 'Needs attention', color: 'text-rose-400', dot: 'bg-rose-400', icon: AlertTriangle },
    empty: { label: 'Empty', color: 'text-zinc-400', dot: 'bg-zinc-500', icon: Database },
  };
  const statusInfo = statusMap[kb?.status || 'empty'] || statusMap.empty;

  return (
    <div className="flex-1 overflow-y-auto bg-charcoal-950 p-5 sm:p-8">
      <div className="mx-auto max-w-5xl space-y-6 animate-fade-in">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
              Knowledge Base Overview
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              Monitor indexed documentation, vector storage health, and recent RAG conversations.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onGoToDocuments}
              className="inline-flex items-center gap-2 rounded-lg border border-charcoal-700 bg-charcoal-850 px-3.5 py-2 text-sm font-medium text-zinc-200 hover:bg-charcoal-800 transition-colors"
            >
              <Upload className="h-4 w-4 text-zinc-400" />
              Upload Docs
            </button>
            <button
              type="button"
              onClick={onNewChat}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-500 transition-colors"
            >
              <Sparkles className="h-4 w-4" />
              Ask Assistant
            </button>
          </div>
        </div>

        {/* Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            label="Uploaded Documents"
            value={stats?.total_documents ?? 0}
            sub={`${stats?.indexed_documents ?? 0} indexed · ${stats?.failed_documents ?? 0} failed`}
            icon={FileText}
          />
          <StatCard
            label="Indexed Chunks"
            value={stats?.total_chunks ?? 0}
            sub={`${kb?.faiss_vector_count ?? 0} vectors in FAISS`}
            icon={Layers}
            accent="text-blue-400"
          />
          <StatCard
            label="Questions Asked"
            value={stats?.total_questions ?? 0}
            sub={`${stats?.total_conversations ?? 0} saved conversations`}
            icon={MessageSquare}
            accent="text-indigo-300"
          />
          <div className="rounded-xl border border-charcoal-750 bg-charcoal-900 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-400">Knowledge Base</span>
              <span className={`inline-block h-2 w-2 rounded-full ${statusInfo.dot}`} />
            </div>
            <div className={`mt-2.5 text-xl font-semibold ${statusInfo.color}`}>
              {statusInfo.label}
            </div>
            <div className="mt-1 truncate text-[11.5px] text-zinc-500">
              Groq: {kb?.groq_configured ? 'Connected' : 'API key missing'}
            </div>
          </div>
        </div>

        {/* Groq API warning banner if unconfigured */}
        {kb && !kb.groq_configured && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 shrink-0 text-amber-400 mt-0.5" />
            <div className="text-sm text-amber-100">
              <p className="font-semibold">Groq API key not configured</p>
              <p className="mt-0.5 text-xs text-amber-200/80 leading-relaxed">
                Document upload, chunking, embedding, and FAISS vector search are fully active. To
                generate LLM answers, add your <code className="font-mono text-amber-200">GROQ_API_KEY</code>{' '}
                to <code className="font-mono text-amber-200">backend/.env</code> and restart the backend.
              </p>
            </div>
          </div>
        )}

        {/* Quick Start */}
        <div className="rounded-xl border border-charcoal-750 bg-charcoal-900 p-5">
          <h2 className="text-sm font-semibold text-zinc-100">Quick Start Guide</h2>
          <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              {
                step: '01',
                title: 'Upload Documentation',
                desc: 'Drag and drop PDF, DOCX, Markdown, TXT, Python, JavaScript, or Java files in Uploaded Docs.',
              },
              {
                step: '02',
                title: 'Automatic RAG Indexing',
                desc: 'Files move through Extracting → Chunking → Embedding → Indexed into persistent FAISS storage.',
              },
              {
                step: '03',
                title: 'Ask Source-Grounded Questions',
                desc: 'Query in natural language, inspect similarity scores in the right panel, and follow citations.',
              },
            ].map((item) => (
              <div
                key={item.step}
                className="rounded-lg border border-charcoal-750/80 bg-charcoal-950/60 p-4"
              >
                <span className="font-mono text-xs font-semibold text-indigo-400">
                  {item.step}
                </span>
                <h3 className="mt-1.5 text-sm font-medium text-zinc-100">{item.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Two columns: Recent Docs & Recent Conversations */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Recently uploaded */}
          <div className="rounded-xl border border-charcoal-750 bg-charcoal-900 p-5 flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-zinc-100">Recently Uploaded Files</h2>
              <button
                type="button"
                onClick={onGoToDocuments}
                className="inline-flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300"
              >
                View all <ArrowRight className="h-3 w-3" />
              </button>
            </div>
            {(stats?.recent_documents?.length || 0) === 0 ? (
              <p className="py-8 text-center text-xs text-zinc-500">
                No documents uploaded yet. Upload files to build your knowledge base.
              </p>
            ) : (
              <div className="divide-y divide-charcoal-750/70">
                {stats.recent_documents.map((doc) => (
                  <div key={doc.id} className="flex items-center justify-between py-2.5 gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase font-medium ${getFileBadgeColor(
                            doc.file_type
                          )}`}
                        >
                          {doc.file_type}
                        </span>
                        <span className="truncate text-xs font-medium text-zinc-200">
                          {doc.filename}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-zinc-500">
                        {formatBytes(doc.file_size)} · {doc.chunk_count} chunks ·{' '}
                        {formatRelativeTime(doc.created_at)}
                      </div>
                    </div>
                    <span className="text-[11px] capitalize text-zinc-400">{doc.status}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Recent conversations */}
          <div className="rounded-xl border border-charcoal-750 bg-charcoal-900 p-5 flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-zinc-100">Recent Conversations</h2>
              <button
                type="button"
                onClick={onNewChat}
                className="inline-flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300"
              >
                New chat <ArrowRight className="h-3 w-3" />
              </button>
            </div>
            {(stats?.recent_conversations?.length || 0) === 0 ? (
              <p className="py-8 text-center text-xs text-zinc-500">
                No conversations yet. Start chatting to see history here.
              </p>
            ) : (
              <div className="divide-y divide-charcoal-750/70">
                {stats.recent_conversations.map((conv) => (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => onSelectConversation(conv.id)}
                    className="flex w-full items-center justify-between py-2.5 gap-3 text-left hover:bg-charcoal-850/60 rounded px-1.5 -mx-1.5 transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-medium text-zinc-200">
                        {conv.title}
                      </div>
                      <div className="mt-0.5 text-[11px] text-zinc-500">
                        {conv.message_count} messages · {formatRelativeTime(conv.updated_at)}
                      </div>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
