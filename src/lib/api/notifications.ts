import { apiRequest } from "./client";
import type { RefractNotification } from "@/lib/notifications";

export interface NotificationCount {
  unreadCount: number;
}

export function fetchNotifications(signal?: AbortSignal): Promise<RefractNotification[]> {
  return apiRequest<RefractNotification[] | { notifications?: RefractNotification[]; items?: RefractNotification[] }>("/notifications", {
    signal,
  }).then((response) => Array.isArray(response) ? response : response.notifications ?? response.items ?? []);
}

export function fetchNotificationHistory(signal?: AbortSignal): Promise<RefractNotification[]> {
  return fetchNotifications(signal);
}

export function fetchUnreadNotificationCount(signal?: AbortSignal): Promise<number> {
  return apiRequest<number | NotificationCount | { count: number; unread?: number }>("/notifications/unread-count", {
    signal,
  }).then((response) => {
    if (typeof response === "number") return response;
    if ("unreadCount" in response) return response.unreadCount;
    if ("count" in response) return response.count;
    return response.unread ?? 0;
  });
}

export function getUnreadNotificationCount(signal?: AbortSignal): Promise<number> {
  return fetchUnreadNotificationCount(signal);
}

export function markNotificationRead(id: string): Promise<void> {
  return apiRequest(`/notifications/${encodeURIComponent(id)}/read`, { method: "POST" });
}
