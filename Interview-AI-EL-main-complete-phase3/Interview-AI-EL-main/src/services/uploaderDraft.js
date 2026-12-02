/**
 * Draft of the resume-upload form, kept in sessionStorage so a reload or tab switch does not lose
 * what you typed.
 *
 * The key includes the signed-in identity, so a draft written by one account (or as a guest) is
 * never shown to another, and `clearDraft()` wipes it when a new session starts. That prevents the
 * previous resume or job description reappearing after "+ New Session" or a switch of account.
 * Drafts stay in this browser tab only; they are never synced to the server.
 */
import { getIdentity } from './userStorage.js';

const keyFor = () => `interview-ai-uploader-draft:${getIdentity() || 'guest'}`;

export function loadDraft() {
  try {
    const raw = sessionStorage.getItem(keyFor());
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

export function saveDraft(draft) {
  try {
    sessionStorage.setItem(keyFor(), JSON.stringify(draft));
  } catch (_) { /* storage full or unavailable */ }
}

export function clearDraft() {
  try {
    sessionStorage.removeItem(keyFor());
    sessionStorage.removeItem('interview-ai-uploader-draft'); // legacy, un-scoped key
  } catch (_) { /* ignore */ }
}
