const KEY = 'lon-len-cung-be-v1';
const EMPTY = { profile: { name: '', sex: '', birth: '', weeks: null, days: null }, measurements: [] };

function load() {
  const raw = localStorage.getItem(KEY);
  if (!raw) return structuredClone(EMPTY);
  const data = JSON.parse(raw);
  if (!data || typeof data !== 'object' || !data.profile || !Array.isArray(data.measurements)) {
    throw new Error('Dữ liệu trên thiết bị bị lỗi. Hãy nhập tệp sao lưu nếu có.');
  }
  return data;
}

function save(data) {
  try { localStorage.setItem(KEY, JSON.stringify(data)); }
  catch { throw new Error('Không lưu được trên thiết bị. Hãy kiểm tra dung lượng Safari.'); }
}

export function connected() { return true; }
export async function readSheet() {
  const data = load();
  return { profile: data.profile, measurements: data.measurements.map((m, i) => ({ ...m, row: i + 2 })), rowCount: data.measurements.length, measureSheetId: 0 };
}
export async function writeProfile(profile) { const data = load(); data.profile = profile; save(data); }
export async function addMeasurement(measurement) {
  const data = load();
  if (data.measurements.some(m => m.id === measurement.id)) throw new Error('Lần đo đã tồn tại.');
  data.measurements.push(measurement); save(data);
}
export async function updateMeasurement(measurement) {
  const data = load(), index = data.measurements.findIndex(m => m.id === measurement.id);
  if (index < 0) throw new Error('Không tìm thấy lần đo cần sửa.');
  const { row, ...entry } = measurement;
  data.measurements[index] = entry; save(data);
}
export async function deleteMeasurement(measurement) {
  const data = load(), index = data.measurements.findIndex(m => m.id === measurement.id);
  if (index < 0) throw new Error('Không tìm thấy lần đo cần xóa.');
  data.measurements.splice(index, 1); save(data);
}
export async function replaceSheet(profile, measurements) {
  save({ profile, measurements: measurements.map(({ row, ...m }) => m) });
}
