/* ============================================================
   xlsx.js - tiny .xlsx writer (no dependencies, works offline)
   Writes one sheet: header row + data rows, inline strings.
   ============================================================ */
(function (root) {
  'use strict';

  var CRC_TABLE = (function () {
    var t = new Int32Array(256), c, n, k;
    for (n = 0; n < 256; n++) {
      c = n;
      for (k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c;
    }
    return t;
  })();

  function crc32(buf) {
    var c = -1, i;
    for (i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ -1) >>> 0;
  }

  var ENC = new TextEncoder();

  function u16(n) { return [n & 255, (n >>> 8) & 255]; }
  function u32(n) { return [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]; }

  /* files: [{name:String, data:Uint8Array}] -> Uint8Array of a stored (no compression) zip */
  function zip(files) {
    var parts = [], central = [], offset = 0, i;
    for (i = 0; i < files.length; i++) {
      var f = files[i];
      var nameBytes = ENC.encode(f.name);
      var crc = crc32(f.data);
      var size = f.data.length;
      var local = [].concat(
        u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21),
        u32(crc), u32(size), u32(size), u16(nameBytes.length), u16(0)
      );
      parts.push(new Uint8Array(local), nameBytes, f.data);
      var cen = [].concat(
        u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21),
        u32(crc), u32(size), u32(size), u16(nameBytes.length),
        u16(0), u16(0), u16(0), u16(0), u32(0), u32(offset)
      );
      central.push(new Uint8Array(cen), nameBytes);
      offset += local.length + nameBytes.length + size;
    }
    var centralSize = central.reduce(function (a, b) { return a + b.length; }, 0);
    var end = [].concat(
      u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length),
      u32(centralSize), u32(offset), u16(0)
    );
    var all = parts.concat(central, [new Uint8Array(end)]);
    var total = all.reduce(function (a, b) { return a + b.length; }, 0);
    var out = new Uint8Array(total), pos = 0;
    for (i = 0; i < all.length; i++) { out.set(all[i], pos); pos += all[i].length; }
    return out;
  }

  function esc(s) {
    return String(s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');
  }

  function colName(n) { /* 1 -> A */
    var s = '';
    while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
    return s;
  }

  function isNum(v) { return typeof v === 'number' && isFinite(v); }

  function sheetXml(rows, widths) {
    var out = [];
    out.push('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>');
    out.push('<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">');
    out.push('<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>');
    if (widths && widths.length) {
      out.push('<cols>');
      for (var w = 0; w < widths.length; w++) {
        out.push('<col min="' + (w + 1) + '" max="' + (w + 1) + '" width="' + widths[w] + '" customWidth="1"/>');
      }
      out.push('</cols>');
    }
    out.push('<sheetData>');
    for (var r = 0; r < rows.length; r++) {
      var row = rows[r], cells = [];
      for (var c = 0; c < row.length; c++) {
        var v = row[c];
        if (v === null || v === undefined || v === '') continue;
        var ref = colName(c + 1) + (r + 1);
        var style = r === 0 ? ' s="1"' : '';
        if (isNum(v)) cells.push('<c r="' + ref + '"' + style + '><v>' + v + '</v></c>');
        else cells.push('<c r="' + ref + '"' + style + ' t="inlineStr"><is><t xml:space="preserve">' + esc(v) + '</t></is></c>');
      }
      out.push('<row r="' + (r + 1) + '">' + cells.join('') + '</row>');
    }
    out.push('</sheetData>');
    if (rows.length > 1 && rows[0].length) {
      out.push('<autoFilter ref="A1:' + colName(rows[0].length) + rows.length + '"/>');
    }
    out.push('</worksheet>');
    return out.join('');
  }

  var STYLES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font>' +
    '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>' +
    '<fills count="3"><fill><patternFill patternType="none"/></fill>' +
    '<fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FF1F3F8F"/><bgColor indexed="64"/></patternFill></fill></fills>' +
    '<borders count="1"><border/></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs>' +
    '</styleSheet>';

  function build(rows, opts) {
    opts = opts || {};
    var sheetName = String(opts.sheetName || 'Sheet1').replace(/[\\\/\?\*\[\]:]/g, ' ').slice(0, 31) || 'Sheet1';
    var files = [];
    files.push({
      name: '[Content_Types].xml',
      data: ENC.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        '</Types>')
    });
    files.push({
      name: '_rels/.rels',
      data: ENC.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        '</Relationships>')
    });
    files.push({
      name: 'xl/workbook.xml',
      data: ENC.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        '<sheets><sheet name="' + esc(sheetName) + '" sheetId="1" r:id="rId1"/></sheets></workbook>')
    });
    files.push({
      name: 'xl/_rels/workbook.xml.rels',
      data: ENC.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
        '</Relationships>')
    });
    files.push({ name: 'xl/styles.xml', data: ENC.encode(STYLES) });
    files.push({ name: 'xl/worksheets/sheet1.xml', data: ENC.encode(sheetXml(rows, opts.widths || [])) });
    return zip(files);
  }

  root.XLSX = { build: build, crc32: crc32, zip: zip };
})(typeof window !== 'undefined' ? window : globalThis);
