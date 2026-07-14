(() => {
  const STORAGE_KEY = 'magicCalculatorSettings.v1';
  const defaultSettings = { pin: '1212', magicEnabled: false, vibrationEnabled: true, layout: 'compact', profiles: [], usedCodes: [] };
  const state = { tokens: [], current: '0', justEvaluated: false };
  const $ = (id) => document.getElementById(id);
  const display = $('display');
  const history = $('history');
  const app = $('app');
  let settings = loadSettings();

  function loadSettings() {
    try { return { ...defaultSettings, ...(JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}) }; }
    catch { return { ...defaultSettings }; }
  }
  function saveSettings() { localStorage.setItem(STORAGE_KEY, JSON.stringify(settings)); }
  function setLayout(layout) { settings.layout = layout; app.classList.toggle('extended', layout === 'extended'); app.classList.toggle('compact', layout !== 'extended'); saveSettings(); }
  function formatNumber(value) {
    if (!Number.isFinite(value)) return 'Error';
    const rounded = Math.round((value + Number.EPSILON) * 1e10) / 1e10;
    return String(rounded).replace(/\.0+$/, '');
  }
  function expressionText(tokens, current = state.current) {
    const parts = tokens.map(t => t.value);
    if (current !== '0' || !parts.length) parts.push(current);
    return parts.join(' ');
  }
  function render() { display.textContent = state.current; }
  function inputDigit(value) {
    if (state.justEvaluated) { state.tokens = []; state.current = '0'; state.justEvaluated = false; }
    if (value === '.') {
      if (!state.current.includes('.')) state.current += '.';
      return render();
    }
    state.current = state.current === '0' ? value : state.current + value;
    render();
  }
  function pushOperator(op) {
    if (state.current !== '0' || !state.tokens.length || state.justEvaluated) {
      state.tokens.push({ type: 'number', value: state.current });
    }
    if (state.tokens[state.tokens.length - 1]?.type === 'op') state.tokens[state.tokens.length - 1].value = op;
    else state.tokens.push({ type: 'op', value: op });
    state.current = '0'; state.justEvaluated = false; render();
  }
  function clearAll() { state.tokens = []; state.current = '0'; state.justEvaluated = false; history.innerHTML = '<div>2.32×9= 20.88</div><div>lg(10)= 1</div>'; render(); }
  function backspace() { if (state.justEvaluated) return clearAll(); state.current = state.current.length > 1 ? state.current.slice(0, -1) : '0'; render(); }
  function compute(tokens, current) {
    const full = [...tokens, { type: 'number', value: current }];
    if (!full.length) return Number(current);
    const normalized = full.map(t => t.type === 'op' ? ({...t, value: ({'×':'*','÷':'/','−':'-','^':'**'}[t.value] || t.value)}) : t);
    if (normalized.some((t, index) => (index % 2 === 0) !== (t.type === 'number'))) return Number(current);
    let expr = normalized.map(t => t.value).join('');
    if (!/^[0-9.+\-*/%()\s*]+$/.test(expr)) return NaN;
    return Function(`"use strict"; return (${expr})`)();
  }
  function findReveal(tokens, current) {
    if (!settings.magicEnabled) return null;
    const values = [...tokens, { type: 'number', value: current }].filter(t => t.type === 'number').map(t => t.value);
    const ops = tokens.filter(t => t.type === 'op').map(t => t.value);
    if (!ops.includes('×') || values.length < 3) return null;
    const candidates = values.filter(v => /^\d{3}$/.test(v));
    for (const code of candidates) {
      if (settings.usedCodes.includes(code)) continue;
      const profile = settings.profiles.find(p => p.codes.includes(code));
      if (profile && profile.output) return { code, output: profile.output };
    }
    return null;
  }
  function markCodeUsed(code) {
    const allCodes = [...new Set(settings.profiles.flatMap(p => p.codes))];
    settings.usedCodes = [...new Set([...settings.usedCodes, code])].filter(c => allCodes.includes(c));
    if (allCodes.length > 1 && settings.usedCodes.length >= allCodes.length) settings.usedCodes = [code];
    saveSettings();
  }
  function equals() {
    const expr = expressionText(state.tokens, state.current);
    const reveal = findReveal(state.tokens, state.current);
    if (reveal) {
      state.current = reveal.output;
      markCodeUsed(reveal.code);
      if (settings.vibrationEnabled && navigator.vibrate) navigator.vibrate(35);
    } else {
      state.current = formatNumber(compute(state.tokens, state.current));
    }
    history.innerHTML = `<div>${expr}= ${state.current}</div>`;
    state.tokens = []; state.justEvaluated = true; render(); refreshAdmin();
  }
  function unary(fn) {
    const n = Number(state.current); let result = n;
    if (fn === 'sqrt') result = Math.sqrt(n);
    if (fn === 'log') result = Math.log10(n);
    if (fn === 'ln') result = Math.log(n);
    state.current = formatNumber(result); state.justEvaluated = true; render();
  }
  document.querySelectorAll('[data-input]').forEach(btn => btn.addEventListener('click', () => inputDigit(btn.dataset.input)));
  document.querySelectorAll('[data-op]').forEach(btn => btn.addEventListener('click', () => pushOperator(btn.dataset.op)));
  document.querySelectorAll('[data-action]').forEach(btn => btn.addEventListener('click', () => {
    const action = btn.dataset.action;
    if (action === 'clear') clearAll(); if (action === 'backspace') backspace(); if (action === 'equals') equals(); if (action === 'layout') setLayout(settings.layout === 'extended' ? 'compact' : 'extended');
  }));
  document.querySelectorAll('[data-fn]').forEach(btn => btn.addEventListener('click', () => btn.dataset.fn !== 'noop' && unary(btn.dataset.fn)));
  $('layoutToggle').addEventListener('click', () => setLayout(settings.layout === 'extended' ? 'compact' : 'extended'));

  let titleTimer = null;
  $('appTitle').addEventListener('pointerdown', () => { titleTimer = setTimeout(openPin, 650); });
  ['pointerup','pointerleave','pointercancel'].forEach(ev => $('appTitle').addEventListener(ev, () => clearTimeout(titleTimer)));
  function openPin() { $('pinInput').value = ''; $('pinError').textContent = ''; $('pinDialog').showModal(); setTimeout(() => $('pinInput').focus(), 50); }
  $('pinForm').addEventListener('submit', (event) => {
    event.preventDefault();
    if (event.submitter?.value === 'cancel') return $('pinDialog').close();
    if ($('pinInput').value === settings.pin) { $('pinDialog').close(); openAdmin(); }
    else $('pinError').textContent = 'Wrong PIN';
  });
  function openAdmin() { refreshAdmin(); $('adminDialog').showModal(); }
  $('closeAdmin').addEventListener('click', () => $('adminDialog').close());
  $('magicEnabled').addEventListener('change', e => { settings.magicEnabled = e.target.checked; saveSettings(); refreshAdmin(); });
  $('vibrationEnabled').addEventListener('change', e => { settings.vibrationEnabled = e.target.checked; saveSettings(); });
  $('layoutSelect').addEventListener('change', e => setLayout(e.target.value));
  $('pinSetting').addEventListener('change', e => { if (/^\d{4}$/.test(e.target.value)) { settings.pin = e.target.value; saveSettings(); } refreshAdmin(); });
  $('resetRotation').addEventListener('click', () => { settings.usedCodes = []; saveSettings(); refreshAdmin(); });
  $('saveProfile').addEventListener('click', () => {
    const label = $('profileLabel').value.trim() || 'Reveal';
    const output = $('profileOutput').value.trim();
    const codes = [...new Set($('profileCodes').value.split(',').map(c => c.trim()).filter(c => /^\d{3}$/.test(c)))];
    if (!output || !codes.length) return;
    const existing = settings.profiles.find(p => p.label.toLowerCase() === label.toLowerCase());
    if (existing) { existing.output = output; existing.codes = codes; }
    else settings.profiles.push({ id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), label, output, codes });
    settings.usedCodes = settings.usedCodes.filter(code => settings.profiles.some(p => p.codes.includes(code)));
    $('profileLabel').value = ''; $('profileOutput').value = ''; $('profileCodes').value = '';
    saveSettings(); refreshAdmin();
  });
  function refreshAdmin() {
    $('magicEnabled').checked = settings.magicEnabled; $('vibrationEnabled').checked = settings.vibrationEnabled; $('layoutSelect').value = settings.layout; $('pinSetting').value = '';
    const allCodes = [...new Set(settings.profiles.flatMap(p => p.codes))];
    $('stats').textContent = `Profiles: ${settings.profiles.length} | Available codes: ${allCodes.filter(c => !settings.usedCodes.includes(c)).length} | Blocked codes: ${settings.usedCodes.length}`;
    $('profiles').innerHTML = settings.profiles.map(p => `<div class="profile"><strong>${escapeHtml(p.label)}</strong><small>Output: ${escapeHtml(p.output)}</small><small>Codes: ${p.codes.map(c => settings.usedCodes.includes(c) ? c + ' blocked' : c).join(', ')}</small><div class="profile-actions"><button data-edit="${p.id}">Edit</button><button data-delete="${p.id}">Delete</button></div></div>`).join('');
    document.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => { const p = settings.profiles.find(x => x.id === b.dataset.edit); if (!p) return; $('profileLabel').value = p.label; $('profileOutput').value = p.output; $('profileCodes').value = p.codes.join(', '); }));
    document.querySelectorAll('[data-delete]').forEach(b => b.addEventListener('click', () => { settings.profiles = settings.profiles.filter(p => p.id !== b.dataset.delete); settings.usedCodes = settings.usedCodes.filter(code => settings.profiles.some(p => p.codes.includes(code))); saveSettings(); refreshAdmin(); }));
  }
  function escapeHtml(s) { return String(s).replace(/[&<>'"]/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[ch])); }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
  setLayout(settings.layout); render();
})();
