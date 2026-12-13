import type { FormAnswers } from './questionnaireData';
import type { PasteMetricsMap, PasteTelemetrySummary } from './pasteTracker';
import type { CopyMetricsMap } from './copyGuard';

export function getAppsScriptEndpoint(): string {
  return (
    process.env.NEXT_PUBLIC_APPS_SCRIPT_URL ||
    process.env.NEXT_PUBLIC_APPLICATION_ENDPOINT ||
    ''
  ).trim();
}

export interface CloudDraftState {
  found: boolean;
  status: 'DRAFT' | 'SUBMITTED' | null;
  answers: FormAnswers;
  otherDomainText: string;
  pasteMetrics: PasteMetricsMap;
  copyMetrics?: CopyMetricsMap;
  firstOpenedAt?: string | null;
  submittedAt: string | null;
  updatedAt: string | null;
}

export interface SyncPayloadData {
  answers: FormAnswers;
  otherDomainText: string;
  answeredCount: number;
  pasteMetrics: PasteMetricsMap;
  pasteSummary: PasteTelemetrySummary;
  copyMetrics?: CopyMetricsMap;
  firstOpenedAt?: string | null;
  updatedAt: string;
}

export interface AppsScriptErrorShape {
  code: 'UNCONFIGURED' | 'AUTH_EXPIRED' | 'DOMAIN_REJECTED' | 'VALIDATION' | 'NETWORK' | 'SERVER';
  message: string;
}

export type AppsScriptResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: AppsScriptErrorShape };

interface RawAppsScriptResponse {
  ok?: boolean;
  code?: string;
  error?: string;
  found?: boolean;
  status?: 'DRAFT' | 'SUBMITTED' | null;
  answers?: FormAnswers;
  otherDomainText?: string;
  pasteMetrics?: PasteMetricsMap;
  copyMetrics?: CopyMetricsMap;
  firstOpenedAt?: string | null;
  submittedAt?: string | null;
  updatedAt?: string | null;
}

async function postToAppsScript(
  body: Record<string, unknown>,
  options?: { keepalive?: boolean }
): Promise<AppsScriptResult<RawAppsScriptResponse>> {
  const endpoint = getAppsScriptEndpoint();
  if (!endpoint) {
    return {
      ok: false,
      error: {
        code: 'UNCONFIGURED',
        message: 'Google Apps Script endpoint is not configured.',
      },
    };
  }

  try {
    // Use text/plain so the browser sends a CORS simple request without an OPTIONS preflight
    // (Google Apps Script Web Apps do not answer CORS preflight requests).
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(body),
      redirect: 'follow',
      keepalive: Boolean(options?.keepalive),
    });

    if (!res.ok) {
      return {
        ok: false,
        error: {
          code: 'SERVER',
          message: `Sync server returned HTTP ${res.status}.`,
        },
      };
    }

    const parsed = (await res.json()) as RawAppsScriptResponse;
    if (!parsed || parsed.ok !== true) {
      const errCode = parsed?.code;
      const mappedCode: AppsScriptErrorShape['code'] =
        errCode === 'AUTH_EXPIRED'
          ? 'AUTH_EXPIRED'
          : errCode === 'DOMAIN_REJECTED'
            ? 'DOMAIN_REJECTED'
            : errCode === 'VALIDATION'
              ? 'VALIDATION'
              : 'SERVER';
      return {
        ok: false,
        error: {
          code: mappedCode,
          message: parsed?.error || 'Could not complete request with Google Sheets.',
        },
      };
    }

    return { ok: true, data: parsed };
  } catch (err) {
    return {
      ok: false,
      error: {
        code: 'NETWORK',
        message: err instanceof Error ? err.message : 'Network error communicating with Google Sheets.',
      },
    };
  }
}

export async function loadCloudProgress(idToken: string): Promise<AppsScriptResult<CloudDraftState>> {
  const res = await postToAppsScript({
    action: 'load',
    idToken,
  });

  if (!res.ok) return res;

  const d = res.data;
  return {
    ok: true,
    data: {
      found: Boolean(d.found),
      status: d.status === 'SUBMITTED' || d.status === 'DRAFT' ? d.status : null,
      answers: d.answers && typeof d.answers === 'object' ? d.answers : {},
      otherDomainText: typeof d.otherDomainText === 'string' ? d.otherDomainText : '',
      pasteMetrics: d.pasteMetrics && typeof d.pasteMetrics === 'object' ? d.pasteMetrics : {},
      copyMetrics: d.copyMetrics && typeof d.copyMetrics === 'object' ? d.copyMetrics : {},
      firstOpenedAt: typeof d.firstOpenedAt === 'string' && d.firstOpenedAt ? d.firstOpenedAt : null,
      submittedAt: typeof d.submittedAt === 'string' && d.submittedAt ? d.submittedAt : null,
      updatedAt: typeof d.updatedAt === 'string' && d.updatedAt ? d.updatedAt : null,
    },
  };
}

export async function saveCloudDraft(
  idToken: string,
  payload: SyncPayloadData,
  options?: { keepalive?: boolean }
): Promise<AppsScriptResult<{ updatedAt: string; status: 'DRAFT' | 'SUBMITTED' }>> {
  const res = await postToAppsScript(
    {
      action: 'save_draft',
      idToken,
      ...payload,
    },
    options
  );

  if (!res.ok) return res;

  return {
    ok: true,
    data: {
      updatedAt: res.data.updatedAt || payload.updatedAt,
      status: res.data.status === 'SUBMITTED' ? 'SUBMITTED' : 'DRAFT',
    },
  };
}

export async function submitApplicationToCloud(
  idToken: string,
  payload: SyncPayloadData
): Promise<AppsScriptResult<{ submittedAt: string; updatedAt: string }>> {
  const res = await postToAppsScript({
    action: 'submit',
    idToken,
    ...payload,
  });

  if (!res.ok) return res;

  return {
    ok: true,
    data: {
      submittedAt: res.data.submittedAt || new Date().toISOString(),
      updatedAt: res.data.updatedAt || payload.updatedAt,
    },
  };
}
