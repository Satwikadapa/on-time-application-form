/**
 * On Time - Application Records
 * Sync service for the local application form app.
 *
 * What it does
 *  - POST {token, action:'upsert', record, photo?}  -> writes one record into the sheet
 *  - GET  ?action=ping&token=...                    -> health check
 *  - GET  ?action=list&token=...&since=<ms>         -> records changed after <ms>
 *
 * The sync key is NOT stored in this file. Run setupSyncKey() once from the
 * editor: it makes a long random key, keeps it in Script Properties and shows it
 * in the execution log. Copy that key into the app's Settings on the office PC.
 * Nothing can read or write this sheet without it.
 *
 * Rows typed or edited directly in the sheet are detected by comparing a
 * fingerprint of the row with the last one this script wrote, so an edit made
 * in the sheet comes back to the office PC on the next sync.
 */

var SPREADSHEET_ID = '';   // paste your Google Sheet id here
var SHEET_NAME = 'Applications';
var SYNC_SHEET = 'Sync';
var KEY_PROPERTY = 'SYNC_KEY';
var PHOTO_FOLDER = 'On Time - Applicant Photos';
var UPLOAD_PHOTOS = true;   // save applicant photos into Google Drive
var SHARE_PHOTOS = false;   // photo links stay private to this account unless turned on
var TZ = 'Asia/Kolkata';
var MAX_RECORDS_PER_PULL = 500;

var COLS = [
  { k: 'appNo',          label: 'App No',                     w: 120 },
  { k: 'refNo',          label: 'Ref No',                     w: 100 },
  { k: 'date',           label: 'Date',                       w: 95  },
  { k: 'destination',    label: 'Destination',                w: 95  },
  { k: 'post',           label: 'Post Applied For',           w: 170 },
  { k: 'salary',         label: 'Monthly Salary (KD)',        w: 110 },
  { k: 'contract',       label: 'Contract Period',            w: 110 },
  { k: 'name',           label: 'Full Name',                  w: 190 },
  { k: 'mobile',         label: 'Mobile',                     w: 120 },
  { k: 'nationality',    label: 'Nationality',                w: 110 },
  { k: 'religion',       label: 'Religion',                   w: 100 },
  { k: 'dob',            label: 'Date of Birth',              w: 105 },
  { k: 'age',            label: 'Age',                        w: 55  },
  { k: 'pob',            label: 'Place of Birth',             w: 140 },
  { k: 'marital',        label: 'Marital Status',             w: 110 },
  { k: 'children',       label: 'No. of Children',            w: 90  },
  { k: 'weight',         label: 'Weight',                     w: 80  },
  { k: 'height',         label: 'Height',                     w: 80  },
  { k: 'complexion',     label: 'Complexion',                 w: 100 },
  { k: 'education',      label: 'Educational Qualification',  w: 160 },
  { k: 'enR',            label: 'English Read',               w: 90  },
  { k: 'enW',            label: 'English Write',              w: 90  },
  { k: 'enS',            label: 'English Speak',              w: 90  },
  { k: 'arR',            label: 'Arabic Read',                w: 90  },
  { k: 'arW',            label: 'Arabic Write',               w: 90  },
  { k: 'arS',            label: 'Arabic Speak',               w: 90  },
  { k: 'prevCountry',    label: 'Previous Country',           w: 130 },
  { k: 'prevPeriod',     label: 'Previous Period',            w: 120 },
  { k: 'wxCleaning',     label: 'Cleaning',                   w: 85  },
  { k: 'wxWashing',      label: 'Washing',                    w: 85  },
  { k: 'wxDriving',      label: 'Driving',                    w: 85  },
  { k: 'wxNursing',      label: 'Nursing',                    w: 85  },
  { k: 'wxCooking',      label: 'Cooking',                    w: 85  },
  { k: 'wxBaby',         label: 'Baby Sitting',               w: 95  },
  { k: 'passportNo',     label: 'Passport No',                w: 130 },
  { k: 'passportIssue',  label: 'Passport Date of Issue',     w: 115 },
  { k: 'passportExpiry', label: 'Passport Date of Expiry',    w: 115 },
  { k: 'passportPlace',  label: 'Passport Place of Issue',    w: 140 },
  { k: 'remarks',        label: 'Remarks',                    w: 260 },
  { k: 'status',         label: 'Status',                     w: 90  },
  { k: 'photoLink',      label: 'Photo Link',                 w: 200 },
  { k: 'createdAt',      label: 'Created At',                 w: 140 },
  { k: 'updatedAt',      label: 'Updated At',                 w: 140 }
];

/* columns that the script owns - never part of the change fingerprint */
var META_KEYS = { updatedAt: 1, photoLink: 1 };

/* ------------------------------------------------------------------ */
/*  entry points                                                       */
/* ------------------------------------------------------------------ */

function doGet(e) {
  var p = (e && e.parameter) || {};
  var cb = p.callback || '';
  if (!keyOk(p.token)) return reply({ ok: false, error: 'Wrong sync key' }, cb);
  var action = p.action || 'ping';
  if (action === 'ping') {
    ensureSheets();
    return reply({ ok: true, service: 'On Time sync', time: new Date().toISOString() }, cb);
  }
  if (action === 'list') {
    return reply(listSince(Number(p.since) || 0), cb);
  }
  return reply({ ok: false, error: 'Unknown action' }, cb);
}

function doPost(e) {
  var body;
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return reply({ ok: false, error: 'Bad request' });
  }
  if (!body || !keyOk(body.token)) return reply({ ok: false, error: 'Wrong sync key' });
  if (body.action === 'upsert') {
    if (!body.record || !body.record.appNo) return reply({ ok: false, error: 'Record has no application number' });
    return reply(upsert(body.record, body.photo));
  }
  return reply({ ok: false, error: 'Unknown action' });
}

/* run this once from the editor if you want the sheet set up by hand */
function setupSheet() {
  ensureSheets();
}

/* ------------------------------------------------------------------ */
/*  sync key                                                           */
/* ------------------------------------------------------------------ */

/**
 * Run this ONCE from the editor (function dropdown -> setupSyncKey -> Run).
 * It makes a long random key, stores it in this project's Script Properties
 * and prints it in the execution log. Copy it into the app's Settings.
 * Running it again makes a new key and the old one stops working.
 */
function setupSyncKey() {
  var key = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  PropertiesService.getScriptProperties().setProperty(KEY_PROPERTY, key);
  Logger.log('Sync key (paste this into the app Settings on the office PC): ' + key);
  return key;
}

/** Show the current key again without changing it. */
function showSyncKey() {
  var key = PropertiesService.getScriptProperties().getProperty(KEY_PROPERTY);
  Logger.log(key ? 'Sync key: ' + key : 'No key yet. Run setupSyncKey first.');
  return key || '';
}

function keyOk(token) {
  var stored = PropertiesService.getScriptProperties().getProperty(KEY_PROPERTY);
  if (!stored || !token) return false;
  var a = String(stored), b = String(token);
  if (a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/* ------------------------------------------------------------------ */
/*  sheet plumbing                                                     */
/* ------------------------------------------------------------------ */

function reply(obj, callback) {
  if (callback) {
    return ContentService
      .createTextOutput(callback + '(' + JSON.stringify(obj) + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function ensureSheets() {
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  var sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) sh = ss.insertSheet(SHEET_NAME);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, COLS.length).setValues([COLS.map(function (c) { return c.label; })]);
    sh.getRange(1, 1, 1, COLS.length)
      .setFontWeight('bold').setBackground('#1f3f8f').setFontColor('#ffffff');
    sh.setFrozenRows(1);
    for (var i = 0; i < COLS.length; i++) sh.setColumnWidth(i + 1, COLS[i].w || 120);
  }
  var sy = ss.getSheetByName(SYNC_SHEET);
  if (!sy) {
    sy = ss.insertSheet(SYNC_SHEET);
    sy.appendRow(['App No', 'Fingerprint', 'Updated Ms']);
  }
  try { if (!sy.isSheetHidden()) sy.hideSheet(); } catch (err) {}
  return { ss: ss, sh: sh, sy: sy };
}

function colIndex(key) {
  for (var i = 0; i < COLS.length; i++) if (COLS[i].k === key) return i + 1;
  return 0;
}

function cellText(v) {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return Utilities.formatDate(v, TZ, 'dd/MM/yyyy');
  return String(v);
}

function readRows(sh) {
  var last = sh.getLastRow();
  if (last < 2) return [];
  var vals = sh.getRange(2, 1, last - 1, COLS.length).getValues();
  var out = [];
  for (var i = 0; i < vals.length; i++) {
    var row = vals[i];
    var rec = { _row: i + 2 };
    for (var j = 0; j < COLS.length; j++) rec[COLS[j].k] = cellText(row[j]);
    if (rec.appNo) out.push(rec);
  }
  return out;
}

function readMeta(sy) {
  var map = {};
  var last = sy.getLastRow();
  if (last < 2) return map;
  var vals = sy.getRange(2, 1, last - 1, 3).getValues();
  for (var i = 0; i < vals.length; i++) {
    var k = String(vals[i][0] || '');
    if (k) map[k] = { hash: String(vals[i][1] || ''), ms: Number(vals[i][2] || 0) };
  }
  return map;
}

function writeMeta(sy, map) {
  var rows = [];
  for (var k in map) rows.push([k, map[k].hash, map[k].ms]);
  var maxRows = Math.max(sy.getMaxRows() - 1, 1);
  sy.getRange(2, 1, maxRows, 3).clearContent();
  if (rows.length) sy.getRange(2, 1, rows.length, 3).setValues(rows);
}

function fingerprint(rec) {
  var parts = [];
  for (var i = 0; i < COLS.length; i++) {
    var k = COLS[i].k;
    if (META_KEYS[k]) continue;
    parts.push(String(rec[k] === undefined || rec[k] === null ? '' : rec[k]));
  }
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, parts.join('\u0001'), Utilities.Charset.UTF_8);
  var hex = '';
  for (var j = 0; j < digest.length; j++) {
    var b = (digest[j] & 0xFF).toString(16);
    hex += b.length === 1 ? '0' + b : b;
  }
  return hex;
}

function isoFromMs(ms) {
  return new Date(ms).toISOString();
}

/* ------------------------------------------------------------------ */
/*  push                                                               */
/* ------------------------------------------------------------------ */

function upsert(rec, photo) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return { ok: false, error: 'The sheet is busy, try again' };
  try {
    var s = ensureSheets();
    var rows = readRows(s.sh);
    var meta = readMeta(s.sy);

    var updatedMs = Date.parse(rec.updatedAt) || Date.now();
    var createdMs = Date.parse(rec.createdAt) || updatedMs;
    var photoLink = rec.photoLink || '';
    var photoSaved = false;

    if (photo && photo.dataUrl) {
      var link = savePhoto(rec.appNo, photo.dataUrl);
      if (link) { photoLink = link; photoSaved = true; }
    }

    rec.photoLink = photoLink;
    rec.updatedAt = Utilities.formatDate(new Date(updatedMs), TZ, 'dd/MM/yyyy HH:mm:ss');
    rec.createdAt = Utilities.formatDate(new Date(createdMs), TZ, 'dd/MM/yyyy HH:mm:ss');
    if (!rec.status) rec.status = 'Active';

    var values = [];
    for (var i = 0; i < COLS.length; i++) values.push(rec[COLS[i].k] === undefined ? '' : rec[COLS[i].k]);

    var target = -1;
    for (var r = 0; r < rows.length; r++) if (rows[r].appNo === rec.appNo) { target = rows[r]._row; break; }

    if (target > 0) s.sh.getRange(target, 1, 1, COLS.length).setValues([values]);
    else s.sh.appendRow(values);

    var stored = {};
    for (var k in rec) stored[k] = rec[k];
    stored.updatedAt = '';
    stored.photoLink = '';
    meta[rec.appNo] = { hash: fingerprint(stored), ms: updatedMs };
    writeMeta(s.sy, meta);

    return {
      ok: true,
      action: target > 0 ? 'updated' : 'inserted',
      appNo: rec.appNo,
      photoLink: photoLink,
      photoSaved: photoSaved,
      serverMs: Date.now()
    };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  } finally {
    lock.releaseLock();
  }
}

function savePhoto(appNo, dataUrl) {
  if (!UPLOAD_PHOTOS) return '';
  try {
    var m = /^data:image\/([a-zA-Z+]+);base64,(.*)$/.exec(dataUrl);
    if (!m) return '';
    var bytes = Utilities.base64Decode(m[2]);
    var blob = Utilities.newBlob(bytes, 'image/' + m[1], appNo + '.jpg');

    var folder;
    var folders = DriveApp.getFoldersByName(PHOTO_FOLDER);
    folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(PHOTO_FOLDER);

    var existing = folder.getFilesByName(appNo + '.jpg');
    while (existing.hasNext()) existing.next().setTrashed(true);

    var file = folder.createFile(blob);
    if (SHARE_PHOTOS) {
      try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}
    }
    return file.getUrl();
  } catch (err) {
    return '';
  }
}

/* ------------------------------------------------------------------ */
/*  pull                                                               */
/* ------------------------------------------------------------------ */

function listSince(sinceMs) {
  var s = ensureSheets();
  var rows = readRows(s.sh);
  var meta = readMeta(s.sy);
  var now = Date.now();
  var changedRows = [];
  var metaDirty = false;
  var out = [];

  for (var i = 0; i < rows.length; i++) {
    var rec = rows[i];
    var fp = fingerprint(rec);
    var m = meta[rec.appNo];

    if (!m) {
      // a row typed straight into the sheet
      m = meta[rec.appNo] = { hash: fp, ms: now };
      metaDirty = true;
      changedRows.push(rec);
    } else if (m.hash !== fp) {
      // somebody edited the row in the sheet
      m.hash = fp;
      m.ms = now;
      metaDirty = true;
      changedRows.push(rec);
    }

    if (!sinceMs || m.ms > sinceMs) out.push(recordOut(rec, m.ms));
  }

  if (changedRows.length) {
    var col = colIndex('updatedAt');
    for (var j = 0; j < changedRows.length; j++) {
      var r = changedRows[j];
      var ms = meta[r.appNo].ms;
      s.sh.getRange(r._row, col).setValue(Utilities.formatDate(new Date(ms), TZ, 'dd/MM/yyyy HH:mm:ss'));
    }
  }
  if (metaDirty) writeMeta(s.sy, meta);

  if (out.length > MAX_RECORDS_PER_PULL) out = out.slice(0, MAX_RECORDS_PER_PULL);
  return { ok: true, serverTime: new Date().toISOString(), serverMs: now, records: out };
}

function recordOut(rec, ms) {
  var o = {};
  for (var i = 0; i < COLS.length; i++) {
    var k = COLS[i].k;
    o[k] = rec[k] === undefined ? '' : rec[k];
  }
  o.updatedAt = isoFromMs(ms);
  if (!o.status) o.status = 'Active';
  return o;
}
