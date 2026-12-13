/**
 * Anime Realm - Technical Team Recruitment
 * Google Apps Script Web App Backend (Reviewer-First Google Sheets + Live Dashboard)
 *
 * Setup:
 * 1. Create a Google Sheet -> Extensions -> Apps Script -> paste this file into Code.gs.
 * 2. Project Settings -> Script Properties -> Add property:
 *      Key:   GOOGLE_CLIENT_ID
 *      Value: <your-oauth-client-id>.apps.googleusercontent.com
 * 3. Run setupSheet() once from the editor to create & style the Applications and Dashboard tabs.
 * 4. Deploy -> New deployment -> Web app:
 *      Execute as: Me
 *      Who has access: Anyone
 * 5. Copy the Web App URL into NEXT_PUBLIC_APPS_SCRIPT_URL.
 */

const SHEET_NAME = 'Applications';
const DASHBOARD_SHEET_NAME = 'Dashboard';
const ALLOWED_DOMAIN = 'vitstudent.ac.in';

const HEADERS = [
  // Identity & Instant Integrity Verdict (Cols 1-7)
  'Google Email',
  'Google Name',
  'Status',
  'Review Risk',
  'Canary Hit',
  'Paste Flagged',
  'Question Copied',
  // Preserved Reviewer Triage (Cols 8-10)
  'Reviewer Decision',
  'Reviewer Score',
  'Reviewer Notes',
  // Timeline & Effort Signals (Cols 11-17)
  'First Opened At',
  'First Submitted At',
  'Last Updated At',
  'Duration (min)',
  'Revisions',
  'Answered Count',
  'Total Subjective Words',
  // Section A: Personal Info (Cols 18-25)
  'Q1 Full Name',
  'Q2 Reg Number',
  'Q3 Year & Branch',
  'Q4 Contact Email',
  'Q5 Phone',
  'Q6 GitHub',
  'Q7 LinkedIn',
  'Q8 Portfolio',
  // Section B: Technical Background (Cols 26-30)
  'Q9 Technical Domains',
  'Q9b Other Domain',
  'Q10 Tech Stack',
  'Q11 Favorite Tech',
  'Q12 Project',
  // Section C: Practical Problem-Solving (Cols 31-33)
  'Q13 Editorial Design',
  'Q14 PokeHunt QR',
  'Q15 Git Conflict',
  // Section D: Learning & Collaboration (Cols 34-39)
  'Q16 AI Usage',
  'Q17 New Tech Approach',
  'Q18 Hard Problem',
  'Q19 Why Join',
  'Q20 Weekly Time',
  'Q21 Anything Else',
  // Integrity Diagnostics (Cols 40-43)
  'Canary Matches',
  'Flagged Paste Questions',
  'Paste Details',
  'Copied Questions',
  // Hidden Lossless State Column for Cross-Device Draft Restore (Col 44)
  'Draft State JSON',
];

const COL_EMAIL = 1;
const COL_STATUS = 3;
const COL_REVIEW_RISK = 4;
const COL_CANARY_HIT = 5;
const COL_PASTE_FLAGGED = 6;
const COL_QUESTION_COPIED = 7;
const COL_REVIEWER_DECISION = 8;
const COL_REVIEWER_SCORE = 9;
const COL_REVIEWER_NOTES = 10;
const COL_FIRST_OPENED = 11;
const COL_FIRST_SUBMITTED = 12;
const COL_LAST_UPDATED = 13;
const COL_REVISIONS = 15;
const COL_DRAFT_JSON = 44;

const REQUIRED_QUESTION_IDS = [
  'fullName',
  'regNumber',
  'yearBranch',
  'email',
  'phone',
  'github',
  'linkedin',
  'domains',
  'techStack',
  'favoriteTech',
  'project',
  'editorialDesign',
  'pokehuntQr',
  'gitConflict',
  'aiUsage',
  'newTechApproach',
  'hardProblem',
  'whyJoin',
  'weeklyTime',
];

const SUBJECTIVE_QUESTION_ORDER = [
  { id: 'techStack', label: 'Q10' },
  { id: 'favoriteTech', label: 'Q11' },
  { id: 'project', label: 'Q12' },
  { id: 'editorialDesign', label: 'Q13' },
  { id: 'pokehuntQr', label: 'Q14' },
  { id: 'gitConflict', label: 'Q15' },
  { id: 'aiUsage', label: 'Q16' },
  { id: 'newTechApproach', label: 'Q17' },
  { id: 'hardProblem', label: 'Q18' },
  { id: 'whyJoin', label: 'Q19' },
  { id: 'anythingElse', label: 'Q21' },
];

const CANARY_SPECS = [
  {
    id: 'techStack',
    label: 'Q10',
    patterns: [
      { name: 'ci/cd', regex: /\bci\/?cd\b/i },
      { name: 'offline-first', regex: /\boffline[- ]first\b/i },
      { name: 'cli tool', regex: /\bcli tools?\b/i },
    ],
  },
  {
    id: 'favoriteTech',
    label: 'Q11',
    patterns: [
      { name: 'least comfortable', regex: /\bleast comfortable\b/i },
      { name: 'borrow checker', regex: /\bborrow checker\b/i },
    ],
  },
  {
    id: 'project',
    label: 'Q12',
    patterns: [
      { name: 'lighthouse', regex: /\blighthouse\b/i },
      { name: 'cls', regex: /\bcls\b/i },
      { name: 'accessibility audit', regex: /\baccessibility audits?\b/i },
    ],
  },
  {
    id: 'editorialDesign',
    label: 'Q13',
    patterns: [
      { name: 'rss', regex: /\brss\b/i },
      { name: 'syndication', regex: /\bsyndication\b/i },
      { name: 'three-tier', regex: /\b(?:three|3)[- ]tier\b/i },
    ],
  },
  {
    id: 'pokehuntQr',
    label: 'Q14',
    patterns: [
      { name: 'nfc', regex: /\bnfc\b/i },
      { name: 'hmac', regex: /\bhmac\b/i },
      { name: '15-minute', regex: /\b15[- ]minutes?\b/i },
    ],
  },
  {
    id: 'gitConflict',
    label: 'Q15',
    patterns: [
      { name: 'deployment config', regex: /\bdeployment configs?\b/i },
      { name: 'git bisect', regex: /\bgit bisect\b/i },
      { name: 'codeowners', regex: /\bcodeowners\b/i },
    ],
  },
  {
    id: 'aiUsage',
    label: 'Q16',
    patterns: [
      { name: 'sql migration', regex: /\bsql migrations?\b/i },
      { name: 'mutation testing', regex: /\bmutation testing\b/i },
    ],
  },
  {
    id: 'newTechApproach',
    label: 'Q17',
    patterns: [
      { name: 'webassembly', regex: /\bwebassembly\b|\bwasm\b/i },
      { name: 'polyfill', regex: /\bpolyfill\b/i },
    ],
  },
  {
    id: 'hardProblem',
    label: 'Q18',
    patterns: [
      { name: 'memory leak', regex: /\bmemory leaks?\b/i },
      { name: 'heap snapshot', regex: /\bheap snapshots?\b/i },
      { name: 'flamegraph', regex: /\bflamegraphs?\b/i },
    ],
  },
  {
    id: 'whyJoin',
    label: 'Q19',
    patterns: [
      { name: 'hardware/iot', regex: /\bhardware\b|\biot\b/i },
      { name: 'digital signage', regex: /\bdigital signage\b/i },
    ],
  },
  {
    id: 'anythingElse',
    label: 'Q21',
    patterns: [
      { name: 'hackathon', regex: /\bhackathon\b/i },
      { name: '24-hour', regex: /\b24[- ]hour\b/i },
      { name: 'judging rubric', regex: /\bjudging rubric\b/i },
    ],
  },
];

const DOMAIN_OPTIONS = [
  'Frontend Development',
  'Backend Development',
  'Full Stack Development',
  'Mobile App Development',
  'AI / Machine Learning',
  'Game Development',
  'UI/UX Design',
  'DevOps / Cloud',
  'Cybersecurity',
  'Other',
];

/**
 * Health check endpoint (GET).
 */
function doGet() {
  return jsonOutput({
    ok: true,
    service: 'anime-realm-tech-recruitment',
    allowedDomain: ALLOWED_DOMAIN,
  });
}

function logServerError(context, err) {
  if (typeof console !== 'undefined' && console && typeof console.error === 'function') {
    console.error(context, err && err.stack ? err.stack : err);
  }
}

/**
 * Main JSON API endpoint (POST with text/plain CORS simple request).
 */
function doPost(e) {
  let lock = null;
  let lockAcquired = false;

  try {
    let body;
    try {
      const raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
      body = JSON.parse(raw);
    } catch (err) {
      return jsonOutput({ ok: false, code: 'VALIDATION', error: 'Invalid JSON request body.' });
    }

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return jsonOutput({ ok: false, code: 'VALIDATION', error: 'Request body must be a JSON object.' });
    }

    const action = String(body.action || '').trim();
    const idToken = String(body.idToken || '').trim();

    if (!idToken) {
      return jsonOutput({ ok: false, code: 'AUTH_EXPIRED', error: 'Missing Google ID token.' });
    }

    const auth = verifyGoogleIdToken(idToken);
    if (!auth.ok) {
      return jsonOutput({ ok: false, code: auth.code, error: auth.error });
    }

    lock = LockService.getScriptLock();
    try {
      lock.waitLock(15000);
      lockAcquired = true;
    } catch (err) {
      logServerError('doPost lock wait error:', err);
      return jsonOutput({ ok: false, code: 'SERVER', error: 'Server is busy. Please retry in a moment.' });
    }

    const sheet = getOrCreateSheet();

    if (action === 'load') {
      return handleLoad(sheet, auth.user);
    }

    if (action === 'save_draft') {
      return handleUpsert(sheet, auth.user, body, false);
    }

    if (action === 'submit') {
      return handleUpsert(sheet, auth.user, body, true);
    }

    return jsonOutput({ ok: false, code: 'VALIDATION', error: 'Unknown action: ' + action });
  } catch (err) {
    logServerError('doPost unhandled error:', err);
    return jsonOutput({
      ok: false,
      code: 'SERVER',
      error: err && err.message ? err.message : 'Unexpected server error.',
    });
  } finally {
    if (lock && lockAcquired) {
      try {
        lock.releaseLock();
      } catch (releaseErr) {
        logServerError('doPost lock release error:', releaseErr);
      }
    }
  }
}

/**
 * Run this once manually from the Apps Script editor to pre-create and style
 * both the Applications and Dashboard tabs before the first student logs in.
 */
function setupSheet() {
  getOrCreateSheet();
}

function getOrCreateSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error(
      'No active Google Spreadsheet is bound to this Apps Script project. Open your Google Sheet and attach it via Extensions -> Apps Script.'
    );
  }
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
  }

  const isEmpty = sheet.getLastRow() === 0 || String(sheet.getRange(1, 1).getValue()).trim() === '';
  if (isEmpty) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    const headerRange = sheet.getRange(1, 1, 1, HEADERS.length);
    headerRange
      .setFontWeight('bold')
      .setBackground('#211613')
      .setFontColor('#fbf1dc')
      .setVerticalAlignment('middle')
      .setWrap(true);
    sheet.setRowHeight(1, 36);
    sheet.setFrozenRows(1);
    sheet.setFrozenColumns(4);

    // Hide lossless Draft State JSON column so reviewers see a clean Excel-ready table
    sheet.hideColumns(COL_DRAFT_JSON);

    // Helpful default column widths
    sheet.setColumnWidth(1, 230); // Google Email
    sheet.setColumnWidth(2, 175); // Google Name
    sheet.setColumnWidth(COL_STATUS, 110);
    sheet.setColumnWidth(COL_REVIEW_RISK, 120);
    sheet.setColumnWidth(COL_CANARY_HIT, 105);
    sheet.setColumnWidth(COL_PASTE_FLAGGED, 115);
    sheet.setColumnWidth(COL_QUESTION_COPIED, 125);
    sheet.setColumnWidth(COL_REVIEWER_DECISION, 145);
    sheet.setColumnWidth(COL_REVIEWER_SCORE, 115);
    sheet.setColumnWidth(COL_REVIEWER_NOTES, 260);
    sheet.setColumnWidth(COL_FIRST_OPENED, 165);
    sheet.setColumnWidth(COL_FIRST_SUBMITTED, 165);
    sheet.setColumnWidth(COL_LAST_UPDATED, 165);
    sheet.setColumnWidth(14, 110); // Duration
    sheet.setColumnWidth(COL_REVISIONS, 95);
    sheet.setColumnWidth(16, 115); // Answered Count
    sheet.setColumnWidth(17, 130); // Total Subjective Words
    sheet.setColumnWidth(40, 260); // Canary Matches
    sheet.setColumnWidth(41, 170); // Flagged Paste Questions
    sheet.setColumnWidth(42, 340); // Paste Details
    sheet.setColumnWidth(43, 210); // Copied Questions

    // Auto-filter across header row for quick reviewer sorting/filtering
    if (typeof headerRange.createFilter === 'function' && typeof sheet.getFilter === 'function' && !sheet.getFilter()) {
      headerRange.createFilter();
    }

    // Reviewer Decision dropdown validation
    const decisionRange = sheet.getRange(2, COL_REVIEWER_DECISION, 2000, 1);
    if (
      typeof SpreadsheetApp.newDataValidation === 'function' &&
      typeof decisionRange.setDataValidation === 'function'
    ) {
      const decisionRule = SpreadsheetApp.newDataValidation()
        .requireValueInList(['UNREVIEWED', 'SHORTLIST', 'MAYBE', 'REJECT'], true)
        .setAllowInvalid(false)
        .build();
      decisionRange.setDataValidation(decisionRule);
    }

    // Conditional formatting for Status, Review Risk, Integrity Flags, and Reviewer Decision
    const statusRange = sheet.getRange(2, COL_STATUS, 2000, 1);
    const riskRange = sheet.getRange(2, COL_REVIEW_RISK, 2000, 1);
    const canaryRange = sheet.getRange(2, COL_CANARY_HIT, 2000, 1);
    const pasteRange = sheet.getRange(2, COL_PASTE_FLAGGED, 2000, 1);
    const copiedRange = sheet.getRange(2, COL_QUESTION_COPIED, 2000, 1);

    const rules = [
      SpreadsheetApp.newConditionalFormatRule()
        .whenTextEqualTo('SUBMITTED')
        .setBackground('#d9f2e1')
        .setFontColor('#14522a')
        .setBold(true)
        .setRanges([statusRange])
        .build(),
      SpreadsheetApp.newConditionalFormatRule()
        .whenTextEqualTo('DRAFT')
        .setBackground('#fff2cc')
        .setFontColor('#7f6000')
        .setRanges([statusRange])
        .build(),
      SpreadsheetApp.newConditionalFormatRule()
        .whenTextEqualTo('HIGH RISK')
        .setBackground('#fad2cf')
        .setFontColor('#a50e0e')
        .setBold(true)
        .setRanges([riskRange])
        .build(),
      SpreadsheetApp.newConditionalFormatRule()
        .whenTextEqualTo('WATCH')
        .setBackground('#fef0c7')
        .setFontColor('#9a5b00')
        .setBold(true)
        .setRanges([riskRange])
        .build(),
      SpreadsheetApp.newConditionalFormatRule()
        .whenTextEqualTo('CLEAN')
        .setBackground('#e6f4ea')
        .setFontColor('#137333')
        .setRanges([riskRange])
        .build(),
      SpreadsheetApp.newConditionalFormatRule()
        .whenTextEqualTo('YES')
        .setBackground('#fad2cf')
        .setFontColor('#a50e0e')
        .setBold(true)
        .setRanges([canaryRange, pasteRange])
        .build(),
      SpreadsheetApp.newConditionalFormatRule()
        .whenTextEqualTo('YES')
        .setBackground('#fef0c7')
        .setFontColor('#9a5b00')
        .setBold(true)
        .setRanges([copiedRange])
        .build(),
      SpreadsheetApp.newConditionalFormatRule()
        .whenTextEqualTo('NO')
        .setBackground('#e6f4ea')
        .setFontColor('#137333')
        .setRanges([canaryRange, pasteRange, copiedRange])
        .build(),
      SpreadsheetApp.newConditionalFormatRule()
        .whenTextEqualTo('SHORTLIST')
        .setBackground('#d9f2e1')
        .setFontColor('#14522a')
        .setBold(true)
        .setRanges([decisionRange])
        .build(),
      SpreadsheetApp.newConditionalFormatRule()
        .whenTextEqualTo('MAYBE')
        .setBackground('#fff2cc')
        .setFontColor('#7f6000')
        .setRanges([decisionRange])
        .build(),
      SpreadsheetApp.newConditionalFormatRule()
        .whenTextEqualTo('REJECT')
        .setBackground('#fad2cf')
        .setFontColor('#a50e0e')
        .setRanges([decisionRange])
        .build(),
    ];

    sheet.setConditionalFormatRules(rules);
  }

  ensureDashboardSheet(ss);
  return sheet;
}

function ensureDashboardSheet(ss) {
  let dash = ss.getSheetByName(DASHBOARD_SHEET_NAME);
  if (!dash) {
    dash = ss.insertSheet(DASHBOARD_SHEET_NAME);
  }

  const isEmpty = dash.getLastRow() === 0 || String(dash.getRange(1, 1).getValue()).trim() === '';
  if (!isEmpty) return dash;

  const sRef = "'" + SHEET_NAME + "'";
  const rows = [
    ['ANIME REALM — TECH RECRUITMENT DASHBOARD', ''],
    ['Overview KPIs', 'Count / Value'],
    ['Total Applicants', '=COUNTA(' + sRef + '!A2:A)'],
    ['Submitted Applications', '=COUNTIF(' + sRef + '!C2:C, "SUBMITTED")'],
    ['In-Progress Drafts', '=COUNTIF(' + sRef + '!C2:C, "DRAFT")'],
    ['Shortlisted', '=COUNTIF(' + sRef + '!H2:H, "SHORTLIST")'],
    ['Unreviewed', '=COUNTIF(' + sRef + '!H2:H, "UNREVIEWED")'],
    ['', ''],
    ['Integrity & AI Risk Breakdown', 'Count'],
    ['HIGH RISK', '=COUNTIF(' + sRef + '!D2:D, "HIGH RISK")'],
    ['WATCH', '=COUNTIF(' + sRef + '!D2:D, "WATCH")'],
    ['CLEAN', '=COUNTIF(' + sRef + '!D2:D, "CLEAN")'],
    ['Canary Caught (YES)', '=COUNTIF(' + sRef + '!E2:E, "YES")'],
    ['Paste Flagged (YES)', '=COUNTIF(' + sRef + '!F2:F, "YES")'],
    ['Question Copied (YES)', '=COUNTIF(' + sRef + '!G2:G, "YES")'],
    ['', ''],
    ['Effort Averages (Submitted)', 'Average'],
    ['Avg Duration (min)', '=IFERROR(ROUND(AVERAGEIF(' + sRef + '!C2:C, "SUBMITTED", ' + sRef + '!N2:N), 1), 0)'],
    ['Avg Subjective Words', '=IFERROR(ROUND(AVERAGEIF(' + sRef + '!C2:C, "SUBMITTED", ' + sRef + '!Q2:Q), 0), 0)'],
    ['', ''],
    ['Technical Domain Distribution', 'Applicants'],
  ];

  for (let i = 0; i < DOMAIN_OPTIONS.length; i++) {
    const rowNum = rows.length + 1;
    rows.push([
      DOMAIN_OPTIONS[i],
      '=COUNTIF(' + sRef + '!Z2:Z, "*"&A' + rowNum + '&"*")',
    ]);
  }

  dash.getRange(1, 1, rows.length, 2).setValues(rows);

  dash.getRange(1, 1, 1, 2)
    .setFontWeight('bold')
    .setBackground('#211613')
    .setFontColor('#fbf1dc');
  [2, 9, 17, 21].forEach((r) => {
    dash.getRange(r, 1, 1, 2)
      .setFontWeight('bold')
      .setBackground('#f1e1c2')
      .setFontColor('#211613');
  });

  dash.setColumnWidth(1, 280);
  dash.setColumnWidth(2, 160);
  dash.setFrozenRows(1);

  return dash;
}

function findRowByEmail(sheet, emailLower) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return -1;
  const values = sheet.getRange(2, COL_EMAIL, lastRow - 1, 1).getValues();
  for (let i = 0; i < values.length; i++) {
    if (String(values[i][0] || '').trim().toLowerCase() === emailLower) {
      return i + 2;
    }
  }
  return -1;
}

function normalizeAndValidateAnswers(rawAnswers, isSubmit) {
  const answers = {};
  const source = rawAnswers && typeof rawAnswers === 'object' ? rawAnswers : {};
  const keys = Object.keys(source);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    const v = source[k];
    if (typeof v === 'string') {
      const cleaned = v.trim();
      answers[k] = k === 'regNumber' ? cleaned.toUpperCase() : cleaned;
    } else if (Array.isArray(v)) {
      answers[k] = v;
    }
  }

  if (!isSubmit) {
    return { ok: true, answers: answers };
  }

  const missing = [];
  for (let i = 0; i < REQUIRED_QUESTION_IDS.length; i++) {
    const qId = REQUIRED_QUESTION_IDS[i];
    const val = answers[qId];
    if (qId === 'domains') {
      if (!Array.isArray(val) || val.length === 0) missing.push(qId);
    } else if (typeof val !== 'string' || val.length === 0) {
      missing.push(qId);
    }
  }
  if (missing.length > 0) {
    return {
      ok: false,
      code: 'VALIDATION',
      error: 'Please complete all required questions before submitting (' + missing.length + ' missing).',
    };
  }

  if (typeof answers.fullName === 'string' && answers.fullName.length > 100) {
    return { ok: false, code: 'VALIDATION', error: 'Name must be 100 characters or fewer.' };
  }

  if (typeof answers.regNumber === 'string' && !/^\d{2}[A-Za-z]{3}\d{4}$/.test(answers.regNumber)) {
    return {
      ok: false,
      code: 'VALIDATION',
      error: 'Student ID must match YYXXXNNNN format (e.g. 24BLC1120).',
    };
  }

  if (typeof answers.email === 'string' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(answers.email)) {
    return { ok: false, code: 'VALIDATION', error: 'Please enter a valid contact email address.' };
  }

  if (typeof answers.phone === 'string') {
    const digits = answers.phone.replace(/\D/g, '');
    if (!/^\+?[\d\s().-]+$/.test(answers.phone) || digits.length < 7 || digits.length > 15) {
      return {
        ok: false,
        code: 'VALIDATION',
        error: 'Please enter a valid phone number (7–15 digits).',
      };
    }
  }

  return { ok: true, answers: answers };
}

function detectCanaryHits(answers) {
  const byQuestion = {};
  const parts = [];
  let anyHit = false;

  for (let i = 0; i < CANARY_SPECS.length; i++) {
    const spec = CANARY_SPECS[i];
    const text = typeof answers[spec.id] === 'string' ? answers[spec.id] : '';
    if (!text) continue;

    const hits = [];
    for (let j = 0; j < spec.patterns.length; j++) {
      if (spec.patterns[j].regex.test(text)) {
        hits.push(spec.patterns[j].name);
      }
    }
    if (hits.length > 0) {
      anyHit = true;
      byQuestion[spec.label] = hits;
      parts.push(spec.label + ' [' + hits.join(', ') + ']');
    }
  }

  return {
    anyHit: anyHit,
    matchesSummary: parts.length > 0 ? parts.join(' | ') : 'NONE',
    byQuestion: byQuestion,
  };
}

function summarizeCopyMetrics(copyMetrics) {
  const map = copyMetrics && typeof copyMetrics === 'object' ? copyMetrics : {};
  const parts = [];
  let copiedQuestionCount = 0;

  for (let i = 0; i < SUBJECTIVE_QUESTION_ORDER.length; i++) {
    const q = SUBJECTIVE_QUESTION_ORDER[i];
    const m = map[q.id];
    if (m && Number(m.copyCount) > 0) {
      copiedQuestionCount++;
      parts.push(q.label + ' (' + Number(m.copyCount) + 'x)');
    }
  }

  return {
    anyCopied: copiedQuestionCount > 0,
    copiedQuestionCount: copiedQuestionCount,
    summary: parts.length > 0 ? parts.join(', ') : 'NONE',
  };
}

function countSubjectiveWords(answers) {
  let total = 0;
  for (let i = 0; i < SUBJECTIVE_QUESTION_ORDER.length; i++) {
    const val = answers[SUBJECTIVE_QUESTION_ORDER[i].id];
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (trimmed) {
        total += trimmed.split(/\s+/).length;
      }
    }
  }
  return total;
}

function computeDurationMinutes(firstOpenedAt, endIso) {
  if (!firstOpenedAt || !endIso) return '';
  const startMs = Date.parse(firstOpenedAt);
  const endMs = Date.parse(endIso);
  if (!isFinite(startMs) || !isFinite(endMs) || endMs < startMs) return '';
  return Math.round((endMs - startMs) / 60000);
}

function computeReviewRisk(canaryResult, pasteSummary, copySummary) {
  const flaggedArr = Array.isArray(pasteSummary.flaggedQuestions)
    ? pasteSummary.flaggedQuestions
    : [];
  const flaggedCount = flaggedArr.length;

  let maxPasteRatio = 0;
  const byQ = pasteSummary && pasteSummary.byQuestion && typeof pasteSummary.byQuestion === 'object'
    ? pasteSummary.byQuestion
    : {};
  const qKeys = Object.keys(byQ);
  for (let i = 0; i < qKeys.length; i++) {
    const item = byQ[qKeys[i]];
    if (item && typeof item.pasteRatio === 'number' && item.pasteRatio > maxPasteRatio) {
      maxPasteRatio = item.pasteRatio;
    }
  }

  if (canaryResult.anyHit || flaggedCount >= 2 || maxPasteRatio >= 0.6) {
    return 'HIGH RISK';
  }
  if (flaggedCount === 1 || copySummary.copiedQuestionCount >= 2) {
    return 'WATCH';
  }
  return 'CLEAN';
}

function handleLoad(sheet, user) {
  const rowIdx = findRowByEmail(sheet, user.email);
  if (rowIdx < 0) {
    return jsonOutput({
      ok: true,
      found: false,
      status: null,
      answers: {},
      otherDomainText: '',
      pasteMetrics: {},
      copyMetrics: {},
      firstOpenedAt: null,
      submittedAt: null,
      updatedAt: null,
    });
  }

  const row = sheet.getRange(rowIdx, 1, 1, HEADERS.length).getValues()[0];
  const status = String(row[COL_STATUS - 1] || '').trim().toUpperCase() || null;
  const firstOpenedCell = String(row[COL_FIRST_OPENED - 1] || '').trim() || null;
  const submittedAt = String(row[COL_FIRST_SUBMITTED - 1] || '').trim() || null;
  const updatedAt = String(row[COL_LAST_UPDATED - 1] || '').trim() || null;
  const rawState = String(row[COL_DRAFT_JSON - 1] || '').trim();

  let answers = {};
  let otherDomainText = '';
  let pasteMetrics = {};
  let copyMetrics = {};
  let firstOpenedAt = firstOpenedCell;

  if (rawState) {
    try {
      const parsed = JSON.parse(rawState);
      if (parsed && typeof parsed === 'object') {
        if (parsed.answers && typeof parsed.answers === 'object') answers = parsed.answers;
        if (typeof parsed.otherDomainText === 'string') otherDomainText = parsed.otherDomainText;
        if (parsed.pasteMetrics && typeof parsed.pasteMetrics === 'object') pasteMetrics = parsed.pasteMetrics;
        if (parsed.copyMetrics && typeof parsed.copyMetrics === 'object') copyMetrics = parsed.copyMetrics;
        if (typeof parsed.firstOpenedAt === 'string' && parsed.firstOpenedAt) {
          firstOpenedAt = parsed.firstOpenedAt;
        }
      }
    } catch (err) {
      // Fallback to empty if JSON corrupted
    }
  }

  return jsonOutput({
    ok: true,
    found: true,
    status: status === 'SUBMITTED' ? 'SUBMITTED' : 'DRAFT',
    answers: answers,
    otherDomainText: otherDomainText,
    pasteMetrics: pasteMetrics,
    copyMetrics: copyMetrics,
    firstOpenedAt: firstOpenedAt,
    submittedAt: submittedAt,
    updatedAt: updatedAt,
  });
}

function handleUpsert(sheet, user, body, isSubmit) {
  const validated = normalizeAndValidateAnswers(body.answers, isSubmit);
  if (!validated.ok) {
    return jsonOutput({
      ok: false,
      code: validated.code,
      error: validated.error,
    });
  }

  const answers = validated.answers;
  const otherDomainText = typeof body.otherDomainText === 'string' ? body.otherDomainText : '';
  const pasteMetrics = body.pasteMetrics && typeof body.pasteMetrics === 'object' ? body.pasteMetrics : {};
  const pasteSummary = body.pasteSummary && typeof body.pasteSummary === 'object' ? body.pasteSummary : {};
  const copyMetrics = body.copyMetrics && typeof body.copyMetrics === 'object' ? body.copyMetrics : {};

  const nowIso = new Date().toISOString();
  const rowIdx = findRowByEmail(sheet, user.email);

  let existingStatus = 'DRAFT';
  let reviewerDecision = 'UNREVIEWED';
  let reviewerScore = '';
  let reviewerNotes = '';
  let existingFirstOpenedAt = '';
  let firstSubmittedAt = '';
  let prevRevisions = 0;

  if (rowIdx >= 2) {
    const prevRow = sheet.getRange(rowIdx, 1, 1, HEADERS.length).getValues()[0];
    existingStatus = String(prevRow[COL_STATUS - 1] || 'DRAFT').trim().toUpperCase();
    reviewerDecision = String(prevRow[COL_REVIEWER_DECISION - 1] || '').trim() || 'UNREVIEWED';
    reviewerScore = prevRow[COL_REVIEWER_SCORE - 1] != null ? prevRow[COL_REVIEWER_SCORE - 1] : '';
    reviewerNotes = prevRow[COL_REVIEWER_NOTES - 1] != null ? String(prevRow[COL_REVIEWER_NOTES - 1]) : '';
    existingFirstOpenedAt = String(prevRow[COL_FIRST_OPENED - 1] || '').trim();
    firstSubmittedAt = String(prevRow[COL_FIRST_SUBMITTED - 1] || '').trim();
    prevRevisions = Number(prevRow[COL_REVISIONS - 1] || 0) || 0;
  }

  const incomingOpened = typeof body.firstOpenedAt === 'string' ? body.firstOpenedAt.trim() : '';
  const firstOpenedAt =
    existingFirstOpenedAt && incomingOpened
      ? existingFirstOpenedAt <= incomingOpened
        ? existingFirstOpenedAt
        : incomingOpened
      : existingFirstOpenedAt || incomingOpened || nowIso;

  const nextStatus = isSubmit || existingStatus === 'SUBMITTED' ? 'SUBMITTED' : 'DRAFT';
  const nextSubmittedAt =
    nextStatus === 'SUBMITTED' ? firstSubmittedAt || nowIso : '';

  const durationMin = computeDurationMinutes(
    firstOpenedAt,
    nextSubmittedAt || nowIso
  );
  const revisions = prevRevisions + 1;
  const totalWords = countSubjectiveWords(answers);

  const domainsArr = Array.isArray(answers.domains) ? answers.domains : [];
  const domainsStr = domainsArr.join(', ');
  const otherDomainVal = domainsArr.indexOf('Other') >= 0 ? otherDomainText.trim() : '';

  const anyPasteFlagged = Boolean(pasteSummary.anyFlagged);
  const flaggedList = Array.isArray(pasteSummary.flaggedQuestions)
    ? pasteSummary.flaggedQuestions.join(', ')
    : '';
  const detailsSummary =
    typeof pasteSummary.detailsSummary === 'string' && pasteSummary.detailsSummary
      ? pasteSummary.detailsSummary
      : 'NONE';

  const canaryResult = detectCanaryHits(answers);
  const copySummary = summarizeCopyMetrics(copyMetrics);
  const reviewRisk = computeReviewRisk(canaryResult, pasteSummary, copySummary);

  const draftStateJson = JSON.stringify({
    answers: answers,
    otherDomainText: otherDomainText,
    pasteMetrics: pasteMetrics,
    copyMetrics: copyMetrics,
    firstOpenedAt: firstOpenedAt,
    revisions: revisions,
    integrityRaw: {
      reviewRisk: reviewRisk,
      canaryByQuestion: canaryResult.byQuestion,
      pasteByQuestion: pasteSummary.byQuestion || {},
      copiedQuestions: copySummary.summary,
    },
    updatedAt: nowIso,
  });

  const rowValues = [
    user.email,
    safeCell(user.name),
    nextStatus,
    reviewRisk,
    canaryResult.anyHit ? 'YES' : 'NO',
    anyPasteFlagged ? 'YES' : 'NO',
    copySummary.anyCopied ? 'YES' : 'NO',
    reviewerDecision,
    reviewerScore,
    reviewerNotes,
    firstOpenedAt,
    nextSubmittedAt,
    nowIso,
    durationMin,
    revisions,
    Number(body.answeredCount || 0),
    totalWords,
    safeCell(answers.fullName),
    safeCell(answers.regNumber),
    safeCell(answers.yearBranch),
    safeCell(answers.email),
    safeCell(answers.phone),
    safeCell(answers.github),
    safeCell(answers.linkedin),
    safeCell(answers.portfolio),
    safeCell(domainsStr),
    safeCell(otherDomainVal),
    safeCell(answers.techStack),
    safeCell(answers.favoriteTech),
    safeCell(answers.project),
    safeCell(answers.editorialDesign),
    safeCell(answers.pokehuntQr),
    safeCell(answers.gitConflict),
    safeCell(answers.aiUsage),
    safeCell(answers.newTechApproach),
    safeCell(answers.hardProblem),
    safeCell(answers.whyJoin),
    safeCell(answers.weeklyTime),
    safeCell(answers.anythingElse),
    safeCell(canaryResult.matchesSummary),
    flaggedList || 'NONE',
    safeCell(detailsSummary),
    safeCell(copySummary.summary),
    draftStateJson,
  ];

  if (rowIdx >= 2) {
    sheet.getRange(rowIdx, 1, 1, HEADERS.length).setValues([rowValues]);
  } else {
    sheet.appendRow(rowValues);
  }

  return jsonOutput({
    ok: true,
    status: nextStatus,
    submittedAt: nextSubmittedAt || null,
    updatedAt: nowIso,
  });
}

/**
 * Verifies a Google Identity Services ID token (JWT) via Google's tokeninfo endpoint
 * and enforces audience + @vitstudent.ac.in domain membership.
 */
function verifyGoogleIdToken(idToken) {
  const expectedClientId = (
    PropertiesService.getScriptProperties().getProperty('GOOGLE_CLIENT_ID') || ''
  ).trim();

  if (!expectedClientId) {
    return {
      ok: false,
      code: 'SERVER',
      error: 'Apps Script Script Property GOOGLE_CLIENT_ID is not configured.',
    };
  }

  let response;
  try {
    response = UrlFetchApp.fetch(
      'https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken),
      { muteHttpExceptions: true }
    );
  } catch (err) {
    return {
      ok: false,
      code: 'SERVER',
      error: 'Could not reach Google token verification service.',
    };
  }

  if (response.getResponseCode() !== 200) {
    return {
      ok: false,
      code: 'AUTH_EXPIRED',
      error: 'Your Google sign-in session expired. Please sign in again.',
    };
  }

  let info;
  try {
    info = JSON.parse(response.getContentText());
  } catch (err) {
    return { ok: false, code: 'AUTH_EXPIRED', error: 'Invalid token verification response.' };
  }

  if (!info || typeof info !== 'object') {
    return { ok: false, code: 'AUTH_EXPIRED', error: 'Invalid token verification response.' };
  }

  if (String(info.aud || '').trim() !== expectedClientId) {
    return { ok: false, code: 'AUTH_EXPIRED', error: 'Token audience mismatch.' };
  }

  const expSec = Number(info.exp || 0);
  if (!expSec || expSec <= Math.floor(Date.now() / 1000)) {
    return { ok: false, code: 'AUTH_EXPIRED', error: 'Your Google sign-in token expired.' };
  }

  const emailVerified = info.email_verified === true || info.email_verified === 'true';
  const email = String(info.email || '').trim().toLowerCase();
  const hd = String(info.hd || '').trim().toLowerCase();

  if (!emailVerified || !email.endsWith('@' + ALLOWED_DOMAIN) || (hd && hd !== ALLOWED_DOMAIN)) {
    return {
      ok: false,
      code: 'DOMAIN_REJECTED',
      error: 'Only @' + ALLOWED_DOMAIN + ' Google accounts are permitted.',
    };
  }

  return {
    ok: true,
    user: {
      email: email,
      name: String(info.name || email.split('@')[0]).trim(),
      sub: String(info.sub || ''),
    },
  };
}

/**
 * Neutralizes spreadsheet formula injection (=, +, -, @) while preserving text
 * cleanly for both Google Sheets viewing and Excel (.xlsx) export.
 */
function safeCell(value) {
  const str = typeof value === 'string' ? value.trim() : value == null ? '' : String(value);
  if (!str) return '';
  if (/^[=+\-@]/.test(str)) {
    return "'" + str;
  }
  return str;
}

function jsonOutput(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}
