// MultiVercel Core Application Logic
// 100% Client-Side with AES-GCM 256-bit encryption
(function () {
  'use strict';

  const STORAGE_KEYS = {
    MASTER_CHECK: 'mv_master_check',
    ACCOUNTS: 'mv_accounts_enc',
  };

  let masterPassword = null;
  let accounts = []; // Decrypted in-memory accounts list
  let selectedAccountFilter = 'all';
  let searchQuery = '';
  let isSyncing = false;

  // DOM Elements
  const el = {
    btnMasterKey: document.getElementById('btn-master-key'),
    masterKeyIcon: document.getElementById('master-key-icon'),
    masterKeyLabel: document.getElementById('master-key-label'),
    btnChangePassword: document.getElementById('btn-change-password'),
    securityBanner: document.getElementById('security-banner'),
    securityStatusTitle: document.getElementById('security-status-title'),
    securityStatusDesc: document.getElementById('security-status-desc'),

    btnManageAccounts: document.getElementById('btn-manage-accounts'),
    accountCount: document.getElementById('account-count'),
    btnAddAccount: document.getElementById('btn-add-account'),
    btnSyncAll: document.getElementById('btn-sync-all'),
    syncLabel: document.getElementById('sync-label'),

    statTotalProjects: document.getElementById('stat-total-projects'),
    statProjectsSub: document.getElementById('stat-projects-sub'),
    statTotalDomains: document.getElementById('stat-total-domains'),
    statTotalPageviews: document.getElementById('stat-total-pageviews'),
    statTotalVisitors: document.getElementById('stat-total-visitors'),

    accountTabs: document.getElementById('account-tabs'),
    searchInput: document.getElementById('search-input'),
    projectsContainer: document.getElementById('projects-container'),

    // Modals
    modalPassword: document.getElementById('modal-password'),
    modalPasswordTitle: document.getElementById('modal-password-title'),
    modalPasswordDesc: document.getElementById('modal-password-desc'),
    inputMasterPassword: document.getElementById('input-master-password'),
    passwordError: document.getElementById('password-error'),
    btnSubmitPassword: document.getElementById('btn-submit-password'),

    modalAddAccount: document.getElementById('modal-add-account'),
    btnLoginWebview: document.getElementById('btn-login-webview'),
    inputNewToken: document.getElementById('input-new-token'),
    inputNewName: document.getElementById('input-new-name'),
    addAccountError: document.getElementById('add-account-error'),
    btnSaveNewAccount: document.getElementById('btn-save-new-account'),

    modalManageAccounts: document.getElementById('modal-manage-accounts'),
    accountsListContent: document.getElementById('accounts-list-content'),
    btnAddAccountFromList: document.getElementById('btn-add-account-from-list'),

    modalAnalyticsDetail: document.getElementById('modal-analytics-detail'),
    analyticsProjectTitle: document.getElementById('analytics-project-title'),
    analyticsContent: document.getElementById('analytics-content'),

    btnExportBackup: document.getElementById('btn-export-backup'),
    btnImportBackup: document.getElementById('btn-import-backup'),
  };

  // ==========================================
  // 1. MASTER KEY & ENCRYPTION MANAGEMENT
  // ==========================================

  async function checkMasterPasswordState() {
    const checkPayload = localStorage.getItem(STORAGE_KEYS.MASTER_CHECK);
    if (!checkPayload) {
      // First time setup: prompt user to create master password
      showPasswordModal(true);
    } else {
      // Existing password: prompt user to unlock
      showPasswordModal(false);
    }
  }

  function showPasswordModal(isNewSetup) {
    el.modalPassword.style.display = 'flex';
    el.passwordError.style.display = 'none';
    el.inputMasterPassword.value = '';
    el.inputMasterPassword.focus();

    if (isNewSetup) {
      el.modalPasswordTitle.textContent = '🔒 Thiết Lập Master Password';
      el.modalPasswordDesc.textContent =
        'Tạo một mật khẩu chủ bí mật để mã hóa toàn bộ Vercel Token trên thiết bị này:';
      el.btnSubmitPassword.textContent = 'Tạo & Khóa Bảo Mật';
    } else {
      el.modalPasswordTitle.textContent = '🔓 Mở Khóa Master Key';
      el.modalPasswordDesc.textContent =
        'Nhập Master Password đã đặt để giải mã và sử dụng các tài khoản Vercel:';
      el.btnSubmitPassword.textContent = 'Mở Khóa';
    }
  }

  async function handlePasswordSubmit() {
    const pwd = el.inputMasterPassword.value.trim();
    if (!pwd) {
      showPasswordError('Vui lòng nhập mật khẩu');
      return;
    }

    const checkPayload = localStorage.getItem(STORAGE_KEYS.MASTER_CHECK);

    try {
      if (!checkPayload) {
        // Initial setup: encrypt marker
        const encryptedCheck = await CryptoHelper.encrypt('MULTI_VERCEL_OK', pwd);
        localStorage.setItem(STORAGE_KEYS.MASTER_CHECK, encryptedCheck);
        masterPassword = pwd;
        el.modalPassword.style.display = 'none';
        updateSecurityUI(true);
        await loadAccountsFromStorage();
        if (pendingCapturedAccount) {
          const p = pendingCapturedAccount;
          pendingCapturedAccount = null;
          await saveCapturedAccount(p.token, p.name, p.email);
        }
      } else {
        // Validate against marker
        const decrypted = await CryptoHelper.decrypt(checkPayload, pwd);
        if (decrypted === 'MULTI_VERCEL_OK') {
          masterPassword = pwd;
          el.modalPassword.style.display = 'none';
          updateSecurityUI(true);
          await loadAccountsFromStorage();
          if (pendingCapturedAccount) {
            const p = pendingCapturedAccount;
            pendingCapturedAccount = null;
            await saveCapturedAccount(p.token, p.name, p.email);
          }
        } else {
          showPasswordError('Mật khẩu không chính xác!');
        }
      }
    } catch (err) {
      showPasswordError('Mật khẩu không chính xác hoặc dữ liệu bị hỏng.');
    }
  }

  function showPasswordError(msg) {
    el.passwordError.textContent = msg;
    el.passwordError.style.display = 'block';
  }

  function lockApp() {
    masterPassword = null;
    accounts = [];
    updateSecurityUI(false);
    renderUI();
    showPasswordModal(false);
  }

  function updateSecurityUI(isUnlocked) {
    if (isUnlocked) {
      el.masterKeyIcon.textContent = '🔒';
      el.masterKeyLabel.textContent = 'Khóa Master Key';
      el.securityBanner.className = 'security-banner';
      el.securityStatusTitle.textContent = 'Bảo Mật AES-GCM 256-bit: Đã Mở Khóa';
      el.securityStatusDesc.textContent =
        'Dữ liệu token được giải mã an toàn trong RAM. 0% gửi ra ngoài máy chủ.';
    } else {
      el.masterKeyIcon.textContent = '🔓';
      el.masterKeyLabel.textContent = 'Mở Khóa';
      el.securityBanner.className = 'security-banner locked';
      el.securityStatusTitle.textContent = 'Hệ Thống Đang Bị Khóa';
      el.securityStatusDesc.textContent =
        'Các token đang ở trạng thái mã hóa. Nhập Master Password để mở khóa.';
    }
  }

  // ==========================================
  // 2. ACCOUNTS & LOCALSTORAGE
  // ==========================================

  async function loadAccountsFromStorage() {
    if (!masterPassword) return;
    const encPayload = localStorage.getItem(STORAGE_KEYS.ACCOUNTS);
    if (!encPayload) {
      accounts = [];
      renderUI();
      return;
    }

    try {
      const jsonStr = await CryptoHelper.decrypt(encPayload, masterPassword);
      accounts = JSON.parse(jsonStr || '[]');
    } catch (err) {
      console.error('Lỗi giải mã tài khoản:', err);
      accounts = [];
    }
    renderUI();
  }

  async function saveAccountsToStorage() {
    if (!masterPassword) return;
    try {
      const jsonStr = JSON.stringify(accounts);
      const encPayload = await CryptoHelper.encrypt(jsonStr, masterPassword);
      localStorage.setItem(STORAGE_KEYS.ACCOUNTS, encPayload);
    } catch (err) {
      console.error('Lỗi lưu trữ mã hóa:', err);
    }
  }

  // ==========================================
  // 3. ADD & MANAGE ACCOUNTS
  // ==========================================

  function parseTokenInput(input) {
    if (!input) return '';
    input = input.trim();
    if (input.includes('_vercel_jwt=')) {
      const match = input.match(/_vercel_jwt=([^;]+)/);
      if (match && match[1]) return match[1].trim();
    }
    return input;
  }

  let pendingCapturedAccount = null;

  async function saveCapturedAccount(token, name, email) {
    try {
      let initialProjects = [];
      let fetchedTeams = [];
      try {
        const fetched = await VercelApi.fetchAllProjects(token);
        initialProjects = fetched.projects || [];
        fetchedTeams = fetched.teams || [];
        if (fetched.user) {
          name = name || fetched.user.name || fetched.user.username;
          email = email || fetched.user.email;
        }
      } catch (e) {
        console.warn('Lỗi kéo projects ban đầu:', e);
        try {
          const v = await VercelApi.verifyToken(token);
          if (v.valid && v.user) {
            name = name || v.user.name || v.user.username;
            email = email || v.user.email;
          }
        } catch (_) {}
      }

      const accountName = name || email || 'Vercel User';
      const accountId = 'acc_' + Date.now();

      const newAccount = {
        id: accountId,
        name: accountName,
        token: token,
        email: email || '',
        username: name || '',
        projects: initialProjects,
        createdAt: Date.now(),
      };

      // Kiểm tra tránh trùng lặp tài khoản cùng token/email
      const existingIdx = accounts.findIndex(a => a.token === token || (email && a.email === email));
      if (existingIdx >= 0) {
        accounts[existingIdx] = newAccount;
      } else {
        accounts.push(newAccount);
      }

      await saveAccountsToStorage();

      if (el.modalAddAccount) el.modalAddAccount.style.display = 'none';
      renderUI();
      alert(`✓ Đã kết nối tài khoản: ${accountName}\nTìm thấy ${initialProjects.length} ứng dụng (${fetchedTeams.length} teams)!`);
    } catch (err) {
      alert('Lỗi lưu tài khoản: ' + err.message);
    }
  }

  // Tự động nhận diện token/cookie khi đăng nhập thành công từ Android WebView
  window.onVercelAuthCaptured = async (rawToken, name, email) => {
    const token = parseTokenInput(rawToken);
    if (!masterPassword) {
      pendingCapturedAccount = { token, name, email };
      checkMasterPasswordState();
      return;
    }

    await saveCapturedAccount(token, name, email);
  };

  async function handleAddAccount() {
    const rawInput = el.inputNewToken.value;
    const token = parseTokenInput(rawInput);
    const customName = el.inputNewName.value.trim();

    if (!token) {
      el.addAccountError.textContent = 'Vui lòng nhập Vercel Access Token hoặc Cookie _vercel_jwt';
      el.addAccountError.style.display = 'block';
      return;
    }

    el.btnSaveNewAccount.disabled = true;
    el.btnSaveNewAccount.textContent = 'Đang tải dự án (Cá nhân & Teams)...';
    el.addAccountError.style.display = 'none';

    try {
      const fetched = await VercelApi.fetchAllProjects(token);
      const accountName = customName || fetched.user.name || fetched.user.username || 'Vercel Account';
      const accountId = 'acc_' + Date.now();

      const newAccount = {
        id: accountId,
        name: accountName,
        token: token,
        email: fetched.user.email || '',
        username: fetched.user.username || '',
        projects: fetched.projects || [],
        createdAt: Date.now(),
      };

      accounts.push(newAccount);
      await saveAccountsToStorage();

      el.modalAddAccount.style.display = 'none';
      el.inputNewToken.value = '';
      el.inputNewName.value = '';
      renderUI();
      alert(`✓ Đã thêm tài khoản: ${accountName}\nTìm thấy ${newAccount.projects.length} ứng dụng từ ${fetched.teams.length} teams!`);
    } catch (err) {
      el.addAccountError.textContent = err.message || 'Lỗi kết nối';
      el.addAccountError.style.display = 'block';
    } finally {
      el.btnSaveNewAccount.disabled = false;
      el.btnSaveNewAccount.textContent = 'Lưu & Kết Nối';
    }
  }

  function deleteAccount(accId, name) {
    if (!confirm(`Bạn có chắc muốn xóa tài khoản "${name}"?`)) return;
    accounts = accounts.filter((a) => a.id !== accId);
    saveAccountsToStorage();
    renderUI();
    renderAccountsModalContent();
  }

  // ==========================================
  // 4. SYNCING PROJECTS & ANALYTICS
  // ==========================================

  async function syncAllAccounts() {
    if (isSyncing || accounts.length === 0 || !masterPassword) return;

    isSyncing = true;
    el.btnSyncAll.disabled = true;
    el.syncLabel.textContent = 'Đang đồng bộ...';

    let totalFound = 0;
    let syncErrors = [];

    for (let acc of accounts) {
      try {
        const fresh = await VercelApi.fetchAllProjects(acc.token);
        acc.projects = fresh.projects || [];
        totalFound += acc.projects.length;
      } catch (err) {
        syncErrors.push(`${acc.name}: ${err.message}`);
      }
    }

    await saveAccountsToStorage();
    isSyncing = false;
    el.btnSyncAll.disabled = false;
    el.syncLabel.textContent = 'Đồng bộ';
    renderUI();

    if (syncErrors.length > 0) {
      alert(`Đồng bộ xong ${totalFound} dự án. Có lỗi xảy ra:\n- ${syncErrors.join('\n- ')}`);
    } else {
      alert(`✓ Đồng bộ thành công! Tìm thấy ${totalFound} dự án từ ${accounts.length} tài khoản.`);
    }
  }

  // ==========================================
  // 5. UI RENDERING
  // ==========================================

  function renderUI() {
    el.accountCount.textContent = accounts.length;

    // Filter projects
    let allProjects = [];
    accounts.forEach((acc) => {
      (acc.projects || []).forEach((p) => {
        allProjects.push({ ...p, accountName: acc.name, accountId: acc.id, token: acc.token });
      });
    });

    // Summary calculations
    let totalDomains = 0;
    let totalPageviews = 0;
    let totalVisitors = 0;

    allProjects.forEach((p) => {
      totalDomains += (p.domains || []).length;
      if (p.analytics) {
        totalPageviews += Number(p.analytics.pageviews || 0);
        totalVisitors += Number(p.analytics.visitors || 0);
      }
    });

    el.statTotalProjects.textContent = allProjects.length;
    el.statProjectsSub.textContent = `Từ ${accounts.length} tài khoản Vercel`;
    el.statTotalDomains.textContent = totalDomains;
    el.statTotalPageviews.textContent = totalPageviews.toLocaleString();
    el.statTotalVisitors.textContent = totalVisitors.toLocaleString();

    // Render Tabs
    renderTabs();

    // Filtered Projects for display
    const filtered = allProjects.filter((p) => {
      const matchAcc = selectedAccountFilter === 'all' || p.accountId === selectedAccountFilter;
      const matchQuery =
        !searchQuery ||
        p.name.toLowerCase().includes(searchQuery) ||
        (p.domains || []).some((d) => d.toLowerCase().includes(searchQuery));
      return matchAcc && matchQuery;
    });

    renderProjectsList(filtered);
  }

  function renderTabs() {
    el.accountTabs.innerHTML = '';

    const allBtn = document.createElement('button');
    allBtn.className = `tab-btn ${selectedAccountFilter === 'all' ? 'active' : ''}`;
    allBtn.textContent = `Tất cả (${accounts.reduce(
      (sum, a) => sum + (a.projects || []).length,
      0
    )})`;
    allBtn.onclick = () => {
      selectedAccountFilter = 'all';
      renderUI();
    };
    el.accountTabs.appendChild(allBtn);

    accounts.forEach((acc) => {
      const btn = document.createElement('button');
      btn.className = `tab-btn ${selectedAccountFilter === acc.id ? 'active' : ''}`;
      btn.textContent = `${acc.name} (${(acc.projects || []).length})`;
      btn.onclick = () => {
        selectedAccountFilter = acc.id;
        renderUI();
      };
      el.accountTabs.appendChild(btn);
    });
  }

  function renderProjectsList(projects) {
    if (!masterPassword) {
      el.projectsContainer.innerHTML = `
        <div class="empty-state">
          <p>🔒 Ứng dụng đang bị khóa. Vui lòng mở khóa Master Key để xem dữ liệu.</p>
        </div>
      `;
      return;
    }

    if (accounts.length === 0) {
      el.projectsContainer.innerHTML = `
        <div class="empty-state">
          <p style="font-size: 1.1rem; font-weight: 700; color: #fff; margin-bottom: 6px;">Chưa có tài khoản Vercel nào</p>
          <p style="font-size: 0.8rem; margin-bottom: 16px;">Bấm "➕ Thêm Token" ở trên để kết nối tài khoản Vercel đầu tiên.</p>
          <button id="btn-empty-add" class="btn btn-primary">➕ Thêm Tài Khoản Vercel</button>
        </div>
      `;
      const btnEmptyAdd = document.getElementById('btn-empty-add');
      if (btnEmptyAdd) btnEmptyAdd.onclick = () => (el.modalAddAccount.style.display = 'flex');
      return;
    }

    if (projects.length === 0) {
      el.projectsContainer.innerHTML = `
        <div class="empty-state">
          <p>Không tìm thấy ứng dụng hoặc tên miền nào phù hợp.</p>
        </div>
      `;
      return;
    }

    let html = '';
    projects.forEach((p) => {
      const avatarLetters = p.name.slice(0, 2).toUpperCase();
      const domainCount = (p.domains || []).length;

      let domainsHtml = '';
      if (domainCount > 0) {
        domainsHtml = p.domains
          .map(
            (d) => `
            <div class="domain-pill">
              <span>🌐</span>
              <a href="https://${d}" target="_blank" style="color: inherit; text-decoration: none;">${d}</a>
              <button class="btn-copy" onclick="window.copyDomain('${d}')" title="Sao chép domain">📋</button>
            </div>
          `
          )
          .join('');
      } else {
        domainsHtml = '<span style="font-size: 0.72rem; color: var(--text-dim); font-style: italic;">Chưa gắn custom domain</span>';
      }

      const views = p.analytics ? p.analytics.pageviews.toLocaleString() : 'Chưa bật';
      const visitors = p.analytics ? p.analytics.visitors.toLocaleString() : '--';

      html += `
        <div class="project-card">
          <div class="project-header">
            <div class="project-info">
              <div class="project-avatar">${avatarLetters}</div>
              <div>
                <div class="project-title">
                  <span>${p.name}</span>
                  <span class="framework-badge">${p.framework || 'Node.js'}</span>
                </div>
                <div style="margin-top: 4px; display: flex; gap: 6px; align-items: center; flex-wrap: wrap;">
                  <span class="account-tag">👤 ${p.accountName}</span>
                  ${p.scopeName ? `<span style="font-size: 0.68rem; color: #a855f7; background: rgba(168, 85, 247, 0.1); padding: 2px 8px; border-radius: 999px; border: 1px solid rgba(168, 85, 247, 0.25);">🏢 ${p.scopeName}</span>` : ''}
                </div>
              </div>
            </div>

            <button class="btn btn-secondary" onclick="window.showProjectAnalytics('${p.accountId}', '${p.id}')" style="font-size: 0.75rem;">
              📊 Chi tiết
            </button>
          </div>

          <div class="domains-list">
            ${domainsHtml}
          </div>

          <div class="project-footer">
            <div class="analytics-badges">
              <div class="metric-item">
                <span>👁️ Lượt xem:</span>
                <span class="metric-value" style="color: var(--primary);">${views}</span>
              </div>
              <div class="metric-item">
                <span>👤 Khách:</span>
                <span class="metric-value" style="color: var(--accent-purple);">${visitors}</span>
              </div>
            </div>

            <a href="https://vercel.com/${p.accountName}/${p.name}" target="_blank" style="font-size: 0.72rem; color: var(--text-dim); text-decoration: none;">
              Mở trên Vercel ↗
            </a>
          </div>
        </div>
      `;
    });

    el.projectsContainer.innerHTML = html;
  }

  // ==========================================
  // 6. MODALS & EVENTS
  // ==========================================

  function renderAccountsModalContent() {
    if (accounts.length === 0) {
      el.accountsListContent.innerHTML =
        '<p style="color: var(--text-dim); text-align: center; padding: 20px;">Chưa có tài khoản nào.</p>';
      return;
    }

    let html = '';
    accounts.forEach((acc) => {
      const maskedTok = acc.token ? `${acc.token.slice(0, 4)}...${acc.token.slice(-4)}` : '';
      const count = (acc.projects || []).length;
      html += `
        <div style="padding: 12px; border-bottom: 1px solid var(--border);">
          <div style="display: flex; align-items: flex-start; justify-content: space-between; gap: 8px;">
            <div>
              <div style="font-weight: 700; font-size: 0.9rem; color: #fff;">${acc.name}</div>
              <div style="font-size: 0.75rem; color: var(--text-dim); font-family: monospace;">
                ${acc.email || acc.username} • Token: ${maskedTok}
              </div>
              <div style="font-size: 0.72rem; color: #60a5fa; margin-top: 2px;">
                ${count} ứng dụng đang theo dõi
              </div>
            </div>
            <div style="display: flex; gap: 6px; flex-wrap: wrap;">
              <button class="btn btn-secondary" onclick="window.testAccountConnection('${acc.id}')" style="font-size: 0.72rem; padding: 4px 8px;">
                🔍 Kiểm Tra
              </button>
              <button class="btn btn-secondary" onclick="window.changeAccountToken('${acc.id}')" style="font-size: 0.72rem; padding: 4px 8px;">
                ✏️ Đổi Token
              </button>
              <button class="btn btn-danger" onclick="window.removeAccount('${acc.id}', '${acc.name}')" style="font-size: 0.72rem; padding: 4px 8px;">
                Xóa
              </button>
            </div>
          </div>
          <div id="acc-test-${acc.id}" style="font-size: 0.72rem; margin-top: 6px;"></div>
        </div>
      `;
    });

    el.accountsListContent.innerHTML = html;
  }

  // Global window helpers for inline HTML events
  window.testAccountConnection = async (id) => {
    const acc = accounts.find((a) => a.id === id);
    if (!acc) return;
    const testDiv = document.getElementById(`acc-test-${id}`);
    if (testDiv) testDiv.innerHTML = '<span style="color: #60a5fa;">⏳ Đang kiểm tra Vercel API & quét các Teams...</span>';
    try {
      const fetched = await VercelApi.fetchAllProjects(acc.token);
      acc.projects = fetched.projects;
      await saveAccountsToStorage();
      renderUI();
      if (testDiv) {
        testDiv.innerHTML = `<span style="color: #4ade80;">✅ Kết nối tốt! Tìm thấy ${fetched.projects.length} ứng dụng (${fetched.teams.length} teams).</span>`;
      }
    } catch (err) {
      if (testDiv) {
        testDiv.innerHTML = `<span style="color: #f87171;">❌ Lỗi: ${err.message}. Bấm "✏️ Đổi Token" để cập nhật token chuẩn!</span>`;
      }
    }
  };

  window.changeAccountToken = async (id) => {
    const acc = accounts.find((a) => a.id === id);
    if (!acc) return;
    const newToken = prompt(`Nhập Vercel Access Token mới cho tài khoản "${acc.name}":\n(Tạo tại vercel.com/account/tokens)`, '');
    if (!newToken || !newToken.trim()) return;

    try {
      const cleanToken = parseTokenInput(newToken.trim());
      const fetched = await VercelApi.fetchAllProjects(cleanToken);
      acc.token = cleanToken;
      acc.projects = fetched.projects;
      if (fetched.user) {
        acc.email = fetched.user.email || acc.email;
      }
      await saveAccountsToStorage();
      renderUI();
      renderAccountsModalContent();
      alert(`✓ Cập nhật thành công! Tìm thấy ${fetched.projects.length} ứng dụng từ ${fetched.teams.length} teams.`);
    } catch (err) {
      alert(`❌ Lỗi token: ${err.message}`);
    }
  };

  // Global window helpers for inline HTML events
  window.copyDomain = (domain) => {
    navigator.clipboard.writeText(`https://${domain}`);
    alert(`Đã sao chép: https://${domain}`);
  };

  window.removeAccount = (id, name) => {
    deleteAccount(id, name);
  };

  window.showProjectAnalytics = (accountId, projectId) => {
    const acc = accounts.find((a) => a.id === accountId);
    if (!acc) return;
    const prj = (acc.projects || []).find((p) => p.id === projectId);
    if (!prj) return;

    el.analyticsProjectTitle.textContent = `📊 Analytics: ${prj.name}`;
    el.modalAnalyticsDetail.style.display = 'flex';

    if (!prj.analytics) {
      el.analyticsContent.innerHTML = `
        <div style="padding: 16px; background: rgba(245, 158, 11, 0.1); border: 1px solid rgba(245, 158, 11, 0.25); border-radius: 8px; color: #fbbf24; font-size: 0.8rem;">
          <strong>Chưa kích hoạt Web Analytics</strong>
          <p style="margin-top: 6px; color: var(--text-muted); line-height: 1.5;">
            Dự án này chưa kích hoạt Vercel Web Analytics. Bạn hãy vào Vercel Dashboard của dự án, chọn tab <strong>Analytics</strong> và bấm <strong>Enable</strong> để bắt đầu ghi nhận số liệu.
          </p>
          <div style="margin-top: 12px;">
            <a href="https://vercel.com/${acc.name}/${prj.name}/analytics" target="_blank" style="color: #60a5fa; text-decoration: none; font-weight: 600;">
              Mở trang Analytics trên Vercel ↗
            </a>
          </div>
        </div>
      `;
      return;
    }

    let timeseriesHtml = '';
    const ts = prj.analytics.timeseries || [];
    if (ts.length > 0) {
      const maxViews = Math.max(...ts.map((t) => t.pageviews || 1));
      timeseriesHtml = `
        <div style="margin-top: 20px;">
          <h4 style="font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--text-dim); margin-bottom: 12px;">
            Lưu lượng theo ngày (7 ngày qua)
          </h4>
          <div style="display: flex; flex-direction: column; gap: 8px;">
            ${ts
              .map((t) => {
                const pct = Math.min(100, Math.round(((t.pageviews || 0) / maxViews) * 100));
                return `
                <div style="display: flex; align-items: center; gap: 10px; font-size: 0.75rem;">
                  <span style="width: 80px; font-family: monospace; color: var(--text-muted);">${(
                    t.date || ''
                  ).slice(0, 10)}</span>
                  <div style="flex: 1; height: 10px; background: var(--border); border-radius: 999px; overflow: hidden;">
                    <div style="width: ${Math.max(5, pct)}%; height: 100%; background: linear-gradient(90deg, #3b82f6, #10b981); border-radius: 999px;"></div>
                  </div>
                  <span style="width: 60px; text-align: right; font-family: monospace; color: #fff;">${t.pageviews} views</span>
                </div>
              `;
              })
              .join('')}
          </div>
        </div>
      `;
    }

    el.analyticsContent.innerHTML = `
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 16px;">
        <div style="background: var(--bg-input); padding: 14px; border-radius: 10px; border: 1px solid var(--border);">
          <div style="font-size: 0.72rem; color: var(--text-dim);">Lượt Xem Trang (Pageviews)</div>
          <div style="font-size: 1.5rem; font-weight: 800; color: #60a5fa; margin-top: 4px;">
            ${prj.analytics.pageviews.toLocaleString()}
          </div>
        </div>
        <div style="background: var(--bg-input); padding: 14px; border-radius: 10px; border: 1px solid var(--border);">
          <div style="font-size: 0.72rem; color: var(--text-dim);">Khách Truy Cập (Visitors)</div>
          <div style="font-size: 1.5rem; font-weight: 800; color: #a855f7; margin-top: 4px;">
            ${prj.analytics.visitors.toLocaleString()}
          </div>
        </div>
      </div>

      <div style="margin-bottom: 16px;">
        <div style="font-size: 0.75rem; color: var(--text-dim); margin-bottom: 6px;">Tên miền đang theo dõi:</div>
        <div style="display: flex; flex-wrap: wrap; gap: 6px;">
          ${(prj.domains || [])
            .map(
              (d) =>
                `<span style="background: var(--bg-input); border: 1px solid var(--border); padding: 3px 8px; border-radius: 4px; font-family: monospace; font-size: 0.75rem;">${d}</span>`
            )
            .join('')}
        </div>
      </div>

      ${timeseriesHtml}
    `;
  };

  // Event Listeners
  el.btnSubmitPassword.onclick = handlePasswordSubmit;
  el.inputMasterPassword.onkeydown = (e) => {
    if (e.key === 'Enter') handlePasswordSubmit();
  };

  el.btnMasterKey.onclick = () => {
    if (masterPassword) {
      if (confirm('Khóa Master Key và ẩn dữ liệu nhạy cảm?')) {
        lockApp();
      }
    } else {
      showPasswordModal(false);
    }
  };

  el.btnChangePassword.onclick = () => {
    if (confirm('Bạn muốn đổi Master Password mới? Cần nhập mật khẩu hiện tại trước.')) {
      showPasswordModal(false);
    }
  };

  el.btnAddAccount.onclick = () => {
    if (!masterPassword) {
      showPasswordModal(false);
      return;
    }
    el.modalAddAccount.style.display = 'flex';
    el.addAccountError.style.display = 'none';
    el.inputNewToken.focus();
  };

  el.btnManageAccounts.onclick = () => {
    if (!masterPassword) {
      showPasswordModal(false);
      return;
    }
    renderAccountsModalContent();
    el.modalManageAccounts.style.display = 'flex';
  };

  el.btnAddAccountFromList.onclick = () => {
    el.modalManageAccounts.style.display = 'none';
    el.modalAddAccount.style.display = 'flex';
  };

  el.btnSaveNewAccount.onclick = handleAddAccount;
  if (el.btnLoginWebview) {
    el.btnLoginWebview.onclick = () => {
      if (typeof AndroidBridge !== 'undefined' && AndroidBridge.startVercelLogin) {
        AndroidBridge.startVercelLogin();
      } else {
        window.open('https://vercel.com/login', '_blank');
        alert('Đã mở trang đăng nhập Vercel. Sau khi đăng nhập bằng Google/Email, bạn có thể copy chuỗi Token hoặc Cookie _vercel_jwt dán vào ô bên dưới.');
      }
    };
  }
  el.btnSyncAll.onclick = syncAllAccounts;

  el.searchInput.oninput = (e) => {
    searchQuery = e.target.value.toLowerCase().trim();
    renderUI();
  };

  // Close modals
  document.querySelectorAll('[data-close]').forEach((btn) => {
    btn.onclick = () => {
      const modalId = btn.getAttribute('data-close');
      const target = document.getElementById(modalId);
      if (target) target.style.display = 'none';
    };
  });

  // Export / Import Backup
  el.btnExportBackup.onclick = () => {
    const encPayload = localStorage.getItem(STORAGE_KEYS.ACCOUNTS);
    const masterCheck = localStorage.getItem(STORAGE_KEYS.MASTER_CHECK);
    if (!encPayload) {
      alert('Chưa có dữ liệu nào để xuất sao lưu.');
      return;
    }

    const backupObj = {
      app: 'MultiVercel',
      version: '2.0.0',
      timestamp: Date.now(),
      masterCheck,
      accounts: encPayload,
    };

    const blob = new Blob([JSON.stringify(backupObj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `multivercel-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  el.btnImportBackup.onclick = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async (evt) => {
        try {
          const imported = JSON.parse(evt.target.result);
          if (imported.app !== 'MultiVercel' || !imported.accounts) {
            throw new Error('Tệp sao lưu không hợp lệ.');
          }

          if (confirm('Khôi phục bản sao lưu này? Dữ liệu hiện tại sẽ được thay thế.')) {
            localStorage.setItem(STORAGE_KEYS.ACCOUNTS, imported.accounts);
            if (imported.masterCheck) {
              localStorage.setItem(STORAGE_KEYS.MASTER_CHECK, imported.masterCheck);
            }
            alert('Khôi phục thành công! Vui lòng nhập Master Password để mở khóa.');
            lockApp();
          }
        } catch (err) {
          alert('Lỗi nhập sao lưu: ' + err.message);
        }
      };
      reader.readAsText(file);
    };
    input.click();
  };

  // Init
  checkMasterPasswordState();
})();
