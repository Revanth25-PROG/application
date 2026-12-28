import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  FileUp,
  Filter,
  Loader2,
  Paperclip,
  PanelRightOpen,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { MarkdownRenderer } from './MarkdownRenderer';
import { formatTimestamp } from '../utils/formatters';

const SUGGESTED_PROMPTS = [
  'Summarize the FastAPI architecture and error handling conventions.',
  'How does the RAG ingestion pipeline process and index documents?',
  'Explain how password hashing and verification work in auth_service.py.',
  'What retry strategy does DevDocsClient use for HTTP 5xx errors?',
];

export function ChatView({
  messages,
  streamingText,
  isStreaming,
  chatError,
  onSendMessage,
  onStopStreaming,
  onRegenerate,
  onRetry,
  onClearChat,
  onAttachFiles,
  onSelectMessageSources,
  documents,
  selectedDocIds,
  onToggleDocFilter,
  onClearDocFilter,
  sourcesCollapsed,
  onExpandSources,
  conversationTitle,
  hasActiveConversation,
}) {
  const [input, setInput] = useState('');
  const [copiedMsgId, setCopiedMsgId] = useState(null);
  const [showScopeMenu, setShowScopeMenu] = useState(false);
  const endRef = useRef(null);
  const fileInputRef = useRef(null);
  const textareaRef = useRef(null);

  const indexedDocs = documents.filter((d) => d.status === 'indexed');

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: isStreaming ? 'auto' : 'smooth' });
  }, [messages.length, streamingText, isStreaming]);

  const handleSubmit = (e) => {
    e?.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isStreaming) return;
    onSendMessage(trimmed);
    setInput('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleCopyMessage = async (msg) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedMsgId(msg.id);
      setTimeout(() => setCopiedMsgId(null), 1600);
    } catch {
      // ignore
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files?.length) {
      onAttachFiles(e.target.files);
      e.target.value = '';
    }
  };

  const lastAssistantIdx = (() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'assistant') return i;
    }
    return -1;
  })();

  return (
    <div className="flex h-full min-w-0 flex-1 flex-col bg-charcoal-950">
      {/* Top header */}
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-charcoal-750/80 bg-charcoal-900/70 px-4 sm:px-6 backdrop-blur-sm">
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-sm font-semibold text-zinc-100">
            {conversationTitle || 'New Chat'}
          </h1>
          <p className="text-[11px] text-zinc-500">
            {selectedDocIds.length > 0
              ? `Scoped to ${selectedDocIds.length} document${selectedDocIds.length > 1 ? 's' : ''}`
              : `${indexedDocs.length} indexed document${indexedDocs.length === 1 ? '' : 's'} available`}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {hasActiveConversation && messages.length > 0 && (
            <button
              type="button"
              onClick={onClearChat}
              className="flex items-center gap-1.5 rounded-lg border border-transparent px-2.5 py-1.5 text-xs text-zinc-400 hover:border-charcoal-700 hover:bg-charcoal-800 hover:text-zinc-200 transition-colors"
              title="Clear chat messages"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Clear</span>
            </button>
          )}
          {sourcesCollapsed && (
            <button
              type="button"
              onClick={onExpandSources}
              className="hidden md:flex items-center gap-1.5 rounded-lg border border-charcoal-700 bg-charcoal-850 px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:bg-charcoal-800 hover:text-zinc-100 transition-colors"
              title="Show retrieved sources"
            >
              <PanelRightOpen className="h-3.5 w-3.5 text-indigo-400" />
              <span>Sources</span>
            </button>
          )}
        </div>
      </header>

      {/* Message stream */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
        <div className="mx-auto max-w-3xl space-y-6">
          {messages.length === 0 && !isStreaming && (
            <div className="py-10 sm:py-16 text-center animate-fade-in">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-indigo-500/25 bg-indigo-500/10 text-indigo-400">
                <Sparkles className="h-6 w-6" />
              </div>
              <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-100">
                Ask your documentation anything
              </h2>
              <p className="mx-auto mt-2 max-w-lg text-sm text-zinc-400 leading-relaxed">
                DevDocs AI retrieves relevant chunks from your FAISS vector store and generates
                source-grounded answers using Groq. Upload PDFs, Markdown, DOCX, or source code to begin.
              </p>

              <div className="mx-auto mt-8 grid max-w-2xl grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
                {SUGGESTED_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => onSendMessage(prompt)}
                    className="rounded-xl border border-charcoal-750 bg-charcoal-900 p-3.5 text-xs leading-relaxed text-zinc-300 hover:border-indigo-500/40 hover:bg-charcoal-850 hover:text-zinc-100 transition-all"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg, idx) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id || idx}
                className={`animate-fade-in flex ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                {isUser ? (
                  <div className="max-w-[85%] sm:max-w-[78%] rounded-2xl rounded-tr-sm border border-indigo-500/25 bg-indigo-600/20 px-4 py-3 text-sm text-zinc-100 leading-relaxed">
                    <div className="whitespace-pre-wrap break-words">{msg.content}</div>
                    <div className="mt-1.5 text-right text-[10.5px] text-indigo-200/60">
                      {formatTimestamp(msg.created_at)}
                    </div>
                  </div>
                ) : (
                  <div className="w-full max-w-[96%] rounded-xl border border-charcoal-750 bg-charcoal-900/90 px-4 py-3.5">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="flex h-5 w-5 items-center justify-center rounded-md bg-indigo-500/15 text-indigo-400">
                          <Sparkles className="h-3 w-3" />
                        </span>
                        <span className="text-xs font-semibold text-zinc-200">DevDocs AI</span>
                        {msg.has_context === false && (
                          <span className="rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                            No matching docs
                          </span>
                        )}
                      </div>
                      <span className="text-[10.5px] text-zinc-500">
                        {formatTimestamp(msg.created_at)}
                      </span>
                    </div>

                    <MarkdownRenderer content={msg.content} />

                    {/* Action bar */}
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-charcoal-750/70 pt-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {msg.sources?.length > 0 && (
                          <button
                            type="button"
                            onClick={() => onSelectMessageSources(msg.sources, msg.has_context)}
                            className="inline-flex items-center gap-1 rounded-md border border-charcoal-700 bg-charcoal-850 px-2 py-1 text-[11px] text-zinc-300 hover:border-indigo-500/40 hover:text-indigo-200 transition-colors"
                          >
                            <FileUp className="h-3 w-3 text-indigo-400" />
                            <span>
                              {msg.sources.length} source{msg.sources.length > 1 ? 's' : ''}
                            </span>
                          </button>
                        )}
                        {msg.model_used && (
                          <span className="font-mono text-[10.5px] text-zinc-500">
                            {msg.model_used}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(msg)}
                          className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-zinc-400 hover:bg-charcoal-800 hover:text-zinc-200 transition-colors"
                          title="Copy answer"
                        >
                          {copiedMsgId === msg.id ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-400" />
                              <span className="text-emerald-400">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                        {idx === lastAssistantIdx && !isStreaming && (
                          <button
                            type="button"
                            onClick={onRegenerate}
                            className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-zinc-400 hover:bg-charcoal-800 hover:text-zinc-200 transition-colors"
                            title="Regenerate response"
                          >
                            <RefreshCw className="h-3 w-3" />
                            <span>Regenerate</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {isStreaming && (
            <div className="animate-fade-in w-full max-w-[96%] rounded-xl border border-indigo-500/25 bg-charcoal-900/90 px-4 py-3.5">
              <div className="mb-2 flex items-center gap-2">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-400" />
                <span className="text-xs font-semibold text-zinc-200">
                  {streamingText ? 'Generating answer…' : 'Searching FAISS & thinking…'}
                </span>
              </div>
              {streamingText ? (
                <MarkdownRenderer content={streamingText} />
              ) : (
                <div className="space-y-2 py-1">
                  <div className="h-3 w-3/4 rounded bg-charcoal-800 animate-pulse" />
                  <div className="h-3 w-1/2 rounded bg-charcoal-800 animate-pulse" />
                </div>
              )}
            </div>
          )}

          {chatError && (
            <div className="animate-fade-in rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-sm text-rose-200 flex items-start gap-3">
              <AlertCircle className="h-4.5 w-4.5 shrink-0 mt-0.5 text-rose-400" />
              <div className="flex-1 min-w-0">
                <p className="font-medium text-rose-100">Unable to generate response</p>
                <p className="mt-0.5 text-xs text-rose-200/90 leading-relaxed">{chatError}</p>
                <button
                  type="button"
                  onClick={onRetry}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-rose-400/30 bg-rose-500/20 px-2.5 py-1 text-xs font-medium text-rose-100 hover:bg-rose-500/30 transition-colors"
                >
                  <RefreshCw className="h-3 w-3" />
                  Retry
                </button>
              </div>
            </div>
          )}

          <div ref={endRef} />
        </div>
      </div>

      {/* Composer */}
      <div className="shrink-0 border-t border-charcoal-750/80 bg-charcoal-900/60 px-4 sm:px-6 py-3">
        <div className="mx-auto max-w-3xl">
          {/* Active document scope chips */}
          {selectedDocIds.length > 0 && (
            <div className="mb-2 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-zinc-500 mr-1">Filtering:</span>
              {selectedDocIds.map((id) => {
                const doc = documents.find((d) => d.id === id);
                if (!doc) return null;
                return (
                  <span
                    key={id}
                    className="inline-flex items-center gap-1 rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-[11px] text-indigo-200"
                  >
                    <span className="truncate max-w-[160px]">{doc.filename}</span>
                    <button
                      type="button"
                      onClick={() => onToggleDocFilter(id)}
                      className="text-indigo-300 hover:text-white"
                      aria-label={`Remove ${doc.filename} filter`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                );
              })}
              <button
                type="button"
                onClick={onClearDocFilter}
                className="text-[11px] text-zinc-400 hover:text-zinc-200 underline ml-1"
              >
                Clear all
              </button>
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="relative rounded-xl border border-charcoal-700 bg-charcoal-850 focus-within:border-indigo-500/60 transition-colors shadow-lg shadow-black/20"
          >
            <textarea
              ref={textareaRef}
              id="chat-input"
              rows={1}
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                e.target.style.height = 'auto';
                e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px`;
              }}
              onKeyDown={handleKeyDown}
              placeholder="Ask a question about your uploaded documentation…"
              className="block w-full resize-none bg-transparent px-4 pt-3 pb-2 text-sm text-zinc-100 placeholder-zinc-500 outline-none max-h-40"
            />

            <div className="flex items-center justify-between px-2.5 pb-2">
              <div className="flex items-center gap-1 relative">
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".pdf,.txt,.docx,.md,.py,.js,.java"
                  className="hidden"
                  onChange={handleFileChange}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs text-zinc-400 hover:bg-charcoal-750 hover:text-zinc-200 transition-colors"
                  title="Attach documentation files"
                >
                  <Paperclip className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Attach</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowScopeMenu((s) => !s)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs transition-colors ${
                    selectedDocIds.length > 0
                      ? 'bg-indigo-500/15 text-indigo-300'
                      : 'text-zinc-400 hover:bg-charcoal-750 hover:text-zinc-200'
                  }`}
                  title="Scope answer to specific documents"
                >
                  <Filter className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Scope</span>
                </button>

                {showScopeMenu && (
                  <div className="absolute bottom-10 left-0 z-30 w-64 rounded-xl border border-charcoal-700 bg-charcoal-850 p-2 shadow-2xl shadow-black/60">
                    <div className="mb-1.5 flex items-center justify-between px-2 py-1">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                        Scope to Docs
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowScopeMenu(false)}
                        className="text-zinc-500 hover:text-zinc-200"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="max-h-48 overflow-y-auto space-y-0.5">
                      {indexedDocs.length === 0 ? (
                        <p className="px-2 py-3 text-center text-xs text-zinc-500">
                          No indexed documents yet.
                        </p>
                      ) : (
                        indexedDocs.map((doc) => {
                          const checked = selectedDocIds.includes(doc.id);
                          return (
                            <label
                              key={doc.id}
                              className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-zinc-300 hover:bg-charcoal-750 cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => onToggleDocFilter(doc.id)}
                                className="accent-indigo-500"
                              />
                              <span className="truncate">{doc.filename}</span>
                            </label>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                <span className="hidden sm:inline text-[11px] text-zinc-500">
                  Enter to send · Shift+Enter newline
                </span>
                {isStreaming ? (
                  <button
                    type="button"
                    onClick={onStopStreaming}
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-600/90 text-white hover:bg-rose-500 transition-colors"
                    title="Stop generating"
                    aria-label="Stop generating"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    id="send-message-btn"
                    disabled={!input.trim()}
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white hover:bg-indigo-500 disabled:bg-charcoal-750 disabled:text-zinc-500 transition-colors"
                    title="Send message"
                    aria-label="Send message"
                  >
                    <Send className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
