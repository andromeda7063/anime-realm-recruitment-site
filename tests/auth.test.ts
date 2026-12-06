import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import {
  ALLOWED_GOOGLE_DOMAIN,
  AUTH_SESSION_STORAGE_KEY,
  clearStoredAuthUser,
  decodeJwtPayload,
  extractVitProfileDefaults,
  getGoogleClientId,
  isTokenFresh,
  loadStoredAuthUser,
  saveStoredAuthUser,
  validateVitCredential,
  type AuthUser,
} from '../src/lib/auth';

function makeJwt(payload: Record<string, unknown>, header: Record<string, unknown> = { alg: 'RS256', typ: 'JWT' }): string {
  const encode = (obj: Record<string, unknown>) =>
    Buffer.from(JSON.stringify(obj), 'utf-8').toString('base64url');
  return `${encode(header)}.${encode(payload)}.fake_sig`;
}

describe('auth.ts — JWT decoding & strict @vitstudent.ac.in enforcement', () => {
  const baseNow = 1_800_000_000;
  const futureExp = baseNow + 3600;

  it('decodes UTF-8 payloads and handles base64url characters (- and _)', () => {
    const token = makeJwt({
      sub: 'sub-utf8',
      email: 'arjun.k2024@vitstudent.ac.in',
      name: 'René 鬼殺隊 Müller — 24BCE0099',
      exp: futureExp,
    });
    const decoded = decodeJwtPayload(token);
    expect(decoded).not.toBeNull();
    expect(decoded?.name).toBe('René 鬼殺隊 Müller — 24BCE0099');
    expect(decoded?.sub).toBe('sub-utf8');
  });

  it('returns null for malformed, truncated, or non-JSON JWTs', () => {
    expect(decodeJwtPayload('')).toBeNull();
    expect(decodeJwtPayload('only.two')).toBeNull();
    expect(decodeJwtPayload('a.!!!notbase64!!!.c')).toBeNull();
    expect(decodeJwtPayload(`a.${Buffer.from('not-json').toString('base64url')}.c`)).toBeNull();
    expect(decodeJwtPayload(`a.${Buffer.from('null').toString('base64url')}.c`)).toBeNull();
  });

  it('accepts valid verified @vitstudent.ac.in credentials and normalizes case', () => {
    const token = makeJwt({
      sub: '101',
      email: '  Tanjiro.Kamado2024@VITSTUDENT.AC.IN  ',
      email_verified: true,
      name: '  TANJIRO KAMADO 24BCE1234  ',
      picture: 'https://lh3.googleusercontent.com/avatar.png',
      hd: 'VITSTUDENT.AC.IN',
      exp: futureExp,
    });
    const res = validateVitCredential(token, baseNow);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.user.email).toBe(`tanjiro.kamado2024@${ALLOWED_GOOGLE_DOMAIN}`);
      expect(res.user.name).toBe('TANJIRO KAMADO 24BCE1234');
      expect(res.user.hd).toBe(ALLOWED_GOOGLE_DOMAIN);
      expect(res.user.picture).toBe('https://lh3.googleusercontent.com/avatar.png');
    }
  });

  it('accepts string "true" for email_verified and falls back to email prefix when name is omitted', () => {
    const token = makeJwt({
      sub: '102',
      email: 'zenitsu.agatsuma2024@vitstudent.ac.in',
      email_verified: 'true',
      exp: futureExp,
    });
    const res = validateVitCredential(token, baseNow);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.user.name).toBe('zenitsu.agatsuma2024');
      expect(res.user.hd).toBe(ALLOWED_GOOGLE_DOMAIN);
    }
  });

  it('strictly rejects non-VIT domains and lookalike spoofing attempts', () => {
    const badEmails = [
      'student@gmail.com',
      'faculty@vit.ac.in',
      'attacker@evilvitstudent.ac.in',
      'attacker@vitstudent.ac.in.evil.com',
      'attacker@sub.vitstudent.ac.in',
    ];

    for (const email of badEmails) {
      const token = makeJwt({
        sub: '999',
        email,
        email_verified: true,
        exp: futureExp,
      });
      const res = validateVitCredential(token, baseNow);
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.code).toBe('WRONG_DOMAIN');
      }
    }
  });

  it('rejects a token when hd claim mismatches even if email ends with vitstudent.ac.in', () => {
    const token = makeJwt({
      sub: '998',
      email: 'weird@vitstudent.ac.in',
      email_verified: true,
      hd: 'otherdomain.com',
      exp: futureExp,
    });
    const res = validateVitCredential(token, baseNow);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.code).toBe('WRONG_DOMAIN');
    }
  });

  it('rejects unverified emails (false, "false", or omitted)', () => {
    for (const flag of [false, 'false', undefined]) {
      const token = makeJwt({
        sub: '103',
        email: 'unverified@vitstudent.ac.in',
        email_verified: flag,
        exp: futureExp,
      });
      const res = validateVitCredential(token, baseNow);
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.code).toBe('UNVERIFIED_EMAIL');
      }
    }
  });

  it('enforces exact expiration boundary (exp <= nowSec is EXPIRED)', () => {
    const exactNowToken = makeJwt({
      sub: '104',
      email: 'a@vitstudent.ac.in',
      email_verified: true,
      exp: baseNow,
    });
    const expiredRes = validateVitCredential(exactNowToken, baseNow);
    expect(expiredRes.ok).toBe(false);
    if (!expiredRes.ok) expect(expiredRes.code).toBe('EXPIRED');

    const oneSecLeftToken = makeJwt({
      sub: '104',
      email: 'a@vitstudent.ac.in',
      email_verified: true,
      exp: baseNow + 1,
    });
    expect(validateVitCredential(oneSecLeftToken, baseNow).ok).toBe(true);
  });

  it('rejects tokens missing required claims (sub, email, or exp)', () => {
    expect(validateVitCredential(makeJwt({ email: 'a@vitstudent.ac.in', exp: futureExp }), baseNow).ok).toBe(false);
    expect(validateVitCredential(makeJwt({ sub: '1', exp: futureExp }), baseNow).ok).toBe(false);
    expect(validateVitCredential(makeJwt({ sub: '1', email: 'a@vitstudent.ac.in' }), baseNow).ok).toBe(false);
  });

  it('checks token freshness with configurable bufferSeconds', () => {
    const nowSec = Math.floor(Date.now() / 1000);
    expect(isTokenFresh(null)).toBe(false);
    expect(isTokenFresh({ exp: nowSec + 30 }, 60)).toBe(false);
    expect(isTokenFresh({ exp: nowSec + 30 }, 15)).toBe(true);
    expect(isTokenFresh({ exp: nowSec + 120 }, 60)).toBe(true);
  });
});

describe('auth.ts — VIT display name & registration number extraction', () => {
  it('splits ALL CAPS display name with trailing VIT reg number into Title Case + uppercase reg', () => {
    expect(extractVitProfileDefaults('TANJIRO KAMADO 24BCE1234')).toEqual({
      fullName: 'Tanjiro Kamado',
      regNumber: '24BCE1234',
    });
  });

  it('handles lowercase reg numbers and multi-word names', () => {
    expect(extractVitProfileDefaults('Inosuke Hashibira Jr 23bds0456')).toEqual({
      fullName: 'Inosuke Hashibira Jr',
      regNumber: '23BDS0456',
    });
  });

  it('preserves mixed-case names when no reg number is present', () => {
    expect(extractVitProfileDefaults('Shinobu Kocho')).toEqual({
      fullName: 'Shinobu Kocho',
      regNumber: '',
    });
  });

  it('converts ALL CAPS names without a reg number to Title Case', () => {
    expect(extractVitProfileDefaults('  KYOUJURO RENGOKU  ')).toEqual({
      fullName: 'Kyoujuro Rengoku',
      regNumber: '',
    });
  });

  it('handles empty / whitespace strings gracefully', () => {
    expect(extractVitProfileDefaults('')).toEqual({ fullName: '', regNumber: '' });
    expect(extractVitProfileDefaults('   ')).toEqual({ fullName: '', regNumber: '' });
  });
});

describe('auth.ts — browser session persistence & env reading', () => {
  const originalWindow = (globalThis as { window?: unknown }).window;
  const originalClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
  let store: Map<string, string>;

  beforeEach(() => {
    store = new Map();
    (globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
        removeItem: (k: string) => {
          store.delete(k);
        },
      },
    };
  });

  afterEach(() => {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = originalWindow;
    }
    if (originalClientId === undefined) {
      delete process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
    } else {
      process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID = originalClientId;
    }
  });

  it('saves, restores, and clears a valid VIT session in localStorage', () => {
    const exp = Math.floor(Date.now() / 1000) + 1800;
    const idToken = makeJwt({
      sub: 'sub-200',
      email: 'nezuko2024@vitstudent.ac.in',
      email_verified: true,
      name: 'NEZUKO KAMADO 24BCE0007',
      hd: 'vitstudent.ac.in',
      exp,
    });

    const user: AuthUser = {
      idToken,
      email: 'nezuko2024@vitstudent.ac.in',
      name: 'NEZUKO KAMADO 24BCE0007',
      hd: 'vitstudent.ac.in',
      sub: 'sub-200',
      exp,
    };

    saveStoredAuthUser(user);
    const loaded = loadStoredAuthUser();
    expect(loaded).not.toBeNull();
    expect(loaded?.email).toBe('nezuko2024@vitstudent.ac.in');

    clearStoredAuthUser();
    expect(loadStoredAuthUser()).toBeNull();
  });

  it('auto-evicts expired or tampered sessions from localStorage on load', () => {
    const expiredToken = makeJwt({
      sub: 'sub-old',
      email: 'old@vitstudent.ac.in',
      email_verified: true,
      exp: Math.floor(Date.now() / 1000) - 5,
    });
    store.set(AUTH_SESSION_STORAGE_KEY, JSON.stringify({ idToken: expiredToken }));

    expect(loadStoredAuthUser()).toBeNull();
    expect(store.has(AUTH_SESSION_STORAGE_KEY)).toBe(false);

    const nonVitToken = makeJwt({
      sub: 'sub-bad',
      email: 'tampered@gmail.com',
      email_verified: true,
      exp: Math.floor(Date.now() / 1000) + 1800,
    });
    store.set(AUTH_SESSION_STORAGE_KEY, JSON.stringify({ idToken: nonVitToken }));
    expect(loadStoredAuthUser()).toBeNull();
    expect(store.has(AUTH_SESSION_STORAGE_KEY)).toBe(false);
  });

  it('reads and trims NEXT_PUBLIC_GOOGLE_CLIENT_ID', () => {
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID = '  12345.apps.googleusercontent.com  ';
    expect(getGoogleClientId()).toBe('12345.apps.googleusercontent.com');
    delete process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
    expect(getGoogleClientId()).toBe('');
  });
});
