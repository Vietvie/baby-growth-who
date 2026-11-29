import { CLOUD } from './cloud-config.js?v=6';

const SCOPE = 'https://www.googleapis.com/auth/spreadsheets';
const BASE = `https://sheets.googleapis.com/v4/spreadsheets/${CLOUD.spreadsheetId}`;
let token = '';
let expiresAt = 0;
let scriptPromise;

function loadIdentity() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (!scriptPromise) scriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = resolve;
    script.onerror = () => reject(new Error('Không tải được Google Sign-In. Hãy kiểm tra kết nối mạng.'));
    document.head.append(script);
  });
  return scriptPromise;
}

export function configured() { return Boolean(CLOUD.clientId && CLOUD.spreadsheetId); }
export function connected() { return Boolean(token && Date.now() < expiresAt - 30000); }
export function preloadIdentity() { if (configured()) loadIdentity().catch(() => {}); }

export async function connectGoogle() {
  if (!configured()) throw new Error('Kết nối Google Sheets chưa được cấu hình.');
  await loadIdentity();
  return new Promise((resolve, reject) => {
    const client = google.accounts.oauth2.initTokenClient({
      client_id: CLOUD.clientId,
      scope: SCOPE,
      callback: response => {
        if (response.error || !response.access_token) {
          reject(new Error(response.error_description || response.error || 'Không đăng nhập được Google.'));
          return;
        }
        token = response.access_token;
        expiresAt = Date.now() + Number(response.expires_in || 3500) * 1000;
        resolve();
      },
      error_callback: error => reject(new Error(error.message || 'Cửa sổ đăng nhập Google đã đóng.')),
    });
    client.requestAccessToken({ prompt: '' });
  });
}

async function request(path, { method = 'GET', body } = {}) {
  if (!connected()) throw new Error('Phiên Google đã hết hạn. Hãy kết nối lại.');
  let response;
  try {
    response = await fetch(`${BASE}${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
    });
  } catch {
    throw new Error('Không kết nối được Google Sheets. Hãy kiểm tra mạng rồi thử lại.');
  }
  if (response.status === 401) {
    token = ''; expiresAt = 0;
    throw new Error('Phiên Google đã hết hạn. Hãy kết nối lại.');
  }
  if (!response.ok) {
    const detail = await response.json().catch(() => null);
    const code = detail?.error?.status;
    if (response.status === 403) throw new Error('Tài khoản Google này chưa có quyền sửa Sheet, hoặc Sheets API chưa được bật.');
    if (response.status === 404) throw new Error('Không tìm thấy Sheet trong tài khoản Google này.');
    throw new Error(`Google Sheets báo lỗi ${response.status}${code ? ` (${code})` : ''}.`);
  }
  return response.json();
}

const range = text => encodeURIComponent(text);
const rowFor = m => [m.id, m.date, m.weight ?? '', m.length ?? '', m.note || '', ''];

export async function readSheet() {
  const [values, metadata] = await Promise.all([
    request(`/values:batchGet?ranges=${range('Ho_so!A2:B6')}&ranges=${range('So_do!A2:F1000')}&valueRenderOption=UNFORMATTED_VALUE`),
    request('?fields=sheets(properties(sheetId,title))'),
  ]);
  const profileRows = values.valueRanges?.[0]?.values || [];
  const keys = Object.fromEntries(profileRows.map(row => [String(row[0] || ''), row[1]]));
  const profile = {
    name: String(keys.name || ''),
    sex: String(keys.sex || ''),
    birth: String(keys.birth || ''),
    weeks: Number(keys.weeks),
    days: Number(keys.days),
  };
  const rows = values.valueRanges?.[1]?.values || [];
  const measurements = rows.flatMap((row, index) => {
    if (!row[0] || !row[1]) return [];
    return [{
      id: String(row[0]), date: String(row[1]),
      weight: row[2] === '' || row[2] == null ? null : Number(row[2]),
      length: row[3] === '' || row[3] == null ? null : Number(row[3]),
      note: String(row[4] || ''), row: index + 2,
    }];
  });
  const measureSheetId = metadata.sheets?.find(s => s.properties?.title === 'So_do')?.properties?.sheetId;
  if (!Number.isInteger(measureSheetId)) throw new Error('Sheet thiếu tab So_do.');
  return { profile, measurements, measureSheetId, rowCount: rows.length };
}

export async function writeProfile(profile) {
  await request(`/values/${range('Ho_so!B2:B6')}?valueInputOption=RAW`, {
    method: 'PUT', body: { values: [[profile.name], [profile.sex], [profile.birth], [profile.weeks], [profile.days]] },
  });
}

export async function addMeasurement(m) {
  await request(`/values/${range('So_do!A:F')}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, {
    method: 'POST', body: { values: [rowFor(m)] },
  });
}

export async function updateMeasurement(m) {
  if (!Number.isInteger(m.row)) throw new Error('Không tìm thấy dòng số đo để sửa.');
  await request(`/values/${range(`So_do!A${m.row}:F${m.row}`)}?valueInputOption=RAW`, {
    method: 'PUT', body: { values: [rowFor(m)] },
  });
}

export async function deleteMeasurement(m, sheetId) {
  if (!Number.isInteger(m.row)) throw new Error('Không tìm thấy dòng số đo để xóa.');
  await request(':batchUpdate', {
    method: 'POST',
    body: { requests: [{ deleteDimension: { range: { sheetId, dimension: 'ROWS', startIndex: m.row - 1, endIndex: m.row } } }] },
  });
}

export async function replaceSheet(profile, measurements, existingRowCount) {
  const count = Math.max(existingRowCount, measurements.length);
  if (count > 900) throw new Error('Bản sao lưu có quá nhiều lần đo cho Sheet này.');
  const data = [{ range: 'Ho_so!B2:B6', values: [[profile.name], [profile.sex], [profile.birth], [profile.weeks], [profile.days]] }];
  if (count) data.push({ range: `So_do!A2:F${count + 1}`, values: [...measurements.map(rowFor), ...Array.from({ length: count - measurements.length }, () => ['', '', '', '', '', ''])] });
  await request('/values:batchUpdate', { method: 'POST', body: { valueInputOption: 'RAW', data } });
}
