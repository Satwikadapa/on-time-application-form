/* ============================================================
   On Time - Application Records
   Local-first form app with two-way Google Sheet sync
   ============================================================ */
'use strict';

/* ---------------- columns (must match Code.gs) ---------------- */
var COLS = [
  { k: 'appNo',         label: 'App No',                      w: 14 },
  { k: 'refNo',         label: 'Ref No',                      w: 10 },
  { k: 'date',          label: 'Date',                        w: 11 },
  { k: 'destination',   label: 'Destination',                 w: 11 },
  { k: 'post',          label: 'Post Applied For',            w: 18 },
  { k: 'salary',        label: 'Monthly Salary (KD)',         w: 12 },
  { k: 'contract',      label: 'Contract Period',             w: 13 },
  { k: 'name',          label: 'Full Name',                   w: 26 },
  { k: 'mobile',        label: 'Mobile',                      w: 14 },
  { k: 'nationality',   label: 'Nationality',                 w: 13 },
  { k: 'religion',      label: 'Religion',                    w: 11 },
  { k: 'dob',           label: 'Date of Birth',               w: 12 },
  { k: 'age',           label: 'Age',                         w: 6 },
  { k: 'pob',           label: 'Place of Birth',              w: 15 },
  { k: 'marital',       label: 'Marital Status',              w: 12 },
  { k: 'children',      label: 'No. of Children',             w: 9 },
  { k: 'weight',        label: 'Weight',                      w: 8 },
  { k: 'height',        label: 'Height',                      w: 8 },
  { k: 'complexion',    label: 'Complexion',                  w: 11 },
  { k: 'education',     label: 'Educational Qualification',   w: 20 },
  { k: 'enR',           label: 'English Read',                w: 9 },
  { k: 'enW',           label: 'English Write',               w: 9 },
  { k: 'enS',           label: 'English Speak',               w: 9 },
  { k: 'arR',           label: 'Arabic Read',                 w: 9 },
  { k: 'arW',           label: 'Arabic Write',                w: 9 },
  { k: 'arS',           label: 'Arabic Speak',                w: 9 },
  { k: 'prevCountry',   label: 'Previous Country',            w: 15 },
  { k: 'prevPeriod',    label: 'Previous Period',             w: 13 },
  { k: 'wxCleaning',    label: 'Cleaning',                    w: 9 },
  { k: 'wxWashing',     label: 'Washing',                     w: 9 },
  { k: 'wxDriving',     label: 'Driving',                     w: 9 },
  { k: 'wxNursing',     label: 'Nursing',                     w: 9 },
  { k: 'wxCooking',     label: 'Cooking',                     w: 9 },
  { k: 'wxBaby',        label: 'Baby Sitting',                w: 9 },
  { k: 'passportNo',    label: 'Passport No',                 w: 15 },
  { k: 'passportIssue', label: 'Passport Date of Issue',      w: 13 },
  { k: 'passportExpiry',label: 'Passport Date of Expiry',     w: 13 },
  { k: 'passportPlace', label: 'Passport Place of Issue',     w: 15 },
  { k: 'remarks',       label: 'Remarks',                     w: 34 },
  { k: 'status',        label: 'Status',                      w: 9 },
  { k: 'photoLink',     label: 'Photo Link',                  w: 34 },
  { k: 'createdAt',     label: 'Created At',                  w: 20 },
  { k: 'updatedAt',     label: 'Updated At',                  w: 20 }
];

var LS_SETTINGS = 'ontime.settings.v1';
var LS_RECORDS  = 'ontime.records.v1';
var TEXT_KEYS = COLS.map(function (c) { return c.k; }).filter(function (k) {
  return ['status', 'photoLink', 'createdAt', 'updatedAt'].indexOf(k) < 0;
});
var CHECK_KEYS = ['enR','enW','enS','arR','arW','arS','wxCleaning','wxWashing','wxDriving','wxNursing','wxCooking','wxBaby'];

var state = { editId: null, formDirty: false, records: [], settings: null, busy: false };

/* ---------------- small helpers ---------------- */
function $(id) { return document.getElementById(id); }
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function pad(n) { return (n < 10 ? '0' : '') + n; }
function todayDMY() {
  var d = new Date();
  return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear();
}
function isoNow() {
  var off = (state.settings && state.settings.serverOffset) || 0;
  return new Date(Date.now() + off).toISOString();
}
function pretty(iso) {
  if (!iso) return '';
  var d = new Date(iso);
  if (isNaN(d)) return '';
  return d.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
function toast(msg) {
  var t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(function () { t.classList.remove('show'); }, 2600);
}
function download(name, blob) {
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}

/* ---------------- records ---------------- */
function blankRecord() {
  var r = {};
  COLS.forEach(function (c) { r[c.k] = ''; });
  r.date = todayDMY();
  r.destination = 'KUWAIT';
  r.contract = 'Two Years';
  r.status = 'Active';
  r.photo = '';
  r.photoDirty = false;
  r.syncedAt = '';
  r.syncError = '';
  return r;
}
function normalize(r) {
  var out = blankRecord();
  COLS.forEach(function (c) { if (r[c.k] !== undefined && r[c.k] !== null) out[c.k] = String(r[c.k]); });
  out.photo = r.photo || '';
  out.photoDirty = !!r.photoDirty;
  out.syncedAt = r.syncedAt || '';
  out.syncError = r.syncError || '';
  if (!out.status) out.status = 'Active';
  if (!out.createdAt) out.createdAt = isoNow();
  if (!out.updatedAt) out.updatedAt = out.createdAt;
  return out;
}
function loadRecords() {
  try {
    var raw = localStorage.getItem(LS_RECORDS);
    var arr = raw ? JSON.parse(raw) : [];
    state.records = (Array.isArray(arr) ? arr : []).map(normalize);
  } catch (e) { state.records = []; }
}
function persist() {
  try {
    localStorage.setItem(LS_RECORDS, JSON.stringify(state.records));
    return true;
  } catch (e) {
    toast('This PC is out of space for more records. Export a backup and delete old records.');
    return false;
  }
}
function activeRecords() {
  return state.records.filter(function (r) { return r.status !== 'Deleted'; });
}
function byId(id) {
  for (var i = 0; i < state.records.length; i++) if (state.records[i].appNo === id) return state.records[i];
  return null;
}
function nextAppNo() {
  var y = new Date().getFullYear();
  var max = 0;
  state.records.forEach(function (r) {
    var m = /^OT-(\d{4})-(\d+)$/.exec(r.appNo || '');
    if (m && Number(m[1]) === y) max = Math.max(max, Number(m[2]));
  });
  return 'OT-' + y + '-' + ('000' + (max + 1)).slice(-4);
}

/* ---------------- settings ---------------- */
function defaultSettings() {
  return {
    url: '',
    sheetUrl: '',
    token: '',
    syncEnabled: true, lastPullMs: 0, serverOffset: 0, lastSyncAt: ''
  };
}
function loadSettings() {
  var s = defaultSettings();
  try {
    var raw = localStorage.getItem(LS_SETTINGS);
    if (raw) Object.assign(s, JSON.parse(raw));
  } catch (e) {}
  state.settings = s;
  return s;
}
function saveSettings() {
  localStorage.setItem(LS_SETTINGS, JSON.stringify(state.settings));
}

/* ============================================================
   THE FORM (one template, two modes: edit / print)
   ============================================================ */
function sheetHtml(d, mode) {
  var edit = mode === 'edit';
  function v(key, cls, ph) {
    var val = d[key] == null ? '' : d[key];
    if (!edit) return '<span class="cellv">' + esc(val) + '</span>';
    return '<input class="f ' + (cls || '') + '" data-k="' + key + '" value="' + esc(val) +
           '" placeholder="' + esc(ph || '') + '" spellcheck="false">';
  }
  function box(key) {
    if (!edit) return '<span class="box' + (d[key] ? ' on' : '') + '"></span>';
    return '<input type="checkbox" class="ck" data-k="' + key + '"' + (d[key] ? ' checked' : '') + '>';
  }
  function opt(key, value, label) {
    var on = String(d[key] || '').toUpperCase() === value;
    var inner = edit
      ? '<input type="radio" class="ck" name="cx" data-cx="' + value + '"' + (on ? ' checked' : '') + '>'
      : '<span class="box' + (on ? ' on' : '') + '"></span>';
    return '<span class="opt">' + inner + label + '</span>';
  }
  function officeStrip() {
    if (edit) return '';
    var bits = [];
    if (d.appNo) bits.push('Application No: ' + d.appNo);
    if (d.mobile) bits.push('Mobile: ' + d.mobile);
    bits.push('Printed: ' + new Date().toLocaleString('en-GB'));
    return '<div class="office-strip"><span>' + esc(bits.join('   |   ')) + '</span>' +
           '<span>On Time &mdash; office copy</span></div>';
  }

  var photoInner = '<span class="ph-ar">الصورة</span><span class="ph-en">PHOTO</span>';
  if (d.photo) photoInner += '<img src="' + d.photo + '" alt="">';
  else if (edit) photoInner = '<span class="ph-ar">الصورة</span><span class="ph-en">PHOTO</span>';

  return '' +
  '<div class="sheet">' +
    '<header class="hd">' +
      '<div class="hd-left">' +
        '<div class="brand">ON TIME</div>' +
        '<div class="brand-sub">Domestic Workers Recruitment Agency</div>' +
      '</div>' +
      '<div class="hd-mid"><div class="ot-badge"><span>OT</span></div></div>' +
      '<div class="hd-right">' +
        '<div class="ar1">مؤسسة اوى تايم</div>' +
        '<div class="ar2">للاستقدام العمالة المنزلية</div>' +
      '</div>' +
    '</header>' +
    '<div class="rule"></div>' +
    '<div class="titleband">Application For Employment</div>' +

    '<div class="row-top">' +
      '<div class="top-fields">' +
        '<div class="contact-line"><span class="ph-ico">&#9742;</span>Hussain Naji &nbsp;55413515- 504 00979</div>' +
        '<table class="t"><colgroup><col style="width:23%"><col style="width:22%"><col style="width:9%"><col style="width:30%"><col style="width:16%"></colgroup>' +
          '<tr>' +
            '<td class="lbl">Ref No:</td>' +
            '<td>' + v('refNo') + '</td>' +
            '<td class="lbl">Date</td>' +
            '<td>' + v('date') + '</td>' +
            '<td class="lbl" style="text-align:center;white-space:nowrap">To : ' + v('destination', 'toin') + '</td>' +
          '</tr>' +
          '<tr>' +
            '<td class="lbl">Post Applied For</td>' +
            '<td colspan="3">' + v('post') + '</td>' +
            '<td class="arlbl">الوظيفة</td>' +
          '</tr>' +
          '<tr>' +
            '<td class="lbl">Monthly Salary</td>' +
            '<td colspan="3"><span class="salary"><b>K.D.</b>' + v('salary', 'sal') + '<span class="sl">/-</span></span></td>' +
            '<td class="arlbl">الراتب الشهري</td>' +
          '</tr>' +
          '<tr>' +
            '<td class="lbl">Contract Period</td>' +
            '<td colspan="3">' + v('contract') + '</td>' +
            '<td class="arlbl">مدة العقد</td>' +
          '</tr>' +
        '</table>' +
      '</div>' +
      '<div class="photo">' + photoInner + '</div>' +
    '</div>' +

    '<table class="t name-tbl"><colgroup><col style="width:15%"><col style="width:69%"><col style="width:16%"></colgroup>' +
      '<tr><td class="lbl">Name In Full</td><td>' + v('name') + '</td><td class="arlbl">الاسم الكامل</td></tr>' +
    '</table>' +

    '<div class="row-main">' +
      '<div class="col-left">' +

        '<div class="sec-hd"><span class="en">DETAILS OF APPLICATION</span><span class="ar">بيانات صاحب العمل</span></div>' +
        '<table class="t"><colgroup><col style="width:34%"><col style="width:44%"><col style="width:22%"></colgroup>' +
          '<tr><td class="lbl">Nationality</td><td>' + v('nationality') + '</td><td class="arlbl">الجنسية</td></tr>' +
          '<tr><td class="lbl">RELIGION</td><td>' + v('religion') + '</td><td class="arlbl">الديانة</td></tr>' +
          '<tr><td class="lbl">Date Of Birth</td><td>' + v('dob') + '</td><td class="arlbl">تاريخ الميلاد</td></tr>' +
          '<tr><td class="lbl">AGE</td><td>' + v('age') + '</td><td class="arlbl">العمر</td></tr>' +
          '<tr><td class="lbl">Place Of Birth</td><td>' + v('pob') + '</td><td class="arlbl">مكان الميلاد</td></tr>' +
          '<tr><td class="lbl">Marital Status</td><td>' + v('marital') + '</td><td class="arlbl">الحالة الاجتماعية</td></tr>' +
          '<tr><td class="lbl">No. Of Children</td><td>' + v('children') + '</td><td class="arlbl">عدد الأطفال</td></tr>' +
          '<tr><td class="lbl">WEIGHT</td><td>' + v('weight') + '</td><td class="arlbl">الوزن</td></tr>' +
          '<tr><td class="lbl">HEIGHT</td><td>' + v('height') + '</td><td class="arlbl">الطول</td></tr>' +
          '<tr><td class="lbl">Complexion</td>' +
              '<td style="text-align:center">' + opt('complexion', 'FAIR', 'FAIR') + opt('complexion', 'MEDIUM', 'MEDIUM') + opt('complexion', 'DARK', 'DARK') + '</td>' +
              '<td class="arlbl">لون البشرة</td></tr>' +
          '<tr><td class="lbl">Educational Qualification</td><td>' + v('education') + '</td><td class="arlbl">الدرجة التعليمية</td></tr>' +
        '</table>' +

        '<div class="sec-hd" style="margin-top:3px"><span class="en">KNOWLEDGE OF LANGUAGES</span><span class="ar">إجادة اللغات</span></div>' +
        '<table class="t"><colgroup><col style="width:24%"><col style="width:32%"><col style="width:26%"><col style="width:18%"></colgroup>' +
          '<tr><td class="lbl"></td><td class="lbl">ENGLISH</td><td class="lbl">ARABIC</td><td class="arlbl">عربي</td></tr>' +
          '<tr><td class="lbl">Read</td><td style="text-align:center">' + box('enR') + '</td><td style="text-align:center">' + box('arR') + '</td><td class="arlbl">قراءة</td></tr>' +
          '<tr><td class="lbl">Write</td><td style="text-align:center">' + box('enW') + '</td><td style="text-align:center">' + box('arW') + '</td><td class="arlbl">كتابة</td></tr>' +
          '<tr><td class="lbl">Speak</td><td style="text-align:center">' + box('enS') + '</td><td style="text-align:center">' + box('arS') + '</td><td class="arlbl">محادثة</td></tr>' +
        '</table>' +

        '<div class="sec-hd" style="margin-top:3px"><span class="en">PREVIOUS EMPLOYMENT ABROAD</span><span class="ar">الخبرة خارج البلد</span></div>' +
        '<table class="t"><colgroup><col style="width:34%"><col style="width:44%"><col style="width:22%"></colgroup>' +
          '<tr><td class="lbl">COUNTRY</td><td>' + v('prevCountry') + '</td><td class="arlbl">البلد</td></tr>' +
          '<tr><td class="lbl">PERIOD</td><td>' + v('prevPeriod') + '</td><td class="arlbl">المدة</td></tr>' +
        '</table>' +

        '<div class="sec-hd" style="margin-top:3px"><span class="en">WORK EXPERIENCE</span><span class="ar">خبرة العمل</span></div>' +
        '<div class="wx-grid">' +
          wxCell('wxCleaning', 'التنظيف', 'Cleaning') +
          wxCell('wxWashing', 'الغسيل', 'Washing') +
          wxCell('wxDriving', 'القيادة', 'Driving') +
          wxCell('wxNursing', 'التمريض', 'Nursing') +
          wxCell('wxCooking', 'الطبخ', 'Cooking') +
          wxCell('wxBaby', 'تربية الأطفال', 'Baby Sitting') +
        '</div>' +

        '<div class="sign"><span class="sl">Applicant Sign.<span class="line"></span></span><span class="sar">التوقيع الطالب</span></div>' +
      '</div>' +

      '<div class="col-right">' +
        '<div class="sec-hd"><span class="en">PASSPORT DETAILS</span><span class="ar">بيانات جواز سفر</span></div>' +
        '<table class="t"><colgroup><col style="width:40%"><col style="width:34%"><col style="width:26%"></colgroup>' +
          '<tr><td class="lbl">NUMBER</td><td>' + v('passportNo') + '</td><td class="arlbl">الرقم</td></tr>' +
          '<tr><td class="lbl">DATE OF ISSUE</td><td>' + v('passportIssue') + '</td><td class="arlbl">تاريخ الصدور</td></tr>' +
          '<tr><td class="lbl">DATE OF EXP.</td><td>' + v('passportExpiry') + '</td><td class="arlbl">تاريخ الانتهاء</td></tr>' +
          '<tr><td class="lbl">PLACE OF ISSUE</td><td>' + v('passportPlace') + '</td><td class="arlbl">مكان الصدور</td></tr>' +
        '</table>' +
        '<div class="remarks">' +
          '<div class="rh">Remarks :</div>' +
          (edit
            ? '<textarea class="f rta" data-k="remarks" rows="4" placeholder="Notes">' + esc(d.remarks || '') + '</textarea>' +
              '<div class="rl"></div><div class="rl"></div><div class="rl"></div><div class="rl"></div><div class="rl"></div>'
            : (d.remarks ? '<div class="rtxt">' + esc(d.remarks) + '</div>' : '') +
              '<div class="rl"></div><div class="rl"></div><div class="rl"></div><div class="rl"></div><div class="rl"></div><div class="rl"></div><div class="rl"></div><div class="rl"></div><div class="rl"></div><div class="rl"></div><div class="rl"></div><div class="rl"></div>') +
        '</div>' +
      '</div>' +
    '</div>' +

    '<div class="footer">WE GIVE YOU THE BEST</div>' +
    officeStrip() +
  '</div>';

  function wxCell(key, ar, en) {
    return '<div class="wx-cell"><span class="wx-ar">' + ar + '</span>' +
           '<span class="wx-en">' + box(key) + esc(en) + '</span></div>';
  }
}

/* ---------------- form binding ---------------- */
function renderForm() {
  var rec = state.editId ? byId(state.editId) : null;
  var data = rec ? rec : (state.draft || blankRecord());
  $('editRoot').innerHTML = sheetHtml(data, 'edit');
  $('f_appNo').value = data.appNo || '';
  $('f_appNo').disabled = !!state.editId;
  $('f_mobile').value = data.mobile || '';
  renderPhotoThumb(data);
  state.formDirty = false;
}
function currentData() {
  var rec = state.editId ? byId(state.editId) : state.draft;
  return rec || (state.draft = blankRecord());
}
function renderPhotoThumb(d) {
  var drop = $('photoDrop');
  if (d && d.photo) {
    drop.classList.add('has');
    drop.innerHTML = '<img src="' + d.photo + '" alt="Applicant photo">';
  } else {
    drop.classList.remove('has');
    drop.innerHTML = '<span class="pd-empty">No photo yet<br><small>Passport size, straight from the phone or camera</small></span>';
  }
}
function bindSheetInputs() {
  var root = $('editRoot');
  root.addEventListener('input', function (e) {
    var t = e.target;
    if (!t || !t.dataset) return;
    var k = t.dataset.k;
    if (!k) return;
    var d = currentData();
    if (t.type === 'checkbox') d[k] = t.checked ? 'Yes' : '';
    else d[k] = t.value;
    state.formDirty = true;
    if (k === 'dob') autoAge(d, t.value);
  });
  root.addEventListener('change', function (e) {
    var t = e.target;
    if (t && t.dataset && t.dataset.cx) {
      var d = currentData();
      d.complexion = t.checked ? t.dataset.cx : '';
      state.formDirty = true;
      root.querySelectorAll('[data-cx]').forEach(function (el) {
        el.checked = String(d.complexion).toUpperCase() === el.dataset.cx;
      });
    }
    if (t && t.dataset && t.dataset.k) {
      var k = t.dataset.k, d2 = currentData();
      if (t.type === 'checkbox') { d2[k] = t.checked ? 'Yes' : ''; state.formDirty = true; }
    }
  });
}
function autoAge(d, dob) {
  var m = /^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/.exec(String(dob).trim());
  if (!m) return;
  var dd = +m[1], mm = +m[2], yy = +m[3];
  if (yy < 100) yy += yy > 30 ? 1900 : 2000;
  var born = new Date(yy, mm - 1, dd);
  if (isNaN(born.getTime())) return;
  var now = new Date(), age = now.getFullYear() - born.getFullYear();
  var md = now.getMonth() - born.getMonth();
  if (md < 0 || (md === 0 && now.getDate() < born.getDate())) age--;
  if (age >= 0 && age < 120 && !d.age) {
    d.age = String(age);
    var el = document.querySelector('[data-k=age]');
    if (el) el.value = age;
  }
}

/* ---------------- photo ---------------- */
function pickPhoto(file) {
  if (!file) return;
  if (!/^image\//.test(file.type)) { toast('That file is not an image.'); return; }
  var img = new Image();
  var url = URL.createObjectURL(file);
  img.onload = function () {
    var maxSide = 480;
    var w = img.width, h = img.height;
    var scale = Math.min(1, maxSide / Math.max(w, h));
    var cw = Math.round(w * scale), ch = Math.round(h * scale);
    var c = document.createElement('canvas');
    c.width = cw; c.height = ch;
    var ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, cw, ch);
    ctx.drawImage(img, 0, 0, cw, ch);
    var data = c.toDataURL('image/jpeg', 0.72);
    var d = currentData();
    d.photo = data;
    d.photoDirty = true;
    state.formDirty = true;
    renderPhotoThumb(d);
    URL.revokeObjectURL(url);
    toast('Photo added. Remember to save.');
  };
  img.onerror = function () { toast('Could not read that image.'); };
  img.src = url;
}

/* ---------------- save / new / delete ---------------- */
function saveRecord() {
  var d = currentData();
  d.name = (d.name || '').trim();
  if (!d.name) {
    toast('Add the full name before saving.');
    var nm = document.querySelector('[data-k=name]');
    if (nm) nm.focus();
    return;
  }
  d.mobile = ($('f_mobile').value || '').trim();
  d.appNo = ($('f_appNo').value || '').trim();

  if (state.editId) {
    var rec = byId(state.editId);
    if (!rec) { state.editId = null; return saveRecord(); }
    d.updatedAt = isoNow();
    rec.updatedAt = d.updatedAt;
    persist();
  } else {
    if (!d.appNo) d.appNo = nextAppNo();
    if (byId(d.appNo)) {
      var alt = nextAppNo();
      d.appNo = alt;
      $('f_appNo').value = alt;
      toast('That number was taken, saved as ' + alt);
    }
    var fresh = normalize(d);
    fresh.createdAt = isoNow();
    fresh.updatedAt = fresh.createdAt;
    state.records.push(fresh);
    state.editId = fresh.appNo;
    state.draft = null;
    $('f_appNo').value = fresh.appNo;
    $('f_appNo').disabled = true;
    if (!persist()) { state.records.pop(); state.editId = null; return; }
  }
  state.formDirty = false;
  renderForm();
  renderRecords();
  renderPill();
  toast('Saved. ' + (syncReady() ? 'Uploading to the Google Sheet...' : 'It will upload when sync is set up.'));
  pushSoon();
}
function newRecord() {
  state.editId = null;
  state.draft = blankRecord();
  state.draft.appNo = nextAppNo();
  renderForm();
  switchTab('form');
  toast('New form ready.');
}
function deleteRecord(id) {
  var rec = byId(id || state.editId);
  if (!rec) return;
  if (!confirm('Delete ' + (rec.name || rec.appNo) + ' (' + rec.appNo + ')?\n\nThe record is removed from this PC and marked Deleted in the Google Sheet. It can be restored from a backup file.')) return;
  rec.status = 'Deleted';
  rec.updatedAt = isoNow();
  persist();
  if (state.editId === rec.appNo) { state.editId = null; state.draft = blankRecord(); }
  renderForm();
  renderRecords();
  renderPill();
  toast('Deleted.');
  pushSoon();
}

/* ---------------- records list ---------------- */
function renderRecords() {
  var q = ($('searchBox').value || '').trim().toLowerCase();
  var digits = q.replace(/\D/g, '');
  var rows = activeRecords().slice().sort(function (a, b) {
    return String(b.updatedAt).localeCompare(String(a.updatedAt));
  });
  if (q) {
    rows = rows.filter(function (r) {
      var hay = ((r.name || '') + ' ' + (r.appNo || '') + ' ' + (r.post || '')).toLowerCase();
      var mob = String(r.mobile || '').replace(/\D/g, '');
      return hay.indexOf(q) >= 0 || (digits && mob.indexOf(digits) >= 0);
    });
  }
  var body = $('recBody');
  body.innerHTML = rows.map(function (r) {
    var st = syncStateOf(r);
    return '<tr>' +
      '<td class="appno">' + esc(r.appNo) + '</td>' +
      '<td class="nm">' + esc(r.name) + '</td>' +
      '<td>' + esc(r.mobile || '') + '</td>' +
      '<td>' + esc(r.post || '') + '</td>' +
      '<td>' + esc(r.date || '') + '</td>' +
      '<td><span class="chip ' + st.cls + '">' + st.label + '</span></td>' +
      '<td class="ta-r">' +
        '<button class="mini" data-act="open" data-id="' + esc(r.appNo) + '">Open</button> ' +
        '<button class="mini" data-act="print" data-id="' + esc(r.appNo) + '">Print</button> ' +
        '<button class="mini del" data-act="del" data-id="' + esc(r.appNo) + '">Delete</button>' +
      '</td></tr>';
  }).join('');
  $('recEmpty').hidden = rows.length > 0;
  $('recCount').textContent = rows.length + (rows.length === 1 ? ' record' : ' records') +
    (q ? ' matching' : '') + ' · ' + activeRecords().length + ' total';
  renderStorage();
}
function syncStateOf(r) {
  if (r.status === 'Deleted') return { cls: 'off', label: 'Deleted' };
  if (!syncReady()) return { cls: 'off', label: 'Local only' };
  if (r.syncError) return { cls: 'wait', label: 'Waiting' };
  if (!r.syncedAt || String(r.updatedAt) > String(r.syncedAt)) return { cls: 'wait', label: 'To upload' };
  return { cls: 'ok', label: 'Synced' };
}
function openRecord(id) {
  var rec = byId(id);
  if (!rec) return;
  state.editId = id;
  state.draft = null;
  switchTab('form');
  renderForm();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
function renderStorage() {
  var bytes = 0;
  try { bytes = (localStorage.getItem(LS_RECORDS) || '').length * 2; } catch (e) {}
  var mb = bytes / 1048576;
  var el = $('storageOut');
  if (!el) return;
  var pct = Math.min(100, Math.round(mb / 5 * 100));
  el.innerHTML = 'Using <b>' + mb.toFixed(2) + ' MB</b> of about 5 MB on this PC (' + activeRecords().length +
    ' records, photos included). ' + (pct > 70 ? '<b style="color:#a86000">Getting full: export a backup and delete old records.</b>' : 'Plenty of room left.');
}

/* ---------------- print ---------------- */
function printSheet(rec) {
  $('printRoot').innerHTML = sheetHtml(rec, 'print');
  setTimeout(function () { window.print(); }, 60);
}
function printCurrent() {
  var d = currentData();
  if (!d.name && !d.appNo) { toast('Fill the form first, or use Print blank form.'); return; }
  printSheet(d);
}
window.addEventListener('beforeprint', function () {
  if ($('printRoot').innerHTML.indexOf('class="sheet"') < 0) {
    $('printRoot').innerHTML = sheetHtml(currentData(), 'print');
  }
});

/* ---------------- export ---------------- */
function exportXlsx() {
  var rows = [COLS.map(function (c) { return c.label; })];
  activeRecords().forEach(function (r) {
    rows.push(COLS.map(function (c) {
      var v = r[c.k];
      if (c.k === 'age' || c.k === 'children') {
        var n = Number(String(v || '').replace(/[^\d.]/g, ''));
        return v !== '' && isFinite(n) ? n : (v || '');
      }
      return v || '';
    }));
  });
  var bytes = XLSX.build(rows, {
    sheetName: 'Applications',
    widths: COLS.map(function (c) { return c.w; })
  });
  var name = 'On-Time-Applications-' + new Date().toISOString().slice(0, 10) + '.xlsx';
  download(name, new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  toast('Excel file saved to your Downloads folder.');
}
function csvCell(v) {
  var s = String(v == null ? '' : v);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
function exportCsv() {
  var rows = [COLS.map(function (c) { return c.label; })];
  activeRecords().forEach(function (r) { rows.push(COLS.map(function (c) { return r[c.k] || ''; })); });
  var csv = rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n');
  download('On-Time-Applications-' + new Date().toISOString().slice(0, 10) + '.csv',
    new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
  toast('CSV saved.');
}
function exportBackup() {
  var payload = { app: 'On Time Application Records', version: 1, exportedAt: new Date().toISOString(), records: state.records };
  download('On-Time-backup-' + new Date().toISOString().slice(0, 10) + '.json',
    new Blob([JSON.stringify(payload)], { type: 'application/json' }));
  toast('Backup saved to your Downloads folder. Keep it somewhere safe.');
}
function restoreBackup(file) {
  var fr = new FileReader();
  fr.onload = function () {
    try {
      var data = JSON.parse(fr.result);
      var list = Array.isArray(data) ? data : (data.records || []);
      if (!Array.isArray(list) || !list.length) { toast('That file has no records in it.'); return; }
      var added = 0, updated = 0;
      list.map(normalize).forEach(function (r) {
        if (!r.appNo) return;
        var cur = byId(r.appNo);
        if (!cur) { state.records.push(r); added++; }
        else if (String(r.updatedAt) > String(cur.updatedAt)) { Object.assign(cur, r); updated++; }
      });
      persist(); renderRecords(); renderPill();
      toast('Restored: ' + added + ' added, ' + updated + ' updated.');
    } catch (e) { toast('Could not read that backup file.'); }
  };
  fr.readAsText(file);
}

/* ============================================================
   SYNC (push + pull)
   ============================================================ */
function syncReady() {
  var s = state.settings;
  return !!(s && s.syncEnabled && s.url && s.token);
}
function syncConfiguredButLocked() {
  var s = state.settings;
  return !!(s && s.syncEnabled && s.url && !s.token);
}
function flatRecord(r) {
  var o = {};
  COLS.forEach(function (c) { o[c.k] = r[c.k] || ''; });
  o.status = r.status || 'Active';
  o.updatedAt = r.updatedAt || '';
  o.createdAt = r.createdAt || '';
  return o;
}
function postJSON(url, body) {
  return fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(body),
    redirect: 'follow'
  }).then(function (res) { return res.text(); }).then(function (txt) {
    try { return JSON.parse(txt); } catch (e) { throw new Error('Unexpected reply from the Sheet'); }
  });
}
function getJSON(url) {
  return fetch(url, { method: 'GET', redirect: 'follow' })
    .then(function (res) { return res.text(); })
    .then(function (txt) { try { return JSON.parse(txt); } catch (e) { throw new Error('bad json'); } });
}
function jsonp(url) {
  return new Promise(function (resolve, reject) {
    var cb = 'ontimeCb' + Math.floor(Math.random() * 1e9);
    var s = document.createElement('script');
    var done = false;
    window[cb] = function (data) { done = true; cleanup(); resolve(data); };
    function cleanup() { delete window[cb]; if (s.parentNode) s.parentNode.removeChild(s); }
    s.onerror = function () { if (!done) { cleanup(); reject(new Error('no connection')); } };
    s.src = url + (url.indexOf('?') >= 0 ? '&' : '?') + 'callback=' + cb;
    document.body.appendChild(s);
    setTimeout(function () { if (!done) { cleanup(); reject(new Error('timeout')); } }, 20000);
  });
}

var pushTimer = null;
function pushSoon() {
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(function () { syncNow(); }, 900);
}

function pushPending() {
  if (!syncReady() || !navigator.onLine) return Promise.resolve();
  var pending = state.records.filter(function (r) {
    if (r.syncError) return true;
    return !r.syncedAt || String(r.updatedAt) > String(r.syncedAt);
  });
  if (!pending.length) return Promise.resolve();
  var i = 0;
  function next() {
    if (i >= pending.length) return Promise.resolve();
    var r = pending[i++];
    var body = { token: state.settings.token, action: 'upsert', record: flatRecord(r) };
    if (r.photoDirty && r.photo) body.photo = { dataUrl: r.photo, name: r.appNo };
    return postJSON(state.settings.url, body).then(function (res) {
      if (res && res.ok) {
        r.syncedAt = r.updatedAt;
        r.syncError = '';
        if (res.photoLink) r.photoLink = res.photoLink;
        if (res.photoSaved) r.photoDirty = false;
      } else {
        r.syncError = (res && res.error) || 'Sheet refused the record';
      }
    }).catch(function (err) {
      r.syncError = 'No connection to the Sheet';
    }).then(function () { persist(); return next(); });
  }
  return next().then(function () { persist(); renderRecords(); renderPill(); });
}

function pullRemote() {
  if (!syncReady() || !navigator.onLine) return Promise.resolve();
  var s = state.settings;
  var url = s.url + (s.url.indexOf('?') >= 0 ? '&' : '?') +
    'action=list&token=' + encodeURIComponent(s.token) +
    (s.lastPullMs ? '&since=' + encodeURIComponent(s.lastPullMs) : '');
  return getJSON(url).catch(function () { return jsonp(url); }).then(function (data) {
    if (!data || !data.ok) return;
    if (data.serverTime) {
      s.serverOffset = Date.parse(data.serverTime) - Date.now();
      saveSettings();
    }
    var changed = mergeRemote(data.records || []);
    s.lastPullMs = data.serverMs || Date.now();
    s.lastSyncAt = isoNow();
    saveSettings();
    if (changed) {
      renderRecords();
      if (state.editId && !state.formDirty) renderForm();
    }
  }).catch(function () { /* offline or script not deployed yet */ });
}

function mergeRemote(list) {
  var changed = false;
  list.forEach(function (raw) {
    var rec = normalize(raw);
    if (!rec.appNo) return;
    var local = byId(rec.appNo);
    if (!local) {
      rec.syncedAt = rec.updatedAt;
      rec.photo = '';
      state.records.push(rec);
      changed = true;
      return;
    }
    if (String(rec.updatedAt) > String(local.updatedAt)) {
      var keepPhoto = local.photo, keepDirty = local.photoDirty;
      Object.assign(local, rec);
      local.photo = keepPhoto;
      local.photoDirty = keepDirty;
      local.syncedAt = rec.updatedAt;
      local.syncError = '';
      changed = true;
    }
  });
  if (changed) persist();
  return changed;
}

function syncNow() {
  if (state.busy) return Promise.resolve();
  if (!syncReady()) { renderPill(); return Promise.resolve(); }
  if (!navigator.onLine) { renderPill(); return Promise.resolve(); }
  state.busy = true;
  renderPill();
  return pushPending().then(pullRemote).then(function () {
    state.busy = false;
    state.settings.lastSyncAt = isoNow();
    saveSettings();
    renderPill();
    renderRecords();
  }).catch(function () {
    state.busy = false;
    renderPill();
  });
}

function renderPill() {
  var el = $('syncPill');
  if (!el) return;
  if (syncConfiguredButLocked()) { el.className = 'sync-pill warn'; el.textContent = 'Sync key needed'; return; }
  if (!syncReady()) { el.className = 'sync-pill'; el.textContent = 'Saved on this PC'; return; }
  if (!navigator.onLine) { el.className = 'sync-pill warn'; el.textContent = 'Offline - will sync later'; return; }
  if (state.busy) { el.className = 'sync-pill'; el.textContent = 'Syncing...'; return; }
  var waiting = state.records.filter(function (r) {
    return r.syncError || !r.syncedAt || String(r.updatedAt) > String(r.syncedAt);
  }).length;
  if (waiting) { el.className = 'sync-pill warn'; el.textContent = waiting + ' waiting to upload'; return; }
  el.className = 'sync-pill ok';
  el.textContent = state.settings.lastSyncAt ? 'Sheet synced ' + pretty(state.settings.lastSyncAt).split(', ').pop() : 'Sheet connected';
}

/* ---------------- tabs ---------------- */
function switchTab(name) {
  ['form', 'records', 'settings'].forEach(function (n) {
    $('view-' + n).classList.toggle('on', n === name);
  });
  Array.prototype.forEach.call($('tabs').children, function (b) {
    b.classList.toggle('on', b.dataset.tab === name);
  });
  if (name === 'records') renderRecords();
  if (name === 'settings') fillSettings();
}

/* ---------------- settings UI ---------------- */
function fillSettings() {
  var s = state.settings;
  $('s_url').value = s.url || '';
  $('s_sheetUrl').value = s.sheetUrl || '';
  $('s_token').value = s.token || '';
  $('s_enabled').checked = !!s.syncEnabled;
  renderStorage();
  renderSyncTest();
}
function readSettings() {
  var s = state.settings;
  s.url = ($('s_url').value || '').trim();
  s.sheetUrl = ($('s_sheetUrl').value || '').trim();
  s.token = ($('s_token').value || '').trim();
  s.syncEnabled = $('s_enabled').checked;
  saveSettings();
  renderPill();
}
function renderSyncTest(msg) {
  var el = $('syncTestOut');
  if (!el) return;
  if (msg) { el.textContent = msg; return; }
  var s = state.settings;
  if (!s.url) { el.textContent = 'No sync link saved yet.'; return; }
  if (!s.token) { el.textContent = 'Sync key missing. Paste the key from the Apps Script log (SETUP-GUIDE step 6), then press Test connection.'; return; }
  el.textContent = s.lastSyncAt ? 'Last successful sync: ' + pretty(s.lastSyncAt) : 'Sync link and key saved. Press Test connection.';
}

/* ---------------- wiring ---------------- */
function init() {
  loadSettings();
  loadRecords();

  bindSheetInputs();

  $('tabs').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-tab]');
    if (b) switchTab(b.dataset.tab);
  });

  $('btnSave').addEventListener('click', saveRecord);
  $('btnPrint').addEventListener('click', printCurrent);
  $('btnBlank').addEventListener('click', function () { printSheet(blankRecord(), 'print'); });
  $('btnDelete').addEventListener('click', function () { deleteRecord(state.editId); });
  $('btnNew').addEventListener('click', newRecord);
  $('btnNewNo').addEventListener('click', function () {
    var n = nextAppNo();
    $('f_appNo').value = n;
    var d = currentData(); d.appNo = n;
  });

  $('f_appNo').addEventListener('input', function (e) {
    var d = currentData(); d.appNo = e.target.value; state.formDirty = true;
  });
  $('f_mobile').addEventListener('input', function (e) {
    var d = currentData(); d.mobile = e.target.value; state.formDirty = true;
  });

  $('btnPickPhoto').addEventListener('click', function () { $('photoFile').click(); });
  $('photoDrop').addEventListener('click', function () { $('photoFile').click(); });
  $('photoFile').addEventListener('change', function (e) { pickPhoto(e.target.files[0]); e.target.value = ''; });
  $('btnClearPhoto').addEventListener('click', function () {
    var d = currentData(); d.photo = ''; d.photoDirty = true; state.formDirty = true;
    renderPhotoThumb(d);
  });

  $('searchBox').addEventListener('input', renderRecords);
  $('recBody').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-act]');
    if (!b) return;
    var id = b.dataset.id;
    if (b.dataset.act === 'open') openRecord(id);
    else if (b.dataset.act === 'print') printSheet(byId(id), 'print');
    else if (b.dataset.act === 'del') deleteRecord(id);
  });
  $('btnExportXlsx').addEventListener('click', exportXlsx);
  $('btnExportCsv').addEventListener('click', exportCsv);

  ['s_url', 's_sheetUrl', 's_token'].forEach(function (id) {
    $(id).addEventListener('change', readSettings);
  });
  $('s_enabled').addEventListener('change', readSettings);
  $('btnTestSync').addEventListener('click', function () {
    readSettings();
    var el = $('syncTestOut');
    if (!state.settings.url) { el.textContent = 'Paste the web app link first.'; return; }
    if (!state.settings.token) { el.textContent = 'Paste the sync key first (Apps Script execution log, SETUP-GUIDE step 6).'; return; }
    el.textContent = 'Checking...';
    var url = state.settings.url + (state.settings.url.indexOf('?') >= 0 ? '&' : '?') +
      'action=ping&token=' + encodeURIComponent(state.settings.token);
    getJSON(url).catch(function () { return jsonp(url); }).then(function (d) {
      if (d && d.ok) {
        el.innerHTML = '<b style="color:#1a7f4b">Connected.</b> The Sheet answers (' +
          (d.rows != null ? d.rows + ' rows in the sheet' : 'ok') + ').';
        syncNow();
      } else {
        el.innerHTML = '<b style="color:#b3261e">The Sheet answered but refused the key.</b> Check that the Sync key here matches the one in the script.';
      }
    }).catch(function () {
      el.innerHTML = '<b style="color:#b3261e">No answer.</b> Check the link ends in /exec, the deployment is set to "Anyone", and this PC has internet.';
    });
  });
  $('btnSyncNow').addEventListener('click', function () { syncNow(); toast('Syncing...'); });
  $('btnOpenSheet').addEventListener('click', function () {
    readSettings();
    if (state.settings.sheetUrl) window.open(state.settings.sheetUrl, '_blank');
    else toast('Paste the Google Sheet link first.');
  });
  $('btnBackup').addEventListener('click', exportBackup);
  $('btnRestore').addEventListener('click', function () { $('restoreFile').click(); });
  $('restoreFile').addEventListener('change', function (e) {
    if (e.target.files[0]) restoreBackup(e.target.files[0]);
    e.target.value = '';
  });
  $('btnWipe').addEventListener('click', function () {
    if (!confirm('Delete every record from this PC?\n\nExport a backup first if you are not sure. Records already in the Google Sheet stay there.')) return;
    state.records = [];
    persist();
    state.editId = null;
    state.draft = blankRecord();
    renderForm();
    renderRecords();
    renderPill();
    toast('All local records deleted.');
  });

  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      saveRecord();
    }
  });

  window.addEventListener('online', function () { renderPill(); syncNow(); });
  window.addEventListener('offline', renderPill);
  window.addEventListener('focus', function () { if (syncReady()) syncNow(); });
  setInterval(function () { if (syncReady() && !document.hidden) syncNow(); }, 45000);

  // first run
  state.draft = blankRecord();
  state.draft.appNo = nextAppNo();
  renderForm();
  renderRecords();
  fillSettings();
  renderPill();
  if (syncReady()) setTimeout(function () { syncNow(); }, 1200);
}

document.addEventListener('DOMContentLoaded', init);
