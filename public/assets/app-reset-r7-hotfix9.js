(() => {
  'use strict';

  if (window.ACMSAppResetHotfix9) return;

  const VERSION = '1.6.0-alpha5-r7-fix5-post-reset-recovery';
  const SESSION_KEY = 'acms_supabase_session_v2';
  const CONFIG = window.ACMS_CONFIG || {};
  const EMPTY_IDENTITY_CONFIRMATION = 'RESET ACMS';

  // FIX5: delete user content only. Keep infrastructure rows alive so a reset
  // cannot strand the app without its privacy vault, settings row, or taxonomy.
  const DELETE_ORDER = Object.freeze([
    'acms_transaction_classifications',
    'acms_category_classifications',
    'acms_period_debt_summary',
    'acms_focus_notes',
    'acms_transactions',
    'acms_recurring_transfers',
    'acms_period_balances',
    'acms_periods',
    'acms_categories',
    'acms_accounts',
    'acms_user_branding'
  ]);

  const state = {
    open: false,
    busy: false,
    expectedAppName: '',
    expectedNickname: '',
    email: '',
    userId: ''
  };

  const el = (id) => document.getElementById(id);
  const bridge = () => window.ACMS_APP_BRIDGE;
  const normalizeText = (value) => String(value || '').replace(/\s+/g, ' ').trim();

  function session() {
    try {
      return JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
    } catch {
      return null;
    }
  }

  function setProgress(message, type = '') {
    const node = el('appResetProgress');
    if (!node) return;
    node.textContent = message || '';
    node.classList.toggle('hidden', !message);
    node.classList.toggle('warning', type === 'warning');
  }

  function setBusy(busy) {
    state.busy = Boolean(busy);
    [
      'closeAppResetModalButton',
      'cancelAppResetButton',
      'appResetAppNameInput',
      'appResetNicknameInput'
    ].forEach((id) => {
      const node = el(id);
      if (node) node.disabled = state.busy;
    });
    const confirm = el('confirmAppResetButton');
    if (confirm) {
      confirm.textContent = state.busy ? 'Mereset…' : 'Reset permanen';
      if (state.busy) confirm.disabled = true;
    }
  }

  function confirmationMatches() {
    return normalizeText(el('appResetAppNameInput')?.value) === state.expectedAppName
      && normalizeText(el('appResetNicknameInput')?.value) === state.expectedNickname;
  }

  function syncConfirmButton() {
    const button = el('confirmAppResetButton');
    if (!button || state.busy) return;
    button.disabled = !confirmationMatches();
  }

  async function readSavedIdentity({ resetInputs = true } = {}) {
    const user = bridge()?.getCurrentUser?.();
    if (!user?.id) throw new Error('Sesi pengguna tidak tersedia.');

    state.userId = String(user.id);
    state.email = String(user.email || '').trim().toLowerCase();

    let savedAppName = '';
    let brandingRowFound = false;
    try {
      const result = await bridge().restRequest('acms_user_branding', {
        query: {
          select: 'app_name',
          user_id: `eq.${state.userId}`,
          limit: '1'
        }
      });
      const rows = Array.isArray(result?.data) ? result.data : [];
      brandingRowFound = Boolean(rows[0]);
      savedAppName = normalizeText(rows[0]?.app_name);
    } catch (_) {}

    if (!brandingRowFound) {
      savedAppName = normalizeText(el('personalAppName')?.value);
    }

    const cachedIdentity = window.ACMSLoginIdentityCache?.getCurrentIdentity?.();
    const cacheHasNickname = Boolean(
      cachedIdentity
      && Object.prototype.hasOwnProperty.call(cachedIdentity, 'nickname')
    );
    const savedNickname = cacheHasNickname
      ? normalizeText(cachedIdentity.nickname)
      : normalizeText(el('personalNickname')?.value);

    state.expectedAppName = savedAppName || EMPTY_IDENTITY_CONFIRMATION;
    state.expectedNickname = savedNickname || EMPTY_IDENTITY_CONFIRMATION;

    if (el('appResetExpectedAppName')) {
      el('appResetExpectedAppName').textContent = savedAppName || `Kosong — ketik ${EMPTY_IDENTITY_CONFIRMATION}`;
    }
    if (el('appResetExpectedNickname')) {
      el('appResetExpectedNickname').textContent = savedNickname || `Kosong — ketik ${EMPTY_IDENTITY_CONFIRMATION}`;
    }

    const note = el('appResetRequirementText');
    if (note) {
      const blanks = [!savedAppName ? 'Nama aplikasi' : '', !savedNickname ? 'Nama panggilan' : ''].filter(Boolean);
      note.textContent = blanks.length
        ? `${blanks.join(' dan ')} kosong. Untuk kolom identitas yang kosong, ketik ${EMPTY_IDENTITY_CONFIRMATION}. Kolom yang terisi harus diketik sama persis.`
        : 'Ketik nama aplikasi dan nama panggilan sama persis untuk membuka konfirmasi reset.';
    }

    if (resetInputs) {
      if (el('appResetAppNameInput')) el('appResetAppNameInput').value = '';
      if (el('appResetNicknameInput')) el('appResetNicknameInput').value = '';
    }
    syncConfirmButton();
  }

  async function openModal() {
    if (state.busy) return;
    const modal = el('appResetModal');
    if (!modal) return;
    setProgress('');
    modal.classList.remove('hidden');
    state.open = true;
    await readSavedIdentity({ resetInputs: true });
    window.setTimeout(() => el('appResetAppNameInput')?.focus(), 30);
  }

  function closeModal() {
    if (state.busy) return;
    el('appResetModal')?.classList.add('hidden');
    state.open = false;
    setProgress('');
  }

  async function selectRows(table, select) {
    const result = await bridge().restRequest(table, {
      query: {
        select,
        user_id: `eq.${state.userId}`
      }
    });
    return Array.isArray(result?.data) ? result.data : [];
  }

  async function collectReferencedAssets() {
    const paths = {
      'acms-logos': new Set(),
      'acms-branding': new Set()
    };

    try {
      const accounts = await selectRows('acms_accounts', 'custom_logo_path');
      accounts.forEach((row) => {
        if (row?.custom_logo_path) paths['acms-logos'].add(row.custom_logo_path);
      });
    } catch (_) {}

    try {
      const settings = await selectRows('acms_settings', 'acms_logo_path,custom_stamp_path');
      settings.forEach((row) => {
        if (row?.acms_logo_path) paths['acms-logos'].add(row.acms_logo_path);
        if (row?.custom_stamp_path) paths['acms-branding'].add(row.custom_stamp_path);
      });
    } catch (_) {}

    try {
      const branding = await selectRows('acms_user_branding', 'logo_path,background_path');
      branding.forEach((row) => {
        if (row?.logo_path) paths['acms-branding'].add(row.logo_path);
        if (row?.background_path) paths['acms-branding'].add(row.background_path);
      });
    } catch (_) {}

    return paths;
  }

  async function removeStorageObjects(bucket, paths) {
    const clean=[...new Set((paths||[]).filter(Boolean))]; if(!clean.length)return;
    const appBridge=bridge();
    if(appBridge?.removeAssets){await appBridge.removeAssets(bucket,clean);return;}
    const token=session()?.access_token; if(!token)throw new Error(`Sesi aset tidak tersedia untuk membersihkan ${bucket}.`);
    const response=await fetch('/api/assets/delete',{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({bucket,paths:clean}),credentials:'same-origin'});
    if(!response.ok){let data=null;try{data=await response.json();}catch{}throw new Error(data?.error?.message||`Gagal membersihkan aset ${bucket}.`);}
  }

  async function deleteUserTable(table) {
    await bridge().restRequest(table, {
      method: 'DELETE',
      query: { user_id: `eq.${state.userId}` },
      headers: { Prefer: 'return=minimal' }
    });
  }


  async function clearLocalAccountState({ preserveAuthSession = true } = {}) {
    const userId = state.userId;
    const email = state.email;
    let hash = '';

    try {
      hash = email && window.ACMSLoginAppearance?.hashEmail
        ? await window.ACMSLoginAppearance.hashEmail(email)
        : '';
    } catch (_) {}

    try {
      if (email) await window.ACMSLoginLogoCache?.clearForEmail?.(email);
    } catch (_) {}

    let appearanceKey = '';
    try {
      appearanceKey = email
        ? await window.ACMSLoginAppearance?.storageKeyForEmail?.(email)
        : '';
    } catch (_) {}

    const exactKeys = new Set([
      appearanceKey,
      hash ? `acms:login-identity:v2:${hash}` : ''
    ].filter(Boolean));

    try {
      const keys = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i);
        if (key) keys.push(key);
      }
      keys.forEach((key) => {
        const userScoped = userId && key.includes(userId);
        const hashScoped = hash && key.includes(hash);
        if (userScoped || hashScoped || exactKeys.has(key)) {
          localStorage.removeItem(key);
        }
      });
    } catch (_) {}

    try {
      const keys = [];
      for (let i = 0; i < sessionStorage.length; i += 1) {
        const key = sessionStorage.key(i);
        if (key) keys.push(key);
      }
      keys.forEach((key) => {
        const authSessionKey = key === SESSION_KEY;
        const privacySessionKey = key.startsWith('acms_owner_blind_dek_v1:');
        if (
          (!preserveAuthSession && authSessionKey)
          || (!privacySessionKey && userId && key.includes(userId))
          || (hash && key.includes(hash))
        ) {
          sessionStorage.removeItem(key);
        }
      });
    } catch (_) {}
  }

  function localTodayISO() {
    const d = new Date();
    return [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, '0'),
      String(d.getDate()).padStart(2, '0')
    ].join('-');
  }

  async function resetSettingsToFactoryDefaults() {
    const rows = await selectRows('acms_settings', 'user_id');
    const body = {
      period_start_day: 1,
      base_date: localTodayISO(),
      report_note: '',
      report_title: 'Laporan Keuangan',
      signatory_name: 'Isikan nama Anda',
      signatory_role: 'Founder',
      selected_builtin_stamp: null,
      custom_stamp_path: null,
      acms_logo_path: null,
      show_powered_by: true,
      starter_categories_seeded: false
    };

    if (rows.length) {
      await bridge().restRequest('acms_settings', {
        method: 'PATCH',
        query: { user_id: `eq.${state.userId}` },
        body,
        headers: { Prefer: 'return=representation' }
      });
    } else {
      await bridge().restRequest('acms_settings', {
        method: 'POST',
        body: [{ user_id: state.userId, ...body }],
        headers: { Prefer: 'return=representation' }
      });
    }
  }

  async function preflightReset() {
    if (!bridge()?.getCurrentUser?.()?.id) {
      throw new Error('Sesi pengguna tidak tersedia.');
    }
    // Read-only checks before the first destructive request.
    await Promise.all([
      selectRows('acms_settings', 'user_id'),
      selectRows('acms_accounts', 'id'),
      selectRows('acms_periods', 'id')
    ]);
  }

  async function rebuildBootstrapState() {
    // Recreate the current period immediately while the same authenticated
    // session and privacy vault are still alive.
    await bridge().restRequest('rpc/acms_ensure_period_for_date_v1_4', {
      method: 'POST',
      body: { p_date: localTodayISO() }
    });

    // Force the actual app to rebuild its in-memory state, settings UI, logo
    // catalog, periods, starter categories, and taxonomy before reset finishes.
    await bridge()?.reloadData?.({ keepPeriod: false });
  }

  async function executeReset() {
    if (state.busy || !confirmationMatches()) return;

    const typedAppName = normalizeText(el('appResetAppNameInput')?.value);
    const typedNickname = normalizeText(el('appResetNicknameInput')?.value);

    // Refresh the authoritative identity immediately before deletion,
    // but PRESERVE what the user typed. HOTFIX7G cleared these fields here,
    // making the second confirmation check fail every time.
    await readSavedIdentity({ resetInputs: false });

    if (
      typedAppName !== state.expectedAppName
      || typedNickname !== state.expectedNickname
    ) {
      throw new Error('Konfirmasi identitas berubah. Periksa lalu ketik ulang nilai yang diminta.');
    }

    setBusy(true);
    const storageWarnings = [];

    try {
      setProgress('1/5 — Memeriksa koneksi dan data inti…');
      await preflightReset();

      setProgress('2/5 — Menyiapkan daftar aset pribadi…');
      const assets = await collectReferencedAssets();

      setProgress('3/5 — Menghapus data pengguna ACMS…');
      for (const table of DELETE_ORDER) {
        await deleteUserTable(table);
      }

      // Do not delete privacy vault/settings/taxonomy infrastructure. Reset the
      // mutable settings row in place so owner-blind encryption remains usable.
      await resetSettingsToFactoryDefaults();

      setProgress('4/5 — Membersihkan logo, latar, cap, dan cache akun…');
      for (const [bucket, paths] of Object.entries(assets)) {
        try {
          await removeStorageObjects(bucket, [...paths]);
        } catch (error) {
          storageWarnings.push(`${bucket}: ${error.message}`);
        }
      }

      setProgress('5/5 — Membangun ulang kondisi awal ACMS…');
      await rebuildBootstrapState();

      // Keep the authenticated session and privacy vault alive. Only user-scoped
      // presentation/cache state is cleared. This avoids the post-reset auth/vault
      // bootstrap race that caused false "connection" failures and dead controls.
      await clearLocalAccountState({ preserveAuthSession: true });

      setProgress(
        storageWarnings.length
          ? `Reset data selesai dan ACMS sudah dibangun ulang. Ada aset Storage yang perlu diperiksa kembali:\n${storageWarnings.join('\n')}\nMemuat ulang tampilan…`
          : 'Reset selesai. ACMS sudah siap digunakan kembali. Memuat ulang tampilan…',
        storageWarnings.length ? 'warning' : ''
      );

      window.setTimeout(() => window.location.reload(), storageWarnings.length ? 1200 : 450);
    } catch (error) {
      setProgress(
        `Reset dihentikan karena terjadi masalah: ${String(error?.message || error)}\nSebagian data mungkin sudah terhapus. Muat ulang data sebelum mencoba lagi.`,
        'warning'
      );
      bridge()?.notify?.(
        'Reset aplikasi belum selesai sepenuhnya. ACMS akan dimuat ulang agar data dan tombol kembali sinkron.',
        'error',
        8000
      );
      setBusy(false);
      syncConfirmButton();

      // Best-effort recovery while session/vault are still valid.
      try { await rebuildBootstrapState(); } catch (_) {}
      window.setTimeout(() => window.location.reload(), 1200);
    }
  }

  function bind() {
    const open = el('openAppResetButton');
    const modal = el('appResetModal');
    if (!open || !modal || open.dataset.resetBound === '1') return;
    open.dataset.resetBound = '1';

    open.addEventListener('click', () => openModal().catch((error) => {
      bridge()?.notify?.(String(error?.message || error), 'error', 7000);
      closeModal();
    }));

    el('closeAppResetModalButton')?.addEventListener('click', closeModal);
    el('cancelAppResetButton')?.addEventListener('click', closeModal);
    el('appResetAppNameInput')?.addEventListener('input', syncConfirmButton);
    el('appResetNicknameInput')?.addEventListener('input', syncConfirmButton);

    const submitReset = () => {
      executeReset().catch((error) => {
        setProgress(String(error?.message || error), 'warning');
        setBusy(false);
        syncConfirmButton();
      });
    };

    el('confirmAppResetButton')?.addEventListener('click', submitReset);

    ['appResetAppNameInput', 'appResetNicknameInput'].forEach((id) => {
      el(id)?.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' || state.busy || !confirmationMatches()) return;
        event.preventDefault();
        submitReset();
      });
    });

    modal.addEventListener('click', (event) => {
      if (event.target === modal) closeModal();
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && state.open && !state.busy) closeModal();
    });

    window.addEventListener('acms:identity-appearance-saved', () => {
      if (state.open && !state.busy) {
        readSavedIdentity({ resetInputs: true }).catch(() => {});
      }
    });
  }

  window.ACMSAppResetHotfix9 = Object.freeze({
    version: VERSION,
    open: openModal
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bind, { once: true });
  } else {
    bind();
  }
})();
