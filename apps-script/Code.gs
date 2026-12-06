/**
 * Anime Realm - Technical Team Recruitment
 * Google Apps Script Web App Backend (Google Sheets -> Excel .xlsx ready)
 *
 * Setup:
 * 1. Create a Google Sheet -> Extensions -> Apps Script -> paste this file into Code.gs.
 * 2. Project Settings -> Script Properties -> Add property:
 *      Key:   GOOGLE_CLIENT_ID
 *      Value: <your-oauth-client-id>.apps.googleusercontent.com
 * 3. (Optional) Run setupSheet() once from the editor to format headers immediately.
 * 4. Deploy -> New deployment -> Web app:
 *      Execute as: Me
 *      Who has access: Anyone
 * 5. Copy the Web App URL into NEXT_PUBLIC_APPS_SCRIPT_URL.
 */

const SHEET_NAME = 'Applications';
const ALLOWED_DOMAIN = 'vitstudent.ac.in';

const HEADERS = [
  // Metadata (Cols 1-6)
  'Google Email',
  'Google Name',
  'Status',
  'First Submitted At',
  'Last Updated At',
  'Answered Count',
  // Section A: Personal Info (Cols 7-14)
  'Q1 Full Name',
  'Q2 Reg Number',
  'Q3 Year & Branch',
  'Q4 Contact Email',
  'Q5 Phone',
  'Q6 GitHub',
  'Q7 LinkedIn',
  'Q8 Portfolio',
  // Section B: Technical Background (Cols 15-19)
  'Q9 Technical Domains',
  'Q9b Other Domain',
  'Q10 Tech Stack',
  'Q11 Favorite Tech',
  'Q12 Project',
  // Section C: Practical Problem-Solving (Cols 20-22)
  'Q13 Editorial Design',
  'Q14 PokeHunt QR',
  'Q15 Git Conflict',
  // Section D: Learning & Collaboration (Cols 23-28)
  'Q16 AI Usage',
  'Q17 New Tech Approach',
  'Q18 Hard Problem',
  'Q19 Why Join',
  'Q20 Weekly Time',
  'Q21 Anything Else',
  // Paste / Integrity Telemetry (Cols 29-32)
  'Paste Flagged',
  'Flagged Questions',
  'Paste Details',
  'Paste Raw JSON',
  // Hidden Lossless State Column for Cross-Device Draft Restore (Col 33)
  'Draft State JSON',
];

const COL_EMAIL = 1;
const COL_STATUS = 3;
const COL_FIRST_SUBMITTED = 4;
const COL_PASTE_FLAGGED = 29;
const COL_DRAFT_JSON = 33;

const REQUIRED_QUESTION_IDS = [
  'fullName',
  'regNumber',
  'yearBranch',
  'email',
  'phone',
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

/**
 * Main JSON API endpoint (POST with text/plain CORS simple request).
 */
function doPost(e) {
  let body;
  try {
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    body = JSON.parse(raw);
  } catch (err) {
    return jsonOutput({ ok: false, code: 'VALIDATION', error: 'Invalid JSON request body.' });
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

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
  } catch (err) {
    return jsonOutput({ ok: false, code: 'SERVER', error: 'Server is busy. Please retry in a moment.' });
  }

  try {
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
    return jsonOutput({
      ok: false,
      code: 'SERVER',
      error: err && err.message ? err.message : 'Unexpected server error.',
    });
  } finally {
    lock.releaseLock();
  }
}

/**
 * Run this once manually from the Apps Script editor if you want to inspect
 * the formatted sheet before the first student logs in.
 */
function setupSheet() {
  getOrCreateSheet();
}

function getOrCreateSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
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
    sheet.setRowHeight(1, 34);
    sheet.setFrozenRows(1);
    sheet.setFrozenColumns(3);

    // Hide lossless Draft State JSON column so reviewers see a clean Excel-ready table
    sheet.hideColumns(COL_DRAFT_JSON);

    // Helpful default column widths
    sheet.setColumnWidth(1, 240);
    sheet.setColumnWidth(2, 180);
    sheet.setColumnWidth(3, 110);
    sheet.setColumnWidth(4, 170);
    sheet.setColumnWidth(5, 170);
    sheet.setColumnWidth(COL_PASTE_FLAGGED, 120);
    sheet.setColumnWidth(COL_PASTE_FLAGGED + 1, 160);
    sheet.setColumnWidth(COL_PASTE_FLAGGED + 2, 340);

    // Conditional formatting for Status and Paste Flagged columns
    const statusRange = sheet.getRange(2, COL_STATUS, 2000, 1);
    const pasteRange = sheet.getRange(2, COL_PASTE_FLAGGED, 2000, 1);

    const submittedRule = SpreadsheetApp.newConditionalFormatRule()
      .whenTextEqualTo('SUBMITTED')
      .setBackground('#d9f2e1')
      .setFontColor('#14522a')
      .setBold(true)
      .setRanges([statusRange])
      .build();

    const draftRule = SpreadsheetApp.newConditionalFormatRule()
      .whenTextEqualTo('DRAFT')
      .setBackground('#fff2cc')
      .setFontColor('#7f6000')
      .setRanges([statusRange])
      .build();

    const pasteYesRule = SpreadsheetApp.newConditionalFormatRule()
      .whenTextEqualTo('YES')
      .setBackground('#fad2cf')
      .setFontColor('#a50e0e')
      .setBold(true)
      .setRanges([pasteRange])
      .build();

    const pasteNoRule = SpreadsheetApp.newConditionalFormatRule()
      .whenTextEqualTo('NO')
      .setBackground('#e6f4ea')
      .setFontColor('#137333')
      .setRanges([pasteRange])
      .build();

    sheet.setConditionalFormatRules([submittedRule, draftRule, pasteYesRule, pasteNoRule]);
  }

  return sheet;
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
      submittedAt: null,
      updatedAt: null,
    });
  }

  const row = sheet.getRange(rowIdx, 1, 1, HEADERS.length).getValues()[0];
  const status = String(row[COL_STATUS - 1] || '').trim().toUpperCase() || null;
  const submittedAt = String(row[COL_FIRST_SUBMITTED - 1] || '').trim() || null;
  const updatedAt = String(row[4] || '').trim() || null;
  const rawState = String(row[COL_DRAFT_JSON - 1] || '').trim();

  let answers = {};
  let otherDomainText = '';
  let pasteMetrics = {};

  if (rawState) {
    try {
      const parsed = JSON.parse(rawState);
      if (parsed && typeof parsed === 'object') {
        if (parsed.answers && typeof parsed.answers === 'object') answers = parsed.answers;
        if (typeof parsed.otherDomainText === 'string') otherDomainText = parsed.otherDomainText;
        if (parsed.pasteMetrics && typeof parsed.pasteMetrics === 'object') pasteMetrics = parsed.pasteMetrics;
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
    submittedAt: submittedAt,
    updatedAt: updatedAt,
  });
}

function handleUpsert(sheet, user, body, isSubmit) {
  const answers = body.answers && typeof body.answers === 'object' ? body.answers : {};
  const otherDomainText = typeof body.otherDomainText === 'string' ? body.otherDomainText : '';
  const pasteMetrics = body.pasteMetrics && typeof body.pasteMetrics === 'object' ? body.pasteMetrics : {};
  const pasteSummary = body.pasteSummary && typeof body.pasteSummary === 'object' ? body.pasteSummary : {};

  if (isSubmit) {
    const missing = [];
    for (let i = 0; i < REQUIRED_QUESTION_IDS.length; i++) {
      const qId = REQUIRED_QUESTION_IDS[i];
      const val = answers[qId];
      if (qId === 'domains') {
        if (!Array.isArray(val) || val.length === 0) missing.push(qId);
      } else if (typeof val !== 'string' || val.trim().length === 0) {
        missing.push(qId);
      }
    }
    if (missing.length > 0) {
      return jsonOutput({
        ok: false,
        code: 'VALIDATION',
        error: 'Please complete all required questions before submitting (' + missing.length + ' missing).',
      });
    }
  }

  const nowIso = new Date().toISOString();
  const rowIdx = findRowByEmail(sheet, user.email);

  let existingStatus = 'DRAFT';
  let firstSubmittedAt = '';
  if (rowIdx >= 2) {
    const prevMeta = sheet.getRange(rowIdx, COL_STATUS, 1, 2).getValues()[0];
    existingStatus = String(prevMeta[0] || 'DRAFT').trim().toUpperCase();
    firstSubmittedAt = String(prevMeta[1] || '').trim();
  }

  const nextStatus = isSubmit || existingStatus === 'SUBMITTED' ? 'SUBMITTED' : 'DRAFT';
  const nextSubmittedAt =
    nextStatus === 'SUBMITTED' ? firstSubmittedAt || nowIso : '';

  const domainsArr = Array.isArray(answers.domains) ? answers.domains : [];
  const domainsStr = domainsArr.join(', ');
  const otherDomainVal = domainsArr.indexOf('Other') >= 0 ? otherDomainText.trim() : '';

  const anyFlagged = Boolean(pasteSummary.anyFlagged);
  const flaggedList = Array.isArray(pasteSummary.flaggedQuestions)
    ? pasteSummary.flaggedQuestions.join(', ')
    : '';
  const detailsSummary =
    typeof pasteSummary.detailsSummary === 'string' && pasteSummary.detailsSummary
      ? pasteSummary.detailsSummary
      : 'NONE';
  const pasteRawJson = JSON.stringify(pasteSummary.byQuestion || {});

  const draftStateJson = JSON.stringify({
    answers: answers,
    otherDomainText: otherDomainText,
    pasteMetrics: pasteMetrics,
    updatedAt: nowIso,
  });

  const rowValues = [
    user.email,
    safeCell(user.name),
    nextStatus,
    nextSubmittedAt,
    nowIso,
    Number(body.answeredCount || 0),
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
    anyFlagged ? 'YES' : 'NO',
    flaggedList || 'NONE',
    safeCell(detailsSummary),
    pasteRawJson,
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
