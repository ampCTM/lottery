// Copy text to the clipboard: Clipboard API first, then a selected-textarea fallback
// (needed in some in-app browsers such as LINE, and on plain http).

/**
 * @param {string} text
 * @param {{clipboard?: {writeText:(t:string)=>Promise<void>}, doc: Document}} env
 * @returns {Promise<boolean>} true when the text was copied
 */
export async function copyText(text, { clipboard, doc }) {
  if (clipboard && typeof clipboard.writeText === 'function') {
    try {
      await clipboard.writeText(text);
      return true;
    } catch {
      // fall through to the textarea method
    }
  }
  const ta = doc.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.top = '-1000px';
  ta.style.opacity = '0';
  doc.body.appendChild(ta);
  let ok = false;
  try {
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, text.length); // iOS ignores select() alone
    ok = Boolean(doc.execCommand('copy'));
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}
