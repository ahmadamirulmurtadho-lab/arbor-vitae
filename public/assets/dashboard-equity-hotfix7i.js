(() => {
  'use strict';

  if (window.ACMSDashboardHotfix7I) return;

  const VERSION = '1.6.0-alpha5-r7-fix9-fin-eq-001-r2-current-stock';
  const BASE = window.ACMS_DASHBOARD;
  if (!BASE?.render) return;

  const PAGE_SIZE = 500;
  const ANALYSIS_EVENT_TYPES = new Set([
    'income', 'debt_increase', 'receivable_payment', 'dividend_income',
    'expense', 'debt_payment', 'loan_given', 'valuation'
  ]);
  const state = {
    context: null,
    requestId: 0,
    historicalCache: null,
    historicalCacheUser: null,
    historicalCacheAt: 0,
    chartRows: [],
    chartMode: 'daily',
    detailsVisible: false,
    selectedDetailDate: ''
  };

  const el = (id) => document.getElementById(id);
  const num = (value) => {
    if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
    const parsed = Number(String(value ?? '').trim());
    return Number.isFinite(parsed) ? parsed : 0;
  };
  const normalizeDate = (value) => {
    const raw = String(value ?? '').trim();
    const match = raw.match(/^(\d{4}-\d{2}-\d{2})/);
    return match ? match[1] : raw.slice(0, 10);
  };
  const normalizeType = (value) => String(value ?? '').trim().toLowerCase();
  function normalizeTransaction(source) {
    const tx = source && typeof source === 'object' ? { ...source } : {};
    tx.transaction_date = normalizeDate(tx.transaction_date);
    tx.transaction_type = normalizeType(tx.transaction_type);
    if (tx.transaction_type === 'encrypted') {
      throw new Error('Data transaksi masih terenkripsi dan belum berhasil dibuka oleh Privacy Vault.');
    }
    tx.amount = num(tx.amount);
    tx.valuation_direction = num(tx.valuation_direction || 1) || 1;
    return tx;
  }

  function compareISO(a, b) {
    return String(a || '').localeCompare(String(b || ''));
  }

  function addDaysISO(iso, days) {
    const [y, m, d] = String(iso).split('-').map(Number);
    const date = new Date(Date.UTC(y, m - 1, d));
    date.setUTCDate(date.getUTCDate() + days);
    return [
      date.getUTCFullYear(),
      String(date.getUTCMonth() + 1).padStart(2, '0'),
      String(date.getUTCDate()).padStart(2, '0')
    ].join('-');
  }

  function modeKey(userId) {
    return `acms:r7i:equity-chart-mode:${userId || 'guest'}`;
  }

  function readMode(userId) {
    try {
      return localStorage.getItem(modeKey(userId)) === 'period' ? 'period' : 'daily';
    } catch {
      return 'daily';
    }
  }

  function writeMode(userId, mode) {
    const normalized = mode === 'period' ? 'period' : 'daily';
    try { localStorage.setItem(modeKey(userId), normalized); } catch {}
    return normalized;
  }


  function scaleModeKey(userId) {
    return `acms:r7i:equity-scale-mode:${userId || 'guest'}`;
  }

  function readScaleMode(userId) {
    try { return localStorage.getItem(scaleModeKey(userId)) === 'focus' ? 'focus' : 'original'; }
    catch { return 'original'; }
  }

  function writeScaleMode(userId, mode) {
    const normalized = mode === 'focus' ? 'focus' : 'original';
    try { localStorage.setItem(scaleModeKey(userId), normalized); } catch {}
    return normalized;
  }

  function fullMoneyAxis(value) {
    const n = Math.round(num(value));
    try { return `Rp${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(n)}`; }
    catch { return `Rp${n}`; }
  }

  function axisMoney(value, scaleMode) {
    return scaleMode === 'focus' ? shortMoney(value) : fullMoneyAxis(value);
  }

  function syncScaleButtons(userId) {
    const mode = readScaleMode(userId);
    document.querySelectorAll('[data-equity-scale]').forEach((button) => {
      const active = button.dataset.equityScale === mode;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    const note = document.querySelector('#dashboardEquityPanel [data-chart-scale-note]');
    if (note) note.textContent = mode === 'focus'
      ? 'Skala fokus: label sumbu diringkas dan tanda skala diperbanyak; nilai data dan posisi proporsional tidak diubah.'
      : 'Skala asli: sumbu menampilkan nilai rupiah penuh; data dan proporsi grafik tetap canonical.';
  }

  function chartScrollViewport(target) {
    return target?.querySelector('[data-chart-scroll]') || target;
  }

  function bindChartTooltip(target) {
    if (!target) return;
    const hideAll = () => {
      const tooltip = target.querySelector('.chart-value-tooltip');
      if (!tooltip) return;
      tooltip.dataset.pinned = '0';
      tooltip.hidden = true;
    };
    const viewport = chartScrollViewport(target);
    if (viewport && viewport.dataset.chartTooltipScrollBound !== '1') {
      viewport.dataset.chartTooltipScrollBound = '1';
      viewport.addEventListener('scroll', hideAll, { passive: true });
    }
    if (target.dataset.chartTooltipBound === '1') return;
    target.dataset.chartTooltipBound = '1';
    const hide = () => {
      const tooltip = target.querySelector('.chart-value-tooltip');
      if (tooltip && tooltip.dataset.pinned !== '1') tooltip.hidden = true;
    };
    const show = (event, pin = false) => {
      const datum = event.target?.closest?.('[data-chart-tooltip]');
      const tooltip = target.querySelector('.chart-value-tooltip');
      if (!datum || !tooltip) { if (!pin) hide(); return; }
      tooltip.textContent = datum.getAttribute('data-chart-tooltip') || '';
      tooltip.hidden = false;
      tooltip.dataset.pinned = pin ? '1' : '0';
      const rect = target.getBoundingClientRect();
      const left = Math.max(8, Math.min(rect.width - Math.min(300, tooltip.offsetWidth || 220) - 8, event.clientX - rect.left + 14));
      const top = Math.max(8, event.clientY - rect.top - 54);
      tooltip.style.left = `${left}px`;
      tooltip.style.top = `${top}px`;
    };
    target.addEventListener('pointermove', (event) => show(event, false));
    target.addEventListener('pointerleave', hide);
    target.addEventListener('click', (event) => {
      const datum = event.target?.closest?.('[data-chart-tooltip]');
      const tooltip = target.querySelector('.chart-value-tooltip');
      if (!tooltip) return;
      if (!datum) { hideAll(); return; }
      show(event, true);
    });
  }

  function localTodayISO() {
    const d = new Date();
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  }

  function currentNetworkDateISO() {
    const networkDate = normalizeDate(window.ACMS_APP_BRIDGE?.getNetworkDateISO?.() || '');
    return /^\d{4}-\d{2}-\d{2}$/.test(networkDate) ? networkDate : localTodayISO();
  }

  function dataDateModeKey(userId) {
    // Legacy RC8 key is intentionally retained so Cash Flow and Equity share one preference.
    return `acms:cashflow:data-date-mode:${userId || 'guest'}`;
  }

  function manualDataDateKey(userId) {
    return `acms:cashflow:manual-data-date:${userId || 'guest'}`;
  }

  function readDataDateMode(userId) {
    try {
      const value = localStorage.getItem(dataDateModeKey(userId));
      return value === 'last_tx' || value === 'manual' || value === 'period_end' ? value : 'today';
    } catch {
      return 'today';
    }
  }

  function readManualDataDate(userId) {
    try { return normalizeDate(localStorage.getItem(manualDataDateKey(userId)) || ''); }
    catch { return ''; }
  }

  function clampISO(value, min, max) {
    if (!value) return '';
    if (min && compareISO(value, min) < 0) return min;
    if (max && compareISO(value, max) > 0) return max;
    return value;
  }

  function samePeriod(a, b) {
    return Boolean(a?.start && a?.end && b?.start && b?.end && a.start === b.start && a.end === b.end);
  }

  function activePeriodFrom(snapshot, periods) {
    const markedActive = periods.find((period) => period?.is_active === true);
    if (markedActive) return markedActive;

    // Safety fallback only: never treat whichever historical period the user is viewing
    // as the active period. If legacy data lacks is_active, prefer the period that
    // actually contains today's local date; otherwise leave the active period unknown.
    const today = currentNetworkDateISO();
    return periods.find((period) => (
      period?.start && period?.end
      && compareISO(today, period.start) >= 0
      && compareISO(today, period.end) <= 0
    )) || null;
  }

  function analysisEventDate(source, period) {
    const tx = normalizeTransaction(source);
    if (!ANALYSIS_EVENT_TYPES.has(tx.transaction_type) || !tx.transaction_date) return '';
    if (period?.start && compareISO(tx.transaction_date, period.start) < 0) return '';
    if (period?.end && compareISO(tx.transaction_date, period.end) > 0) return '';
    return tx.transaction_date;
  }

  function resolveDataCutoff(activePeriod, transactions, userId) {
    const mode = readDataDateMode(userId);
    const periodStart = activePeriod?.start || '';
    const periodEnd = activePeriod?.end || '';
    const today = currentNetworkDateISO();

    const latestTx = (transactions || []).reduce((latest, source) => {
      const date = analysisEventDate(source, activePeriod);
      return date && (!latest || compareISO(date, latest) > 0) ? date : latest;
    }, '');

    let requested = today;
    if (mode === 'last_tx') requested = latestTx || today;
    if (mode === 'manual') requested = readManualDataDate(userId) || today;
    if (mode === 'period_end') requested = periodEnd || today;

    const effective = clampISO(requested, periodStart, periodEnd);
    return {
      mode,
      requested,
      effective,
      latestTx,
      periodStart,
      periodEnd,
      today,
      manualAdjusted: mode === 'manual' && Boolean(requested) && requested !== effective,
      isProjection: Boolean(effective && compareISO(effective, today) > 0),
      isPartial: Boolean(periodEnd && effective && compareISO(effective, periodEnd) < 0)
    };
  }

  function resolvePeriodViewCutoff(period, activePeriod, transactions, userId) {
    if (activePeriod && samePeriod(period, activePeriod)) {
      return resolveDataCutoff(activePeriod, transactions, userId);
    }
    const end = period?.end || '';
    return {
      mode: 'period_end',
      requested: end,
      effective: end,
      latestTx: '',
      periodStart: period?.start || '',
      periodEnd: end,
      today: currentNetworkDateISO(),
      manualAdjusted: false,
      isProjection: false,
      isPartial: false,
      lockedHistorical: true
    };
  }

  function dataDateModeLabel(mode) {
    if (mode === 'last_tx') return 'Transaksi terakhir';
    if (mode === 'manual') return 'Tentukan sendiri';
    if (mode === 'period_end') return 'Sesuai akhir periode';
    return 'Tanggal saat ini';
  }

  function shortMoney(value) {
    const n = Number(value) || 0;
    const absolute = Math.abs(n);
    if (absolute >= 1e9) return `${(n / 1e9).toFixed(1)} M`;
    if (absolute >= 1e6) return `${(n / 1e6).toFixed(1)} jt`;
    if (absolute >= 1e3) return `${(n / 1e3).toFixed(0)} rb`;
    return String(Math.round(n));
  }

  function safeText(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function axisDateLabel(iso) {
    const [year, month, day] = String(iso || '').split('-').map(Number);
    if (!year || !month || !day) return String(iso || '');
    return `${day}/${month}`;
  }

  function selectorDateLabel(iso) {
    const [year] = String(iso || '').split('-').map(Number);
    return year ? `${axisDateLabel(iso)}/${year}` : axisDateLabel(iso);
  }

  function rowDate(row, mode) {
    return mode === 'period' ? (row?.effectiveEnd || row?.periodEnd || '') : (row?.date || '');
  }

  function chartWidthForRows(rows, mode, left, right, target) {
    const gap = mode === 'period' ? 128 : 58;
    const fixedAxisWidth = 104;
    const viewportWidth = Math.max(220, (target?.clientWidth || 940) - fixedAxisWidth);
    const count = Math.max(1, rows?.length || 0);
    const natural = left + right + (count <= 1 ? 180 : (count - 1) * gap);
    const compactMinimum = Math.min(viewportWidth, mode === 'period' ? 360 : 320);
    return Math.max(compactMinimum, natural);
  }

  function rowIndexForDate(date) {
    return state.chartRows.findIndex((row) => rowDate(row, state.chartMode) === date);
  }

  function defaultDetailDate() {
    const today = currentNetworkDateISO();
    if (rowIndexForDate(today) >= 0) return today;
    return rowDate(state.chartRows[state.chartRows.length - 1], state.chartMode);
  }

  function syncEquityDetailControls() {
    const panel = el('dashboardEquityPanel');
    const toggle = panel?.querySelector('[data-equity-detail-toggle]');
    const controls = el('equityDetailControls');
    const selector = el('equityDetailDate');
    const detail = el('equityDateDetail');
    if (!panel || !toggle || !controls || !selector || !detail) return;

    selector.innerHTML = state.chartRows.map((row) => {
      const date = rowDate(row, state.chartMode);
      const suffix = row.statusLabel ? ` — ${row.statusLabel}` : '';
      return `<option value="${safeText(date)}">${safeText(selectorDateLabel(date))}${safeText(suffix)}</option>`;
    }).join('');

    if (rowIndexForDate(state.selectedDetailDate) < 0) state.selectedDetailDate = defaultDetailDate();
    selector.value = state.selectedDetailDate;
    selector.disabled = !state.chartRows.length;
    toggle.disabled = !state.chartRows.length;

    toggle.setAttribute('aria-expanded', state.detailsVisible ? 'true' : 'false');
    toggle.textContent = state.detailsVisible ? 'Sembunyikan detail' : 'Tampilkan detail';
    controls.hidden = !state.detailsVisible;
    detail.hidden = !state.detailsVisible;

    if (state.detailsVisible) {
      const index = rowIndexForDate(state.selectedDetailDate);
      if (index >= 0) renderEquityDateDetail(index);
      else {
        detail.hidden = false;
        detail.innerHTML = '<p class="chart-date-detail-note">Belum ada tanggal yang tersedia untuk ditampilkan.</p>';
      }
    }
  }

  function setEquityDetailsVisible(visible) {
    state.detailsVisible = Boolean(visible);
    if (state.detailsVisible && !state.selectedDetailDate) state.selectedDetailDate = defaultDetailDate();
    syncEquityDetailControls();
  }

  function focusNetworkDate(target, rows, mode, x) {
    const today = currentNetworkDateISO();
    const index = rows.findIndex((row) => rowDate(row, mode) === today);
    if (index < 0) return;
    requestAnimationFrame(() => {
      const viewportNode = chartScrollViewport(target);
      const viewport = viewportNode?.clientWidth || 0;
      const maxScroll = Math.max(0, (viewportNode?.scrollWidth || 0) - viewport);
      if (viewportNode) viewportNode.scrollLeft = Math.min(maxScroll, Math.max(0, x(index) - viewport / 2));
      target.dataset.focusedNetworkDate = today;
    });
  }

  function refocusEquityNetworkDate() {
    const target = el('equityLineChart');
    const svg = target?.querySelector('.equity-chart-svg');
    if (!target || !svg || !state.chartRows.length) return;
    const width = num(svg.getAttribute('width')) || 340;
    const pad = { left: 18, right: 28 };
    const usable = width - pad.left - pad.right;
    const x = (index) => state.chartRows.length === 1
      ? pad.left + usable / 2
      : pad.left + usable * (index / (state.chartRows.length - 1));
    focusNetworkDate(target, state.chartRows, state.chartMode, x);
  }

  function renderEquityDateDetail(index) {
    const detail = document.querySelector('#dashboardEquityPanel [data-equity-date-detail]');
    const row = state.chartRows[index];
    const context = state.context;
    if (!detail || !row || !context) return;

    const money = context.helpers.money;
    const formatDate = context.helpers.formatDate;
    const mode = state.chartMode;
    const date = rowDate(row, mode);
    const values = [
      ['Ekuitas', row.equity],
      ['Aset treasury/instrumen', row.accountAssets],
      ['Piutang', row.receivable],
      ['Utang', row.debt]
    ];
    if (mode === 'daily') values.push(['Perubahan nilai investasi kumulatif', row.valuation || 0]);
    const metrics = values.map(([label, value]) => `<div><span>${safeText(label)}</span><strong>${safeText(money(num(value)))}</strong></div>`).join('');
    const note = mode === 'period'
      ? `Posisi periode dihitung sampai ${safeText(date ? formatDate(date) : row.label)}${row.statusLabel ? ` (${safeText(row.statusLabel)})` : ''}.`
      : `${num(row.txCount)} event finansial tercatat pada tanggal ini.`;

    detail.hidden = false;
    detail.innerHTML = `<div class="chart-date-detail-header"><div><span>${mode === 'period' ? 'Tanggal posisi periode' : 'Rincian tanggal'}</span><h4>${safeText(date ? formatDate(date) : row.label)}</h4></div><button type="button" class="button chart-date-detail-close" data-equity-detail-close aria-label="Tutup rincian tanggal">Tutup</button></div>
      <div class="chart-date-detail-metrics">${metrics}</div>
      <p class="chart-date-detail-note">${note}</p>`;
  }

  function accountEffect(tx, accountId) {
    const amount = num(tx?.amount);
    switch (tx?.transaction_type) {
      case 'income':
      case 'debt_increase':
      case 'receivable_payment':
      case 'dividend_income':
        return tx.to_account_id === accountId ? amount : 0;
      case 'expense':
      case 'debt_payment':
      case 'loan_given':
        return tx.from_account_id === accountId ? -amount : 0;
      case 'transfer':
        return (tx.to_account_id === accountId ? amount : 0)
          + (tx.from_account_id === accountId ? -amount : 0);
      case 'valuation':
        return tx.to_account_id === accountId ? amount * num(tx.valuation_direction || 1) : 0;
      default:
        return 0;
    }
  }

  function debtEffect(tx) {
    const amount = num(tx?.amount);
    if (tx?.transaction_type === 'debt_increase') return amount;
    if (tx?.transaction_type === 'debt_payment') return -amount;
    return 0;
  }

  function receivableEffect(tx) {
    const amount = num(tx?.amount);
    if (tx?.transaction_type === 'loan_given') return amount;
    if (tx?.transaction_type === 'receivable_payment') return -amount;
    return 0;
  }

  function equity(accountAssets, receivable, debt) {
    return num(accountAssets) + num(receivable) - num(debt);
  }

  function optionalFiniteNumber(value) {
    if (value === null || value === undefined || String(value).trim() === '') return null;
    const parsed = typeof value === 'number' ? value : Number(String(value).trim());
    return Number.isFinite(parsed) ? parsed : null;
  }

  function actualSnapshot(source) {
    const accountId = source?.account?.id || source?.account_id || '';
    const rawActual = source?.actual !== undefined ? source.actual : source?.actual_closing_balance;
    const actual = optionalFiniteNumber(rawActual);
    const date = normalizeDate(source?.actualDate || source?.actual_balance_date || '');
    return accountId && actual !== null && /^\d{4}-\d{2}-\d{2}$/.test(date)
      ? { accountId, actual, date }
      : null;
  }

  function applyActualSnapshotsForDate(balances, sources, date) {
    let count = 0;
    let adjustment = 0;
    for (const source of sources || []) {
      const snapshot = actualSnapshot(source);
      if (!snapshot || snapshot.date !== date || !balances.has(snapshot.accountId)) continue;
      const before = num(balances.get(snapshot.accountId));
      balances.set(snapshot.accountId, snapshot.actual);
      adjustment += snapshot.actual - before;
      count += 1;
    }
    return { count, adjustment };
  }

  function applyDeferredActualAtCutoff(balances, sources, cutoffDate) {
    let count = 0;
    let adjustment = 0;
    for (const source of sources || []) {
      const accountId = source?.account?.id || source?.account_id || '';
      const rawActual = source?.actual !== undefined ? source.actual : source?.actual_closing_balance;
      const actual = optionalFiniteNumber(rawActual);
      if (!accountId || actual === null || !balances.has(accountId)) continue;

      const snapshotDate = normalizeDate(source?.actualDate || source?.actual_balance_date || '');
      const hasValidDate = /^\d{4}-\d{2}-\d{2}$/.test(snapshotDate);
      // The current Dashboard already treats an available actual balance as the best-known
      // stock position. ACMS's balance form historically auto-filled period.end, which can
      // place a current observation after today's chart cutoff. For the LAST VISIBLE point
      // only, normalize such deferred/undated actual values to the cutoff. Earlier dated
      // snapshots remain handled on their own observation date and continue to roll forward.
      if (hasValidDate && compareISO(snapshotDate, cutoffDate) <= 0) continue;

      const before = num(balances.get(accountId));
      balances.set(accountId, actual);
      adjustment += actual - before;
      count += 1;
    }
    return { count, adjustment };
  }

  function reportDebtPosition(context) {
    try {
      return window.ACMS_V13?.reportContext?.(context.summary)?.debtPosition || null;
    } catch {
      return null;
    }
  }

  function buildDailyData(context) {
    const period = context?.summary?.period;
    if (!period?.start || !period?.end) return { rows: [], cutoff: null };
    const userId = context.userId || window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id || 'guest';
    const transactions = (context.summary.transactions || []).map(normalizeTransaction);
    const snapshot = window.ACMS_APP_BRIDGE?.getSnapshot?.() || {};
    const periods = (snapshot.periods || []).filter((candidate) => candidate?.start && candidate?.end);
    const activePeriod = activePeriodFrom(snapshot, periods);
    const cutoff = resolvePeriodViewCutoff(period, activePeriod, transactions, userId);
    const end = cutoff.effective;
    if (!end || compareISO(period.start, end) > 0) return { rows: [], cutoff };

    const metrics = context.summary.metrics || [];
    // Equity is a stock position. A dated actual-balance snapshot is therefore applied
    // on its observation date after same-day ledger events. It changes the asset position,
    // but it is not a cash-flow event and must not alter Cash Flow reporting.
    const balances = new Map(metrics.map((metric) => [metric.account.id, num(metric.opening)]));

    const debtPosition = reportDebtPosition(context) || {};
    let debt = num(debtPosition.openingDebt);
    let receivable = num(debtPosition.openingReceivable);

    const txByDay = new Map();
    for (const tx of transactions) {
      if (compareISO(tx.transaction_date, period.start) < 0 || compareISO(tx.transaction_date, end) > 0) continue;
      if (!txByDay.has(tx.transaction_date)) txByDay.set(tx.transaction_date, []);
      txByDay.get(tx.transaction_date).push(tx);
    }

    const rows = [];
    let cumulativeValuation = 0;
    for (let date = period.start; compareISO(date, end) <= 0; date = addDaysISO(date, 1)) {
      const txs = txByDay.get(date) || [];

      for (const tx of txs) {
        if (tx?.transaction_type === 'valuation') {
          cumulativeValuation += num(tx.amount) * num(tx.valuation_direction || 1);
        }
        for (const accountId of balances.keys()) {
          const effect = accountEffect(tx, accountId);
          if (effect) balances.set(accountId, num(balances.get(accountId)) + effect);
        }
        debt += debtEffect(tx);
        receivable += receivableEffect(tx);
      }

      const reconciliation = applyActualSnapshotsForDate(balances, metrics, date);
      const accountAssets = [...balances.values()].reduce((sum, value) => sum + num(value), 0);
      rows.push({
        date,
        label: date.slice(8, 10),
        accountAssets,
        receivable,
        debt,
        valuation: cumulativeValuation,
        reconciliationAdjustment: reconciliation.adjustment,
        reconciliationCount: reconciliation.count,
        txCount: txs.length,
        hasActivity: txs.length > 0 || reconciliation.count > 0,
        equity: equity(accountAssets, receivable, debt)
      });
    }

    // Current-period stock parity: if an actual balance exists but its saved date lies
    // after the visible cutoff (commonly period.end due the legacy form auto-fill), use it
    // only for the latest visible stock point. This does NOT create a Cash Flow event.
    if (rows.length) {
      const deferred = applyDeferredActualAtCutoff(balances, metrics, end);
      if (deferred.count > 0) {
        const last = rows[rows.length - 1];
        const accountAssets = [...balances.values()].reduce((sum, value) => sum + num(value), 0);
        last.accountAssets = accountAssets;
        last.reconciliationAdjustment = num(last.reconciliationAdjustment) + deferred.adjustment;
        last.reconciliationCount = num(last.reconciliationCount) + deferred.count;
        last.hasActivity = true;
        last.equity = equity(accountAssets, last.receivable, last.debt);
      }
    }

    return { rows, cutoff };
  }

  async function fetchAll(table, query = {}) {
    const bridge = window.ACMS_APP_BRIDGE;
    if (!bridge?.restRequest) return [];

    const rows = [];
    for (let offset = 0; offset < 100000; offset += PAGE_SIZE) {
      const result = await bridge.restRequest(table, {
        query,
        headers: {
          'Range-Unit': 'items',
          Range: `${offset}-${offset + PAGE_SIZE - 1}`
        }
      });
      const page = Array.isArray(result?.data) ? result.data : [];
      rows.push(...page);
      if (page.length < PAGE_SIZE) break;
    }
    return rows;
  }

  async function historicalData(context) {
    const userId = context.userId || window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id || 'guest';
    const now = Date.now();

    if (
      state.historicalCache
      && state.historicalCacheUser === userId
      && now - state.historicalCacheAt < 15000
    ) return state.historicalCache;

    const snapshot = window.ACMS_APP_BRIDGE?.getSnapshot?.() || {};
    const periods = (snapshot.periods || [])
      .filter((period) => period?.start && period?.end)
      .sort((a, b) => compareISO(a.start, b.start));

    if (!periods.length) {
      state.historicalCache = { periods: [], accounts: [], balances: [], debts: [], transactions: [] };
      return state.historicalCache;
    }

    const start = periods[0].start;
    const end = periods[periods.length - 1].end;

    const [balances, debts, transactions] = await Promise.all([
      fetchAll('acms_period_balances', {
        select: '*',
        order: 'period_start.asc'
      }),
      fetchAll('acms_period_debt_summary', {
        select: '*',
        order: 'period_start.asc'
      }),
      fetchAll('acms_transactions', {
        select: '*',
        and: `(transaction_date.gte.${start},transaction_date.lte.${end})`,
        order: 'transaction_date.asc,created_at.asc'
      })
    ]);

    state.historicalCache = {
      periods,
      accounts: snapshot.accounts || [],
      balances,
      debts,
      transactions: transactions.map(normalizeTransaction)
    };
    state.historicalCacheUser = userId;
    state.historicalCacheAt = now;
    return state.historicalCache;
  }

  function mapByPeriod(rows) {
    const map = new Map();
    for (const row of rows || []) {
      if (!map.has(row.period_start)) map.set(row.period_start, []);
      map.get(row.period_start).push(row);
    }
    return map;
  }

  function txByPeriod(periods, transactions) {
    const result = new Map(periods.map((period) => [period.start, []]));
    for (const tx of transactions || []) {
      const period = periods.find(
        (candidate) =>
          compareISO(tx.transaction_date, candidate.start) >= 0
          && compareISO(tx.transaction_date, candidate.end) <= 0
      );
      if (period) result.get(period.start).push(tx);
    }
    return result;
  }

  function periodLabel(period) {
    return axisDateLabel(period?.end || '');
  }

  function simulatePeriod({
    period,
    effectiveEndDate,
    accounts,
    balanceRows,
    debtRow,
    transactions,
    carryBalances,
    carryDebt,
    carryReceivable
  }) {
    const balances = new Map(carryBalances || []);
    const directByAccount = new Map((balanceRows || []).map((row) => [row.account_id, row]));

    for (const account of accounts || []) {
      const direct = directByAccount.get(account.id);
      if (direct) {
        balances.set(account.id, num(direct.opening_balance));
        continue;
      }
      if (balances.has(account.id)) continue;

      const createdDate = String(account?.created_at || '').slice(0, 10);
      if (createdDate && compareISO(createdDate, effectiveEndDate) > 0) continue;

      balances.set(account.id, num(account.opening_balance));
    }

    // A manually saved debt/receivable row is authoritative opening position for that period.
    let debt = debtRow ? num(debtRow.outstanding_amount) : num(carryDebt);
    let receivable = debtRow ? num(debtRow.receivable_amount) : num(carryReceivable);

    // Actual balance snapshots adjust stock position on their dated observation point.
    // They remain outside Cash Flow and are applied after same-day ledger events.
    const dayMap = new Map();
    for (const source of transactions || []) {
      const tx = normalizeTransaction(source);
      if (compareISO(tx.transaction_date, period.start) < 0 || compareISO(tx.transaction_date, effectiveEndDate) > 0) continue;
      if (!dayMap.has(tx.transaction_date)) dayMap.set(tx.transaction_date, []);
      dayMap.get(tx.transaction_date).push(tx);
    }

    for (let date = period.start; compareISO(date, effectiveEndDate) <= 0; date = addDaysISO(date, 1)) {
      for (const tx of dayMap.get(date) || []) {
        for (const accountId of balances.keys()) {
          const effect = accountEffect(tx, accountId);
          if (effect) balances.set(accountId, num(balances.get(accountId)) + effect);
        }
        debt += debtEffect(tx);
        receivable += receivableEffect(tx);
      }

      applyActualSnapshotsForDate(balances, balanceRows, date);
    }

    const accountAssets = [...balances.values()].reduce((sum, value) => sum + num(value), 0);
    return {
      balances,
      debt,
      receivable,
      accountAssets,
      equity: equity(accountAssets, receivable, debt)
    };
  }

  async function buildPeriodData(context, requestId) {
    const data = await historicalData(context);
    if (requestId !== state.requestId) return null;

    const snapshot = window.ACMS_APP_BRIDGE?.getSnapshot?.() || {};
    const activePeriod = activePeriodFrom(snapshot, data.periods);
    const cutoff = resolveDataCutoff(activePeriod, data.transactions, context.userId);

    const balanceMap = mapByPeriod(data.balances);
    const debtMap = new Map((data.debts || []).map((row) => [row.period_start, row]));
    const transactionsMap = txByPeriod(data.periods, data.transactions);

    let carryBalances = new Map();
    let carryDebt = 0;
    let carryReceivable = 0;
    const rows = [];

    for (const period of data.periods) {
      const isActive = samePeriod(period, activePeriod);
      const end = isActive ? cutoff.effective : period.end;
      if (!end || compareISO(end, period.start) < 0) continue;

      const periodBalanceRows = balanceMap.get(period.start) || [];
      const simulated = simulatePeriod({
        period,
        effectiveEndDate: end,
        accounts: data.accounts,
        balanceRows: periodBalanceRows,
        debtRow: debtMap.get(period.start) || null,
        transactions: transactionsMap.get(period.start) || [],
        carryBalances,
        carryDebt,
        carryReceivable
      });

      if (isActive) applyDeferredActualAtCutoff(simulated.balances, periodBalanceRows, end);
      const periodAccountAssets = [...simulated.balances.values()].reduce((sum, value) => sum + num(value), 0);
      const periodEquity = equity(periodAccountAssets, simulated.receivable, simulated.debt);

      carryBalances = new Map(simulated.balances);
      carryDebt = simulated.debt;
      carryReceivable = simulated.receivable;

      const isProjection = isActive && cutoff.isProjection;
      const isPartial = isActive && !isProjection && compareISO(end, period.end) < 0;
      rows.push({
        label: periodLabel(period),
        periodStart: period.start,
        periodEnd: period.end,
        effectiveEnd: end,
        isActive,
        isProjection,
        isPartial,
        statusLabel: isProjection ? 'proyeksi' : (isPartial ? 'sementara' : ''),
        accountAssets: periodAccountAssets,
        receivable: simulated.receivable,
        debt: simulated.debt,
        hasActivity: true,
        equity: periodEquity
      });
    }

    return { rows, cutoff, activePeriod };
  }

  function renderSvg(rows, context, mode) {
    const target = el('equityLineChart');
    if (!target) return;

    if (!rows?.length) {
      state.chartRows = [];
      state.chartMode = mode;
      target.innerHTML = '<div class="equity-empty">Belum ada data ekuitas untuk ditampilkan.</div>';
      syncEquityDetailControls();
      return;
    }

    const money = context.helpers.money;
    const formatDate = context.helpers.formatDate;
    const userId = context.userId || 'guest';
    const scaleMode = readScaleMode(userId);
    const height = 380;
    const axisWidth = 104;
    const pad = { left: 18, right: 28, top: 54, bottom: 92 };
    const width = chartWidthForRows(rows, mode, pad.left, pad.right, target);

    const values = rows.map((row) => row.equity);
    let max = Math.max(...values);
    let min = Math.min(...values);
    if (max === min) {
      const padValue = Math.max(1, Math.abs(max) * 0.08);
      max += padValue;
      min -= padValue;
    } else {
      const padValue = Math.max(1, (max - min) * (scaleMode === 'focus' ? 0.04 : 0.10));
      max += padValue;
      min -= padValue;
    }
    const range = Math.max(1, max - min);

    const x = (index) => {
      const usable = width - pad.left - pad.right;
      return rows.length === 1
        ? pad.left + usable / 2
        : pad.left + usable * (index / (rows.length - 1));
    };
    const y = (value) =>
      pad.top + (height - pad.top - pad.bottom) * (1 - (value - min) / range);

    const points = rows.map((row, index) => `${x(index).toFixed(1)},${y(row.equity).toFixed(1)}`).join(' ');
    const activityIndexes = new Set(rows.map((row, index) => (mode === 'period' || row.hasActivity) ? index : -1).filter((index) => index >= 0));
    const xLabelIndexes = new Set([0, rows.length - 1, ...activityIndexes]);
    const networkDateIndex = rows.findIndex((row) => rowDate(row, mode) === currentNetworkDateISO());
    if (networkDateIndex >= 0) xLabelIndexes.add(networkDateIndex);

    const tickCount = scaleMode === 'focus' ? 5 : 3;
    const levels = Array.from({ length: tickCount }, (_, index) => max - range * (index / Math.max(1, tickCount - 1)));
    const grid = levels.map((value) => {
      const gy = y(value);
      return `<line class="equity-grid-line" x1="${pad.left}" y1="${gy}" x2="${width - pad.right}" y2="${gy}"></line>`;
    }).join('');
    const axisTicks = levels.map((value) => {
      const gy = y(value);
      return `<text class="equity-axis-label" x="${axisWidth - 10}" y="${gy + 4}" text-anchor="end">${safeText(axisMoney(value, scaleMode))}</text>`;
    }).join('');

    const guides = [...activityIndexes].map((index) => {
      const gx = x(index);
      return `<line class="equity-grid-line" x1="${gx}" y1="${pad.top}" x2="${gx}" y2="${height - pad.bottom}" opacity="0.32"></line>`;
    }).join('');

    const zeroLine = min < 0 && max > 0
      ? `<line class="equity-zero-line" x1="${pad.left}" y1="${y(0)}" x2="${width - pad.right}" y2="${y(0)}"></line>`
      : '';

    const circles = rows.map((row, index) => {
      if (!activityIndexes.has(index) && index !== 0 && index !== rows.length - 1) return '';
      const title = mode === 'daily'
        ? `${formatDate(row.date)} — Ekuitas ${money(row.equity)} | Aset ${money(row.accountAssets)} + Piutang ${money(row.receivable)} − Utang ${money(row.debt)} | Perubahan nilai investasi kumulatif ${money(row.valuation || 0)}`
        : `${row.label} — Ekuitas ${money(row.equity)} | Aset ${money(row.accountAssets)} + Piutang ${money(row.receivable)} − Utang ${money(row.debt)}${row.statusLabel ? ` (${row.statusLabel})` : ''}`;
      return `<circle class="equity-point" data-chart-tooltip="${safeText(title)}" cx="${x(index)}" cy="${y(row.equity)}" r="5"><title>${safeText(title)}</title></circle>`;
    }).join('');

    const labels = rows.map((row, index) => {
      if (!xLabelIndexes.has(index)) return '';
      const label = mode === 'daily' ? axisDateLabel(row.date) : row.label;
      const px = x(index);
      const isFirst = index === 0;
      const isLast = index === rows.length - 1;
      const anchor = isFirst ? 'start' : (isLast ? 'end' : 'middle');
      const dx = isFirst ? 4 : (isLast ? -4 : 0);
      const status = mode === 'period' && row.statusLabel
        ? `<text class="equity-axis-label" x="${px + dx}" y="${height - 10}" text-anchor="${anchor}">${safeText(row.statusLabel)}</text>`
        : '';
      return `<text class="equity-axis-label equity-date-label" x="${px + dx}" y="${height - 30}" text-anchor="${anchor}">${safeText(label)}</text>${status}`;
    }).join('');

    state.chartRows = rows;
    state.chartMode = mode;
    target.innerHTML = `<div class="equity-chart-frame">
      <div class="equity-y-axis" aria-label="Sumbu nilai tetap"><svg class="equity-y-axis-svg" width="${axisWidth}" height="${height}" viewBox="0 0 ${axisWidth} ${height}" aria-hidden="true"><line class="equity-axis" x1="${axisWidth - 1}" y1="${pad.top}" x2="${axisWidth - 1}" y2="${height - pad.bottom}"></line>${axisTicks}</svg></div>
      <div class="equity-plot-viewport" data-chart-scroll><svg class="equity-chart-svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Grafik Ekuitas ${mode === 'daily' ? 'harian' : 'antarperiode'}">
        ${grid}
        ${guides}
        ${zeroLine}
        <polyline class="equity-series" points="${points}"></polyline>
        ${circles}
        ${labels}
      </svg></div>
      <div class="chart-value-tooltip" role="status" hidden></div>
    </div>`;
    bindChartTooltip(target);
    syncScaleButtons(userId);
    syncEquityDetailControls();
    focusNetworkDate(target, rows, mode, x);
  }

  function syncButtons(mode) {
    document.querySelectorAll('[data-equity-mode]').forEach((button) => {
      const active = button.dataset.equityMode === mode;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    const description = el('equityChartDescription');
    if (description) {
      description.textContent = mode === 'period'
        ? 'Ekuitas setiap periode memakai tanggal penutupan resmi pada sumbu X; hanya periode aktif mengikuti dasar tanggal data grafik.'
        : 'Perubahan ekuitas harian sampai batas data grafik yang dipilih. Ekuitas = aset terhitung + piutang − utang; Perubahan nilai investasi memengaruhi ekuitas.';
    }
  }

  function setStatus(message = '') {
    const node = el('equityChartStatus');
    if (node) node.textContent = message;
  }

  function transactionStats(context) {
    const stats = { position: 0, internalTransfers: 0 };
    for (const source of context?.summary?.transactions || []) {
      const tx = normalizeTransaction(source);
      if (tx.transaction_type === 'transfer') stats.internalTransfers += 1;
      else stats.position += 1;
    }
    return stats;
  }

  function statusText(context, prefix) {
    const stats = transactionStats(context);
    return `${prefix} ${stats.position} event finansial memengaruhi posisi; ${stats.internalTransfers} transfer internal tidak mengubah total ekuitas. Saldo aktual bertanggal, bila tersedia, menyesuaikan posisi aset tanpa menjadi arus kas. Batas tanggal hanya mengubah tampilan grafik, bukan data sumber.`;
  }

  function cutoffStatusSuffix(cutoff) {
    if (!cutoff) return '';
    const basis = cutoff.lockedHistorical ? 'Akhir periode resmi' : dataDateModeLabel(cutoff.mode);
    const dateText = cutoff.effective ? axisDateLabel(cutoff.effective) : 'belum tersedia';
    const projection = cutoff.isProjection ? ' (proyeksi)' : '';
    const emptyLastTx = cutoff.mode === 'last_tx' && !cutoff.latestTx
      ? ' Belum ada event finansial relevan; tanggal saat ini digunakan sebagai cadangan.'
      : '';
    const manualWarning = cutoff.manualAdjusted
      ? ' Tanggal manual tersimpan berada di luar periode aktif dan dibatasi ke rentang periode.'
      : '';
    return ` Dasar tanggal data grafik: ${basis}; tampil sampai ${dateText}${projection}.${emptyLastTx}${manualWarning}`;
  }

  async function renderEquity(context, mode = readMode(context.userId)) {
    state.context = context;
    syncButtons(mode);
    syncScaleButtons(context.userId);

    if (mode === 'daily') {
      state.requestId += 1;
      try {
        const result = buildDailyData(context);
        const rows = result.rows || [];
        const cutoff = result.cutoff;
        setStatus(
          rows.length
            ? statusText(context, 'Ekuitas harian periode aktif ditampilkan.') + cutoffStatusSuffix(cutoff)
            : 'Belum ada periode untuk ditampilkan.'
        );
        renderSvg(rows, context, 'daily');
      } catch (error) {
        console.error('[ACMS Dashboard FIX4 Equity]', { operation: 'equity.daily', timestamp: new Date().toISOString() });
        setStatus('Grafik ekuitas sedang disinkronkan. Muat ulang jika belum tampil.');
        const target = el('equityLineChart');
        if (target) target.innerHTML = '<div class="equity-empty">Grafik Ekuitas belum dapat dirender.</div>';
      }
      return;
    }

    const requestId = ++state.requestId;
    setStatus('Memuat ekuitas antarperiode…');
    const target = el('equityLineChart');
    if (target) target.innerHTML = '<div class="equity-empty">Menyiapkan data ekuitas antarperiode…</div>';

    try {
      const result = await buildPeriodData(context, requestId);
      if (result === null || requestId !== state.requestId) return;
      const rows = result.rows || [];
      const cutoff = result.cutoff;

      setStatus(
        rows.length
          ? statusText(context, 'Periode historis memakai akhir periode resmi; hanya periode aktif mengikuti batas data grafik.') + cutoffStatusSuffix(cutoff)
          : ''
      );
      renderSvg(rows, context, 'period');
    } catch (error) {
      if (requestId !== state.requestId) return;
      console.error('[ACMS Dashboard HOTFIX7-I]', {
        operation: 'equity.interperiod',
        timestamp: new Date().toISOString()
      });
      setStatus('Data ekuitas antarperiode belum dapat dimuat. Coba kembali setelah koneksi stabil.');
      if (target) target.innerHTML = '<div class="equity-empty">Grafik ekuitas antarperiode belum tersedia.</div>';
    }
  }

  function bindControls() {
    const panel = el('dashboardEquityPanel');
    if (!panel || panel.dataset.hotfix7iBound === '1') return;
    panel.dataset.hotfix7iBound = '1';

    panel.addEventListener('click', (event) => {
      const detailToggle = event.target.closest('[data-equity-detail-toggle]');
      if (detailToggle) {
        setEquityDetailsVisible(!state.detailsVisible);
        return;
      }

      const closeButton = event.target.closest('[data-equity-detail-close]');
      if (closeButton) {
        setEquityDetailsVisible(false);
        return;
      }

      const scaleButton = event.target.closest('[data-equity-scale]');
      if (scaleButton && state.context) {
        writeScaleMode(state.context.userId, scaleButton.dataset.equityScale);
        void renderEquity(state.context, readMode(state.context.userId));
        return;
      }

      const button = event.target.closest('[data-equity-mode]');
      if (!button || !state.context) return;
      const mode = writeMode(state.context.userId, button.dataset.equityMode);
      void renderEquity(state.context, mode);
    });

    panel.addEventListener('change', (event) => {
      const selector = event.target.closest('[data-equity-detail-date]');
      if (!selector) return;
      state.selectedDetailDate = normalizeDate(selector.value);
      const index = rowIndexForDate(state.selectedDetailDate);
      if (index >= 0) renderEquityDateDetail(index);
    });
  }

  function invalidateHistoricalCache() {
    state.historicalCache = null;
    state.historicalCacheAt = 0;
  }

  const patchedDashboard = Object.freeze({
    ...BASE,
    version: VERSION,
    render(context) {
      const result = BASE.render(context);
      state.context = context;
      bindControls();

      // Equity is core analytics and renders in Compact and Full.
      void renderEquity(context, readMode(context.userId));
      return result;
    }
  });

  window.addEventListener('acms:app-render', (event) => {
    if (event.detail?.tab === 'dashboard') invalidateHistoricalCache();
  });

  let resizeFrame = 0;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(refocusEquityNetworkDate);
  });

  function getCompanionEquitySummary(options = {}) {
    const snapshot = window.ACMS_APP_BRIDGE?.getCompanionFinanceSnapshot?.();
    if (!snapshot?.summary?.period) throw Object.assign(new Error("Snapshot Equity belum tersedia."), { code:"RUNTIME_DATA_UNAVAILABLE" });
    const context = { userId:window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id || "guest", summary:snapshot.summary };
    const built = buildDailyData(context);
    const period = snapshot.summary.period;
    const requestedStart = normalizeDate(options.start_date || options.startDate || period.start);
    const requestedEnd = normalizeDate(options.end_date || options.endDate || built.cutoff?.effective || period.end);
    if (!requestedStart || !requestedEnd || compareISO(requestedStart,requestedEnd) > 0 || compareISO(requestedStart,period.start) < 0 || compareISO(requestedEnd,period.end) > 0) {
      throw Object.assign(new Error("Rentang Equity tidak tersedia di runtime."), { code:"RUNTIME_DATA_UNAVAILABLE" });
    }
    const rows = (built.rows || []).filter(row => compareISO(row.date,requestedStart) >= 0 && compareISO(row.date,requestedEnd) <= 0);
    const first = rows[0] || null;
    const last = rows[rows.length - 1] || null;
    return Object.freeze({
      period:Object.freeze({...period}),
      start_date:requestedStart,
      end_date:requestedEnd,
      cutoff:built.cutoff || null,
      equity:last ? num(last.equity) : 0,
      change:first && last ? num(last.equity)-num(first.equity) : 0,
      account_assets:last ? num(last.accountAssets) : 0,
      receivable:last ? num(last.receivable) : 0,
      debt:last ? num(last.debt) : 0,
      valuation_effect:last ? num(last.valuation) : 0,
      series:options.include_series ? Object.freeze(rows.map(row=>Object.freeze({date:row.date,equity:num(row.equity),account_assets:num(row.accountAssets),receivable:num(row.receivable),debt:num(row.debt),valuation_effect:num(row.valuation)}))) : undefined,
      captured_at:snapshot.captured_at,
      source:"acms-runtime",
      network_refetch:false
    });
  }

  function getCompanionEquityViewContext() {
    const rows = (state.chartRows || []).map((row)=>Object.freeze({
      date:row.date || null, label:row.label || null, status_label:row.statusLabel || null,
      equity:num(row.equity), account_assets:num(row.accountAssets), receivable:num(row.receivable),
      debt:num(row.debt), valuation_effect:num(row.valuation)
    }));
    return Object.freeze({
      display_mode:state.chartMode || readMode(window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id || "guest"),
      details_visible:Boolean(state.detailsVisible),
      selected_detail_date:state.selectedDetailDate || null,
      rendered:Boolean(rows.length),
      series:Object.freeze(rows),
      captured_at:new Date().toISOString(),
      source:"acms-rendered-chart",
      network_refetch:false
    });
  }

  function getCompanionEquityAnalysisModel(options = {}) {
    const userId = window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id || "guest";
    const requestedMode = options.mode === "daily" || options.mode === "period" ? options.mode : readMode(userId);

    if (requestedMode === "period" && state.chartMode === "period" && Array.isArray(state.chartRows) && state.chartRows.length) {
      const view = getCompanionEquityViewContext();
      return Object.freeze({
        requested_display_mode:requestedMode,
        display_mode:"period",
        mode_fallback:false,
        rendered_source_available:true,
        series:view.series,
        captured_at:view.captured_at,
        source:"acms-runtime-chart-model-cache",
        network_refetch:false
      });
    }

    const summary = getCompanionEquitySummary({ ...options, include_series:true });
    const dailyRows = Array.isArray(summary.series) ? summary.series : [];
    const fallback = requestedMode === "period";
    return Object.freeze({
      requested_display_mode:requestedMode,
      display_mode:"daily",
      mode_fallback:fallback,
      fallback_reason:fallback ? "Inter-period history is not loaded in the current runtime snapshot; no network refetch was performed." : null,
      rendered_source_available:false,
      period:summary.period, cutoff:summary.cutoff || null,
      series:Object.freeze(dailyRows.map((row)=>Object.freeze({
        date:row.date, equity:num(row.equity), account_assets:num(row.account_assets), receivable:num(row.receivable), debt:num(row.debt), valuation_effect:num(row.valuation_effect)
      }))),
      captured_at:summary.captured_at,
      source:"acms-runtime-chart-model",
      network_refetch:false
    });
  }

  window.ACMS_DASHBOARD = patchedDashboard;
  window.ACMSDashboardHotfix7I = Object.freeze({
    version: VERSION,
    renderEquity: () => state.context ? renderEquity(state.context) : Promise.resolve(),
    invalidateHistoricalCache,
    getCompanionEquitySummary,
    getCompanionEquityViewContext,
    getCompanionEquityAnalysisModel
  });
})();
