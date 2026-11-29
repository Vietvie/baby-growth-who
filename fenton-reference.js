const URL = 'https://opendataarchive.github.io/raw-data/fenton2025_lmsdata.csv';
const CACHE_KEY = 'fenton-2025-reference-v1';

function parseCsv(text) {
  return text.trim().split(/\r?\n/).map(line => {
    const cells = [], expression = /(?:^|,)(?:"([^"]*(?:""[^"]*)*)"|([^,]*))/g;
    for (const match of line.matchAll(expression)) cells.push((match[1] ?? match[2]).replace(/""/g, '"'));
    return cells;
  });
}

function parseReference(csv) {
  const rows = parseCsv(csv);
  const headers = rows.shift();
  const at = name => headers.indexOf(name);
  if (['age', 'gender', 'measure', 'L', 'M', 'S'].some(name => at(name) < 0)) throw new Error('Bảng tham chiếu Fenton thiếu cột.');
  const data = { girls: { weight: [], length: [] }, boys: { weight: [], length: [] } };
  for (const row of rows) {
    const sex = row[at('gender')] === 'f' ? 'girls' : row[at('gender')] === 'm' ? 'boys' : null;
    const kind = row[at('measure')];
    if (!sex || !(kind in data[sex])) continue;
    const age = Number(row[at('age')]), L = Number(row[at('L')]), M = Number(row[at('M')]), S = Number(row[at('S')]);
    if (![age, L, M, S].every(Number.isFinite) || M <= 0 || S <= 0) throw new Error('Bảng tham chiếu Fenton có giá trị lỗi.');
    data[sex][kind].push([Math.round(age * 14), L, kind === 'weight' ? M / 1000 : M, S]);
  }
  for (const sex of ['girls', 'boys']) for (const kind of ['weight', 'length']) {
    const table = data[sex][kind];
    table.sort((a, b) => a[0] - b[0]);
    if (table.length < 180 || table.at(-1)[0] !== 700 || table.some((row, i) => i && row[0] <= table[i - 1][0])) {
      throw new Error('Bảng tham chiếu Fenton không đầy đủ.');
    }
  }
  return data;
}

export async function loadFentonReference() {
  try {
    const cached = localStorage.getItem(CACHE_KEY);
    if (cached) {
      const data = JSON.parse(cached);
      if (data?.girls?.weight?.length > 180 && data?.girls?.length?.length > 180 && data?.boys?.weight?.length > 180 && data?.boys?.length?.length > 180) return data;
    }
  } catch {}
  const response = await fetch(URL, { mode: 'cors' });
  if (!response.ok) throw new Error(`Không tải được Fenton (${response.status}).`);
  const data = parseReference(await response.text());
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(data)); } catch {}
  return data;
}
