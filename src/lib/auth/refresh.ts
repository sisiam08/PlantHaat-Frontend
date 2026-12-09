"use client";

import axios from "axios";

import { broadcastAuth } from "./broadcast";
import type { SessionEndReason } from "./broadcast-types";
import { readSessionHint } from "./session-hint";
import { readAuthState, rememberExpired } from "./session-state";
import { isDefinitiveRefreshFailure } from "./refresh-outcome";
import type { Role } from "@/lib/api/types";

export type RefreshOutcome = "refreshed" | "no-session" | "transient";

export interface RefreshAttempt {
  outcome: RefreshOutcome;
  expiresAt?: number;
}
/**
 * One shared browser refresh. Concurrent 401s await the same promise, and a
 * short cross-tab lock (Web Locks where available, localStorage otherwise)
 * stops several tabs from rotating the same refresh token at once. The backend
 * also keeps a grace window, so a rare race still resolves instead of logging
 * the user out.
 */
let inflight: Promise<RefreshAttempt> | null = null;
let noSessionUntil = 0;

export function noteSessionEnd(): { reason: SessionEndReason; role?: Role } {
  const state = readAuthState();
  const hadSession =
    state.status === "authenticated" || state.status === "expired" || readSessionHint();
  if (hadSession) {
    rememberExpired(state.role);
    return { reason: "expired", role: state.role };
  }
  return { reason: "required" };
}

const LOCK_NAME = "planthaat-auth-refresh";
const LOCK_KEY = "ph_auth_refresh_lock";
const LAST_REFRESH_KEY = "ph_auth_refresh_at";
const LOCK_TTL_MS = 8_000;
const RECENT_REFRESH_MS = 2_000;
const NO_SESSION_MS = 5_000;

function isAuthUrl(url?: string): boolean {
  return typeof url === "string" && url.startsWith("/auth/");
}

/** Any successful /auth/* response (login, refresh) restarts the retry flow. */
export function markAuthSuccess(url?: string): void {
  if (isAuthUrl(url)) {
    noSessionUntil = 0;
  }
}

export function refreshOnce(options: { notify?: boolean } = {}): Promise<boolean> {
  return refreshOnceDetailed(options).then((result) => result.outcome === "refreshed");
}

export function refreshOnceDetailed(options: { notify?: boolean } = {}): Promise<RefreshAttempt> {
  if (Date.now() < noSessionUntil) {
    if (options.notify) broadcastAuth("session:expired", noteSessionEnd());
    return Promise.resolve({ outcome: "no-session" });
  }
  if (!inflight) {
    inflight = run().finally(() => {
      inflight = null;
    });
  }
  return inflight.then((result) => {
    if (result.outcome === "no-session" && options.notify) {
      broadcastAuth("session:expired", noteSessionEnd());
    }
    return result;
  });
}

const TAB_ID = (() => {
  try {
    const existing = window.sessionStorage.getItem("ph_auth_tab");
    if (existing) return existing;
    const created = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    window.sessionStorage.setItem("ph_auth_tab", created);
    return created;
  } catch {
    return "tab";
  }
})();

function recentlyRefreshedByAnotherTab(): boolean {
  try {
    const raw = window.localStorage.getItem(LAST_REFRESH_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { tabId?: string; at?: number };
    return (
      parsed.tabId !== TAB_ID &&
      typeof parsed.at === "number" &&
      Date.now() - parsed.at < RECENT_REFRESH_MS
    );
  } catch {
    return false;
  }
}

function markRefreshed(): void {
  try {
    window.localStorage.setItem(
      LAST_REFRESH_KEY,
      JSON.stringify({ tabId: TAB_ID, at: Date.now() }),
    );
  } catch {
    // Ignore storage failures.
  }
}

interface LockRecord {
  id: string;
  at: number;
}

function tryAcquireLock(id: string): boolean {
  try {
    const raw = window.localStorage.getItem(LOCK_KEY);
    if (raw) {
      const existing = JSON.parse(raw) as LockRecord;
      if (existing && typeof existing.at === "number" && Date.now() - existing.at < LOCK_TTL_MS) {
        return false;
      }
    }
    window.localStorage.setItem(LOCK_KEY, JSON.stringify({ id, at: Date.now() }));
    return true;
  } catch {
    return true;
  }
}

function releaseLock(id: string): void {
  try {
    const raw = window.localStorage.getItem(LOCK_KEY);
    if (!raw) return;
    const existing = JSON.parse(raw) as LockRecord;
    if (existing?.id === id) {
      window.localStorage.removeItem(LOCK_KEY);
    }
  } catch {
    // Ignore storage failures.
  }
}

const delay = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

async function withRefreshLock<T>(task: () => Promise<T>): Promise<T> {
  if (typeof navigator !== "undefined" && navigator.locks?.request) {
    return navigator.locks.request(LOCK_NAME, task);
  }
  const id = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const startedAt = Date.now();
  while (Date.now() - startedAt < 4_000) {
    if (tryAcquireLock(id)) {
      try {
        return await task();
      } finally {
        releaseLock(id);
      }
    }
    await delay(100);
  }
  // The holder may be gone; the backend grace window still protects us.
  return task();
}

async function run(): Promise<RefreshAttempt> {
  return withRefreshLock(async () => {
    if (recentlyRefreshedByAnotherTab()) {
      // Another tab just refreshed the shared cookie jar.
      return { outcome: "refreshed" };
    }
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const response = await axios.post("/api/v1/auth/refresh", null, {
          timeout: 15_000,
          withCredentials: true,
        });
        noSessionUntil = 0;
        markRefreshed();
        const expiresAt = (response.data as { data?: { accessTokenExpiresAt?: number } })?.data
          ?.accessTokenExpiresAt;
        broadcastAuth("refresh", typeof expiresAt === "number" ? { expiresAt } : {});
        return {
          outcome: "refreshed",
          ...(typeof expiresAt === "number" ? { expiresAt } : {}),
        };
      } catch (error) {
        if (axios.isAxiosError(error)) {
          const status = error.response?.status;
          const body = error.response?.data as { error?: { code?: string } } | undefined;
          const code = body?.error?.code;
          if (isDefinitiveRefreshFailure(status, code)) {
            noSessionUntil = Date.now() + NO_SESSION_MS;
            noteSessionEnd();
            return { outcome: "no-session" };
          }
        }
        if (attempt < 2) {
          await delay(300 * 2 ** attempt);
          continue;
        }
      }
    }
    // Network/timeout/429/5xx or a 401 without a definitive code: keep the
    // session and retry on the next action. Never clear cookies here.
    return { outcome: "transient" };
  });
}
