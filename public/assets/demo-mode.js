(() => {
  'use strict';
  if (window.ACMS_DEMO_MODE) return;

  const DEMO_USER_ID = '00000000-0000-4000-8000-00000000d016';
  const PASS_THROUGH_READ_TABLES = new Set(['acms_settings', 'acms_user_branding']);
  const WRITE_METHODS = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);

  const pad = (value) => String(value).padStart(2, '0');
  const dateISO = (date) => `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
  const monthRange = (iso, shift = 0) => {
    const [y, m] = String(iso).split('-').map(Number);
    const first = new Date(Date.UTC(y, m - 1 + shift, 1));
    const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0));
    return { start: dateISO(first), end: dateISO(last), nextStart: dateISO(new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 1))) };
  };
  const atDay = (period, day) => {
    const [y, m] = period.start.split('-').map(Number);
    const max = Number(period.end.slice(8, 10));
    return `${y}-${pad(m)}-${pad(Math.min(Math.max(1, day), max))}`;
  };
  const id = (n) => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const stamp = (iso, index = 0) => `${iso}T${pad(8 + (index % 10))}:${pad((index * 7) % 60)}:00.000Z`;
  const num = (v) => Number(v || 0) || 0;

  function buildDataset(networkDateISO, realUserId = '') {
    const current = monthRange(networkDateISO, 0);
    const previous = monthRange(networkDateISO, -1);
    const userId = DEMO_USER_ID;

    const accounts = [
      { id: id(1), user_id: userId, name: 'Bank Jago', kind: 'cash', planning_mode: 'budget', opening_balance: 0, icon_key: 'jago', custom_logo_path: null, sort_order: 10, active: true },
      { id: id(2), user_id: userId, name: 'BCA', kind: 'cash', planning_mode: 'budget', opening_balance: 0, icon_key: 'bca', custom_logo_path: null, sort_order: 20, active: true },
      { id: id(3), user_id: userId, name: 'ShopeePay', kind: 'cash', opening_balance: 0, icon_key: 'shopeepay', custom_logo_path: null, sort_order: 30, active: true },
      { id: id(4), user_id: userId, name: 'Stockbit', kind: 'investment', opening_balance: 0, icon_key: 'stockbit', custom_logo_path: null, sort_order: 40, active: true },
      { id: id(5), user_id: userId, name: 'Uang Tunai', kind: 'cash', opening_balance: 0, icon_key: 'cash', custom_logo_path: null, sort_order: 50, active: true }
    ];

    const categories = [
      ['Gaji & Beasiswa', 'income'], ['Pendapatan Usaha', 'income'], ['Dividen', 'income'],
      ['Kebutuhan Sehari-hari', 'expense'], ['Pendidikan & Pengembangan', 'expense'], ['Transportasi', 'expense'],
      ['Kesehatan', 'expense'], ['Hiburan', 'expense'], ['Keinginan Spontan', 'expense'], ['Dana Darurat', 'expense'],
      ['Investasi', 'transfer'], ['Utang & Piutang', 'debt']
    ].map(([name, group], index) => ({ id: id(100 + index), user_id: userId, name, group_kind: group, sort_order: (index + 1) * 10, active: true }));
    const cat = Object.fromEntries(categories.map((row) => [row.name, row.id]));

    const characters = [
      { id: id(201), user_id: userId, label: 'Produktif', color: 'green', sort_order: 10, active: true },
      { id: id(202), user_id: userId, label: 'Kebutuhan Rutin', color: 'blue', sort_order: 20, active: true },
      { id: id(203), user_id: userId, label: 'Konsumtif', color: 'amber', sort_order: 30, active: true },
      { id: id(204), user_id: userId, label: 'Impulsif', color: 'rose', sort_order: 40, active: true },
      { id: id(205), user_id: userId, label: 'Darurat', color: 'violet', sort_order: 50, active: true }
    ];
    const planning = [
      { id: id(211), user_id: userId, system_key: 'ideal', label: 'Ideal', color: 'green', sort_order: 10, active: true },
      { id: id(212), user_id: userId, system_key: null, label: 'Tidak ideal', color: 'rose', sort_order: 20, active: true },
      { id: id(213), user_id: userId, system_key: null, label: 'Darurat', color: 'amber', sort_order: 30, active: true }
    ];
    const charByLabel = Object.fromEntries(characters.map((x) => [x.label, x.id]));
    const planByLabel = Object.fromEntries(planning.map((x) => [x.label, x.id]));
    const categoryPolicy = {
      'Gaji & Beasiswa': ['Produktif', 'Ideal'], 'Pendapatan Usaha': ['Produktif', 'Ideal'], 'Dividen': ['Produktif', 'Ideal'],
      'Kebutuhan Sehari-hari': ['Konsumtif', 'Ideal'], 'Pendidikan & Pengembangan': ['Produktif', 'Ideal'], 'Transportasi': ['Konsumtif', 'Ideal'],
      'Kesehatan': ['Darurat', 'Darurat'], 'Hiburan': ['Konsumtif', 'Tidak ideal'], 'Keinginan Spontan': ['Impulsif', 'Tidak ideal'],
      'Dana Darurat': ['Darurat', 'Ideal'], 'Investasi': ['Produktif', 'Ideal'], 'Utang & Piutang': ['Produktif', 'Ideal']
    };
    const categoryClassifications = categories.map((category) => {
      const [character, status] = categoryPolicy[category.name] || ['Konsumtif', 'Ideal'];
      return { category_id: category.id, user_id: userId, spending_character_id: charByLabel[character], planning_status_id: planByLabel[status], created_at: stamp(previous.start), updated_at: stamp(previous.start) };
    });

    const txs = [];
    let txCounter = 1000;
    const addTx = (period, day, type, amount, from, to, categoryName, extra = {}) => {
      const transactionDate = atDay(period, day);
      const row = {
        id: id(txCounter++), user_id: userId, transaction_date: transactionDate, transaction_type: type, amount,
        from_account_id: from || null, to_account_id: to || null, category_id: categoryName ? cat[categoryName] : null,
        valuation_direction: extra.valuation_direction || 1, compliance_status: extra.compliance_status || 'Patuh',
        purpose: extra.purpose || null, evaluation: extra.evaluation || null, reconciliation_plan: extra.reconciliation_plan || null,
        notes: extra.notes || null, created_at: stamp(transactionDate, txCounter), updated_at: stamp(transactionDate, txCounter)
      };
      txs.push(row);
      return row;
    };

    const recurring = [
      { id: id(301), user_id: userId, name: 'Investasi rutin bulanan', from_account_id: accounts[0].id, to_account_id: accounts[3].id, amount: 750000, due_day: 10, active: true },
      { id: id(302), user_id: userId, name: 'Top up dompet belanja', from_account_id: accounts[1].id, to_account_id: accounts[2].id, amount: 400000, due_day: 15, active: true },
      { id: id(303), user_id: userId, name: 'Dana tunai mingguan', from_account_id: accounts[0].id, to_account_id: accounts[4].id, amount: 300000, due_day: 20, active: true }
    ];

    function populate(period, variant) {
      const shift = variant * 13750;
      addTx(period, 1, 'income', 4200000 + shift, null, accounts[0].id, 'Gaji & Beasiswa', { purpose: 'Penerimaan bulanan', notes: 'Dataset demo standar ACMS.' });
      addTx(period, 2, 'expense', 185000, accounts[0].id, null, 'Kebutuhan Sehari-hari', { purpose: 'Belanja kebutuhan harian' });
      addTx(period, 3, 'expense', 75000, accounts[4].id, null, 'Transportasi', { purpose: 'Transportasi kampus' });
      addTx(period, 4, 'income', 650000 + shift, null, accounts[1].id, 'Pendapatan Usaha', { purpose: 'Pendapatan proyek sampingan' });
      addTx(period, 5, 'expense', 235000, accounts[1].id, null, 'Pendidikan & Pengembangan', { purpose: 'Buku dan materi belajar' });
      addTx(period, 6, 'expense', 99000, accounts[2].id, null, 'Hiburan', { purpose: 'Hiburan akhir pekan', evaluation: 'Perlu dibatasi' });
      addTx(period, 7, 'debt_increase', 900000, null, accounts[0].id, 'Utang & Piutang', { purpose: 'Contoh penerimaan utang' });
      addTx(period, 8, 'expense', 145000, accounts[0].id, null, 'Kesehatan', { purpose: 'Obat dan pemeriksaan', compliance_status: 'Patuh' });
      addTx(period, 9, 'expense', 128000, accounts[0].id, null, 'Kebutuhan Sehari-hari', { purpose: 'Makan dan kebutuhan kos' });
      addTx(period, 10, 'transfer', 750000, accounts[0].id, accounts[3].id, 'Investasi', { purpose: 'Investasi rutin bulanan' });
      addTx(period, 10, 'valuation', 185000 + variant * 25000, null, accounts[3].id, 'Investasi', { valuation_direction: 1, purpose: 'Kenaikan nilai investasi' });
      addTx(period, 11, 'expense', 82000, accounts[2].id, null, 'Keinginan Spontan', { purpose: 'Pembelian impulsif', compliance_status: 'Perlu Dicek', evaluation: 'Tidak direncanakan' });
      addTx(period, 12, 'loan_given', 500000, accounts[1].id, null, 'Utang & Piutang', { purpose: 'Pemberian pinjaman kepada teman' });
      addTx(period, 13, 'expense', 62000, accounts[4].id, null, 'Transportasi', { purpose: 'Transportasi lokal' });
      addTx(period, 14, 'dividend_income', 135000 + variant * 15000, null, accounts[3].id, 'Dividen', { purpose: 'Dividen investasi' });
      addTx(period, 15, 'transfer', 400000, accounts[1].id, accounts[2].id, 'Investasi', { purpose: 'Top up dompet belanja' });
      addTx(period, 16, 'expense', 215000, accounts[2].id, null, 'Kebutuhan Sehari-hari', { purpose: 'Belanja bulanan' });
      addTx(period, 17, 'debt_payment', 350000, accounts[0].id, null, 'Utang & Piutang', { purpose: 'Pembayaran sebagian utang' });
      addTx(period, 18, 'receivable_payment', 250000, null, accounts[1].id, 'Utang & Piutang', { purpose: 'Penerimaan pembayaran piutang' });
      addTx(period, 19, 'expense', 120000, accounts[0].id, null, 'Pendidikan & Pengembangan', { purpose: 'Kursus daring' });
      addTx(period, 20, 'transfer', 300000, accounts[0].id, accounts[4].id, 'Investasi', { purpose: 'Dana tunai mingguan' });
      addTx(period, 21, 'expense', 93000, accounts[4].id, null, 'Kebutuhan Sehari-hari', { purpose: 'Kebutuhan harian' });
      addTx(period, 22, 'valuation', 110000 + variant * 17000, null, accounts[3].id, 'Investasi', { valuation_direction: -1, purpose: 'Koreksi nilai investasi' });
      addTx(period, 23, 'income', 475000 + shift, null, accounts[0].id, 'Pendapatan Usaha', { purpose: 'Pendapatan tambahan' });
      addTx(period, 24, 'expense', 168000, accounts[0].id, null, 'Transportasi', { purpose: 'Bensin dan transportasi' });
      addTx(period, 25, 'expense', 275000, accounts[1].id, null, 'Dana Darurat', { purpose: 'Pengeluaran tak terduga', reconciliation_plan: 'Ditinjau pada akhir periode' });
      addTx(period, 26, 'expense', 119000, accounts[2].id, null, 'Keinginan Spontan', { purpose: 'Contoh transaksi tidak ideal', compliance_status: 'Perlu Dicek', evaluation: 'Impulsif' });
      addTx(period, 27, 'income', 325000, null, accounts[4].id, 'Pendapatan Usaha', { purpose: 'Penjualan kecil' });
      addTx(period, 28, 'expense', 140000, accounts[4].id, null, 'Kebutuhan Sehari-hari', { purpose: 'Kebutuhan akhir bulan' });
      addTx(period, 29, 'valuation', 210000 + variant * 23000, null, accounts[3].id, 'Investasi', { valuation_direction: 1, purpose: 'Penyesuaian nilai akhir periode' });
      addTx(period, 30, 'expense', 185000, accounts[0].id, null, null, { purpose: 'Transaksi sengaja tanpa klasifikasi', compliance_status: 'Perlu Dicek', evaluation: 'Untuk menguji notifikasi klasifikasi' });
      if (Number(period.end.slice(8, 10)) >= 31) addTx(period, 31, 'income', 210000, null, accounts[1].id, 'Pendapatan Usaha', { purpose: 'Pendapatan akhir periode' });

      // Repetisi terkontrol untuk stress-test tabel, filter, grafik, laporan, CSV/XLSX.
      for (let day = 2; day <= 28; day += 3) {
        const amount = 25000 + ((day * 17000 + variant * 11000) % 95000);
        const names = ['Kebutuhan Sehari-hari', 'Transportasi', 'Pendidikan & Pengembangan', 'Hiburan'];
        const categoryName = names[(day + variant) % names.length];
        const source = [accounts[0].id, accounts[1].id, accounts[2].id, accounts[4].id][(day + variant) % 4];
        addTx(period, day, 'expense', amount, source, null, categoryName, { purpose: `Transaksi demo tambahan hari ${day}`, notes: 'Digunakan untuk stress-test tabel dan grafik.' });
      }
    }

    populate(previous, 0);
    populate(current, 1);

    const openingPrev = new Map([[accounts[0].id, 8500000], [accounts[1].id, 5200000], [accounts[2].id, 900000], [accounts[3].id, 18500000], [accounts[4].id, 1200000]]);
    const accountEffect = (tx, accountId) => {
      const amount = num(tx.amount);
      if (['income', 'debt_increase', 'receivable_payment', 'dividend_income'].includes(tx.transaction_type)) return tx.to_account_id === accountId ? amount : 0;
      if (['expense', 'debt_payment', 'loan_given'].includes(tx.transaction_type)) return tx.from_account_id === accountId ? -amount : 0;
      if (tx.transaction_type === 'transfer') return (tx.to_account_id === accountId ? amount : 0) - (tx.from_account_id === accountId ? amount : 0);
      if (tx.transaction_type === 'valuation') return tx.to_account_id === accountId ? amount * num(tx.valuation_direction || 1) : 0;
      return 0;
    };
    const closingPrev = new Map();
    for (const account of accounts) {
      const delta = txs.filter((tx) => tx.transaction_date >= previous.start && tx.transaction_date <= previous.end).reduce((sum, tx) => sum + accountEffect(tx, account.id), 0);
      closingPrev.set(account.id, num(openingPrev.get(account.id)) + delta);
    }
    const periodBalances = [];
    accounts.forEach((account, index) => {
      periodBalances.push({ id: id(400 + index), user_id: userId, account_id: account.id, period_start: previous.start, opening_balance: openingPrev.get(account.id), actual_closing_balance: closingPrev.get(account.id), actual_balance_date: previous.end, status: 'finalized', source: 'demo', created_at: stamp(previous.start), updated_at: stamp(previous.end) });
      periodBalances.push({ id: id(410 + index), user_id: userId, account_id: account.id, period_start: current.start, opening_balance: closingPrev.get(account.id), actual_closing_balance: null, actual_balance_date: null, status: 'draft', source: 'demo', created_at: stamp(current.start), updated_at: stamp(current.start) });
    });

    const periods = [
      { id: id(501), user_id: userId, period_start: previous.start, period_end: previous.end, start: previous.start, end: previous.end, nextStart: previous.nextStart, is_active: false, status: 'finalized', created_at: stamp(previous.start), updated_at: stamp(previous.end) },
      { id: id(502), user_id: userId, period_start: current.start, period_end: current.end, start: current.start, end: current.end, nextStart: current.nextStart, is_active: true, status: 'draft', created_at: stamp(current.start), updated_at: stamp(current.start) }
    ];

    const treasuryPlans = [
      { id: id(550), user_id: userId, account_id: accounts[0].id, period_start: current.start, budget_amount: 1800000, budget_is_set: true, potential_income_amount: 650000, potential_income_is_set: true, created_at: stamp(current.start), updated_at: stamp(current.start) },
      { id: id(551), user_id: userId, account_id: accounts[1].id, period_start: current.start, budget_amount: 1200000, budget_is_set: true, potential_income_amount: 0, potential_income_is_set: true, created_at: stamp(current.start), updated_at: stamp(current.start) }
    ];

    const treasuryBudgetAdjustments = [
      { id: id(560), user_id: userId, account_id: accounts[0].id, target_period_start: current.start, source_period_start: current.start, adjustment_amount: 150000, reason: 'Penyesuaian demo periode berjalan.', created_at: stamp(current.start), updated_at: stamp(current.start) }
    ];

    const txClassifications = txs.filter((tx) => tx.category_id).map((tx, index) => {
      const category = categories.find((row) => row.id === tx.category_id);
      const policy = categoryPolicy[category?.name] || ['Konsumtif', 'Ideal'];
      return { transaction_id: tx.id, user_id: userId, source_category_id: tx.category_id, spending_character_id: charByLabel[policy[0]], planning_status_id: planByLabel[policy[1]], created_at: tx.created_at, updated_at: tx.updated_at || tx.created_at, id: id(6000 + index) };
    });

    const debtSummary = [
      { id: id(701), user_id: userId, period_start: previous.start, outstanding_amount: 2200000, note: 'Utang awal demo.', receivable_amount: 1300000, receivable_note: 'Piutang awal demo.', created_at: stamp(previous.start), updated_at: stamp(previous.start) },
      { id: id(702), user_id: userId, period_start: current.start, outstanding_amount: 2750000, note: 'Utang awal periode berjalan.', receivable_amount: 1550000, receivable_note: 'Piutang awal periode berjalan.', created_at: stamp(current.start), updated_at: stamp(current.start) }
    ];

    const focusNotes = [
      { id: id(801), user_id: userId, title: 'Prioritas bulan ini', content: 'Jaga arus kas positif, evaluasi transaksi impulsif, dan konsisten investasi rutin.', color: 'green', is_pinned: true, sort_order: 10, created_at: stamp(current.start), updated_at: stamp(current.start) },
      { id: id(802), user_id: userId, title: 'Target uji fitur', content: 'Coba Dashboard, Arus Kas Harian/Antarperiode/Kumulatif, Ekuitas, laporan, CSV, XLSX, dan print/PDF.', color: 'cyan', is_pinned: true, sort_order: 20, created_at: stamp(current.start), updated_at: stamp(current.start) },
      { id: id(803), user_id: userId, title: 'Catatan demo', content: 'Mode Demo bersifat read-only. Hanya pengaturan periode/cut-off grafik yang dapat diubah.', color: 'amber', is_pinned: false, sort_order: 30, created_at: stamp(current.start), updated_at: stamp(current.start) }
    ];

    return {
      demoUserId: userId,
      realUserId,
      anchorDate: networkDateISO,
      currentPeriodStart: current.start,
      tables: {
        acms_accounts: accounts,
        acms_categories: categories,
        acms_recurring_transfers: recurring,
        acms_period_balances: periodBalances,
        acms_periods: periods,
        acms_treasury_plans: treasuryPlans,
        acms_treasury_budget_adjustments: treasuryBudgetAdjustments,
        acms_transactions: txs,
        acms_spending_characters: characters,
        acms_planning_statuses: planning,
        acms_category_classifications: categoryClassifications,
        acms_transaction_classifications: txClassifications,
        acms_period_debt_summary: debtSummary,
        acms_focus_notes: focusNotes
      }
    };
  }

  function parseCondition(raw) {
    const match = String(raw || '').match(/^([A-Za-z0-9_]+)\.(eq|gte|lte|gt|lt|in)\.(.*)$/);
    return match ? { field: match[1], op: match[2], value: match[3] } : null;
  }
  function applyCondition(rows, condition) {
    if (!condition) return rows;
    let value = condition.value;
    if (condition.op === 'in') {
      value = value.replace(/^\(/, '').replace(/\)$/, '').split(',').map((item) => item.trim());
      return rows.filter((row) => value.includes(String(row?.[condition.field] ?? '')));
    }
    return rows.filter((row) => {
      const current = String(row?.[condition.field] ?? '');
      if (condition.op === 'eq') return current === value;
      if (condition.op === 'gte') return current >= value;
      if (condition.op === 'lte') return current <= value;
      if (condition.op === 'gt') return current > value;
      if (condition.op === 'lt') return current < value;
      return true;
    });
  }
  function queryRows(source, query = {}, headers = {}) {
    let rows = Array.isArray(source) ? source.map((row) => ({ ...row })) : [];
    Object.entries(query || {}).forEach(([key, raw]) => {
      if (['select', 'order', 'limit', 'on_conflict'].includes(key) || raw === undefined || raw === null || raw === '') return;
      if (key === 'and') {
        const content = String(raw).replace(/^\(/, '').replace(/\)$/, '');
        for (const piece of content.split(',')) rows = applyCondition(rows, parseCondition(piece));
        return;
      }
      rows = applyCondition(rows, parseCondition(`${key}.${raw}`));
    });
    const order = String(query.order || '').trim();
    if (order) {
      const rules = order.split(',').map((entry) => {
        const [field, direction] = entry.trim().split('.');
        return { field, direction: direction === 'desc' ? -1 : 1 };
      });
      rows.sort((a, b) => {
        for (const rule of rules) {
          const av = String(a?.[rule.field] ?? ''), bv = String(b?.[rule.field] ?? '');
          if (av === bv) continue;
          return (av < bv ? -1 : 1) * rule.direction;
        }
        return 0;
      });
    }
    const limit = Number(query.limit || 0);
    if (limit > 0) rows = rows.slice(0, limit);
    const range = headers?.Range || headers?.range;
    if (range) {
      const match = String(range).match(/^(\d+)-(\d+)$/);
      if (match) rows = rows.slice(Number(match[1]), Number(match[2]) + 1);
    }
    return rows;
  }

  function demoError() {
    const error = new Error('Mode Demo bersifat read-only. Keluar dari Mode Demo untuk mengubah data.');
    error.status = 403;
    error.code = 'ACMS_DEMO_READ_ONLY';
    return error;
  }

  function createReadOnlyApi(realApi, dataset) {
    const fixtureTable = (table) => dataset.tables?.[table];
    const rewritePassThroughQuery = (query = {}) => {
      const next = { ...query };
      if (String(next.user_id || '') === `eq.${dataset.demoUserId}` && dataset.realUserId) next.user_id = `eq.${dataset.realUserId}`;
      return next;
    };
    const localRest = async (path, options = {}) => {
      const method = String(options.method || 'GET').toUpperCase();
      const cleanPath = String(path || '');
      if (cleanPath.startsWith('rpc/')) {
        const rpc = cleanPath.slice(4);
        if (rpc === 'acms_check_reopen_period_v1_4') return { data: { can_reopen: false, reason: 'Mode Demo bersifat read-only.' }, response: null };
        if (rpc === 'acms_ensure_period_for_date_v1_4') {
          const date = String(options.body?.p_date || '');
          const period = (dataset.tables.acms_periods || []).find((row) => date >= row.start && date <= row.end) || (dataset.tables.acms_periods || []).find((row) => row.is_active) || null;
          return { data: period ? { period_start: period.start, period_end: period.end, start: period.start, end: period.end } : null, response: null };
        }
        throw demoError();
      }
      if (WRITE_METHODS.has(method)) throw demoError();
      if (PASS_THROUGH_READ_TABLES.has(cleanPath)) {
        return realApi.restRequest(cleanPath, { ...options, query: rewritePassThroughQuery(options.query || {}) });
      }
      const source = fixtureTable(cleanPath);
      if (source) return { data: queryRows(source, options.query || {}, options.headers || {}), response: null };
      return { data: [], response: null };
    };

    return {
      __acmsDemoApi: true,
      __realApi: realApi,
      signIn: (...args) => realApi.signIn(...args),
      signOut: (...args) => realApi.signOut(...args),
      refreshSession: (...args) => realApi.refreshSession(...args),
      getUser: (...args) => realApi.getUser(...args),
      ensureFreshSession: (...args) => realApi.ensureFreshSession(...args),
      restRequest: localRest,
      rawRestRequest: localRest,
      selectAll: async (table, query = {}) => (await localRest(table, { query })).data || [],
      insert: async () => { throw demoError(); },
      update: async () => { throw demoError(); },
      delete: async () => { throw demoError(); },
      upsert: async () => { throw demoError(); },
      updateBy: async () => { throw demoError(); },
      rpc: async (name, body) => (await localRest(`rpc/${name}`, { method: 'POST', body })).data,
      uploadLogo: async () => { throw demoError(); },
      removeLogos: async () => { throw demoError(); },
      createSignedUrl: (...args) => realApi.createSignedUrl(...args)
    };
  }

  window.ACMS_DEMO_MODE = Object.freeze({
    DEMO_USER_ID,
    buildDataset,
    createReadOnlyApi,
    queryRows
  });
})();