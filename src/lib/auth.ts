export const ALLOWED_GOOGLE_DOMAIN = 'vitstudent.ac.in';
export const AUTH_SESSION_STORAGE_KEY = 'anime_realm_auth_session_v1';
export const IS_DEV_MODE = process.env.NODE_ENV === 'development';

export type AuthMode = 'gated' | 'authenticated' | 'explore';

export interface AuthUser {
  idToken: string;
  email: string;
  name: string;
  picture?: string;
  hd?: string;
  sub: string;
  exp: number; // Unix timestamp in seconds
  isDevOverride?: boolean;
}

export function createDevOverrideUser(): AuthUser {
  return {
    idToken: 'dev-override-token',
    email: 'dev.preview@vitstudent.ac.in',
    name: 'Dev Preview 24DEV0000',
    hd: ALLOWED_GOOGLE_DOMAIN,
    sub: 'dev-override',
    exp: Math.floor(Date.now() / 1000) + 86400 * 365,
    isDevOverride: true,
  };
}

interface RawGoogleJwtPayload {
  sub?: string;
  email?: string;
  email_verified?: boolean | string;
  name?: string;
  picture?: string;
  hd?: string;
  exp?: number;
  aud?: string;
}

export type CredentialValidationResult =
  | { ok: true; user: AuthUser }
  | { ok: false; code: 'INVALID_TOKEN' | 'UNVERIFIED_EMAIL' | 'WRONG_DOMAIN' | 'EXPIRED'; message: string };

export function getGoogleClientId(): string {
  return (process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '').trim();
}

export function decodeJwtPayload(token: string): RawGoogleJwtPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const padLength = (4 - (base64.length % 4)) % 4;
    const padded = base64 + '='.repeat(padLength);

    let jsonStr: string;
    if (typeof atob === 'function') {
      const binary = atob(padded);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      jsonStr = new TextDecoder().decode(bytes);
    } else {
      jsonStr = Buffer.from(padded, 'base64').toString('utf-8');
    }

    const parsed = JSON.parse(jsonStr);
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed as RawGoogleJwtPayload;
  } catch {
    return null;
  }
}

export function isTokenFresh(user: Pick<AuthUser, 'exp'> | null | undefined, bufferSeconds = 60): boolean {
  if (!user || typeof user.exp !== 'number') return false;
  const nowSec = Math.floor(Date.now() / 1000);
  return user.exp > nowSec + bufferSeconds;
}

export function validateVitCredential(idToken: string, nowSec = Math.floor(Date.now() / 1000)): CredentialValidationResult {
  const payload = decodeJwtPayload(idToken);
  if (!payload || !payload.email || !payload.sub || typeof payload.exp !== 'number') {
    return {
      ok: false,
      code: 'INVALID_TOKEN',
      message: 'Could not read Google sign-in credentials. Please try again.',
    };
  }

  if (payload.exp <= nowSec) {
    return {
      ok: false,
      code: 'EXPIRED',
      message: 'Your Google sign-in token expired. Please sign in again.',
    };
  }

  const emailVerified = payload.email_verified === true || payload.email_verified === 'true';
  if (!emailVerified) {
    return {
      ok: false,
      code: 'UNVERIFIED_EMAIL',
      message: 'Your Google account email is not verified.',
    };
  }

  const email = payload.email.trim().toLowerCase();
  const expectedSuffix = `@${ALLOWED_GOOGLE_DOMAIN}`;
  const domainMatchesEmail = email.endsWith(expectedSuffix);
  const hdMatches = !payload.hd || payload.hd.trim().toLowerCase() === ALLOWED_GOOGLE_DOMAIN;

  if (!domainMatchesEmail || !hdMatches) {
    return {
      ok: false,
      code: 'WRONG_DOMAIN',
      message: `Please sign in with your @${ALLOWED_GOOGLE_DOMAIN} account (received ${email}).`,
    };
  }

  return {
    ok: true,
    user: {
      idToken,
      email,
      name: (payload.name || email.split('@')[0]).trim(),
      picture: typeof payload.picture === 'string' ? payload.picture : undefined,
      hd: typeof payload.hd === 'string' ? payload.hd.trim().toLowerCase() : ALLOWED_GOOGLE_DOMAIN,
      sub: payload.sub,
      exp: payload.exp,
    },
  };
}

function toTitleCaseIfAllCaps(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  if (trimmed === trimmed.toUpperCase() && /[A-Z]/.test(trimmed)) {
    return trimmed
      .toLowerCase()
      .split(/\s+/)
      .map((w) => (w.length > 0 ? w[0].toUpperCase() + w.slice(1) : ''))
      .join(' ');
  }
  return trimmed;
}

/**
 * VIT Google Workspace display names commonly append the student's registration
 * number at the end (e.g., "TANJIRO KAMADO 24BCE1234"). Extract it cleanly when present.
 */
export function extractVitProfileDefaults(displayName: string): { fullName: string; regNumber: string } {
  const cleaned = displayName.trim();
  if (!cleaned) return { fullName: '', regNumber: '' };

  const regMatch = cleaned.match(/^(.*?)\s+(\d{2}[A-Z]{3}\d{4})$/i);
  if (regMatch) {
    return {
      fullName: toTitleCaseIfAllCaps(regMatch[1]),
      regNumber: regMatch[2].toUpperCase(),
    };
  }

  return {
    fullName: toTitleCaseIfAllCaps(cleaned),
    regNumber: '',
  };
}

export function loadStoredAuthUser(): AuthUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(AUTH_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthUser>;
    if (!parsed || typeof parsed.idToken !== 'string') return null;
    if (IS_DEV_MODE && parsed.isDevOverride === true) {
      return createDevOverrideUser();
    }
    const result = validateVitCredential(parsed.idToken);
    if (!result.ok) {
      window.localStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
      return null;
    }
    return result.user;
  } catch {
    return null;
  }
}

export function saveStoredAuthUser(user: AuthUser): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(user));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export function clearStoredAuthUser(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export interface GoogleAccountsId {
  initialize: (config: {
    client_id: string;
    callback: (response: { credential?: string }) => void;
    hd?: string;
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
    ux_mode?: 'popup' | 'redirect';
  }) => void;
  renderButton: (
    parent: HTMLElement,
    options: {
      type?: 'standard' | 'icon';
      theme?: 'outline' | 'filled_blue' | 'filled_black';
      size?: 'large' | 'medium' | 'small';
      text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
      shape?: 'rectangular' | 'pill' | 'circle' | 'square';
      logo_alignment?: 'left' | 'center';
      width?: number | string;
    }
  ) => void;
  disableAutoSelect: () => void;
  revoke?: (hint: string, done?: () => void) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleAccountsId;
      };
    };
  }
}

let gsiScriptPromise: Promise<GoogleAccountsId> | null = null;

export function loadGoogleGsiScript(): Promise<GoogleAccountsId> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Sign-In is only available in the browser.'));
  }

  if (window.google?.accounts?.id) {
    return Promise.resolve(window.google.accounts.id);
  }

  if (gsiScriptPromise) return gsiScriptPromise;

  gsiScriptPromise = new Promise<GoogleAccountsId>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-google-gsi="true"]');

    const finish = () => {
      if (window.google?.accounts?.id) {
        resolve(window.google.accounts.id);
      } else {
        gsiScriptPromise = null;
        reject(new Error('Google Sign-In SDK loaded without accounts.id.'));
      }
    };

    const fail = () => {
      gsiScriptPromise = null;
      reject(new Error('Failed to load Google Sign-In. Check your internet connection or ad blocker.'));
    };

    if (existing) {
      existing.addEventListener('load', finish, { once: true });
      existing.addEventListener('error', fail, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.dataset.googleGsi = 'true';
    script.onload = finish;
    script.onerror = fail;
    document.head.appendChild(script);
  });

  return gsiScriptPromise;
}
