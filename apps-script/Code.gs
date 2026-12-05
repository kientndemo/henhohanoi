/**
 * API cho web "Mình đi đâu trước?"
 * ------------------------------------------------------------
 * Dán toàn bộ file này vào: Google Sheet > Tiện ích mở rộng > Apps Script
 * Rồi: Triển khai > Tùy chọn triển khai mới > Loại: Ứng dụng web
 *      - Thực thi với tư cách: Tôi (Me)
 *      - Người có quyền truy cập: Bất kỳ ai (Anyone)
 * Copy đường link kết thúc bằng /exec và dán vào file config.js của web.
 *
 * GET  {link}            -> trả về danh sách địa điểm (JSON)
 * POST {link}  body JSON -> lưu thứ hạng vào cột "Thứ hạng"
 */

// Tên tab chứa danh sách địa điểm (đổi nếu bạn đổi tên tab)
var SHEET_NAME = 'DiaDiem';
// Tab ghi lại lịch sử mỗi lần bấm Lưu (tự tạo nếu chưa có)
var HISTORY_SHEET_NAME = 'LichSu';

// Tên cột được nhận diện không phân biệt hoa thường / có dấu hay không dấu.
var COLUMN_ALIASES = {
  id:          ['id', 'stt', 'ma'],
  name:        ['ten dia diem', 'ten', 'dia diem'],
  address:     ['dia chi'],
  type:        ['loai', 'nhom'],
  description: ['mo ta', 'ghi chu'],
  images:      ['hinh anh', 'anh', 'image', 'images'],
  rank:        ['thu hang', 'xep hang', 'rank'],
  updated:     ['cap nhat luc', 'cap nhat']
};

function doGet(e) {
  try {
    return json_({ ok: true, places: readPlaces_().places, serverTime: new Date().toISOString() });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var result = saveRankings_(body.rankings || []);
    return json_({ ok: true, savedAt: result.savedAt, ranked: result.ranked, skipped: result.skipped });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
}

/* ---------------- Đọc dữ liệu ---------------- */

function readPlaces_() {
  var sheet = getSheet_();
  var values = sheet.getDataRange().getValues();
  if (values.length < 2) return { sheet: sheet, cols: {}, places: [] };

  var cols = findColumns_(values[0]);
  if (cols.name === undefined) throw new Error('Không tìm thấy cột "Tên địa điểm" ở dòng 1 của tab ' + SHEET_NAME);

  var places = [];
  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    var name = cell_(row, cols.name);
    if (!name) continue; // bỏ qua dòng trống

    var rankRaw = cols.rank === undefined ? '' : row[cols.rank];
    var rank = parseInt(rankRaw, 10);

    places.push({
      id: rowId_(row, cols, r),
      row: r + 1,
      name: name,
      address: cell_(row, cols.address),
      type: cell_(row, cols.type),
      description: cell_(row, cols.description),
      images: splitImages_(cell_(row, cols.images)),
      rank: isNaN(rank) ? null : rank
    });
  }
  return { sheet: sheet, cols: cols, places: places };
}

/* ---------------- Ghi thứ hạng ---------------- */

function saveRankings_(rankings) {
  var data = readPlaces_();
  var sheet = data.sheet;
  var cols = data.cols;
  if (cols.rank === undefined) throw new Error('Không tìm thấy cột "Thứ hạng" ở dòng 1 của tab ' + SHEET_NAME);

  var byId = {};
  rankings.forEach(function (item) {
    if (item && item.id !== undefined && item.id !== null) byId[String(item.id)] = item.rank;
  });

  var now = new Date();
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return { savedAt: now.toISOString(), ranked: 0, skipped: 0 };

  // Ghi cả cột một lần cho nhanh
  var rankRange = sheet.getRange(2, cols.rank + 1, lastRow - 1, 1);
  var rankValues = rankRange.getValues();
  var updRange = cols.updated === undefined ? null : sheet.getRange(2, cols.updated + 1, lastRow - 1, 1);
  var updValues = updRange ? updRange.getValues() : null;

  var ordered = [];
  var skipped = [];
  data.places.forEach(function (p) {
    if (!Object.prototype.hasOwnProperty.call(byId, p.id)) return; // không gửi lên thì giữ nguyên
    var rank = parseInt(byId[p.id], 10);
    var idx = p.row - 2;
    if (!isNaN(rank) && rank > 0) {
      rankValues[idx][0] = rank;
      ordered.push({ rank: rank, name: p.name });
    } else {
      rankValues[idx][0] = '';
      skipped.push(p.name);
    }
    if (updValues) updValues[idx][0] = now;
  });

  rankRange.setValues(rankValues);
  if (updRange) updRange.setValues(updValues);

  ordered.sort(function (a, b) { return a.rank - b.rank; });
  appendHistory_(now, ordered, skipped);

  return { savedAt: now.toISOString(), ranked: ordered.length, skipped: skipped.length };
}

function appendHistory_(when, ordered, skipped) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(HISTORY_SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(HISTORY_SHEET_NAME);
    sh.appendRow(['Thời gian', 'Thứ tự đã chọn', 'Số chỗ đã xếp', 'Chưa xếp hạng']);
    sh.setFrozenRows(1);
  }
  sh.appendRow([
    when,
    ordered.map(function (o) { return o.rank + '. ' + o.name; }).join('\n'),
    ordered.length,
    skipped.join(', ')
  ]);
}

/* ---------------- Tiện ích ---------------- */

function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME) || ss.getSheets()[0];
  if (!sheet) throw new Error('Không tìm thấy tab ' + SHEET_NAME);
  return sheet;
}

function findColumns_(headerRow) {
  var cols = {};
  headerRow.forEach(function (h, i) {
    var key = normalize_(h);
    Object.keys(COLUMN_ALIASES).forEach(function (field) {
      if (cols[field] === undefined && COLUMN_ALIASES[field].indexOf(key) !== -1) cols[field] = i;
    });
  });
  return cols;
}

function rowId_(row, cols, r) {
  var id = cols.id === undefined ? '' : cell_(row, cols.id);
  return id || ('row-' + (r + 1));
}

function cell_(row, idx) {
  if (idx === undefined) return '';
  var v = row[idx];
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v.toISOString();
  return String(v).trim();
}

function splitImages_(text) {
  if (!text) return [];
  return text.split(/\r?\n|\||;|,\s+/).map(function (s) { return s.trim(); }).filter(String);
}

function normalize_(s) {
  return String(s || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .toLowerCase().replace(/\s+/g, ' ').trim();
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/** Chạy thử trong trình soạn Apps Script: chọn hàm này rồi bấm Run, xem Nhật ký thực thi. */
function testRead() {
  Logger.log(JSON.stringify(readPlaces_().places, null, 2));
}
