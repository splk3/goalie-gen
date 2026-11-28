import type { PendingAuthAction } from "../types/supabase";

const RETURN_TO_STORAGE_KEY = "goalie_gen_auth_return_to";
const PENDING_ACTION_STORAGE_KEY = "goalie_gen_pending_auth_action";
const PENDING_ACTION_TTL_MS = 30 * 60 * 1000;

interface StoredPendingAuthAction {
  action: PendingAuthAction;
  createdAt: number;
}

/**
 * Validates that a redirect target is a safe internal relative path beginning with a single `/`.
 */
export function sanitizeReturnTo(raw: string | null | undefined, fallback = "/"): string {
  if (!raw || typeof raw !== "string") {
    return fallback;
  }

  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return fallback;
  }

  // Reject backslashes and ASCII control characters
  for (let i = 0; i < trimmed.length; i++) {
    const code = trimmed.charCodeAt(i);
    if (code <= 31 || code === 127 || trimmed[i] === "\\") {
      return fallback;
    }
  }

  try {
    const parsed = new URL(trimmed, "https://goaliegen.invalid");
    if (parsed.origin !== "https://goaliegen.invalid") {
      return fallback;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

export function saveReturnToPath(path: string): void {
  if (typeof window === "undefined") {
    return;
  }
  const safePath = sanitizeReturnTo(path);
  try {
    window.sessionStorage.setItem(RETURN_TO_STORAGE_KEY, safePath);
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function peekReturnToPath(): string | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const stored = window.sessionStorage.getItem(RETURN_TO_STORAGE_KEY);
    return stored ? sanitizeReturnTo(stored) : null;
  } catch {
    return null;
  }
}

export function consumeReturnToPath(): string | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const stored = window.sessionStorage.getItem(RETURN_TO_STORAGE_KEY);
    window.sessionStorage.removeItem(RETURN_TO_STORAGE_KEY);
    return stored ? sanitizeReturnTo(stored) : null;
  } catch {
    return null;
  }
}

export function savePendingAuthAction(action: PendingAuthAction): void {
  if (typeof window === "undefined") {
    return;
  }
  const payload: StoredPendingAuthAction = {
    action,
    createdAt: Date.now(),
  };
  try {
    window.sessionStorage.setItem(PENDING_ACTION_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function consumePendingAuthAction(): PendingAuthAction | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const raw = window.sessionStorage.getItem(PENDING_ACTION_STORAGE_KEY);
    window.sessionStorage.removeItem(PENDING_ACTION_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<StoredPendingAuthAction>;
    if (
      !parsed ||
      typeof parsed.createdAt !== "number" ||
      Date.now() - parsed.createdAt > PENDING_ACTION_TTL_MS ||
      !parsed.action ||
      typeof parsed.action.slug !== "string" ||
      !parsed.action.slug
    ) {
      return null;
    }
    if (parsed.action.type === "favorite_drill") {
      return parsed.action;
    }
    if (
      parsed.action.type === "rate_drill" &&
      typeof parsed.action.rating === "number" &&
      Number.isInteger(parsed.action.rating) &&
      parsed.action.rating >= 1 &&
      parsed.action.rating <= 5
    ) {
      return parsed.action;
    }
    return null;
  } catch {
    return null;
  }
}

export function clearPendingAuthState(): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.sessionStorage.removeItem(RETURN_TO_STORAGE_KEY);
    window.sessionStorage.removeItem(PENDING_ACTION_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function buildAuthCallbackUrl(returnTo?: string): string {
  const origin =
    typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : "https://goaliegen.com";
  const callbackUrl = new URL("/auth/callback", origin);
  const safeReturnTo = returnTo ? sanitizeReturnTo(returnTo) : "";
  if (safeReturnTo && safeReturnTo !== "/") {
    callbackUrl.searchParams.set("returnTo", safeReturnTo);
  }
  return callbackUrl.toString();
}
