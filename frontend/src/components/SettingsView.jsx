import React from 'react';
import { CheckCircle2, Cpu, Database, Keyboard, SlidersHorizontal, XCircle } from 'lucide-react';

export function SettingsView({
  retrievalSettings,
  onChangeRetrievalSettings,
  kbStatus,
}) {
  return (
    <div className="flex-1 overflow-y-auto bg-charcoal-950 p-5 sm:p-8">
      <div className="mx-auto max-w-3xl space-y-6 animate-fade-in">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">Settings</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Configure RAG retrieval parameters and inspect backend system diagnostics.
          </p>
        </div>

        {/* Retrieval Controls */}
        <section className="rounded-xl border border-charcoal-750 bg-charcoal-900 p-5 space-y-5">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-indigo-400" />
            <h2 className="text-sm font-semibold text-zinc-100">RAG Retrieval Parameters</h2>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="topk-slider" className="text-xs font-medium text-zinc-300">
                Top-K Chunks Retrieved
              </label>
              <span className="rounded bg-charcoal-800 px-2 py-0.5 font-mono text-xs text-indigo-300">
                {retrievalSettings.topK}
              </span>
            </div>
            <input
              id="topk-slider"
              type="range"
              min={1}
              max={15}
              step={1}
              value={retrievalSettings.topK}
              onChange={(e) =>
                onChangeRetrievalSettings({
                  ...retrievalSettings,
                  topK: Number(e.target.value),
                })
              }
              className="w-full accent-indigo-500"
            />
            <p className="mt-1 text-[11.5px] text-zinc-500">
              Maximum number of document chunks passed into the Groq LLM context window per query.
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="threshold-slider" className="text-xs font-medium text-zinc-300">
                Similarity Threshold
              </label>
              <span className="rounded bg-charcoal-800 px-2 py-0.5 font-mono text-xs text-indigo-300">
                {retrievalSettings.threshold.toFixed(2)}
              </span>
            </div>
            <input
              id="threshold-slider"
              type="range"
              min={0}
              max={0.95}
              step={0.05}
              value={retrievalSettings.threshold}
              onChange={(e) =>
                onChangeRetrievalSettings({
                  ...retrievalSettings,
                  threshold: Number(e.target.value),
                })
              }
              className="w-full accent-indigo-500"
            />
            <p className="mt-1 text-[11.5px] text-zinc-500">
              Minimum cosine similarity score required for a chunk to be cited as relevant context.
              Raise for stricter precision; lower for broader recall.
            </p>
          </div>
        </section>

        {/* System Diagnostics */}
        <section className="rounded-xl border border-charcoal-750 bg-charcoal-900 p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-blue-400" />
            <h2 className="text-sm font-semibold text-zinc-100">System Diagnostics</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="rounded-lg border border-charcoal-750/80 bg-charcoal-950/60 p-3">
              <span className="text-zinc-500">Groq API Status</span>
              <div className="mt-1 flex items-center gap-1.5 font-medium text-zinc-100">
                {kbStatus?.groq_configured ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    Connected
                  </>
                ) : (
                  <>
                    <XCircle className="h-3.5 w-3.5 text-amber-400" />
                    Not configured (set backend/.env)
                  </>
                )}
              </div>
            </div>

            <div className="rounded-lg border border-charcoal-750/80 bg-charcoal-950/60 p-3">
              <span className="text-zinc-500">Groq Model</span>
              <div className="mt-1 flex items-center gap-1.5 font-mono text-zinc-200">
                <Cpu className="h-3.5 w-3.5 text-indigo-400" />
                {kbStatus?.groq_model || 'llama-3.3-70b-versatile'}
              </div>
            </div>

            <div className="rounded-lg border border-charcoal-750/80 bg-charcoal-950/60 p-3">
              <span className="text-zinc-500">Embedding Provider</span>
              <div className="mt-1 font-mono text-zinc-200 truncate">
                {kbStatus?.embedding_provider || 'Loading…'}
              </div>
            </div>

            <div className="rounded-lg border border-charcoal-750/80 bg-charcoal-950/60 p-3">
              <span className="text-zinc-500">FAISS Vectors</span>
              <div className="mt-1 font-mono text-zinc-200">
                {kbStatus?.faiss_vector_count ?? 0} vectors ({kbStatus?.embedding_dimension ?? 384}-d)
              </div>
            </div>
          </div>
        </section>

        {/* Keyboard shortcuts */}
        <section className="rounded-xl border border-charcoal-750 bg-charcoal-900 p-5">
          <div className="flex items-center gap-2 mb-3">
            <Keyboard className="h-4 w-4 text-zinc-400" />
            <h2 className="text-sm font-semibold text-zinc-100">Keyboard Shortcuts</h2>
          </div>
          <div className="space-y-2 text-xs">
            {[
              { keys: 'Enter', desc: 'Send message' },
              { keys: 'Shift + Enter', desc: 'Insert newline' },
              { keys: 'Ctrl / ⌘ + K', desc: 'Start new chat' },
              { keys: 'Ctrl / ⌘ + \\', desc: 'Toggle right sources panel' },
            ].map((item) => (
              <div
                key={item.keys}
                className="flex items-center justify-between py-1.5 border-b border-charcoal-750/60 last:border-0"
              >
                <span className="text-zinc-400">{item.desc}</span>
                <kbd className="rounded border border-charcoal-700 bg-charcoal-850 px-2 py-0.5 font-mono text-[11px] text-zinc-200">
                  {item.keys}
                </kbd>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
