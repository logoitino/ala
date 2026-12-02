/**
 * Shared in-app unread count for the Activity dock badge.
 * Inbox mutations and badge fetches publish here so separate hook instances stay aligned
 * without inventing live-score or quiz counts as notifications.
 */
type Listener = (ownerId: string, count: number | null) => void;

const counts = new Map<string, number>();
const listeners = new Set<Listener>();

/** @purpose Latest confirmed unread for one account; null means never published this session. */
export function peekNotificationUnreadCount(ownerId: string): number | null {
  if (!ownerId || !counts.has(ownerId)) return null;
  return counts.get(ownerId) ?? null;
}

/**
 * @purpose Record a server unread count for the dock and every Activity inbox instance.
 * @param ownerId Auth user id that owns the inbox page.
 * @param count Non-negative unread from the notification RPC.
 */
export function publishNotificationUnreadCount(ownerId: string, count: number): void {
  if (!ownerId || !Number.isSafeInteger(count) || count < 0) return;
  counts.set(ownerId, count);
  for (const listener of listeners) {
    try { listener(ownerId, count); } catch { /* Observers own recovery; the publish remains. */ }
  }
}

/** @purpose Drop a departed account so a later session cannot show their badge. */
export function clearNotificationUnreadCount(ownerId: string): void {
  if (!ownerId) return;
  counts.delete(ownerId);
  for (const listener of listeners) {
    try { listener(ownerId, null); } catch { /* Observers own recovery. */ }
  }
}

/** @purpose Badge and tests subscribe without owning the inbox page. */
export function subscribeNotificationUnreadCount(listener: Listener): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Test-only: empty the session map between cases. */
export function resetNotificationUnreadCountsForTests(): void {
  counts.clear();
}
