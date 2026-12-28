import React, { useState } from 'react';
import {
  BookOpen,
  Check,
  Code2,
  FileText,
  LayoutDashboard,
  MessageSquarePlus,
  MessageSquare,
  Pencil,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import { formatRelativeTime } from '../utils/formatters';

export function Sidebar({
  activeView,
  onSelectView,
  conversations,
  activeConversationId,
  onNewChat,
  onSelectConversation,
  onRenameConversation,
  onDeleteConversation,
  documentCount,
  mobileOpen,
  onCloseMobile,
}) {
  const [editingId, setEditingId] = useState(null);
  const [editTitle, setEditTitle] = useState('');

  const startRename = (e, conv) => {
    e.stopPropagation();
    setEditingId(conv.id);
    setEditTitle(conv.title);
  };

  const submitRename = async (id) => {
    const trimmed = editTitle.trim();
    if (trimmed) {
      await onRenameConversation(id, trimmed);
    }
    setEditingId(null);
  };

  const navItems = [
    { id: 'dashboard', label: 'Knowledge Base', icon: LayoutDashboard },
    {
      id: 'documents',
      label: 'Uploaded Docs',
      icon: FileText,
      badge: documentCount > 0 ? documentCount : null,
    },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const handleNav = (id) => {
    onSelectView(id);
    onCloseMobile?.();
  };

  const content = (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-charcoal-750 bg-charcoal-900 select-none">
      {/* Brand header */}
      <div className="flex items-center justify-between px-4 py-3.5 border-b border-charcoal-750/80">
        <button
          type="button"
          onClick={() => handleNav('dashboard')}
          className="flex items-center gap-2.5 text-left group"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600/90 text-white shadow-sm shadow-indigo-500/20 group-hover:bg-indigo-500 transition-colors">
            <Code2 className="h-4.5 w-4.5" />
          </div>
          <div>
            <div className="text-sm font-semibold tracking-tight text-zinc-100 leading-none">
              DevDocs AI
            </div>
            <div className="mt-0.5 text-[11px] text-zinc-400">RAG Assistant</div>
          </div>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden rounded p-1 text-zinc-400 hover:bg-charcoal-800 hover:text-zinc-200"
          aria-label="Close sidebar"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Primary action */}
      <div className="p-3">
        <button
          type="button"
          id="new-chat-btn"
          onClick={() => {
            onNewChat();
            onCloseMobile?.();
          }}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-500 active:scale-[0.99] transition-all shadow-sm shadow-indigo-950"
        >
          <MessageSquarePlus className="h-4 w-4" />
          <span>New Chat</span>
        </button>
      </div>

      {/* Navigation links */}
      <nav className="px-2 space-y-0.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-sm transition-colors ${
                active
                  ? 'bg-charcoal-800 text-zinc-100 font-medium'
                  : 'text-zinc-400 hover:bg-charcoal-850 hover:text-zinc-200'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className={`h-4 w-4 ${active ? 'text-indigo-400' : 'text-zinc-400'}`} />
                {item.label}
              </span>
              {item.badge !== null && item.badge !== undefined && (
                <span className="rounded-md bg-charcoal-750 px-1.5 py-0.5 text-[11px] font-medium text-zinc-300 tabular-nums">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Divider */}
      <div className="mx-3 my-3 border-t border-charcoal-750/80" />

      {/* Chat History */}
      <div className="px-3 mb-1.5 flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
          Chat History
        </span>
        <span className="text-[11px] text-zinc-500 tabular-nums">{conversations.length}</span>
      </div>

      <div className="flex-1 overflow-y-auto px-2 pb-3 space-y-0.5">
        {conversations.length === 0 ? (
          <div className="px-2.5 py-6 text-center">
            <BookOpen className="mx-auto h-5 w-5 text-zinc-600 mb-1.5" />
            <p className="text-xs text-zinc-500">No conversations yet.</p>
            <p className="text-[11px] text-zinc-600 mt-0.5">Ask a question to start.</p>
          </div>
        ) : (
          conversations.map((conv) => {
            const isActive = activeView === 'chat' && activeConversationId === conv.id;
            const isEditing = editingId === conv.id;

            return (
              <div
                key={conv.id}
                onClick={() => {
                  if (!isEditing) {
                    onSelectConversation(conv.id);
                    onCloseMobile?.();
                  }
                }}
                className={`group flex items-center gap-2 rounded-lg px-2.5 py-2 text-left transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-charcoal-800 text-zinc-100'
                    : 'text-zinc-400 hover:bg-charcoal-850 hover:text-zinc-200'
                }`}
              >
                <MessageSquare
                  className={`h-3.5 w-3.5 shrink-0 ${
                    isActive ? 'text-indigo-400' : 'text-zinc-500'
                  }`}
                />

                {isEditing ? (
                  <div
                    className="flex flex-1 items-center gap-1 min-w-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      autoFocus
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') submitRename(conv.id);
                        if (e.key === 'Escape') setEditingId(null);
                      }}
                      className="w-full min-w-0 rounded border border-indigo-500/60 bg-charcoal-950 px-1.5 py-0.5 text-xs text-zinc-100 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => submitRename(conv.id)}
                      className="p-0.5 text-emerald-400 hover:text-emerald-300"
                      aria-label="Save title"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] leading-tight">{conv.title}</div>
                      <div className="text-[10.5px] text-zinc-500 mt-0.5">
                        {formatRelativeTime(conv.updated_at)}
                      </div>
                    </div>
                    <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => startRename(e, conv)}
                        className="rounded p-1 text-zinc-500 hover:bg-charcoal-750 hover:text-zinc-200 transition-colors"
                        title="Rename"
                        aria-label="Rename conversation"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteConversation(conv);
                        }}
                        className="rounded p-1 text-zinc-500 hover:bg-rose-500/15 hover:text-rose-400 transition-colors"
                        title="Delete"
                        aria-label="Delete conversation"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* User profile footer */}
      <div className="border-t border-charcoal-750/80 p-3">
        <div className="flex items-center gap-2.5 rounded-lg px-2 py-1.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-charcoal-750 border border-charcoal-700 text-xs font-semibold text-indigo-300">
            DV
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-medium text-zinc-200">Developer Workspace</div>
            <div className="truncate text-[11px] text-zinc-500">Local RAG · FAISS + SQLite</div>
          </div>
        </div>
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden lg:flex h-full">{content}</div>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-xs" onClick={onCloseMobile} />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  );
}
