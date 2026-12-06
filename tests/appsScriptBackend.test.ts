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
}) {
  const sheets = new Map<string, MockSheet>();
  let lockAcquireCount = 0;
  let lockReleaseCount = 0;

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
  }

  class MockSheet {
    rows: unknown[][] = [];
    frozenRows = 0;
    frozenCols = 0;
    hiddenCols: number[] = [];
    conditionalRules: unknown[] = [];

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
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ({
        getSheetByName: (name: string) => sheets.get(name) || null,
        insertSheet: (name: string) => {
          const s = new MockSheet();
          sheets.set(name, s);
          return s;
        },
      }),
      newConditionalFormatRule: makeRuleBuilder,
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k: string) => propMap.get(k) ?? null,
      }),
    },
    LockService: {
      getScriptLock: () => ({
        waitLock: () => { lockAcquireCount++; },
        releaseLock: () => { lockReleaseCount++; },
      }),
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

  return {
    callGet,
    callPost,
    setupSheet: () => (ctx as { setupSheet: () => void }).setupSheet(),
    getSheet: () => sheets.get('Applications')!,
    getLockStats: () => ({ acquired: lockAcquireCount, released: lockReleaseCount }),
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
    expect(sheet.rows[0].length).toBe(33);
    expect(sheet.frozenRows).toBe(1);
    expect(sheet.frozenCols).toBe(3);
    expect(sheet.hiddenCols).toEqual([33]);
    expect(sheet.conditionalRules.length).toBe(4);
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

    // 2. Save partial draft
    const draftPasteMetrics = {
      editorialDesign: {
        pasteCount: 1,
        pastedChars: 58,
        urlOnlyPastes: 0,
        dropCount: 0,
        lastPastedAt: '2026-12-06T18:00:00.000Z',
      },
    };
    const draftRes = h.callPost({
      action: 'save_draft',
      idToken: 'vit_tanjiro',
      answers: { fullName: 'Tanjiro Kamado', phone: '+91 98765 43210' },
      otherDomainText: 'WebGL Shaders',
      answeredCount: 2,
      pasteMetrics: draftPasteMetrics,
      pasteSummary: {
        anyFlagged: true,
        flaggedQuestions: ['Q13'],
        detailsSummary: 'Q13: 1 paste, 58/58 chars (100%)',
        byQuestion: { Q13: { flagged: true, pasteCount: 1, pastedChars: 58, totalChars: 58, pasteRatio: 1 } },
      },
    });
    expect(draftRes).toMatchObject({ ok: true, status: 'DRAFT', submittedAt: null });
    expect(h.getSheet().getLastRow()).toBe(2); // header + 1 student row

    // 3. Reload draft on a fresh device -> restores exact unescaped phone & paste metrics
    const load2 = h.callPost({ action: 'load', idToken: 'vit_tanjiro' });
    expect(load2.ok).toBe(true);
    expect(load2.found).toBe(true);
    expect(load2.status).toBe('DRAFT');
    expect(load2.answers.phone).toBe('+91 98765 43210');
    expect(load2.otherDomainText).toBe('WebGL Shaders');
    expect(load2.pasteMetrics).toEqual(draftPasteMetrics);

    // 4. Submit with missing required fields -> VALIDATION error
    const badSubmit = h.callPost({
      action: 'submit',
      idToken: 'vit_tanjiro',
      answers: { fullName: 'Tanjiro Kamado' },
    });
    expect(badSubmit).toMatchObject({ ok: false, code: 'VALIDATION' });

    // 5. Submit complete application -> upserts SAME row, sets SUBMITTED & First Submitted At
    const fullAnswers = makeCompleteAnswers();
    const submit1 = h.callPost({
      action: 'submit',
      idToken: 'vit_tanjiro',
      answers: fullAnswers,
      otherDomainText: 'WebGL Shaders',
      answeredCount: 20,
      pasteMetrics: draftPasteMetrics,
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

    // Check formula-injection neutralization in sheet cells (phone '+91...' & Q21 '=HYPERLINK...')
    const tanjiroRow = h.getSheet().rows[1];
    expect(tanjiroRow[0]).toBe('tanjiro.kamado2024@vitstudent.ac.in');
    expect(tanjiroRow[2]).toBe('SUBMITTED');
    expect(tanjiroRow[10]).toBe("'+91 98765 43210"); // Q5 Phone safely escaped for Excel
    expect(tanjiroRow[15]).toBe('WebGL Shaders'); // Q9b Other Domain populated when 'Other' selected
    expect(tanjiroRow[27]).toBe('\'=HYPERLINK("http://evil.example","hi")'); // Q21 formula escaped!
    expect(tanjiroRow[28]).toBe('YES'); // Paste Flagged
    expect(tanjiroRow[29]).toBe('Q13'); // Flagged Questions
    expect(tanjiroRow[30]).toBe('Q13: 1 paste, 58/58 chars (100%)');

    // 6. Post-submit edit preserves original First Submitted At and SUBMITTED status
    const editRes = h.callPost({
      action: 'save_draft',
      idToken: 'vit_tanjiro',
      answers: makeCompleteAnswers({ weeklyTime: '10 hours/week' }),
      otherDomainText: 'WebGL Shaders',
      answeredCount: 20,
      pasteMetrics: draftPasteMetrics,
      pasteSummary: { anyFlagged: true, flaggedQuestions: ['Q13'], detailsSummary: 'Q13: 1 paste, 58/58 chars (100%)' },
    });
    expect(editRes.ok).toBe(true);
    expect(editRes.status).toBe('SUBMITTED');
    expect(editRes.submittedAt).toBe(submit1.submittedAt);
    expect(h.getSheet().getLastRow()).toBe(2);
    expect(h.getSheet().rows[1][26]).toBe('10 hours/week');

    // 7. Second student creates an independent 2nd row with Paste Flagged = NO
    const nezukoSubmit = h.callPost({
      action: 'submit',
      idToken: 'vit_nezuko',
      answers: makeCompleteAnswers({
        fullName: 'Nezuko Kamado',
        regNumber: '24BCE0007',
        domains: ['Backend Development'],
        anythingElse: 'Clean handwritten submission',
      }),
      otherDomainText: 'Should be ignored because Other not selected',
      answeredCount: 20,
      pasteMetrics: {},
      pasteSummary: { anyFlagged: false, flaggedQuestions: [], detailsSummary: 'NONE', byQuestion: {} },
    });
    expect(nezukoSubmit.ok).toBe(true);
    expect(h.getSheet().getLastRow()).toBe(3);
    expect(h.getSheet().rows[2][0]).toBe('nezuko.kamado2024@vitstudent.ac.in');
    expect(h.getSheet().rows[2][15]).toBe(''); // Other Domain blank when 'Other' not checked
    expect(h.getSheet().rows[2][28]).toBe('NO');
    expect(h.getSheet().rows[2][29]).toBe('NONE');

    // 8. Lock is always released cleanly after every call
    const locks = h.getLockStats();
    expect(locks.acquired).toBeGreaterThan(0);
    expect(locks.acquired).toBe(locks.released);
  });
});
