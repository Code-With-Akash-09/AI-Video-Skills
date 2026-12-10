// Google Sheets API v4 client helpers called directly from the browser using the in-memory OAuth access token
import { workspaceFetch } from '/google-drive.js';

export function quoteSheetName(sheetTitle) {
  return `'${String(sheetTitle).replace(/'/g, "''")}'`;
}

export function columnLetter(indexZeroBased) {
  let n = indexZeroBased;
  let s = '';
  while (n >= 0) {
    s = String.fromCharCode((n % 26) + 65) + s;
    n = Math.floor(n / 26) - 1;
  }
  return s;
}

export async function listSpreadsheets(q = '') {
  const qParts = ["mimeType = 'application/vnd.google-apps.spreadsheet'", 'trashed = false'];
  const rawQ = String(q || '').trim();
  if (rawQ) {
    qParts.push(`name contains '${rawQ.replace(/['\\]/g, '\\$&')}'`);
  }
  const params = new URLSearchParams({
    pageSize: '40',
    orderBy: 'modifiedTime desc',
    q: qParts.join(' and '),
    fields: 'files(id,name,modifiedTime,webViewLink)',
  });
  const res = await workspaceFetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`);
  const data = await res.json();
  return Array.isArray(data.files) ? data.files : [];
}

export async function createSpreadsheet({
  title,
  sheetTitle = 'Videos',
  headers = ['Title', 'Format / Details', 'File', 'Status', 'Created At'],
}) {
  const res = await workspaceFetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      properties: { title: String(title || 'AI Video Content Tracker').trim().slice(0, 140) },
      sheets: [{ properties: { title: String(sheetTitle || 'Videos').trim().slice(0, 80) || 'Videos' } }],
    }),
  });
  const created = await res.json();
  if (headers && headers.length && created?.spreadsheetId) {
    const actualTitle = created.sheets?.[0]?.properties?.title || sheetTitle;
    await updateSheetRange(created.spreadsheetId, actualTitle, 'A1', [headers.map((h) => String(h))]);
  }
  return created;
}

export async function getSpreadsheetMeta(spreadsheetId) {
  const res = await workspaceFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=spreadsheetId,properties.title,spreadsheetUrl,sheets.properties(sheetId,title,gridProperties)`
  );
  return res.json();
}

export async function readSheetValues(spreadsheetId, sheetTitle, rangeSuffix = 'A1:Z200') {
  const range = `${quoteSheetName(sheetTitle)}!${rangeSuffix}`;
  const res = await workspaceFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}`
  );
  const data = await res.json();
  return Array.isArray(data.values) ? data.values : [];
}

export async function appendSheetRows(spreadsheetId, sheetTitle, values) {
  const range = `${quoteSheetName(sheetTitle)}!A1`;
  const res = await workspaceFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ values }),
    }
  );
  return res.json();
}

export async function updateSheetRange(spreadsheetId, sheetTitle, a1Range, values) {
  const range = `${quoteSheetName(sheetTitle)}!${a1Range}`;
  const res = await workspaceFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ values }),
    }
  );
  return res.json();
}

export async function clearSheetRange(spreadsheetId, sheetTitle, a1Range) {
  const range = `${quoteSheetName(sheetTitle)}!${a1Range}`;
  const res = await workspaceFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}:clear`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    }
  );
  return res.json();
}
