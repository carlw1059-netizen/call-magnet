// ============================================================
// CallMagnet dashboard — optimised release
// Combines all fixes from both development sessions
// ============================================================

const SUPABASE_URL = '%%SUPABASE_URL%%';
const SUPABASE_ANON_KEY = '%%SUPABASE_ANON_KEY%%';
const REAL_ADMIN_EMAIL = 'car312@hotmail.com';


let sb;
let currentClient = null;
let _staffMember = null; // { id, client_id, name } when a staff member is signed in
let currentMode = 'week';
let currentOffset = 0;
let autoRefreshTimer = null;
let bookingInFlight = false;
let statsRequestId = 0;

const withTimeout = (promise, ms) => Promise.race([
  promise,
  new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))
]);

function isAccountReadOnly() {
  if (!currentClient) return true;
  if (currentClient.is_test_account) return false;
  if (currentClient.account_status === 'suspended') return true;
  if (currentClient.cancellation_scheduled) return true;
  return false;
}


function showForgot() {
  document.getElementById('loginScreen').style.display = 'none';
  document.getElementById('forgotScreen').classList.add('active');
}

function showLogin() {
  document.getElementById('forgotScreen').classList.remove('active');
  document.getElementById('loginScreen').style.display = 'flex';
  const btn = document.getElementById('loginBtn');
  btn.disabled = false;
  btn.textContent = 'Sign in';
}

function showRecovery() {
  document.getElementById('loginScreen').style.display = 'none';
  document.getElementById('forgotScreen').classList.remove('active');
  document.getElementById('dash').style.display = 'none';
  const recoveryScreen = document.getElementById('recoveryScreen');
  recoveryScreen.style.display = '';
  recoveryScreen.classList.remove('screen-fade-out');
  recoveryScreen.classList.add('active');
  document.getElementById('recoveryErrorMsg').style.display = 'none';
  document.getElementById('recoverySuccessMsg').style.display = 'none';
  document.getElementById('recoveryPassInput').value = '';
  document.getElementById('recoveryPassConfirm').value = '';
  const btn = document.getElementById('recoveryBtn');
  btn.disabled = false;
  btn.textContent = 'Update password and sign in';
  if (!document.getElementById('recoveryCancelBtn')) {
    const cancelBtn = document.createElement('button');
    cancelBtn.id = 'recoveryCancelBtn';
    cancelBtn.textContent = 'Cancel — go to login';
    cancelBtn.style.cssText = 'margin-top:12px;width:100%;padding:10px;background:transparent;border:1px solid rgba(255,255,255,0.2);color:#aaa;border-radius:8px;cursor:pointer;font-size:14px;font-family:inherit;';
    cancelBtn.onclick = async function() {
      await sb.auth.signOut();
      window.location.href = '/';
    };
    btn.parentNode.appendChild(cancelBtn);
  }
}

function toggleRecoveryPass(id) {
  const input = document.getElementById(id);
  input.type = input.type === 'password' ? 'text' : 'password';
}

async function handleRecovery() {
  const pass1 = document.getElementById('recoveryPassInput').value;
  const pass2 = document.getElementById('recoveryPassConfirm').value;
  const btn = document.getElementById('recoveryBtn');
  const errDiv = document.getElementById('recoveryErrorMsg');
  const okDiv = document.getElementById('recoverySuccessMsg');
  errDiv.style.display = 'none';
  okDiv.style.display = 'none';

  if (pass1.length < 6) {
    errDiv.textContent = 'Password must be at least 6 characters.';
    errDiv.style.display = 'block';
    return;
  }
  if (pass1 !== pass2) {
    errDiv.textContent = 'Passwords do not match.';
    errDiv.style.display = 'block';
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Updating...';

  try {
    const { error } = await sb.auth.updateUser({ password: pass1 });
    if (error) {
      errDiv.textContent = error.message;
      errDiv.style.display = 'block';
      btn.disabled = false;
      btn.textContent = 'Update password and sign in';
      return;
    }

    const { data: { session: recoverySession } } = await sb.auth.getSession();
    okDiv.style.display = 'block';
    let cleared = false;
    if (recoverySession?.access_token) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const r = await fetch(SUPABASE_URL + '/functions/v1/clear-must-change-password', {
            method: 'POST',
            headers: { 'Authorization': 'Bearer ' + recoverySession.access_token },
          });
          if (r.ok) { cleared = true; break; }
        } catch (_) {}
      }
    }
    if (!cleared) {
      okDiv.textContent = 'Password updated — if you have trouble logging in next time, please contact support.';
      console.error('clear-must-change-password: failed after 2 attempts');
    }
    setTimeout(() => { window.location.href = '/'; }, 1500);
  } catch (e) {
    errDiv.textContent = 'Network error. Try again.';
    errDiv.style.display = 'block';
    btn.disabled = false;
    btn.textContent = 'Update password and sign in';
  }
}

function togglePassword() {
  const input = document.getElementById('passwordInput');
  input.type = input.type === 'password' ? 'text' : 'password';
}

async function handleAuth() {
  const email    = document.getElementById('emailInput').value.trim();
  const password = document.getElementById('passwordInput').value;
  const btn      = document.getElementById('loginBtn');
  const errDiv   = document.getElementById('errorMsg');
  errDiv.style.display = 'none';
  if (!email || !password) {
    errDiv.textContent = 'Enter your email and password.';
    errDiv.style.display = 'block';
    return;
  }
  btn.disabled = true;
  btn.textContent = 'Signing in...';
  try {
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) {
      errDiv.textContent = error.message;
      errDiv.style.display = 'block';
    } else {
      await crossFadeToDashboard(data.user, document.getElementById('loginScreen'));
    }
  } catch (e) {
    errDiv.textContent = 'Network error. Check your connection and try again.';
    errDiv.style.display = 'block';
  } finally {
    btn.disabled = false;
    btn.textContent = 'Sign in';
  }
}

async function handleReset() {
  const email = document.getElementById('resetEmailInput').value.trim();
  const btn = document.getElementById('resetBtn');
  const errDiv = document.getElementById('resetErrorMsg');
  errDiv.style.display = 'none';
  btn.disabled = true;
  btn.textContent = 'Sending...';
  try {
    const { error: resetErr } = await sb.auth.resetPasswordForEmail(email, {
      redirectTo: 'https://app.callmagnet.com.au/reset-password',
    });
    if (resetErr) {
      errDiv.textContent = 'Could not send reset email. Try again.';
      errDiv.style.display = 'block';
    } else {
      document.getElementById('resetSuccessMsg').style.display = 'block';
    }
  } catch (e) {
    errDiv.textContent = 'Network error. Try again.';
    errDiv.style.display = 'block';
  }
  btn.disabled = false;
  btn.textContent = 'Send reset link';
}

async function handleLogout() {
  stopAutoRefresh();
  if (mmRefreshInterval !== null) { clearInterval(mmRefreshInterval); mmRefreshInterval = null; }
  currentClient = null;
  _staffMember = null;
  document.getElementById('dash').classList.remove('staff-view');
  try { localStorage.removeItem('cm_client_cache'); } catch (e) {}
  document.getElementById('dash').style.display = 'none';
  const loginScreen = document.getElementById('loginScreen');
  loginScreen.style.display = 'flex';
  document.getElementById('emailInput').value    = '';
  document.getElementById('passwordInput').value = '';
  document.getElementById('errorMsg').style.display = 'none';
  const btn = document.getElementById('loginBtn');
  btn.disabled = false;
  btn.textContent = 'Sign in';
  try { await sb.auth.signOut(); } catch (e) { console.warn('signOut error:', e); }
  // Fresh page so nothing from the last business (name, tiles, banners) is left behind (Carl, 19 Dec).
  location.reload();
}

function showTermsModal() { document.getElementById('termsModal').classList.add('open'); }
function hideTermsModal() { document.getElementById('termsModal').classList.remove('open'); }

async function acceptTerms() {
  if (!currentClient) return;
  const btn = document.getElementById('acceptTermsBtn');
  const errDiv = document.getElementById('termsErrorMsg');
  errDiv.style.display = 'none';
  btn.disabled = true;
  btn.textContent = 'Saving...';
  try {
    const now = new Date().toISOString();
    const { error } = await sb.from('clients')
      .update({ terms_accepted: true, terms_accepted_at: now })
      .eq('id', currentClient.id);
    if (error) {
      errDiv.textContent = 'Could not save. Try again or email hello@callmagnet.com.au';
      errDiv.style.display = 'block';
      btn.disabled = false;
      btn.textContent = 'I agree — continue to dashboard';
      return;
    }
    currentClient.terms_accepted = true;
    currentClient.terms_accepted_at = now;
    hideTermsModal();
  } catch (e) {
    errDiv.textContent = 'Network error. Try again.';
    errDiv.style.display = 'block';
    btn.disabled = false;
    btn.textContent = 'I agree — continue to dashboard';
  }
}

async function crossFadeToDashboard(user, fromEl) {
  const dashEl = document.getElementById('dash');
  const skeletonEl = document.querySelector('.dashboard-skeleton');
  // Try to show cached client data instantly so skeleton disappears before fetch
  try {
    const cached = localStorage.getItem('cm_client_cache');
    if (cached) {
      const c = JSON.parse(cached);
      const sameUser = !!(c.email && user && user.email && c.email.toLowerCase() === user.email.toLowerCase());
      if (!c.vertical || !sameUser) {
        localStorage.removeItem('cm_client_cache');
      } else {
        currentClient = c;
        const bizEl = document.getElementById('bizNameLarge');
        if (bizEl) bizEl.textContent = c.business_name || '';
        if (skeletonEl) skeletonEl.style.display = 'none';
        const mainEl2 = dashEl.querySelector('.main');
        if (mainEl2) mainEl2.style.display = '';
        try { renderTilesForMode(getDashboardMode()); } catch(e) {}
        loadMiddleManSection().catch(() => {});
      }
    }
  } catch(e) {}
  const mainEl = dashEl.querySelector('.main');
  const fromHadActive = fromEl ? fromEl.classList.contains('active') : false;
  let hideFromTimer = null;

  const revert = () => {
    if (hideFromTimer) clearTimeout(hideFromTimer);
    if (fromEl) {
      fromEl.classList.remove('screen-fade-out');
      fromEl.style.display = '';
      if (fromHadActive) fromEl.classList.add('active');
    }
    dashEl.style.display = 'none';
    dashEl.classList.remove('screen-fade-in');
    if (skeletonEl) skeletonEl.style.display = 'none';
    if (mainEl) mainEl.style.display = '';
  };

  if (fromEl) fromEl.classList.add('screen-fade-out');

  let loadDone = false;

  setTimeout(() => {
    const hasCachedContent = !!localStorage.getItem('cm_client_cache');
    if (!hasCachedContent && !loadDone) {
      if (mainEl) mainEl.style.display = 'none';
      if (skeletonEl) skeletonEl.style.display = 'block';
    }
    dashEl.classList.add('screen-fade-in');
    dashEl.style.display = 'block';
  }, 50);

  hideFromTimer = setTimeout(() => {
    if (fromEl) {
      fromEl.classList.remove('screen-fade-out');
      fromEl.classList.remove('active');
      fromEl.style.display = 'none';
    }
    dashEl.classList.remove('screen-fade-in');
  }, 400);

  try {
    const ok = await loadDashboard(user, { skipScreenSwap: true });
    loadDone = true;
    if (!ok) {
      revert();
      return false;
    }
    dashEl.style.display = 'block';
    dashEl.classList.add('screen-fade-in');
    if (skeletonEl) skeletonEl.style.display = 'none';
    if (mainEl) mainEl.style.display = '';
    return true;
  } catch (err) {
    loadDone = true;
    revert();
    throw err;
  }
}

// Staff members have no clients row. Find their staff row, then the client they work for.
// Returns the client record (and sets _staffMember), or null if this login is not staff.
async function loadStaffClient(user) {
  try {
    const { data: staffRows } = await withTimeout(
      sb.from('staff').select('id, client_id, name').eq('id', user.id).limit(1), 8000);
    const staff = staffRows && staffRows[0];
    if (!staff) return null;
    const { data: rows } = await withTimeout(
      sb.from('clients').select('*').eq('id', staff.client_id).limit(1), 8000);
    if (!rows || !rows[0]) return null;
    _staffMember = staff;
    return rows[0];
  } catch (e) {
    console.warn('staff lookup failed', e);
    return null;
  }
}

async function loadDashboard(user, opts = {}) {
  if (user.email && user.email.toLowerCase() === REAL_ADMIN_EMAIL.toLowerCase()) {
    currentClient = null;
    _isAdminCached = true;
    _adminUserEmail = user.email;
    refreshAdminFab();
    renderTilesForMode(getDashboardMode()); // universal look for admin too
    if (!opts.skipScreenSwap) {
      document.getElementById('loginScreen').style.display = 'none';
      document.getElementById('dash').style.display = 'block';
    }
    setTimeout(maybeShowInstallBanner, 1500);
    return true;
  }
  const demoQuery = user.email === 'demo@callmagnet.com.au'
    ? sb.from('clients').select('*').eq('email', user.email).eq('demo_active', true).limit(1)
    : sb.from('clients').select('*').eq('email', user.email).limit(1);
  console.log('[CM-DEBUG] login email:', JSON.stringify(user.email));
  console.time('client-fetch');
  let clients, error;
  try {
    ({ data: clients, error } = await withTimeout(demoQuery, 8000));
  } catch (_) {
    console.timeEnd('client-fetch');
    try {
      const cached = localStorage.getItem('cm_client_cache');
      if (cached) {
        const c = JSON.parse(cached);
        if (c.vertical && c.email && user.email && c.email.toLowerCase() === user.email.toLowerCase()) return true;
      }
    } catch(e) {}
    const errEl = document.getElementById('errorMsg');
    if (errEl) {
      errEl.innerHTML = 'Connection slow — <span style="text-decoration:underline;cursor:pointer" onclick="window.location.reload()">tap to retry</span>';
      errEl.style.display = 'block';
    }
    const btn = document.getElementById('loginBtn');
    if (btn) { btn.disabled = false; btn.textContent = 'Sign in'; }
    return false;
  }
  console.timeEnd('client-fetch');

  console.log('[CM-DEBUG] query result:', JSON.stringify({ error, clientCount: clients ? clients.length : 'null' }));
  _staffMember = null;
  if (error || !clients || clients.length === 0) {
    // Not an owner — check whether this login is a staff member
    const staffClient = await loadStaffClient(user);
    if (!staffClient) {
      document.getElementById('errorMsg').innerHTML = 'Access denied. <button type="button" class="logout-btn" onclick="handleLogout()">Sign out</button>';
      document.getElementById('errorMsg').style.display = 'block';
      const btn = document.getElementById('loginBtn');
      btn.disabled = false;
      btn.textContent = 'Sign in';
      return false;
    }
    clients = [staffClient];
  }

  currentClient = clients[0];
  if (!_staffMember) {
    try { localStorage.setItem('cm_client_cache', JSON.stringify(clients[0])); } catch(e) {}
  }
  // Styles per business (Carl, 21 Dec): switch ON = this owner gets the style menu (index.html)
  if (clients[0].styles_on && !_staffMember && window.cmStylesOn) window.cmStylesOn();

  // Staff view: only Customer requests + Sign out (owner-only parts hidden in dashboard.css)
  document.getElementById('dash').classList.toggle('staff-view', !!_staffMember);
  const staffWelcomeEl = document.getElementById('staffWelcome');
  if (staffWelcomeEl) staffWelcomeEl.textContent = _staffMember ? 'Welcome, ' + _staffMember.name : '';

  if (currentClient.must_change_password && !_staffMember) {
    await sb.auth.resetPasswordForEmail(currentClient.email, {
      redirectTo: 'https://app.callmagnet.com.au/reset-password',
    });
    document.getElementById('errorMsg').textContent =
      'Welcome! You need to set up your password before logging in. Check your email for a setup link — it expires in 60 minutes.';
    document.getElementById('errorMsg').style.display = 'block';
    const loginBtn = document.getElementById('loginBtn');
    if (loginBtn) { loginBtn.disabled = false; loginBtn.textContent = 'Sign in'; }
    await sb.auth.signOut();
    return false;
  }

  cmOneSignalLogin(false);

  if (!opts.skipScreenSwap) {
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('dash').style.display = 'block';
  }

  if (!currentClient.terms_accepted && !_staffMember) showTermsModal();

  if (currentClient.account_status === 'suspended' && !currentClient.is_test_account) {
    document.getElementById('suspensionBanner').classList.add('active');
  }
  if (currentClient.cancellation_scheduled && !currentClient.is_test_account) {
    const endDate = new Date(currentClient.cancelled_at);
    endDate.setDate(endDate.getDate() + 30);
    document.getElementById('cancellationEndDate').textContent =
      endDate.toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' });
    document.getElementById('cancellationBanner').classList.add('active');
  }

  document.getElementById('bizNameLarge').textContent = currentClient.business_name;
  document.title = currentClient.business_name + ' — CallMagnet';

  if (currentClient.date_of_birth) {
    const parts = String(currentClient.date_of_birth).split('-');
    if (parts.length >= 3) {
      const dobMonth = parseInt(parts[1], 10) - 1;
      const dobDay = parseInt(parts[2].slice(0, 2), 10);
      const today = new Date();
      if (dobDay === today.getDate() && dobMonth === today.getMonth()) {
        document.getElementById('birthdayBizName').textContent = currentClient.business_name;
        document.getElementById('birthdayBanner').style.display = 'block';
      }
    }
  }

  if (currentClient.subscription_start) {
    const days = renewalDays(currentClient, new Date());
    document.getElementById('renewalValue').textContent = days <= 0 ? 'Today' : days === 1 ? 'Tomorrow' : days + ' days';
  }

  setTimeout(maybeShowInstallBanner, 1500);
  refreshVerticalToggleVisibility();
  renderTilesForMode(getDashboardMode());
  loadStats().catch(e => console.error('loadStats failed during login', e));
  startAutoRefresh();
  return true;
}

// Days until the next renewal. While a free period runs: days to its end. After it (or with none):
// monthly, on the day the free period ended, or else the start day. Before 21 Dec an ended free period said "Today" forever (Carl).
function renewalDays(client, today) {
  const trialEnd = client.free_period_ends_at ? new Date(client.free_period_ends_at) : null;
  if (trialEnd && trialEnd > today) return Math.ceil((trialEnd - today) / 86400000);
  const dayOfMonth = (trialEnd || new Date(client.subscription_start)).getDate();
  let renewal = new Date(today.getFullYear(), today.getMonth(), dayOfMonth);
  if (renewal <= today) renewal.setMonth(renewal.getMonth() + 1);
  return Math.ceil((renewal - today) / 86400000);
}

function startAutoRefresh() {
  stopAutoRefresh();
  autoRefreshTimer = setInterval(async () => {
    if (currentClient && document.visibilityState === 'visible') {
      await loadStats();
    }
  }, 30000);
}

function stopAutoRefresh() {
  if (autoRefreshTimer) {
    clearInterval(autoRefreshTimer);
    autoRefreshTimer = null;
  }
}

document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState === 'visible' && currentClient) {
    await loadStats();
  }
});

function getPeriodBounds(mode, offset) {
  const now = new Date();
  let start, end, label;
  if (mode === 'week') {
    const day = now.getDay();
    const monday = new Date(now);
    monday.setDate(now.getDate() - ((day + 6) % 7) + (offset * 7));
    monday.setHours(0, 0, 0, 0);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    sunday.setHours(23, 59, 59, 999);
    start = monday; end = sunday;
    const opts = { day: 'numeric', month: 'short' };
    label = monday.toLocaleDateString('en-AU', opts) + ' — ' + sunday.toLocaleDateString('en-AU', opts);
  } else {
    const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    start = new Date(d.getFullYear(), d.getMonth(), 1); start.setHours(0, 0, 0, 0);
    end = new Date(d.getFullYear(), d.getMonth() + 1, 0); end.setHours(23, 59, 59, 999);
    label = d.toLocaleDateString('en-AU', { month: 'long', year: 'numeric' });
  }
  return { start, end, label };
}

function setMode(mode) {
  currentMode = mode;
  currentOffset = 0;
  document.getElementById('toggleWeek').classList.toggle('active', mode === 'week');
  document.getElementById('toggleMonth').classList.toggle('active', mode === 'month');
  document.getElementById('nextBtn').disabled = true;
  loadStats();
}

function navigate(dir) {
  currentOffset += dir;
  document.getElementById('nextBtn').disabled = currentOffset >= 0;
  loadStats();
}

async function handleRefresh() {
  const btn = document.getElementById('refreshBtn');
  const icon = document.getElementById('refreshIcon');
  if (btn.disabled) return;
  btn.disabled = true;
  icon.classList.add('spinning');
  try {
    await loadStats();
  } finally {
    icon.classList.remove('spinning');
    btn.disabled = false;
  }
}

async function loadStats() {
  if (!currentClient) return;

  const myRequestId = ++statsRequestId;

  try {
    const { data: fresh } = await sb
      .from('clients')
      .select('*')
      .eq('id', currentClient.id)
      .single();
    if (fresh && myRequestId === statsRequestId) currentClient = fresh;
  } catch (e) {
    console.warn('client refresh failed, using cached', e);
  }

  if (myRequestId !== statsRequestId) return;

  const { start, end, label } = getPeriodBounds(currentMode, currentOffset);
  document.getElementById('periodLabelText').textContent = label;

  const clientId = currentClient.id;
  const startIso = start.toISOString();
  const endIso = end.toISOString();

  let effectiveStart = startIso;
  if (currentClient.reset_date) {
    const rd = new Date(currentClient.reset_date);
    if (rd > start) effectiveStart = rd.toISOString();
  }

  const monthStartIso = melbourneStartOfMonthUtcIso();
  const todayStartIso = melbourneStartOfTodayUtcIso();
  // For link-taps-today: respect reset_date if it occurred today (take whichever is later)
  const tapsTodayStart = effectiveStart > todayStartIso ? effectiveStart : todayStartIso;

  let smsRes, clickRes, bookRes, monthSmsRes, tapsTodayRes;
  try {
    [smsRes, clickRes, bookRes, monthSmsRes, tapsTodayRes] = await Promise.all([
      sb.from('sms_events').select('id', { count: 'exact' }).eq('client_id', clientId).gte('received_at', effectiveStart).lte('received_at', endIso),
      sb.from('link_clicks').select('id', { count: 'exact' }).eq('client_id', clientId).gte('clicked_at', effectiveStart).lte('clicked_at', endIso).is('intent', null).eq('dismissed', false).eq('source', 'phone'),
      sb.from('bookings').select('id', { count: 'exact' }).eq('client_id', clientId).gte('booked_at', effectiveStart).lte('booked_at', endIso),
      sb.from('sms_events').select('id', { count: 'exact' }).eq('client_id', clientId).gte('received_at', monthStartIso),
      sb.from('link_clicks').select('id', { count: 'exact' }).eq('client_id', clientId).gte('clicked_at', tapsTodayStart).is('intent', null).eq('dismissed', false).eq('source', 'phone')
    ]);
  } catch (e) {
    console.error('stats load failed', e);
    return;
  }

  if (myRequestId !== statsRequestId) return;

  const smsCount = smsRes.count || 0;
  const clickCount = clickRes.count || 0;
  const bookCount = bookRes.count || 0;
  const monthSms = monthSmsRes.count || 0;
  const tapsTodayCount = tapsTodayRes.count || 0;

  document.getElementById('smsCount').textContent = smsCount;
  document.getElementById('clickCount').textContent = clickCount;
  document.getElementById('bookingCount').textContent = bookCount;

  const conv = smsCount > 0 ? Math.round((clickCount / smsCount) * 100) + '%' : '—';
  document.getElementById('convRate').textContent = conv;

  const avgJob = currentClient.avg_job_value || 0;
  let revenue = 0, heroSub = '';

  if (clickCount > 0 && bookCount > 0) {
    const realConv = bookCount / clickCount;
    revenue = Math.round(clickCount * avgJob * realConv);
    heroSub = 'Real conversion rate: ' + Math.round(realConv * 100) + '%';
  } else if (clickCount > 0) {
    revenue = Math.round(clickCount * avgJob * 0.62);
    heroSub = 'Estimated conversion (62%)';
  } else if (bookCount > 0) {
    revenue = Math.round(bookCount * avgJob);
    heroSub = bookCount + ' bookings × $' + avgJob + ' avg';
  }

  if (avgJob === 0 && (smsCount > 0 || bookCount > 0)) {
    heroSub = 'Set your average job value to see revenue';
  }

  const isFullyEmpty = smsCount === 0 && bookCount === 0 && clickCount === 0;
  const heroValueEl = document.getElementById('heroValue');
  if (isFullyEmpty) {
    heroValueEl.innerHTML = '<span style="font-size: 22px; font-weight: 400; opacity: 0.55; letter-spacing: 0;">Your first booking will appear here</span>';
    document.getElementById('heroSub').textContent = '';
  } else {
    heroValueEl.textContent = '$' + revenue.toLocaleString();
    document.getElementById('heroSub').textContent = heroSub;
  }
  document.getElementById('demoBanner').style.display = isFullyEmpty ? 'block' : 'none';

  updateSmsCounter(monthSms);

  const smsIncluded = currentClient.sms_included || 50;
  const overage = Math.max(0, monthSms - smsIncluded);
  if (overage > 0) {
    document.getElementById('overageRow').style.display = 'flex';
    renderOverageDisplay((overage * 0.10).toFixed(2));
  } else {
    document.getElementById('overageRow').style.display = 'none';
  }

  if (currentClient.middle_man_enabled) {
    loadMiddleManSection().catch(e => console.warn('MM section load failed', e));
    if (mmRefreshInterval === null) {
      mmRefreshInterval = setInterval(() => loadMiddleManSection(), 30000);
    }
  }

  await loadActivity(clientId, effectiveStart, endIso, myRequestId);
}

// is_admin flag lives on auth.users.raw_app_meta_data and is mirrored into
// the JWT session at sign-in. We cache the boolean on auth-state-change so
// downstream call sites (renderTilesForMode, vertical toggle visibility,
// etc.) can read it synchronously.
let _isAdminCached = false;
let _adminUserEmail = '';

function isAdminToggleUser() {
  return _isAdminCached === true;
}

function refreshAdminFab() {
  // Gate admin UI on both the is_admin flag AND the real admin email.
  // This prevents the test account (which shares is_admin=true) from seeing
  // the admin FAB and sidebar.
  const showAdmin = _isAdminCached === true && _adminUserEmail.toLowerCase() === REAL_ADMIN_EMAIL;
  const fab = document.getElementById('adminFab');
  if (fab) fab.style.display = showAdmin ? 'flex' : 'none';
  const sidebar = document.getElementById('adminSidebar');
  if (sidebar) sidebar.classList.toggle('visible', showAdmin);
  // Toggle class on #dash so the topbar-logo shifts right (eliminates the "T"
  // bleed — see CSS comment above .admin-sidebar-open rule).
  const dash = document.getElementById('dash');
  if (dash) dash.classList.toggle('admin-sidebar-open', showAdmin);
  if (showAdmin) {
    if (sidebar && !sidebar.dataset.adminLinksInjected) {
      const sidebarLinks = `
      <a href="/admin/onboard.html" class="dash-admin-sidebar-link">Onboard new client</a>
      <a href="/admin/clients.html" class="dash-admin-sidebar-link">Manage clients</a>
      <a href="/admin/middle-man.html" class="dash-admin-sidebar-link desktop-only-nav">Middle Man</a>
    `;
      sidebar.insertAdjacentHTML('afterbegin', sidebarLinks);
      sidebar.dataset.adminLinksInjected = 'true';
    }
    const panel = document.getElementById('adminPanel');
    if (panel && !panel.dataset.adminLinksInjected) {
      const panelSection = panel.querySelector('.admin-panel-section');
      if (panelSection) {
        const panelLinks = `
        <a href="/admin/onboard.html" class="admin-panel-link">Onboard new client</a>
        <a href="/admin/clients.html" class="admin-panel-link">Manage clients</a>
        <a href="/admin/middle-man.html" class="admin-panel-link desktop-only-nav">Middle Man</a>
      `;
        panelSection.insertAdjacentHTML('afterbegin', panelLinks);
        panel.dataset.adminLinksInjected = 'true';
      }
    }
  }
}


// Universal look (Carl, 18 Dec): every account gets the restaurant (tiles) look.
function getDashboardMode() {
  return 'restaurant';
}

function setDashboardMode(mode) {
  if (mode !== 'restaurant' && mode !== 'hairdresser') return;
  try { localStorage.setItem('dashboardMode', mode); } catch (e) { /* no-op */ }
  renderTilesForMode(mode);
  if (currentClient && currentClient.middle_man_enabled) {
    loadMiddleManSection();
  }
  if (isAdminToggleUser() && currentClient) {
    const dbVertical = mode === 'restaurant' ? 'restaurant' : 'barber';
    const toggle = document.getElementById('verticalToggle');
    if (toggle) toggle.classList.add('vt-saving');
    sb.from('clients')
      .update({ vertical: dbVertical })
      .eq('id', currentClient.id)
      .then(({ error }) => {
        if (error) console.error('[toggle] vertical update failed:', error.message);
        else console.log('[toggle] clients.vertical →', dbVertical);
        if (toggle) toggle.classList.remove('vt-saving');
      });
  }
}

function renderTilesForMode(mode) {
  const hg = document.getElementById('hairdresserMetrics');
  const lbr = document.querySelector('.log-booking-row');
  const vtR = document.getElementById('vtRestaurant');
  const vtH = document.getElementById('vtHairdresser');
  const hero = document.querySelector('.hero');
  // Hide MM section when switching away from restaurant (re-shown by loadMiddleManSection)
  if (mode !== 'restaurant') {
    const mmSec = document.getElementById('mmSection');
    if (mmSec) mmSec.classList.remove('visible');
    const mmBioSec = document.getElementById('mmBioSection');
    if (mmBioSec) mmBioSec.classList.remove('visible');
    if (mmRefreshInterval !== null) {
      clearInterval(mmRefreshInterval);
      mmRefreshInterval = null;
    }
  }
  if (mode === 'restaurant') {
    if (hg) hg.style.display = 'none';
    if (lbr) lbr.style.display = 'none';
    if (hero) hero.style.display = 'none';
    if (vtR) vtR.classList.add('active');
    if (vtH) vtH.classList.remove('active');
  } else {
    if (hg) hg.style.display = 'grid';
    if (lbr) lbr.style.display = 'flex';
    if (hero) hero.style.display = 'block';
    if (vtR) vtR.classList.remove('active');
    if (vtH) vtH.classList.add('active');
  }

  // ── Universal look: Refresh, period arrows and Week/Month are hidden for every account ──
  document.getElementById('refreshBtn')?.classList.add('hidden');
  document.getElementById('periodNav')?.classList.add('hidden');
  document.getElementById('toggleRow')?.classList.add('hidden');
}

// Universal look: the restaurant/hairdresser switch is never shown.
function refreshVerticalToggleVisibility() {
  document.getElementById('verticalToggle')?.classList.remove('visible');
}

// Mel-local start-of-today as UTC ISO. Offset is recomputed each call so AEST/AEDT
// transitions don't quietly drift the boundary.
function melbourneStartOfTodayUtcIso() {
  const now = new Date();
  const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Melbourne', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const melHm = new Intl.DateTimeFormat('en-GB', { timeZone: 'Australia/Melbourne', hour: '2-digit', minute: '2-digit', hour12: false }).format(now);
  const utcHm = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', hour: '2-digit', minute: '2-digit', hour12: false }).format(now);
  const [mh, mm] = melHm.split(':').map(Number);
  const [uh, um] = utcHm.split(':').map(Number);
  let offsetMin = (mh * 60 + mm) - (uh * 60 + um);
  if (offsetMin < -720) offsetMin += 1440;
  if (offsetMin > 720)  offsetMin -= 1440;
  return new Date(Date.parse(ymd + 'T00:00:00Z') - offsetMin * 60000).toISOString();
}

// C9: midnight on the 1st of this month, Melbourne time, as UTC ISO.
// Offset is sampled on the 1st itself, so a DST switch later in the month won't drift it.
function melbourneStartOfMonthUtcIso() {
  const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Melbourne', year: 'numeric', month: '2-digit' }).format(new Date()) + '-01';
  const sampleMelHour = parseInt(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Australia/Melbourne', hour: '2-digit', hour12: false
  }).format(new Date(Date.parse(ymd + 'T12:00:00Z'))), 10);
  return new Date(Date.parse(ymd + 'T00:00:00Z') - (sampleMelHour - 12) * 3600000).toISOString();
}

// Most recent Monday 5pm Melbourne as UTC ISO. The "week" for $-recovered resets here.
// If today is Mon before 5pm, returns last Monday 5pm; otherwise this week's Monday 5pm.
// Offset is sampled for the target date, so a DST switch between now and target won't drift.
function melbourneMostRecentMonday5pmUtcIso() {
  const now = new Date();
  const np = {};
  const nowFmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Australia/Melbourne',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', hour12: false, weekday: 'short'
  });
  for (const p of nowFmt.formatToParts(now)) {
    if (p.type !== 'literal') np[p.type] = p.value;
  }
  const dayMap = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };
  const dow = dayMap[np.weekday];
  const hourMel = parseInt(np.hour, 10);
  const daysBack = (dow === 1) ? (hourMel >= 17 ? 0 : 7) : (dow - 1);

  const baseUtc = Date.UTC(parseInt(np.year, 10), parseInt(np.month, 10) - 1, parseInt(np.day, 10));
  const tDate = new Date(baseUtc - daysBack * 86400000);
  const tYmd = tDate.getUTCFullYear() + '-' +
               String(tDate.getUTCMonth() + 1).padStart(2, '0') + '-' +
               String(tDate.getUTCDate()).padStart(2, '0');

  // Sample 12:00 UTC of target date; Mel sees 22:00 (AEST) or 23:00 (AEDT) — same calendar date.
  const sample = new Date(Date.parse(tYmd + 'T12:00:00Z'));
  const sampleMelHour = parseInt(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Australia/Melbourne', hour: '2-digit', hour12: false
  }).format(sample), 10);
  const offsetHours = sampleMelHour - 12;

  return new Date(Date.parse(tYmd + 'T17:00:00Z') - offsetHours * 3600000).toISOString();
}

function updateSmsCounter(count) {
  const row = document.getElementById('smsOdomRow');
  if (count > 999) {
    row.innerHTML = '<div class="sms-overflow">' + count.toLocaleString() + '</div>';
    return;
  }
  if (!document.getElementById('odom-2')) {
    row.innerHTML =
      '<div class="odometer">' +
      '<div class="odometer-cell" id="odom-2"><span class="old">0</span><span class="new">0</span></div>' +
      '<div class="odometer-sep"></div>' +
      '<div class="odometer-cell" id="odom-1"><span class="old">0</span><span class="new">0</span></div>' +
      '<div class="odometer-sep"></div>' +
      '<div class="odometer-cell" id="odom-0"><span class="old">0</span><span class="new">0</span></div>' +
      '</div>';
  }
  const str = String(count).padStart(3, '0');
  ['odom-2','odom-1','odom-0'].forEach((id, i) => {
    const cell = document.getElementById(id);
    if (!cell) return;
    const newDigit = str[i];
    const oldSpan = cell.querySelector('.old');
    const newSpan = cell.querySelector('.new');
    if (oldSpan && oldSpan.textContent !== newDigit) {
      newSpan.textContent = newDigit;
      cell.classList.add('rolling');
      setTimeout(() => { oldSpan.textContent = newDigit; cell.classList.remove('rolling'); }, 350);
    }
  });
}

function renderOverageDisplay(dollarStr) {
  const overageOdom = document.getElementById('overageOdom');
  const numericValue = parseFloat(dollarStr);
  if (numericValue > 99.99) {
    overageOdom.innerHTML = '<div class="overage-overflow">$' + dollarStr + '</div>';
    return;
  }
  if (!document.getElementById('ov-3')) {
    overageOdom.innerHTML =
      '<div class="odometer-prefix">$</div>' +
      '<div class="odometer-cell" id="ov-3"><span class="old">0</span><span class="new">0</span></div>' +
      '<div class="odometer-sep"></div>' +
      '<div class="odometer-cell" id="ov-2"><span class="old">0</span><span class="new">0</span></div>' +
      '<div class="odometer-sep"></div>' +
      '<div class="odometer-cell" id="ov-1"><span class="old">0</span><span class="new">0</span></div>' +
      '<div class="odometer-sep"></div>' +
      '<div class="odometer-cell" id="ov-0"><span class="old">0</span><span class="new">0</span></div>';
    overageOdom.className = 'odometer';
  }
  const cleaned = dollarStr.replace('.', '').padStart(4, '0');
  ['ov-3','ov-2','ov-1','ov-0'].forEach((id, i) => {
    const cell = document.getElementById(id);
    if (!cell) return;
    const newDigit = cleaned[i] || '0';
    const oldSpan = cell.querySelector('.old');
    const newSpan = cell.querySelector('.new');
    if (oldSpan && newSpan && oldSpan.textContent !== newDigit) {
      newSpan.textContent = newDigit;
      cell.classList.add('rolling');
      setTimeout(() => { oldSpan.textContent = newDigit; cell.classList.remove('rolling'); }, 350);
    }
  });
}

async function loadActivity(clientId, startIso, endIso, parentRequestId) {
  const card = document.getElementById('activityCard');
  if (!card) return;
  let smsRes, clickRes, bookRes;
  try {
    [smsRes, clickRes, bookRes] = await Promise.all([
      sb.from('sms_events').select('customer_number,received_at').eq('client_id', clientId).gte('received_at', startIso).lte('received_at', endIso).order('received_at', { ascending: false }).limit(30),
      sb.from('link_clicks').select('customer_number,created_at').eq('client_id', clientId).eq('source', 'phone').gte('created_at', startIso).lte('created_at', endIso).order('created_at', { ascending: false }).limit(30),
      sb.from('bookings').select('id,booked_at,source').eq('client_id', clientId).gte('booked_at', startIso).lte('booked_at', endIso).order('booked_at', { ascending: false }).limit(30)
    ]);
  } catch (e) {
    console.error('activity load failed', e);
    return;
  }

  if (parentRequestId !== undefined && parentRequestId !== statsRequestId) return;

  const events = [];
  (smsRes.data || []).forEach(e => events.push({ type: 'sms', number: e.customer_number, time: new Date(e.received_at) }));
  (clickRes.data || []).forEach(e => events.push({ type: 'click', number: e.customer_number, time: new Date(e.created_at) }));
  (bookRes.data || []).forEach(e => events.push({ type: 'book', number: e.id, time: new Date(e.booked_at), source: e.source }));
  events.sort((a, b) => b.time - a.time);

  // Hide tap/click events entirely; hide entries where caller is unknown (null/empty phone)
  const visibleEvents = events.filter(e => e.type !== 'click' && (e.type === 'book' || !!e.number));

  if (visibleEvents.length === 0) { card.innerHTML = ''; return; }

  const latest = visibleEvents[0];
  const latestLabel = latest.type === 'sms' ? 'SMS sent to ' + maskNumber(latest.number) :
    latest.type === 'click' ? 'Link tapped by ' + maskNumber(latest.number) : 'Booking logged';
  const latestTime = latest.time.toLocaleTimeString('en-AU', { hour: '2-digit', minute: '2-digit' }) + ' · ' + latest.time.toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' });

  let rows = '';
  visibleEvents.slice(0, 20).forEach(e => {
    const pill = e.type === 'sms' ? '<span class="status-pill">SMS</span>' :
      e.type === 'click' ? '<span class="status-pill pill-click">CLICK</span>' :
      '<span class="status-pill pill-book">BOOKED</span>';
    const label = e.type === 'book' ? (e.source === 'manual' ? 'Booking logged manually' : 'Booking confirmed') : maskNumber(e.number);
    const timeStr = e.time.toLocaleTimeString('en-AU', { hour: '2-digit', minute: '2-digit' }) + ' · ' + e.time.toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' });
    rows += '<div class="activity-row"><div><div class="activity-number">' + label + '</div><div class="activity-time">' + timeStr + '</div></div>' + pill + '</div>';
  });

  card.innerHTML =
    '<div class="activity-summary" onclick="toggleActivity()">' +
      '<div class="activity-summary-left">' +
        '<div class="dot"></div>' +
        '<div>' +
          '<div class="activity-summary-text">' + latestLabel + '</div>' +
          '<div class="activity-summary-sub">' + latestTime + '</div>' +
        '</div>' +
      '</div>' +
      '<div class="expand-icon" id="expandIcon">▾</div>' +
    '</div>' +
    '<div class="activity-dropdown" id="activityDropdown">' + rows + '</div>';
}

function toggleActivity() {
  document.getElementById('activityDropdown')?.classList.toggle('open');
  document.getElementById('expandIcon')?.classList.toggle('open');
}

function maskNumber(num) {
  if (!num) return 'Unknown';
  const s = String(num).replace(/\D/g, '');
  if (s.length >= 6) return s.slice(0, 4) + ' ··· ' + s.slice(-3);
  return '***';
}

async function logBooking() {
  if (!currentClient) return;
  if (bookingInFlight) return;
  if (isAccountReadOnly()) {
    showLogBookingError('Account paused. Email hello@callmagnet.com.au');
    return;
  }

  bookingInFlight = true;
  const btn = document.getElementById('logBookingBtn');
  btn.disabled = true;

  const now = new Date().toISOString();
  try {
    const { error } = await sb.from('bookings').insert({
      client_id: currentClient.id,
      source: 'manual',
      booked_at: now
    });
    if (error) {
      console.error('booking insert error:', error);
      showLogBookingError('Failed — try again');
    } else {
      const confirm = document.getElementById('logBookingConfirm');
      confirm.style.display = 'flex';
      setTimeout(() => { confirm.style.display = 'none'; }, 2500);
      await loadStats();
    }
  } catch (e) {
    console.error('logBooking error:', e);
    showLogBookingError('Network error');
  } finally {
    setTimeout(() => {
      bookingInFlight = false;
      btn.disabled = false;
    }, 800);
  }
}

function showLogBookingError(text) {
  const el = document.getElementById('logBookingError');
  if (!el) return;
  el.textContent = '✗ ' + text;
  el.style.display = 'flex';
  setTimeout(() => { el.style.display = 'none'; }, 3000);
}

function showResetModal() { document.getElementById('resetModal').classList.add('open'); }
function closeResetModal() { document.getElementById('resetModal').classList.remove('open'); document.body.classList.remove('panel-open'); }

async function confirmReset() {
  if (!currentClient) return;
  if (isAccountReadOnly()) { closeResetModal(); return; }
  try {
    const { error } = await sb.rpc('reset_client_counter', { p_client_id: currentClient.id });
    if (error) { console.error('reset failed', error); closeResetModal(); return; }
    currentClient.reset_date = new Date().toISOString();
  } catch (e) { console.error('reset failed', e); }
  closeResetModal();
  await loadStats();
}

window._isPasswordRecoveryFlow = window.location.hash.includes('type=recovery');
document.addEventListener('DOMContentLoaded', async () => {
  sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
      persistSession: true,
      storage: window.localStorage,
      storageKey: 'callmagnet-auth-token',
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  });

  document.getElementById('logBookingBtn').addEventListener('click', (e) => {
    e.preventDefault();
    logBooking();
  });

  // Login form: Enter on either field submits.
  const emailInputEl    = document.getElementById('emailInput');
  const passwordInputEl = document.getElementById('passwordInput');
  if (emailInputEl)    emailInputEl.addEventListener('keydown',    e => { if (e.key === 'Enter') handleAuth(); });
  if (passwordInputEl) passwordInputEl.addEventListener('keydown', e => { if (e.key === 'Enter') handleAuth(); });

  // Recovery-screen: Enter submits.
  const recoveryPass    = document.getElementById('recoveryPassInput');
  const recoveryConfirm = document.getElementById('recoveryPassConfirm');
  if (recoveryPass)    recoveryPass.addEventListener('keydown',    e => { if (e.key === 'Enter') handleRecovery(); });
  if (recoveryConfirm) recoveryConfirm.addEventListener('keydown', e => { if (e.key === 'Enter') handleRecovery(); });

  let session = null;
  try {
    const { data: sessionData } = await withTimeout(sb.auth.getSession(), 8000);
    session = sessionData?.session ?? null;
    if (session) {
      const { error: verifyErr } = await withTimeout(sb.auth.getUser(), 5000);
      if (verifyErr) {
        await sb.auth.signOut();
        localStorage.removeItem('callmagnet-auth-token');
        localStorage.removeItem('dashboardMode');
        window.location.reload();
        return;
      }
    }
  } catch (err) {
    console.warn('Auth check timed out or failed:', err.message);
    session = null;
  }
  const sessionEmail = session?.user?.email ?? '';
  if (sessionEmail.toLowerCase() === REAL_ADMIN_EMAIL.toLowerCase()) {
    _isAdminCached = true;
  } else {
    _isAdminCached = (session?.user?.app_metadata && session.user.app_metadata.is_admin === true);
  }
  _adminUserEmail = sessionEmail;
  refreshAdminFab();
  if (session?.user) {
    await crossFadeToDashboard(session.user, document.getElementById('loginScreen'));
  }

  sb.auth.onAuthStateChange((event, newSession) => {
    const email = newSession?.user?.email ?? '';
    if (email.toLowerCase() === REAL_ADMIN_EMAIL.toLowerCase()) {
      _isAdminCached = true;
    } else {
      _isAdminCached = (newSession?.user?.app_metadata && newSession.user.app_metadata.is_admin === true);
    }
    _adminUserEmail = email;
    refreshAdminFab();
    if (event === 'PASSWORD_RECOVERY') {
      if (!window._isPasswordRecoveryFlow) {
        return;
      }
      showRecovery();
    }
  });

  // OneSignal registers /service-worker.js itself (with its own query string).
  // Remove any other leftover service workers (old /assets/js/sw.js, old Progressier).
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.getRegistrations().then(function (regs) {
      regs.forEach(function (r) {
        var w = r.active || r.waiting || r.installing;
        if (!w) return;
        var path = '';
        try { path = new URL(w.scriptURL).pathname; } catch (e) {}
        if (path !== '/service-worker.js') r.unregister().catch(function () {});
      });
    }).catch(function () {});
  }
});

let deferredInstallPrompt = null;

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  maybeShowInstallBanner();
});

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  const banner = document.getElementById('installPromptBanner');
  if (banner) banner.style.display = 'none';
});

function isIOSSafari() {
  const ua = navigator.userAgent;
  const isIOS = /iPad|iPhone|iPod/.test(ua) && !window.MSStream;
  const isStandalone = window.navigator.standalone === true;
  return isIOS && !isStandalone;
}

function isAlreadyInstalled() {
  return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

// Mobile-only gate. Install-as-PWA UX is only useful on phones/tablets where
// the app icon lives on a home screen. Desktop "install" via Chrome creates
// an installed app in OS dock but offers no value over a browser tab here.
// Belt-and-braces: UA sniff first, fall back to viewport width for dev-tools
// mobile-emulation mode.
function isMobileDevice() {
  const ua = navigator.userAgent || '';
  if (/Mobi|Android|iPhone|iPad|iPod/i.test(ua)) return true;
  return window.matchMedia('(max-width: 768px)').matches;
}

// ── Push: OneSignal login + Progressier-style permission popup ──
function cmOneSignalLogin(allowAuthFallback) {
  try {
    var OS = window._cmOS;
    if (!OS) return;
    var id = (typeof currentClient !== 'undefined' && currentClient && currentClient.id) ? currentClient.id : null;
    // Staff get pushes on their own id, not the client's
    if (_staffMember && _staffMember.id) id = _staffMember.id;
    if (id) { OS.login(id); return; }
    if (allowAuthFallback && typeof sb !== 'undefined' && sb && sb.auth) {
      sb.auth.getUser().then(function (r) {
        var uid = (r && r.data && r.data.user) ? r.data.user.id : null;
        if (uid) OS.login(uid);
      }).catch(function () {});
    }
  } catch (e) { console.warn('[push] login failed', e); }
}

function cmMarkAskedIfAnswered() {
  try {
    if (typeof Notification !== 'undefined' &&
        (Notification.permission === 'granted' || Notification.permission === 'denied')) {
      localStorage.setItem('cm_push_asked', '1');
    }
  } catch (e) {}
}

function cmIsInstalledApp() {
  return window.navigator.standalone === true ||
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches;
}

// optIn() MUST be the first call so iPhone counts it as the user's tap.
function cmRequestPush(OS) {
  var p;
  try { p = OS.User.PushSubscription.optIn(); }
  catch (e) { console.warn('[push] optIn threw', e); return Promise.resolve(); }
  return Promise.resolve(p).then(function () {
    cmMarkAskedIfAnswered();
    cmOneSignalLogin(true);
  }).catch(function (err) { console.warn('[push] optIn failed', err); });
}

function cmMaybeShowPushPopup() {
  try {
    var OS = window._cmOS;
    if (!OS || !OS.Notifications || !OS.User || !OS.User.PushSubscription) return;
    if (!cmIsInstalledApp()) return;
    if (typeof Notification === 'undefined') return;
    if (Notification.permission !== 'default') return;
    if (OS.User.PushSubscription.optedIn) return;
    if (typeof OS.Notifications.isPushSupported === 'function' && !OS.Notifications.isPushSupported()) return;
    try { if (localStorage.getItem('cm_push_asked') === '1') return; } catch (e) {}
    if (document.getElementById('cmPushPopup')) return;

    var overlay = document.createElement('div');
    overlay.id = 'cmPushPopup';
    overlay.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.6);z-index:99998;display:flex;align-items:center;justify-content:center;padding:20px;box-sizing:border-box';
    var card = document.createElement('div');
    card.style.cssText = 'background:#0E1419;color:#fff;border-radius:16px;padding:24px;max-width:340px;width:100%;box-sizing:border-box;text-align:center;font-family:inherit';
    var h = document.createElement('div');
    h.textContent = 'Allow notifications';
    h.style.cssText = 'font-size:20px;font-weight:700;margin-bottom:10px';
    var t = document.createElement('div');
    t.textContent = 'Get an alert the moment a customer taps your link, so you never miss a booking.';
    t.style.cssText = 'font-size:15px;line-height:1.4;margin-bottom:20px;color:#d1d5db';
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'Allow notifications';
    btn.style.cssText = 'display:block;width:100%;background:#10b981;color:#fff;border:0;border-radius:10px;padding:14px;font-size:16px;font-weight:600;cursor:pointer';
    var later = document.createElement('button');
    later.type = 'button';
    later.textContent = 'Not now';
    later.style.cssText = 'display:block;width:100%;background:none;border:0;color:#9ca3af;font-size:14px;margin-top:12px;padding:8px;cursor:pointer';

    btn.addEventListener('click', function () {
      cmRequestPush(OS);
      overlay.remove();
    });
    later.addEventListener('click', function () { overlay.remove(); });

    card.appendChild(h);
    card.appendChild(t);
    card.appendChild(btn);
    card.appendChild(later);
    overlay.appendChild(card);
    document.body.appendChild(overlay);
  } catch (e) { console.warn('[push] popup failed', e); }
}

window.addEventListener('cm-onesignal-ready', function () {
  cmOneSignalLogin(false);
  cmMaybeShowPushPopup();
});
if (window._cmOS) { cmOneSignalLogin(false); cmMaybeShowPushPopup(); }

function requestNotifyPermission() {
  var btn = document.getElementById('notifyBtn');
  if (btn) btn.style.display = 'none';
  var OS = window._cmOS;
  if (!OS || !OS.User || !OS.User.PushSubscription) return;
  cmRequestPush(OS).then(function () {
    try { maybeShowInstallBanner(); } catch (e) {}
  });
}

function installSnoozed() {
  const until = parseInt(localStorage.getItem('callmagnet-install-snooze-until') || '0', 10);
  return Date.now() < until;
}

function maybeShowInstallBanner() {
  if (!isMobileDevice()) return;
  if (!currentClient && !_isAdminCached) return;

  const banner = document.getElementById('installPromptBanner');
  if (!banner) return;
  const installBtn = document.getElementById('installBtn');
  const notifyBtn = document.getElementById('notifyBtn');
  const textEl = document.querySelector('.install-banner-text');
  const hideAll = () => { banner.style.display = 'none'; };

  if (installSnoozed()) { hideAll(); return; }

  let pushSupported = false;
  try {
    if (typeof OneSignal !== 'undefined' && OneSignal.Notifications &&
        typeof OneSignal.Notifications.isPushSupported === 'function') {
      pushSupported = OneSignal.Notifications.isPushSupported();
    } else {
      pushSupported = (typeof Notification !== 'undefined');
    }
  } catch (e) {
    pushSupported = (typeof Notification !== 'undefined');
  }
  const alreadyGranted = (typeof Notification !== 'undefined' && Notification.permission === 'granted');

  if (alreadyGranted) { hideAll(); return; }

  if (pushSupported) {
    banner.classList.remove('ios-mode');
    if (textEl) textEl.textContent = 'Turn on notifications so you never miss a customer.';
    if (installBtn) installBtn.style.display = 'none';
    if (notifyBtn) notifyBtn.style.display = '';
    banner.style.display = 'flex';
    return;
  }

  if (isAlreadyInstalled()) { hideAll(); return; }

  if (deferredInstallPrompt) {
    banner.classList.remove('ios-mode');
    if (textEl) textEl.textContent = 'Install CallMagnet on your home screen for instant access.';
    if (installBtn) installBtn.style.display = '';
    if (notifyBtn) notifyBtn.style.display = 'none';
    banner.style.display = 'flex';
  } else if (isIOSSafari()) {
    banner.classList.add('ios-mode');
    if (textEl) textEl.textContent = 'Tap Share then Add to Home Screen to turn on alerts.';
    if (installBtn) installBtn.style.display = 'none';
    if (notifyBtn) notifyBtn.style.display = 'none';
    banner.style.display = 'flex';
  } else {
    hideAll();
  }
}

async function handleInstall() {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  const { outcome } = await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  if (outcome === 'accepted') {
    document.getElementById('installPromptBanner').style.display = 'none';
  }
}

function dismissInstall() {
  localStorage.setItem('callmagnet-install-snooze-until', String(Date.now() + 7 * 24 * 60 * 60 * 1000));
  const b = document.getElementById('installPromptBanner');
  if (b) b.style.display = 'none';
}

// ── Admin Tools Panel ──────────────────────────────────────────────────────

function openAdminPanel() {
  document.getElementById('adminPanel').classList.add('open');
  document.getElementById('adminPanelOverlay').classList.add('open');
  document.body.classList.add('panel-open');
}

function closeAdminPanel() {
  document.getElementById('adminPanel').classList.remove('open');
  document.getElementById('adminPanelOverlay').classList.remove('open');
  document.body.classList.remove('panel-open');
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { closeAdminPanel(); closeMmPanel(); }
});

// ═══════════════════════════════════════════════════════════════════════════
// MIDDLE MAN — Customer requests tiles + slide-out panel
// Only rendered when: client.vertical === 'restaurant' AND middle_man_enabled
// ═══════════════════════════════════════════════════════════════════════════

const MM_NEON     = ['#00D4FF','#FF6B00','#39FF14','#FF10F0','#FFE600','#BF00FF'];
const MM_NEON_RGB = ['0,212,255','255,107,0','57,255,20','255,16,240','255,230,0','191,0,255'];

// ── Tile flicker prevention ────────────────────────────────────────────────
// mmLastCounts stores the most recently confirmed count per formType so that
// re-renders during auto-refresh show the last known count (not "0") while
// the new fetch is in flight. mmDataLoaded gates the initial loading skeleton.
let mmLastCounts      = {}; // { formType: count }
let mmDataLoaded      = false;
let mmRefreshInterval = null;

function mmHexRgba(hex, a) {
  const r = parseInt(hex.slice(1,3), 16);
  const g = parseInt(hex.slice(3,5), 16);
  const b = parseInt(hex.slice(5,7), 16);
  return `rgba(${r},${g},${b},${a})`;
}

// Same classification logic as b.html — change/cancel before book so "cancel my booking" → change_cancel
function mmClassifyLabel(label) {
  const l = label.toLowerCase().trim();
  if (l.includes('change') || l.includes('cancel') || l.includes('reschedule')) return 'change_cancel';
  if (l.includes('book'))                                                         return 'booking';
  if (l.includes('function') || l.includes('event') || l.includes('private'))    return 'function';
  if (l.includes('late') || l.includes('arrival'))                               return 'late_arrival';
  if (l.includes('lost') || l.includes('found'))                                 return 'lost_found';
  return 'something_else';
}

function mmLabelEmoji(label) {
  const l = label.toLowerCase();
  if (l.includes('change') || l.includes('alter') || l.includes('cancel')) return '✏️';
  if (l.includes('book'))                                                   return '🍽️';
  if (l.includes('function') || l.includes('event'))                       return '🎁';
  if (l.includes('lost') || l.includes('found'))                           return '❓';
  if (l.includes('late') || l.includes('running'))                         return '🏃';
  return '📣';
}

// Show last 4 digits only, prefixed with bullets
function mmMaskPhone(phone) {
  if (!phone) return '—';
  const d = String(phone).replace(/\D/g, '');
  if (d.length >= 4) return '••••••' + d.slice(-4);
  return '•••' + d;
}

// Tap-to-reveal phone widget. Returns HTML for a masked number that reveals
// the full number (as a tel: link) on tap. Pass event so propagation to the
// card accordion toggle is stopped.
function buildPhoneReveal(fullPhone) {
  if (!fullPhone) return '—';
  const masked = mmMaskPhone(fullPhone);
  const safe = String(fullPhone).replace(/[^\d+]/g, '');
  return '<span class="phone-masked" data-phone="' + safe + '" data-masked="' + masked + '" onclick="togglePhoneReveal(this, event)">' +
         '<span class="phone-display">' + masked + '</span>' +
         '</span>';
}

window.togglePhoneReveal = function(el, event) {
  if (event) event.stopPropagation();
  const display = el.querySelector('.phone-display');
  const isRevealed = el.classList.contains('revealed');
  if (isRevealed) {
    display.textContent = el.dataset.masked;
    el.classList.remove('revealed');
    // Remove the inner tel: anchor if present
    const a = display.querySelector('a');
    if (a) display.textContent = el.dataset.masked;
  } else {
    const phone = el.dataset.phone;
    display.innerHTML = '<a href="tel:' + phone + '" onclick="event.stopPropagation()">' + phone + '</a>';
    el.classList.add('revealed');
  }
};

// "Sat 24 May, 7:43pm" format
function mmFormatTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' })
    + ', '
    + d.toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit', hour12: true });
}

// ── Render the Customer requests tiles section ─────────────────────────────
// Socials stage 5: the same tiles for the Socials page buttons (bio_buttons), counting
// only Socials rows. Called with no source (all existing callers) = Phone, plus Socials.
async function loadMiddleManSection(source) {
  if (!source) {
    loadMiddleManSection('socials').catch(e => console.warn('Socials section load failed', e));
    source = 'phone';
  }
  if (!currentClient) return;
  if (!currentClient.middle_man_enabled) return;

  const isSocials = source === 'socials';
  const sectionEl = document.getElementById(isSocials ? 'mmBioSection' : 'mmSection');
  if (!sectionEl) return;
  if (isSocials && !currentClient.bio_enabled) { sectionEl.classList.remove('visible'); return; } // Socials page OFF
  const field = isSocials ? 'bio_buttons' : 'middle_man_buttons';
  const keyOf = (formType) => isSocials ? 'socials:' + formType : formType;

  // Parse buttons JSON (may be array or string from Supabase)
  let buttons = [];
  try {
    buttons = Array.isArray(currentClient[field])
      ? currentClient[field]
      : JSON.parse(currentClient[field] || '[]');
  } catch (_) { buttons = []; }

  const enabledBtns = buttons
    .filter(b => b && b.enabled !== false)
    .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
    .slice(0, 20);

  if (enabledBtns.length === 0) {
    sectionEl.classList.remove('visible');
    return;
  }

  // ── PHASE 1: Always render tiles immediately with 0 counts ──────────────
  // Zero is valid — '0 requests' means the feature is live and waiting.
  // Never hide a tile or the section because there is no data yet.
  sectionEl.classList.add('visible');

  const grid = document.getElementById(isSocials ? 'mmBioGrid' : 'mmGrid');
  if (!grid) return;
  grid.innerHTML = '';

  // Build tile DOM and keep references to count els for phase-2 update
  const tileCountEls = [];
  enabledBtns.forEach((btn, idx) => {
    const rawLabel  = (btn.label || '').trim();
    const btnId     = (btn.id || '').trim();
    const formType  = btnId || mmClassifyLabel(rawLabel);
    const emoji     = (btn.emoji && btn.emoji.trim()) ? btn.emoji.trim() : mmLabelEmoji(rawLabel);
    const display   = emoji + ' ' + rawLabel;
    const neonColor = MM_NEON[Math.min(idx, MM_NEON.length - 1)];
    const neonRgb   = MM_NEON_RGB[Math.min(idx, MM_NEON_RGB.length - 1)];

    const tile = document.createElement('div');
    tile.className = 'mm-tile';
    tile.style.setProperty('--mm-neon', neonColor);
    tile.style.setProperty('--mm-neon-rgb', neonRgb);
    tile.style.borderColor = neonColor;

    const countEl = document.createElement('div');
    countEl.className = 'mm-tile-count';
    if (mmDataLoaded && keyOf(formType) in mmLastCounts) {
      // Show last confirmed count — no flicker on re-render
      countEl.textContent = mmLastCounts[keyOf(formType)];
    } else {
      // First ever render — show pulsing dash as loading skeleton
      countEl.innerHTML = '<span style="animation:pulse 1.4s ease-in-out infinite;display:inline-block;opacity:0.4;font-size:28px">—</span>';
    }

    tile.insertAdjacentHTML('beforeend', '<div class="mm-tile-label">' + _esc(emoji + ' ' + rawLabel) + '</div>');
    tile.appendChild(countEl);
    tile.insertAdjacentHTML('beforeend', '<div class="mm-tile-sub">This month</div>');

    const isUrlBtn = typeof btn.url === 'string' && btn.url.trim() !== '';
    tile.addEventListener('click', () => openMmPanel(rawLabel, display, formType, neonColor, btnId, isUrlBtn, source));
    grid.appendChild(tile);
    tileCountEls.push({ countEl, formType, isUrlBtn });
  });

  // ── PHASE 2: Fetch counts in background, update tiles when ready ──────────
  // One exact count per tile (C6: no 1,000-row cap), same query as the panel (C1/C2/C4).
  let counts = [];
  try {
    const results = await Promise.all(tileCountEls.map(({ formType, isUrlBtn }) =>
      mmButtonQuery('id', { count: 'exact', head: true }, formType, isUrlBtn, mmMonthStart(), source)));
    results.forEach(r => { if (r.error) throw r.error; });
    counts = results.map(r => r.count || 0);
  } catch (e) {
    // Fetch failed — restore last known counts so tiles don't flicker to 0
    console.warn('MM section count fetch failed (keeping last known counts):', e);
    tileCountEls.forEach(({ countEl, formType }) => {
      if (keyOf(formType) in mmLastCounts) {
        countEl.textContent = mmLastCounts[keyOf(formType)];
      }
    });
    return;
  }

  tileCountEls.forEach(({ countEl, formType }, i) => {
    const count = counts[i];
    // Persist confirmed count before updating DOM
    mmLastCounts[keyOf(formType)] = count;
    countEl.textContent = count;
  });
  mmDataLoaded = true;
  if (isSocials) return; // missed-call patterns and 90-day bars are Phone only
  loadHeatmap(enabledBtns).catch(e => console.warn('loadHeatmap failed silently:', e));
}

// Start of this month in Melbourne, or the reset date if that is later (C9).
function mmMonthStart() {
  const m = melbourneStartOfMonthUtcIso();
  return (currentClient.reset_date && currentClient.reset_date > m) ? currentClient.reset_date : m;
}

// The one rule for a button's number, used by both tile and panel (C1/C2/C4):
// rows for this exact button ID since `start`, not dismissed, done or not.
// source: 'phone' or 'socials' (Socials stage 5) — each tile counts its own page only.
function mmButtonQuery(sel, opts, key, isUrlButton, start, source) {
  return isUrlButton
    ? sb.from('link_clicks').select(sel, opts).eq('client_id', currentClient.id).eq('dismissed', false).eq('intent', key).eq('source', source).gte('clicked_at', start)
    : sb.from('middle_man_form_submissions').select(sel, opts).eq('client_id', currentClient.id).eq('form_type', key).eq('dismissed', false).eq('source', source).gte('submitted_at', start);
}

// ── Open slide-out panel for a tile ──────────────────────────────────────
async function openMmPanel(rawLabel, displayLabel, formType, neonColor, btnId, isUrlButton, source) {
  const overlay = document.getElementById('mmPanelOverlay');
  const panel   = document.getElementById('mmPanel');
  const titleEl = document.getElementById('mmPanelTitle');
  const subEl   = document.getElementById('mmPanelSub');
  const bodyEl  = document.getElementById('mmPanelBody');
  if (!overlay || !panel || !currentClient) return;

  // Apply neon theme to panel border + shadow
  panel.style.borderLeftColor = neonColor;
  panel.style.boxShadow = '-4px 0 24px ' + mmHexRgba(neonColor, 0.25);

  titleEl.textContent = displayLabel;
  subEl.textContent   = 'Loading…';
  bodyEl.innerHTML    = '<div class="mm-empty">Loading…</div>';

  overlay.classList.add('open');
  panel.classList.add('open');
  document.body.classList.add('panel-open');

  let records = [], total = null;
  var panelIsUrl = !!isUrlButton;
  try {
    const { data, count: exact } = await mmButtonQuery(
        panelIsUrl ? 'id, intent, clicked_at, customer_number, dismissed' : '*',
        { count: 'exact' }, formType, panelIsUrl, mmMonthStart(), source || 'phone')
      .order(panelIsUrl ? 'clicked_at' : 'submitted_at', { ascending: false })
      .limit(50);
    records = data || [];
    total = exact;
  } catch (e) {
    console.warn('MM panel fetch failed', e);
  }

  // Same number as the tile, even when more than the 50 cards shown.
  const count = total ?? records.length;
  const word  = panelIsUrl ? 'tap' : 'request';
  subEl.textContent = count + ' ' + word + (count !== 1 ? 's' : '') + ' this month';

  if (records.length === 0) {
    bodyEl.innerHTML = '<div class="mm-empty">★ No requests yet</div>';
    return;
  }

  bodyEl.innerHTML = records.map(r => buildMmCard(r, formType, neonColor, panelIsUrl, displayLabel)).join('');

  // ── Wire up accordion toggles ─────────────────────────────────────────────
  // Reset previously open card so the new panel starts fully collapsed.
  _mmOpenCard = null;
  bodyEl.querySelectorAll('[data-mm-expandable]').forEach(cardEl => {
    const toggleEl = cardEl.querySelector('[data-mm-toggle]');
    if (!toggleEl) return;
    // Tapping anywhere on the card toggles expand/collapse
    cardEl.addEventListener('click', (e) => {
      toggleMmCard(cardEl, toggleEl);
    });
  });

  // ── Done button ──────────────────────────────────────────────────────────
  bodyEl.querySelectorAll('.mm-done-btn').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const recordId = btn.dataset.recordId;
      const cardEl   = bodyEl.querySelector('[data-record-id="' + recordId + '"][data-mm-expandable]');
      const isDone   = cardEl && cardEl.classList.contains('mm-card-done');
      if (!confirm(isDone ? 'Mark as not done?' : 'Mark as done?')) return;
      const newDone  = !isDone;
      const { error } = await sb.from('middle_man_form_submissions').update({ done: newDone }).eq('id', recordId);
      if (error) { console.warn('Done update failed', error); return; }
      if (cardEl) cardEl.classList.toggle('mm-card-done', newDone);
      btn.textContent = newDone ? '✓ Done' : 'Done';
    });
  });

  // ── Notes save ───────────────────────────────────────────────────────────
  bodyEl.querySelectorAll('.mm-notes-save').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const recordId = btn.dataset.recordId;
      const textarea = bodyEl.querySelector('.mm-notes-input[data-record-id="' + recordId + '"]');
      if (!textarea) return;
      const { error } = await sb.from('middle_man_form_submissions').update({ staff_notes: textarea.value.trim() }).eq('id', recordId);
      if (error) { console.warn('Notes save failed', error); return; }
      btn.textContent = 'Saved ✓';
      setTimeout(() => { btn.textContent = 'Save note'; }, 1500);
    });
  });

  // ── Dismiss button ───────────────────────────────────────────────────────
  bodyEl.querySelectorAll('.mm-dismiss-btn').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (!confirm('Remove this card?')) return;
      const recordId = btn.dataset.recordId;
      const table = btn.dataset.recordTable;
      const { error } = await sb.from(table).update({ dismissed: true }).eq('id', recordId);
      if (error) { console.warn('Dismiss failed', error); return; }
      const cardEl = btn.closest('.mm-card');
      if (cardEl) cardEl.remove();
    });
  });

  // Prevent textarea clicks toggling the accordion
  bodyEl.querySelectorAll('.mm-notes-input').forEach(ta => {
    ta.addEventListener('click', e => e.stopPropagation());
  });
}

// ── Build a single submission card ────────────────────────────────────────
// Structure:
//   Primary  (always visible): title, name, phone
//   + note preview if note > 60 chars (class mm-card-note-preview, hidden when expanded)
//   Secondary (.mm-card-extra, max-height transition): submitted time + all extra fields
//   Toggle (▼ Show more / ▲ Less): appears on all form-submission cards
function buildMmCard(record, formType, neonColor, isUrlButton, displayLabel) {
  const bdr = mmHexRgba(neonColor, 0.3);
  const shd = mmHexRgba(neonColor, 0.1);
  const cs  = `border-color:${bdr};box-shadow:0 0 8px ${shd}`;

  // Link/URL taps — flat card (only 2 fields, no expand needed)
  if (isUrlButton) {
    return '<div class="mm-card" style="' + cs + '">' +
      '<div class="mm-card-header">' +
        '<div class="mm-card-title">' + _escMgr(displayLabel || 'Tap') + '</div>' +
        '<button class="mm-dismiss-btn" data-record-id="' + record.id + '" data-record-table="link_clicks" style="background:transparent;border:1px solid #CC5500;color:#CC5500;font-size:14px;width:26px;height:26px;border-radius:6px;cursor:pointer;display:flex;align-items:center;justify-content:center;flex-shrink:0">✕</button>' +
      '</div>' +
      mmRow('Tapped at', mmFormatTime(record.clicked_at)) +
      (record.customer_number ? mmRow('Phone', buildPhoneReveal(record.customer_number), true) : '') +
      '</div>';
  }

  const titles = {
    change_cancel:  '✏️ Change / Cancel request',
    'function':     '🎁 Function enquiry',
    late_arrival:   '🏃 Running late',
    lost_found:     '❓ Lost & found',
    something_else: '📣 Enquiry',
  };

  const noteText = record.note || '';
  const hasLongNote = noteText.length > 60;

  // ── Primary rows (always visible): name + phone ──────────────────────────
  const primaryRows = mmRow('Name',  record.caller_name || '—')
                    + mmRow('Phone', buildPhoneReveal(record.caller_phone), true);

  // ── Truncated note preview (shown when collapsed, hidden when expanded) ───
  let notePreviewRow = '';
  if (hasLongNote) {
    const noteKey = formType === 'late_arrival' ? 'How late'    :
                    formType === 'lost_found'   ? 'Description' :
                    formType === 'function'     ? 'Details'     :
                    formType === 'change_cancel'? 'Note'        : 'Message';
    const preview = _escMgr(noteText.slice(0, 60).trimEnd()) + '…';
    notePreviewRow =
      '<div class="mm-card-row mm-card-note-preview">' +
        '<span class="mm-card-key">' + noteKey + '</span>' +
        '<span class="mm-card-val" style="color:#FFFFFF">' + preview + '</span>' +
      '</div>';
  }

  // ── Secondary rows (inside .mm-card-extra, expand on tap) ────────────────
  let secondaryRows = mmRow('Submitted', mmFormatTime(record.submitted_at));

  if (formType === 'change_cancel') {
    if (record.original_booking_time) secondaryRows += mmRow('Original booking', record.original_booking_time);
    if (record.requested_change)      secondaryRows += mmRow('Request',          record.requested_change);
    if (noteText)                     secondaryRows += mmRow('Note',             noteText);
  } else if (formType === 'function') {
    if (record.original_booking_time) secondaryRows += mmRow('Date of function', record.original_booking_time);
    if (noteText)                     secondaryRows += mmRow('Details',          noteText);
  } else if (formType === 'late_arrival') {
    if (record.original_booking_time) secondaryRows += mmRow('Booking time', record.original_booking_time);
    if (noteText)                     secondaryRows += mmRow('How late',     noteText);
  } else if (formType === 'lost_found') {
    if (record.original_booking_time) secondaryRows += mmRow('When visited', record.original_booking_time);
    if (noteText)                     secondaryRows += mmRow('Description',  noteText);
  } else {
    if (noteText)                     secondaryRows += mmRow('Message', noteText);
  }

  const doneClass = record.done ? ' mm-card-done' : '';
  return '<div class="mm-card' + doneClass + '" style="' + cs + '" data-mm-expandable data-record-id="' + record.id + '">' +
    '<div class="mm-card-header">' +
      '<div class="mm-card-title">' + (titles[formType] || '📣 Enquiry') + '</div>' +
      '<button class="mm-done-btn" data-record-id="' + record.id + '">' + (record.done ? '✓ Done' : 'Done') + '</button>' +
      '<button class="mm-dismiss-btn" data-record-id="' + record.id + '" data-record-table="middle_man_form_submissions" style="background:transparent;border:1px solid #CC5500;color:#CC5500;font-size:14px;width:26px;height:26px;border-radius:6px;cursor:pointer;display:flex;align-items:center;justify-content:center;flex-shrink:0">✕</button>' +
    '</div>' +
    primaryRows +
    notePreviewRow +
    '<div class="mm-card-extra">' +
      secondaryRows +
      '<div class="mm-notes-wrap">' +
        '<textarea class="mm-notes-input" data-record-id="' + record.id + '" placeholder="Staff notes…">' + _escMgr(record.staff_notes || '') + '</textarea>' +
        '<button class="mm-notes-save" data-record-id="' + record.id + '">Save note</button>' +
      '</div>' +
    '</div>' +
    '<div class="mm-card-toggle" data-mm-toggle>▼ Show more</div>' +
    '</div>';
}

function mmRow(key, val, rawHtml) {
  const safeVal = rawHtml ? (val || '—') : _escMgr(val || '—');
  return '<div class="mm-card-row">' +
    '<span class="mm-card-key">' + key + '</span>' +
    '<span class="mm-card-val">' + safeVal + '</span>' +
    '</div>';
}

function _esc(s) { return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

async function loadHeatmap(btns) {
  if (!currentClient) return;
  const gridEl  = document.getElementById('heatmapGrid');
  const barsEl  = document.getElementById('intentBars');
  if (!gridEl || !barsEl) return;

  const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();

  // C11: real buttons only, by ID, shown with their label. C6: exact counts, no 1,000-row cap.
  const realBtns = (btns || []).filter(b => b.id);
  let heatmapRows = [], btnCounts = [];
  try {
    const [heatmapRes, ...btnRes] = await Promise.all([
      sb.rpc('get_heatmap_data', { p_client_id: currentClient.id, p_date_from: ninetyDaysAgo, p_date_to: new Date().toISOString() }),
      ...realBtns.map(b => sb.from('link_clicks')
        .select('id', { count: 'exact', head: true })
        .eq('client_id', currentClient.id)
        .eq('intent', b.id)
        .eq('source', 'phone')
        .gte('clicked_at', ninetyDaysAgo)),
    ]);
    heatmapRows = heatmapRes.data || [];
    btnCounts   = realBtns.map((b, i) => [(b.label || b.id).trim(), btnRes[i].count || 0]).filter(r => r[1] > 0);
  } catch (e) {
    console.warn('loadHeatmap fetch failed:', e);
    return;
  }

  // ── Heatmap grid ──────────────────────────────────────────────────────────
  const DAY_LABELS  = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  const HOUR_LABELS = ['12am','1am','2am','3am','4am','5am','6am','7am','8am','9am','10am','11am',
                       '12pm','1pm','2pm','3pm','4pm','5pm','6pm','7pm','8pm','9pm','10pm','11pm'];
  const SHOW_HOURS  = [8,9,10,11,12,13,14,15,16,17,18,19,20,21];

  if (heatmapRows.length > 0) {
    const lookup = {};
    let maxCount = 0;
    heatmapRows.forEach(r => {
      lookup[r.day_of_week + '-' + r.hour_of_day] = r.call_count;
      if (r.call_count > maxCount) maxCount = r.call_count;
    });

    function cellStyle(count) {
      if (!count || maxCount === 0) return 'background:#1a1a2e;color:#444;';
      const t = count / maxCount;
      const bg = t < 0.25 ? '#064e3b' : t < 0.5 ? '#065f46' : t < 0.75 ? '#10b981' : '#34d399';
      const fg = t >= 0.5 ? '#000' : '#10b981';
      return 'background:' + bg + ';color:' + fg + ';font-weight:700;';
    }

    const headerCells = '<th style="width:32px;"></th>' +
      SHOW_HOURS.map(h => '<th style="font-size:9px;color:#666;font-weight:400;text-align:center;padding:2px 1px;">' + HOUR_LABELS[h] + '</th>').join('');
    const bodyRows = [0,1,2,3,4,5,6].map(d => {
      const cells = SHOW_HOURS.map(h => {
        const c = lookup[d + '-' + h] || 0;
        return '<td style="text-align:center;font-size:9px;border-radius:2px;padding:3px 1px;' + cellStyle(c) + '">' + (c || '') + '</td>';
      }).join('');
      return '<tr><td style="font-size:10px;color:#888;padding-right:4px;white-space:nowrap;">' + DAY_LABELS[d] + '</td>' + cells + '</tr>';
    }).join('');

    let peakRow = heatmapRows[0];
    heatmapRows.forEach(r => { if (r.call_count > peakRow.call_count) peakRow = r; });
    const peakLabel = 'Peak: ' + DAY_LABELS[peakRow.day_of_week] + ' ' + HOUR_LABELS[peakRow.hour_of_day] +
      ' (' + peakRow.call_count + ' missed call' + (peakRow.call_count === 1 ? '' : 's') + ')';

    gridEl.innerHTML =
      '<p style="margin:0 0 8px;font-size:11px;color:#666;">Last 90 days · 8am–10pm</p>' +
      '<div style="overflow-x:auto;"><table cellpadding="0" cellspacing="2" style="border-collapse:separate;border-spacing:2px;">' +
      '<thead><tr>' + headerCells + '</tr></thead><tbody>' + bodyRows + '</tbody></table></div>' +
      '<p style="margin:8px 0 0;font-size:11px;color:#666;">' + peakLabel + '</p>';
  } else {
    gridEl.innerHTML = '<p style="margin:0;font-size:12px;color:#555;">No missed call data yet.</p>';
  }

  // ── Intent bars ───────────────────────────────────────────────────────────
  if (btnCounts.length > 0) {
    const sorted = btnCounts.sort((a, b) => b[1] - a[1]).slice(0, 6);
    const maxVal = sorted[0][1];
    const bars = sorted.map(([intent, count]) => {
      const pct = Math.round(count / maxVal * 100);
      return '<div style="margin-bottom:8px;">' +
        '<div style="display:flex;justify-content:space-between;font-size:11px;color:#ccc;margin-bottom:3px;">' +
        '<span>' + _esc(intent) + '</span><span style="color:#10b981;font-weight:700;">' + count + '</span></div>' +
        '<div style="height:4px;background:#1a1a2e;border-radius:2px;">' +
        '<div style="width:' + pct + '%;height:100%;background:#10b981;border-radius:2px;"></div></div></div>';
    }).join('');
    barsEl.innerHTML =
      '<p style="margin:16px 0 8px;font-size:11px;font-weight:700;color:#10b981;text-transform:uppercase;letter-spacing:0.04em;">Button clicks (90 days)</p>' + bars;
  }
}

function toggleHeatmap() {
  const body = document.getElementById('heatmapBody');
  const arrow = document.getElementById('heatmapArrow');
  if (!body) return;
  const isOpen = body.style.display === 'none';
  body.style.display = isOpen ? 'block' : 'none';
  if (arrow) arrow.textContent = isOpen ? '▴' : '▾';
}

function closeMmPanel() {
  const overlay = document.getElementById('mmPanelOverlay');
  const panel   = document.getElementById('mmPanel');
  if (overlay) overlay.classList.remove('open');
  if (panel)   panel.classList.remove('open');
  document.body.classList.remove('panel-open');
  _mmOpenCard = null; // reset accordion state on close
}

// ── Card accordion ─────────────────────────────────────────────────────────
let _mmOpenCard = null;

function toggleMmCard(cardEl, toggleEl) {
  // Collapse previously open card (only one open at a time)
  if (_mmOpenCard && _mmOpenCard !== cardEl) {
    _mmOpenCard.classList.remove('mm-card-open');
    const prevToggle = _mmOpenCard.querySelector('.mm-card-toggle');
    if (prevToggle) prevToggle.textContent = '▼ Show more';
  }
  const isOpen = cardEl.classList.toggle('mm-card-open');
  toggleEl.textContent = isOpen ? '▲ Less' : '▼ Show more';
  _mmOpenCard = isOpen ? cardEl : null;
}

async function sendTestNotification() {
  const btn = document.getElementById('testNotifBtn');
  if (!btn || btn.disabled) return;
  const orig = btn.textContent;
  btn.textContent = 'Sending…';
  btn.disabled = true;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);
  try {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) { clearTimeout(timer); btn.textContent = 'Not signed in'; setTimeout(() => { btn.textContent = orig; btn.disabled = false; }, 2500); return; }
    const res = await fetch(`${SUPABASE_URL}/functions/v1/send-test-notification`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${session.access_token}`,
        'apikey': SUPABASE_ANON_KEY,
      },
      body: JSON.stringify({ client_id: currentClient?.id ?? null }),
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      btn.textContent = '✓ Sent!';
      setTimeout(() => { btn.textContent = orig; btn.disabled = false; }, 2500);
    } else {
      btn.textContent = `Failed: ${data.error ?? res.status}`;
      setTimeout(() => { btn.textContent = orig; btn.disabled = false; }, 3000);
    }
  } catch (e) {
    clearTimeout(timer);
    btn.textContent = e.name === 'AbortError' ? 'Timed out' : 'Error — check console';
    setTimeout(() => { btn.textContent = orig; btn.disabled = false; }, 3000);
  }
}

// ─── Middle Man Manager — _escMgr kept for buildMmCard (customer requests viewer) ──

function _escMgr(s) {
  return String(s || '').replace(/[&<>"']/g, function(c) {
    return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
  });
}

document.addEventListener('visibilitychange', function() {
  if (document.visibilityState === 'visible' && typeof currentClient !== 'undefined' && currentClient?.id) {
    cmOneSignalLogin(false);
  }
});
