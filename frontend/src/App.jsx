import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Menu } from 'lucide-react';
import { api } from './services/api';
import { useToast } from './context/ToastContext';
import { Sidebar } from './components/Sidebar';
import { SourcesPanel } from './components/SourcesPanel';
import { ChatView } from './components/ChatView';
import { DashboardView } from './components/DashboardView';
import { DocumentsView } from './components/DocumentsView';
import { SettingsView } from './components/SettingsView';
import { ConfirmDialog } from './components/ConfirmDialog';
import { ALLOWED_EXTENSIONS, MAX_FILE_SIZE_MB } from './utils/formatters';

export default function App() {
  const toast = useToast();

  // Navigation & layout
  const [activeView, setActiveView] = useState('chat'); // dashboard | chat | documents | settings
  const [sourcesCollapsed, setSourcesCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Backend data
  const [stats, setStats] = useState(null);
  const [loadingStats, setLoadingStats] = useState(false);
  const [documents, setDocuments] = useState([]);
  const [conversations, setConversations] = useState([]);

  // Active conversation
  const [activeConversationId, setActiveConversationId] = useState(null);
  const [activeConversationTitle, setActiveConversationTitle] = useState('New Chat');
  const [messages, setMessages] = useState([]);
  const [activeSources, setActiveSources] = useState([]);
  const [activeHasContext, setActiveHasContext] = useState(null);

  // Streaming state
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [chatError, setChatError] = useState(null);
  const [lastQuery, setLastQuery] = useState('');
  const abortRef = useRef(null);

  // Upload state
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  // RAG parameters
  const [retrievalSettings, setRetrievalSettings] = useState({
    topK: 5,
    threshold: 0.10,
  });
  const [selectedDocIds, setSelectedDocIds] = useState([]);

  // Confirmation modal
  const [confirmState, setConfirmState] = useState({
    open: false,
    title: '',
    description: '',
    confirmLabel: 'Confirm',
    onConfirm: null,
  });

  const refreshDocuments = useCallback(async () => {
    try {
      const docs = await api.listDocuments();
      setDocuments(docs);
      return docs;
    } catch (err) {
      toast.error(`Failed to load documents: ${err.message}`);
      return [];
    }
  }, [toast]);

  const refreshConversations = useCallback(async () => {
    try {
      const list = await api.listConversations();
      setConversations(list);
    } catch (err) {
      toast.error(`Failed to load history: ${err.message}`);
    }
  }, [toast]);

  const refreshStats = useCallback(async () => {
    setLoadingStats(true);
    try {
      const data = await api.getDashboardStats();
      setStats(data);
    } catch {
      // silent during initial retries
    } finally {
      setLoadingStats(false);
    }
  }, []);

  useEffect(() => {
    refreshDocuments();
    refreshConversations();
    refreshStats();
  }, [refreshDocuments, refreshConversations, refreshStats]);

  // Poll documents while any are still processing through the pipeline
  useEffect(() => {
    const hasProcessing = documents.some((d) =>
      ['uploaded', 'extracting', 'chunking', 'embedding'].includes(d.status)
    );
    if (!hasProcessing) return;

    const timer = setInterval(async () => {
      const latest = await refreshDocuments();
      const stillProcessing = latest.some((d) =>
        ['uploaded', 'extracting', 'chunking', 'embedding'].includes(d.status)
      );
      if (!stillProcessing) {
        refreshStats();
      }
    }, 1200);

    return () => clearInterval(timer);
  }, [documents, refreshDocuments, refreshStats]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        handleNewChat();
      } else if (mod && e.key === '\\') {
        e.preventDefault();
        setSourcesCollapsed((c) => !c);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleNewChat = () => {
    abortRef.current?.abort();
    setIsStreaming(false);
    setStreamingText('');
    setChatError(null);
    setActiveConversationId(null);
    setActiveConversationTitle('New Chat');
    setMessages([]);
    setActiveSources([]);
    setActiveHasContext(null);
    setActiveView('chat');
  };

  const handleSelectConversation = async (id) => {
    abortRef.current?.abort();
    setIsStreaming(false);
    setStreamingText('');
    setChatError(null);
    setActiveView('chat');
    try {
      const detail = await api.getConversation(id);
      setActiveConversationId(detail.id);
      setActiveConversationTitle(detail.title);
      setMessages(detail.messages || []);
      // Show sources from the latest assistant message
      const lastAsst = [...(detail.messages || [])]
        .reverse()
        .find((m) => m.role === 'assistant');
      setActiveSources(lastAsst?.sources || []);
      setActiveHasContext(lastAsst ? lastAsst.has_context : null);
    } catch (err) {
      toast.error(`Failed to open conversation: ${err.message}`);
    }
  };

  const handleRenameConversation = async (id, title) => {
    try {
      await api.renameConversation(id, title);
      if (id === activeConversationId) setActiveConversationTitle(title);
      refreshConversations();
      toast.success('Conversation renamed.');
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleDeleteConversationRequest = (conv) => {
    setConfirmState({
      open: true,
      title: 'Delete conversation?',
      description: `This will permanently delete "${conv.title}" and all its messages from SQLite.`,
      confirmLabel: 'Delete',
      onConfirm: async () => {
        setConfirmState((s) => ({ ...s, open: false }));
        try {
          await api.deleteConversation(conv.id);
          if (conv.id === activeConversationId) {
            handleNewChat();
          }
          refreshConversations();
          refreshStats();
          toast.success('Conversation deleted.');
        } catch (err) {
          toast.error(err.message);
        }
      },
    });
  };

  const handleClearChatRequest = () => {
    if (!activeConversationId) return;
    setConfirmState({
      open: true,
      title: 'Clear all messages?',
      description: 'Remove every message in this conversation while keeping the thread itself.',
      confirmLabel: 'Clear Chat',
      onConfirm: async () => {
        setConfirmState((s) => ({ ...s, open: false }));
        try {
          await api.clearConversation(activeConversationId);
          setMessages([]);
          setActiveSources([]);
          setActiveHasContext(null);
          setChatError(null);
          refreshConversations();
          refreshStats();
          toast.success('Chat cleared.');
        } catch (err) {
          toast.error(err.message);
        }
      },
    });
  };

  const runChatStream = async (queryText, { regenerate = false } = {}) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setChatError(null);
    setStreamingText('');
    setIsStreaming(true);
    setLastQuery(queryText);

    try {
      await api.streamChat(
        {
          query: queryText,
          conversation_id: activeConversationId,
          document_ids: selectedDocIds.length > 0 ? selectedDocIds : null,
          top_k: retrievalSettings.topK,
          similarity_threshold: retrievalSettings.threshold,
          regenerate,
        },
        {
          onMeta: (meta) => {
            setActiveConversationId(meta.conversation_id);
            setActiveConversationTitle(meta.conversation_title || 'Chat');
            setActiveSources(meta.sources || []);
            setActiveHasContext(meta.has_context);
            if (meta.user_message) {
              setMessages((prev) => [...prev, meta.user_message]);
            }
          },
          onToken: (token) => {
            setStreamingText((prev) => prev + token);
          },
          onDone: (data) => {
            if (data.assistant_message) {
              setMessages((prev) => [...prev, data.assistant_message]);
              setActiveSources(data.assistant_message.sources || []);
              setActiveHasContext(data.assistant_message.has_context);
            }
            setStreamingText('');
            setIsStreaming(false);
            refreshConversations();
            refreshStats();
          },
          onError: (errMsg) => {
            setChatError(errMsg);
            setStreamingText('');
            setIsStreaming(false);
            refreshConversations();
          },
        },
        controller.signal
      );
    } catch (err) {
      if (err.name === 'AbortError') {
        setIsStreaming(false);
        setStreamingText('');
        return;
      }
      setChatError(err.message || 'Failed to reach backend server.');
      setIsStreaming(false);
      setStreamingText('');
    }
  };

  const handleSendMessage = (query) => {
    setActiveView('chat');
    runChatStream(query, { regenerate: false });
  };

  const handleRegenerate = () => {
    const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user');
    const query = lastUserMsg?.content || lastQuery;
    if (!query) return;
    runChatStream(query, { regenerate: true });
  };

  const handleRetry = () => {
    if (!lastQuery) return;
    runChatStream(lastQuery, { regenerate: true });
  };

  const handleStopStreaming = () => {
    abortRef.current?.abort();
    setIsStreaming(false);
    setStreamingText('');
  };

  const handleUploadFiles = async (fileList) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const valid = [];
    for (const file of files) {
      const ext = '.' + file.name.split('.').pop().toLowerCase();
      if (!ALLOWED_EXTENSIONS.includes(ext)) {
        toast.error(`Skipped "${file.name}": unsupported extension (${ext}).`);
        continue;
      }
      if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
        toast.error(`Skipped "${file.name}": exceeds ${MAX_FILE_SIZE_MB} MB limit.`);
        continue;
      }
      valid.push(file);
    }
    if (valid.length === 0) return;

    setIsUploading(true);
    setUploadProgress(0);
    try {
      const res = await api.uploadDocuments(valid, (pct) => setUploadProgress(pct));
      if (res.documents?.length > 0) {
        toast.success(
          `Uploaded ${res.documents.length} file${res.documents.length > 1 ? 's' : ''}. Indexing started.`
        );
      }
      if (res.errors?.length > 0) {
        res.errors.forEach((e) => toast.error(`${e.filename}: ${e.error}`));
      }
      await refreshDocuments();
      refreshStats();
    } catch (err) {
      toast.error(`Upload failed: ${err.message}`);
    } finally {
      setIsUploading(false);
      setUploadProgress(0);
    }
  };

  const handleDeleteDocumentRequest = (doc) => {
    setConfirmState({
      open: true,
      title: 'Delete document?',
      description: `This removes "${doc.filename}", its database chunks, and all corresponding vectors from the FAISS index.`,
      confirmLabel: 'Delete',
      onConfirm: async () => {
        setConfirmState((s) => ({ ...s, open: false }));
        try {
          await api.deleteDocument(doc.id);
          setSelectedDocIds((prev) => prev.filter((id) => id !== doc.id));
          await refreshDocuments();
          refreshStats();
          toast.success(`Deleted "${doc.filename}".`);
        } catch (err) {
          toast.error(err.message);
        }
      },
    });
  };

  const handleReindexDocument = async (docId) => {
    try {
      await api.reindexDocument(docId);
      await refreshDocuments();
      toast.info('Re-indexing started.');
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleToggleDocFilter = (docId) => {
    setSelectedDocIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-charcoal-950 text-zinc-100">
      {/* Left Sidebar */}
      <Sidebar
        activeView={activeView}
        onSelectView={(v) => {
          setActiveView(v);
          if (v === 'dashboard') refreshStats();
        }}
        conversations={conversations}
        activeConversationId={activeConversationId}
        onNewChat={handleNewChat}
        onSelectConversation={handleSelectConversation}
        onRenameConversation={handleRenameConversation}
        onDeleteConversation={handleDeleteConversationRequest}
        documentCount={documents.length}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Mobile top bar */}
        <div className="flex lg:hidden items-center justify-between border-b border-charcoal-750 bg-charcoal-900 px-3 py-2.5">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="rounded-lg p-1.5 text-zinc-300 hover:bg-charcoal-800"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-sm font-semibold text-zinc-100">DevDocs AI</span>
          <div className="w-8" />
        </div>

        <div className="flex min-h-0 flex-1 overflow-hidden">
          {activeView === 'chat' && (
            <>
              <ChatView
                messages={messages}
                streamingText={streamingText}
                isStreaming={isStreaming}
                chatError={chatError}
                onSendMessage={handleSendMessage}
                onStopStreaming={handleStopStreaming}
                onRegenerate={handleRegenerate}
                onRetry={handleRetry}
                onClearChat={handleClearChatRequest}
                onAttachFiles={handleUploadFiles}
                onSelectMessageSources={(srcs, hasCtx) => {
                  setActiveSources(srcs || []);
                  setActiveHasContext(hasCtx);
                  setSourcesCollapsed(false);
                }}
                documents={documents}
                selectedDocIds={selectedDocIds}
                onToggleDocFilter={handleToggleDocFilter}
                onClearDocFilter={() => setSelectedDocIds([])}
                sourcesCollapsed={sourcesCollapsed}
                onExpandSources={() => setSourcesCollapsed(false)}
                conversationTitle={activeConversationTitle}
                hasActiveConversation={Boolean(activeConversationId)}
              />
              <SourcesPanel
                sources={activeSources}
                collapsed={sourcesCollapsed}
                onToggleCollapse={() => setSourcesCollapsed(true)}
                activeSettings={retrievalSettings}
                hasContext={activeHasContext}
              />
            </>
          )}

          {activeView === 'dashboard' && (
            <DashboardView
              stats={stats}
              loading={loadingStats}
              onNewChat={handleNewChat}
              onGoToDocuments={() => setActiveView('documents')}
              onSelectConversation={handleSelectConversation}
            />
          )}

          {activeView === 'documents' && (
            <DocumentsView
              documents={documents}
              uploadProgress={uploadProgress}
              isUploading={isUploading}
              onUploadFiles={handleUploadFiles}
              onDeleteDocument={handleDeleteDocumentRequest}
              onReindexDocument={handleReindexDocument}
            />
          )}

          {activeView === 'settings' && (
            <SettingsView
              retrievalSettings={retrievalSettings}
              onChangeRetrievalSettings={setRetrievalSettings}
              kbStatus={stats?.knowledge_base}
            />
          )}
        </div>
      </div>

      {/* Confirmation dialog */}
      <ConfirmDialog
        open={confirmState.open}
        title={confirmState.title}
        description={confirmState.description}
        confirmLabel={confirmState.confirmLabel}
        onConfirm={confirmState.onConfirm}
        onCancel={() => setConfirmState((s) => ({ ...s, open: false }))}
      />
    </div>
  );
}
