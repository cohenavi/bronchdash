export interface QueuedTap {
  id: string;
  createdAt: string;
  label: string;
  url: string;
  method: "POST" | "PATCH" | "DELETE";
  body?: Record<string, unknown>;
}

const STORAGE_KEY = "bronchdash_offline_tap_queue_v1";

export function loadOfflineQueue(): QueuedTap[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QueuedTap[]) : [];
  } catch {
    return [];
  }
}

export function saveOfflineQueue(items: QueuedTap[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore quota errors
  }
}

export function enqueueOfflineTap(
  tap: Omit<QueuedTap, "id" | "createdAt">
): QueuedTap[] {
  const current = loadOfflineQueue();
  const next: QueuedTap[] = [
    ...current,
    {
      ...tap,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      createdAt: new Date().toISOString(),
    },
  ];
  saveOfflineQueue(next);
  return next;
}

export function clearOfflineQueue(): void {
  saveOfflineQueue([]);
}

export function isLikelyNetworkError(err: unknown): boolean {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  if (err instanceof TypeError) return true;
  if (err instanceof Error && /failed to fetch|network|load failed/i.test(err.message)) {
    return true;
  }
  return false;
}

export async function flushOfflineQueue(): Promise<{
  synced: number;
  remaining: number;
  dropped: number;
}> {
  const queue = loadOfflineQueue();
  if (queue.length === 0) return { synced: 0, remaining: 0, dropped: 0 };

  let synced = 0;
  let dropped = 0;
  const remaining: QueuedTap[] = [];

  for (let i = 0; i < queue.length; i++) {
    const item = queue[i];
    try {
      const res = await fetch(item.url, {
        method: item.method,
        headers: item.body ? { "Content-Type": "application/json" } : undefined,
        body: item.body ? JSON.stringify(item.body) : undefined,
      });
      if (res.ok) {
        synced++;
      } else if (res.status >= 400 && res.status < 500) {
        // Client/conflict error (e.g., case already progressed) — drop so queue doesn't wedge
        dropped++;
      } else {
        // Server error — stop and retry later
        remaining.push(...queue.slice(i));
        break;
      }
    } catch {
      // Still offline — keep this and subsequent taps in FIFO order
      remaining.push(...queue.slice(i));
      break;
    }
  }

  saveOfflineQueue(remaining);
  return { synced, remaining: remaining.length, dropped };
}
