import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import {
  getAppsScriptEndpoint,
  loadCloudProgress,
  saveCloudDraft,
  submitApplicationToCloud,
  type SyncPayloadData,
} from '../src/lib/appsScriptClient';

const SAMPLE_SYNC_PAYLOAD: SyncPayloadData = {
  answers: {
    fullName: 'Tanjiro Kamado',
    domains: ['Frontend Development'],
    editorialDesign: 'Next.js + Postgres',
  },
  otherDomainText: '',
  answeredCount: 3,
  pasteMetrics: {},
  pasteSummary: {
    anyFlagged: false,
    flaggedQuestions: [],
    detailsSummary: 'NONE',
    byQuestion: {},
  },
  updatedAt: '2026-12-06T18:00:00.000Z',
};

describe('appsScriptClient.ts — CORS-safe fetch & error handling', () => {
  const originalFetch = globalThis.fetch;
  const originalUrl = process.env.NEXT_PUBLIC_APPS_SCRIPT_URL;
  const originalFallback = process.env.NEXT_PUBLIC_APPLICATION_ENDPOINT;

  beforeEach(() => {
    delete process.env.NEXT_PUBLIC_APPS_SCRIPT_URL;
    delete process.env.NEXT_PUBLIC_APPLICATION_ENDPOINT;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    if (originalUrl === undefined) delete process.env.NEXT_PUBLIC_APPS_SCRIPT_URL;
    else process.env.NEXT_PUBLIC_APPS_SCRIPT_URL = originalUrl;
    if (originalFallback === undefined) delete process.env.NEXT_PUBLIC_APPLICATION_ENDPOINT;
    else process.env.NEXT_PUBLIC_APPLICATION_ENDPOINT = originalFallback;
  });

  it('returns UNCONFIGURED when neither env var is set', async () => {
    expect(getAppsScriptEndpoint()).toBe('');
    const res = await loadCloudProgress('token');
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe('UNCONFIGURED');
  });

  it('supports NEXT_PUBLIC_APPS_SCRIPT_URL and falls back to NEXT_PUBLIC_APPLICATION_ENDPOINT', () => {
    process.env.NEXT_PUBLIC_APPLICATION_ENDPOINT = 'https://script.google.com/macros/s/fallback/exec';
    expect(getAppsScriptEndpoint()).toBe('https://script.google.com/macros/s/fallback/exec');

    process.env.NEXT_PUBLIC_APPS_SCRIPT_URL = 'https://script.google.com/macros/s/primary/exec';
    expect(getAppsScriptEndpoint()).toBe('https://script.google.com/macros/s/primary/exec');
  });

  it('sends text/plain CORS simple POST with redirect follow and parses loadCloudProgress', async () => {
    process.env.NEXT_PUBLIC_APPS_SCRIPT_URL = 'https://script.google.com/macros/s/test/exec';
    let capturedUrl = '';
    let capturedInit: RequestInit | undefined;

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = String(input);
      capturedInit = init;
      return new Response(
        JSON.stringify({
          ok: true,
          found: true,
          status: 'DRAFT',
          answers: { fullName: 'Tanjiro Kamado' },
          otherDomainText: 'Shaders',
          pasteMetrics: {},
          copyMetrics: { editorialDesign: { copyCount: 1, lastCopiedAt: '2026-12-06T18:00:30.000Z' } },
          firstOpenedAt: '2026-12-06T17:55:00.000Z',
          submittedAt: null,
          updatedAt: '2026-12-06T18:01:00.000Z',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const res = await loadCloudProgress('fake.jwt.token');
    expect(capturedUrl).toBe('https://script.google.com/macros/s/test/exec');
    expect(capturedInit?.method).toBe('POST');
    expect(capturedInit?.redirect).toBe('follow');
    expect((capturedInit?.headers as Record<string, string>)['Content-Type']).toBe(
      'text/plain;charset=utf-8'
    );
    expect(JSON.parse(String(capturedInit?.body))).toEqual({
      action: 'load',
      idToken: 'fake.jwt.token',
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.found).toBe(true);
      expect(res.data.status).toBe('DRAFT');
      expect(res.data.answers.fullName).toBe('Tanjiro Kamado');
      expect(res.data.otherDomainText).toBe('Shaders');
      expect(res.data.copyMetrics?.editorialDesign?.copyCount).toBe(1);
      expect(res.data.firstOpenedAt).toBe('2026-12-06T17:55:00.000Z');
    }
  });

  it('forwards keepalive option on saveCloudDraft and handles submitApplicationToCloud', async () => {
    process.env.NEXT_PUBLIC_APPS_SCRIPT_URL = 'https://script.google.com/macros/s/test/exec';
    const seenKeepalive: boolean[] = [];
    const seenActions: string[] = [];

    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      seenKeepalive.push(Boolean(init?.keepalive));
      const parsed = JSON.parse(String(init?.body));
      seenActions.push(parsed.action);
      return new Response(
        JSON.stringify({
          ok: true,
          status: parsed.action === 'submit' ? 'SUBMITTED' : 'DRAFT',
          submittedAt: parsed.action === 'submit' ? '2026-12-06T18:05:00.000Z' : null,
          updatedAt: '2026-12-06T18:05:00.000Z',
        }),
        { status: 200 }
      );
    }) as typeof fetch;

    const draftRes = await saveCloudDraft('tok', SAMPLE_SYNC_PAYLOAD, { keepalive: true });
    expect(draftRes.ok).toBe(true);

    const submitRes = await submitApplicationToCloud('tok', SAMPLE_SYNC_PAYLOAD);
    expect(submitRes.ok).toBe(true);
    if (submitRes.ok) {
      expect(submitRes.data.submittedAt).toBe('2026-12-06T18:05:00.000Z');
    }

    expect(seenActions).toEqual(['save_draft', 'submit']);
    expect(seenKeepalive).toEqual([true, false]);
  });

  it('maps AUTH_EXPIRED, DOMAIN_REJECTED, VALIDATION, HTTP 500, and network failures cleanly', async () => {
    process.env.NEXT_PUBLIC_APPS_SCRIPT_URL = 'https://script.google.com/macros/s/test/exec';

    for (const code of ['AUTH_EXPIRED', 'DOMAIN_REJECTED', 'VALIDATION'] as const) {
      globalThis.fetch = (async () =>
        new Response(JSON.stringify({ ok: false, code, error: `Error: ${code}` }), {
          status: 200,
        })) as typeof fetch;

      const res = await saveCloudDraft('tok', SAMPLE_SYNC_PAYLOAD);
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error.code).toBe(code);
    }

    globalThis.fetch = (async () => new Response('Bad Gateway', { status: 502 })) as typeof fetch;
    const serverRes = await loadCloudProgress('tok');
    expect(serverRes.ok).toBe(false);
    if (!serverRes.ok) expect(serverRes.error.code).toBe('SERVER');

    globalThis.fetch = (async () => {
      throw new Error('Failed to fetch');
    }) as typeof fetch;
    const netRes = await loadCloudProgress('tok');
    expect(netRes.ok).toBe(false);
    if (!netRes.ok) {
      expect(netRes.error.code).toBe('NETWORK');
      expect(netRes.error.message).toBe('Failed to fetch');
    }
  });
});
