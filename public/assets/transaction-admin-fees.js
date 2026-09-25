(() => {
  "use strict";
  const marker = "arbor-vitae.admin-fees.v1";
  const defaults = Object.freeze([0, 2500, 6500]);
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const has = (row, key) => Object.prototype.hasOwnProperty.call(row, key);
  function amount(value) {
    const number = Number(value);
    if (!Number.isSafeInteger(number) || number < 0) throw new Error("Biaya admin harus berupa rupiah bulat, minimal 0.");
    return number;
  }
  function presets(values) {
    if (!Array.isArray(values) || values.length !== 3) throw new Error("Isi tiga pilihan biaya admin.");
    return values.map(amount);
  }
  function encodeRow(table, input) {
    const row = {...input};
    if (table === "acms_transactions") {
      delete row.admin_fee;
      const feeId = row.admin_fee_id, parentId = row.admin_parent_id;
      if (feeId || parentId) {
        if ((feeId && !uuid.test(feeId)) || (parentId && !uuid.test(parentId)) || (feeId && parentId)) throw new Error("Tautan biaya admin tidak valid.");
        row.notes = JSON.stringify({format: marker, notes: row.notes ?? null, fee_id: feeId || null, parent_id: parentId || null});
      }
      delete row.admin_fee_id; delete row.admin_parent_id;
    } else if (table === "acms_settings" && has(row, "admin_fee_presets")) {
      row.report_note = JSON.stringify({format: marker, report_note: row.report_note ?? "", presets: presets(row.admin_fee_presets)});
      delete row.admin_fee_presets;
    }
    return row;
  }
  function decodeRow(table, input) {
    if (!input || typeof input !== "object") return input;
    const row = {...input}, field = table === "acms_transactions" ? "notes" : table === "acms_settings" ? "report_note" : null;
    if (!field || typeof row[field] !== "string") return row;
    let data; try { data = JSON.parse(row[field]); } catch (_) { return row; }
    if (data?.format !== marker) return row;
    if (table === "acms_transactions" && ((uuid.test(data.fee_id) && !data.parent_id) || (uuid.test(data.parent_id) && !data.fee_id)) && (data.notes === null || typeof data.notes === "string")) {
      row.notes = data.notes;
      if(data.fee_id)row.admin_fee_id=data.fee_id;
      if(data.parent_id)row.admin_parent_id=data.parent_id;
    } else if (table === "acms_settings" && typeof data.report_note === "string") {
      try { row.admin_fee_presets = presets(data.presets); row.report_note = data.report_note; } catch (_) {}
    }
    return row;
  }
  const map = (value, fn) => Array.isArray(value) ? value.map(fn) : value && typeof value === "object" ? fn(value) : value;
  function related(row, rows) {
    return rows.find(item => item.id === row.admin_fee_id && item.admin_parent_id === row.id) || null;
  }
  async function feeId(parentId) {
    if (!uuid.test(parentId)) throw new Error("ID transaksi tidak valid.");
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${marker}:${parentId}`))).slice(0, 16);
    digest[6] = (digest[6] & 15) | 128; digest[8] = (digest[8] & 63) | 128;
    const hex = [...digest].map(x => x.toString(16).padStart(2, "0")).join("");
    return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
  }
  async function buildRows(payload, before, rows) {
    if (before?.admin_parent_id) throw new Error("Ubah biaya admin melalui transaksi utamanya.");
    const existing = before ? related(before, rows) : null;
    if (before?.admin_fee_id && !existing) throw new Error("Data biaya admin belum lengkap. Muat ulang sebelum mengubah transaksi.");
    const fee = amount(payload.admin_fee ?? existing?.amount ?? 0), parent = {...payload};
    delete parent.admin_fee;
    if (!fee && !existing) return [parent];
    if (parent.transaction_type === "valuation") throw new Error("Biaya admin tidak tersedia untuk perubahan nilai investasi.");
    const account = parent.from_account_id || parent.to_account_id;
    if (!account) throw new Error("Pilih treasury untuk biaya admin.");
    parent.admin_fee_id = existing?.id || await feeId(parent.id);
    const child = {id: parent.admin_fee_id, user_id: parent.user_id, transaction_date: parent.transaction_date,
      transaction_type: "expense", amount: fee, from_account_id: account, to_account_id: null, category_id: null,
      valuation_direction: 1, compliance_status: "Patuh", purpose: "Biaya admin", evaluation: null,
      reconciliation_plan: null, notes: null, admin_parent_id: parent.id};
    // A zero fee retains its linked row so the parent and fee can be updated atomically.
    return [parent, child];
  }
  window.ACMSAdminFees = Object.freeze({defaults, amount, presets, related, buildRows,
    encode: (table, rows) => map(rows, row => encodeRow(table, row)),
    decode: (table, rows) => map(rows, row => decodeRow(table, row)),
    visible: row => !row.admin_parent_id || Number(row.amount) !== 0});
})();
