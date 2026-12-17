// Browser entry: load data, keep state, wire events, render.
import { buildTabs, todayBangkok, sanitizeSchedule } from './lib/dates.js';
import { rankPairs } from './lib/stats.js';
import { allocate } from './lib/allocate.js';
import { formatSlip } from './lib/slip.js';
import {
  sameSlotHistory, frequency, digitDistribution, recentResults, parseCheckerInput, checkNumbers,
} from './lib/panels.js';
import { loadSettings, saveSettings, clampSettings } from './ui/settings.js';
import { createDebouncer } from './ui/debounce.js';
import { copyText } from './ui/copy.js';
import {
  renderTabs, renderDrawHeader, renderControls, renderResult, renderRanking, renderStats, renderFooter, renderError,
  renderChecker, renderCheckerResults, renderAllRanks,
} from './ui/views.js';

const LOAD_ERROR = 'โหลดข้อมูลผลหวยไม่สำเร็จ ลองรีเฟรชอีกครั้ง';
const root = document.getElementById('app');
const storage = (() => { try { return window.localStorage; } catch { return { getItem: () => null, setItem() {} }; } })();
const debouncer = createDebouncer(250);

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
  const { mode, weights, budget, count, unit } = state.settings;
  const ranked = rankPairs(state.draws, mode, tab.date, weights);
  const allocation = allocate({ budget, count, mode, ranked, unit });
  return { tab, ranked, allocation };
}

function renderDynamic({ tab, ranked, allocation }) {
  const { mode } = state.settings;
  return renderResult(tab, ranked, mode)
    + renderRanking(allocation, ranked, tab)
    + renderAllRanks(ranked, allocation, tab)
    + renderStats({
      history: sameSlotHistory(state.draws, tab.date, state.years),
      years: state.years,
      freq: frequency(state.draws, mode, tab.date, state.freqWindow),
      freqWindow: state.freqWindow,
      digits: digitDistribution(state.draws, mode, tab.date, state.freqWindow),
      recent: recentResults(state.draws, tab.date, 20),
    });
}

function updateCheckerResults(ranked) {
  const list = document.getElementById('checker-results');
  if (list) list.innerHTML = renderCheckerResults(checkNumbers(parseCheckerInput(state.checkerText), ranked));
}

function render() {
  const computed = compute();
  const last = state.draws[state.draws.length - 1];
  root.innerHTML = `
    ${renderTabs(state.tabs, state.active)}
    ${renderDrawHeader(computed.tab)}
    <div id="controls">${renderControls(state.settings)}</div>
    <div id="dynamic">${renderDynamic(computed)}</div>
    ${renderChecker(state.checkerText)}
    ${renderFooter({ lastDrawDate: last ? last.date : '', updatedAt: state.updatedAt })}`;
  updateCheckerResults(computed.ranked);
  const activeBtn = root.querySelector('.tab.is-active');
  if (activeBtn) activeBtn.scrollIntoView({ block: 'nearest', inline: 'center' });
}

/** Re-render the parts that depend on settings. Controls and the checker input are left alone. */
function refreshDynamic() {
  const computed = compute();
  document.getElementById('dynamic').innerHTML = renderDynamic(computed);
  updateCheckerResults(computed.ranked);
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

let statusTimer;
function showCopyStatus(text) {
  const el = root.querySelector('.copy-status');
  if (!el) return;
  clearTimeout(statusTimer);
  el.textContent = text;
  statusTimer = setTimeout(() => { el.textContent = ''; }, 2000);
}

function showManualCopy(text) {
  const el = root.querySelector('.copy-status');
  if (!el) return;
  clearTimeout(statusTimer);
  el.innerHTML = '';
  const hint = document.createElement('span');
  hint.textContent = 'กดค้างเพื่อคัดลอก';
  const pre = document.createElement('pre');
  pre.className = 'slip-fallback';
  pre.textContent = text;
  el.append(hint, pre);
}

async function copySlip() {
  const { tab, allocation } = compute();
  if (!allocation.items.length) return;
  const text = formatSlip({ drawDate: tab.date, mode: state.settings.mode, allocation });
  const ok = await copyText(text, { clipboard: navigator.clipboard, doc: document });
  if (ok) showCopyStatus('คัดลอกแล้ว');
  else showManualCopy(text);
}

function bindEvents() {
  root.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-action]');
    if (!btn) return;
    debouncer.flush(); // apply anything typed in the last 250 ms before acting on it
    const { action } = btn.dataset;
    if (action === 'tab') setActive(Number(btn.dataset.index));
    else if (action === 'mode') updateSettings({ mode: btn.dataset.mode }, { full: true });
    else if (action === 'copy') copySlip();
    else if (action === 'years') { state.years = Number(btn.dataset.years); refreshDynamic(); }
    else if (action === 'freq') { state.freqWindow = Number(btn.dataset.window); refreshDynamic(); }
  });
  root.addEventListener('input', (ev) => {
    const t = ev.target;
    if (t.id === 'budget') debouncer.schedule('budget', () => updateSettings({ budget: t.value }));
    else if (t.id === 'unit') debouncer.schedule('unit', () => updateSettings({ unit: t.value }));
    else if (t.id === 'checker') {
      state.checkerText = t.value;
      debouncer.schedule('checker', () => updateCheckerResults(compute().ranked));
    } else if (t.id && t.id.startsWith('w-')) {
      const key = t.id.slice(2);
      const label = root.querySelector(`[data-weight-value="${key}"]`);
      if (label) label.textContent = t.value;
      debouncer.schedule(t.id, () => updateSettings({ weights: { [key]: t.value } }));
    }
  });
  root.addEventListener('change', (ev) => {
    if (ev.target.id === 'count' || ev.target.id === 'unit') {
      debouncer.flush();
      updateSettings({ [ev.target.id]: ev.target.value });
    } else {
      debouncer.flush();
    }
  });
  window.addEventListener('hashchange', () => {
    const i = state.tabs.findIndex((t) => `#${t.date}` === location.hash);
    if (i >= 0 && i !== state.active) {
      debouncer.flush();
      setActive(i, { pushHash: false });
    }
  });
}

async function start() {
  try {
    const drawsFile = await loadJson('data/draws.json');
    state.draws = (drawsFile.draws || []).slice().sort((a, b) => (a.date < b.date ? -1 : 1));
    state.updatedAt = drawsFile.updatedAt || '';
    if (!state.draws.length) throw new Error('no draws');
  } catch (err) {
    console.error(err);
    root.innerHTML = renderError(LOAD_ERROR);
    return;
  }
  try {
    // A typo in the hand-edited schedule must never take the site down: fall back to the date rules.
    state.schedule = sanitizeSchedule((await loadJson('data/schedule.json')).draws);
  } catch (err) {
    console.warn('schedule.json ignored:', err);
    state.schedule = [];
  }
  try {
    const { tabs, defaultIndex } = buildTabs(state.draws, state.schedule, todayBangkok());
    state.tabs = tabs;
    const fromHash = tabs.findIndex((t) => `#${t.date}` === location.hash);
    state.active = fromHash >= 0 ? fromHash : defaultIndex;
    bindEvents();
    render();
  } catch (err) {
    console.error(err);
    root.innerHTML = renderError(LOAD_ERROR);
  }
}

start();
