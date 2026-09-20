(() => {
  'use strict';

  if (window.ACMSDashboardHotfix7H) return;

  const VERSION = '1.6.0-alpha5-r7-fix9-rc35l-r3b2-r2-chart-readability';
  const BASE = window.ACMS_DASHBOARD;
  if (!BASE?.render) return;

  const IN_TYPES = new Set(['income', 'debt_increase', 'receivable_payment', 'dividend_income']);
  const OUT_TYPES = new Set(['expense', 'debt_payment', 'loan_given']);
  const PAGE_SIZE = 500;
  const state = {
    context: null,
    requestId: 0,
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
    return tx;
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

  function compareISO(a, b) {
    return String(a || '').localeCompare(String(b || ''));
  }

  function modeKey(userId) {
    return `acms:r7h:cashflow-chart-mode:${userId || 'guest'}`;
  }

  function readMode(userId) {
    try {
      const stored = localStorage.getItem(modeKey(userId));
      return stored === 'period' || stored === 'cumulative' ? stored : 'daily';
    } catch {
      return 'daily';
    }
  }

  function writeMode(userId, mode) {
    const normalized = mode === 'period' || mode === 'cumulative' ? mode : 'daily';
    try { localStorage.setItem(modeKey(userId), normalized); } catch {}
    return normalized;
  }


  function scaleModeKey(userId) {
    return `acms:r7h:cashflow-scale-mode:${userId || 'guest'}`;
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
    document.querySelectorAll('[data-cashflow-scale]').forEach((button) => {
      const active = button.dataset.cashflowScale === mode;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    const note = document.querySelector('#dashboardCashflowPanel [data-chart-scale-note]');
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

  function shortMoney(value) {
    const n = Number(value) || 0;
    const absolute = Math.abs(n);
    if (absolute >= 1e9) return `${(n / 1e9).toFixed(1)} M`;
    if (absolute >= 1e6) return `${(n / 1e6).toFixed(1)} jt`;
    if (absolute >= 1e3) return `${(n / 1e3).toFixed(0)} rb`;
    return String(Math.round(n));
  }

  function cashParts(source) {
    const tx = normalizeTransaction(source);
    const amount = tx.amount;
    if (IN_TYPES.has(tx.transaction_type)) return { income: amount, expense: 0, net: amount };
    if (OUT_TYPES.has(tx.transaction_type)) return { income: 0, expense: amount, net: -amount };
    return { income: 0, expense: 0, net: 0 };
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
    const byDay = new Map();

    if (end && compareISO(period.start, end) <= 0) {
      for (let date = period.start; compareISO(date, end) <= 0; date = addDaysISO(date, 1)) {
        byDay.set(date, { label: date.slice(8, 10), date, income: 0, expense: 0, net: 0 });
      }
    }

    for (const tx of transactions) {
      if (!byDay.has(tx.transaction_date)) continue;
      const parts = cashParts(tx);
      const row = byDay.get(tx.transaction_date);
      row.income += parts.income;
      row.expense += parts.expense;
      row.net += parts.net;
    }

    return { rows: [...byDay.values()], cutoff };
  }

  function periodLabel(period) {
    return axisDateLabel(period?.end || '');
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

  function writeDataDateMode(userId, mode) {
    const value = mode === 'last_tx' || mode === 'manual' || mode === 'period_end' ? mode : 'today';
    try { localStorage.setItem(dataDateModeKey(userId), value); } catch {}
    return value;
  }

  function readManualDataDate(userId) {
    try { return normalizeDate(localStorage.getItem(manualDataDateKey(userId)) || ''); }
    catch { return ''; }
  }

  function writeManualDataDate(userId, value) {
    const normalized = normalizeDate(value);
    try {
      if (normalized) localStorage.setItem(manualDataDateKey(userId), normalized);
      else localStorage.removeItem(manualDataDateKey(userId));
    } catch {}
    return normalized;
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
    const relevant = IN_TYPES.has(tx.transaction_type)
      || OUT_TYPES.has(tx.transaction_type)
      || tx.transaction_type === 'valuation';
    if (!relevant || !tx.transaction_date) return '';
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
    const manualAdjusted = mode === 'manual' && Boolean(requested) && requested !== effective;
    const isProjection = Boolean(effective && compareISO(effective, today) > 0);
    const isPartial = Boolean(periodEnd && effective && compareISO(effective, periodEnd) < 0);

    return {
      mode,
      requested,
      effective,
      latestTx,
      periodStart,
      periodEnd,
      today,
      manualAdjusted,
      isProjection,
      isPartial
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

  function axisDateLabel(iso) {
    const [year, month, day] = String(iso || '').split('-').map(Number);
    if (!year || !month || !day) return String(iso || '');
    return `${day}/${month}`;
  }

  function selectorDateLabel(iso) {
    const [year] = String(iso || '').split('-').map(Number);
    return year ? `${axisDateLabel(iso)}/${year}` : axisDateLabel(iso);
  }

  async function fetchTransactions(startDate, endDate) {
    const bridge = window.ACMS_APP_BRIDGE;
    if (!bridge?.restRequest) return [];

    const rows = [];
    for (let offset = 0; offset < 100000; offset += PAGE_SIZE) {
      const result = await bridge.restRequest('acms_transactions', {
        query: {
          select: '*',
          and: `(transaction_date.gte.${startDate},transaction_date.lte.${endDate})`,
          order: 'transaction_date.asc'
        },
        headers: {
          'Range-Unit': 'items',
          Range: `${offset}-${offset + PAGE_SIZE - 1}`
        }
      });

      const page = Array.isArray(result?.data) ? result.data : [];
      rows.push(...page);
      if (page.length < PAGE_SIZE) break;
    }
    return rows.map(normalizeTransaction);
  }

  async function buildPeriodData(context, requestId) {
    const snapshot = window.ACMS_APP_BRIDGE?.getSnapshot?.() || {};
    const periods = (snapshot.periods || [])
      .filter((period) => period?.start && period?.end)
      .sort((a, b) => compareISO(a.start, b.start));

    if (!periods.length) return { rows: [], cutoff: null };

    const activePeriod = activePeriodFrom(snapshot, periods);
    const start = periods[0].start;
    const end = periods[periods.length - 1].end;
    const transactions = await fetchTransactions(start, end);

    if (requestId !== state.requestId) return null;

    const cutoff = resolveDataCutoff(activePeriod, transactions, context.userId);
    const rows = periods.map((period) => {
      const isActive = samePeriod(period, activePeriod);
      const effectiveEnd = isActive ? cutoff.effective : period.end;
      const isProjection = isActive && cutoff.isProjection;
      const isPartial = isActive && !isProjection && Boolean(effectiveEnd) && compareISO(effectiveEnd, period.end) < 0;
      const statusLabel = isProjection ? 'proyeksi' : (isPartial ? 'sementara' : '');
      const row = {
        label: periodLabel(period),
        periodStart: period.start,
        periodEnd: period.end,
        effectiveEnd,
        isActive,
        isClosed: !statusLabel,
        isProjection,
        isPartial,
        statusLabel,
        income: 0,
        expense: 0,
        net: 0
      };

      for (const tx of transactions) {
        if (compareISO(tx.transaction_date, period.start) < 0) continue;
        if (compareISO(tx.transaction_date, effectiveEnd) > 0) continue;
        const parts = cashParts(tx);
        row.income += parts.income;
        row.expense += parts.expense;
        row.net += parts.net;
      }
      return row;
    });

    return { rows, cutoff, activePeriod };
  }

  async function buildCumulativeData(context, requestId) {
    const snapshot = window.ACMS_APP_BRIDGE?.getSnapshot?.() || {};
    const periods = (snapshot.periods || [])
      .filter((period) => period?.start && period?.end)
      .sort((a, b) => compareISO(a.start, b.start));
    const selectedPeriod = snapshot.period?.start && snapshot.period?.end
      ? snapshot.period
      : context?.summary?.period;
    if (!selectedPeriod?.start || !selectedPeriod?.end) return { rows: [], cutoff: null };

    const activePeriod = activePeriodFrom(snapshot, periods);
    const start = selectedPeriod.start;
    const transactions = await fetchTransactions(selectedPeriod.start, selectedPeriod.end);
    if (requestId !== state.requestId) return null;

    // Kumulatif selalu dimulai ulang dari awal periode yang sedang dibuka.
    // Periode historis terkunci ke period.end; hanya periode aktif mengikuti preferensi cutoff.
    const cutoff = resolvePeriodViewCutoff(selectedPeriod, activePeriod, transactions, context.userId);
    const end = cutoff.effective || selectedPeriod.end;
    if (!end || compareISO(end, start) < 0) return { rows: [], cutoff, activePeriod, selectedPeriod };

    const byDay = new Map();
    for (const tx of transactions) {
      if (compareISO(tx.transaction_date, start) < 0 || compareISO(tx.transaction_date, end) > 0) continue;
      const parts = cashParts(tx);
      if (!parts.income && !parts.expense && !parts.net) continue;
      const current = byDay.get(tx.transaction_date) || { income: 0, expense: 0, net: 0 };
      current.income += parts.income;
      current.expense += parts.expense;
      current.net += parts.net;
      byDay.set(tx.transaction_date, current);
    }

    const rows = [];
    let runningIncome = 0;
    let runningExpense = 0;
    let runningNet = 0;
    for (let date = start; compareISO(date, end) <= 0; date = addDaysISO(date, 1)) {
      const change = byDay.get(date) || { income: 0, expense: 0, net: 0 };
      runningIncome += change.income;
      runningExpense += change.expense;
      runningNet += change.net;
      rows.push({
        date,
        label: axisDateLabel(date),
        income: runningIncome,
        expense: runningExpense,
        net: runningNet,
        dailyIncome: change.income,
        dailyExpense: change.expense,
        dailyNet: change.net,
        hasActivity: Math.abs(change.income) > 0 || Math.abs(change.expense) > 0 || Math.abs(change.net) > 0
      });
    }
    return { rows, cutoff, activePeriod, selectedPeriod };
  }

  function linePoints(data, key, x, y) {
    return data.map((row, index) => `${x(index).toFixed(1)},${y(row[key]).toFixed(1)}`).join(' ');
  }

  function safeText(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function transactionTypeLabel(type) {
    return ({
      income: 'Pemasukan',
      debt_increase: 'Penambahan utang',
      receivable_payment: 'Pembayaran piutang',
      dividend_income: 'Pendapatan dividen',
      expense: 'Pengeluaran',
      debt_payment: 'Pembayaran utang',
      loan_given: 'Pemberian pinjaman'
    })[type] || type || 'Transaksi';
  }

  function rowDate(row, mode) {
    return mode === 'period' ? (row?.effectiveEnd || row?.periodEnd || '') : (row?.date || '');
  }

  function chartWidthForRows(rows, mode, left, right, target) {
    const gap = mode === 'period' ? 128 : 58;
    const fixedAxisWidth = mode === 'period' ? 108 : 96;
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

  function syncCashflowDetailControls() {
    const panel = el('dashboardCashflowPanel');
    const toggle = panel?.querySelector('[data-cashflow-detail-toggle]');
    const controls = el('cashflowDetailControls');
    const selector = el('cashflowDetailDate');
    const detail = el('cashflowDateDetail');
    if (!panel || !toggle || !controls || !selector || !detail) return;

    const options = state.chartRows.map((row) => {
      const date = rowDate(row, state.chartMode);
      const suffix = row.statusLabel ? ` — ${row.statusLabel}` : '';
      return `<option value="${safeText(date)}">${safeText(selectorDateLabel(date))}${safeText(suffix)}</option>`;
    }).join('');
    selector.innerHTML = options;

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
      if (index >= 0) renderCashflowDateDetail(index);
      else {
        detail.hidden = false;
        detail.innerHTML = '<p class="chart-date-detail-note">Belum ada tanggal yang tersedia untuk ditampilkan.</p>';
      }
    }
  }

  function setCashflowDetailsVisible(visible) {
    state.detailsVisible = Boolean(visible);
    if (state.detailsVisible && !state.selectedDetailDate) state.selectedDetailDate = defaultDetailDate();
    syncCashflowDetailControls();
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

  function refocusCashflowNetworkDate() {
    const target = el('dailyLineChart');
    const svg = target?.querySelector('.cashflow-chart-svg');
    if (!target || !svg || !state.chartRows.length) return;
    const width = num(svg.getAttribute('width')) || 320;
    const pad = { left: 18, right: 28 };
    const usable = width - pad.left - pad.right;
    const x = state.chartMode === 'period'
      ? (index) => {
          const slot = usable / Math.max(1, state.chartRows.length);
          return pad.left + slot * index + slot / 2;
        }
      : (index) => state.chartRows.length === 1
        ? pad.left + usable / 2
        : pad.left + usable * (index / (state.chartRows.length - 1));
    focusNetworkDate(target, state.chartRows, state.chartMode, x);
  }

  function renderCashflowDateDetail(index) {
    const detail = document.querySelector('#dashboardCashflowPanel [data-cashflow-date-detail]');
    const row = state.chartRows[index];
    const context = state.context;
    if (!detail || !row || !context) return;

    const money = context.helpers.money;
    const formatDate = context.helpers.formatDate;
    const mode = state.chartMode;
    const date = rowDate(row, mode);
    const isCumulative = mode === 'cumulative';
    const isPeriod = mode === 'period';
    const values = isCumulative
      ? [
          ['Pemasukan kumulatif', row.income],
          ['Pengeluaran kumulatif', row.expense],
          ['Arus kas bersih kumulatif', row.net],
          ['Pemasukan tanggal ini', row.dailyIncome],
          ['Pengeluaran tanggal ini', row.dailyExpense],
          ['Kas bersih tanggal ini', row.dailyNet]
        ]
      : [
          ['Pemasukan', row.income],
          ['Pengeluaran', row.expense],
          ['Kas bersih', row.net]
        ];
    const metrics = values.map(([label, value]) => `<div><span>${safeText(label)}</span><strong>${safeText(money(num(value)))}</strong></div>`).join('');

    const transactions = isPeriod ? [] : (context.summary?.transactions || [])
      .map(normalizeTransaction)
      .filter((tx) => tx.transaction_date === date)
      .filter((tx) => {
        const parts = cashParts(tx);
        return parts.income || parts.expense || parts.net;
      });
    const transactionList = isPeriod
      ? `<p class="chart-date-detail-note">Ringkasan memakai akumulasi sampai tanggal penutupan periode ini.</p>`
      : transactions.length
        ? `<ul>${transactions.map((tx) => {
            const parts = cashParts(tx);
            const signed = parts.income > 0 ? parts.income : -parts.expense;
            return `<li><span>${safeText(transactionTypeLabel(tx.transaction_type))}${tx.purpose ? ` — ${safeText(tx.purpose)}` : ''}</span><strong>${safeText(money(signed))}</strong></li>`;
          }).join('')}</ul>`
        : '<p class="chart-date-detail-note">Tidak ada transaksi arus kas pada tanggal ini.</p>';

    detail.hidden = false;
    detail.innerHTML = `<div class="chart-date-detail-header"><div><span>${isPeriod ? 'Tanggal penutupan periode' : 'Rincian tanggal'}</span><h4>${safeText(date ? formatDate(date) : row.label)}</h4></div><button type="button" class="button chart-date-detail-close" data-cashflow-detail-close aria-label="Tutup rincian tanggal">Tutup</button></div>
      <div class="chart-date-detail-metrics">${metrics}</div>
      ${transactionList}`;
  }

  function renderPeriodBars(data, context) {
    const target = el('dailyLineChart');
    if (!target) return;
    if (!data?.length) {
      state.chartRows = [];
      state.chartMode = 'period';
      target.innerHTML = '<div class="cashflow-empty">Belum ada periode/data untuk ditampilkan.</div>';
      syncCashflowDetailControls();
      return;
    }

    const money = context.helpers.money;
    const userId = context.userId || 'guest';
    const scaleMode = readScaleMode(userId);
    const height = 380;
    const axisWidth = 108;
    const pad = { left: 18, right: 28, top: 54, bottom: 92 };
    const width = chartWidthForRows(data, 'period', pad.left, pad.right, target);
    const values = data.flatMap((row) => [row.income, row.expense, row.net]);
    let max = Math.max(...values, 0);
    let min = Math.min(...values, 0);
    if (max === min) {
      const padValue = Math.max(1, Math.abs(max) * 0.08);
      max += padValue;
      min -= padValue;
    } else {
      const padValue = Math.max(1, (max - min) * (scaleMode === 'focus' ? 0.04 : 0.08));
      max += padValue;
      min -= padValue;
    }
    const range = Math.max(1, max - min);
    const plotHeight = height - pad.top - pad.bottom;
    const y = (value) => pad.top + plotHeight * (1 - (value - min) / range);
    const zeroY = y(0);
    const usable = width - pad.left - pad.right;
    const slot = usable / Math.max(1, data.length);
    const groupWidth = Math.min(slot * 0.72, 66);
    const gap = Math.max(2, groupWidth * 0.08);
    const barWidth = Math.max(4, (groupWidth - gap * 2) / 3);
    const groupX = (index) => pad.left + slot * index + slot / 2;

    const tickCount = scaleMode === 'focus' ? 5 : 3;
    const gridLevels = Array.from({ length: tickCount }, (_, index) => max - range * (index / Math.max(1, tickCount - 1)));
    const grids = gridLevels.map((value) => {
      const gy = y(value);
      return `<line class="cashflow-grid-line" x1="${pad.left}" y1="${gy}" x2="${width - pad.right}" y2="${gy}"></line>`;
    }).join('');
    const axisTicks = gridLevels.map((value) => {
      const gy = y(value);
      return `<text class="cashflow-axis-label" x="${axisWidth - 10}" y="${gy + 4}" text-anchor="end">${safeText(axisMoney(value, scaleMode))}</text>`;
    }).join('');

    const series = [
      ['income', 'Pemasukan', 'var(--cashflow-income)'],
      ['expense', 'Pengeluaran', 'var(--cashflow-expense)'],
      ['net', 'Kas bersih', 'var(--cashflow-net)']
    ];
    const bars = data.map((row, index) => {
      const center = groupX(index);
      const startX = center - groupWidth / 2;
      return series.map(([key, label, fill], seriesIndex) => {
        const value = num(row[key]);
        const valueY = y(value);
        const top = Math.min(valueY, zeroY);
        const barHeight = Math.max(1.5, Math.abs(zeroY - valueY));
        const x = startX + seriesIndex * (barWidth + gap);
        const title = `${row.label} — ${label}: ${money(value)}${row.statusLabel ? ` (${row.statusLabel})` : ''}`;
        return `<rect class="cashflow-period-bar" data-chart-tooltip="${safeText(title)}" x="${x}" y="${top}" width="${barWidth}" height="${barHeight}" rx="3" style="fill:${fill}"><title>${safeText(title)}</title></rect>`;
      }).join('');
    }).join('');

    const labels = data.map((row, index) => {
      const labelX = groupX(index);
      return `<text class="cashflow-axis-label cashflow-date-label" x="${labelX}" y="${height - 34}" text-anchor="middle">${safeText(row.label)}</text>${row.statusLabel ? `<text class="cashflow-axis-label" x="${labelX}" y="${height - 12}" text-anchor="middle">${safeText(row.statusLabel)}</text>` : ''}`;
    }).join('');

    state.chartRows = data;
    state.chartMode = 'period';
    target.innerHTML = `<div class="cashflow-chart-frame">
      <div class="cashflow-y-axis" aria-label="Sumbu nilai tetap"><svg class="cashflow-y-axis-svg" width="${axisWidth}" height="${height}" viewBox="0 0 ${axisWidth} ${height}" aria-hidden="true"><line class="cashflow-axis" x1="${axisWidth - 1}" y1="${pad.top}" x2="${axisWidth - 1}" y2="${height - pad.bottom}"></line>${axisTicks}</svg></div>
      <div class="cashflow-plot-viewport" data-chart-scroll><svg class="cashflow-chart-svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Perbandingan pemasukan, pengeluaran, dan kas bersih antarperiode berdasarkan tanggal penutupan resmi">
        ${grids}
        <line class="cashflow-zero-line" x1="${pad.left}" y1="${zeroY}" x2="${width - pad.right}" y2="${zeroY}"></line>
        ${bars}
        ${labels}
      </svg></div>
      <div class="chart-value-tooltip" role="status" hidden></div>
    </div>`;
    bindChartTooltip(target);
    syncScaleButtons(userId);
    syncCashflowDetailControls();
    focusNetworkDate(target, data, 'period', groupX);
  }

  function renderSvg(data, context, mode) {
    const target = el('dailyLineChart');
    if (!target) return;
    if (mode === 'period') {
      renderPeriodBars(data, context);
      return;
    }

    if (!data?.length) {
      state.chartRows = [];
      state.chartMode = mode;
      target.innerHTML = '<div class="cashflow-empty">Belum ada periode/data untuk ditampilkan.</div>';
      syncCashflowDetailControls();
      return;
    }

    const money = context.helpers.money;
    const formatDate = context.helpers.formatDate;
    const userId = context.userId || 'guest';
    const scaleMode = readScaleMode(userId);
    const height = 380;
    const axisWidth = 96;
    const pad = { left: 18, right: 28, top: 54, bottom: 92 };
    const width = chartWidthForRows(data, mode, pad.left, pad.right, target);

    const cumulativeMode = mode === 'cumulative';
    const values = data.flatMap((row) => [row.income, row.expense, row.net]);
    let max = Math.max(...values, 0);
    let min = Math.min(...values, 0);
    if (max === min) {
      const padValue = Math.max(1, Math.abs(max) * 0.08);
      max += padValue;
      min -= padValue;
    } else {
      const padValue = Math.max(1, (max - min) * (scaleMode === 'focus' ? 0.04 : 0.08));
      max += padValue;
      min -= padValue;
    }
    const range = Math.max(1, max - min);

    const x = (index) => {
      const usable = width - pad.left - pad.right;
      return data.length === 1
        ? pad.left + usable / 2
        : pad.left + usable * (index / (data.length - 1));
    };
    const y = (value) =>
      pad.top + (height - pad.top - pad.bottom) * (1 - (value - min) / range);

    const zeroY = y(0);
    const isActive = (row) => cumulativeMode
      ? Boolean(row.hasActivity)
      : Math.abs(num(row.income)) > 0 || Math.abs(num(row.expense)) > 0 || Math.abs(num(row.net)) > 0;
    const activityIndexes = new Set(data.map((row, index) => isActive(row) ? index : -1).filter((index) => index >= 0));
    const xLabelIndexes = new Set([0, data.length - 1, ...activityIndexes]);
    const networkDateIndex = data.findIndex((row) => rowDate(row, mode) === currentNetworkDateISO());
    if (networkDateIndex >= 0) xLabelIndexes.add(networkDateIndex);

    const tickCount = scaleMode === 'focus' ? 5 : 3;
    const gridLevels = Array.from({ length: tickCount }, (_, index) => max - range * (index / Math.max(1, tickCount - 1)));
    const grids = gridLevels.map((value) => {
      const gy = y(value);
      return `<line class="cashflow-grid-line" x1="${pad.left}" y1="${gy}" x2="${width - pad.right}" y2="${gy}"></line>`;
    }).join('');
    const axisTicks = gridLevels.map((value) => {
      const gy = y(value);
      return `<text class="cashflow-axis-label" x="${axisWidth - 10}" y="${gy + 4}" text-anchor="end">${safeText(axisMoney(value, scaleMode))}</text>`;
    }).join('');

    const guides = [...activityIndexes].map((index) => {
      const gx = x(index);
      return `<line class="cashflow-grid-line" x1="${gx}" y1="${pad.top}" x2="${gx}" y2="${height - pad.bottom}" opacity="0.32"></line>`;
    }).join('');

    const series = [
      ['income', cumulativeMode ? 'Pemasukan kumulatif' : 'Pemasukan', 'cashflow-series-income', 'cashflow-point-income', '', 5.5],
      ['expense', cumulativeMode ? 'Pengeluaran kumulatif' : 'Pengeluaran', 'cashflow-series-expense', 'cashflow-point-expense', 'stroke-dasharray="4 5"', 4.4],
      ['net', cumulativeMode ? 'Arus kas bersih' : 'Kas bersih', 'cashflow-series-net', 'cashflow-point-net', 'stroke-dasharray="12 7"', 3.1]
    ];

    const polylines = series.map(([key, label, lineClass, _pointClass, attrs]) =>
      `<polyline class="cashflow-series ${lineClass}" points="${linePoints(data, key, x, y)}" ${attrs} aria-label="${label}"></polyline>`
    ).join('');

    const points = series.map(([key, label, _lineClass, pointClass, _attrs, radius]) =>
      data.map((row, index) => {
        if (!activityIndexes.has(index)) return '';
        const value = row[key];
        const fullLabel = `${formatDate(row.date)} — ${label}: ${money(value)}`;
        return `<circle class="cashflow-point ${pointClass}" data-chart-tooltip="${safeText(fullLabel)}" cx="${x(index)}" cy="${y(value)}" r="${radius}"><title>${safeText(fullLabel)}</title></circle>`;
      }).join('')
    ).join('');

    const xLabels = data.map((row, index) => {
      if (!xLabelIndexes.has(index)) return '';
      const label = axisDateLabel(row.date);
      const px = x(index);
      const isFirst = index === 0;
      const isLast = index === data.length - 1;
      const anchor = isFirst ? 'start' : (isLast ? 'end' : 'middle');
      const dx = isFirst ? 3 : (isLast ? -3 : 0);
      return `<text class="cashflow-axis-label cashflow-date-label" x="${px + dx}" y="${height - 28}" text-anchor="${anchor}">${safeText(label)}</text>`;
    }).join('');

    state.chartRows = data;
    state.chartMode = mode;
    target.innerHTML = `<div class="cashflow-chart-frame">
      <div class="cashflow-y-axis" aria-label="Sumbu nilai tetap"><svg class="cashflow-y-axis-svg" width="${axisWidth}" height="${height}" viewBox="0 0 ${axisWidth} ${height}" aria-hidden="true"><line class="cashflow-axis" x1="${axisWidth - 1}" y1="${pad.top}" x2="${axisWidth - 1}" y2="${height - pad.bottom}"></line>${axisTicks}</svg></div>
      <div class="cashflow-plot-viewport" data-chart-scroll><svg class="cashflow-chart-svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${mode === 'cumulative' ? 'Grafik arus kas bersih kumulatif' : 'Grafik pemasukan, pengeluaran, dan kas bersih harian'}">
        ${grids}
        ${guides}
        <line class="cashflow-zero-line" x1="${pad.left}" y1="${zeroY}" x2="${width - pad.right}" y2="${zeroY}"></line>
        ${polylines}
        ${points}
        ${xLabels}
      </svg></div>
      <div class="chart-value-tooltip" role="status" hidden></div>
    </div>`;
    bindChartTooltip(target);
    syncScaleButtons(userId);
    syncCashflowDetailControls();
    focusNetworkDate(target, data, mode, x);
  }

  function syncModeButtons(mode) {
    document.querySelectorAll('[data-cashflow-mode]').forEach((button) => {
      const active = button.dataset.cashflowMode === mode;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    const cumulative = mode === 'cumulative';
    document.querySelectorAll('[data-cashflow-legend="income"], [data-cashflow-legend="expense"]').forEach((node) => {
      node.hidden = false;
    });
    const netLabel = document.querySelector('[data-cashflow-legend="net"] [data-cashflow-legend-label]');
    if (netLabel) netLabel.textContent = cumulative ? 'Arus kas bersih' : 'Kas bersih';

    const description = el('cashflowChartDescription');
    if (description) {
      description.textContent = mode === 'period'
        ? 'Pemasukan, pengeluaran, dan kas bersih setiap periode. Sumbu waktu memakai tanggal penutupan resmi periode.'
        : mode === 'cumulative'
          ? 'Pemasukan, pengeluaran, dan arus kas bersih kumulatif dihitung sejak awal periode yang sedang dibuka sampai dasar tanggal data grafik.'
          : 'Pemasukan, pengeluaran, dan kas bersih setiap hari sampai batas data grafik yang dipilih untuk periode aktif.';
    }
  }

  function syncDataDateSettings(userId) {
    const root = el('cashflowDataDateSettings');
    if (!root) return;
    const snapshot = window.ACMS_APP_BRIDGE?.getSnapshot?.() || {};
    const periods = (snapshot.periods || [])
      .filter((period) => period?.start && period?.end)
      .sort((a, b) => compareISO(a.start, b.start));
    const active = activePeriodFrom(snapshot, periods);
    const mode = readDataDateMode(userId);

    root.querySelectorAll('input[name="cashflowDataDateMode"]').forEach((input) => {
      input.checked = input.value === mode;
    });

    const manualGroup = el('cashflowManualDataDateGroup');
    manualGroup?.classList.toggle('hidden', mode !== 'manual');

    const manual = el('cashflowManualDataDate');
    if (manual) {
      const minDate = active?.start || '';
      const maxDate = active?.end || '';
      manual.min = minDate;
      manual.max = maxDate;
      const stored = readManualDataDate(userId);
      manual.value = clampISO(stored || currentNetworkDateISO(), minDate, maxDate);
      manual.setCustomValidity('');
    }

    const closing = el('cashflowClosingDatePreview');
    if (closing) {
      closing.textContent = active?.end
        ? `${axisDateLabel(active.end)} (${active.end}) — akhir resmi periode aktif.`
        : 'Belum ada periode aktif.';
    }

    const effective = el('cashflowDataDateEffective');
    if (effective && active?.start && active?.end) {
      const transactions = snapshot.transactions || state.context?.summary?.transactions || [];
      const cutoff = resolveDataCutoff(active, transactions, userId);
      const dateText = cutoff.effective ? axisDateLabel(cutoff.effective) : 'belum tersedia';
      const projection = cutoff.isProjection ? ' — proyeksi' : '';
      const manualWarning = cutoff.manualAdjusted ? ' Tanggal tersimpan berada di luar periode aktif dan dibatasi ke rentang periode.' : '';
      const emptyLastTx = cutoff.mode === 'last_tx' && !cutoff.latestTx
        ? ' Belum ada event finansial relevan; tanggal saat ini digunakan sebagai cadangan.'
        : '';
      effective.textContent = `Dasar aktif: ${dataDateModeLabel(cutoff.mode)} — data grafik sampai ${dateText}${projection}.${emptyLastTx}${manualWarning}`;
    }
  }

  function rerenderAnalysisCharts(userId) {
    if (state.context) void renderCashflow(state.context, readMode(userId));
    window.ACMSDashboardHotfix7I?.renderEquity?.();
  }

  function bindDataDateSettings() {
    const root = el('cashflowDataDateSettings');
    if (!root || root.dataset.cashflowDataDateBound === '1') return;
    root.dataset.cashflowDataDateBound = '1';

    root.addEventListener('change', (event) => {
      const userId = state.context?.userId || window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id || 'guest';
      const modeInput = event.target.closest('input[name="cashflowDataDateMode"]');
      if (modeInput) {
        const mode = writeDataDateMode(userId, modeInput.value);
        if (mode === 'manual' && !readManualDataDate(userId)) {
          const manual = el('cashflowManualDataDate');
          if (manual?.value) writeManualDataDate(userId, manual.value);
        }
        syncDataDateSettings(userId);
        rerenderAnalysisCharts(userId);
        return;
      }

      if (event.target.id === 'cashflowManualDataDate') {
        const input = event.target;
        const value = normalizeDate(input.value);
        if (!value) return;

        const snapshot = window.ACMS_APP_BRIDGE?.getSnapshot?.() || {};
        const periods = (snapshot.periods || [])
          .filter((period) => period?.start && period?.end)
          .sort((a, b) => compareISO(a.start, b.start));
        const active = activePeriodFrom(snapshot, periods);

        if (
          !active?.start
          || !active?.end
          || compareISO(value, active.start) < 0
          || compareISO(value, active.end) > 0
        ) {
          const message = active?.start && active?.end
            ? `Pilih tanggal antara ${axisDateLabel(active.start)} dan ${axisDateLabel(active.end)}.`
            : 'Periode aktif belum tersedia.';
          input.setCustomValidity(message);
          input.reportValidity?.();
          window.ACMS_APP_BRIDGE?.notify?.(message);
          syncDataDateSettings(userId);
          return;
        }

        input.setCustomValidity('');
        writeManualDataDate(userId, value);
        syncDataDateSettings(userId);
        rerenderAnalysisCharts(userId);
      }
    });
  }

  function setStatus(text = '') {
    const node = el('cashflowChartStatus');
    if (node) node.textContent = text;
  }

  function transactionStats(context) {
    const stats = { counted: 0, internalTransfers: 0, valuations: 0 };
    for (const source of context?.summary?.transactions || []) {
      const tx = normalizeTransaction(source);
      if (tx.transaction_type === 'transfer') { stats.internalTransfers += 1; continue; }
      if (tx.transaction_type === 'valuation') { stats.valuations += 1; continue; }
      if (IN_TYPES.has(tx.transaction_type) || OUT_TYPES.has(tx.transaction_type)) stats.counted += 1;
    }
    return stats;
  }

  function statusText(context, prefix) {
    const stats = transactionStats(context);
    return `${prefix} ${stats.counted} transaksi arus kas tersedia pada periode; ${stats.internalTransfers} transfer internal dan ${stats.valuations} perubahan nilai investasi dikecualikan dari arus kas. Batas tanggal hanya mengubah tampilan grafik, bukan data sumber.`;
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
    return ` dasar tanggal data grafik: ${basis}; tampil sampai ${dateText}${projection}.${emptyLastTx}${manualWarning}`;
  }

  async function renderCashflow(context, mode = readMode(context.userId)) {
    state.context = context;
    syncModeButtons(mode);
    syncScaleButtons(context.userId);
    syncDataDateSettings(context.userId);
    bindDataDateSettings();

    if (mode === 'daily') {
      state.requestId += 1;
      try {
        const result = buildDailyData(context);
        const data = result.rows || [];
        const cutoff = result.cutoff;
        setStatus(
          data.length
            ? statusText(context, `Menampilkan periode aktif dari ${context.summary.period.start}.`) + cutoffStatusSuffix(cutoff)
            : 'Belum ada periode untuk ditampilkan.'
        );
        const effective = el('cashflowDataDateEffective');
        if (effective && cutoff) {
          const dateText = cutoff.effective ? axisDateLabel(cutoff.effective) : 'belum tersedia';
          effective.textContent = `Dasar aktif: ${dataDateModeLabel(cutoff.mode)} — data grafik sampai ${dateText}${cutoff.isProjection ? ' — proyeksi' : ''}.`;
        }
        renderSvg(data, context, 'daily');
      } catch (error) {
        console.error('[ACMS Dashboard FIX4 Cash Flow]', { operation: 'cashflow.daily', timestamp: new Date().toISOString() });
        setStatus('Grafik arus kas sedang disinkronkan. Muat ulang jika belum tampil.');
        const target = el('dailyLineChart');
        if (target) target.innerHTML = '<div class="cashflow-empty">Grafik arus kas belum dapat dirender.</div>';
      }
      return;
    }

    const requestId = ++state.requestId;
    const target = el('dailyLineChart');
    setStatus(mode === 'cumulative' ? 'Memuat pemasukan, pengeluaran, dan arus kas bersih kumulatif…' : 'Memuat arus kas antarperiode…');
    if (target) target.innerHTML = `<div class="cashflow-empty">${mode === 'cumulative' ? 'Menyiapkan data kumulatif…' : 'Menyiapkan data antarperiode…'}</div>`;

    try {
      const result = mode === 'cumulative'
        ? await buildCumulativeData(context, requestId)
        : await buildPeriodData(context, requestId);
      if (requestId !== state.requestId || result === null) return;
      const data = result.rows || [];
      const cutoff = result.cutoff;
      if (cutoff) {
        const basis = dataDateModeLabel(cutoff.mode);
        const dateText = cutoff.effective ? axisDateLabel(cutoff.effective) : 'belum tersedia';
        const projection = cutoff.isProjection ? ' (proyeksi)' : '';
        setStatus(mode === 'cumulative'
          ? `Kumulatif periode yang sedang dibuka menampilkan pemasukan, pengeluaran, dan arus kas bersih sampai ${dateText}${projection}.` + cutoffStatusSuffix(cutoff)
          : `Antarperiode memakai tanggal akhir penutupan resmi pada sumbu X; hanya periode aktif mengikuti batas data grafik.` + cutoffStatusSuffix(cutoff));
        const effective = el('cashflowDataDateEffective');
        if (effective) effective.textContent = `Dasar aktif: ${basis} — data grafik sampai ${dateText}${cutoff.isProjection ? ' — proyeksi' : ''}.`;
      } else {
        setStatus('');
      }
      renderSvg(data, context, mode);
    } catch (error) {
      if (requestId !== state.requestId) return;
      console.error('[ACMS Dashboard HOTFIX7-H]', {
        operation: mode === 'cumulative' ? 'cashflow.cumulative' : 'cashflow.interperiod',
        timestamp: new Date().toISOString()
      });
      setStatus(mode === 'cumulative' ? 'Data kumulatif belum dapat dimuat. Coba kembali setelah koneksi stabil.' : 'Data antarperiode belum dapat dimuat. Coba kembali setelah koneksi stabil.');
      if (target) target.innerHTML = `<div class="cashflow-empty">${mode === 'cumulative' ? 'Grafik kumulatif' : 'Grafik antarperiode'} belum tersedia.</div>`;
    }
  }

  function bindControls() {
    const panel = el('dashboardCashflowPanel');
    if (!panel || panel.dataset.hotfix7hBound === '1') return;
    panel.dataset.hotfix7hBound = '1';

    panel.addEventListener('click', (event) => {
      const detailToggle = event.target.closest('[data-cashflow-detail-toggle]');
      if (detailToggle) {
        setCashflowDetailsVisible(!state.detailsVisible);
        return;
      }

      const closeButton = event.target.closest('[data-cashflow-detail-close]');
      if (closeButton) {
        setCashflowDetailsVisible(false);
        return;
      }

      const scaleButton = event.target.closest('[data-cashflow-scale]');
      if (scaleButton && state.context) {
        writeScaleMode(state.context.userId, scaleButton.dataset.cashflowScale);
        void renderCashflow(state.context, readMode(state.context.userId));
        return;
      }

      const button = event.target.closest('[data-cashflow-mode]');
      if (!button || !state.context) return;
      const mode = writeMode(state.context.userId, button.dataset.cashflowMode);
      void renderCashflow(state.context, mode);
    });

    panel.addEventListener('change', (event) => {
      const selector = event.target.closest('[data-cashflow-detail-date]');
      if (!selector) return;
      state.selectedDetailDate = normalizeDate(selector.value);
      const index = rowIndexForDate(state.selectedDetailDate);
      if (index >= 0) renderCashflowDateDetail(index);
    });
  }

  const patchedDashboard = Object.freeze({
    ...BASE,
    version: VERSION,
    render(context) {
      const result = BASE.render(context);
      state.context = context;
      bindControls();
      bindDataDateSettings();
      syncDataDateSettings(context.userId);

      // Cash Flow is core analytics and renders in Compact and Full.
      void renderCashflow(context, readMode(context.userId));
      return result;
    }
  });


  window.addEventListener('acms:app-render', () => {
    const userId = state.context?.userId || window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id || 'guest';
    bindDataDateSettings();
    syncDataDateSettings(userId);
  });

  let resizeFrame = 0;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(refocusCashflowNetworkDate);
  });

  function getCompanionCashflowSummary(options = {}) {
    const snapshot = window.ACMS_APP_BRIDGE?.getCompanionFinanceSnapshot?.();
    if (!snapshot?.summary?.period) throw Object.assign(new Error("Snapshot Cash Flow belum tersedia."), { code:"RUNTIME_DATA_UNAVAILABLE" });
    const context = { userId:window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id || "guest", summary:snapshot.summary };
    const built = buildDailyData(context);
    const period = snapshot.summary.period;
    const requestedStart = normalizeDate(options.start_date || options.startDate || period.start);
    const requestedEnd = normalizeDate(options.end_date || options.endDate || built.cutoff?.effective || period.end);
    if (!requestedStart || !requestedEnd || compareISO(requestedStart,requestedEnd) > 0 || compareISO(requestedStart,period.start) < 0 || compareISO(requestedEnd,period.end) > 0) {
      throw Object.assign(new Error("Rentang Cash Flow tidak tersedia di runtime."), { code:"RUNTIME_DATA_UNAVAILABLE" });
    }
    const rows = (built.rows || []).filter(row => compareISO(row.date,requestedStart) >= 0 && compareISO(row.date,requestedEnd) <= 0);
    const totals = rows.reduce((acc,row) => ({ income:acc.income+num(row.income), expense:acc.expense+num(row.expense), net_cash:acc.net_cash+num(row.net) }), { income:0,expense:0,net_cash:0 });
    return Object.freeze({
      period:Object.freeze({...period}),
      start_date:requestedStart,
      end_date:requestedEnd,
      cutoff:built.cutoff || null,
      ...totals,
      series:options.include_series ? Object.freeze(rows.map(row=>Object.freeze({date:row.date,income:num(row.income),expense:num(row.expense),net_cash:num(row.net)}))) : undefined,
      captured_at:snapshot.captured_at,
      source:"acms-runtime",
      network_refetch:false
    });
  }

  function getCompanionCashflowViewContext() {
    const rows = (state.chartRows || []).map((row)=>Object.freeze({
      date:row.date || null, label:row.label || null, status_label:row.statusLabel || null,
      income:num(row.income), expense:num(row.expense), net_cash:num(row.net)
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

  function getCompanionCashflowAnalysisModel(options = {}) {
    const userId = window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id || "guest";
    const requestedMode = options.mode === "daily" || options.mode === "cumulative" || options.mode === "period"
      ? options.mode
      : readMode(userId);

    // If an inter-period model has already been rendered/cached, reuse it read-only.
    // Never trigger historical REST fetching solely for Companion analysis.
    if (requestedMode === "period" && state.chartMode === "period" && Array.isArray(state.chartRows) && state.chartRows.length) {
      const view = getCompanionCashflowViewContext();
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

    const summary = getCompanionCashflowSummary({ ...options, include_series:true });
    const dailyRows = Array.isArray(summary.series) ? summary.series : [];
    if (requestedMode === "cumulative") {
      let income=0, expense=0, net=0;
      const cumulative = dailyRows.map((row)=>{
        income += num(row.income); expense += num(row.expense); net += num(row.net_cash);
        return Object.freeze({ date:row.date, income, expense, net_cash:net });
      });
      return Object.freeze({
        requested_display_mode:requestedMode,
        display_mode:"cumulative",
        mode_fallback:false,
        rendered_source_available:false,
        period:summary.period, cutoff:summary.cutoff || null,
        series:Object.freeze(cumulative),
        captured_at:summary.captured_at,
        source:"acms-runtime-chart-model",
        network_refetch:false
      });
    }

    // Historical inter-period analysis requires data outside the selected runtime transaction range.
    // If that model has not already been rendered/cached, fall back transparently to the active-period daily model.
    const fallback = requestedMode === "period";
    return Object.freeze({
      requested_display_mode:requestedMode,
      display_mode:"daily",
      mode_fallback:fallback,
      fallback_reason:fallback ? "Inter-period history is not loaded in the current runtime snapshot; no network refetch was performed." : null,
      rendered_source_available:false,
      period:summary.period, cutoff:summary.cutoff || null,
      series:Object.freeze(dailyRows.map((row)=>Object.freeze({ date:row.date, income:num(row.income), expense:num(row.expense), net_cash:num(row.net_cash) }))),
      captured_at:summary.captured_at,
      source:"acms-runtime-chart-model",
      network_refetch:false
    });
  }

  window.ACMS_DASHBOARD = patchedDashboard;
  window.ACMSDashboardHotfix7H = Object.freeze({
    version: VERSION,
    renderCashflow: () => state.context ? renderCashflow(state.context) : Promise.resolve(),
    getCompanionCashflowSummary,
    getCompanionCashflowViewContext,
    getCompanionCashflowAnalysisModel
  });
})();
