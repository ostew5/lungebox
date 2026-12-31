'use strict';
/* Writes a real .xlsx with no libraries. sheets = [{name, cols: [{h, t, w}], rows: [[...]]}]
   t: text | num | int | date ('2026-12-28') | time ('07:30') | datetime (epoch ms, local) */
const XSTYLE = {text: 0, num: 1, int: 2, date: 3, time: 4, datetime: 5};
const CRC = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
const xesc = s => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const colName = n => { let s = ''; for (n++; n; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };
const serial = (y, m, d) => Math.round(Date.UTC(y, m - 1, d) / 86400000) + 25569;
function xval(t, v) {
  if (t === 'date') { const [y, m, d] = v.split('-').map(Number); return serial(y, m, d); }
  if (t === 'time') { const [h, m] = v.split(':').map(Number); return (h * 60 + m) / 1440; }
  if (t === 'datetime') { const d = new Date(v); return serial(d.getFullYear(), d.getMonth() + 1, d.getDate()) + (d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds()) / 86400; }
  return Math.round(v * 1000) / 1000;
}
function sheetXml({cols, rows}) {
  const cell = (c, r, v, t) => (v === null || v === undefined || v === '' || (typeof v === 'number' && !isFinite(v)) ? '' : t === 'text' ? `<c r="${colName(c)}${r}" t="inlineStr"><is><t xml:space="preserve">${xesc(String(v).slice(0, 32000))}</t></is></c>` : `<c r="${colName(c)}${r}" s="${XSTYLE[t]}"><v>${xval(t, v)}</v></c>`);
  const end = `${colName(cols.length - 1)}${rows.length + 1}`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:${end}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
    + `<cols>${cols.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.w || Math.max(10, c.h.length + 3)}" customWidth="1"/>`).join('')}</cols><sheetData>`
    + `<row r="1">${cols.map((c, i) => `<c r="${colName(i)}1" s="6" t="inlineStr"><is><t>${xesc(c.h)}</t></is></c>`).join('')}</row>`
    + rows.map((r, i) => `<row r="${i + 2}">${cols.map((c, j) => cell(j, i + 2, r[j], c.t || 'text')).join('')}</row>`).join('') + `</sheetData><autoFilter ref="A1:${end}"/></worksheet>`;
}
/** Returns the file as a Uint8Array. */
function makeXlsx(sheets) {
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', P = 'http://schemas.openxmlformats.org/package/2006/', T = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
  const files = {
    '[Content_Types].xml': `${X}<Types xmlns="${P}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${T}sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${T}styles+xml"/>${sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${T}worksheet+xml"/>`).join('')}</Types>`,
    '_rels/.rels': `${X}<Relationships xmlns="${P}relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${X}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${R}"><sheets>${sheets.map((s, i) => `<sheet name="${xesc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><definedNames>${sheets.map((s, i) => `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${xesc(s.name)}'!$A$1:$${colName(s.cols.length - 1)}$${s.rows.length + 1}</definedName>`).join('')}</definedNames></workbook>`,
    'xl/_rels/workbook.xml.rels': `${X}<Relationships xmlns="${P}relationships">${sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `${X}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="3"><numFmt numFmtId="164" formatCode="yyyy\\-mm\\-dd"/><numFmt numFmtId="165" formatCode="hh:mm"/><numFmt numFmtId="166" formatCode="yyyy\\-mm\\-dd\\ hh:mm"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFD9EAFB"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="7"><xf/>${[[0, 0], [1, 0], [164, 0], [165, 0], [166, 0]].map(([n]) => `<xf numFmtId="${n}" applyNumberFormat="1"/>`).join('')}<xf fontId="1" fillId="2" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
  };
  sheets.forEach((s, i) => { files[`xl/worksheets/sheet${i + 1}.xml`] = sheetXml(s); });
  return zipFiles(files);
}
/** The bytes a zip needs around one file that is stored as it is: before it, and in the list at the end. at: where it starts. */
function zipEntry(name, crc, size, at) {
  const nb = new TextEncoder().encode(name), head = (sig, n, fill) => { const b = new Uint8Array(n + nb.length), v = new DataView(b.buffer); v.setUint32(0, sig, true); fill(v); b.set(nb, n); return b; };
  return {before: head(0x04034b50, 30, v => { v.setUint16(4, 20, true); v.setUint16(6, 0x800, true); v.setUint16(12, 0x21, true); v.setUint32(14, crc, true); v.setUint32(18, size, true); v.setUint32(22, size, true); v.setUint16(26, nb.length, true); }),
    listed: head(0x02014b50, 46, v => { v.setUint16(4, 20, true); v.setUint16(6, 20, true); v.setUint16(8, 0x800, true); v.setUint16(14, 0x21, true); v.setUint32(16, crc, true); v.setUint32(20, size, true); v.setUint32(24, size, true); v.setUint16(28, nb.length, true); v.setUint32(42, at, true); })};
}
/** n files, whose list is size bytes long and starts at. */
function zipEnd(n, size, at) { const b = new Uint8Array(22), v = new DataView(b.buffer); v.setUint32(0, 0x06054b50, true); v.setUint16(8, n, true); v.setUint16(10, n, true); v.setUint32(12, size, true); v.setUint32(16, at, true); return b; }
/** {name: text} as a zip, not compressed. */
function zipFiles(files) {
  const parts = [], dir = [];
  let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = new TextEncoder().encode(text), z = zipEntry(name, crc32(data), data.length, at);
    parts.push(z.before, data); at += z.before.length + data.length;
    dir.push(z.listed);
  }
  const all = [...parts, ...dir, zipEnd(dir.length, dir.reduce((s, b) => s + b.length, 0), at)], out = new Uint8Array(all.reduce((s, b) => s + b.length, 0));
  let o = 0;
  for (const b of all) { out.set(b, o); o += b.length; }
  return out;
}
function toBase64(b) { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); }

if (typeof module !== 'undefined') module.exports = {makeXlsx, toBase64};
