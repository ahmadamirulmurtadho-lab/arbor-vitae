(() => {
  "use strict";

  const VERSION = "1.6.0-alpha5-r7-fix9-dashboard-slide-order-001";
  const COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)", "var(--chart-6)", "var(--chart-7)", "var(--chart-8)", "var(--chart-9)", "var(--chart-10)"];
  const el = (id) => document.getElementById(id);
  const num = (value) => Number(value ?? 0) || 0;
  const modeKey = (userId) => `acms:v1.5:dashboard-mode:${userId || "guest"}`;

  function readMode(userId) {
    try { return localStorage.getItem(modeKey(userId)) === "full" ? "full" : "compact"; }
    catch { return "compact"; }
  }

  function writeMode(userId, mode) {
    const normalized = mode === "full" ? "full" : "compact";
    try { localStorage.setItem(modeKey(userId), normalized); } catch {}
    return normalized;
  }

  function setModeDataset(mode) {
    document.documentElement.dataset.dashboardMode = mode;
  }

  function statusBadge(label, kind = "warn") {
    return `<span class="status-badge ${kind}">${label}</span>`;
  }

  function renderCriticalNotices(context) {
    const { summary, helpers } = context;
    const { escapeHtml, money } = helpers;
    const target = el("periodStatusBanner");
    if (!target) return;

    const alerts = [];
    if (!summary.metrics.length) {
      alerts.push({
        kind: "warn",
        title: "Mulai Personalisasi Treasury",
        text: "Tambahkan treasury atau instrumen pertama agar komposisi saldo dapat ditampilkan.",
        badge: "Mulai",
        targetPanel: "accountManagementPanel",
        action: `<button class="button primary" data-open-tab-v13="settings" data-settings-panel-target="accountManagementPanel" type="button">Tambah treasury</button>`
      });
    } else {
      if (summary.finalized) {
        alerts.push({
          kind: "good",
          title: "Periode Telah Ditutup",
          text: "Saldo akhir sudah dibawa ke periode berikutnya. Periksa periode baru sebelum mencatat transaksi.",
          badge: "Final"
        });
      }
      if (!summary.openingComplete) {
        alerts.push({
          kind: "warn",
          title: "Saldo Awal Belum Lengkap",
          text: "Lengkapi saldo awal setiap treasury agar laporan dan komposisi saldo akurat.",
          badge: "Perlu dicek",
          action: `<button class="button" data-open-tab-v13="balances" type="button">Buka saldo bulanan</button>`
        });
      }
      const negative = summary.metrics.filter((item) => (item.actual !== null ? item.actual : item.theoretical) < 0);
      if (negative.length) {
        const total = negative.reduce((sum, item) => sum + Math.abs(item.actual !== null ? item.actual : item.theoretical), 0);
        alerts.push({
          kind: "bad",
          title: `${negative.length} Treasury Memiliki Saldo Negatif`,
          text: `Total posisi negatif ${money(total)}. Saldo negatif tidak dimasukkan ke diagram komposisi dan perlu diperiksa.`,
          badge: "Negatif",
          action: `<button class="button" data-open-tab-v13="balances" type="button">Periksa saldo</button>`
        });
      }
      const differences = summary.metrics.filter((item) => item.difference !== null && Math.abs(num(item.difference)) > 0.01);
      if (differences.length) {
        alerts.push({
          kind: "warn",
          title: "Rekonsiliasi Belum Sesuai",
          text: `${differences.length} treasury memiliki selisih antara saldo terhitung dan saldo aktual.`,
          badge: "Selisih",
          action: `<button class="button" data-open-tab-v13="balances" type="button">Rekonsiliasi</button>`
        });
      }
    }

    const visibleAlerts = alerts.filter((item) => {
      const key = `acms:notice:critical:${item.title}:${item.text}`;
      try { return sessionStorage.getItem(key) !== "1"; } catch { return true; }
    });
    target.innerHTML = visibleAlerts.map((item) => `<div class="period-banner ${item.kind} dashboard-dismissible-notice" data-notice-title="${escapeHtml(item.title)}" data-notice-text="${escapeHtml(item.text)}"${item.targetPanel ? ` data-settings-panel-target="${escapeHtml(item.targetPanel)}"` : ""}><button class="dashboard-notice-dismiss" type="button" aria-label="Sembunyikan pengingat" title="Sembunyikan pengingat">×</button><div><strong>${escapeHtml(item.title)}</strong><p>${escapeHtml(item.text)}</p></div><div class="dashboard-alert-actions">${item.action || ""}${statusBadge(escapeHtml(item.badge), item.kind === "good" ? "good" : item.kind === "bad" ? "bad" : "warn")}</div></div>`).join("");
    target.querySelectorAll(".dashboard-notice-dismiss").forEach((button) => {
      button.addEventListener("click", () => {
        const card = button.closest(".dashboard-dismissible-notice");
        if (!card) return;
        const key = `acms:notice:critical:${card.dataset.noticeTitle || ""}:${card.dataset.noticeText || ""}`;
        try { sessionStorage.setItem(key, "1"); } catch {}
        card.remove();
      });
    });
  }

  function chartValues(summary, compact) {
    const positive = summary.metrics
      .map((item) => ({ account: item.account, value: Math.max(0, item.actual !== null ? item.actual : item.theoretical) }))
      .filter((item) => item.value > 0)
      .sort((a, b) => b.value - a.value);

    if (!compact || positive.length <= 6) return positive;
    const visible = positive.slice(0, 5);
    const remainder = positive.slice(5);
    visible.push({
      account: { id: "other", name: `Lainnya (${remainder.length})`, kind: "other" },
      value: remainder.reduce((sum, item) => sum + item.value, 0),
      grouped: true
    });
    return visible;
  }

  function renderBalancePieChart(context, compact) {
    const { summary, helpers } = context;
    const { escapeHtml, money } = helpers;
    const target = el("balancePieChart");
    if (!target) return;

    const values = chartValues(summary, compact);
    if (!values.length) {
      const hasAccounts = summary.metrics.length > 0;
      target.innerHTML = `<div class="dashboard-empty dashboard-empty-primary"><strong>${hasAccounts ? "Belum Ada Saldo Positif" : "Belum Ada Treasury"}</strong><p>${hasAccounts ? "Isi saldo awal atau catat transaksi agar komposisi saldo berjalan dapat dihitung." : "Tambahkan treasury pertama untuk memulai pencatatan."}</p><button class="button primary" data-open-tab-v13="${hasAccounts ? "balances" : "settings"}" type="button">${hasAccounts ? "Isi saldo awal" : "Tambah treasury"}</button></div>`;
      return;
    }

    const total = values.reduce((sum, item) => sum + item.value, 0);
    const fullPositive = summary.metrics
      .map((item) => ({ account: item.account, value: Math.max(0, item.actual !== null ? item.actual : item.theoretical) }))
      .filter((item) => item.value > 0);
    const cashTotal = fullPositive.filter((item) => item.account.kind !== "investment").reduce((sum, item) => sum + item.value, 0);
    const investmentTotal = fullPositive.filter((item) => item.account.kind === "investment").reduce((sum, item) => sum + item.value, 0);
    let cursor = 0;
    const stops = values.map((item, index) => {
      const start = cursor;
      cursor += item.value / total * 100;
      return `${COLORS[index % COLORS.length]} ${start.toFixed(2)}% ${cursor.toFixed(2)}%`;
    });

    const hasNegative = summary.metrics.some((item) => (item.actual !== null ? item.actual : item.theoretical) < 0);
    target.innerHTML = `<div class="donut-layout ${compact ? "is-compact" : "is-full"}">
      <div class="donut-column">
        <div class="donut" style="background:conic-gradient(${stops.join(",")})" role="img" aria-label="Komposisi saldo positif ${money(total)}"><div class="donut-center"><span>${hasNegative ? "Saldo positif" : "Total saldo"}</span><strong>${money(total)}</strong>${hasNegative ? `<small>Saldo bersih ${money(summary.reportedClosing)}</small>` : ""}</div></div>
        <div class="donut-breakdown" aria-label="Ringkasan dana likuid dan investasi"><span><b>Dana likuid</b>${money(cashTotal)}</span><span><b>Investasi</b>${money(investmentTotal)}</span></div>
      </div>
      <div class="legend legend-clean">${values.map((item, index) => {
        const percent = total > 0 ? item.value / total * 100 : 0;
        const typeLabel = item.grouped ? "Gabungan treasury lain" : item.account.kind === "investment" ? "Investasi" : "Dana likuid";
        return `<div class="legend-row-clean"><span class="legend-swatch" style="background:${COLORS[index % COLORS.length]}"></span><span class="legend-account"><strong title="${escapeHtml(item.account.name)}">${escapeHtml(item.account.name)}</strong><small>${typeLabel} • ${percent.toFixed(1)}%</small></span><span class="legend-value">${money(item.value)}</span></div>`;
      }).join("")}</div>
    </div><p class="dashboard-composition-note" data-interface-note>Saldo aktual dipakai bila tersedia pada tanggal yang sesuai; selainnya ACMS memakai saldo terhitung. Saldo negatif ditampilkan sebagai peringatan dan tidak dimasukkan ke diagram.</p>`;
  }

  function renderSummaryCards(context) {
    const { summary, growth, debtPosition, helpers } = context;
    const { escapeHtml, money } = helpers;
    const position = debtPosition || {
      openingDebt: 0,
      openingReceivable: 0,
      debtIncrease: 0,
      debtPayment: 0,
      loanGiven: 0,
      receivablePayment: 0,
      closingDebt: 0,
      closingReceivable: 0
    };
    const debtAmount = num(position.closingDebt);
    const receivableAmount = num(position.closingReceivable);
    const liquidFunds = summary.metrics
      .filter(({ account }) => account.kind !== "investment")
      .reduce((total, item) => total + num(item.actual !== null ? item.actual : item.theoretical), 0);
    const reconciliationDifference = summary.actualComplete
      ? num(summary.actualClosing) - num(summary.theoreticalClosing)
      : null;

    const cards = [
      ["Saldo awal", summary.opening, "Total posisi awal seluruh treasury/instrumen pada periode aktif"],
      ["Pemasukan", summary.inflow, "Transfer masuk + penerimaan utang + pembayaran piutang + dividen; transfer antar-treasury tidak dihitung"],
      ["Pengeluaran", summary.outflow, "Transfer keluar + pembayaran utang + pemberian pinjaman; transfer antar-treasury tidak dihitung"],
      ["Kas bersih", summary.net, "Pemasukan dikurangi pengeluaran"],
      ["Total arus eksternal", summary.grossFlow, "Pemasukan + Pengeluaran; transfer antar-treasury tidak dihitung"],
      ["Saldo terhitung", summary.theoreticalClosing, "Saldo awal + Kas bersih + perubahan nilai investasi; transfer internal saling meniadakan"],
      ["Saldo aktual", summary.actualComplete ? summary.actualClosing : null, summary.actualComplete ? "Saldo hasil rekonsiliasi seluruh treasury" : "Belum lengkap"],
      ["Selisih saldo", reconciliationDifference, summary.actualComplete ? "Saldo aktual dikurangi saldo terhitung" : "Menunggu rekonsiliasi lengkap"],
      ["Aset investasi", summary.investment, "Nilai instrumen investasi"],
      ["Pertumbuhan investasi", growth.nominal, Number.isFinite(growth.percent) ? `${growth.percent >= 0 ? "+" : ""}${growth.percent.toFixed(2)}% pada satu instrumen tanpa arus modal` : "Perubahan nilai periode ini; persentase agregat tidak tersedia"],
      ["Saldo utang", debtAmount, `Otomatis: awal ${money(position.openingDebt)} + penerimaan ${money(position.debtIncrease)} − pembayaran ${money(position.debtPayment)}`],
      ["Saldo piutang", receivableAmount, `Otomatis: awal ${money(position.openingReceivable)} + pinjaman diberikan ${money(position.loanGiven)} − pembayaran diterima ${money(position.receivablePayment)}`],
      ["Posisi likuid setelah kewajiban", liquidFunds - debtAmount, "Dana likuid dikurangi saldo utang"],
      ["Posisi neto utang-piutang", receivableAmount - debtAmount, "Saldo piutang dikurangi saldo utang"],
      ["Jumlah transaksi", summary.transactions.length, "Transaksi periode terpilih", true]
    ];
    el("summaryCards").innerHTML = cards.map(([label, value, meta, plain]) => {
      const display = plain ? String(value) : value === null ? "Belum lengkap" : money(value);
      return `<article aria-label="${escapeHtml(label)} ${escapeHtml(display)}" class="summary-card"><div class="summary-label">${escapeHtml(label)}</div><div class="summary-value">${escapeHtml(display)}</div><div class="summary-meta" data-interface-note>${escapeHtml(meta)}</div></article>`;
    }).join("");
  }

  function renderAccountCards(context) {
    const { summary, helpers } = context;
    const { escapeHtml, iconImg, money } = helpers;
    el("accountCards").innerHTML = summary.metrics.length ? summary.metrics.map(({ account, opening, theoretical, actual }) => `<article class="account-card">${iconImg(account, account.name, "account-logo")}<div><h3>${escapeHtml(account.name)}</h3><div class="account-balance">${money(actual !== null ? actual : theoretical)}</div><div class="account-sub" data-interface-note>Awal ${money(opening)} • ${actual !== null ? "Aktual" : "Terhitung"}</div></div><button aria-label="Edit Treasury ${escapeHtml(account.name)}" class="account-card-edit-hitbox" data-dashboard-edit-account="${escapeHtml(account.id)}" title="Edit Treasury" type="button"></button></article>`).join("") : "";
  }

  function renderExpenseBarChart(context) {
    const { summary, helpers } = context;
    const { escapeHtml, categoryName, money } = helpers;
    const map = new Map();
    for (const tx of summary.transactions) {
      if (tx.transaction_type !== "expense") continue;
      const name = categoryName(tx.category_id);
      map.set(name, (map.get(name) || 0) + num(tx.amount));
    }
    const data = [...map.entries()]
      .map(([name, value]) => ({ name, value }))
      .filter((item) => item.value > 0)
      .sort((a, b) => b.value - a.value);
    const target = el("expenseBarChart");
    if (!data.length) { target.innerHTML = `<div class="empty-state">Belum ada transfer keluar berkategori pada periode ini.</div>`; return; }

    const total = data.reduce((sum, item) => sum + item.value, 0);
    let cursor = 0;
    const stops = data.map((item, index) => {
      const start = cursor;
      cursor += (item.value / total) * 100;
      return `${COLORS[index % COLORS.length]} ${start.toFixed(3)}% ${cursor.toFixed(3)}%`;
    }).join(', ');

    const legend = data.map((item, index) => {
      const percent = (item.value / total) * 100;
      const percentText = percent >= 10 ? percent.toFixed(1) : percent.toFixed(2);
      return `<div class="legend-row" style="grid-template-columns:auto minmax(0,1fr) auto auto">
        <span class="legend-swatch" style="background:${COLORS[index % COLORS.length]}"></span>
        <span title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</span>
        <strong class="legend-value">${money(item.value)}</strong>
        <span class="muted">${percentText}%</span>
      </div>`;
    }).join('');

    target.innerHTML = `<div class="expense-pie-layout" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:22px;align-items:center;min-height:300px">
      <div style="display:grid;place-items:center">
        <div role="img" aria-label="Diagram lingkaran pengeluaran menurut kategori, total ${escapeHtml(money(total))}" style="width:min(270px,80vw);aspect-ratio:1;border-radius:50%;background:conic-gradient(${stops});box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--line) 70%,transparent)"></div>
        <div style="margin-top:12px;text-align:center"><span class="muted">Total pengeluaran berkategori</span><br><strong>${money(total)}</strong></div>
      </div>
      <div class="legend expense-pie-legend">${legend}</div>
    </div>`;
  }

  function shortMoney(value) {
    const absolute = Math.abs(value);
    if (absolute >= 1e9) return `${(value / 1e9).toFixed(1)} M`;
    if (absolute >= 1e6) return `${(value / 1e6).toFixed(1)} jt`;
    if (absolute >= 1e3) return `${(value / 1e3).toFixed(0)} rb`;
    return String(Math.round(value));
  }

  function addDaysISO(iso, days) {
    const [year, month, day] = String(iso).split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    date.setUTCDate(date.getUTCDate() + days);
    return [date.getUTCFullYear(), String(date.getUTCMonth() + 1).padStart(2, "0"), String(date.getUTCDate()).padStart(2, "0")].join("-");
  }

  function renderDailyLineChart(context) {
    const { summary, helpers } = context;
    const { formatDate, money } = helpers;
    const daily = new Map();
    for (let date = summary.period.start; date <= summary.period.end; date = addDaysISO(date, 1)) daily.set(date, 0);
    for (const tx of summary.transactions) {
      const amount = num(tx.amount);
      if (["income", "debt_increase", "receivable_payment", "dividend_income"].includes(tx.transaction_type)) daily.set(tx.transaction_date, (daily.get(tx.transaction_date) || 0) + amount);
      if (["expense", "debt_payment", "loan_given"].includes(tx.transaction_type)) daily.set(tx.transaction_date, (daily.get(tx.transaction_date) || 0) - amount);
    }
    const data = [...daily.entries()].map(([date, value]) => ({ date, value }));
    const target = el("dailyLineChart");
    const width = 920, height = 300, pad = { left: 62, right: 18, top: 22, bottom: 42 };
    const values = data.map((item) => item.value), max = Math.max(...values, 0), min = Math.min(...values, 0), range = Math.max(1, max - min);
    const x = (index) => pad.left + (width - pad.left - pad.right) * (data.length === 1 ? 0 : index / (data.length - 1));
    const y = (value) => pad.top + (height - pad.top - pad.bottom) * (1 - (value - min) / range);
    const points = data.map((item, index) => `${x(index).toFixed(1)},${y(item.value).toFixed(1)}`).join(" ");
    const zeroY = y(0), area = `${pad.left},${zeroY} ${points} ${width - pad.right},${zeroY}`, step = Math.max(1, Math.ceil(data.length / 7));
    target.innerHTML = `<svg class="line-chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Grafik arus kas bersih harian"><line class="line-axis" x1="${pad.left}" y1="${zeroY}" x2="${width - pad.right}" y2="${zeroY}"></line><polygon class="line-area" points="${area}"></polygon><polyline class="line-path" points="${points}"></polyline>${data.map((item, index) => item.value !== 0 ? `<circle class="line-point" cx="${x(index)}" cy="${y(item.value)}" r="4"><title>${formatDate(item.date)}: ${money(item.value)}</title></circle>` : "").join("")}<text class="line-label" x="${pad.left - 8}" y="${pad.top + 4}" text-anchor="end">${shortMoney(max)}</text><text class="line-label" x="${pad.left - 8}" y="${height - pad.bottom}" text-anchor="end">${shortMoney(min)}</text>${data.map((item, index) => (index % step === 0 || index === data.length - 1) ? `<text class="line-label" x="${x(index)}" y="${height - 15}" text-anchor="middle">${item.date.slice(8, 10)}</text>` : "").join("")}</svg>`;
  }

  function renderRecurringCompliance(context) {
    const { recurringItems, helpers } = context;
    const { escapeHtml, formatDate, money, badge } = helpers;
    const target = el("recurringCompliance");
    if (!recurringItems.length) { target.innerHTML = `<div class="empty-state">Belum ada transfer rutin.</div>`; return; }
    target.innerHTML = `<div class="table-shell"><table style="min-width:700px"><thead><tr><th>Kewajiban</th><th>Tanggal</th><th>Target</th><th>Realisasi</th><th>Status</th></tr></thead><tbody>${recurringItems.map((item) => `<tr><td>${escapeHtml(item.name)}</td><td>${formatDate(item.dueDate)}</td><td>${money(item.amount)}</td><td>${money(item.realized)}</td><td>${badge(item.status)}</td></tr>`).join("")}</tbody></table></div>`;
  }

  function renderRecentTransactions(context) {
    const { summary, helpers } = context;
    const { escapeHtml, formatDate, transactionTypeLabel, categoryName, transactionAmountHtml } = helpers;
    const target = el("recentTransactions");
    const txs = summary.transactions.slice(0, 6);
    if (!txs.length) { target.innerHTML = `<div class="empty-state">Belum ada transaksi pada periode ini.</div>`; return; }
    target.innerHTML = `<div class="table-shell"><table style="min-width:680px"><thead><tr><th>Tanggal</th><th>Jenis</th><th>Kategori</th><th>Kepentingan</th><th>Jumlah</th></tr></thead><tbody>${txs.map((tx) => `<tr><td>${formatDate(tx.transaction_date)}</td><td>${escapeHtml(transactionTypeLabel(tx.transaction_type))}</td><td>${escapeHtml(categoryName(tx.category_id))}</td><td>${escapeHtml(tx.purpose || "—")}</td><td>${transactionAmountHtml(tx)}</td></tr>`).join("")}</tbody></table></div>`;
  }

  let dashboardPageIndex = 0;

  function setupDashboardPager() {
    const primary = el("dashboardPrimaryPanel");
    const analytics = el("dashboardCoreAnalytics");
    const chartGrid = analytics?.querySelector(":scope > .chart-grid");
    const treasury = el("dashboardTreasurySummarySection");
    if (!primary || !analytics || !chartGrid || !treasury) return;

    const secondaryPanels = [...chartGrid.querySelectorAll(":scope > article.panel")];
    const expensePanel = secondaryPanels.find((panel) => panel.querySelector("#expenseBarChart")) || secondaryPanels[0] || null;
    const cashflowPanel = el("dashboardCashflowPanel");
    const equityPanel = el("dashboardEquityPanel");

    // DASHBOARD-SLIDE-ORDER-001: reuse the existing Treasury section as slide #3.
    // The node is re-parented only; its cards/classes/visual design remain unchanged.
    if (treasury.parentElement !== chartGrid || treasury.previousElementSibling !== expensePanel) {
      if (expensePanel?.nextSibling) chartGrid.insertBefore(treasury, expensePanel.nextSibling);
      else chartGrid.appendChild(treasury);
    }

    const slides = [primary, expensePanel, treasury, cashflowPanel, equityPanel].filter(Boolean);
    if (!slides.length) return;

    dashboardPageIndex = Math.max(0, Math.min(dashboardPageIndex, slides.length - 1));

    function ensurePager(panel, index) {
      let pager = panel.querySelector(":scope > .dashboard-analysis-pager");
      if (!pager) {
        pager = document.createElement("nav");
        pager.className = "dashboard-analysis-pager";
        pager.setAttribute("aria-label", "Navigasi analisis Dashboard");
        pager.innerHTML = `<button class="button dashboard-pager-prev" type="button">Previous</button><span class="dashboard-pager-status" aria-live="polite"></span><button class="button dashboard-pager-next" type="button">Next</button>`;
        const heading = panel.querySelector(":scope > .panel-heading, :scope > .dashboard-lower-heading");
        if (heading) heading.after(pager); else panel.prepend(pager);
        pager.querySelector(".dashboard-pager-prev")?.addEventListener("click", () => {
          if (dashboardPageIndex <= 0) return;
          dashboardPageIndex -= 1;
          apply();
        });
        pager.querySelector(".dashboard-pager-next")?.addEventListener("click", () => {
          if (dashboardPageIndex >= slides.length - 1) return;
          dashboardPageIndex += 1;
          apply();
        });
      }
      pager.dataset.dashboardSlideIndex = String(index);
      return pager;
    }

    slides.forEach(ensurePager);

    function apply() {
      dashboardPageIndex = Math.max(0, Math.min(dashboardPageIndex, slides.length - 1));
      slides.forEach((panel, index) => {
        const active = index === dashboardPageIndex;
        panel.classList.toggle("dashboard-analysis-slide-hidden", !active);
        panel.setAttribute("aria-hidden", active ? "false" : "true");
        const pager = panel.querySelector(":scope > .dashboard-analysis-pager");
        if (!pager) return;
        const title = panel === treasury
          ? "Treasury dan Instrumen"
          : (panel.querySelector("h2")?.textContent?.trim() || `Analisis ${index + 1}`);
        const status = pager.querySelector(".dashboard-pager-status");
        if (status) status.textContent = `${index + 1} / ${slides.length} · ${title}`;
        const prev = pager.querySelector(".dashboard-pager-prev");
        const next = pager.querySelector(".dashboard-pager-next");
        if (prev) { prev.disabled = dashboardPageIndex === 0; prev.setAttribute("aria-disabled", prev.disabled ? "true" : "false"); }
        if (next) { next.disabled = dashboardPageIndex === slides.length - 1; next.setAttribute("aria-disabled", next.disabled ? "true" : "false"); }
      });
      analytics.classList.toggle("dashboard-analytics-active", dashboardPageIndex > 0);
      document.body.dataset.dashboardAnalysisPage = String(dashboardPageIndex);

      const details = el("dashboardDetails");
      if (details) {
        const dashboardMode = document.documentElement.dataset.dashboardMode || "compact";
        const shouldShowDetails = dashboardPageIndex === 0 && dashboardMode === "full";
        details.hidden = !shouldShowDetails;
        details.setAttribute("aria-hidden", shouldShowDetails ? "false" : "true");
      }
    }

    apply();
  }

  function clearDetailedDashboard() {
    // Core analytics remain visible in Compact and Full.
    ["summaryCards", "recurringCompliance", "recentTransactions"].forEach((id) => {
      const node = el(id);
      if (node) node.replaceChildren();
    });
  }

  function render(context) {
    const mode = readMode(context.userId);
    const compact = mode !== "full";
    setModeDataset(mode);

    const toggle = el("dashboardDetailToggle");
    const details = el("dashboardDetails");
    const primary = el("dashboardPrimaryPanel");
    if (toggle) {
      toggle.textContent = compact ? "Tampilkan lengkap" : "Tampilkan ringkas";
      toggle.setAttribute("aria-expanded", compact ? "false" : "true");
      toggle.setAttribute("aria-label", compact ? "Tampilkan seluruh ringkasan dan analisis dashboard" : "Sembunyikan rincian dan kembali ke dashboard ringkas");
      toggle.onclick = () => {
        const next = compact ? "full" : "compact";
        writeMode(context.userId, next);
        window.ACMS_APP_BRIDGE?.renderCurrentTab?.();
      };
    }
    if (details) {
      details.hidden = compact;
      details.setAttribute("aria-hidden", compact ? "true" : "false");
    }
    primary?.classList.toggle("dashboard-primary-compact", compact);

    renderCriticalNotices(context);
    renderBalancePieChart(context, compact);

    // Analytics are primary content and stay visible in both modes.
    renderExpenseBarChart(context);
    renderDailyLineChart(context);
    // Treasury is now analysis slide #3, so its existing cards are rendered in both modes.
    renderAccountCards(context);
    setupDashboardPager();

    if (compact) {
      clearDetailedDashboard();
    } else {
      renderRecurringCompliance(context);
      renderRecentTransactions(context);
      // Numeric summary is intentionally the final Dashboard block.
      renderSummaryCards(context);
    }

    return { mode, compact };
  }

  function getCompanionDashboardView() {
    const slides = [
      { key:"composition", title:"Komposisi Dana" },
      { key:"expense_category", title:"Pengeluaran Menurut Kategori" },
      { key:"treasury", title:"Treasury dan Instrumen Keuangan" },
      { key:"cashflow", title:"Arus Kas" },
      { key:"equity", title:"Ekuitas" }
    ];
    const index = Math.max(0, Math.min(dashboardPageIndex, slides.length - 1));
    const userId = window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id || "guest";
    return Object.freeze({
      dashboard_mode: readMode(userId),
      slide_index:index,
      slide_count:slides.length,
      current_slide:Object.freeze({ ...slides[index] }),
      slides:Object.freeze(slides.map((item)=>Object.freeze({ ...item }))),
      source:"acms-runtime",
      network_refetch:false
    });
  }

  window.ACMS_DASHBOARD = Object.freeze({
    version: VERSION,
    render,
    readMode,
    setMode: (userId, mode) => writeMode(userId, mode),
    getCompanionDashboardView
  });
})();
