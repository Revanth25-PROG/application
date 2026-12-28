export function formatBytes(bytes) {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(i === 0 ? 0 : 1))} ${sizes[i]}`;
}

export function formatRelativeTime(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatTimestamp(isoString) {
  if (!isoString) return '';
  return new Date(isoString).toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const PIPELINE_STAGES = [
  { key: 'uploaded', label: 'Uploaded' },
  { key: 'extracting', label: 'Extracting' },
  { key: 'chunking', label: 'Chunking' },
  { key: 'embedding', label: 'Embedding' },
  { key: 'indexed', label: 'Indexed' },
];

export function getStageIndex(status) {
  const idx = PIPELINE_STAGES.findIndex((s) => s.key === status);
  return idx === -1 ? -1 : idx;
}

export function getFileBadgeColor(fileType) {
  switch ((fileType || '').toLowerCase()) {
    case 'pdf':
      return 'bg-rose-500/15 text-rose-300 border-rose-500/25';
    case 'docx':
      return 'bg-blue-500/15 text-blue-300 border-blue-500/25';
    case 'md':
      return 'bg-indigo-500/15 text-indigo-300 border-indigo-500/25';
    case 'py':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25';
    case 'js':
      return 'bg-amber-500/15 text-amber-300 border-amber-500/25';
    case 'java':
      return 'bg-orange-500/15 text-orange-300 border-orange-500/25';
    default:
      return 'bg-zinc-500/15 text-zinc-300 border-zinc-500/25';
  }
}

export const ALLOWED_EXTENSIONS = ['.pdf', '.txt', '.docx', '.md', '.py', '.js', '.java'];
export const MAX_FILE_SIZE_MB = 20;
