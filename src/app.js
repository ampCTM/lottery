// Browser entry: load data, keep state, wire events, render.
import { buildTabs, todayBangkok } from './lib/dates.js';
import { rankPairs } from './lib/stats.js';
import { allocate } from './lib/allocate.js';
import { formatSlip } from './lib/slip.js';
import {
  sameSlotHistory, frequency, digitDistribution, recentResults, parseCheckerInput, checkNumbers,
} from './lib/panels.js';
import { loadSettings, saveSettings, clampSettings } from './ui/settings.js';
import {
  renderTabs, renderDrawHeader, renderControls, renderResult, renderRanking, renderStats, renderFooter, renderError,
} from './ui/views.js';

const root = document.getElementById('app');
const storage = (() => { try { return window.localStorage; } catch { return { getItem: () => null, setItem() {} }; } })();

const state = {
  draws: [], updatedAt: '', schedule: [], tabs: [], active: 0,
  settings: loadSettings(storage), years: 10, freqWindow: 50, checkerText: '',
};

async function loadJson(url) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.json();
}

function activeTab() {
  return state.tabs[state.active];
}

function compute() {
  const tab = activeTab();
  const { mode, weights, budget, count } = state.settings;
  const ranked = rankPairs(state.draws, mode, tab.date, weights);
  const allocation = allocate({ budget, count, mode, ranked });
  return { tab, ranked, allocation };
}

function renderDynamic() {
  const { tab, ranked, allocation } = compute();
  const { mode } = state.settings;
  const panels = {
    history: sameSlotHistory(state.draws, tab.date, state.years),
    years: state.years,
    freq: frequency(state.draws, mode, tab.date, state.freqWindow),
    freqWindow: state.freqWindow,
    digits: digitDistribution(state.draws, mode, tab.date, state.freqWindow),
    recent: recentResults(state.draws, tab.date, 20),
    checker: checkNumbers(parseCheckerInput(state.checkerText), ranked),
    checkerText: state.checkerText,
  };
  const last = state.draws[state.draws.length - 1];
  return renderResult(tab, ranked, mode)
    + renderRanking(allocation, ranked, tab)
    + renderStats(panels)
    + renderFooter({ lastDrawDate: last ? last.date : '', updatedAt: state.updatedAt });
}

/** Re-render while keeping focus and caret in whichever input the user is typing in. */
function keepFocus(fn) {
  const el = document.activeElement;
  const id = el && el.id;
  const caret = el && typeof el.selectionStart === 'number' ? [el.selectionStart, el.selectionEnd] : null;
  fn();
  if (!id) return;
  const again = document.getElementById(id);
  if (!again) return;
  again.focus({ preventScroll: true });
  if (caret && typeof again.setSelectionRange === 'function') {
    try { again.setSelectionRange(caret[0], caret[1]); } catch { /* number inputs don't support selection */ }
  }
}

function render() {
  const tab = activeTab();
  root.innerHTML = `
    ${renderTabs(state.tabs, state.active)}
    ${renderDrawHeader(tab)}
    <div id="controls">${renderControls(state.settings)}</div>
    <div id="dynamic">${renderDynamic()}</div>`;
  const activeBtn = root.querySelector('.tab.is-active');
  if (activeBtn) activeBtn.scrollIntoView({ block: 'nearest', inline: 'center' });
}

function refreshDynamic() {
  keepFocus(() => { document.getElementById('dynamic').innerHTML = renderDynamic(); });
}

function updateSettings(patch, { full = false } = {}) {
  state.settings = clampSettings({ ...state.settings, ...patch, weights: { ...state.settings.weights, ...(patch.weights || {}) } });
  saveSettings(storage, state.settings);
  if (full) render(); else refreshDynamic();
}

function setActive(index, { pushHash = true } = {}) {
  state.active = index;
  if (pushHash) history.replaceState(null, '', `#${state.tabs[index].date}`);
  render();
}

function showCopyStatus(text) {
  const el = root.querySelector('.copy-status');
  if (!el) return;
  el.textContent = text;
  clearTimeout(showCopyStatus.t);
  showCopyStatus.t = setTimeout(() => { el.textContent = ''; }, 2000);
}

async function copySlip() {
  const { tab, allocation } = compute();
  if (!allocation.items.length) return;
  const text = formatSlip({ drawDate: tab.date, mode: state.settings.mode, allocation });
  try {
    await navigator.clipboard.writeText(text);
    showCopyStatus('คัดลอกแล้ว');
    return;
  } catch { /* fall through */ }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.cssText = 'position:fixed;top:-1000px;opacity:0';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  ta.remove();
  if (ok) {
    showCopyStatus('คัดลอกแล้ว');
    return;
  }
  const status = root.querySelector('.copy-status');
  if (status) {
    status.innerHTML = '';
    const hint = document.createElement('span');
    hint.textContent = 'กดค้างเพื่อคัดลอก';
    const pre = document.createElement('pre');
    pre.className = 'slip-fallback';
    pre.textContent = text;
    status.append(hint, pre);
  }
}

let inputTimer;
function debounced(fn) {
  clearTimeout(inputTimer);
  inputTimer = setTimeout(fn, 250);
}

function bindEvents() {
  root.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-action]');
    if (!btn) return;
    const { action } = btn.dataset;
    if (action === 'tab') setActive(Number(btn.dataset.index));
    else if (action === 'mode') updateSettings({ mode: btn.dataset.mode }, { full: true });
    else if (action === 'copy') copySlip();
    else if (action === 'years') { state.years = Number(btn.dataset.years); refreshDynamic(); }
    else if (action === 'freq') { state.freqWindow = Number(btn.dataset.window); refreshDynamic(); }
  });
  root.addEventListener('input', (ev) => {
    const t = ev.target;
    if (t.id === 'budget') debounced(() => updateSettings({ budget: t.value }));
    else if (t.id === 'checker') { state.checkerText = t.value; debounced(refreshDynamic); }
    else if (t.id && t.id.startsWith('w-')) {
      const key = t.id.slice(2);
      const label = root.querySelector(`[data-weight-value="${key}"]`);
      if (label) label.textContent = t.value;
      debounced(() => updateSettings({ weights: { [key]: t.value } }));
    }
  });
  root.addEventListener('change', (ev) => {
    if (ev.target.id === 'count') updateSettings({ count: ev.target.value });
  });
  window.addEventListener('hashchange', () => {
    const i = state.tabs.findIndex((t) => `#${t.date}` === location.hash);
    if (i >= 0 && i !== state.active) setActive(i, { pushHash: false });
  });
}

async function start() {
  try {
    const [drawsFile, scheduleFile] = await Promise.all([loadJson('data/draws.json'), loadJson('data/schedule.json')]);
    state.draws = (drawsFile.draws || []).slice().sort((a, b) => (a.date < b.date ? -1 : 1));
    state.updatedAt = drawsFile.updatedAt || '';
    state.schedule = scheduleFile.draws || [];
    if (!state.draws.length) throw new Error('no draws');
  } catch (err) {
    console.error(err);
    root.innerHTML = renderError('โหลดข้อมูลผลหวยไม่สำเร็จ ลองรีเฟรชอีกครั้ง');
    return;
  }
  const { tabs, defaultIndex } = buildTabs(state.draws, state.schedule, todayBangkok());
  state.tabs = tabs;
  const fromHash = tabs.findIndex((t) => `#${t.date}` === location.hash);
  state.active = fromHash >= 0 ? fromHash : defaultIndex;
  bindEvents();
  render();
}

start();
