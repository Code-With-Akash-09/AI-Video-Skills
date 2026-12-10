// Client-side Firebase Auth (Google Sign-In) + in-memory OAuth token management + direct Google Drive API calls
import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/11.3.1/firebase-app.js';
import { getAuth, signInWithPopup, GoogleAuthProvider, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/11.3.1/firebase-auth.js';

export const SCOPES = [
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/drive.activity',
  'https://www.googleapis.com/auth/drive.activity.readonly',
  'https://www.googleapis.com/auth/drive.appdata',
  'https://www.googleapis.com/auth/drive.apps.readonly',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.install',
  'https://www.googleapis.com/auth/drive.meet.readonly',
  'https://www.googleapis.com/auth/drive.metadata',
  'https://www.googleapis.com/auth/drive.metadata.readonly',
  'https://www.googleapis.com/auth/drive.photos.readonly',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/drive.scripts',
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/spreadsheets.readonly',
];

let authInstance = null;
let providerInstance = null;
let isSigningIn = false;
// In-memory only: never persist OAuth access tokens in localStorage or sessionStorage.
let cachedAccessToken = null;
let currentUser = null;

async function ensureAuth() {
  if (authInstance && providerInstance) return { auth: authInstance, provider: providerInstance };
  const res = await fetch('/api/firebase-config', { cache: 'no-store' });
  if (!res.ok) throw new Error('Unable to load sign-in configuration');
  const firebaseConfig = await res.json();
  const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  authInstance = getAuth(app);
  providerInstance = new GoogleAuthProvider();
  for (const scope of SCOPES) {
    providerInstance.addScope(scope);
  }
  providerInstance.setCustomParameters({
    prompt: 'consent',
    include_granted_scopes: 'true',
  });
  return { auth: authInstance, provider: providerInstance };
}

export async function initAuth(onAuthSuccess, onAuthFailure) {
  const { auth } = await ensureAuth();
  return onAuthStateChanged(auth, (user) => {
    currentUser = user;
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.(user);
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.(null);
    }
  });
}

export async function googleSignIn() {
  const { auth, provider } = await ensureAuth();
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google access permission was not granted');
    }
    cachedAccessToken = credential.accessToken;
    currentUser = result.user;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export function getAccessToken() {
  return cachedAccessToken;
}

export function getCurrentUser() {
  return currentUser;
}

export async function logout() {
  const { auth } = await ensureAuth();
  cachedAccessToken = null;
  currentUser = null;
  await auth.signOut();
}

export async function workspaceFetch(url, options = {}) {
  const token = cachedAccessToken;
  if (!token) {
    const err = new Error('Please sign in with Google first');
    err.code = 'AUTH_REQUIRED';
    throw err;
  }
  const headers = new Headers(options.headers || {});
  headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(url, { ...options, headers });
  if (res.status === 401) {
    cachedAccessToken = null;
    const err = new Error('Google session expired. Please sign in again.');
    err.code = 'AUTH_REQUIRED';
    throw err;
  }
  if (!res.ok) {
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch {}
    const gErr = data?.error || {};
    const detailActivation = Array.isArray(gErr?.details)
      ? gErr.details.find((d) => d?.metadata?.activationUrl)?.metadata?.activationUrl ||
        gErr.details.find((d) => Array.isArray(d?.links))?.links?.[0]?.url
      : null;
    const msg =
      gErr?.message ||
      data?.error_description ||
      data?.message ||
      (typeof data?.error === 'string' ? data.error : '') ||
      (text && !text.startsWith('<') ? text.slice(0, 240) : '') ||
      `Workspace request failed (${res.status})`;
    const err = new Error(msg);
    err.status = res.status;
    err.reason = gErr?.errors?.[0]?.reason || gErr?.status || '';
    err.helpUrl = detailActivation || gErr?.helpUrl || null;
    throw err;
  }
  return res;
}

export async function inspectTokenScopes() {
  const token = cachedAccessToken;
  if (!token) throw new Error('Not signed in');
  const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(token)}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error_description || data?.error || 'Failed to inspect token');
  return {
    email: data.email || null,
    scopes: String(data.scope || '').split(/\s+/).filter(Boolean),
    expiresIn: Number(data.expires_in) || 0,
  };
}

export async function listDriveFiles({ q = '', kind = '', pageSize = 30 } = {}) {
  const params = new URLSearchParams({
    pageSize: String(Math.min(100, Math.max(1, Number(pageSize) || 30))),
    orderBy: 'modifiedTime desc',
    fields: 'files(id,name,mimeType,size,modifiedTime,webViewLink,iconLink,parents)',
  });
  const qParts = ['trashed = false'];
  const rawQ = String(q || '').trim();
  if (rawQ) {
    qParts.push(`name contains '${rawQ.replace(/['\\]/g, '\\$&')}'`);
  }
  if (kind === 'video') qParts.push(`(mimeType contains 'video/' or name contains '.mp4')`);
  else if (kind === 'folder') qParts.push(`mimeType = 'application/vnd.google-apps.folder'`);
  params.set('q', qParts.join(' and '));

  const res = await workspaceFetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`);
  const data = await res.json();
  return Array.isArray(data.files) ? data.files : [];
}

export async function createDriveFolder(name, parentId = null) {
  const meta = {
    name: String(name || '').trim().slice(0, 120),
    mimeType: 'application/vnd.google-apps.folder',
  };
  if (parentId && /^[a-zA-Z0-9_-]+$/.test(String(parentId))) meta.parents = [String(parentId)];
  const res = await workspaceFetch('https://www.googleapis.com/drive/v3/files?fields=id,name,mimeType,webViewLink', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(meta),
  });
  return res.json();
}

export async function uploadOutputToDrive({ file, name, folderId = null }) {
  const dlRes = await fetch(`/api/outputs/download?file=${encodeURIComponent(file)}`);
  if (!dlRes.ok) throw new Error(`Could not read generated file (${dlRes.status})`);
  const blob = await dlRes.blob();
  const meta = {
    name: name || file.split('/').pop() || 'video.mp4',
    mimeType: blob.type || 'video/mp4',
  };
  if (folderId && /^[a-zA-Z0-9_-]+$/.test(String(folderId))) meta.parents = [String(folderId)];
  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' }));
  form.append('file', blob, meta.name);
  const res = await workspaceFetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,size,modifiedTime,webViewLink',
    { method: 'POST', body: form }
  );
  return res.json();
}

export async function uploadLocalFileToDrive(fileObj, folderId = null) {
  const meta = {
    name: fileObj.name,
    mimeType: fileObj.type || 'application/octet-stream',
  };
  if (folderId) meta.parents = [folderId];
  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' }));
  form.append('file', fileObj);
  const res = await workspaceFetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,size,modifiedTime,webViewLink',
    { method: 'POST', body: form }
  );
  return res.json();
}

export async function renameDriveFile(id, name) {
  const res = await workspaceFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?fields=id,name,mimeType,size,modifiedTime,webViewLink`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: String(name || '').trim().slice(0, 160) }),
    }
  );
  return res.json();
}

export async function deleteDriveFile(id) {
  const res = await workspaceFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  if (res.status === 204) return { ok: true, id };
  return res.json().catch(() => ({ ok: true, id }));
}

export async function downloadDriveFile(id, fileName) {
  const res = await workspaceFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?alt=media`
  );
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName || 'drive-file';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
