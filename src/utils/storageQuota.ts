export const STORAGE_QUOTA_BUDGET_CHARS = 3_800_000;

interface QuotaTrimmableSnap {
  imageUrl: string;
}

interface QuotaTrimmablePost {
  imageUrl?: string;
  imageUrls?: string[];
}

interface QuotaTrimmableComment {
  imageUrl?: string;
}

interface QuotaTrimmableMessage {
  audioUrl?: string;
}

interface QuotaTrimmableMemory {
  imageUrl: string;
}

export interface QuotaTrimmableState {
  snaps: QuotaTrimmableSnap[];
  posts: QuotaTrimmablePost[];
  postComments: QuotaTrimmableComment[];
  messages: QuotaTrimmableMessage[];
  savedMemories?: QuotaTrimmableMemory[];
}

function isInlineDataUrl(value: string | undefined): boolean {
  return typeof value === 'string' && value.startsWith('data:');
}

/**
 * Serializes persisted club state safely within browser localStorage limits.
 * When high-res inline data URLs exceed maxChars, strips oldest inline media blobs
 * first (keeping newest photos and all metadata/text intact).
 */
export function serializeStateForStorage<T extends QuotaTrimmableState>(
  state: T,
  maxChars = STORAGE_QUOTA_BUDGET_CHARS
): string {
  const direct = JSON.stringify(state);
  if (direct.length <= maxChars) {
    return direct;
  }

  const trimmed: T = {
    ...state,
    snaps: state.snaps.map((s) => ({ ...s })),
    posts: state.posts.map((p) => ({
      ...p,
      ...(p.imageUrls ? { imageUrls: [...p.imageUrls] } : {}),
    })),
    postComments: state.postComments.map((c) => ({ ...c })),
    messages: state.messages.map((m) => ({ ...m })),
    ...(state.savedMemories
      ? { savedMemories: state.savedMemories.map((m) => ({ ...m })) }
      : {}),
  };

  // Strip oldest postComments images (comments are appended chronologically -> oldest at index 0)
  for (let i = 0; i < trimmed.postComments.length; i += 1) {
    if (isInlineDataUrl(trimmed.postComments[i].imageUrl)) {
      delete trimmed.postComments[i].imageUrl;
      const serialized = JSON.stringify(trimmed);
      if (serialized.length <= maxChars) return serialized;
    }
  }

  // Strip oldest snaps images (snaps are prepended newest-first -> oldest at end)
  for (let i = trimmed.snaps.length - 1; i >= 0; i -= 1) {
    if (isInlineDataUrl(trimmed.snaps[i].imageUrl)) {
      trimmed.snaps[i].imageUrl = '';
      const serialized = JSON.stringify(trimmed);
      if (serialized.length <= maxChars) return serialized;
    }
  }

  // Strip oldest posts images (posts are prepended newest-first -> oldest at end)
  for (let i = trimmed.posts.length - 1; i >= 0; i -= 1) {
    const p = trimmed.posts[i];
    let changed = false;
    if (isInlineDataUrl(p.imageUrl)) {
      delete p.imageUrl;
      changed = true;
    }
    if (Array.isArray(p.imageUrls) && p.imageUrls.some((u) => isInlineDataUrl(u))) {
      p.imageUrls = p.imageUrls.map((u) => (isInlineDataUrl(u) ? '' : u)).filter(Boolean);
      changed = true;
    }
    if (changed) {
      const serialized = JSON.stringify(trimmed);
      if (serialized.length <= maxChars) return serialized;
    }
  }

  // Strip oldest savedMemories inline images
  if (trimmed.savedMemories) {
    for (let i = trimmed.savedMemories.length - 1; i >= 0; i -= 1) {
      if (isInlineDataUrl(trimmed.savedMemories[i].imageUrl)) {
        trimmed.savedMemories[i].imageUrl = '';
        const serialized = JSON.stringify(trimmed);
        if (serialized.length <= maxChars) return serialized;
      }
    }
  }

  // Strip oldest chat voice blobs if still over budget
  for (let i = 0; i < trimmed.messages.length; i += 1) {
    if (isInlineDataUrl(trimmed.messages[i].audioUrl)) {
      delete trimmed.messages[i].audioUrl;
      const serialized = JSON.stringify(trimmed);
      if (serialized.length <= maxChars) return serialized;
    }
  }

  return JSON.stringify(trimmed);
}
