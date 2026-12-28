import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  FileCode2,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { api } from '../services/api';
import {
  ALLOWED_EXTENSIONS,
  formatBytes,
  formatRelativeTime,
  getFileBadgeColor,
  getStageIndex,
  MAX_FILE_SIZE_MB,
  PIPELINE_STAGES,
} from '../utils/formatters';

function PipelineStepper({ status }) {
  if (status === 'failed') {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[11px] font-medium text-rose-300">
        <AlertCircle className="h-3 w-3" />
        Failed
      </span>
    );
  }

  const activeIdx = getStageIndex(status);
  return (
    <div className="flex flex-wrap items-center gap-1">
      {PIPELINE_STAGES.map((stage, idx) => {
        const done = idx < activeIdx || status === 'indexed';
        const current = idx === activeIdx && status !== 'indexed';
        return (
          <React.Fragment key={stage.key}>
            <span
              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                done
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : current
                  ? 'bg-blue-500/15 text-blue-300'
                  : 'bg-charcoal-800 text-zinc-500'
              }`}
            >
              {current && <Loader2 className="h-2.5 w-2.5 animate-spin" />}
              {done && stage.key === 'indexed' && <CheckCircle2 className="h-2.5 w-2.5" />}
              {stage.label}
            </span>
            {idx < PIPELINE_STAGES.length - 1 && (
              <span className="text-[10px] text-zinc-600">→</span>
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}

export function DocumentsView({
  documents,
  uploadProgress,
  isUploading,
  onUploadFiles,
  onDeleteDocument,
  onReindexDocument,
}) {
  const [dragActive, setDragActive] = useState(false);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [inspectDoc, setInspectDoc] = useState(null);
  const [inspectChunks, setInspectChunks] = useState([]);
  const [loadingChunks, setLoadingChunks] = useState(false);
  const fileInputRef = useRef(null);

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer?.files?.length) {
      onUploadFiles(e.dataTransfer.files);
    }
  };

  const openInspector = async (doc) => {
    setInspectDoc(doc);
    setLoadingChunks(true);
    try {
      const data = await api.getDocumentChunks(doc.id);
      setInspectChunks(data);
    } catch {
      setInspectChunks([]);
    } finally {
      setLoadingChunks(false);
    }
  };

  const filtered = documents.filter((doc) => {
    const matchesSearch = doc.filename.toLowerCase().includes(search.trim().toLowerCase());
    const matchesType = typeFilter === 'all' || doc.file_type === typeFilter;
    return matchesSearch && matchesType;
  });

  return (
    <div className="flex-1 overflow-y-auto bg-charcoal-950 p-5 sm:p-8">
      <div className="mx-auto max-w-5xl space-y-6 animate-fade-in">
        {/* Header */}
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
            Uploaded Documents
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Upload technical documentation or source files. Each file is extracted, chunked,
            embedded, and persisted in FAISS.
          </p>
        </div>

        {/* Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`cursor-pointer rounded-xl border-2 border-dashed p-8 text-center transition-all ${
            dragActive
              ? 'border-indigo-400 bg-indigo-500/10'
              : 'border-charcoal-700 bg-charcoal-900 hover:border-indigo-500/50 hover:bg-charcoal-850'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={ALLOWED_EXTENSIONS.join(',')}
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) {
                onUploadFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-indigo-500/25 bg-indigo-500/10 text-indigo-400">
            <Upload className="h-5 w-5" />
          </div>
          <p className="text-sm font-medium text-zinc-100">
            Drag and drop files here, or click to browse
          </p>
          <p className="mt-1 text-xs text-zinc-400">
            Supported: PDF, TXT, DOCX, MD, PY, JS, JAVA · Max {MAX_FILE_SIZE_MB} MB per file
          </p>

          {isUploading && (
            <div className="mx-auto mt-4 max-w-xs">
              <div className="flex justify-between text-[11px] text-zinc-300 mb-1">
                <span>Uploading…</span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-charcoal-750 overflow-hidden">
                <div
                  className="h-full bg-indigo-500 transition-all duration-150"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Search & Filter */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search documents by filename…"
              className="w-full rounded-lg border border-charcoal-700 bg-charcoal-900 pl-9 pr-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 outline-none focus:border-indigo-500/60"
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-lg border border-charcoal-700 bg-charcoal-900 px-3 py-2 text-sm text-zinc-200 outline-none focus:border-indigo-500/60"
          >
            <option value="all">All types</option>
            {ALLOWED_EXTENSIONS.map((ext) => {
              const val = ext.slice(1);
              return (
                <option key={val} value={val}>
                  .{val.toUpperCase()}
                </option>
              );
            })}
          </select>
        </div>

        {/* Document List */}
        <div className="rounded-xl border border-charcoal-750 bg-charcoal-900 overflow-hidden">
          {filtered.length === 0 ? (
            <div className="py-14 text-center px-4">
              <FileCode2 className="mx-auto h-8 w-8 text-zinc-600 mb-2" />
              <p className="text-sm font-medium text-zinc-300">
                {documents.length === 0 ? 'No documents uploaded yet' : 'No matching documents'}
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                {documents.length === 0
                  ? 'Upload sample files from sample_docs/ or your own codebase docs to get started.'
                  : 'Try adjusting your search or file type filter.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-charcoal-750/80">
              {filtered.map((doc) => (
                <div
                  key={doc.id}
                  className="p-4 flex flex-col gap-3 hover:bg-charcoal-850/40 transition-colors"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase ${getFileBadgeColor(
                            doc.file_type
                          )}`}
                        >
                          {doc.file_type}
                        </span>
                        <span className="truncate text-sm font-medium text-zinc-100">
                          {doc.filename}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11.5px] text-zinc-500">
                        <span>{formatBytes(doc.file_size)}</span>
                        <span>{doc.chunk_count} chunks</span>
                        <span>{doc.char_count.toLocaleString()} chars</span>
                        <span>{formatRelativeTime(doc.created_at)}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {doc.status === 'indexed' && (
                        <button
                          type="button"
                          onClick={() => openInspector(doc)}
                          className="inline-flex items-center gap-1 rounded-lg border border-charcoal-700 bg-charcoal-850 px-2.5 py-1.5 text-xs text-zinc-300 hover:bg-charcoal-800 hover:text-zinc-100 transition-colors"
                          title="Inspect chunks"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Chunks</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onReindexDocument(doc.id)}
                        className="rounded-lg border border-charcoal-700 bg-charcoal-850 p-1.5 text-zinc-400 hover:bg-charcoal-800 hover:text-zinc-100 transition-colors"
                        title="Re-index document"
                        aria-label="Re-index document"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteDocument(doc)}
                        className="rounded-lg border border-charcoal-700 bg-charcoal-850 p-1.5 text-zinc-400 hover:border-rose-500/40 hover:bg-rose-500/15 hover:text-rose-400 transition-colors"
                        title="Delete document"
                        aria-label="Delete document"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <PipelineStepper status={doc.status} />

                  {doc.error_message && (
                    <div className="rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                      {doc.error_message}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Chunk Inspector Modal */}
      {inspectDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
          onClick={() => setInspectDoc(null)}
        >
          <div
            className="flex max-h-[82vh] w-full max-w-3xl flex-col rounded-xl border border-charcoal-700 bg-charcoal-900 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-charcoal-750 px-5 py-3.5">
              <div className="min-w-0">
                <h3 className="truncate text-sm font-semibold text-zinc-100">
                  {inspectDoc.filename}
                </h3>
                <p className="text-[11px] text-zinc-400">
                  {inspectChunks.length} indexed chunks stored in FAISS
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectDoc(null)}
                className="rounded p-1 text-zinc-400 hover:bg-charcoal-800 hover:text-zinc-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {loadingChunks ? (
                <div className="flex items-center justify-center py-12 text-zinc-400 text-sm gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading chunks…
                </div>
              ) : (
                inspectChunks.map((chunk) => (
                  <div
                    key={chunk.id}
                    className="rounded-lg border border-charcoal-750 bg-charcoal-950 p-3"
                  >
                    <div className="mb-1.5 flex items-center justify-between text-[11px] text-zinc-400 font-mono">
                      <span>Chunk #{chunk.chunk_index}</span>
                      <span>{chunk.char_count} chars</span>
                    </div>
                    <pre className="whitespace-pre-wrap break-words font-mono text-[11.5px] leading-relaxed text-zinc-300">
                      {chunk.content}
                    </pre>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
