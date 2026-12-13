import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';

const CODE_GS_PATH = resolve(import.meta.dir, '../apps-script/Code.gs');
const CODE_GS_SOURCE = readFileSync(CODE_GS_PATH, 'utf-8');

const TEST_CLIENT_ID = 'test-client-12345.apps.googleusercontent.com';

interface TokenInfoMock {
  status: number;
  body: Record<string, unknown>;
}

/**
 * Loads the REAL apps-script/Code.gs into an isolated VM sandbox backed by an
 * in-memory Google Sheets / UrlFetchApp / LockService / PropertiesService mock.
 */
function createAppsScriptHarness(options?: {
  clientIdProperty?: string | null;
  tokenResponses?: Record<string, TokenInfoMock>;
  unboundSpreadsheet?: boolean;
  lockThrows?: boolean;
}) {
  const sheets = new Map<string, MockSheet>();
  let lockAcquireCount = 0;
  let lockReleaseCount = 0;
  const loggedErrors: unknown[][] = [];

  class MockRange {
    constructor(
      private sheet: MockSheet,
      private row: number,
      private col: number,
      private numRows: number,
      private numCols: number
    ) {}
    getValue() {
      return this.sheet.getCell(this.row, this.col);
    }
    getValues() {
      const out: unknown[][] = [];
      for (let r = 0; r < this.numRows; r++) {
        const line: unknown[] = [];
        for (let c = 0; c < this.numCols; c++) {
          line.push(this.sheet.getCell(this.row + r, this.col + c));
        }
        out.push(line);
      }
      return out;
    }
    setValues(matrix: unknown[][]) {
      for (let r = 0; r < matrix.length; r++) {
        for (let c = 0; c < matrix[r].length; c++) {
          this.sheet.setCell(this.row + r, this.col + c, matrix[r][c]);
        }
      }
      return this;
    }
    setFontWeight() { return this; }
    setBackground() { return this; }
    setFontColor() { return this; }
    setVerticalAlignment() { return this; }
    setWrap() { return this; }
    createFilter() { this.sheet.hasFilter = true; return {}; }
    setDataValidation(rule: unknown) { this.sheet.dataValidations.push(rule); return this; }
  }

  class MockSheet {
    rows: unknown[][] = [];
    frozenRows = 0;
    frozenCols = 0;
    hiddenCols: number[] = [];
    conditionalRules: unknown[] = [];
    hasFilter = false;
    dataValidations: unknown[] = [];

    getLastRow() {
      return this.rows.length;
    }
    getCell(row1: number, col1: number) {
      const r = this.rows[row1 - 1];
      if (!r) return '';
      return r[col1 - 1] ?? '';
    }
    setCell(row1: number, col1: number, val: unknown) {
      while (this.rows.length < row1) this.rows.push([]);
      const r = this.rows[row1 - 1];
      while (r.length < col1) r.push('');
      r[col1 - 1] = val;
    }
    getRange(row: number, col: number, numRows = 1, numCols = 1) {
      return new MockRange(this, row, col, numRows, numCols);
    }
    appendRow(values: unknown[]) {
      this.rows.push([...values]);
    }
    setRowHeight() {}
    setColumnWidth() {}
    setFrozenRows(n: number) { this.frozenRows = n; }
    setFrozenColumns(n: number) { this.frozenCols = n; }
    hideColumns(col: number) { this.hiddenCols.push(col); }
    setConditionalFormatRules(rules: unknown[]) { this.conditionalRules = rules; }
    getFilter() { return this.hasFilter ? {} : null; }
  }

  const propMap = new Map<string, string>();
  if (options?.clientIdProperty !== null) {
    propMap.set('GOOGLE_CLIENT_ID', options?.clientIdProperty ?? TEST_CLIENT_ID);
  }

  const tokenResponses = options?.tokenResponses ?? {};

  const makeRuleBuilder = () => {
    const rule: Record<string, unknown> = {};
    const builder = {
      whenTextEqualTo(v: string) { rule.text = v; return builder; },
      setBackground(c: string) { rule.bg = c; return builder; },
      setFontColor(c: string) { rule.fg = c; return builder; },
      setBold(b: boolean) { rule.bold = b; return builder; },
      setRanges(r: unknown[]) { rule.ranges = r; return builder; },
      build() { return rule; },
    };
    return builder;
  };

  const sandbox: Record<string, unknown> = {
    console: {
      error: (...args: unknown[]) => {
        loggedErrors.push(args);
      },
    },
    SpreadsheetApp: {
      getActiveSpreadsheet: () =>
        options?.unboundSpreadsheet
          ? null
          : {
              getSheetByName: (name: string) => sheets.get(name) || null,
              insertSheet: (name: string) => {
                const s = new MockSheet();
                sheets.set(name, s);
                return s;
              },
            },
      newConditionalFormatRule: makeRuleBuilder,
      newDataValidation: () => {
        const dv: Record<string, unknown> = {};
        const b = {
          requireValueInList(vals: string[], showDropDown: boolean) {
            dv.vals = vals;
            dv.showDropDown = showDropDown;
            return b;
          },
          setAllowInvalid(allow: boolean) {
            dv.allowInvalid = allow;
            return b;
          },
          build() {
            return dv;
          },
        };
        return b;
      },
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k: string) => propMap.get(k) ?? null,
      }),
    },
    LockService: {
      getScriptLock: () => {
        if (options?.lockThrows) {
          throw new Error('LockService unavailable');
        }
        return {
          waitLock: () => { lockAcquireCount++; },
          releaseLock: () => { lockReleaseCount++; },
        };
      },
    },
    UrlFetchApp: {
      fetch: (url: string) => {
        const match = url.match(/id_token=([^&]+)/);
        const token = match ? decodeURIComponent(match[1]) : '';
        const mock = tokenResponses[token];
        if (!mock) {
          return {
            getResponseCode: () => 400,
            getContentText: () => JSON.stringify({ error_description: 'Invalid Value' }),
          };
        }
        return {
          getResponseCode: () => mock.status,
          getContentText: () => JSON.stringify(mock.body),
        };
      },
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (text: string) => ({
        _text: text,
        setMimeType() { return this; },
        getContent() { return text; },
      }),
    },
  };

  const ctx = vm.createContext(sandbox);
  vm.runInContext(CODE_GS_SOURCE, ctx);

  const callGet = () => {
    const out = (ctx as { doGet: () => { getContent: () => string } }).doGet();
    return JSON.parse(out.getContent());
  };

  const callPost = (payload: Record<string, unknown>) => {
    const out = (
      ctx as { doPost: (e: unknown) => { getContent: () => string } }
    ).doPost({
      postData: { contents: JSON.stringify(payload) },
    });
    return JSON.parse(out.getContent());
  };

  const callRawPost = (rawContents: string) => {
    const out = (
      ctx as { doPost: (e: unknown) => { getContent: () => string } }
    ).doPost({
      postData: { contents: rawContents },
    });
    return JSON.parse(out.getContent());
  };

  return {
    callGet,
    callPost,
    callRawPost,
    setupSheet: () => (ctx as { setupSheet: () => void }).setupSheet(),
    getSheet: () => sheets.get('Applications')!,
    getDashboardSheet: () => sheets.get('Dashboard')!,
    getLockStats: () => ({ acquired: lockAcquireCount, released: lockReleaseCount }),
    getLoggedErrors: () => loggedErrors,
  };
}

function makeCompleteAnswers(overrides: Record<string, unknown> = {}) {
  return {
    fullName: 'Tanjiro Kamado',
    regNumber: '24BCE1234',
    yearBranch: '2nd Year, CSE',
    email: 'tanjiro.kamado2024@vitstudent.ac.in',
    phone: '+91 98765 43210',
    github: 'https://github.com/tanjiro',
    linkedin: 'https://linkedin.com/in/tanjiro',
    portfolio: '',
    domains: ['Frontend Development', 'Other'],
    techStack: 'TypeScript, React, Three.js',
    favoriteTech: 'TypeScript for type safety',
    project: 'Pokehunt scanner https://github.com/tanjiro/pokehunt',
    editorialDesign: 'Next.js app with writer/editor/reader RBAC and Postgres.',
    pokehuntQr: 'Unique composite key (user_id, pokemon_id) + signed QR token.',
    gitConflict: 'Fetch main, rebase/merge locally, test, coordinate with teammate.',
    aiUsage: 'Use for boilerplate and verify via unit tests and code review.',
    newTechApproach: 'Read official docs, build a small prototype, ask seniors.',
    hardProblem: 'Debugged WebGL context loss by disposing textures properly.',
    whyJoin: 'Excited to build Anime Realm event sites and tools.',
    weeklyTime: '6-8 hours/week',
    anythingElse: '=HYPERLINK("http://evil.example","hi")',
    ...overrides,
  };
}

describe('apps-script/Code.gs — end-to-end backend execution in VM sandbox', () => {
  const futureExp = Math.floor(Date.now() / 1000) + 3600;

  it('serves health check via doGet and formats the Applications sheet via setupSheet', () => {
    const h = createAppsScriptHarness();
    const health = h.callGet();
    expect(health).toEqual({
      ok: true,
      service: 'anime-realm-tech-recruitment',
      allowedDomain: 'vitstudent.ac.in',
    });

    h.setupSheet();
    const sheet = h.getSheet();
    expect(sheet.rows[0].length).toBe(44);
    expect(sheet.frozenRows).toBe(1);
    expect(sheet.frozenCols).toBe(4);
    expect(sheet.hiddenCols).toEqual([44]);
    expect(sheet.hasFilter).toBe(true);
    expect(sheet.dataValidations.length).toBe(1);
    expect(sheet.conditionalRules.length).toBe(11);

    const dash = h.getDashboardSheet();
    expect(dash).toBeDefined();
    expect(dash.rows[0][0]).toContain('DASHBOARD');
    expect(dash.rows.some((r) => String(r[1]).includes("COUNTIF('Applications'!D2:D"))).toBe(true);
    expect(dash.rows.some((r) => String(r[1]).includes("AVERAGEIF('Applications'!C2:C"))).toBe(true);
  });

  it('enforces server-side tokeninfo verification (client ID, expiry, domain, email_verified)', () => {
    // Missing GOOGLE_CLIENT_ID Script Property
    const noProp = createAppsScriptHarness({ clientIdProperty: null });
    expect(noProp.callPost({ action: 'load', idToken: 'any' })).toMatchObject({
      ok: false,
      code: 'SERVER',
    });

    const h = createAppsScriptHarness({
      tokenResponses: {
        wrong_aud: {
          status: 200,
          body: { aud: 'other-client', email: 'a@vitstudent.ac.in', email_verified: 'true', exp: futureExp },
        },
        expired_tok: {
          status: 200,
          body: { aud: TEST_CLIENT_ID, email: 'a@vitstudent.ac.in', email_verified: 'true', exp: 1000 },
        },
        gmail_tok: {
          status: 200,
          body: { aud: TEST_CLIENT_ID, email: 'student@gmail.com', email_verified: 'true', exp: futureExp },
        },
        unverified_tok: {
          status: 200,
          body: { aud: TEST_CLIENT_ID, email: 'a@vitstudent.ac.in', email_verified: 'false', exp: futureExp },
        },
      },
    });

    expect(h.callPost({ action: 'load' }).code).toBe('AUTH_EXPIRED');
    expect(h.callPost({ action: 'load', idToken: 'invalid_tok' }).code).toBe('AUTH_EXPIRED');
    expect(h.callPost({ action: 'load', idToken: 'wrong_aud' }).code).toBe('AUTH_EXPIRED');
    expect(h.callPost({ action: 'load', idToken: 'expired_tok' }).code).toBe('AUTH_EXPIRED');
    expect(h.callPost({ action: 'load', idToken: 'gmail_tok' }).code).toBe('DOMAIN_REJECTED');
    expect(h.callPost({ action: 'load', idToken: 'unverified_tok' }).code).toBe('DOMAIN_REJECTED');
  });

  it('supports full lifecycle: load -> draft -> reload -> validation -> submit -> edit -> 2nd student + formula safety', () => {
    const h = createAppsScriptHarness({
      tokenResponses: {
        vit_tanjiro: {
          status: 200,
          body: {
            aud: TEST_CLIENT_ID,
            sub: 's1',
            email: 'tanjiro.kamado2024@vitstudent.ac.in',
            email_verified: 'true',
            hd: 'vitstudent.ac.in',
            name: 'TANJIRO KAMADO 24BCE1234',
            exp: futureExp,
          },
        },
        vit_nezuko: {
          status: 200,
          body: {
            aud: TEST_CLIENT_ID,
            sub: 's2',
            email: 'nezuko.kamado2024@vitstudent.ac.in',
            email_verified: 'true',
            hd: 'vitstudent.ac.in',
            name: 'NEZUKO KAMADO 24BCE0007',
            exp: futureExp,
          },
        },
      },
    });

    // 1. Initial load for new student -> found: false
    const load1 = h.callPost({ action: 'load', idToken: 'vit_tanjiro' });
    expect(load1).toMatchObject({ ok: true, found: false, status: null });

    // 2. Save partial draft with copyMetrics + firstOpenedAt
    const draftPasteMetrics = {
      editorialDesign: {
        pasteCount: 1,
        pastedChars: 58,
        urlOnlyPastes: 0,
        dropCount: 0,
        lastPastedAt: '2026-12-06T18:00:00.000Z',
      },
    };
    const draftCopyMetrics = {
      editorialDesign: {
        copyCount: 2,
        lastCopiedAt: '2026-12-06T17:59:00.000Z',
      },
    };
    const draftRes = h.callPost({
      action: 'save_draft',
      idToken: 'vit_tanjiro',
      answers: { fullName: 'Tanjiro Kamado', phone: '+91 98765 43210' },
      otherDomainText: 'WebGL Shaders',
      answeredCount: 2,
      firstOpenedAt: '2026-12-06T17:50:00.000Z',
      pasteMetrics: draftPasteMetrics,
      copyMetrics: draftCopyMetrics,
      pasteSummary: {
        anyFlagged: true,
        flaggedQuestions: ['Q13'],
        detailsSummary: 'Q13: 1 paste, 58/58 chars (100%)',
        byQuestion: { Q13: { flagged: true, pasteCount: 1, pastedChars: 58, totalChars: 58, pasteRatio: 1 } },
      },
    });
    expect(draftRes).toMatchObject({ ok: true, status: 'DRAFT', submittedAt: null });
    expect(h.getSheet().getLastRow()).toBe(2); // header + 1 student row

    // Simulate a reviewer adding triage decision, score, and notes on row 2
    h.getSheet().setCell(2, 8, 'SHORTLIST');
    h.getSheet().setCell(2, 9, 9);
    h.getSheet().setCell(2, 10, 'Strong portfolio & clean architecture');

    // 3. Reload draft on a fresh device -> restores phone, pasteMetrics, copyMetrics, firstOpenedAt
    const load2 = h.callPost({ action: 'load', idToken: 'vit_tanjiro' });
    expect(load2.ok).toBe(true);
    expect(load2.found).toBe(true);
    expect(load2.status).toBe('DRAFT');
    expect(load2.answers.phone).toBe('+91 98765 43210');
    expect(load2.otherDomainText).toBe('WebGL Shaders');
    expect(load2.pasteMetrics).toEqual(draftPasteMetrics);
    expect(load2.copyMetrics).toEqual(draftCopyMetrics);
    expect(load2.firstOpenedAt).toBe('2026-12-06T17:50:00.000Z');

    // 4. Submit with missing required fields or invalid format -> VALIDATION error
    const badSubmit = h.callPost({
      action: 'submit',
      idToken: 'vit_tanjiro',
      answers: { fullName: 'Tanjiro Kamado' },
    });
    expect(badSubmit).toMatchObject({ ok: false, code: 'VALIDATION' });

    const badRegSubmit = h.callPost({
      action: 'submit',
      idToken: 'vit_tanjiro',
      answers: makeCompleteAnswers({ regNumber: 'INVALID' }),
    });
    expect(badRegSubmit).toMatchObject({ ok: false, code: 'VALIDATION' });

    // 5. Submit complete application -> upserts SAME row, preserves Reviewer triage, computes Risk & Metrics
    const fullAnswers = makeCompleteAnswers();
    const submit1 = h.callPost({
      action: 'submit',
      idToken: 'vit_tanjiro',
      answers: fullAnswers,
      otherDomainText: 'WebGL Shaders',
      answeredCount: 20,
      firstOpenedAt: '2026-12-06T17:50:00.000Z',
      pasteMetrics: draftPasteMetrics,
      copyMetrics: draftCopyMetrics,
      pasteSummary: {
        anyFlagged: true,
        flaggedQuestions: ['Q13'],
        detailsSummary: 'Q13: 1 paste, 58/58 chars (100%)',
        byQuestion: { Q13: { flagged: true, pasteCount: 1, pastedChars: 58, totalChars: 58, pasteRatio: 1 } },
      },
    });
    expect(submit1.ok).toBe(true);
    expect(submit1.status).toBe('SUBMITTED');
    expect(typeof submit1.submittedAt).toBe('string');
    expect(h.getSheet().getLastRow()).toBe(2); // STILL 1 student row!

    // Check reviewer-first front columns, triage preservation, and formula-injection neutralization
    const tanjiroRow = h.getSheet().rows[1];
    expect(tanjiroRow[0]).toBe('tanjiro.kamado2024@vitstudent.ac.in');
    expect(tanjiroRow[2]).toBe('SUBMITTED');
    expect(tanjiroRow[3]).toBe('HIGH RISK'); // Review Risk (pasteRatio = 1.0 >= 0.6)
    expect(tanjiroRow[4]).toBe('NO'); // Canary Hit
    expect(tanjiroRow[5]).toBe('YES'); // Paste Flagged
    expect(tanjiroRow[6]).toBe('YES'); // Question Copied
    expect(tanjiroRow[7]).toBe('SHORTLIST'); // Preserved Reviewer Decision!
    expect(tanjiroRow[8]).toBe(9); // Preserved Reviewer Score!
    expect(tanjiroRow[9]).toBe('Strong portfolio & clean architecture'); // Preserved Reviewer Notes!
    expect(tanjiroRow[14]).toBe(2); // Revisions incremented (draft + submit)
    expect(Number(tanjiroRow[16])).toBeGreaterThan(30); // Total Subjective Words
    expect(tanjiroRow[21]).toBe("'+91 98765 43210"); // Q5 Phone safely escaped for Excel
    expect(tanjiroRow[26]).toBe('WebGL Shaders'); // Q9b Other Domain populated
    expect(tanjiroRow[38]).toBe('\'=HYPERLINK("http://evil.example","hi")'); // Q21 formula escaped!
    expect(tanjiroRow[39]).toBe('NONE'); // Canary Matches
    expect(tanjiroRow[40]).toBe('Q13'); // Flagged Paste Questions
    expect(tanjiroRow[41]).toBe('Q13: 1 paste, 58/58 chars (100%)'); // Paste Details
    expect(tanjiroRow[42]).toBe('Q13 (2x)'); // Copied Questions

    // 6. Post-submit edit preserves original First Submitted At, SUBMITTED status, and Reviewer triage
    const editRes = h.callPost({
      action: 'save_draft',
      idToken: 'vit_tanjiro',
      answers: makeCompleteAnswers({ weeklyTime: '10 hours/week' }),
      otherDomainText: 'WebGL Shaders',
      answeredCount: 20,
      pasteMetrics: draftPasteMetrics,
      copyMetrics: draftCopyMetrics,
      pasteSummary: { anyFlagged: true, flaggedQuestions: ['Q13'], detailsSummary: 'Q13: 1 paste, 58/58 chars (100%)' },
    });
    expect(editRes.ok).toBe(true);
    expect(editRes.status).toBe('SUBMITTED');
    expect(editRes.submittedAt).toBe(submit1.submittedAt);
    expect(h.getSheet().getLastRow()).toBe(2);
    expect(h.getSheet().rows[1][7]).toBe('SHORTLIST');
    expect(h.getSheet().rows[1][37]).toBe('10 hours/week');

    // 7. Second student: manually retyped blind AI answer containing canary keywords (zero paste events!)
    //    -> Server-side canary detector catches it and flags Canary Hit = YES, Review Risk = HIGH RISK!
    const nezukoSubmit = h.callPost({
      action: 'submit',
      idToken: 'vit_nezuko',
      answers: makeCompleteAnswers({
        fullName: 'Nezuko Kamado',
        regNumber: '24BCE0007',
        domains: ['Backend Development'],
        editorialDesign: 'Next.js app with RSS syndication and a three-tier approval queue.',
        pokehuntQr: 'Participants tap HMAC-signed NFC tags rotating every 15 minutes.',
        anythingElse: 'Clean handwritten submission',
      }),
      otherDomainText: 'Should be ignored because Other not selected',
      answeredCount: 20,
      pasteMetrics: {},
      copyMetrics: {},
      pasteSummary: { anyFlagged: false, flaggedQuestions: [], detailsSummary: 'NONE', byQuestion: {} },
    });
    expect(nezukoSubmit.ok).toBe(true);
    expect(h.getSheet().getLastRow()).toBe(3);
    expect(h.getSheet().rows[2][0]).toBe('nezuko.kamado2024@vitstudent.ac.in');
    expect(h.getSheet().rows[2][3]).toBe('HIGH RISK');
    expect(h.getSheet().rows[2][4]).toBe('YES'); // Caught by server-side canary scanner!
    expect(h.getSheet().rows[2][5]).toBe('NO');
    expect(h.getSheet().rows[2][7]).toBe('UNREVIEWED');
    expect(h.getSheet().rows[2][26]).toBe(''); // Other Domain blank when 'Other' not checked
    expect(h.getSheet().rows[2][39]).toContain('Q13');
    expect(h.getSheet().rows[2][39]).toContain('Q14');

    // 8. Lock is always released cleanly after every call
    const locks = h.getLockStats();
    expect(locks.acquired).toBeGreaterThan(0);
    expect(locks.acquired).toBe(locks.released);
  });

  it('returns structured JSON errors instead of throwing on non-object JSON, unbound sheets, or lock failures', () => {
    const tokenResponses = {
      vit_tanjiro: {
        status: 200,
        body: {
          aud: TEST_CLIENT_ID,
          sub: 's1',
          email: 'tanjiro.kamado2024@vitstudent.ac.in',
          email_verified: 'true',
          hd: 'vitstudent.ac.in',
          name: 'TANJIRO KAMADO 24BCE1234',
          exp: futureExp,
        },
      },
    };

    const malformed = createAppsScriptHarness({ tokenResponses });
    expect(malformed.callRawPost('null')).toMatchObject({ ok: false, code: 'VALIDATION' });
    expect(malformed.callRawPost('[]')).toMatchObject({ ok: false, code: 'VALIDATION' });

    const unbound = createAppsScriptHarness({ tokenResponses, unboundSpreadsheet: true });
    const unboundRes = unbound.callPost({ action: 'load', idToken: 'vit_tanjiro' });
    expect(unboundRes.ok).toBe(false);
    expect(unboundRes.code).toBe('SERVER');
    expect(unboundRes.error).toContain('No active Google Spreadsheet');
    expect(unbound.getLockStats()).toEqual({ acquired: 1, released: 1 });
    expect(unbound.getLoggedErrors().length).toBe(1);

    const lockFailure = createAppsScriptHarness({ tokenResponses, lockThrows: true });
    const lockRes = lockFailure.callPost({ action: 'load', idToken: 'vit_tanjiro' });
    expect(lockRes).toMatchObject({
      ok: false,
      code: 'SERVER',
      error: 'LockService unavailable',
    });
    expect(lockFailure.getLockStats()).toEqual({ acquired: 0, released: 0 });
    expect(lockFailure.getLoggedErrors().length).toBe(1);
  });
});
