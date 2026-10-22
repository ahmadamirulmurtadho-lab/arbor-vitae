(() => {
  "use strict";

  const SAFE_LOCAL_ERROR_PATTERNS = [
    /^(?:Pilih|Isi|Masukkan|Tambahkan|Tanggal|Jumlah|Nilai|Nama|Awal periode|Akhir periode|Rentang periode|Treasury|Kategori|Saldo awal|Ukuran logo|Logo harus|Kolom pemilihan|Saat ini ACMS|Koneksi aplikasi belum siap)[^<>{}\[\]]{0,220}$/i
  ];

  function createErrorReference() {
    const bytes = new Uint8Array(6);
    if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
    else for (let index = 0; index < bytes.length; index += 1) bytes[index] = Math.floor(Math.random() * 256);
    return `ERR-${[...bytes].map((value) => value.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
  }

  function errorStatus(error) {
    const candidates = [error?.status, error?.statusCode, error?.response?.status];
    const status = candidates.map(Number).find((value) => Number.isInteger(value) && value >= 100 && value <= 599);
    return status || null;
  }

  function classifyError(error, operation = "general") {
    const status = errorStatus(error);
    const name = typeof error?.name === "string" ? error.name : "";
    const code = typeof error?.code === "string" ? error.code.toUpperCase() : "";
    if (status === 401 || /AUTH|TOKEN|SESSION|JWT/.test(code)) return "authentication";
    if (status === 403) return "forbidden";
    if (status === 409 || /CONFLICT|DUPLICATE|UNIQUE/.test(code)) return "conflict";
    if (status === 429) return "rate_limit";
    if (code === 'FINANCE_READ_UNAVAILABLE' || name === "AbortError" || status === 408 || status === 504) return "network";
    const message = typeof error?.message === "string" ? error.message : "";
    const fetchNetworkFailure = name === "TypeError"
      && /(?:failed to fetch|networkerror|network request failed|load failed|fetch failed)/i.test(message);
    if (!status && (/NETWORK|FETCH/.test(code) || fetchNetworkFailure)) return "network";
    if (/storage|asset|logo|background|stamp/i.test(operation)) return "storage";
    if (/print|report|laporan/i.test(operation)) return "report";
    return "unexpected";
  }

  function safeLocalErrorMessage(error) {
    if (errorStatus(error) || error?.code) return "";
    const message = typeof error?.message === "string" ? error.message.trim() : "";
    if (!message || /[\r\n]/.test(message)) return "";
    if (/^(?:\s*[\[{])|(?:[\]}]\s*)$/.test(message)) return "";
    if (/\b(?:constraint|schema|table|column|database|postgres|sql|rpc|jwt|token|authorization|bearer|supabase|storage|bucket|policy|payload|ciphertext|https?|url|path|query)\b/i.test(message)) return "";
    if (/(?:[?#&](?:access_token|refresh_token|token|code|state|signature|sig|expires|key)=)|(?:x-amz-|x-goog-|signature=)|https?:\/\//i.test(message)) return "";
    if (/\b(?:eyJ[A-Za-z0-9_-]{12,}|[A-Za-z0-9_-]{28,}\.[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}|[A-Fa-f0-9]{40,}|[A-Za-z0-9+/_=-]{48,})\b/.test(message)) return "";
    return SAFE_LOCAL_ERROR_PATTERNS.some((pattern) => pattern.test(message)) ? message : "";
  }

  function safeUserMessage(error, operation = "general", fallback = "") {
    const localMessage = safeLocalErrorMessage(error);
    if (localMessage) return localMessage;
    const category = classifyError(error, operation);
    const messages = {
      authentication: "Autentikasi gagal. Silakan masuk kembali.",
      network: "Koneksi bermasalah. Periksa jaringan lalu coba kembali.",
      forbidden: "Akses ditolak untuk operasi ini.",
      conflict: "Data telah berubah atau mengalami konflik. Muat ulang lalu coba kembali.",
      rate_limit: "Terlalu banyak permintaan. Coba kembali beberapa saat lagi.",
      storage: "Penyimpanan aset gagal. Periksa file lalu coba kembali.",
      report: "Proses laporan gagal. Coba kembali.",
      unexpected: fallback || "Terjadi kesalahan tidak terduga."
    };
    return messages[category];
  }

  function reportError(operation, error, fallback = "") {
    const referenceId = createErrorReference();
    const diagnostic = Object.freeze({
      referenceId,
      operation: String(operation || "general").slice(0, 64),
      category: classifyError(error, operation),
      status: errorStatus(error),
      code: /^[A-Z0-9_]{1,64}$/.test(String(error?.code||'')) ? error.code : null,
      timestamp: new Date().toISOString()
    });
    console.error("[ACMS]", diagnostic);
    return { ...diagnostic, message: safeUserMessage(error, operation, fallback) };
  }

  function formatErrorReport(report) {
    return `${report.message} Referensi: ${report.referenceId}`;
  }

  function safeErrorText(operation, error, fallback = "") {
    return formatErrorReport(reportError(operation, error, fallback));
  }


  const VERSION = "1.5.10";
  const COLORS = ["blue", "cyan", "green", "amber", "rose", "violet"];
  const COLOR_LABELS = { blue: "Biru", cyan: "Sian", green: "Hijau", amber: "Amber", rose: "Mawar", violet: "Ungu" };
  const DEFAULT_CHARACTERS = [
    ["Produktif", "green", 10],
    ["Kebutuhan Rutin", "blue", 20],
    ["Konsumtif", "amber", 30],
    ["Impulsif", "rose", 40],
    ["Darurat", "violet", 50]
  ];

  const state = {
    userId: null,
    available: null,
    loading: false,
    migrationMessage: "",
    characters: [],
    planningStatuses: [],
    categoryClassifications: [],
    transactionClassifications: [],
    debtSummary: null,
    reopenCheck: null,
    investmentEditingId: null,
    investmentBase: 0,
    orderSaving: false
  };
  let generation = 0, periodFlight = null;
  let lastReadFailure=null;
  const readStage=async(stage,operation)=>{
    try{return await operation();}catch(error){error.financeStage=stage;throw error;}
  };
  const financeActive = () => { const view = document.getElementById('appView'); return Boolean(view && !view.hidden && !view.classList.contains('hidden')); };
  const activeOwner = () => financeActive() && state.userId === currentUser()?.id;

  const el = (id) => document.getElementById(id);
  const bridge = () => window.ACMS_APP_BRIDGE;
  const currentUser = () => bridge()?.getCurrentUser?.() || null;
  const snapshot = () => bridge()?.getSnapshot?.() || { accounts: [], categories: [], transactions: [], period: null };
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>'"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#039;", '"': "&quot;" }[char]));
  const num = (value) => Number(value ?? 0) || 0;
  const money = (value) => bridge()?.formatMoney?.(value) || new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(num(value));
  const uid = () => globalThis.crypto?.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

  function notify(message, type = "success", duration = 4200) {
    bridge()?.notify?.(message, type, duration);
  }

  function setButtonBusy(button, busy, label = "Memproses…") {
    if (!button) return;
    if (busy) {
      button.dataset.previousText = button.textContent;
      button.textContent = label;
      button.disabled = true;
    } else {
      button.textContent = button.dataset.previousText || button.textContent;
      button.disabled = false;
    }
  }

  async function rest(path, options = {}) {
    const api = bridge();
    if (!api?.restRequest) throw new Error("Koneksi aplikasi belum siap.");
    const account=currentUser()?.id;
    const result = await api.restRequest(path, options);
    if(currentUser()?.id!==account)throw Object.assign(new Error('Akun berubah saat Finance dimuat.'),{code:'ACCOUNT_CHANGED'});
    return result?.data;
  }

  async function selectRows(table, query = {}) {
    if(bridge()?.selectAllMany)return (await bridge().selectAllMany([{table,query}]))[0];
    const data = await rest(table, { query });
    return Array.isArray(data) ? data : [];
  }
  async function selectRowsMany(queries){const account=currentUser()?.id,result=await (bridge()?.selectAllMany?bridge().selectAllMany(queries):Promise.all(queries.map(item=>selectRows(item.table,item.query))));if(currentUser()?.id!==account)throw Object.assign(new Error('Akun berubah saat Finance dimuat.'),{code:'ACCOUNT_CHANGED'});return result;}

  async function insertRows(table, rows, { upsert = false, conflict = "" } = {}) {
    const query = upsert && conflict ? { on_conflict: conflict } : {};
    const headers = { Prefer: `${upsert ? "resolution=merge-duplicates," : ""}return=representation` };
    const data = await rest(table, { method: "POST", query, body: rows, headers });
    return Array.isArray(data) ? data : [];
  }

  async function patchRows(table, query, patch) {
    const data = await rest(table, { method: "PATCH", query, body: patch, headers: { Prefer: "return=representation" } });
    return Array.isArray(data) ? data : [];
  }

  async function deleteRows(table, query) {
    await rest(table, { method: "DELETE", query, headers: { Prefer: "return=minimal" } });
  }

  function migrationMissing(error) {
    const text = `${error?.message || ""} ${JSON.stringify(error?.details || {})}`.toLowerCase();
    return error?.status === 404
      || text.includes("pgrst202")
      || text.includes("pgrst205")
      || text.includes("42p01")
      || text.includes("schema cache")
      || text.includes("acms_planning_statuses");
  }

  function showMigrationNotice(message = "") {
    const node = el("v13MigrationNotice");
    if (!node) return;
    node.textContent = message;
    node.classList.toggle("hidden", !message);
  }

  function clearState() {
    lastReadFailure=null;
    generation++; periodFlight = null;
    state.userId = null;
    state.available = null;
    state.loading = false;
    state.migrationMessage = "";
    state.characters = [];
    state.planningStatuses = [];
    state.categoryClassifications = [];
    state.transactionClassifications = [];
    state.debtSummary = null;
    state.reopenCheck = null;
    state.investmentEditingId = null;
    state.investmentBase = 0;
    state.orderSaving = false;
    showMigrationNotice("");
    ["planningStatusNotice", "debtSummaryCard", "spendingCharacterSettingsList", "planningStatusSettingsList", "transactionClassificationPreview"].forEach((id) => el(id)?.replaceChildren());
    closeInvestmentModal();
    closeDebtModal();
  }

  async function ensureTaxonomyDefaults(userId) {
    const statuses = await selectRows("acms_planning_statuses", {
      select: "id,user_id,system_key,label,color,sort_order,active,created_at,updated_at",
      order: "sort_order.asc,created_at.asc"
    });
    if (!statuses.some((item) => item.system_key === "ideal")) {
      await insertRows("acms_planning_statuses", [{
        id: uid(), user_id: userId, system_key: "ideal", label: "Ideal",
        color: "green", sort_order: 10, active: true
      }], { upsert: true, conflict: "user_id,system_key" });
    }
    if (!statuses.some((item) => String(item.label || "").toLowerCase() === "tidak ideal")) {
      await insertRows("acms_planning_statuses", [{
        id: uid(), user_id: userId, system_key: null, label: "Tidak ideal",
        color: "rose", sort_order: 20, active: true
      }], { upsert: true, conflict: "user_id,label" });
    }

    const characters = await selectRows("acms_spending_characters", {
      select: "id,label", order: "sort_order.asc,created_at.asc"
    });
    const existing = new Set(characters.map((item) => String(item.label || "").toLowerCase()));
    const missing = DEFAULT_CHARACTERS.filter(([label]) => !existing.has(label.toLowerCase()));
    if (missing.length) {
      await insertRows("acms_spending_characters", missing.map(([label, color, sortOrder]) => ({
        id: uid(), user_id: userId, label, color, sort_order: sortOrder, active: true
      })), { upsert: true, conflict: "user_id,label" });
    }
  }

  async function ensureStarterCategoryMappings() {
    const snap = snapshot();
    const categories = snap.categories || [];
    if (!categories.length) return;
    const ideal = state.planningStatuses.find((item) => item.system_key === "ideal");
    const notIdeal = state.planningStatuses.find((item) => String(item.label || "").toLowerCase() === "tidak ideal");
    const characterByLabel = (label) => state.characters.find((item) => String(item.label || "").toLowerCase() === label.toLowerCase());
    const plans = [
      ["Kebutuhan Sehari-hari", "Konsumtif", ideal],
      ["Pendidikan & Pengembangan", "Produktif", ideal],
      ["Keinginan Spontan", "Impulsif", notIdeal]
    ];
    const rows = [];
    for (const [categoryName, characterLabel, planning] of plans) {
      const category = categories.find((item) => item.name === categoryName);
      const character = characterByLabel(characterLabel);
      if (!category || !character || !planning) continue;
      if (state.categoryClassifications.some((item) => item.category_id === category.id)) continue;
      rows.push({
        category_id: category.id,
        user_id: state.userId,
        spending_character_id: character.id,
        planning_status_id: planning.id
      });
    }
    if (!rows.length) return;
    const saved = await insertRows("acms_category_classifications", rows, { upsert: true, conflict: "category_id" });
    state.categoryClassifications = [
      ...state.categoryClassifications.filter((item) => !saved.some((row) => row.category_id === item.category_id)),
      ...saved
    ];
  }

  async function loadTaxonomies() {
    const [characters, statuses, categoryClassifications] = await selectRowsMany([
      {table:"acms_spending_characters",query:{
        select: "id,user_id,label,color,sort_order,active,created_at,updated_at",
        order: "sort_order.asc,created_at.asc"
      }},
      {table:"acms_planning_statuses",query:{
        select: "id,user_id,system_key,label,color,sort_order,active,created_at,updated_at",
        order: "sort_order.asc,created_at.asc"
      }},
      {table:"acms_category_classifications",query:{
        select: "category_id,user_id,spending_character_id,planning_status_id,created_at,updated_at"
      }}
    ]);
    state.characters = characters;
    state.planningStatuses = statuses;
    state.categoryClassifications = categoryClassifications;
  }

  function periodTransactions() {
    const snap = snapshot();
    const period = snap.period;
    if (!period) return [];
    return (snap.transactions || []).filter((tx) => tx.transaction_date >= period.start && tx.transaction_date <= period.end);
  }

  async function loadPeriodData() {
    if (!state.available || !activeOwner()) return;
    const account = state.userId, serial = generation;
    const period = snapshot().period;
    if (!period) return;
    const ids = periodTransactions().map((tx) => tx.id).filter(Boolean);
    const classificationQuery = {
      select: "transaction_id,user_id,source_category_id,spending_character_id,planning_status_id,created_at,updated_at"
    };
    // Keep each IN filter within the server's limit and read every result page.
    const classificationQueries=[];
    for(let offset=0;offset<Math.max(1,ids.length);offset+=100)classificationQueries.push({table:"acms_transaction_classifications",query:{...classificationQuery,transaction_id:ids.length?`in.(${ids.slice(offset,offset+100).join(",")})`:"eq.00000000-0000-0000-0000-000000000000"}});
    const loadClassifications=async()=>{const rows=[];for(let offset=0;offset<classificationQueries.length;offset+=8)rows.push(...(await selectRowsMany(classificationQueries.slice(offset,offset+8))).flat());return rows;};

    const [classifications, debtRows, reopenResult] = await Promise.all([
      readStage('transaction_classifications',loadClassifications),
      readStage('period_debt_summary',()=>selectRows("acms_period_debt_summary", {
        select: "id,user_id,period_start,outstanding_amount,note,receivable_amount,receivable_note,created_at,updated_at",
        period_start: `eq.${period.start}`,
        limit: "1"
      })),
      rest("rpc/acms_check_reopen_period_v1_4", {
        method: "POST",
        body: { p_period_start: period.start }
      }).catch((error) => {
        const report = reportError("period.reopen.check", error, "Pemeriksaan buka kembali periode belum tersedia.");
        return { can_reopen: false, reason: formatErrorReport(report) };
      })
    ]);
    if (serial !== generation || !activeOwner() || state.userId !== account || snapshot().period?.start !== period.start || snapshot().period?.end !== period.end) return;
    state.transactionClassifications = classifications;
    state.debtSummary = debtRows[0] || null;
    state.reopenCheck = reopenResult && typeof reopenResult === "object" ? reopenResult : null;
  }

  async function initialize({ force = false } = {}) {
    const user = currentUser();
    if (!user) {
      clearState();
      return;
    }
    if (!financeActive()) return;
    if(state.userId&&state.userId!==user.id)clearState();
    if (state.loading) return state.loading;
    if (!force && state.userId === user.id && state.available === true) {
      await refreshForCurrentPeriod();
      return;
    }

    let finishLoading;
    const serial = generation;
    const valid = () => serial === generation && financeActive() && currentUser()?.id === user.id;
    state.loading = new Promise(resolve=>{finishLoading=resolve;});
    state.userId = user.id;
    try {
      await ensureTaxonomyDefaults(user.id);
      if (!valid()) return;
      await loadTaxonomies();
      if (!valid()) return;
      await ensureStarterCategoryMappings();
      if (!valid()) return;
      state.available = true;
      state.migrationMessage = "";
      showMigrationNotice("");
      await loadPeriodData();
      if (!valid()) return;
      renderOwnedUi();
      bridge()?.renderCurrentTab?.();
    } catch (error) {
      if (!valid()) return;
      const report = reportError("classification.initialize", error, "Fitur v1.3 gagal dimuat.");
      if (migrationMissing(error)) {
        state.available = false;
        state.migrationMessage = "Fitur v1.3 belum aktif. Jalankan upgrade_v1.2_to_v1.3.sql pada Supabase, lalu muat ulang.";
        showMigrationNotice(state.migrationMessage);
        renderOwnedUi();
      } else {
        state.available = false;
        state.migrationMessage = formatErrorReport(report);
        showMigrationNotice(state.migrationMessage);
      }
    } finally {
      if (serial === generation) state.loading = false;
      finishLoading();
    }
  }

  async function refreshForCurrentPeriod() {
    if (!state.available || !activeOwner()) return;
    const serial = generation, account = state.userId, period = snapshot().period?.start;
    if (periodFlight?.serial === serial && periodFlight.account === account && periodFlight.period === period) return periodFlight.promise;
    const flight = {serial, account, period};
    const valid = () => serial === generation && activeOwner() && state.userId === account && snapshot().period?.start === period;
    flight.promise = (async () => { try {
      await loadPeriodData();
      if (!valid()) return;
      renderOwnedUi();
      bridge()?.renderCurrentTab?.();
    } catch (error) {
      if (!valid()) return;
      const report = reportError("classification.period.load", error, "Data tambahan v1.3 gagal dimuat.");
      lastReadFailure=Object.freeze({...report,stage:['transaction_classifications','period_debt_summary'].includes(error.financeStage)?error.financeStage:'period'});
      window.dispatchEvent(new CustomEvent('acms:finance-read-failure',{detail:lastReadFailure}));
      const component=lastReadFailure.stage==='period_debt_summary'?'Ringkasan utang/piutang':'Klasifikasi transaksi';
      const cause=report.code||(report.status?'HTTP_'+report.status:'UNKNOWN');
      notify(`${formatErrorReport(report)} Bagian: ${component}. Kode: ${cause}.`, "error", 9000);
    } finally { if (periodFlight === flight) periodFlight = null; } })();
    periodFlight = flight;
    return flight.promise;
  }

  const characterById = (id) => state.characters.find((item) => item.id === id) || null;
  const planningById = (id) => state.planningStatuses.find((item) => item.id === id) || null;
  const categoryClassification = (categoryId) => state.categoryClassifications.find((item) => item.category_id === categoryId) || null;
  const transactionClassification = (transactionId) => state.transactionClassifications.find((item) => item.transaction_id === transactionId) || null;
  const corePlanningStatus = () => state.planningStatuses.find((item) => item.system_key === "ideal") || null;

  function taxonomyBadge(item, fallback) {
    if (!item) return `<span class="taxonomy-badge" data-color="blue">${escapeHtml(fallback)}</span>`;
    return `<span class="taxonomy-badge ${item.active === false ? "archived" : ""}" data-color="${escapeHtml(item.color || "blue")}">${escapeHtml(item.label)}</span>`;
  }

  function classificationForTransaction(tx) {
    const row = transactionClassification(tx?.id);
    return {
      row,
      character: characterById(row?.spending_character_id),
      planning: planningById(row?.planning_status_id)
    };
  }

  function classificationHtml(tx) {
    if (tx?.transaction_type !== "expense") return `<span class="muted">—</span>`;
    const classification = classificationForTransaction(tx);
    if (!classification.row) return taxonomyBadge(null, "Belum diklasifikasikan");
    return `<div class="classification-badges">${taxonomyBadge(classification.character, "Tanpa karakter")}${taxonomyBadge(classification.planning, "Tanpa status")}</div>`;
  }

  function classificationText(tx) {
    const classification = classificationForTransaction(tx);
    if (!classification.row) return "Belum diklasifikasikan";
    return [classification.character?.label, classification.planning?.label].filter(Boolean).join(" ");
  }

  function classificationCsvFields(tx) {
    if (tx?.transaction_type !== "expense") {
      return { character: "", planning: "" };
    }
    const classification = classificationForTransaction(tx);
    if (!classification.row) {
      return { character: "Belum diklasifikasikan", planning: "Belum diklasifikasikan" };
    }
    return {
      character: classification.character?.label || "",
      planning: classification.planning?.label || ""
    };
  }

  function planningEvaluation(transactions = []) {
    const core = corePlanningStatus();
    const relevant = transactions.filter((tx) => tx.transaction_type === "expense");
    const nonIdeal = [];
    const unclassified = [];
    for (const tx of relevant) {
      const row = transactionClassification(tx.id);
      const planning = planningById(row?.planning_status_id);
      if (!row || !planning) {
        unclassified.push(tx);
      } else if (planning.system_key !== "ideal") {
        nonIdeal.push(tx);
      }
    }
    return {
      coreLabel: core?.label || "Ideal",
      nonIdeal,
      unclassified,
      total: nonIdeal.reduce((sum, tx) => sum + num(tx.amount), 0)
    };
  }

  function investmentGrowth(summary) {
    const nominal = num(summary?.valuation);
    const investmentMetrics = (summary?.metrics || []).filter((item) => item.account?.kind === "investment");
    let percent = null;
    if (investmentMetrics.length === 1) {
      const metric = investmentMetrics[0];
      if (
        num(metric.transferIn) === 0
        && num(metric.transferOut) === 0
        && num(metric.externalIn) === 0
        && num(metric.externalOut) === 0
        && num(metric.opening) > 0
      ) {
        percent = nominal / num(metric.opening) * 100;
      }
    }
    return { nominal, percent };
  }

  function debtPosition(summary) {
    const transactions = summary?.transactions || periodTransactions();
    const openingDebt = num(state.debtSummary?.outstanding_amount);
    const openingReceivable = num(state.debtSummary?.receivable_amount);
    let debtIncrease = 0;
    let debtPayment = 0;
    let loanGiven = 0;
    let receivablePayment = 0;
    for (const tx of transactions) {
      const amount = num(tx?.amount);
      if (tx?.transaction_type === "debt_increase") debtIncrease += amount;
      else if (tx?.transaction_type === "debt_payment") debtPayment += amount;
      else if (tx?.transaction_type === "loan_given") loanGiven += amount;
      else if (tx?.transaction_type === "receivable_payment") receivablePayment += amount;
    }
    const closingDebt = openingDebt + debtIncrease - debtPayment;
    const closingReceivable = openingReceivable + loanGiven - receivablePayment;
    return {
      openingDebt,
      openingReceivable,
      debtIncrease,
      debtPayment,
      loanGiven,
      receivablePayment,
      closingDebt,
      closingReceivable,
      debtMovement: debtIncrease - debtPayment,
      receivableMovement: loanGiven - receivablePayment
    };
  }

  function reportContext(summary) {
    return {
      growth: investmentGrowth(summary),
      debt: state.debtSummary,
      debtPosition: debtPosition(summary),
      evaluation: planningEvaluation(summary?.transactions || [])
    };
  }

  function renderPlanningNotice(options = {}) {
    const target = el("planningStatusNotice");
    if (!target) return;
    if (!state.available) {
      target.replaceChildren();
      return;
    }
    const compact = options.compact !== false;
    const evaluation = planningEvaluation(periodTransactions());
    if (!evaluation.nonIdeal.length && !evaluation.unclassified.length) {
      target.innerHTML = compact ? "" : `<div class="notice"><strong>Perencanaan Dana Terklasifikasi</strong><p>Tidak ada transaksi berstatus selain ${escapeHtml(evaluation.coreLabel)} pada periode ini.</p></div>`;
      return;
    }
    const parts = [];
    if (evaluation.nonIdeal.length) parts.push(`${evaluation.nonIdeal.length} transaksi berstatus selain ${escapeHtml(evaluation.coreLabel)} dengan total ${money(evaluation.total)}`);
    if (evaluation.unclassified.length) parts.push(`${evaluation.unclassified.length} transaksi belum diklasifikasikan`);
    const noticeSignature = parts.join(" dan ");
    const dismissKey = `acms:notice:planning:${noticeSignature}`;
    try {
      if (sessionStorage.getItem(dismissKey) === "1") { target.replaceChildren(); return; }
    } catch {}
    target.innerHTML = `<div class="notice warning planning-warning dashboard-dismissible-notice"><button class="dashboard-notice-dismiss" type="button" aria-label="Sembunyikan pengingat" title="Sembunyikan pengingat">×</button><div><strong>Evaluasi Penggunaan Dana</strong><p>Terdapat ${parts.join(" dan ")} pada periode ini.</p></div><button class="button" data-open-tab-v13="report" type="button">Lihat laporan</button></div>`;
    target.querySelector(".dashboard-notice-dismiss")?.addEventListener("click", () => {
      try { sessionStorage.setItem(dismissKey, "1"); } catch {}
      target.replaceChildren();
    });
  }

  function renderDebtCard(options = {}) {
    const target = el("debtSummaryCard");
    if (!target) return;
    if (!state.available) {
      target.replaceChildren();
      return;
    }
    const compact = options.compact !== false;
    const debt = state.debtSummary;
    const position = debtPosition();
    const actionLabel = debt ? "Edit saldo awal" : "Atur saldo awal";
    const notes = [
      debt?.note ? `<p><strong>Catatan utang:</strong> ${escapeHtml(debt.note)}</p>` : "",
      debt?.receivable_note ? `<p><strong>Catatan piutang:</strong> ${escapeHtml(debt.receivable_note)}</p>` : ""
    ].join("");
    const warnings = [
      position.closingDebt < 0 ? `<p ><strong>Peringatan:</strong> Pembayaran utang melebihi saldo awal dan penerimaan utang.</p>` : "",
      position.closingReceivable < 0 ? `<p ><strong>Peringatan:</strong> Penerimaan pembayaran piutang melebihi saldo awal dan pemberian pinjaman.</p>` : ""
    ].join("");
    target.innerHTML = `<div class="debt-summary-card ${compact ? "debt-summary-compact" : ""}" aria-label="Saldo Utang otomatis ${money(position.closingDebt)} dan Saldo Piutang otomatis ${money(position.closingReceivable)}"><div class="debt-summary-head"><div><span>Posisi Utang-Piutang Otomatis</span><strong>Utang ${money(position.closingDebt)} • Piutang ${money(position.closingReceivable)}</strong></div><button aria-label="${actionLabel} Utang dan Piutang" class="button" data-v13-action="edit-debt" type="button">${actionLabel}</button></div><p data-interface-note>Utang: ${money(position.openingDebt)} + ${money(position.debtIncrease)} − ${money(position.debtPayment)}. Piutang: ${money(position.openingReceivable)} + ${money(position.loanGiven)} − ${money(position.receivablePayment)}.</p>${warnings}${notes}</div>`;
  }

  function colorOptions(selected = "blue") {
    return COLORS.map((color) => `<option value="${color}" ${color === selected ? "selected" : ""}>${COLOR_LABELS[color]}</option>`).join("");
  }

  function characterOptions(selected = "", includeBlank = true) {
    const rows = state.characters.filter((item) => item.active !== false || item.id === selected);
    return `${includeBlank ? `<option value="">Tanpa karakter</option>` : ""}${rows.map((item) => `<option value="${item.id}" ${item.id === selected ? "selected" : ""}>${escapeHtml(item.label)}${item.active === false ? " (arsip)" : ""}</option>`).join("")}`;
  }

  function planningOptions(selected = "", includeBlank = true) {
    const rows = state.planningStatuses.filter((item) => item.active !== false || item.id === selected);
    return `${includeBlank ? `<option value="">Belum ditetapkan</option>` : ""}${rows.map((item) => `<option value="${item.id}" ${item.id === selected ? "selected" : ""}>${escapeHtml(item.label)}${item.active === false ? " (arsip)" : ""}</option>`).join("")}`;
  }

  function categoryControlsHtml(categoryId) {
    if (!state.available) return `<span class="muted">Migrasi v1.3 diperlukan</span><span></span>`;
    const classification = categoryClassification(categoryId);
    return `<select aria-label="Karakter Pengeluaran" data-field="spending_character_id">${characterOptions(classification?.spending_character_id || "")}</select><select aria-label="Status Perencanaan" data-field="planning_status_id">${planningOptions(classification?.planning_status_id || "")}</select>`;
  }

  function taxonomyOrderControls(kind, item, index, total) {
    const noun = kind === "character" ? "Karakter Pengeluaran" : "Status Perencanaan";
    const label = escapeHtml(item.label);
    return `<div class="taxonomy-order-actions" role="group" aria-label="Atur urutan ${noun} ${label}"><button aria-label="Naikkan ${label}" class="button taxonomy-order-button" data-id="${item.id}" data-order-control="" data-v13-action="move-${kind}-up" ${index === 0 ? "disabled" : ""} type="button">↑ Naik</button><button aria-label="Turunkan ${label}" class="button taxonomy-order-button" data-id="${item.id}" data-order-control="" data-v13-action="move-${kind}-down" ${index === total - 1 ? "disabled" : ""} type="button">↓ Turun</button></div>`;
  }

  function renderTaxonomySettings() {
    const charactersTarget = el("spendingCharacterSettingsList");
    const statusesTarget = el("planningStatusSettingsList");
    if (!charactersTarget || !statusesTarget) return;
    if (!state.available) {
      const message = `<div class="settings-empty">Jalankan migrasi v1.3 untuk mengaktifkan personalisasi klasifikasi.</div>`;
      charactersTarget.innerHTML = message;
      statusesTarget.innerHTML = message;
      return;
    }

    charactersTarget.innerHTML = state.characters.length ? state.characters.map((item, index) => `<div class="settings-row taxonomy-row" data-character-row="${item.id}"><input aria-label="Nama Karakter Pengeluaran ${escapeHtml(item.label)}" data-field="label" maxlength="60" value="${escapeHtml(item.label)}"/><select aria-label="Warna Karakter Pengeluaran ${escapeHtml(item.label)}" data-field="color">${colorOptions(item.color)}</select>${taxonomyOrderControls("character", item, index, state.characters.length)}<div class="settings-actions"><button class="button primary" data-v13-action="save-character" data-id="${item.id}" type="button">Simpan</button><button class="button" data-v13-action="toggle-character" data-id="${item.id}" type="button">${item.active === false ? "Aktifkan" : "Arsipkan"}</button><button class="button danger" data-v13-action="delete-character" data-id="${item.id}" type="button">Hapus</button></div></div>`).join("") : `<div class="settings-empty">Belum ada Karakter Pengeluaran.</div>`;

    statusesTarget.innerHTML = state.planningStatuses.length ? state.planningStatuses.map((item, index) => `<div class="settings-row taxonomy-row" data-planning-row="${item.id}"><input aria-label="Nama Status Perencanaan ${escapeHtml(item.label)}" data-field="label" maxlength="60" value="${escapeHtml(item.label)}"/><select aria-label="Warna Status Perencanaan ${escapeHtml(item.label)}" data-field="color">${colorOptions(item.color)}</select>${taxonomyOrderControls("planning", item, index, state.planningStatuses.length)}<div class="settings-actions"><button class="button primary" data-v13-action="save-planning" data-id="${item.id}" type="button">Simpan</button>${item.system_key === "ideal" ? `<span class="protected-note">Status inti</span>` : `<button class="button" data-v13-action="toggle-planning" data-id="${item.id}" type="button">${item.active === false ? "Aktifkan" : "Arsipkan"}</button><button class="button danger" data-v13-action="delete-planning" data-id="${item.id}" type="button">Hapus</button>`}</div></div>`).join("") : `<div class="settings-empty">Belum ada Status Perencanaan.</div>`;
  }

  function enhanceCategorySettings() {
    if (!state.available) return;
    const newCharacter = el("newCategoryCharacter");
    const newPlanning = el("newCategoryPlanningStatus");
    if (newCharacter) newCharacter.innerHTML = characterOptions("");
    if (newPlanning) newPlanning.innerHTML = planningOptions(corePlanningStatus()?.id || "");

    document.querySelectorAll("[data-category-row]").forEach((row) => {
      const categoryId = row.dataset.categoryRow;
      const classification = categoryClassification(categoryId);
      const characterSelect = row.querySelector('[data-field="spending_character_id"]');
      const planningSelect = row.querySelector('[data-field="planning_status_id"]');
      if (characterSelect) characterSelect.innerHTML = characterOptions(classification?.spending_character_id || "");
      if (planningSelect) planningSelect.innerHTML = planningOptions(classification?.planning_status_id || "");
    });
  }

  function renderTransactionPreview() {
    const target = el("transactionClassificationPreview");
    if (!target) return;
    const type = el("transactionType")?.value;
    if (type !== "expense") {
      target.innerHTML = `<p>Karakter pengeluaran dan status perencanaan hanya digunakan untuk transfer keluar.</p>`;
      return;
    }
    const categoryId = el("transactionCategory")?.value || "";
    const mapping = categoryClassification(categoryId);
    if (!categoryId) {
      target.innerHTML = `<div class="classification-badges">${taxonomyBadge(null, "Belum diklasifikasikan")}</div>`;
      return;
    }
    target.innerHTML = `<div class="classification-badges"><span class="classification-label">Klasifikasi kategori:</span>${taxonomyBadge(characterById(mapping?.spending_character_id), "Tanpa karakter")}${taxonomyBadge(planningById(mapping?.planning_status_id), "Belum ditetapkan")}</div>`;
  }

  function renderOwnedUi(tab = document.querySelector(".tab-button.active")?.dataset.tab || "dashboard") {
    if (tab === "dashboard") {
      renderPlanningNotice();
      renderDebtCard();
    } else if (tab === "settings") {
      renderTaxonomySettings();
      enhanceCategorySettings();
    } else if (tab === "transactions") {
      renderTransactionPreview();
    }
  }

  async function saveCategoryMapping(categoryId, characterId, planningStatusId) {
    if (!state.available || !state.userId) return;
    const existing = categoryClassification(categoryId);
    if (!characterId && !planningStatusId) {
      if (existing) {
        await deleteRows("acms_category_classifications", { category_id: `eq.${categoryId}` });
        state.categoryClassifications = state.categoryClassifications.filter((item) => item.category_id !== categoryId);
      }
      return;
    }
    const rows = await insertRows("acms_category_classifications", [{
      category_id: categoryId,
      user_id: state.userId,
      spending_character_id: characterId || null,
      planning_status_id: planningStatusId || null
    }], { upsert: true, conflict: "category_id" });
    const saved = rows[0];
    if (saved) state.categoryClassifications = [...state.categoryClassifications.filter((item) => item.category_id !== categoryId), saved];
  }

  async function saveCategoryMappingFromRow(categoryId, row) {
    await saveCategoryMapping(
      categoryId,
      row?.querySelector('[data-field="spending_character_id"]')?.value || "",
      row?.querySelector('[data-field="planning_status_id"]')?.value || ""
    );
  }

  async function saveNewCategoryMapping(categoryId) {
    await saveCategoryMapping(categoryId, el("newCategoryCharacter")?.value || "", el("newCategoryPlanningStatus")?.value || "");
  }

  async function saveTransactionClassification(tx) {
    if (!state.available || !tx?.id) return;
    const outgoing = tx.transaction_type === "expense";
    const mapping = outgoing ? categoryClassification(tx.category_id) : null;
    if (!mapping || (!mapping.spending_character_id && !mapping.planning_status_id)) {
      const existing = transactionClassification(tx.id);
      if (existing) {
        await deleteRows("acms_transaction_classifications", { transaction_id: `eq.${tx.id}` });
        state.transactionClassifications = state.transactionClassifications.filter((item) => item.transaction_id !== tx.id);
      }
      return;
    }
    const rows = await insertRows("acms_transaction_classifications", [{
      transaction_id: tx.id,
      user_id: state.userId,
      source_category_id: tx.category_id || null,
      spending_character_id: mapping.spending_character_id || null,
      planning_status_id: mapping.planning_status_id || null
    }], { upsert: true, conflict: "transaction_id" });
    const saved = rows[0];
    if (saved) state.transactionClassifications = [...state.transactionClassifications.filter((item) => item.transaction_id !== tx.id), saved];
  }

  async function referenced(table, column, id) {
    if (table === "acms_transactions" && ["from_account_id", "to_account_id", "category_id"].includes(column)) {
      const rows = await selectRows(table, { select: "*", order: "created_at.desc" });
      return rows.some((row) => row[column] === id);
    }
    if (table === "acms_transaction_classifications" && ["source_category_id", "spending_character_id", "planning_status_id"].includes(column)) {
      const rows = await selectRows(table, { select: "*" });
      return rows.some((row) => row[column] === id);
    }
    const rows = await selectRows(table, { select: column, [column]: `eq.${id}`, limit: "1" });
    return rows.length > 0;
  }

  async function moveTaxonomyItem(kind, id, direction) {
    if (state.orderSaving) return;
    const listKey = kind === "character" ? "characters" : "planningStatuses";
    const table = kind === "character" ? "acms_spending_characters" : "acms_planning_statuses";
    const original = state[listKey];
    const index = original.findIndex((item) => item.id === id);
    const targetIndex = index + direction;
    if (index < 0 || targetIndex < 0 || targetIndex >= original.length) return;

    const reordered = [...original];
    [reordered[index], reordered[targetIndex]] = [reordered[targetIndex], reordered[index]];
    const normalized = reordered.map((item, position) => ({ ...item, sort_order: (position + 1) * 10 }));
    const previousOrder = new Map(original.map((item) => [item.id, Math.trunc(num(item.sort_order))]));
    state.orderSaving = true;
    try {
      for (const item of normalized) {
        if (previousOrder.get(item.id) === item.sort_order) continue;
        const rows = await patchRows(table, { id: `eq.${item.id}` }, { sort_order: item.sort_order });
        if (!rows[0]) throw new Error("Urutan tidak berhasil disimpan.");
        Object.assign(item, rows[0]);
      }
      state[listKey] = normalized;
    } catch (error) {
      await loadTaxonomies();
      throw error;
    } finally {
      state.orderSaving = false;
    }
  }

  async function handleTaxonomyAction(button) {
    const action = button.dataset.v13Action;
    const id = button.dataset.id;
    setButtonBusy(button, true);
    try {
      if (action === "move-character-up" || action === "move-character-down") {
        await moveTaxonomyItem("character", id, action.endsWith("-up") ? -1 : 1);
      } else if (action === "move-planning-up" || action === "move-planning-down") {
        await moveTaxonomyItem("planning", id, action.endsWith("-up") ? -1 : 1);
      } else if (action === "save-character" || action === "toggle-character") {
        const item = characterById(id);
        const row = button.closest("[data-character-row]");
        const patch = action === "toggle-character"
          ? { active: item.active === false }
          : {
              label: row.querySelector('[data-field="label"]').value.trim(),
              color: row.querySelector('[data-field="color"]').value
            };
        if (patch.label === "") throw new Error("Nama Karakter Pengeluaran tidak boleh kosong.");
        const rows = await patchRows("acms_spending_characters", { id: `eq.${id}` }, patch);
        if (rows[0]) state.characters = state.characters.map((item) => item.id === id ? rows[0] : item);
      } else if (action === "delete-character") {
        if (await referenced("acms_category_classifications", "spending_character_id", id) || await referenced("acms_transaction_classifications", "spending_character_id", id)) {
          throw new Error("Karakter ini sudah dipakai. Arsipkan atau pindahkan referensinya terlebih dahulu.");
        }
        if (!confirm("Hapus karakter pengeluaran ini secara permanen?")) return;
        await deleteRows("acms_spending_characters", { id: `eq.${id}` });
        state.characters = state.characters.filter((item) => item.id !== id);
      } else if (action === "save-planning" || action === "toggle-planning") {
        const item = planningById(id);
        if (action === "toggle-planning" && item.system_key === "ideal") throw new Error("Status inti tidak dapat diarsipkan.");
        const row = button.closest("[data-planning-row]");
        const patch = action === "toggle-planning"
          ? { active: item.active === false }
          : {
              label: row.querySelector('[data-field="label"]').value.trim(),
              color: row.querySelector('[data-field="color"]').value
            };
        if (patch.label === "") throw new Error("Nama Status Perencanaan tidak boleh kosong.");
        const rows = await patchRows("acms_planning_statuses", { id: `eq.${id}` }, patch);
        if (rows[0]) state.planningStatuses = state.planningStatuses.map((status) => status.id === id ? rows[0] : status);
      } else if (action === "delete-planning") {
        const item = planningById(id);
        if (item?.system_key === "ideal") throw new Error("Status inti tidak dapat dihapus.");
        if (await referenced("acms_category_classifications", "planning_status_id", id) || await referenced("acms_transaction_classifications", "planning_status_id", id)) {
          throw new Error("Status ini sudah dipakai. Arsipkan atau pindahkan referensinya terlebih dahulu.");
        }
        if (!confirm("Hapus status perencanaan ini secara permanen?")) return;
        await deleteRows("acms_planning_statuses", { id: `eq.${id}` });
        state.planningStatuses = state.planningStatuses.filter((item) => item.id !== id);
      }
      renderOwnedUi();
      bridge()?.renderCurrentTab?.();
      notify("Pengaturan klasifikasi berhasil diperbarui.");
    } catch (error) {
      notify(safeErrorText("classification.operation", error, "Operasi klasifikasi gagal."), "error", 7000);
    } finally {
      setButtonBusy(button, false);
    }
  }

  async function addCharacter(event) {
    event.preventDefault();
    const button = event.submitter;
    const label = el("newSpendingCharacterLabel").value.trim();
    if (!label) return;
    setButtonBusy(button, true, "Menambah…");
    try {
      const rows = await insertRows("acms_spending_characters", [{
        id: uid(), user_id: state.userId, label,
        color: el("newSpendingCharacterColor").value,
        sort_order: (state.characters.length + 1) * 10,
        active: true
      }]);
      if (rows[0]) state.characters.push(rows[0]);
      event.target.reset();
      renderOwnedUi();
      notify("Karakter pengeluaran ditambahkan.");
    } catch (error) {
      notify(safeErrorText("classification.character.add", error, "Karakter gagal ditambahkan."), "error", 7000);
    } finally {
      setButtonBusy(button, false);
    }
  }

  async function addPlanningStatus(event) {
    event.preventDefault();
    const button = event.submitter;
    const label = el("newPlanningStatusLabel").value.trim();
    if (!label) return;
    setButtonBusy(button, true, "Menambah…");
    try {
      const rows = await insertRows("acms_planning_statuses", [{
        id: uid(), user_id: state.userId, system_key: null, label,
        color: el("newPlanningStatusColor").value,
        sort_order: (state.planningStatuses.length + 1) * 10,
        active: true
      }]);
      if (rows[0]) state.planningStatuses.push(rows[0]);
      event.target.reset();
      renderOwnedUi();
      notify("Status perencanaan ditambahkan.");
    } catch (error) {
      notify(safeErrorText("classification.status.add", error, "Status gagal ditambahkan."), "error", 7000);
    } finally {
      setButtonBusy(button, false);
    }
  }

  function investmentAccounts() {
    return (snapshot().accounts || []).filter((account) => account.kind === "investment" && account.active !== false);
  }

  function investmentAccountOptions(selected = "") {
    return investmentAccounts().map((account) => `<option value="${account.id}" ${account.id === selected ? "selected" : ""}>${escapeHtml(account.name)}</option>`).join("");
  }

  function selectedValuationMode() {
    return document.querySelector('input[name="investmentValuationMode"]:checked')?.value || "current";
  }

  function calculateValuation() {
    const mode = selectedValuationMode();
    const base = state.investmentBase;
    let current = 0;
    let delta = 0;
    let error = "";
    if (mode === "current") {
      const raw = el("investmentCurrentValue")?.value;
      if (raw === "") error = "Masukkan nilai investasi saat ini.";
      current = num(raw);
      delta = current - base;
      if (current < 0) error = "Nilai investasi tidak boleh negatif.";
    } else {
      const percent = num(el("investmentPercentValue")?.value);
      const direction = num(el("investmentPercentDirection")?.value || 1);
      if (base <= 0) error = "Mode persentase memerlukan nilai dasar lebih dari nol.";
      else if (percent <= 0) error = "Masukkan persentase lebih dari nol.";
      else {
        delta = base * (percent / 100) * direction;
        current = base + delta;
        if (current < 0) error = "Penurunan tersebut menghasilkan nilai negatif.";
      }
    }
    if (!error && Math.abs(delta) < 0.5) error = "Tidak ada perubahan nilai yang perlu disimpan.";
    return {
      valid: !error,
      error,
      current: Math.round(current),
      delta: Math.round(delta),
      direction: delta >= 0 ? 1 : -1,
      percent: base > 0 ? delta / base * 100 : null
    };
  }

  function refreshValuationBase() {
    const accountId = el("investmentAccount")?.value;
    const date = el("investmentValuationDate")?.value;
    state.investmentBase = bridge()?.investmentValueBefore?.(accountId, date, state.investmentEditingId) ?? 0;
    if (el("investmentBaseValue")) el("investmentBaseValue").textContent = money(state.investmentBase);
    if (el("investmentBaseHelp")) el("investmentBaseHelp").textContent = date ? `Nilai sebelum laporan tanggal ${date}.` : "Pilih tanggal laporan.";
    renderValuationPreview();
  }

  function renderValuationMode() {
    const percentMode = selectedValuationMode() === "percent";
    el("investmentCurrentValueGroup")?.classList.toggle("hidden", percentMode);
    el("investmentPercentGroup")?.classList.toggle("hidden", !percentMode);
    renderValuationPreview();
  }

  function renderValuationPreview() {
    const target = el("investmentValuationPreview");
    const saveButton = el("saveInvestmentValuationButton");
    if (!target) return;
    const result = calculateValuation();
    target.classList.toggle("error", !result.valid);
    if (!result.valid) {
      target.innerHTML = `<strong>Belum Dapat Disimpan</strong><span>${escapeHtml(result.error)}</span>`;
      if (saveButton) saveButton.disabled = true;
      return;
    }
    const sign = result.delta >= 0 ? "+" : "−";
    const percent = result.percent === null ? "Persentase belum dapat dihitung" : `${sign}${Math.abs(result.percent).toFixed(2)}%`;
    target.innerHTML = `<strong>Nilai baru ${money(result.current)}</strong><span>Perubahan ${sign}${money(Math.abs(result.delta))} (${percent})</span>`;
    if (saveButton) saveButton.disabled = false;
  }

  function openInvestmentModal(tx = null) {
    const accounts = investmentAccounts();
    if (!accounts.length) {
      notify("Tambahkan treasury berjenis Investasi terlebih dahulu.", "warning", 6000);
      return;
    }
    const period = snapshot().period;
    state.investmentEditingId = tx?.id || null;
    el("investmentValuationTitle").textContent = tx ? "Edit nilai investasi" : "Laporkan nilai investasi";
    el("investmentValuationId").value = tx?.id || "";
    el("investmentAccount").innerHTML = investmentAccountOptions(tx?.to_account_id || accounts[0].id);
    el("investmentAccount").value = tx?.to_account_id || accounts[0].id;
    el("investmentValuationDate").value = tx?.transaction_date || window.ACMS_APP_BRIDGE?.getNetworkDateISO?.() || new Date().toISOString().slice(0, 10);
    document.querySelectorAll('input[name="investmentValuationMode"]').forEach((radio) => { radio.checked = radio.value === "current"; });
    el("investmentPercentValue").value = "";
    el("investmentPercentDirection").value = "1";
    refreshValuationBase();
    el("investmentCurrentValue").value = tx ? String(Math.round(state.investmentBase + num(tx.amount) * num(tx.valuation_direction || 1))) : "";
    renderValuationMode();
    el("investmentValuationModal").classList.remove("hidden");
    requestAnimationFrame(() => el("investmentCurrentValue")?.focus());
  }

  function closeInvestmentModal() {
    el("investmentValuationModal")?.classList.add("hidden");
    el("investmentValuationForm")?.reset();
    state.investmentEditingId = null;
    state.investmentBase = 0;
  }

  async function saveInvestmentValuation(event) {
    event.preventDefault();
    const user = currentUser();
    const result = calculateValuation();
    if (!user || !result.valid) {
      renderValuationPreview();
      return;
    }
    const button = el("saveInvestmentValuationButton");
    const wasEditing = Boolean(state.investmentEditingId);
    setButtonBusy(button, true, "Menyimpan…");
    try {
      const payload = {
        user_id: user.id,
        transaction_date: el("investmentValuationDate").value,
        transaction_type: "valuation",
        amount: Math.abs(result.delta),
        from_account_id: null,
        to_account_id: el("investmentAccount").value,
        category_id: null,
        valuation_direction: result.direction,
        compliance_status: "Patuh",
        purpose: "Pembaruan nilai investasi",
        evaluation: null,
        reconciliation_plan: null,
        notes: null
      };
      if (state.investmentEditingId) {
        await patchRows("acms_transactions", { id: `eq.${state.investmentEditingId}`, user_id: `eq.${user.id}` }, payload);
      } else {
        await insertRows("acms_transactions", [{ id: uid(), ...payload }]);
      }
      closeInvestmentModal();
      notify(wasEditing ? "Nilai investasi diperbarui." : "Nilai investasi berhasil dilaporkan.");
      await bridge()?.reloadData?.({ keepPeriod: true });
    } catch (error) {
      notify(safeErrorText("classification.investment.save", error, "Nilai investasi gagal disimpan."), "error", 7500);
    } finally {
      setButtonBusy(button, false);
    }
  }

  function openDebtModal() {
    const debt = state.debtSummary;
    el("debtOutstandingAmount").value = debt ? String(num(debt.outstanding_amount)) : "";
    el("debtSummaryNote").value = debt?.note || "";
    el("receivableOutstandingAmount").value = debt ? String(num(debt.receivable_amount)) : "";
    el("receivableSummaryNote").value = debt?.receivable_note || "";
    el("debtSummaryModal").classList.remove("hidden");
    requestAnimationFrame(() => el("debtOutstandingAmount")?.focus());
  }

  function closeDebtModal() {
    el("debtSummaryModal")?.classList.add("hidden");
    el("debtSummaryForm")?.reset();
  }

  function parseSnapshotAmount(input, label) {
    const raw = String(input?.value ?? "").trim();
    const amount = Number(raw);
    if (!raw || !Number.isFinite(amount) || amount < 0 || !/^\d+(?:\.\d{1,2})?$/.test(raw)) {
      notify(`${label} harus berupa angka nol atau lebih dengan maksimal dua angka desimal.`, "warning");
      return null;
    }
    return amount;
  }

  async function saveDebtSummary(event) {
    event.preventDefault();
    const amount = parseSnapshotAmount(el("debtOutstandingAmount"), "Saldo awal utang");
    if (amount === null) return;
    const receivableAmount = parseSnapshotAmount(el("receivableOutstandingAmount"), "Saldo awal piutang");
    if (receivableAmount === null) return;
    const note = el("debtSummaryNote").value.trim();
    const receivableNote = el("receivableSummaryNote").value.trim();
    if (note.length > 1000 || receivableNote.length > 1000) {
      notify("Catatan utang dan catatan piutang masing-masing maksimal 1.000 karakter.", "warning");
      return;
    }
    const period = snapshot().period;
    const button = el("saveDebtSummaryButton");
    setButtonBusy(button, true, "Menyimpan…");
    try {
      const rows = await insertRows("acms_period_debt_summary", [{
        user_id: state.userId,
        period_start: period.start,
        outstanding_amount: amount,
        note,
        receivable_amount: receivableAmount,
        receivable_note: receivableNote
      }], { upsert: true, conflict: "user_id,period_start" });
      state.debtSummary = rows[0] || state.debtSummary;
      bridge()?.invalidateReportDeletionStatus?.();
      closeDebtModal();
      renderOwnedUi();
      bridge()?.renderCurrentTab?.();
      notify("Saldo awal utang dan piutang berhasil disimpan. Saldo akhir dihitung otomatis dari transaksi.");
    } catch (error) {
      notify(safeErrorText("classification.debt.save", error, "Saldo awal utang dan piutang gagal disimpan."), "error", 7000);
    } finally {
      setButtonBusy(button, false);
    }
  }

  async function finalizePeriod(period, balances) {
    if (!state.available) throw new Error("Jalankan upgrade_v1.2_to_v1.3.sql sebelum menutup periode.");
    return rest("rpc/acms_finalize_period_v1_4", {
      method: "POST",
      body: {
        p_period_start: period.start,
        p_next_period_start: period.nextStart,
        p_balances: balances
      }
    });
  }

  function renderReopenButton(summary) {
    const button = el("reopenPeriodButton");
    if (!button) return;
    const visible = Boolean(state.available && summary?.finalized);
    button.classList.toggle("hidden", !visible);
    if (!visible) return;
    const allowed = Boolean(state.reopenCheck?.can_reopen);
    button.disabled = !allowed;
    button.title = allowed ? "Buka kembali periode terakhir" : (state.reopenCheck?.reason || "Periode belum dapat dibuka kembali.");
  }

  async function reopenPeriod() {
    const period = snapshot().period;
    const check = await rest("rpc/acms_check_reopen_period_v1_4", { method: "POST", body: { p_period_start: period.start } });
    if (!check?.can_reopen) {
      notify(check?.reason || "Periode ini tidak aman untuk dibuka kembali.", "warning", 7500);
      return;
    }
    if (!confirm(`Buka kembali periode ${period.start}? Carry-forward otomatis yang terverifikasi akan dibatalkan.`)) return;
    if (!confirm("Konfirmasi kedua: transaksi tidak akan dihapus, tetapi periode akan kembali dapat diedit. Lanjutkan?")) return;
    const button = el("reopenPeriodButton");
    setButtonBusy(button, true, "Membuka…");
    try {
      await rest("rpc/acms_reopen_period_v1_4", { method: "POST", body: { p_period_start: period.start } });
      notify("Periode berhasil dibuka kembali.");
      await bridge()?.reloadData?.({ keepPeriod: true });
    } catch (error) {
      notify(safeErrorText("period.reopen", error, "Periode gagal dibuka."), "error", 8000);
    } finally {
      setButtonBusy(button, false);
    }
  }

  async function deleteCategory(categoryId) {
    if (await referenced("acms_transactions", "category_id", categoryId)) {
      throw new Error("Kategori sudah dipakai transaksi. Arsipkan agar riwayat tetap utuh.");
    }
    if (!confirm("Hapus kategori ini secara permanen?")) return false;
    await deleteRows("acms_category_classifications", { category_id: `eq.${categoryId}` });
    await deleteRows("acms_categories", { id: `eq.${categoryId}` });
    state.categoryClassifications = state.categoryClassifications.filter((item) => item.category_id !== categoryId);
    await bridge()?.reloadData?.({ keepPeriod: true });
    return true;
  }

  function bindEvents() {
    el("addSpendingCharacterForm")?.addEventListener("submit", addCharacter);
    el("addPlanningStatusForm")?.addEventListener("submit", addPlanningStatus);
    el("openInvestmentValuationButton")?.addEventListener("click", () => openInvestmentModal());
    el("investmentValuationForm")?.addEventListener("submit", saveInvestmentValuation);
    el("closeInvestmentValuationButton")?.addEventListener("click", closeInvestmentModal);
    el("cancelInvestmentValuationButton")?.addEventListener("click", closeInvestmentModal);
    el("investmentAccount")?.addEventListener("change", refreshValuationBase);
    el("investmentValuationDate")?.addEventListener("change", refreshValuationBase);
    document.querySelectorAll('input[name="investmentValuationMode"]').forEach((radio) => radio.addEventListener("change", renderValuationMode));
    ["investmentCurrentValue", "investmentPercentDirection", "investmentPercentValue"].forEach((id) => el(id)?.addEventListener("input", renderValuationPreview));
    el("debtSummaryForm")?.addEventListener("submit", saveDebtSummary);
    el("closeDebtSummaryButton")?.addEventListener("click", closeDebtModal);
    el("cancelDebtSummaryButton")?.addEventListener("click", closeDebtModal);
    el("reopenPeriodButton")?.addEventListener("click", reopenPeriod);

    document.addEventListener("click", (event) => {
      const actionButton = event.target.closest("[data-v13-action]");
      if (actionButton?.dataset.v13Action === "edit-debt") openDebtModal();
      else if (actionButton) handleTaxonomyAction(actionButton);
      const openTab = event.target.closest("[data-open-tab-v13]");
      if (openTab) bridge()?.setTab?.(openTab.dataset.openTabV13);
    });

    el("transactionCategory")?.addEventListener("change", renderTransactionPreview);
    el("transactionType")?.addEventListener("change", renderTransactionPreview);
    el("investmentValuationModal")?.addEventListener("click", (event) => { if (event.target === event.currentTarget) closeInvestmentModal(); });
    el("debtSummaryModal")?.addEventListener("click", (event) => { if (event.target === event.currentTarget) closeDebtModal(); });
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      if (!el("investmentValuationModal")?.classList.contains("hidden")) closeInvestmentModal();
      else if (!el("debtSummaryModal")?.classList.contains("hidden")) closeDebtModal();
    });

    window.addEventListener("acms:session-change", (event) => {
      if (!event.detail?.authenticated) clearState();
      else if(state.userId&&state.userId!==event.detail.userId)clearState();
    });
    window.addEventListener('arbor:surface-change', () => {
      if (!financeActive()) { generation++; periodFlight = null; state.loading = false; }
    });
    window.addEventListener("acms:period-change", refreshForCurrentPeriod);
    window.addEventListener("acms:app-render", (event) => renderOwnedUi(event.detail?.tab));
  }

  window.ACMS_V13 = Object.freeze({
    version: "1.5.10",
    initialize,
    refreshForCurrentPeriod,
    isAvailable: () => state.available === true,
    migrationMessage: () => state.migrationMessage,
    getLastReadFailure:()=>lastReadFailure,
    categoryControlsHtml,
    saveCategoryMappingFromRow,
    saveNewCategoryMapping,
    saveTransactionClassification,
    classificationHtml,
    classificationText,
    classificationCsvFields,
    planningEvaluation,
    investmentGrowth,
    reportContext,
    renderDashboardExtras: (options = {}) => { renderPlanningNotice(options); renderDebtCard(options); },
    renderSettings: () => { renderTaxonomySettings(); enhanceCategorySettings(); },
    renderTransactionPreview,
    renderReopenButton,
    finalizePeriod,
    finalizePeriodCanonical:input=>bridge().finalizePeriodCanonical(input),
    reopenPeriodCanonical:input=>bridge().reopenPeriodCanonical(input),
    createInvestmentValuationCanonical:input=>bridge().createInvestmentValuationCanonical(input),
    openInvestmentModal,
    deleteCategory
  });

  bindEvents();
  queueMicrotask(() => {
    if (currentUser()) initialize({ force: true });
    else renderOwnedUi();
  });
})();
