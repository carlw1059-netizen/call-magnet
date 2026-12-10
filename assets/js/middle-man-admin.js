// ═══ Middle Man Admin — full page editor ══════════════════ BUILD-20260625 ══
// White business-tool page. Two views: manager (client list) + edit (single).
// Auth: is_admin === true AND email === REAL_ADMIN_EMAIL dual gate.

const MMA_SUPABASE_URL      = '%%SUPABASE_URL%%';
const MMA_SUPABASE_ANON_KEY = '%%SUPABASE_ANON_KEY%%';
const MMA_REAL_ADMIN_EMAIL  = 'car312@hotmail.com';

let mmaSb              = null;
let _editClientId      = null;
let _editClientData    = null;
let _editClientSchedules = [];

// ─── Escape helper ────────────────────────────────────────────────────────────
function _e(s) {
  return String(s || '').replace(/[&<>"']/g, function(c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

// ─── Flash a saved/error message beside a button ──────────────────────────────
function _flash(elId, text, isError) {
  var el = document.getElementById(elId);
  if (!el) return;
  el.textContent = text;
  el.style.color   = isError ? '#CC0000' : '#06D6A0';
  el.style.display = 'inline';
  setTimeout(function() { el.style.display = 'none'; el.style.color = '#06D6A0'; }, isError ? 3000 : 2000);
}

// ─── View switcher ────────────────────────────────────────────────────────────
function showManagerView() {
  _editClientId   = null;
  _editClientData = null;
  var body = document.getElementById('mmaBody');
  body.innerHTML =
    '<div class="mma-section">' +
      '<div class="mma-section-label">All Middle Man Clients</div>' +
      '<div id="mmaClientList"><div class="mma-loading">Loading…</div></div>' +
    '</div>';
  loadManager();
}

function showEditView(clientId) {
  _editClientId   = clientId;
  _editClientData = null;
  var body = document.getElementById('mmaBody');
  body.innerHTML =
    '<button class="mma-back-to-list" id="mmaBackToList">← All clients</button>' +
    '<div id="mmaEditContent"><div class="mma-loading">Loading…</div></div>';
  document.getElementById('mmaBackToList').addEventListener('click', showManagerView);
  loadClientForEdit(clientId);
}

// ─── Manager view: load and render client list ────────────────────────────────
async function loadManager() {
  var listEl = document.getElementById('mmaClientList');
  if (!listEl) return;
  try {
    var result = await mmaSb
      .from('clients')
      .select('id,business_name,vertical,middle_man_enabled,middle_man_slug,is_demo_account,is_locked,demo_active,is_test_account,account_status')
      .order('business_name', { ascending: true });
    if (result.error) throw result.error;

    var clients = (result.data || []).filter(function(c) {
      return (c.middle_man_enabled || c.middle_man_slug) && !c.is_test_account && c.account_status !== 'cancelled';
    });

    if (clients.length === 0) {
      listEl.innerHTML = '<div class="mma-loading">No Middle Man clients found.<br><span style="font-size:13px;color:#BBBBBB;">Enable Middle Man on a client or set a slug to get started.</span></div>';
      return;
    }

    var isAnyDemoActive = clients.some(function(c) { return c.is_demo_account && c.demo_active; });
    var activeDemoId    = isAnyDemoActive ? clients.find(function(c) { return c.is_demo_account && c.demo_active; }).id : null;
    listEl.innerHTML = clients.map(function(c) { return buildClientCard(c, isAnyDemoActive, activeDemoId); }).join('');

    // Wire edit/delete buttons via delegation
    listEl.addEventListener('click', function(ev) {
      var btn = ev.target.closest('.mma-edit-btn');
      if (btn) showEditView(btn.dataset.id);
      var lockBtn = ev.target.closest('.mma-lock-btn, .mma-unlock-btn');
      if (lockBtn) lockUnlockClient(lockBtn);
      var demoToggle = ev.target.closest('.mma-demo-toggle');
      if (demoToggle && !demoToggle.disabled) toggleDemoActive(demoToggle);
      var delBtn = ev.target.closest('.mma-delete-btn');
      if (delBtn) {
        var card = delBtn.closest('.mma-client-card');
        _showDeleteOverlay(card, delBtn.dataset.id, delBtn.dataset.name);
      }
    });
  } catch (err) {
    listEl.innerHTML = '<div class="mma-error">Failed to load: ' + _e(err.message) + '</div>';
  }
}

function buildClientCard(c, isAnyDemoActive, activeDemoId) {
  var liveBadge  = c.middle_man_enabled
    ? '<span class="mma-badge mma-badge-live">LIVE</span>'
    : '<span class="mma-badge mma-badge-off">OFF</span>';
  var vertBadge  = '<span class="mma-badge mma-badge-vert">' + _e(c.vertical || 'unknown') + '</span>';
  var demoBadge  = c.is_demo_account ? '<span class="mma-badge mma-badge-demo">DEMO</span>' : '';
  var slugHtml   = c.middle_man_slug
    ? '<a href="' + 'https://callmagnet.com.au' + '/b/' + encodeURIComponent(c.middle_man_slug) + '" target="_blank" rel="noopener" class="mma-slug-link">' + 'callmagnet.com.au' + '/b/' + _e(c.middle_man_slug) + '</a>'
    : '<span class="mma-no-slug">No slug set</span>';

  var lockCtrl = '';
  if (c.is_demo_account) {
    if (c.is_locked) {
      lockCtrl =
        '<span class="mma-badge mma-badge-locked">LOCKED</span>' +
        '<button class="mma-unlock-btn" data-id="' + _e(c.id) + '" data-locked="1">Unlock</button>';
    } else {
      lockCtrl = '<button class="mma-lock-btn" data-id="' + _e(c.id) + '" data-locked="0">Lock</button>';
    }
  }

  var demoToggleHtml = '';
  if (c.is_demo_account) {
    var isActive   = !!c.demo_active;
    var isDisabled = c.is_locked || (isAnyDemoActive && !isActive);
    demoToggleHtml =
      '<div class="mma-demo-toggle-wrap">' +
        '<span class="mma-demo-toggle-label">Active demo</span>' +
        '<button class="mma-demo-toggle' + (isActive ? ' mma-demo-toggle-on' : '') + '"' +
          ' data-id="' + _e(c.id) + '"' +
          ' data-active="' + (isActive ? '1' : '0') + '"' +
          (isDisabled ? ' disabled' : '') +
          ' title="' + (isActive ? 'Active demo — click to deactivate' : 'Set as active demo') + '">' +
        '</button>' +
      '</div>';
  }

  return '<div class="mma-client-card" style="position:relative;">' +
    '<div class="mma-client-header">' +
      '<div class="mma-client-left">' +
        '<span class="mma-client-name">' + _e(c.business_name) + '</span>' +
        vertBadge + liveBadge + demoBadge +
      '</div>' +
      '<div style="display:flex;gap:6px;align-items:center;">' +
        demoToggleHtml +
        lockCtrl +
        '<button class="mma-edit-btn" data-id="' + _e(c.id) + '">Edit</button>' +
      '</div>' +
    '</div>' +
    slugHtml +
    '<div style="margin-top:2px;text-align:right;">' +
      '<button class="mma-delete-btn" data-id="' + _e(c.id) + '" data-name="' + _e(c.business_name) + '" style="background:#AD1515;color:#fff;border:none;padding:8px 14px;line-height:1.4;border-radius:4px;font-size:13px;cursor:pointer;">Delete Client</button>' +
    '</div>' +
  '</div>';
}

function _showDeleteOverlay(card, clientId, clientName) {
  var overlay = document.createElement('div');
  overlay.className = 'mma-delete-overlay';
  overlay.style.cssText = 'position:absolute;inset:0;background:rgba(0,0,0,0.6);border-radius:inherit;z-index:50;display:flex;align-items:center;justify-content:center;';

  var box = document.createElement('div');
  box.style.cssText = 'background:#fff;border-radius:8px;padding:20px;width:260px;position:relative;font-family:inherit;box-shadow:0 4px 24px rgba(0,0,0,0.3);';

  var closeBtn = document.createElement('button');
  closeBtn.textContent = '✕';
  closeBtn.style.cssText = 'position:absolute;top:8px;right:10px;background:none;border:none;font-size:16px;cursor:pointer;color:#555;line-height:1;';
  closeBtn.addEventListener('click', function() { overlay.remove(); });

  var msg = document.createElement('p');
  msg.style.cssText = 'font-size:14px;font-weight:600;color:#111;margin:0 0 16px;';
  msg.textContent = 'Delete ' + clientName + '? This cannot be undone.';

  var btnRow = document.createElement('div');
  btnRow.style.cssText = 'display:flex;gap:8px;justify-content:flex-end;';

  var cancelBtn = document.createElement('button');
  cancelBtn.textContent = 'Cancel';
  cancelBtn.style.cssText = 'background:#e5e7eb;color:#111;border:none;padding:7px 14px;border-radius:4px;font-size:13px;cursor:pointer;font-family:inherit;';
  cancelBtn.addEventListener('click', function() { overlay.remove(); });

  var confirmBtn = document.createElement('button');
  confirmBtn.textContent = 'Confirm Delete';
  confirmBtn.className = 'confirm-delete-btn';
  confirmBtn.style.cssText = 'background:#AD1515;color:#fff;border:none;padding:7px 14px;border-radius:4px;font-size:13px;cursor:pointer;font-family:inherit;';
  var errMsg = document.createElement('div');
  errMsg.style.cssText = 'font-size:13px;color:#dc2626;margin-top:10px;display:none;';

  confirmBtn.addEventListener('click', async function() {
    confirmBtn.disabled = true;
    confirmBtn.textContent = 'Deleting…';
    errMsg.style.display = 'none';

    try {
      var sessResult = await mmaSb.auth.getSession();
      var token = sessResult.data && sessResult.data.session && sessResult.data.session.access_token;
      var res = await fetch(MMA_SUPABASE_URL + '/functions/v1/delete-client', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
        body: JSON.stringify({ client_id: clientId }),
      });
      var data = await res.json().catch(function() { return {}; });

      if (res.ok && data.success === true) {
        var parentCard = overlay.closest('.mma-client-card');
        if (parentCard) {
          parentCard.remove();
        } else {
          overlay.remove();
        }
      } else {
        throw new Error(data.error || ('Server error ' + res.status));
      }
    } catch (err) {
      confirmBtn.disabled = false;
      confirmBtn.textContent = 'Confirm Delete';
      errMsg.textContent = err instanceof Error ? err.message : String(err);
      errMsg.style.display = 'block';
    }
  });

  btnRow.appendChild(cancelBtn);
  btnRow.appendChild(confirmBtn);
  box.appendChild(closeBtn);
  box.appendChild(msg);
  box.appendChild(btnRow);
  box.appendChild(errMsg);
  overlay.appendChild(box);
  card.appendChild(overlay);
}

function mmaPasswordModal(actionText) {
  return new Promise(function(resolve) {
    var overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.45);z-index:9999;display:flex;align-items:center;justify-content:center;';

    var box = document.createElement('div');
    box.style.cssText = 'background:#FFFFFF;border:1px solid #000000;border-radius:10px;padding:24px;width:320px;box-shadow:0 4px 24px rgba(0,0,0,0.18);font-family:inherit;';

    var labelEl = document.createElement('div');
    labelEl.style.cssText = 'font-size:14px;font-weight:600;color:#000000;margin-bottom:14px;';
    labelEl.textContent = actionText;

    var inputEl = document.createElement('input');
    inputEl.type = 'password';
    inputEl.placeholder = 'Password';
    inputEl.style.cssText = 'width:100%;box-sizing:border-box;border:1px solid #CCCCCC;border-radius:7px;padding:8px 10px;font-size:14px;margin-bottom:6px;outline:none;font-family:inherit;';

    var errEl = document.createElement('div');
    errEl.style.cssText = 'font-size:12px;color:#CC0000;min-height:18px;margin-bottom:12px;';

    var btnsEl = document.createElement('div');
    btnsEl.style.cssText = 'display:flex;gap:8px;justify-content:flex-end;';

    var cancelBtn = document.createElement('button');
    cancelBtn.textContent = 'Cancel';
    cancelBtn.style.cssText = 'background:#F5F5F5;color:#333333;border:1px solid #CCCCCC;border-radius:7px;padding:7px 16px;font-size:13px;font-weight:600;cursor:pointer;font-family:inherit;';

    var okBtn = document.createElement('button');
    okBtn.textContent = 'OK';
    okBtn.style.cssText = 'background:#10b981;color:#FFFFFF;border:none;border-radius:7px;padding:7px 16px;font-size:13px;font-weight:600;cursor:pointer;font-family:inherit;';

    function dismiss(confirmed) {
      document.removeEventListener('keydown', onKey);
      overlay.remove();
      resolve(confirmed);
    }

    function onKey(e) {
      if (e.key === 'Escape') dismiss(false);
      if (e.key === 'Enter')  okBtn.click();
    }

    cancelBtn.addEventListener('click', function() { dismiss(false); });
    okBtn.addEventListener('click', function() {
      if (inputEl.value !== 'Demo2026!') {
        errEl.textContent = 'Incorrect password.';
        inputEl.value = '';
        inputEl.focus();
        return;
      }
      dismiss(true);
    });

    document.addEventListener('keydown', onKey);

    btnsEl.appendChild(cancelBtn);
    btnsEl.appendChild(okBtn);
    box.appendChild(labelEl);
    box.appendChild(inputEl);
    box.appendChild(errEl);
    box.appendChild(btnsEl);
    overlay.appendChild(box);
    document.body.appendChild(overlay);
    setTimeout(function() { inputEl.focus(); }, 30);
  });
}

function mmaFlashError(msg) {
  var el = document.createElement('div');
  el.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#FFFFFF;border:1px solid #CC0000;border-radius:8px;padding:10px 20px;font-size:13px;color:#CC0000;font-weight:600;z-index:10000;box-shadow:0 2px 12px rgba(0,0,0,0.12);font-family:inherit;';
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(function() { el.remove(); }, 3500);
}

async function lockUnlockClient(btn) {
  var id       = btn.dataset.id;
  var isLocked = btn.dataset.locked === '1';
  var action   = isLocked ? 'unlock' : 'lock';
  var confirmed = await mmaPasswordModal('Enter the demo password to ' + action + ' this client:');
  if (!confirmed) return;
  btn.disabled = true;
  btn.textContent = '…';
  try {
    var res = await mmaSb.from('clients').update({ is_locked: !isLocked }).eq('id', id);
    if (res.error) throw res.error;
    showManagerView();
  } catch (err) {
    mmaFlashError('Error: ' + err.message);
    btn.disabled = false;
    btn.textContent = isLocked ? 'Unlock' : 'Lock';
  }
}

async function toggleDemoActive(btn) {
  var clientId       = btn.dataset.id;
  var currentlyActive = btn.dataset.active === '1';
  var newActive       = !currentlyActive;

  // Optimistic DOM update — instant visual response
  if (newActive) {
    btn.classList.add('mma-demo-toggle-on');
    btn.dataset.active = '1';
    btn.title = 'Active demo — click to deactivate';
    document.querySelectorAll('.mma-demo-toggle').forEach(function(t) {
      if (t !== btn) t.disabled = true;
    });
  } else {
    btn.classList.remove('mma-demo-toggle-on');
    btn.dataset.active = '0';
    btn.title = 'Set as active demo';
    document.querySelectorAll('.mma-demo-toggle').forEach(function(t) {
      if (t !== btn) t.disabled = false;
    });
  }

  // Background Supabase update — revert via full re-render only on failure
  try {
    var res = await mmaSb.from('clients').update({ demo_active: newActive }).eq('id', clientId);
    if (res.error) throw res.error;
  } catch (err) {
    alert('Error updating demo state: ' + err.message);
    loadManager();
  }
}

// ─── Edit view: fetch client and render editor ────────────────────────────────
async function loadClientForEdit(clientId) {
  var content = document.getElementById('mmaEditContent');
  if (!content) return;
  try {
    var result = await mmaSb
      .from('clients')
      .select('id,business_name,email,vertical,middle_man_enabled,middle_man_slug,booking_url,middle_man_logo_url,middle_man_promo_text,middle_man_background_url,middle_man_background_type,middle_man_background_poster_url,middle_man_buttons,middle_man_updated_at,is_demo_account,is_locked,customer_sms_template,twilio_number,twilio_number_2,schedule_enabled,manual_line_override,social_enabled,social_instagram,social_instagram_color,social_facebook,social_facebook_color,social_tiktok,social_tiktok_color,social_youtube,social_youtube_color,social_whatsapp,social_whatsapp_color,social_spotify,social_spotify_color,social_soundcloud,social_soundcloud_color')
      .eq('id', clientId)
      .single();
    if (result.error) throw result.error;
    _editClientData = result.data;
  // Load client_schedules rows for this client
  var schedResult = await mmaSb.from('client_schedules').select('*').eq('client_id', result.data.id).order('day_of_week');
  _editClientSchedules = schedResult.data || [];
    const { data: staffRows } = await mmaSb
      .from('staff')
      .select('id, name, email')
      .eq('client_id', clientId);
    window._cmStaff = staffRows || [];
    renderEditBody(result.data);
  } catch (err) {
    console.error('[loadClientForEdit] ERROR:', err);
    content.innerHTML = '<div class="mma-error">Failed to load client: ' + _e(err.message) + '</div>';
  }
}

function renderEditBody(client) {
  var content = document.getElementById('mmaEditContent');
  if (!content) return;

  // Parse buttons
  var buttons = [];
  try {
    buttons = Array.isArray(client.middle_man_buttons)
      ? client.middle_man_buttons
      : JSON.parse(client.middle_man_buttons || '[]');
  } catch (_) { buttons = []; }

  var enabledOn = !!client.middle_man_enabled;
  var slug      = client.middle_man_slug || '';
  var promo     = client.middle_man_promo_text || '';
  var bgUrl     = client.middle_man_background_url || '';
  var bgType    = client.middle_man_background_type || 'image';
  var hasPhoto  = !!(bgUrl && bgType === 'image');
  var hasVideo  = !!(bgUrl && bgType === 'video');

  // ── 0. Logo upload
  var logoSection =
    '<div>' +
      '<div class="mma-section-label">Business Logo</div>' +
      '<div class="mma-section-hint" style="font-size:12px;color:#000000;margin-bottom:8px;">Shown at the top of the Middle Man page instead of the business name text. PNG with transparent background works best. To change the logo, simply upload a new one — it replaces the existing one automatically.</div>' +
      ((_editClientData.middle_man_logo_url)
        ? '<img id="mmaLogoPreview" src="' + _editClientData.middle_man_logo_url + '" style="max-height:80px;max-width:200px;object-fit:contain;margin-bottom:10px;display:block;border-radius:6px;" />'
        : '<div id="mmaLogoPreview" style="margin-bottom:10px;font-size:12px;color:#000000;">No logo uploaded yet.</div>') +
      '<div style="display:flex;gap:8px;align-items:center;">' +
        '<input id="mmaLogoInput" type="file" accept="image/png,image/jpeg,image/webp,image/gif" style="flex:1;font-size:13px;" />' +
        '<button id="mmaLogoUploadBtn" class="mma-save-btn">Upload</button>' +
      '</div>' +
      '<div id="mmaLogoMsg" class="mma-saved-msg" style="margin-left:0;margin-top:6px;"></div>' +
      '<button id="mmaLogoRemoveBtn" class="mma-save-btn" style="margin-top:8px;background:#cc3333;">Remove logo</button>' +
    '</div>';

  // ── 1. Heading (FIX 1: 22px)
  var heading =
    '<div style="font-size:22px;font-weight:700;color:#111;margin-bottom:20px;">' +
      _e(client.business_name) +
    '</div>';

  // Shared styles for the rebuilt cards
  var H   = 'font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#10b981;margin-bottom:14px;';
  var LBL = 'font-size:14px;font-weight:600;color:#000;white-space:nowrap;';
  var DIV = '<div style="border-top:1px solid #e5e7eb;margin:20px 0;"></div>';
  var OUTLINE = 'background:#fff;color:#10b981;border:2px solid #10b981;';

  // ── 1. Middle Man toggle card. toggleEnabled() updates the pill and #mmaEnabledDesc.
  var toggleCard =
    '<div class="mma-section">' +
      '<div style="' + H + '">Middle Man</div>' +
      '<div style="display:flex;align-items:center;gap:12px;">' +
        '<div id="mmaToggleBtn" style="width:44px;height:24px;border-radius:12px;background:' + (enabledOn ? '#10b981' : '#ccc') + ';position:relative;cursor:pointer;flex-shrink:0;" title="Click to switch Middle Man on or off">' +
          '<span id="mmaToggleKnob" style="position:absolute;width:18px;height:18px;border-radius:50%;background:#fff;top:50%;transform:translateY(-50%);' + (enabledOn ? 'right:3px;' : 'left:3px;') + 'box-shadow:0 1px 3px rgba(0,0,0,.3);"></span>' +
        '</div>' +
        '<span id="mmaToggleLabel" style="font-size:13px;font-weight:700;color:' + (enabledOn ? '#10b981' : '#000') + ';">' + (enabledOn ? 'ON' : 'OFF') + '</span>' +
        '<span id="mmaEnabledDesc" style="font-size:13px;color:#000;margin-left:4px;">' + (enabledOn ? 'Missed-call SMS and Middle Man page are active.' : 'Currently OFF — hidden from customers') + '</span>' +
      '</div>' +
    '</div>';

  // ── 2. Short Link & SMS card.
  // Slug is locked once set — changing it breaks every existing link for that client.
  var _smsTmplVal = client.customer_sms_template || '';
  var smsCard =
    '<div class="mma-section">' +
      '<div style="' + H + '">Short Link &amp; SMS</div>' +
      '<div style="display:flex;align-items:center;gap:10px;margin-bottom:12px;padding-bottom:12px;border-bottom:1px solid #eee;">' +
        '<span style="width:110px;flex-shrink:0;font-family:monospace;' + LBL + '">cm1.au /</span>' +
        '<input id="mmaSlugInput" class="mma-field-input" value="' + _e(slug) + '" placeholder="your-slug" maxlength="50"' + (slug ? ' disabled' : '') + ' style="font-family:monospace;max-width:220px;' + (slug ? 'color:#6b7280;cursor:not-allowed;' : '') + '" />' +
        (slug
          ? '<button class="mma-save-btn" disabled style="cursor:not-allowed;">Save slug 🔒</button>'
          : '<button id="mmaSlugSaveBtn" class="mma-save-btn">Save slug</button>') +
        (slug ? '<span style="font-size:12px;color:#888;">🔒 locked</span>' : '') +
        '<span id="mmaSlugMsg" class="mma-saved-msg"></span>' +
      '</div>' +
      '<div style="display:flex;align-items:center;gap:10px;margin-bottom:12px;">' +
        '<span style="width:110px;flex-shrink:0;' + LBL + '">Template</span>' +
        '<input id="mmaSmsTmpl" class="mma-field-input" value="' + _e(_smsTmplVal) + '" placeholder="Hi — missed your call. Book: cm1.au/' + _e(slug) + ' · Reply STOP to opt out" />' +
      '</div>' +
      '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">' +
        '<button id="mmaSmsSaveBtn" style="background:#000;color:#fff;border:none;border-radius:6px;padding:9px 18px;font-size:14px;font-weight:700;cursor:pointer;white-space:nowrap;">Save SMS</button>' +
        '<button id="mmaSmsTestBtn" style="background:#000;color:#fff;border:none;border-radius:6px;padding:9px 18px;font-size:14px;font-weight:700;cursor:pointer;white-space:nowrap;">Send test SMS</button>' +
        '<input type="tel" id="mmaSmsTestTo" autocomplete="off" data-lpignore="true" placeholder="+61412345678" style="border:1px solid #ccc;border-radius:6px;padding:8px 10px;font-size:14px;color:#000;background:#fff;font-family:inherit;width:180px;" />' +
      '</div>' +
      '<div id="mmaSmsTestTag" style="font-size:12px;font-weight:700;min-height:18px;margin-top:6px;"></div>' +
      '<div id="mmaSmsSaveMsg" style="font-size:13px;font-weight:600;margin-top:4px;display:none;"></div>' +
    '</div>';

  // ── 3. Client Login card (email shown read-only + password reset)
  var clientLoginCard =
    '<div class="mma-section">' +
      '<div style="' + H + '">Client Login</div>' +
      '<div style="display:flex;align-items:center;gap:10px;">' +
        '<span style="width:110px;flex-shrink:0;' + LBL + '">Email</span>' +
        '<input type="email" class="mma-field-input" value="' + _e(client.email || '') + '" readonly style="font-family:monospace;flex:1;" />' +
        '<button id="mmaPwSaveBtn" style="background:#fff;color:#10b981;border:1.5px solid #10b981;border-radius:6px;padding:0 16px;height:36px;font-size:13px;font-weight:700;cursor:pointer;white-space:nowrap;">Reset password</button>' +
      '</div>' +
      '<div id="mmaPwMsg" class="mma-saved-msg" style="margin-left:0;margin-top:6px;"></div>' +
    '</div>';

  // ── 5. Promo text (FIX 1: 13px, FIX 2: #000)
  var promoSection =
    '<div>' +
      '<div class="mma-section-label">Promo Text</div>' +
      '<div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px;">' +
        '<span style="font-size:13px;color:#000000;">Shown above buttons on the Middle Man page</span>' +
        '<span id="mmaPromoCount" style="font-size:13px;color:#000000;">' + promo.length + '/80</span>' +
      '</div>' +
      '<textarea id="mmaPromoInput" rows="2" maxlength="80" class="mma-field-input" style="resize:none;line-height:1.4;" placeholder="Short message shown to customers…">' + _e(promo) + '</textarea>' +
      '<div style="display:flex;align-items:center;margin-top:8px;">' +
        '<button id="mmaPromoSaveBtn" class="mma-save-btn">Save</button>' +
        '<span id="mmaPromoMsg" class="mma-saved-msg">✓ Saved</span>' +
      '</div>' +
    '</div>';

  // ── 5a+5b. Combined Background Media section (video + photo + live preview columns)
  var mediaSection =
    '<div>' +
      '<div class="mma-section-label">Background Media</div>' +
      '<div style="display:flex;gap:16px;align-items:flex-start;flex-wrap:wrap;">' +

        // VIDEO COLUMN — hidden on the Socials tab
        '<div id="mmaVideoCol" style="display:flex;flex-direction:column;align-items:center;gap:8px;flex:0 0 auto;width:185px;min-height:320px;">' +
          '<div class="mma-media-label">Video</div>' +
          (bgType === 'video' && bgUrl
            ? '<video id="mmaVideoPreview" class="mma-video-preview" autoplay muted playsinline loop data-src="' + _e(bgUrl) + '"></video>'
            : '<div id="mmaVideoPreview" class="mma-video-placeholder">▶</div>') +
          '<button id="mmaVideoUploadBtn" class="mma-save-btn">Upload video</button>' +
          '<div class="mma-info" style="text-align:center;font-size:13px;font-weight:700;">MP4, vertical 9:16.</div>' +
          '<div id="mmaVideoProgress" class="mma-progress"></div>' +
          '<div id="mmaVideoErr" class="mma-err"></div>' +
          '<p class="mma-btn-hint" style="margin-top:6px;color:#000;font-size:11px;">H.264 MP4 only. Faststart encoding is automatic.</p>' +
          '<div id="mmaVideoStatus" style="display:none;width:185px;margin-top:8px;border-radius:6px;overflow:hidden;border:1px solid #e5e7eb;">' +
            '<div id="mmaVideoStatusBar" style="height:4px;width:0%;background:#10b981;transition:width 0.3s;"></div>' +
            '<div id="mmaVideoStatusText" style="font-size:10px;padding:6px 8px;color:#000;background:#f9fafb;"></div>' +
          '</div>' +
          (bgType === 'video' && bgUrl ? '<button id="mmaVideoRemoveBtn" class="mma-remove-bg-btn">Remove video</button>' : '') +
        '</div>' +

        // PHOTO COLUMN
        '<div style="display:flex;flex-direction:column;align-items:center;gap:8px;flex:0 0 auto;width:185px;min-height:320px;">' +
          '<div class="mma-media-label">Photo</div>' +
          (bgType === 'image' && bgUrl
            ? '<img src="' + _e(bgUrl) + '?v=' + Date.now() + '" id="mmaPhotoThumb" class="mma-bg-thumb" alt="Background photo" />'
            : '<div id="mmaPhotoThumb" class="mma-video-placeholder" style="font-size:24px;">★</div>') +
          '<button id="mmaPhotoUploadBtn" class="mma-save-btn">Upload photo</button>' +
          '<div class="mma-info" style="text-align:center;font-size:13px;font-weight:700;">JPG or PNG, portrait. Max 5 MB.</div>' +
          '<div id="mmaPhotoProgress" class="mma-progress"></div>' +
          '<div id="mmaPhotoErr" class="mma-err"></div>' +
          '<button id="mmaPhotoRemoveBtn" class="mma-remove-bg-btn"' + (!(bgType === 'image' && bgUrl) ? ' style="opacity:0.3;pointer-events:none;"' : '') + '>Remove photo</button>' +
        '</div>' +

        // LIVE PREVIEW COLUMN — iPhone 15 proportions
        '<div style="display:flex;flex-direction:column;align-items:center;gap:8px;flex:0 0 auto;">' +
          '<div class="mma-media-label">Live preview</div>' +
          '<div class="mma-preview-phone" id="mmaPreviewPhone">' +
            '<div class="mma-preview-notch"></div>' +
            '<div class="mma-preview-screen" id="mmaPreviewScreen"></div>' +
          '</div>' +
        '</div>' +

      '</div>' +
    '</div>';

  // ── 6. Buttons
  var btnRows = buttons.filter(Boolean).map(function(b, i) { return buildBtnRowHtml(b, i); }).join('');
  var btnsSection =
    '<div>' +
      '<div class="mma-section-label">Customer Buttons</div>' +
      '<div style="display:flex;align-items:center;border-bottom:2px solid #e5e7eb;margin-bottom:16px;">' +
        '<div id="mmaBtnTabs" style="display:flex;gap:0;flex:1;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;-ms-overflow-style:none;white-space:nowrap;"></div>' +
        '<button id="mmaAddBtnBtn" style="flex-shrink:0;width:34px;height:34px;border:none;border-bottom:3px solid transparent;background:none;font-size:20px;font-weight:300;color:#10b981;cursor:pointer;padding:0;line-height:1;" title="Add button">+</button>' +
      '</div>' +
      '<div id="mmaBtnBuilder">' + btnRows + '</div>' +
      '<div style="display:flex;align-items:center;gap:10px;margin-top:8px;">' +
        '<button id="mmaSaveBtnsBtn" class="mma-save-btn">Save buttons</button>' +
        '<span id="mmaBtnsMsg" class="mma-saved-msg">✓ Saved</span>' +
      '</div>' +
    '</div>';

  // ── 7. Social Media
  var SOCIAL_PLATFORMS = [
    { key: 'instagram',  label: 'Instagram',  placeholder: 'https://instagram.com/yourvenue' },
    { key: 'facebook',   label: 'Facebook',   placeholder: 'https://facebook.com/yourvenue' },
    { key: 'tiktok',     label: 'TikTok',     placeholder: 'https://tiktok.com/@yourvenue' },
    { key: 'youtube',    label: 'YouTube',    placeholder: 'https://youtube.com/yourchannel' },
    { key: 'whatsapp',   label: 'WhatsApp',   placeholder: 'https://wa.me/61400000000' },
    { key: 'spotify',    label: 'Spotify',    placeholder: 'https://open.spotify.com/artist/...' },
    { key: 'soundcloud', label: 'SoundCloud', placeholder: 'https://soundcloud.com/yourvenue' },
  ];
  var socialOn = !!client.social_enabled;
  var socialRowsHtml = SOCIAL_PLATFORMS.map(function(p) {
    var urlVal   = _e(client['social_' + p.key] || '');
    var colorVal = _e(client['social_' + p.key + '_color'] || '#ffffff');
    return '<div class="mma-social-row" data-platform="' + p.key + '" style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">' +
      '<span style="width:90px;font-size:13px;font-weight:700;color:#000;flex-shrink:0;">' + p.label + '</span>' +
      '<input type="url" id="mma-' + p.key + '-url" placeholder="' + p.placeholder + '" value="' + urlVal + '" class="mma-field-input" style="flex:1;min-width:0;" />' +
      '<input type="color" id="mma-' + p.key + '-color" class="mma-social-color" value="' + colorVal + '" title="Icon colour" style="width:36px;height:32px;padding:2px;border:none;border-radius:6px;cursor:pointer;background:none;flex-shrink:0;" />' +
      '<input type="text" id="mma-' + p.key + '-hex" class="mma-social-hex" value="' + colorVal + '" maxlength="7" placeholder="#rrggbb" style="width:62px;padding:3px 5px;font-size:11px;font-family:monospace;border:1px solid #ccc;border-radius:5px;background:#fff;color:#111;outline:none;flex-shrink:0;" />' +
    '</div>';
  }).join('');
  var socialSection =
    '<div>' +
      '<div class="mma-section-label">Social Media</div>' +
      '<div style="display:flex;align-items:center;border-bottom:2px solid #e5e7eb;margin-bottom:16px;">' +
        '<div id="mmaSocialTabs" style="display:flex;gap:0;flex:1;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;-ms-overflow-style:none;white-space:nowrap;"></div>' +
        '<button id="mmaSocialToggleBtn" class="mma-toggle-btn ' + (socialOn ? 'mma-toggle-on' : 'mma-toggle-off') + '" style="flex-shrink:0;margin-left:8px;" title="Show/hide social icons on page">' +
          (socialOn ? 'ON' : 'OFF') +
        '</button>' +
      '</div>' +
      '<div id="mmaSocialPlatforms">' + socialRowsHtml + '</div>' +
      '<div style="display:flex;align-items:center;gap:10px;margin-top:12px;">' +
        '<button id="mmaSocialSaveBtn" class="mma-save-btn">Save social media</button>' +
        '<span id="mmaSocialMsg" class="mma-saved-msg">&#10003; Saved</span>' +
      '</div>' +
    '</div>';

  // ── 8. Notification Messages
  var notifSection = buildNotifSection(buttons);

  var DAYS = ['monday','tuesday','wednesday','thursday','friday','saturday','sunday'];
  var DAY_LABELS = { monday:'Monday', tuesday:'Tuesday', wednesday:'Wednesday', thursday:'Thursday', friday:'Friday', saturday:'Saturday', sunday:'Sunday' };
  var schedMap = {};
  (_editClientSchedules || []).forEach(function(row) { schedMap[row.day_of_week] = row; });

  var dayRows = DAYS.map(function(day) {
    var row = schedMap[day] || {};
    var active = row.is_active !== false;
    var l1s = (row.line1_start || '').substring(0,5);
    var l1e = (row.line1_end   || '').substring(0,5);
    var l2s = (row.line2_start || '').substring(0,5);
    var l2e = (row.line2_end   || '').substring(0,5);
    return '<div class="mma-schedule-day" data-day="' + day + '" style="border:1px solid #e5e7eb;border-radius:8px;padding:12px;margin-bottom:8px;">' +
      '<div style="display:flex;align-items:center;gap:10px;margin-bottom:10px;">' +
        '<input type="checkbox" class="mma-sched-active" ' + (active ? 'checked' : '') + ' style="width:16px;height:16px;cursor:pointer;" />' +
        '<div style="font-size:13px;font-weight:700;color:#10b981;letter-spacing:0.04em;text-transform:uppercase;">' + DAY_LABELS[day] + '</div>' +
      '</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
        '<div style="flex:1;min-width:120px;">' +
          '<div style="font-size:11px;font-weight:700;color:#000;text-transform:uppercase;letter-spacing:0.04em;margin-bottom:3px;">Line 1 from</div>' +
          '<input type="time" class="mma-sched-l1s mma-field-input" value="' + _e(l1s) + '" style="width:100%;" />' +
        '</div>' +
        '<div style="flex:1;min-width:120px;">' +
          '<div style="font-size:11px;font-weight:700;color:#000;text-transform:uppercase;letter-spacing:0.04em;margin-bottom:3px;">Line 1 until</div>' +
          '<input type="time" class="mma-sched-l1e mma-field-input" value="' + _e(l1e) + '" style="width:100%;" />' +
        '</div>' +
        '<div style="flex:1;min-width:120px;">' +
          '<div style="font-size:11px;font-weight:700;color:#000;text-transform:uppercase;letter-spacing:0.04em;margin-bottom:3px;">Line 2 from</div>' +
          '<input type="time" class="mma-sched-l2s mma-field-input" value="' + _e(l2s) + '" style="width:100%;" />' +
        '</div>' +
        '<div style="flex:1;min-width:120px;">' +
          '<div style="font-size:11px;font-weight:700;color:#000;text-transform:uppercase;letter-spacing:0.04em;margin-bottom:3px;">Line 2 until</div>' +
          '<input type="time" class="mma-sched-l2e mma-field-input" value="' + _e(l2e) + '" style="width:100%;" />' +
        '</div>' +
      '</div>' +
    '</div>';
  }).join('');

  var scheduleSection =
    '<div class="mma-section">' +
      '<div class="mma-section-label">Call Schedule</div>' +
      '<p class="mma-btn-hint" style="margin-bottom:14px;">Two-number auto-schedule. Line 1 is your primary number. Line 2 is your secondary. Set the active hours for each per day. Blank days fall back to Line 1. SMS always fires regardless.</p>' +
      '<div style="margin-bottom:14px;">' +
        '<div style="font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#10b981;margin-bottom:4px;">Secondary Twilio Number (Line 2)</div>' +
        '<input id="mmaTwilioNumber2" type="text" class="mma-field-input" placeholder="+61489000000" value="' + _e(client.twilio_number_2 || '') + '" />' +
        '<div id="mmaTwilioNumber2Err" style="font-size:12px;color:#CC0000;margin-top:4px;display:none;"></div>' +
      '</div>' +
      '<div style="display:flex;align-items:center;gap:10px;margin-bottom:14px;">' +
        '<div style="font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#10b981;">Enable Schedule</div>' +
        '<input id="mmaScheduleEnabled" type="checkbox"' + (client.schedule_enabled ? ' checked' : '') + ' style="width:18px;height:18px;cursor:pointer;" />' +
      '</div>' +
      '<div style="margin-bottom:14px;">' +
        '<div style="font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#10b981;margin-bottom:4px;">Manual Line Override</div>' +
        '<div style="font-size:12px;color:#000;margin-bottom:6px;">Override the schedule and force a specific line. Set to Auto to use the schedule.</div>' +
        '<select id="mmaManualOverride" class="mma-field-input">' +
          '<option value=""' + (!client.manual_line_override ? ' selected' : '') + '>Auto (use schedule)</option>' +
          '<option value="1"' + (client.manual_line_override === 1 ? ' selected' : '') + '>Force Line 1</option>' +
          '<option value="2"' + (client.manual_line_override === 2 ? ' selected' : '') + '>Force Line 2</option>' +
        '</select>' +
      '</div>' +
      '<div id="mmaScheduleDays">' + dayRows + '</div>' +
      '<div style="display:flex;align-items:center;gap:10px;margin-top:12px;">' +
        '<button id="mmaScheduleSaveBtn" class="mma-save-btn">Save schedule</button>' +
        '<span id="mmaScheduleMsg" class="mma-saved-msg">&#10003; Saved</span>' +
      '</div>' +
    '</div>';

  // ── 4. Page Content card — Phone / Socials tabs.
  // ponytail: one set of page data, so both tabs show the same sections. Socials only adds the
  // bio slug row and hides the Video column. Split the data when the bio page gets its own columns.
  var bioSlug = client.bio_slug || '';
  // ponytail: the bio page has no background columns yet, so these stay empty. Read them from client when the columns exist.
  var bioBgUrl = '', bioBgType = '';
  var TAB = 'padding:8px 16px;border:none;border-bottom:3px solid transparent;background:none;font-size:14px;font-weight:700;cursor:pointer;white-space:nowrap;';

  var sharedSocialHtml =
    '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">' +
      '<div style="font-size:11px;font-weight:700;color:#000;text-transform:uppercase;letter-spacing:.07em;">Social Media</div>' +
      '<div style="display:flex;align-items:center;gap:7px;">' +
        '<div id="mmaSocialToggleTrack" style="width:44px;height:24px;border-radius:12px;background:' + (!!client.social_enabled ? '#10b981' : '#ccc') + ';position:relative;cursor:pointer;flex-shrink:0;">' +
          '<span id="mmaSocialToggleKnob" style="position:absolute;width:18px;height:18px;border-radius:50%;background:#fff;top:50%;transform:translateY(-50%);' + (!!client.social_enabled ? 'right:3px;' : 'left:3px;') + 'box-shadow:0 1px 3px rgba(0,0,0,.3);"></span>' +
        '</div>' +
        '<span id="mmaSocialToggleLabel" style="font-size:12px;font-weight:700;color:' + (!!client.social_enabled ? '#10b981' : '#000') + ';">' + (!!client.social_enabled ? 'ON' : 'OFF') + '</span>' +
      '</div>' +
    '</div>' +
    '<div id="mmaSocialTabs" style="display:flex;overflow-x:auto;border-bottom:1px solid #ddd;margin-bottom:12px;scrollbar-width:none;-ms-overflow-style:none;white-space:nowrap;"></div>' +
    '<div id="mmaSocialPlatforms">' + socialRowsHtml + '</div>' +
    '<div style="display:flex;align-items:center;gap:10px;margin-top:12px;">' +
      '<button id="mmaSocialSaveBtn" class="mma-save-btn">Save social media</button>' +
      '<span id="mmaSocialMsg" class="mma-saved-msg">&#10003; Saved</span>' +
    '</div>';

  var phonePanelHtml =
    '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">' +
      '<div class="mma-section-label" style="margin-bottom:0;">Logo</div>' +
      '<div style="display:flex;align-items:center;gap:7px;">' +
        '<div style="width:44px;height:24px;border-radius:12px;background:#10b981;position:relative;cursor:pointer;flex-shrink:0;">' +
          '<span style="position:absolute;width:18px;height:18px;border-radius:50%;background:#fff;top:50%;transform:translateY(-50%);right:3px;box-shadow:0 1px 3px rgba(0,0,0,.3);"></span>' +
        '</div>' +
        '<span style="font-size:12px;font-weight:700;color:#10b981;">ON</span>' +
      '</div>' +
    '</div>' +
    '<div style="display:flex;align-items:center;gap:14px;margin-bottom:10px;">' +
      ((_editClientData.middle_man_logo_url)
        ? '<img id="mmaLogoPreview" src="' + _editClientData.middle_man_logo_url + '" style="width:56px;height:56px;object-fit:contain;border:1px solid #ccc;border-radius:3px;" />'
        : '<div id="mmaLogoPreview" style="width:56px;height:56px;border:1px dashed #ccc;border-radius:3px;background:#f5f5f5;display:flex;align-items:center;justify-content:center;font-size:9px;color:#ccc;">No logo</div>') +
      '<button id="mmaLogoUploadBtn" class="mma-save-btn">Upload logo</button>' +
      '<input id="mmaLogoInput" type="file" accept="image/png,image/jpeg,image/webp,image/gif" style="display:none;" />' +
      '<button id="mmaLogoRemoveBtn" class="mma-save-btn" style="background:#fff;color:#c00;border:1px solid #c00;">Remove logo</button>' +
    '</div>' +
    '<div id="mmaLogoMsg" class="mma-saved-msg" style="margin-left:0;margin-top:0;margin-bottom:10px;"></div>' +
    '<hr style="border:none;border-top:1px solid #eee;margin:14px 0;" />' +
    '<div class="mma-section-label">Background Media</div>' +
    '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;max-width:780px;border:1px solid #ddd;border-radius:3px;overflow:hidden;">' +
      '<div id="mmaVideoCol" style="padding:14px 12px;display:flex;flex-direction:column;align-items:center;gap:8px;border-right:1px solid #ddd;">' +
        '<div style="font-size:11px;font-weight:700;color:#000;text-transform:uppercase;letter-spacing:.06em;align-self:flex-start;margin-bottom:4px;">Video</div>' +
        (bgType === 'video' && bgUrl
          ? '<video id="mmaVideoPreview" class="mma-video-preview" autoplay muted playsinline loop data-src="' + _e(bgUrl) + '" style="width:100%;aspect-ratio:9/16;border-radius:3px;object-fit:cover;"></video>'
          : '<div id="mmaVideoPreview" class="mma-video-placeholder" style="width:100%;aspect-ratio:9/16;border-radius:3px;background:#f0f0f0;border:1px solid #e0e0e0;display:flex;align-items:center;justify-content:center;font-size:24px;">▶</div>') +
        '<button id="mmaVideoUploadBtn" class="mma-save-btn" style="width:100%;justify-content:center;font-size:12px;">Upload video</button>' +
        '<div style="text-align:center;font-size:10px;color:#000;line-height:1.4;">MP4, vertical 9:16.<br>H.264 only.</div>' +
        '<div id="mmaVideoProgress" class="mma-progress"></div>' +
        '<div id="mmaVideoErr" class="mma-err"></div>' +
        '<div id="mmaVideoStatus" style="display:none;width:100%;margin-top:8px;border-radius:6px;overflow:hidden;border:1px solid #e5e7eb;">' +
          '<div id="mmaVideoStatusBar" style="height:4px;width:0%;background:#10b981;transition:width 0.3s;"></div>' +
          '<div id="mmaVideoStatusText" style="font-size:10px;padding:6px 8px;color:#000;background:#f9fafb;"></div>' +
        '</div>' +
        (bgType === 'video' && bgUrl ? '<button id="mmaVideoRemoveBtn" class="mma-save-btn" style="background:#fff;color:#c00;border:1px solid #c00;font-size:11px;width:100%;justify-content:center;">Remove video</button>' : '<div style="height:30px;"></div>') +
      '</div>' +
      '<div style="padding:14px 12px;display:flex;flex-direction:column;align-items:center;gap:8px;border-right:1px solid #ddd;">' +
        '<div style="font-size:11px;font-weight:700;color:#000;text-transform:uppercase;letter-spacing:.06em;align-self:flex-start;margin-bottom:4px;">Photo</div>' +
        (bgType === 'image' && bgUrl
          ? '<img src="' + _e(bgUrl) + '?v=' + Date.now() + '" id="mmaPhotoThumb" class="mma-bg-thumb" alt="Background photo" style="width:100%;aspect-ratio:9/16;border-radius:3px;object-fit:cover;" />'
          : '<div id="mmaPhotoThumb" style="width:100%;aspect-ratio:9/16;border-radius:3px;background:#f0f0f0;border:1px solid #e0e0e0;display:flex;align-items:center;justify-content:center;font-size:36px;color:#ccc;">★</div>') +
        '<button id="mmaPhotoUploadBtn" class="mma-save-btn" style="width:100%;justify-content:center;font-size:12px;">Upload photo</button>' +
        '<div style="text-align:center;font-size:10px;color:#000;line-height:1.4;">JPG or PNG, portrait.<br>Max 5 MB.</div>' +
        '<div id="mmaPhotoProgress" class="mma-progress"></div>' +
        '<div id="mmaPhotoErr" class="mma-err"></div>' +
        '<button id="mmaPhotoRemoveBtn" class="mma-save-btn" style="background:#fff;color:#c00;border:1px solid #c00;font-size:11px;width:100%;justify-content:center;' + (!(bgType === 'image' && bgUrl) ? 'visibility:hidden;' : '') + '">Remove photo</button>' +
      '</div>' +
      '<div style="padding:14px 12px;display:flex;flex-direction:column;align-items:center;gap:8px;">' +
        '<div style="font-size:11px;font-weight:700;color:#000;text-transform:uppercase;letter-spacing:.06em;align-self:flex-start;margin-bottom:4px;">Live preview</div>' +
        '<div class="mma-preview-phone" id="mmaPreviewPhone">' +
          '<div class="mma-preview-notch"></div>' +
          '<div class="mma-preview-screen" id="mmaPreviewScreen"></div>' +
        '</div>' +
      '</div>' +
    '</div>' +
    '<hr style="border:none;border-top:1px solid #eee;margin:14px 0;" />' +
    '<div class="mma-section-label">Customer Buttons</div>' +
    '<div style="display:flex;align-items:center;border-bottom:2px solid #e5e7eb;margin-bottom:16px;">' +
      '<div id="mmaBtnTabs" style="display:flex;gap:0;flex:1;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;-ms-overflow-style:none;white-space:nowrap;"></div>' +
      '<button id="mmaAddBtnBtn" style="flex-shrink:0;width:34px;height:34px;border:none;border-bottom:3px solid transparent;background:none;font-size:20px;font-weight:300;color:#10b981;cursor:pointer;padding:0;line-height:1;" title="Add button">+</button>' +
    '</div>' +
    '<div id="mmaBtnBuilder">' + btnRows + '</div>' +
    '<div style="display:flex;align-items:center;gap:10px;margin-top:8px;">' +
      '<button id="mmaSaveBtnsBtn" class="mma-save-btn">Save buttons</button>' +
      '<span id="mmaBtnsMsg" class="mma-saved-msg">&#10003; Saved</span>' +
    '</div>' +
    '<hr style="border:none;border-top:1px solid #eee;margin:14px 0;" />' +
    '<div class="mma-section-label">Promo Text</div>' +
    '<div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px;">' +
      '<span style="font-size:13px;color:#000;">Shown above buttons on the Middle Man page</span>' +
      '<span id="mmaPromoCount" style="font-size:13px;color:#000;">' + promo.length + '/80</span>' +
    '</div>' +
    '<textarea id="mmaPromoInput" rows="2" maxlength="80" class="mma-field-input" style="resize:none;line-height:1.4;" placeholder="Short message shown to customers…">' + _e(promo) + '</textarea>' +
    '<div style="display:flex;align-items:center;margin-top:8px;">' +
      '<button id="mmaPromoSaveBtn" class="mma-save-btn">Save</button>' +
      '<span id="mmaPromoMsg" class="mma-saved-msg">&#10003; Saved</span>' +
    '</div>' +
    '<hr style="border:none;border-top:1px solid #eee;margin:14px 0;" />';

  var socialsPanelHtml =
    '<div style="display:flex;align-items:center;gap:10px;margin-bottom:14px;padding-bottom:14px;border-bottom:1px solid #eee;">' +
      '<span style="width:110px;flex-shrink:0;font-family:monospace;font-size:13px;font-weight:600;color:#000;">cm1.au /</span>' +
      '<input id="mmaBioSlugInput" class="mma-field-input" value="' + _e(bioSlug) + '" style="font-family:monospace;max-width:140px;flex:none;" placeholder="short-slug" />' +
      '<button id="mmaBioSlugSaveBtn" class="mma-save-btn">Save slug</button>' +
      '<span style="font-size:12px;color:#000;margin-left:6px;">(put this in your Instagram bio)</span>' +
    '</div>' +
    '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">' +
      '<div class="mma-section-label" style="margin-bottom:0;">Logo</div>' +
    '</div>' +
    '<div style="display:flex;align-items:center;gap:14px;margin-bottom:10px;">' +
      ((_editClientData.middle_man_logo_url)
        ? '<img src="' + _editClientData.middle_man_logo_url + '" style="width:56px;height:56px;object-fit:contain;border:1px solid #ccc;border-radius:3px;" />'
        : '<div style="width:56px;height:56px;border:1px dashed #ccc;border-radius:3px;background:#f5f5f5;display:flex;align-items:center;justify-content:center;font-size:9px;color:#ccc;">No logo</div>') +
      '<button id="mmaBioLogoUploadBtn" class="mma-save-btn">Upload logo</button>' +
      '<input id="mmaBioLogoInput" type="file" accept="image/png,image/jpeg,image/webp,image/gif" style="display:none;" />' +
      '<button id="mmaBioLogoRemoveBtn" class="mma-save-btn" style="background:#fff;color:#c00;border:1px solid #c00;">Remove logo</button>' +
    '</div>' +
    '<div id="mmaBioLogoMsg" class="mma-saved-msg" style="margin-left:0;margin-top:0;margin-bottom:10px;"></div>' +
    '<hr style="border:none;border-top:1px solid #eee;margin:14px 0;" />' +
    '<div class="mma-section-label">Background Media</div>' +
    '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;max-width:780px;border:1px solid #ddd;border-radius:3px;overflow:hidden;">' +
      '<div style="padding:14px 12px;display:flex;flex-direction:column;align-items:center;gap:8px;border-right:1px solid #ddd;">' +
        '<div style="font-size:11px;font-weight:700;color:#000;text-transform:uppercase;letter-spacing:.06em;align-self:flex-start;margin-bottom:4px;">Video</div>' +
        (bioBgType === 'video' && bioBgUrl
          ? '<video id="mmaBioVideoPreview" class="mma-video-preview" autoplay muted playsinline loop data-src="' + _e(bioBgUrl) + '" style="width:100%;aspect-ratio:9/16;border-radius:3px;object-fit:cover;"></video>'
          : '<div id="mmaBioVideoPreview" class="mma-video-placeholder" style="width:100%;flex:1;border-radius:3px;background:#f0f0f0;border:1px solid #e0e0e0;display:flex;align-items:center;justify-content:center;font-size:24px;">▶</div>') +
        '<button id="mmaBioVideoUploadBtn" class="mma-save-btn" style="width:100%;justify-content:center;font-size:12px;">Upload video</button>' +
        '<div style="text-align:center;font-size:10px;color:#000;line-height:1.4;">MP4, vertical 9:16.<br>H.264 only.</div>' +
        '<div id="mmaBioVideoProgress" class="mma-progress"></div>' +
        '<div id="mmaBioVideoErr" class="mma-err"></div>' +
        '<div id="mmaBioVideoStatus" style="display:none;width:100%;margin-top:8px;border-radius:6px;overflow:hidden;border:1px solid #e5e7eb;">' +
          '<div id="mmaBioVideoStatusBar" style="height:4px;width:0%;background:#10b981;transition:width 0.3s;"></div>' +
          '<div id="mmaBioVideoStatusText" style="font-size:10px;padding:6px 8px;color:#000;background:#f9fafb;"></div>' +
        '</div>' +
        (bioBgType === 'video' && bioBgUrl ? '<button id="mmaBioVideoRemoveBtn" class="mma-save-btn" style="background:#fff;color:#c00;border:1px solid #c00;font-size:11px;width:100%;justify-content:center;">Remove video</button>' : '<div style="height:30px;"></div>') +
      '</div>' +
      '<div style="padding:14px 12px;display:flex;flex-direction:column;align-items:center;gap:8px;border-right:1px solid #ddd;">' +
        '<div style="font-size:11px;font-weight:700;color:#000;text-transform:uppercase;letter-spacing:.06em;align-self:flex-start;margin-bottom:4px;">Photo</div>' +
        (bioBgType === 'image' && bioBgUrl
          ? '<img src="' + _e(bioBgUrl) + '?v=' + Date.now() + '" id="mmaBioPhotoThumb" class="mma-bg-thumb" alt="Background photo" style="width:100%;aspect-ratio:9/16;border-radius:3px;object-fit:cover;" />'
          : '<div id="mmaBioPhotoThumb" style="width:100%;aspect-ratio:9/16;border-radius:3px;background:#f0f0f0;border:1px solid #e0e0e0;display:flex;align-items:center;justify-content:center;font-size:36px;color:#ccc;">★</div>') +
        '<button id="mmaBioPhotoUploadBtn" class="mma-save-btn" style="width:100%;justify-content:center;font-size:12px;">Upload photo</button>' +
        '<div style="text-align:center;font-size:10px;color:#000;line-height:1.4;">JPG or PNG, portrait.<br>Max 5 MB.</div>' +
        '<div id="mmaBioPhotoProgress" class="mma-progress"></div>' +
        '<div id="mmaBioPhotoErr" class="mma-err"></div>' +
        '<button id="mmaBioPhotoRemoveBtn" class="mma-save-btn" style="background:#fff;color:#c00;border:1px solid #c00;font-size:11px;width:100%;justify-content:center;' + (!(bioBgType === 'image' && bioBgUrl) ? 'visibility:hidden;' : '') + '">Remove photo</button>' +
      '</div>' +
      '<div style="padding:14px 12px;display:flex;flex-direction:column;align-items:center;gap:8px;">' +
        '<div style="font-size:11px;font-weight:700;color:#000;text-transform:uppercase;letter-spacing:.06em;align-self:flex-start;margin-bottom:4px;">Live preview</div>' +
        '<div class="mma-preview-phone" id="mmaBioPreviewPhone">' +
          '<div class="mma-preview-notch"></div>' +
          '<div class="mma-preview-screen" id="mmaBioPreviewScreen"></div>' +
        '</div>' +
      '</div>' +
    '</div>' +
    '<hr style="border:none;border-top:1px solid #eee;margin:14px 0;" />' +
    '<div class="mma-section-label">Customer Buttons</div>' +
    '<div style="display:flex;align-items:center;border-bottom:2px solid #e5e7eb;margin-bottom:16px;">' +
      '<div id="mmaBioBtnTabs" style="display:flex;gap:0;flex:1;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;-ms-overflow-style:none;white-space:nowrap;"></div>' +
      '<button id="mmaAddBioBtnBtn" style="flex-shrink:0;width:34px;height:34px;border:none;border-bottom:3px solid transparent;background:none;font-size:20px;font-weight:300;color:#10b981;cursor:pointer;padding:0;line-height:1;" title="Add button">+</button>' +
    '</div>' +
    '<div id="mmaBioBtnBuilder"></div>' +
    '<div style="display:flex;align-items:center;gap:10px;margin-top:8px;">' +
      '<button id="mmaSaveBioBtnsBtn" class="mma-save-btn">Save buttons</button>' +
      '<span id="mmaBioBtnsMsg" class="mma-saved-msg">&#10003; Saved</span>' +
    '</div>' +
    '<hr style="border:none;border-top:1px solid #eee;margin:14px 0;" />';

  var pageContentCard =
    '<div class="mma-section">' +
      '<div style="' + H + '">Page Content</div>' +
      '<div style="display:flex;border-bottom:2px solid #e5e7eb;margin-bottom:0;">' +
        '<button type="button" class="mma-page-tab" data-tab="phone" style="' + TAB + '">📱 Phone</button>' +
        '<button type="button" class="mma-page-tab" data-tab="socials" style="' + TAB + '">📸 Socials</button>' +
      '</div>' +
      '<div id="panel-phone" style="padding-top:18px;">' + phonePanelHtml + '</div>' +
      '<div id="panel-socials" style="display:none;padding-top:18px;">' + socialsPanelHtml + '</div>' +
      '<div style="padding:18px 0 4px;">' + sharedSocialHtml + '</div>' +
    '</div>';

  // ── 7. Live Links
  var LINK = 'display:inline-block;padding:9px 18px;border-radius:6px;font-size:14px;font-weight:700;text-decoration:none;font-family:monospace;' + OUTLINE;
  var liveLinksSection =
    '<div class="mma-section">' +
      '<div style="' + H + '">Live Links</div>' +
      '<div style="display:flex;gap:12px;flex-wrap:wrap;">' +
        (slug
          ? '<a id="mmaPreviewLink" href="https://cm1.au/' + encodeURIComponent(slug) + '" target="_blank" rel="noopener" style="' + LINK + '">📱 cm1.au/' + _e(slug) + '</a>'
          : '<span style="' + LINK + 'opacity:0.4;">📱 cm1.au/ — no slug yet</span>') +
        (bioSlug
          ? '<a href="https://cm1.au/' + encodeURIComponent(bioSlug) + '" target="_blank" rel="noopener" style="' + LINK + '">📸 cm1.au/' + _e(bioSlug) + '</a>'
          : '<span style="' + LINK + 'opacity:0.4;">📸 cm1.au/ — no bio slug yet</span>') +
      '</div>' +
    '</div>';

  var lockedDemo    = !!(client.is_demo_account && client.is_locked);
  var lockedBanner  = lockedDemo
    ? '<div style="background:#FFF0E0;border:1px solid #FFA040;border-radius:8px;padding:12px 16px;margin-bottom:16px;font-size:14px;font-weight:600;color:#7A4400;">🔒 DEMO LOCKED — use the Lock/Unlock button on the client list to unlock before editing.</div>'
    : '';
  var formWrapStart = lockedDemo ? '<div style="opacity:0.6;pointer-events:none;">' : '';
  var formWrapEnd   = lockedDemo ? '</div>' : '';
  content.innerHTML = heading + lockedBanner + formWrapStart + toggleCard + smsCard + clientLoginCard + pageContentCard + notifSection + scheduleSection + liveLinksSection + formWrapEnd;

  // Page Content tabs
  document.querySelectorAll('.mma-page-tab').forEach(function(tab) {
    tab.addEventListener('click', function() {
      var target = this.dataset.tab;
      document.querySelectorAll('.mma-page-tab').forEach(function(t) {
        t.style.borderBottom = '3px solid transparent';
        t.style.color = '#000';
      });
      this.style.borderBottom = '3px solid #10b981';
      this.style.color = '#10b981';
      var phonePanel = document.getElementById('panel-phone');
      var socialsPanel = document.getElementById('panel-socials');
      if (phonePanel) phonePanel.style.display = target === 'phone' ? 'block' : 'none';
      if (socialsPanel) socialsPanel.style.display = target === 'socials' ? 'block' : 'none';
    });
  });
  var firstTab = document.querySelector('.mma-page-tab[data-tab="phone"]');
  if (firstTab) { firstTab.style.borderBottom = '3px solid #10b981'; firstTab.style.color = '#10b981'; }
  document.getElementById('mmaBioSlugSaveBtn').addEventListener('click', saveBioSlug);

  // ── Wire event listeners ─────────────────────────────────────────────────────
  document.getElementById('mmaLogoUploadBtn').addEventListener('click', function() { document.getElementById('mmaLogoInput').click(); });
  document.getElementById('mmaLogoInput').addEventListener('change', uploadLogo);
  var mmaLogoRemoveBtn = document.getElementById('mmaLogoRemoveBtn');
  if (mmaLogoRemoveBtn) mmaLogoRemoveBtn.addEventListener('click', removeLogo);

  document.getElementById('mmaToggleBtn').addEventListener('click', toggleEnabled);
  var mmaSlugSaveBtn = document.getElementById('mmaSlugSaveBtn');
  if (mmaSlugSaveBtn) mmaSlugSaveBtn.addEventListener('click', saveSlug);

  // Client Login — send password reset email
  document.getElementById('mmaPwSaveBtn').addEventListener('click', saveClientPassword);

  var promoInput = document.getElementById('mmaPromoInput');
  promoInput.addEventListener('input', function() {
    document.getElementById('mmaPromoCount').textContent = promoInput.value.length + '/80';
  });
  document.getElementById('mmaPromoSaveBtn').addEventListener('click', savePromo);

  document.getElementById('mmaPhotoUploadBtn').addEventListener('click', triggerPhotoUpload);
  document.getElementById('mmaVideoUploadBtn').addEventListener('click', triggerVideoUpload);

  var photoRemoveBtn = document.getElementById('mmaPhotoRemoveBtn');
  if (photoRemoveBtn) photoRemoveBtn.addEventListener('click', removeBg);
  var videoRemoveBtn = document.getElementById('mmaVideoRemoveBtn');
  if (videoRemoveBtn) videoRemoveBtn.addEventListener('click', removeBg);

  // Button builder delegation
  rebuildBtnTabs();
  document.getElementById('mmaBtnBuilder').addEventListener('click', function(ev) {
    var removeBtn = ev.target.closest('.mma-btn-remove');
    if (removeBtn) {
      var rmRow = removeBtn.closest('.mma-btn-row');
      var rmIdx = Array.prototype.indexOf.call(rmRow.parentNode.children, rmRow);
      rmRow.remove();
      rebuildBtnTabs(rmIdx);
      renderPreview(); syncNotifRows(); return;
    }

    var sparklesBtn = ev.target.closest('.mma-btn-sparkles');
    if (sparklesBtn) {
      var spOn = sparklesBtn.classList.toggle('mma-btn-sparkles-on');
      sparklesBtn.title = spOn ? 'Sparkles ON — click to turn off' : 'Sparkles OFF — click to turn on';
      sparklesBtn.style.background = spOn ? 'rgba(180,130,255,0.25)' : 'rgba(255,255,255,0.1)';
      return;
    }

    var emojiPickBtn = ev.target.closest('.mma-btn-emoji-pick');
    if (emojiPickBtn) {
      ev.stopPropagation();
      mmaShowEmojiDropdown(emojiPickBtn);
      return;
    }

  });
  // Hex input ↔ colour picker sync (input delegation covers all rows incl. newly added)
  document.getElementById('mmaBtnBuilder').addEventListener('input', function(ev) {
    var row = ev.target.closest('.mma-btn-row');
    if (!row) return;

    // Label typed — rename that tab in place (a full rebuild would hide the row and drop focus)
    if (ev.target.classList.contains('mma-btn-label')) {
      var tIdx = Array.prototype.indexOf.call(row.parentNode.children, row);
      var tab  = document.getElementById('mmaBtnTabs').children[tIdx];
      if (tab) tab.textContent = btnTabLabel(row, tIdx);
    }

    var hexInput = ev.target.closest('.mma-btn-hex');
    if (hexInput) {
      // User typed/pasted a hex code — validate then update the colour picker
      var raw = hexInput.value.trim();
      var hex = raw.charAt(0) === '#' ? raw : '#' + raw;
      // Expand 3-char shorthand: #abc → #aabbcc
      if (/^#[0-9a-fA-F]{3}$/.test(hex)) {
        hex = '#' + hex[1]+hex[1] + hex[2]+hex[2] + hex[3]+hex[3];
      }
      if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return; // invalid — do nothing
      var cp = row.querySelector('.mma-btn-color');
      if (cp) cp.value = hex;
      renderPreview();
      return;
    }

    var colorInput = ev.target.closest('.mma-btn-color');
    if (colorInput) {
      // Colour picker changed — mirror to the hex text input
      var hi = row.querySelector('.mma-btn-hex');
      if (hi) hi.value = colorInput.value;
      // renderPreview() is already called by the wirePreview() listener on .mma-btn-color
      return;
    }
  });

  document.getElementById('mmaAddBtnBtn').addEventListener('click', function() {
    addBtnRow();
    setTimeout(function() { wirePreview(); renderPreview(); syncNotifRows(); }, 50);
  });
  document.getElementById('mmaSaveBtnsBtn').addEventListener('click', saveButtons);
  document.getElementById('mmaSaveNotifsBtn').addEventListener('click', saveNotifications);

  // Social media section
  buildSocialTabs();
  document.getElementById('mmaSocialToggleTrack').addEventListener('click', toggleSocial);
  document.getElementById('mmaSocialSaveBtn').addEventListener('click', saveSocial);
  document.getElementById('mmaSocialPlatforms').addEventListener('input', function(ev) {
    var row = ev.target.closest('.mma-social-row');
    if (!row) return;
    var hexInput = ev.target.closest('.mma-social-hex');
    if (hexInput) {
      var raw = hexInput.value.trim();
      var hex = raw.charAt(0) === '#' ? raw : '#' + raw;
      if (/^#[0-9a-fA-F]{3}$/.test(hex)) { hex = '#' + hex[1]+hex[1] + hex[2]+hex[2] + hex[3]+hex[3]; }
      if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return;
      var cp = row.querySelector('.mma-social-color');
      if (cp) cp.value = hex;
      return;
    }
    var colorInput = ev.target.closest('.mma-social-color');
    if (colorInput) {
      var hi = row.querySelector('.mma-social-hex');
      if (hi) hi.value = colorInput.value;
    }
  });
  wireNotifBuilder();

  // ── Short Link & SMS section wiring ──────────────────────────────────────────
  (function() {
    var label  = document.getElementById('mmaSmsSectionLabel');
    var body   = document.getElementById('mmaSmsSectionBody');
    var arrow  = document.getElementById('mmaSmsSectionArrow');
    if (label && body) {
      label.addEventListener('click', function() {
        var hidden = body.style.display === 'none';
        body.style.display = hidden ? 'block' : 'none';
        if (arrow) arrow.innerHTML = hidden ? '&#9660; Hide' : '&#9658; Show';
      });
    }

    function updateSmsPreview() {
      var tmplEl   = document.getElementById('mmaSmsTmpl');
      var tmpl     = tmplEl ? tmplEl.value : '';
      var link     = (_editClientData && _editClientData.middle_man_slug) ? 'https://cm1.au/' + _editClientData.middle_man_slug : '[LINK]';
      var preview  = tmpl.replace(/\[LINK\]/gi, link);
      var prevEl   = document.getElementById('mmaSmsPreview');
      var countEl  = document.getElementById('mmaSmsCount');
      var pcountEl = document.getElementById('mmaSmsPreviewCount');
      if (prevEl)   prevEl.textContent   = preview || '—';
      if (countEl) {
        countEl.textContent = tmpl.length + '/160';
        countEl.style.color = tmpl.length > 160 ? '#CC0000' : '#10b981';
      }
      if (pcountEl) pcountEl.textContent = preview.length;
    }

    var tmplEl = document.getElementById('mmaSmsTmpl');
    if (tmplEl) tmplEl.addEventListener('input', updateSmsPreview);

    document.querySelectorAll('.mma-sms-starter').forEach(function(btn) {
      btn.addEventListener('click', function() {
        var t = document.getElementById('mmaSmsTmpl');
        if (t) { t.value = btn.textContent; updateSmsPreview(); }
      });
    });

    updateSmsPreview();

    var testBtn = document.getElementById('mmaSmsTestBtn');
    if (testBtn) testBtn.addEventListener('click', function() { sendTestSmsFromEdit(); });

    var saveBtn = document.getElementById('mmaSmsSaveBtn');
    if (saveBtn) saveBtn.addEventListener('click', function() { saveSmsToSystem(); });
  })();

  // Pulse toggle buttons — toggle on/off state when clicked
  document.querySelectorAll('.mma-btn-pulse').forEach(function(btn) {
    btn.addEventListener('click', function() {
      var isOn = btn.classList.toggle('mma-btn-pulse-on');
      btn.title = isOn ? 'Glow ON — click to turn off' : 'Glow OFF — click to turn on';
      btn.style.background = isOn ? 'rgba(0,200,100,0.2)' : 'rgba(255,255,255,0.1)';
    });
  });

  document.getElementById('mmaScheduleSaveBtn').addEventListener('click', async function() {
    var btn = document.getElementById('mmaScheduleSaveBtn');
    var msg = document.getElementById('mmaScheduleMsg');
    var errEl = document.getElementById('mmaTwilioNumber2Err');
    var twilio2 = document.getElementById('mmaTwilioNumber2').value.trim();
    var enabled     = document.getElementById('mmaScheduleEnabled').checked;
    var overrideVal = document.getElementById('mmaManualOverride').value;

    // Validate E.164 format if number entered
    if (twilio2 && !/^\+[1-9]\d{7,14}$/.test(twilio2)) {
      if (errEl) { errEl.textContent = 'Number must be in E.164 format e.g. +61489000000'; errEl.style.display = 'block'; }
      return;
    }
    if (errEl) errEl.style.display = 'none';

    btn.disabled = true;
    btn.textContent = 'Saving...';
    msg.style.display = 'none';

    // Validate time ranges per day
    var days = document.querySelectorAll('#mmaScheduleDays .mma-schedule-day');
    var valid = true;
    var validationError = '';
    days.forEach(function(dayEl) {
      var day = dayEl.dataset.day;
      var l1s = dayEl.querySelector('.mma-sched-l1s').value;
      var l1e = dayEl.querySelector('.mma-sched-l1e').value;
      var l2s = dayEl.querySelector('.mma-sched-l2s').value;
      var l2e = dayEl.querySelector('.mma-sched-l2e').value;
      if (l1s && !l1e) { valid = false; validationError = day + ': Line 1 has a start time but no end time'; }
      if (!l1s && l1e) { valid = false; validationError = day + ': Line 1 has an end time but no start time'; }
      if (l2s && !l2e) { valid = false; validationError = day + ': Line 2 has a start time but no end time'; }
      if (!l2s && l2e) { valid = false; validationError = day + ': Line 2 has an end time but no start time'; }
    });

    if (!valid) {
      btn.disabled = false;
      btn.textContent = 'Save schedule';
      msg.textContent = 'Error: ' + validationError;
      msg.style.color = '#CC0000';
      msg.style.display = 'inline';
      setTimeout(function() { msg.style.display = 'none'; }, 5000);
      return;
    }

    try {
      // Save twilio_number_2 and schedule_enabled to clients table
      var clientResult = await mmaSb.from('clients').update({
        twilio_number_2:      twilio2 || null,
        schedule_enabled:     enabled,
        manual_line_override: overrideVal === '' ? null : parseInt(overrideVal, 10)
      }).eq('id', _editClientId);
      if (clientResult.error) throw clientResult.error;

      // Save per-day schedule rows to client_schedules table
      var upsertRows = [];
      days.forEach(function(dayEl) {
        var day     = dayEl.dataset.day;
        var active  = dayEl.querySelector('.mma-sched-active').checked;
        var l1s     = dayEl.querySelector('.mma-sched-l1s').value || null;
        var l1e     = dayEl.querySelector('.mma-sched-l1e').value || null;
        var l2s     = dayEl.querySelector('.mma-sched-l2s').value || null;
        var l2e     = dayEl.querySelector('.mma-sched-l2e').value || null;
        upsertRows.push({
          client_id:   _editClientId,
          day_of_week: day,
          is_active:   active,
          line1_start: l1s,
          line1_end:   l1e,
          line2_start: l2s,
          line2_end:   l2e
        });
      });

      var schedResult = await mmaSb.from('client_schedules').upsert(upsertRows, { onConflict: 'client_id,day_of_week' });
      if (schedResult.error) throw schedResult.error;

      // Update local state
      if (_editClientData) {
        _editClientData.twilio_number_2      = twilio2 || null;
        _editClientData.schedule_enabled     = enabled;
        _editClientData.manual_line_override = overrideVal === '' ? null : parseInt(overrideVal, 10);
      }
      _editClientSchedules = upsertRows;

      msg.textContent = '&#10003; Saved';
      msg.style.color = '#10b981';
    } catch (err) {
      msg.textContent = 'Error: ' + (err.message || 'Save failed');
      msg.style.color = '#CC0000';
    }

    btn.disabled = false;
    btn.textContent = 'Save schedule';
    msg.style.display = 'inline';
    setTimeout(function() { msg.style.display = 'none'; }, 3000);
  });

  // FIX 6: Autoplay the video preview if one is already set
  if (hasVideo) {
    _bootLeftVideo(bgUrl);
  }

  // Live preview — wire and render
  wirePreview();
  renderPreview();
}

// ─── Staff: chips, list, add, remove ──────────────────────────────────────────
// Who can be notified for a button: the owner (their push id is the client id) plus each staff member.
function notifyPeople() {
  return (window._cmStaff || []).map(function(s) {
    return { id: s.id, name: s.name, email: s.email || '', initials: String(s.name || '').trim().slice(0, 2).toUpperCase() };
  });
}

// Nobody chosen yet means the owner gets it.
function notifyIdsOrOwner(ids) {
  return (Array.isArray(ids) && ids.length) ? ids : [_editClientId];
}

function buildNotifyChipsHtml(ids, fallbackId) {
  var people = notifyPeople();
  while (people.length < 4) {
    people.push({ id: null, name: '+ Staff', initials: '+' });
  }
  return people.map(function(p) {
    if (!p.id) {
      return '<div class="notify-chip-empty" role="button" tabindex="0" style="display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:20px;font-size:12px;border:1px dashed #d1d5db;color:#9ca3af;cursor:pointer;user-select:none;">+ Staff</div>';
    }
    var on   = ids.includes(p.id);
    var isFb = fallbackId && p.id === fallbackId;
    return '<div class="notify-chip" role="button" tabindex="0" data-staff-id="' + _e(p.id) + '" data-staff-name="' + _e(p.name) + '" data-staff-email="' + _e(p.email || '') + '" title="Tap to edit name or email" style="position:relative;display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:20px;cursor:pointer;font-size:12px;user-select:none;' +
        (on ? 'background:#10b981;border:1px solid #10b981;color:#fff;' : 'background:#fff;border:1px solid #d1d5db;color:#374151;') + '">' +
      '<span style="width:28px;height:28px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:10px;font-weight:700;' +
        (on ? 'background:rgba(255,255,255,0.25);color:#fff;' : 'background:#e5e7eb;color:#374151;') + '">' + _e(p.initials) + '</span>' +
      '<span>' + _e(p.name) + '</span>' +
      (on ? '<span class="notify-chip-x" title="Remove from this button" style="margin-left:2px;padding:0 2px;">×</span>' : '') +
      (isFb ? '<span title="Fallback for this button" style="position:absolute;top:-7px;right:-7px;width:17px;height:17px;border-radius:50%;background:#CC5500;color:#fff;font-size:10px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;border:2px solid #fff;line-height:1;">1</span>' : '') +
    '</div>';
  }).join('');
}

function notifyCountText(ids) {
  return ids.length + ' of ' + notifyPeople().length + ' selected';
}

function panelFallback(panel) {
  var el = panel.querySelector('.mma-btn-fallback-staff');
  return el ? el.value : '';
}
// Redraw one button's Notify Who panel. fallbackId undefined = keep current; '' = clear.
function setNotifySelection(panel, ids, fallbackId) {
  var fbEl = panel.querySelector('.mma-btn-fallback-staff');
  var fb = (fallbackId === undefined) ? (fbEl ? fbEl.value : '') : (fallbackId || '');
  if (!ids.includes(fb)) fb = '';
  if (fbEl) fbEl.value = fb;
  panel.querySelector('.mma-btn-notify-staff').value = JSON.stringify(ids);
  panel.querySelector('.notify-chips').innerHTML = buildNotifyChipsHtml(ids, fb);
  panel.querySelector('.mma-notify-count').textContent = notifyCountText(ids);
}

function buildStaffListHtml() {
  return (window._cmStaff || []).map(function(s) {
    var initials = (s.name || '?').split(' ').map(function(w){return w[0];}).join('').substring(0,2).toUpperCase();
    return '<div style="display:flex;align-items:center;gap:12px;background:#fff;border:1px solid #e5e7eb;border-radius:10px;padding:12px 14px;margin-bottom:8px;box-shadow:0 1px 4px rgba(0,0,0,0.06);">' +
      '<div style="width:36px;height:36px;border-radius:50%;background:#10b981;color:#fff;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700;flex-shrink:0;">' + _e(initials) + '</div>' +
      '<div style="flex:1;min-width:0;">' +
        '<div style="font-size:14px;font-weight:600;color:#111;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + _e(s.name) + '</div>' +
        '<div style="font-size:12px;color:#6b7280;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + _e(s.email) + '</div>' +
      '</div>' +
      '<button type="button" class="mma-staff-remove" data-staff-id="' + _e(s.id) + '" data-staff-name="' + _e(s.name) + '" style="border:none;background:none;cursor:pointer;color:#cc3333;font-size:18px;line-height:1;padding:0 2px;" title="Remove staff member">✕</button>' +
    '</div>';
  }).join('') || '<div style="font-size:13px;color:#9ca3af;padding:8px 0;">No staff added yet.</div>';
}

// Re-fetch staff, then redraw the staff list and every button's chip row.
async function refreshStaff() {
  var res = await mmaSb.from('staff').select('id,name,email').eq('client_id', _editClientId);
  if (res.error) { alert('Could not reload staff: ' + res.error.message); return; }
  window._cmStaff = res.data || [];
  var knownIds = notifyPeople().map(function(p) { return p.id; });
  document.querySelectorAll('#mmaBtnBuilder .mma-notify-panel').forEach(function(panel) {
    // Drop removed staff so a button is never saved pointing at a deleted login
    var ids = JSON.parse(panel.querySelector('.mma-btn-notify-staff').value || '[]').filter(function(id) { return knownIds.includes(id); });
    setNotifySelection(panel, ids);
  });
}

async function callStaffFn(fn, payload) {
  var sess = (await mmaSb.auth.getSession()).data.session;
  var res = await fetch(MMA_SUPABASE_URL + '/functions/v1/' + fn, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + sess.access_token },
    body: JSON.stringify(payload)
  });
  var body = await res.json().catch(function() { return {}; });
  if (!res.ok) throw new Error(body.error || ('HTTP ' + res.status));
}

async function removeStaff(btn) {
  if (!confirm('Remove ' + btn.dataset.staffName + '? They will lose access immediately.')) return;
  btn.disabled = true;
  try {
    await callStaffFn('delete-staff-member', { staff_id: btn.dataset.staffId });
  } catch (err) {
    alert('Could not remove staff member.');
  }
  await refreshStaff();
}

// ─── Button row HTML builder ──────────────────────────────────────────────────
function buildBtnRowHtml(btn, idx) {
  var pushOn    = btn.push_notify !== false;
  var notifyIds  = (Array.isArray(btn.notify_staff_ids) ? btn.notify_staff_ids : []).filter(function(x) { return x && x !== _editClientId; });
  var fallbackId = (typeof btn.fallback_staff_id === 'string' && notifyIds.includes(btn.fallback_staff_id)) ? btn.fallback_staff_id : '';
  var inp = 'height:34px;box-sizing:border-box;padding:5px 8px;border:1px solid #000000;border-radius:5px;font-size:14px;font-family:inherit;background:#fff;color:#111;min-width:0;outline:none;';
  var sel = 'height:30px;border-radius:6px;border:1px solid #ccc;font-size:12px;padding:0 4px;background:#fff;color:#000;cursor:pointer;';
  var ico = 'width:30px;height:30px;border:1px solid #e5e7eb;border-radius:6px;cursor:pointer;';
  return '<div class="mma-btn-row" style="display:block;position:relative;background:#fff;border-radius:10px;border:1px solid #e5e7eb;padding:16px;margin-bottom:12px;box-shadow:0 1px 4px rgba(0,0,0,0.06);">' +
    '<button type="button" class="mma-btn-remove" title="Remove" style="position:absolute;top:8px;right:10px;">×</button>' +

    // ── Row 1: number, emoji, label, URL, colour, info pack, success message
    '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding-right:28px;">' +
      '<input type="hidden" class="mma-btn-order" value="' + _e(btn.sort_order || idx + 1) + '" />' +
      '<span style="min-width:26px;height:26px;border-radius:6px;background:#f3f4f6;color:#6b7280;display:inline-flex;align-items:center;justify-content:center;font-size:13px;font-weight:700;flex-shrink:0;">' + (btn.sort_order || idx + 1) + '</span>' +
      '<button type="button" class="mma-btn-emoji-pick" data-emoji="' + _e(btn.emoji || '') + '" title="Pick emoji" style="width:36px;height:34px;border:none;border-radius:6px;cursor:pointer;font-size:16px;background:#f3f4f6;flex-shrink:0;">' + _e(btn.emoji || '😊') + '</button>' +
      '<input type="checkbox"' + (btn.enabled !== false ? ' checked' : '') + ' class="mma-btn-enabled mma-btn-enabled-cb" style="display:none" />' +
      '<input type="text" value="' + _e(btn.label || '') + '" maxlength="40" placeholder="Button label…" class="mma-btn-label" style="' + inp + 'font-size:16px;flex:2 1 140px;" />' +
      '<input type="url" value="' + _e(btn.url || '') + '" placeholder="Button URL (optional)…" class="mma-btn-url" style="' + inp + 'flex:2 1 160px;" />' +
      '<input type="color" class="mma-btn-color" value="' + _e(btn.color || '#00D4FF') + '" title="Button colour" style="width:44px;height:34px;padding:2px;border:1px solid #ccc;border-radius:6px;background:none;cursor:pointer;flex-shrink:0;box-sizing:border-box;" />' +
      '<input type="text" class="mma-btn-hex" value="' + _e(btn.color || '#00D4FF') + '" maxlength="7" placeholder="#rrggbb" style="display:none;" />' +
      '<input type="url" class="mma-btn-infopack" value="' + _e(btn.infopack_url || '') + '" placeholder="Info pack URL (optional)…" style="' + inp + 'flex:2 1 150px;" />' +
      '<input type="text" class="mma-btn-confirmation" value="' + _e(btn.confirmation_message || '') + '" maxlength="160" placeholder="Success message (optional)…" style="' + inp + 'flex:2 1 150px;" />' +
    '</div>' +

    // ── Row 2: glow, sparkles, effect, background, push toggle switch
    '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:10px;">' +
      '<button type="button" class="mma-btn-pulse icon-btn' + (btn.animate !== false ? ' mma-btn-pulse-on' : '') + '" title="' + (btn.animate !== false ? 'Glow ON — click to turn off' : 'Glow OFF — click to turn on') + '" style="' + ico + 'font-size:16px;background:' + (btn.animate !== false ? 'rgba(0,200,100,0.2)' : 'rgba(255,255,255,0.1)') + ';">✦</button>' +
      '<button type="button" class="mma-btn-sparkles icon-btn' + (btn.sparkles ? ' mma-btn-sparkles-on' : '') + '" title="' + (btn.sparkles ? 'Sparkles ON — click to turn off' : 'Sparkles OFF — click to turn on') + '" style="' + ico + 'font-size:14px;background:' + (btn.sparkles ? 'rgba(180,130,255,0.25)' : 'rgba(255,255,255,0.1)') + ';">✨</button>' +
      '<select class="mma-btn-effect" style="' + sel + '">' +
        '<option value="">No effect</option>' +
        '<option value="shake"' + (btn.effect === 'shake' ? ' selected' : '') + '>Shake</option>' +
      '</select>' +
      '<select class="mma-btn-bg" style="' + sel + '">' +
        '<option value="opaque"' + ((!btn.bg || btn.bg === 'opaque') ? ' selected' : '') + '>Opaque</option>' +
        '<option value="clear"' + (btn.bg === 'clear' ? ' selected' : '') + '>Clear</option>' +
        '<option value="solid"' + (btn.bg === 'solid' ? ' selected' : '') + '>Solid</option>' +
      '</select>' +
      '<label style="display:inline-flex;align-items:center;gap:8px;margin-left:auto;font-size:13px;color:#374151;cursor:pointer;position:relative;" title="Send push notification when this button is tapped">' +
        '<span>Push notification</span>' +
        '<input type="checkbox" class="mma-btn-push-notify"' + (pushOn ? ' checked' : '') + ' style="position:absolute;opacity:0;width:1px;height:1px;" />' +
        '<span class="mma-push-switch" style="position:relative;display:inline-block;width:38px;height:22px;border-radius:11px;flex-shrink:0;transition:background 0.15s;background:' + (pushOn ? '#10b981' : '#d1d5db') + ';">' +
          '<span class="mma-push-knob" style="position:absolute;top:2px;width:18px;height:18px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,0.3);transition:left 0.15s;left:' + (pushOn ? '18px' : '2px') + ';"></span>' +
        '</span>' +
      '</label>' +
    '</div>' +

    // ── Row 3: Notify Who panel (only shown while the push toggle is on)
    '<div class="mma-notify-panel" style="display:' + (pushOn ? 'block' : 'none') + ';background:#f0fdf4;border-radius:8px;padding:10px;margin-top:8px;">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">' +
        '<span style="font-size:11px;font-weight:700;letter-spacing:0.5px;color:#10b981;">🔔 NOTIFY WHO?</span>' +
        '<span class="mma-notify-count" style="font-size:11px;color:#000;">' + notifyCountText(notifyIds) + '</span>' +
      '</div>' +
      '<div class="notify-chips" style="display:flex;flex-wrap:wrap;gap:6px;">' +
        buildNotifyChipsHtml(notifyIds, fallbackId) +
      '</div>' +
      '<div style="font-size:11px;color:#000;margin-top:8px;">Tap <b>+ Staff</b> to add someone · tap a name to edit · <b>×</b> removes them from this button · up to 4 · nobody selected = the owner gets the alert</div>' +
      '<div class="mma-chip-form" style="display:none;margin-top:10px;background:#fff;border:1px solid #e5e7eb;border-radius:8px;padding:10px;"></div>' +
      '<div style="display:flex;justify-content:flex-end;align-items:center;gap:8px;margin-top:8px;">' +
        '<span class="mma-notify-save-msg" style="font-size:11px;color:#000;"></span>' +
        '<button type="button" class="mma-notify-save" title="Save everyone on this button" style="display:none;height:26px;padding:0 16px;border-radius:13px;background:#10b981;border:1px solid #10b981;box-shadow:inset 0 0 0 2px #CC0000;color:#CC0000;font-size:12px;font-weight:700;cursor:pointer;line-height:1;">Save</button>' +
      '</div>' +
      '<input type="hidden" class="mma-btn-notify-staff" value="' + _e(JSON.stringify(notifyIds)) + '" />' +
      '<input type="hidden" class="mma-btn-fallback-staff" value="' + _e(fallbackId) + '" />' +
    '</div>' +
  '</div>';
}

// ─── Button tabs: one tab per button, only the active button's card is shown ──
function btnTabLabel(row, i) {
  return ((row.querySelector('.mma-btn-label') || {}).value || '').trim() || ('Button ' + (i + 1));
}

function rebuildBtnTabs(activeIdx) {
  var tabs = document.getElementById('mmaBtnTabs');
  var builder = document.getElementById('mmaBtnBuilder');
  if (!tabs || !builder) return;
  var rows = builder.querySelectorAll('.mma-btn-row');
  tabs.innerHTML = '';
  rows.forEach(function(row, i) {
    var tab = document.createElement('button');
    tab.type = 'button';
    tab.textContent = btnTabLabel(row, i);
    tab.style.cssText = 'padding:8px 16px;border:none;border-bottom:3px solid transparent;background:none;font-size:13px;font-weight:600;color:#6b7280;cursor:pointer;white-space:nowrap;';
    tab.addEventListener('click', function() { switchBtnTab(i); });
    tabs.appendChild(tab);
  });
  switchBtnTab(Math.min(activeIdx || 0, rows.length - 1));
}

function switchBtnTab(activeIdx) {
  var tabs = document.getElementById('mmaBtnTabs');
  var builder = document.getElementById('mmaBtnBuilder');
  if (!tabs || !builder) return;
  builder.querySelectorAll('.mma-btn-row').forEach(function(row, i) {
    row.style.display = i === activeIdx ? 'block' : 'none';
  });
  tabs.querySelectorAll('button').forEach(function(btn, i) {
    btn.style.borderBottomColor = i === activeIdx ? '#10b981' : 'transparent';
    btn.style.color             = i === activeIdx ? '#10b981' : '#6b7280';
  });
  // Tab bar scrolls sideways — bring the active tab into view if it is off-screen
  var active = tabs.children[activeIdx];
  if (active) {
    var left = active.offsetLeft - tabs.offsetLeft;
    if (left < tabs.scrollLeft || left + active.offsetWidth > tabs.scrollLeft + tabs.clientWidth) tabs.scrollLeft = left;
  }
}

function buildSocialTabs() {
  var tabs = document.getElementById('mmaSocialTabs');
  var container = document.getElementById('mmaSocialPlatforms');
  if (!tabs || !container) return;
  var platforms = [
    { key: 'instagram',  label: 'Instagram' },
    { key: 'facebook',   label: 'Facebook' },
    { key: 'tiktok',     label: 'TikTok' },
    { key: 'youtube',    label: 'YouTube' },
    { key: 'whatsapp',   label: 'WhatsApp' },
    { key: 'spotify',    label: 'Spotify' },
    { key: 'soundcloud', label: 'SoundCloud' }
  ];
  tabs.innerHTML = '';
  platforms.forEach(function(p, i) {
    var tab = document.createElement('button');
    tab.type = 'button';
    tab.textContent = p.label;
    tab.dataset.platform = p.key;
    tab.style.cssText = 'padding:8px 14px;border:none;border-bottom:3px solid transparent;background:none;font-size:13px;font-weight:600;color:#6b7280;cursor:pointer;white-space:nowrap;';
    tab.addEventListener('click', function() { switchSocialTab(i); });
    tabs.appendChild(tab);
  });
  switchSocialTab(0);
}

function switchSocialTab(activeIdx) {
  var tabs = document.getElementById('mmaSocialTabs');
  var container = document.getElementById('mmaSocialPlatforms');
  if (!tabs || !container) return;
  var rows = container.querySelectorAll('.mma-social-row');
  var tabBtns = tabs.querySelectorAll('button');
  rows.forEach(function(row, i) {
    row.style.display = i === activeIdx ? 'flex' : 'none';
  });
  tabBtns.forEach(function(btn, i) {
    btn.style.borderBottomColor = i === activeIdx ? '#10b981' : 'transparent';
    btn.style.color = i === activeIdx ? '#10b981' : '#6b7280';
  });
  var activeTab = tabBtns[activeIdx];
  if (activeTab) {
    var left = activeTab.offsetLeft - tabs.offsetLeft;
    if (left < tabs.scrollLeft || left + activeTab.offsetWidth > tabs.scrollLeft + tabs.clientWidth) tabs.scrollLeft = left;
  }
}

function addBtnRow() {
  var builder = document.getElementById('mmaBtnBuilder');
  if (!builder) return;
  if (builder.children.length >= 20) { alert('Maximum 20 buttons allowed.'); return; }
  var idx = builder.children.length;
  builder.insertAdjacentHTML('beforeend', buildBtnRowHtml({ label: '', sort_order: idx + 1, enabled: true, notify_staff_ids: [] }, idx));
  rebuildBtnTabs(idx);
}

// Notify Who chips.
// Empty "+ Staff" chip  -> opens the add form under the chips.
// Owner chip            -> toggles selection.
// Staff chip, tap on ×  -> removes them from this button.
// Staff chip, tap name  -> opens the edit form (name / email).
function panelIds(panel) {
  return JSON.parse(panel.querySelector('.mma-btn-notify-staff').value || '[]');
}
function toggleNotifyId(panel, id) {
  var ids = panelIds(panel);
  if (ids.includes(id)) {
    ids = ids.filter(function(x) { return x !== id; });
  } else {
    if (ids.length >= 4) { alert('Up to 4 people per button.'); return; }
    ids.push(id);
  }
  setNotifySelection(panel, ids);
}
// The panel's Save button only shows while the add/edit staff form is open.
function syncNotifySave(panel) {
  panel.querySelector('.mma-notify-save').style.display = panel.querySelector('.mma-chip-form').style.display === 'none' ? 'none' : '';
}
function fbToggleStyle(on) {
  return 'width:28px;height:28px;border-radius:50%;cursor:pointer;font-size:13px;font-weight:700;line-height:1;flex-shrink:0;' +
    (on ? 'border:2px solid #CC5500;background:#CC5500;color:#fff;' : 'border:2px solid #d1d5db;background:#fff;color:#9ca3af;');
}
function openChipForm(panel, staff) {
  var inp = 'height:34px;box-sizing:border-box;padding:5px 8px;border:1px solid #000000;border-radius:5px;font-size:14px;font-family:inherit;background:#fff;color:#111;min-width:0;outline:none;flex:1 1 140px;';
  var box = panel.querySelector('.mma-chip-form');
  var isFb = !!(staff && staff.id && panelFallback(panel) === staff.id);
  box.dataset.staffId = staff ? staff.id : '';
  box.innerHTML =
    '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">' +
      '<span style="font-size:11px;font-weight:700;letter-spacing:0.5px;color:#10b981;">' + (staff ? 'EDIT STAFF MEMBER' : 'ADD STAFF MEMBER') + '</span>' +
      '<button type="button" class="mma-chip-fb-toggle" data-on="' + (isFb ? '1' : '0') + '" title="1 = fallback. If nobody else gets the alert for this button, this person does." style="' + fbToggleStyle(isFb) + '">1</button>' +
    '</div>' +
    '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">' +
      '<input type="text" class="mma-chip-name" placeholder="Name" value="' + _e(staff ? staff.name : '') + '" style="' + inp + '" />' +
      '<input type="email" class="mma-chip-email" placeholder="Email" value="' + _e(staff ? staff.email : '') + '" style="' + inp + '" />' +
      '<button type="button" class="mma-chip-save mma-save-btn" style="white-space:nowrap;">' + (staff ? 'Save' : '+ Add') + '</button>' +
      '<button type="button" class="mma-chip-cancel" style="border:none;background:none;cursor:pointer;color:#000;font-size:13px;">Cancel</button>' +
    '</div>' +
    '<div style="font-size:11px;color:#000;margin-top:6px;">They get an email to set a password, then log in to receive this button\'s alerts. <b>1</b> in the corner = fallback for this button.</div>';
  box.style.display = 'block';
  syncNotifySave(panel);
  box.querySelector('.mma-chip-name').focus();
}
async function saveChipForm(panel) {
  var box     = panel.querySelector('.mma-chip-form');
  var name    = box.querySelector('.mma-chip-name').value.trim();
  var email   = box.querySelector('.mma-chip-email').value.trim();
  var saveBtn = box.querySelector('.mma-chip-save');
  var fbOn    = box.querySelector('.mma-chip-fb-toggle').dataset.on === '1';
  var staffId = box.dataset.staffId || '';
  if (!name || !email) { alert('Name and email are required.'); return; }
  saveBtn.disabled = true;
  var ids = panelIds(panel);
  try {
    if (staffId) {
      await callStaffFn('update-staff-member', { staff_id: staffId, name: name, email: email });
    } else {
      await callStaffFn('create-staff-member', { client_id: _editClientId, name: name, email: email });
    }
  } catch (err) {
    alert('Could not save staff member: ' + err.message + '.');
    saveBtn.disabled = false;
    return;
  }
  await refreshStaff();
  var targetId = staffId;
  if (!staffId) {
    var created = (window._cmStaff || []).find(function(s) { return (s.email || '').toLowerCase() === email.toLowerCase(); });
    if (created) {
      targetId = created.id;
      if (!ids.includes(created.id) && ids.length < 4) ids.push(created.id);
    }
  }
  var fb = panelFallback(panel);
  if (targetId) fb = fbOn ? targetId : (fb === targetId ? '' : fb);
  setNotifySelection(panel, ids, fb);
  box.style.display = 'none';
  box.innerHTML = '';
  syncNotifySave(panel);
}
document.addEventListener('click', function(e) {
  var empty = e.target.closest('.notify-chip-empty');
  if (empty) { openChipForm(empty.closest('.mma-notify-panel'), null); return; }

  var nsBtn = e.target.closest('.mma-notify-save');
  if (nsBtn) {
    var nsPanel = nsBtn.closest('.mma-notify-panel');
    var nsMsg   = nsPanel.querySelector('.mma-notify-save-msg');
    nsBtn.disabled = true;
    (async function() {
      var form = nsPanel.querySelector('.mma-chip-form');
      if (form && form.style.display !== 'none' && form.querySelector('.mma-chip-name') && form.querySelector('.mma-chip-name').value.trim()) {
        await saveChipForm(nsPanel);
      }
      await saveButtons();
      // saveButtons reports its result in the main Save buttons message — mirror a failure here
      var mainMsg = (document.getElementById('mmaBtnsMsg') || {}).textContent || '';
      nsMsg.textContent = mainMsg.charAt(0) === '✗' ? mainMsg : '✓ Saved';
      setTimeout(function() { nsMsg.textContent = ''; }, 2500);
      nsBtn.disabled = false;
    })();
    return;
  }
  var fbBtn = e.target.closest('.mma-chip-fb-toggle');
  if (fbBtn) {
    var fbPanel = fbBtn.closest('.mma-notify-panel');
    var fbBox   = fbBtn.closest('.mma-chip-form');
    var nowOn   = fbBtn.dataset.on !== '1';
    fbBtn.dataset.on = nowOn ? '1' : '0';
    fbBtn.style.cssText = fbToggleStyle(nowOn);
    var sid = fbBox.dataset.staffId;
    if (sid) {
      var fbIds = panelIds(fbPanel);
      if (nowOn && !fbIds.includes(sid) && fbIds.length < 4) fbIds.push(sid);
      setNotifySelection(fbPanel, fbIds, nowOn ? sid : '');
    }
    return;
  }
  if (e.target.closest('.mma-chip-save')) { saveChipForm(e.target.closest('.mma-notify-panel')); return; }
  if (e.target.closest('.mma-chip-cancel')) {
    var b = e.target.closest('.mma-chip-form'); b.style.display = 'none'; b.innerHTML = ''; syncNotifySave(b.closest('.mma-notify-panel')); return;
  }

  var chip = e.target.closest('.notify-chip');
  if (!chip) return;
  var panel = chip.closest('.mma-notify-panel');
  var id    = chip.dataset.staffId;
  if (e.target.closest('.notify-chip-x')) { toggleNotifyId(panel, id); return; }
  if (!panelIds(panel).includes(id)) { toggleNotifyId(panel, id); return; }
  openChipForm(panel, { id: id, name: chip.dataset.staffName, email: chip.dataset.staffEmail });
});
document.addEventListener('keydown', function(e) {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && (e.target.classList.contains('notify-chip') || e.target.classList.contains('notify-chip-empty'))) {
    e.preventDefault();
    e.target.click();
  }
});

// Push toggle switch: colour the pill and show/hide the Notify Who panel.
document.addEventListener('change', function(e) {
  var cb = e.target;
  if (!cb.classList || !cb.classList.contains('mma-btn-push-notify')) return;
  var row = cb.closest('.mma-btn-row');
  row.querySelector('.mma-push-switch').style.background = cb.checked ? '#10b981' : '#d1d5db';
  row.querySelector('.mma-push-knob').style.left = cb.checked ? '18px' : '2px';
  row.querySelector('.mma-notify-panel').style.display = cb.checked ? 'block' : 'none';
});

// ─── Toggle enabled ───────────────────────────────────────────────────────────
async function toggleEnabled() {
  if (!_editClientId || !_editClientData) return;
  var btn    = document.getElementById('mmaToggleBtn');
  var desc   = document.getElementById('mmaEnabledDesc');
  var newVal = !_editClientData.middle_man_enabled;
  btn.disabled = true;
  try {
    var result = await mmaSb.from('clients').update({ middle_man_enabled: newVal }).eq('id', _editClientId);
    if (result.error) throw result.error;
    _editClientData.middle_man_enabled = newVal;
    var knob  = document.getElementById('mmaToggleKnob');
    var label = document.getElementById('mmaToggleLabel');
    btn.style.background = newVal ? '#10b981' : '#ccc';
    knob.style.left      = newVal ? 'auto' : '3px';
    knob.style.right     = newVal ? '3px' : 'auto';
    label.textContent    = newVal ? 'ON' : 'OFF';
    label.style.color    = newVal ? '#10b981' : '#000';
    if (desc) desc.textContent = newVal ? 'Currently ON — live for customers' : 'Currently OFF — hidden from customers';
  } catch (err) {
    alert('Toggle failed: ' + err.message);
  } finally {
    btn.disabled = false;
  }
}

// ─── Toggle social enabled ────────────────────────────────────────────────────
async function toggleSocial() {
  if (!_editClientId || !_editClientData) return;
  var btn    = document.getElementById('mmaSocialToggleTrack');
  var desc   = document.getElementById('mmaSocialDesc');
  var newVal = !_editClientData.social_enabled;
  btn.disabled = true;
  try {
    var result = await mmaSb.from('clients').update({ social_enabled: newVal }).eq('id', _editClientId);
    if (result.error) throw result.error;
    _editClientData.social_enabled = newVal;
    var knob  = document.getElementById('mmaSocialToggleKnob');
    var label = document.getElementById('mmaSocialToggleLabel');
    btn.style.background = newVal ? '#10b981' : '#ccc';
    knob.style.left      = newVal ? 'auto' : '3px';
    knob.style.right     = newVal ? '3px' : 'auto';
    label.textContent    = newVal ? 'ON' : 'OFF';
    label.style.color    = newVal ? '#10b981' : '#000';
    if (desc) desc.textContent = newVal ? 'Currently ON — social icons shown on page' : 'Currently OFF — social icons hidden';
  } catch (err) {
    alert('Toggle failed: ' + err.message);
  } finally {
    btn.disabled = false;
  }
}

// ─── Save social media ────────────────────────────────────────────────────────
async function saveSocial() {
  if (!_editClientId) return;
  var PLATFORMS = ['instagram','facebook','tiktok','youtube','whatsapp','spotify','soundcloud'];
  var payload = { social_enabled: !!(_editClientData && _editClientData.social_enabled) };
  PLATFORMS.forEach(function(p) {
    var urlEl   = document.getElementById('mma-' + p + '-url');
    var colorEl = document.getElementById('mma-' + p + '-color');
    payload['social_' + p]               = urlEl   ? (urlEl.value.trim() || null) : null;
    payload['social_' + p + '_color']    = colorEl ? colorEl.value : '#ffffff';
  });
  try {
    var result = await mmaSb.from('clients').update(payload).eq('id', _editClientId);
    if (result.error) throw result.error;
    if (_editClientData) Object.assign(_editClientData, payload);
    _flash('mmaSocialMsg', '✓ Saved', false);
  } catch (err) {
    _flash('mmaSocialMsg', '✗ ' + err.message, true);
  }
}

// ─── Upload logo ──────────────────────────────────────────────────────────────
async function uploadLogo() {
  if (!_editClientId) return;
  var input = document.getElementById('mmaLogoInput');
  var file  = input && input.files && input.files[0];
  if (!file) { _flash('mmaLogoMsg', '✗ No file selected', true); return; }
  if (file.size > 2 * 1024 * 1024) { _flash('mmaLogoMsg', '✗ File must be under 2MB', true); return; }
  var btn = document.getElementById('mmaLogoUploadBtn');
  btn.disabled = true; btn.textContent = 'Uploading…';
  try {
    var fd = new FormData();
    fd.append('client_id', _editClientId);
    fd.append('file', file);
    var res = await fetch(MMA_SUPABASE_URL + '/functions/v1/upload-middle-man-logo', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + (await mmaSb.auth.getSession()).data.session.access_token },
      body: fd,
    });
    var json = await res.json();
    if (!res.ok) throw new Error(json.error || res.statusText);
    if (_editClientData) _editClientData.middle_man_logo_url = json.url;
    var preview = document.getElementById('mmaLogoPreview');
    if (preview) {
      preview.outerHTML = '<img id="mmaLogoPreview" src="' + json.url + '" style="width:56px;height:56px;object-fit:contain;border:1px solid #ccc;border-radius:3px;" />';
    }
    _flash('mmaLogoMsg', '✓ Logo uploaded', false);
    var existingRemoveBtn = document.getElementById('mmaLogoRemoveBtn');
    if (existingRemoveBtn) existingRemoveBtn.style.display = 'block';
  } catch (err) {
    _flash('mmaLogoMsg', '✗ ' + err.message, true);
  } finally {
    btn.disabled = false; btn.textContent = 'Upload logo';
  }
}

async function removeLogo() {
  if (!_editClientId) return;
  try {
    var result = await mmaSb.from('clients').update({ middle_man_logo_url: null }).eq('id', _editClientId);
    if (result.error) throw result.error;
    if (_editClientData) _editClientData.middle_man_logo_url = null;
    var preview = document.getElementById('mmaLogoPreview');
    if (preview) preview.outerHTML = '<div id="mmaLogoPreview" style="width:56px;height:56px;border:1px dashed #ccc;border-radius:3px;background:#f5f5f5;display:flex;align-items:center;justify-content:center;font-size:9px;color:#ccc;">No logo</div>';
    var removeBtn = document.getElementById('mmaLogoRemoveBtn');
    if (removeBtn) removeBtn.style.display = 'block';
    _flash('mmaLogoMsg', '✓ Logo removed', false);
  } catch (err) {
    _flash('mmaLogoMsg', '✗ ' + err.message, true);
  }
}

// ─── Save slug ────────────────────────────────────────────────────────────────
async function saveSlug() {
  if (!_editClientId) return;
  if (_editClientData && _editClientData.middle_man_slug) {
    _flash('mmaSlugMsg', '✗ Slug is locked and cannot be changed', true);
    return;
  }
  var input = document.getElementById('mmaSlugInput');
  var raw   = (input.value || '').trim().toLowerCase();
  var slug  = raw.replace(/[^a-z0-9-]/g, '').replace(/-{2,}/g, '-').replace(/^-+|-+$/g, '');
  input.value = slug;
  try {
    var result = await mmaSb.from('clients').update({ middle_man_slug: slug || null }).eq('id', _editClientId);
    if (result.error) throw result.error;
    if (_editClientData) _editClientData.middle_man_slug = slug;
    _flash('mmaSlugMsg', '✓ Saved', false);
    var previewLink = document.getElementById('mmaPreviewLink');
    if (previewLink && slug) previewLink.href = 'https://callmagnet.com.au/b/' + encodeURIComponent(slug);
  } catch (err) {
    _flash('mmaSlugMsg', '✗ ' + err.message, true);
  }
}

// ─── Save bio slug (Socials tab) ──────────────────────────────────────────────
// ponytail: clients.bio_slug does not exist yet, so this reports the database error until it is added.
async function saveBioSlug() {
  if (!_editClientId) return;
  var input = document.getElementById('mmaBioSlugInput');
  var slug  = (input.value || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '').replace(/-{2,}/g, '-').replace(/^-+|-+$/g, '');
  input.value = slug;
  try {
    var result = await mmaSb.from('clients').update({ bio_slug: slug || null }).eq('id', _editClientId);
    if (result.error) throw result.error;
    if (_editClientData) _editClientData.bio_slug = slug;
    _flash('mmaBioSlugMsg', '✓ Saved', false);
  } catch (err) {
    _flash('mmaBioSlugMsg', '✗ ' + err.message, true);
  }
}

// ─── Reset client password ───────────────────────────────────────────────────
async function saveClientPassword() {
  var email = _editClientData && _editClientData.email;
  if (!email) { _flash('mmaPwMsg', '✗ Failed — no email on this client', true); return; }
  var btn = document.getElementById('mmaPwSaveBtn');
  if (btn) { btn.disabled = true; btn.textContent = 'Sending…'; }
  try {
    // Same call and landing page as the "Forgot password?" link in dashboard.js.
    var result = await mmaSb.auth.resetPasswordForEmail(email, {
      redirectTo: 'https://app.callmagnet.com.au/reset-password',
    });
    if (result.error) throw result.error;
    _flash('mmaPwMsg', '✓ Reset email sent to ' + email, false);
  } catch (e) {
    _flash('mmaPwMsg', '✗ Failed — ' + (e && e.message ? e.message : e), true);
  }
  if (btn) { btn.disabled = false; btn.textContent = 'Reset password'; }
}

// ─── Save promo text ──────────────────────────────────────────────────────────
async function savePromo() {
  if (!_editClientId) return;
  var input = document.getElementById('mmaPromoInput');
  var text  = (input.value || '').trim();
  if (text.length > 80) {
    _flash('mmaPromoMsg', '✗ Max 80 chars', true);
    return;
  }
  try {
    var result = await mmaSb.from('clients').update({ middle_man_promo_text: text || null }).eq('id', _editClientId);
    if (result.error) throw result.error;
    _flash('mmaPromoMsg', '✓ Saved', false);
  } catch (err) {
    _flash('mmaPromoMsg', '✗ ' + err.message, true);
  }
}

// ─── Save buttons ─────────────────────────────────────────────────────────────
async function saveButtons() {
  if (!_editClientId) return;
  function slugifyLabel(str) {
    return str.toLowerCase().trim()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40);
  }
  var rows      = document.querySelectorAll('#mmaBtnBuilder .mma-btn-row');
  var notifRows = document.querySelectorAll('#mmaNotifBuilder .mma-notif-row');
  var buttons = [];
  rows.forEach(function(row, idx) {
    var label = row.querySelector('.mma-btn-label').value.trim();
    if (!label) return;
    var colorInput   = row.querySelector('.mma-btn-color');
    var color        = colorInput ? colorInput.value : '#00D4FF';
    var pulseBtn     = row.querySelector('.mma-btn-pulse');
    var animate      = pulseBtn ? pulseBtn.classList.contains('mma-btn-pulse-on') : false;
    var sparklesBtn  = row.querySelector('.mma-btn-sparkles');
    var notifRow     = notifRows[idx];
    var titleEl      = notifRow ? notifRow.querySelector('.mma-notif-title') : null;
    var msgEl        = notifRow ? notifRow.querySelector('.mma-notif-msg')   : null;
    var existingBtns = Array.isArray(_editClientData && _editClientData.middle_man_buttons) ? _editClientData.middle_man_buttons : [];
    var existing     = existingBtns[idx] || {};
    var uiTitle      = titleEl ? titleEl.value.trim() : '';
    var uiMsg        = msgEl   ? msgEl.value.trim()   : '';
    const notifyStaffRaw = row.querySelector('.mma-btn-notify-staff');
    const fallbackRaw = row.querySelector('.mma-btn-fallback-staff');
    const notifyStaffIds = notifyStaffRaw ? JSON.parse(notifyStaffRaw.value || '[]') : [];
    buttons.push({
      id:           existing.id || slugifyLabel(label),
      label:        label,
      sort_order:   parseInt(row.querySelector('.mma-btn-order').value, 10) || 1,
      enabled:      row.querySelector('.mma-btn-enabled-cb').checked,
      color:        color,
      animate:      animate,
      sparkles:     sparklesBtn ? sparklesBtn.classList.contains('mma-btn-sparkles-on') : false,
      effect:       (row.querySelector('.mma-btn-effect') || {value:''}).value || '',
      bg:           (row.querySelector('.mma-btn-bg')     || {value:'opaque'}).value || 'opaque',
      url:          (function(v) { return v && !/^(https?:|mailto:|tel:)/i.test(v) ? 'https://' + v : v; })((row.querySelector('.mma-btn-url') || { value: '' }).value.trim()),
      emoji:        (row.querySelector('.mma-btn-emoji-pick') || {}).dataset && row.querySelector('.mma-btn-emoji-pick').dataset.emoji || '',
      push_title:   uiTitle || (typeof existing.push_title   === 'string' ? existing.push_title   : ''),
      push_message: uiMsg   || (typeof existing.push_message === 'string' ? existing.push_message : ''),
      infopack_url:         (row.querySelector('.mma-btn-infopack')     || { value: '' }).value.trim(),
      confirmation_message: (row.querySelector('.mma-btn-confirmation') || { value: '' }).value.trim() || (typeof existing.confirmation_message === 'string' ? existing.confirmation_message : ''),
      push_notify: row.querySelector('.mma-btn-push-notify') ? row.querySelector('.mma-btn-push-notify').checked : true,
      notify_staff_ids: notifyStaffIds,
      fallback_staff_id: fallbackRaw ? fallbackRaw.value : '',
    });
  });
  try {
    var result = await mmaSb.from('clients').update({ middle_man_buttons: buttons }).eq('id', _editClientId).select('id');
    if (result.error) throw result.error;
    if (!result.data || result.data.length === 0) throw new Error('No rows updated — check client ID or RLS');
    if (_editClientData) _editClientData.middle_man_buttons = buttons;
    _flash('mmaBtnsMsg', '✓ Saved', false);
  } catch (err) {
    _flash('mmaBtnsMsg', '✗ ' + err.message, true);
  }
}

// ─── Notification Messages panel ─────────────────────────────────────────────

var MMA_DEFAULT_PUSH_TITLE = '';
var MMA_DEFAULT_PUSH_MSG   = '';

var MMA_EMOJI_LIST = [
  '🍽️','🍕','🍔','🍣','🥂','🍷','🍸','🎂','☕','🍜','🥗','🍱',
  '✂️','💇','💅','🧴','💆','🪒','💄','👗',
  '📋','✏️','📢','🔔','💬','✅','❌','⚠️','📝','📌','🔗','📎',
  '👋','🏃','👤','💁','❓','🎁','🔍','📱','🤝','👍','❤️','😊',
  '💎','🌟','⭐','✨','🎉','🎊','💫','🔥','🏆','💰','⏰','🆕',
  '🚗','🚕','🏠','📍','🗺️','🧭','🚘','🛻',
  '🔧','🔨','⚙️','🛠️','🪛','🔌','💡','🏗️',
  '📅','🗓️','⏱️','🕐','📆','🗒️','📊','📈',
  '🎵','🎤','🎭','🎬','🎮','🎯','⚽','🏋️',
  '🌿','🌸','🐾','🦮','🐕','🐈','🌞','🌈',
];

function mmaInsertAtCursor(field, text) {
  if (typeof field.selectionStart === 'number' && field.setRangeText) {
    field.setRangeText(text, field.selectionStart, field.selectionEnd, 'end');
    field.dispatchEvent(new Event('input'));
    field.focus();
  } else {
    field.value += text;
    field.dispatchEvent(new Event('input'));
  }
}

function mmaShowEmojiDropdown(triggerBtn) {
  var existing = document.getElementById('mmaEmojiDropdown');
  if (existing) {
    var wasFor = existing._trigger;
    existing.parentNode.removeChild(existing);
    if (wasFor === triggerBtn) return;
  }

  var drop = document.createElement('div');
  drop.id = 'mmaEmojiDropdown';
  drop._trigger = triggerBtn;
  drop.style.cssText = [
    'position:fixed',
    'z-index:10000',
    'background:#ffffff',
    'border:1px solid #E0E0E0',
    'border-radius:10px',
    'padding:8px',
    'display:grid',
    'grid-template-columns:repeat(8,1fr)',
    'gap:2px',
    'box-shadow:0 8px 32px rgba(0,0,0,0.18)',
    'max-width:288px',
  ].join(';');

  MMA_EMOJI_LIST.forEach(function(em) {
    var b = document.createElement('button');
    b.type = 'button';
    b.textContent = em;
    b.style.cssText = 'border:none;background:none;cursor:pointer;font-size:18px;padding:4px 2px;border-radius:4px;line-height:1;';
    b.addEventListener('mouseenter', function() { b.style.background = '#F0F0F0'; });
    b.addEventListener('mouseleave', function() { b.style.background = 'none'; });
    b.addEventListener('click', function(e) {
      e.stopPropagation();
      triggerBtn.textContent = em;
      triggerBtn.dataset.emoji = em;
      if (drop.parentNode) drop.parentNode.removeChild(drop);
    });
    drop.appendChild(b);
  });

  // "No emoji" clear button at the end
  var clearBtn = document.createElement('button');
  clearBtn.type = 'button';
  clearBtn.textContent = '✕';
  clearBtn.title = 'Clear emoji';
  clearBtn.style.cssText = 'border:none;background:none;cursor:pointer;font-size:14px;padding:4px 2px;border-radius:4px;line-height:1;color:#CC0000;grid-column:span 1;';
  clearBtn.addEventListener('mouseenter', function() { clearBtn.style.background = '#FFF0F0'; });
  clearBtn.addEventListener('mouseleave', function() { clearBtn.style.background = 'none'; });
  clearBtn.addEventListener('click', function(e) {
    e.stopPropagation();
    triggerBtn.textContent = '';
    triggerBtn.dataset.emoji = '';
    if (drop.parentNode) drop.parentNode.removeChild(drop);
  });
  drop.appendChild(clearBtn);

  var rect = triggerBtn.getBoundingClientRect();
  drop.style.top  = (rect.bottom + 4) + 'px';
  drop.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - 296)) + 'px';
  document.body.appendChild(drop);

  function onOutside(e) {
    if (!drop.contains(e.target) && e.target !== triggerBtn) {
      if (drop.parentNode) drop.parentNode.removeChild(drop);
      document.removeEventListener('mousedown', onOutside);
    }
  }
  setTimeout(function() { document.addEventListener('mousedown', onOutside); }, 0);
}

function mmaShowEmojiPicker(targetField, triggerBtn) {
  var existing = document.getElementById('mmaEmojiPicker');
  if (existing) {
    var wasFor = existing.dataset.openedFor;
    existing.parentNode.removeChild(existing);
    if (wasFor === triggerBtn.dataset.pickerId) return; // toggle closed
  }

  var picker = document.createElement('div');
  picker.id = 'mmaEmojiPicker';
  picker.dataset.openedFor = triggerBtn.dataset.pickerId;
  picker.style.cssText = [
    'position:fixed',
    'z-index:10000',
    'background:#ffffff',
    'border:1px solid #E0E0E0',
    'border-radius:10px',
    'padding:8px',
    'display:grid',
    'grid-template-columns:repeat(8,1fr)',
    'gap:2px',
    'box-shadow:0 8px 32px rgba(0,0,0,0.18)',
    'max-width:288px',
  ].join(';');

  MMA_EMOJI_LIST.forEach(function(em) {
    var b = document.createElement('button');
    b.type = 'button';
    b.textContent = em;
    b.style.cssText = 'border:none;background:none;cursor:pointer;font-size:18px;padding:4px 2px;border-radius:4px;line-height:1;';
    b.addEventListener('mouseenter', function() { b.style.background = '#F0F0F0'; });
    b.addEventListener('mouseleave', function() { b.style.background = 'none'; });
    b.addEventListener('click', function(e) {
      e.stopPropagation();
      mmaInsertAtCursor(targetField, em);
      if (picker.parentNode) picker.parentNode.removeChild(picker);
    });
    picker.appendChild(b);
  });

  var rect = triggerBtn.getBoundingClientRect();
  picker.style.top  = (rect.bottom + 4) + 'px';
  picker.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - 296)) + 'px';
  document.body.appendChild(picker);

  function onOutside(e) {
    if (!picker.contains(e.target) && e.target !== triggerBtn) {
      if (picker.parentNode) picker.parentNode.removeChild(picker);
      document.removeEventListener('mousedown', onOutside);
    }
  }
  setTimeout(function() { document.addEventListener('mousedown', onOutside); }, 0);
}

function buildNotifRowHtml(idx, sortOrder, label, pushTitle, pushMsg) {
  var titleVal = pushTitle || '';
  var msgVal   = pushMsg   || '';
  return '<div class="mma-notif-row" style="background:#F8F8F8;border:1px solid #E0E0E0;border-radius:8px;padding:12px;margin-bottom:10px;">' +
    '<div style="font-size:14px;font-weight:700;color:#111111;margin-bottom:10px;">' + _e(sortOrder) + ' — ' + _e(label) + '</div>' +

    '<div style="margin-bottom:8px;">' +
      '<div style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#06D6A0;margin-bottom:4px;">Title</div>' +
      '<div style="display:flex;gap:6px;align-items:center;">' +
        '<input type="text" class="mma-notif-title mma-field-input" value="' + _e(titleVal) + '" placeholder="' + _e(MMA_DEFAULT_PUSH_TITLE) + '" style="flex:1;font-size:14px;" />' +
        '<button type="button" class="mma-emoji-trigger" data-picker-id="nt-' + idx + '" data-target="title" data-idx="' + idx + '" title="Insert emoji" style="width:34px;height:34px;border:1px solid #D0D0D0;border-radius:6px;background:#fff;cursor:pointer;font-size:17px;flex-shrink:0;">😊</button>' +
      '</div>' +
    '</div>' +

    '<div style="margin-bottom:8px;">' +
      '<div style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#06D6A0;margin-bottom:4px;">Message</div>' +
      '<div style="display:flex;gap:6px;align-items:flex-start;">' +
        '<textarea class="mma-notif-msg mma-field-input" rows="2" placeholder="' + _e(MMA_DEFAULT_PUSH_MSG) + '" style="flex:1;font-size:14px;resize:vertical;">' + _e(msgVal) + '</textarea>' +
        '<button type="button" class="mma-emoji-trigger" data-picker-id="nm-' + idx + '" data-target="msg" data-idx="' + idx + '" title="Insert emoji" style="width:34px;height:34px;border:1px solid #D0D0D0;border-radius:6px;background:#fff;cursor:pointer;font-size:17px;flex-shrink:0;margin-top:2px;">😊</button>' +
      '</div>' +
    '</div>' +

    '<button type="button" class="mma-save-btn mma-test-push-btn" data-idx="' + idx + '" style="font-size:13px;padding:6px 14px;">Test 🔔</button>' +
  '</div>';
}

function buildNotifSection(buttons) {
  var enabledBtns = (buttons || []).filter(Boolean);
  var rows = enabledBtns.map(function(b, i) {
    return buildNotifRowHtml(i, b.sort_order || (i + 1), b.label || '', b.push_title || '', b.push_message || '');
  }).join('');

  return '<div class="mma-section">' +
    '<div class="mma-section-label">Notification Messages</div>' +
    '<p class="mma-btn-hint" style="margin-bottom:14px;">Customise the push notification sent to the client\'s installed app when a customer taps each button. Use <strong>Test 🔔</strong> to fire a real notification to all registered devices right now.</p>' +
    '<div id="mmaNotifBuilder">' +
      (rows || '<div style="color:#888888;font-size:14px;">No buttons yet — add buttons above first.</div>') +
    '</div>' +
    '<div style="display:flex;align-items:center;gap:10px;margin-top:12px;">' +
      '<button id="mmaSaveNotifsBtn" class="mma-save-btn">Save notifications</button>' +
      '<span id="mmaNotifsMsg" class="mma-saved-msg">✓ Saved</span>' +
    '</div>' +
  '</div>';
}

function syncNotifRows() {
  var saved = {};
  document.querySelectorAll('#mmaNotifBuilder .mma-notif-row').forEach(function(row, i) {
    var t = row.querySelector('.mma-notif-title');
    var m = row.querySelector('.mma-notif-msg');
    saved[i] = {
      title: t ? t.value : '',
      msg:   m ? m.value : '',
    };
  });

  var btnRows = document.querySelectorAll('#mmaBtnBuilder .mma-btn-row');
  var html = '';
  if (btnRows.length === 0) {
    html = '<div style="color:#888888;font-size:14px;">No buttons yet — add buttons above first.</div>';
  } else {
    btnRows.forEach(function(row, i) {
      var label     = (row.querySelector('.mma-btn-label') || {}).value || '';
      var sortOrder = (row.querySelector('.mma-btn-order') || {}).value || (i + 1);
      var vals      = saved[i] || {};
      html += buildNotifRowHtml(i, sortOrder, label, vals.title || '', vals.msg || '');
    });
  }

  var builder = document.getElementById('mmaNotifBuilder');
  if (builder) {
    builder.innerHTML = html;
    wireNotifBuilder();
  }
}

function wireNotifBuilder() {
  var builder = document.getElementById('mmaNotifBuilder');
  if (!builder) return;

  builder.querySelectorAll('.mma-emoji-trigger').forEach(function(btn) {
    btn.addEventListener('click', function(e) {
      e.stopPropagation();
      var idx    = parseInt(btn.dataset.idx, 10);
      var target = btn.dataset.target;
      var rows   = builder.querySelectorAll('.mma-notif-row');
      var row    = rows[idx];
      if (!row) return;
      var field  = target === 'title' ? row.querySelector('.mma-notif-title') : row.querySelector('.mma-notif-msg');
      if (field) mmaShowEmojiPicker(field, btn);
    });
  });

  builder.querySelectorAll('.mma-test-push-btn').forEach(function(btn) {
    btn.addEventListener('click', function() { sendTestPush(btn); });
  });
}

async function saveNotifications() {
  if (!_editClientId) return;
  var btnRows   = document.querySelectorAll('#mmaBtnBuilder .mma-btn-row');
  var notifRows = document.querySelectorAll('#mmaNotifBuilder .mma-notif-row');
  var buttons   = [];
  btnRows.forEach(function(row, i) {
    var label = row.querySelector('.mma-btn-label').value.trim();
    if (!label) return;
    var colorInput  = row.querySelector('.mma-btn-color');
    var color       = colorInput ? colorInput.value : '#00D4FF';
    var pulseBtn    = row.querySelector('.mma-btn-pulse');
    var animate     = pulseBtn ? pulseBtn.classList.contains('mma-btn-pulse-on') : false;
    var sparklesBtn = row.querySelector('.mma-btn-sparkles');
    var notifRow    = notifRows[i];
    var titleEl     = notifRow ? notifRow.querySelector('.mma-notif-title') : null;
    var msgEl       = notifRow ? notifRow.querySelector('.mma-notif-msg')   : null;
    var existingBtns = Array.isArray(_editClientData && _editClientData.middle_man_buttons) ? _editClientData.middle_man_buttons : [];
    var existing     = existingBtns[i] || {};
    const notifyStaffRaw = row.querySelector('.mma-btn-notify-staff');
    const fallbackRaw = row.querySelector('.mma-btn-fallback-staff');
    const notifyStaffIds = notifyStaffRaw ? JSON.parse(notifyStaffRaw.value || '[]') : [];
    buttons.push({
      id:           existing.id,
      bg:           existing.bg,
      emoji:        existing.emoji,
      label:        label,
      sort_order:   parseInt(row.querySelector('.mma-btn-order').value, 10) || 1,
      enabled:      row.querySelector('.mma-btn-enabled-cb').checked,
      color:        color,
      animate:      animate,
      sparkles:     sparklesBtn ? sparklesBtn.classList.contains('mma-btn-sparkles-on') : false,
      effect:       (row.querySelector('.mma-btn-effect') || {value:''}).value || '',
      url:          (function(v) { return v && !/^(https?:|mailto:|tel:)/i.test(v) ? 'https://' + v : v; })((row.querySelector('.mma-btn-url') || { value: '' }).value.trim()),
      push_title:         titleEl ? titleEl.value.trim() : '',
      push_message:       msgEl   ? msgEl.value.trim()   : '',
      infopack_url:         (row.querySelector('.mma-btn-infopack')     || { value: '' }).value.trim(),
      confirmation_message: (row.querySelector('.mma-btn-confirmation') || { value: '' }).value.trim(),
      push_notify: row.querySelector('.mma-btn-push-notify') ? row.querySelector('.mma-btn-push-notify').checked : true,
      notify_staff_ids: notifyStaffIds,
      fallback_staff_id: fallbackRaw ? fallbackRaw.value : '',
    });
  });
  try {
    var result = await mmaSb.from('clients').update({ middle_man_buttons: buttons }).eq('id', _editClientId);
    if (result.error) throw result.error;
    if (_editClientData) _editClientData.middle_man_buttons = buttons;
    _flash('mmaNotifsMsg', '✓ Saved', false);
  } catch (err) {
    _flash('mmaNotifsMsg', '✗ ' + err.message, true);
  }
}

async function sendTestPush(btn) {
  if (!_editClientId) return;
  var idx       = parseInt(btn.dataset.idx, 10);
  var notifRows = document.querySelectorAll('#mmaNotifBuilder .mma-notif-row');
  var row       = notifRows[idx];
  if (!row) return;
  var titleEl = row.querySelector('.mma-notif-title');
  var msgEl   = row.querySelector('.mma-notif-msg');
  var title   = titleEl ? titleEl.value.trim() : '';
  var message = msgEl   ? msgEl.value.trim()   : '';
  if (!title || !message) { alert('Title and message cannot be empty.'); return; }

  var origText    = btn.textContent;
  btn.disabled    = true;
  btn.textContent = 'Sending…';

  try {
    var sessResult = await mmaSb.auth.getSession();
    var token = sessResult.data && sessResult.data.session && sessResult.data.session.access_token;
    if (!token) { alert('Not authenticated.'); btn.disabled = false; btn.textContent = origText; return; }

    var res = await fetch(MMA_SUPABASE_URL + '/functions/v1/test-push-notification', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body:    JSON.stringify({ client_id: _editClientId, title: title, message: message }),
    });
    var json = await res.json().catch(function() { return {}; });

    if (!res.ok || !json.ok) {
      console.error('[sendTestPush] error:', json);
      btn.textContent = '✗ Failed';
    } else {
      btn.textContent = 'Sent! ✓';
    }
  } catch (err) {
    console.error('[sendTestPush] exception:', err);
    btn.textContent = '✗ Error';
  }
  setTimeout(function() { btn.textContent = origText; btn.disabled = false; }, 2000);
}

// ─── Photo upload ─────────────────────────────────────────────────────────────
function triggerPhotoUpload() {
  _triggerUpload(
    'image/jpeg,image/png,.jpg,.jpeg,.png',
    'mmaPhotoUploadBtn', 'mmaPhotoProgress', 'mmaPhotoErr',
    'Upload photo'
  );
}

// ─── Video upload ─────────────────────────────────────────────────────────────
function triggerVideoUpload() {
  _triggerUpload(
    'video/mp4,.mp4',
    'mmaVideoUploadBtn', 'mmaVideoProgress', 'mmaVideoErr',
    'Upload video'
  );
}

// ─── Shared upload core ───────────────────────────────────────────────────────
function _triggerUpload(accept, uploadBtnId, progressId, errId, defaultBtnText) {
  if (!_editClientId) return;

  var fileInput  = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = accept;

  fileInput.onchange = async function(ev) {
    var file = ev.target.files && ev.target.files[0];
    if (!file) return;


    var uploadBtn = document.getElementById(uploadBtnId);
    var progress  = document.getElementById(progressId);
    var errEl     = document.getElementById(errId);

    uploadBtn.disabled    = true;
    uploadBtn.textContent = 'Uploading…';
    errEl.style.display   = 'none';
    progress.textContent  = '';

    var sessionResult = await mmaSb.auth.getSession();
    var sess = sessionResult.data && sessionResult.data.session;
    if (!sess) {
      uploadBtn.disabled    = false;
      uploadBtn.textContent = defaultBtnText;
      errEl.textContent     = 'Not authenticated';
      errEl.style.display   = 'block';
      return;
    }

    // Video and image both go through upload-middle-man-background edge function (writes to R2)

    var fd = new FormData();
    fd.append('client_id', _editClientId);
    fd.append('file', file);

    var xhr = new XMLHttpRequest();
    xhr.open('POST', MMA_SUPABASE_URL + '/functions/v1/upload-middle-man-background');
    xhr.setRequestHeader('Authorization', 'Bearer ' + sess.access_token);
    xhr.setRequestHeader('apikey', MMA_SUPABASE_ANON_KEY);

    xhr.upload.addEventListener('progress', function(e) {
      if (e.lengthComputable) progress.textContent = Math.round((e.loaded / e.total) * 100) + '%';
    });

    xhr.addEventListener('load', function() {
      uploadBtn.disabled    = false;
      uploadBtn.textContent = defaultBtnText;
      progress.textContent  = '';
      var resp;
      try { resp = JSON.parse(xhr.responseText); } catch (_) { resp = {}; }

      if (xhr.status !== 200 || !resp.ok) {
        errEl.textContent   = resp.detail || resp.error || ('Upload failed — HTTP ' + xhr.status);
        errEl.style.display = 'block';
        return;
      }

      var isVideo = resp.type === 'video';
      var newUrl  = resp.urls && (isVideo
        ? resp.urls.video
        : (resp.urls.portrait || Object.values(resp.urls)[0]));

      if (!newUrl) return;

      // Update internal state
      if (_editClientData) {
        _editClientData.middle_man_background_url  = newUrl;
        _editClientData.middle_man_background_type = resp.type || 'image';
      }

      if (isVideo) {
        // Update video preview (FIX 6: autoplay with all iOS attrs)
        _bootLeftVideo(newUrl);
        renderPreview();
        // Extract first frame as poster and upload (non-blocking, fails silently)
        _extractAndUploadPoster(newUrl, _editClientId);
        _pollMuxStatus(_editClientId);
        // Clear photo thumbnail — video is now active
        _setPhotoThumb(null);
        // Show video remove, ensure photo remove is hidden
        _ensureRemoveBtn('mmaVideoRemoveBtn', 'Remove video');
        var prBtn = document.getElementById('mmaPhotoRemoveBtn');
        if (prBtn) prBtn.style.display = 'none';
      } else {
        // Update photo thumbnail
        _setPhotoThumb(newUrl);
        renderPreview();
        // Clear video preview — photo is now active
        _bootLeftVideo(null);
        // Show photo remove, ensure video remove is hidden
        _ensureRemoveBtn('mmaPhotoRemoveBtn', 'Remove photo');
        var vrBtn = document.getElementById('mmaVideoRemoveBtn');
        if (vrBtn) vrBtn.style.display = 'none';
      }
    });

    xhr.addEventListener('error', function() {
      uploadBtn.disabled    = false;
      uploadBtn.textContent = defaultBtnText;
      progress.textContent  = '';
      errEl.textContent     = 'Network error — please try again.';
      errEl.style.display   = 'block';
    });

    xhr.send(fd);
  };

  fileInput.click();
}

// ─── Background preview helpers ───────────────────────────────────────────────

function _setPhotoThumb(url) {
  var thumb = document.getElementById('mmaPhotoThumb');
  if (!thumb) return;
  if (url) {
    var img   = document.createElement('img');
    img.src   = url + '?t=' + Date.now();
    img.id    = 'mmaPhotoThumb';
    img.className = 'mma-bg-thumb';
    img.alt   = 'Current background photo';
    thumb.parentNode.replaceChild(img, thumb);
  } else {
    var ph   = document.createElement('div');
    ph.id    = 'mmaPhotoThumb';
    ph.className = 'mma-video-placeholder';
    ph.style.cssText = 'font-size:24px;width:185px;min-height:200px;display:flex;align-items:center;justify-content:center;';
    ph.textContent = '★';
    thumb.parentNode.replaceChild(ph, thumb);
  }
}

// FIX 6: Creates a <video> with all 6 iOS Safari attrs + .load() + .play().catch()
function _setVideoPreview(url) {
  var existing = document.getElementById('mmaVideoPreview');
  if (!existing) return;
  if (url) {
    var vid = document.createElement('video');
    vid.id  = 'mmaVideoPreview';
    vid.className = 'mma-video-preview';
    vid.setAttribute('autoplay', '');
    vid.setAttribute('muted', '');
    vid.setAttribute('playsinline', '');
    vid.setAttribute('webkit-playsinline', '');
    vid.setAttribute('loop', '');
    vid.setAttribute('preload', 'auto');
    vid.muted      = true;   // belt-and-suspenders: iOS ignores attr alone
    vid.playsInline = true;  // belt-and-suspenders
    var src  = document.createElement('source');
    src.src  = url + '?t=' + Date.now();
    src.type = 'video/mp4';
    vid.appendChild(src);
    existing.parentNode.replaceChild(vid, existing);
    vid.load();
    vid.play().catch(function() { /* silently fail — user can still confirm visually */ });
  } else {
    var ph = document.createElement('div');
    ph.id  = 'mmaVideoPreview';
    ph.className = 'mma-video-placeholder';
    ph.textContent = '▶';
    existing.parentNode.replaceChild(ph, existing);
  }
}

// Left VIDEO column: plays .m3u8 via hls.js, MP4 directly; no url = ▶ placeholder
function _bootLeftVideo(url) {
  var lv = document.getElementById('mmaVideoPreview');
  if (!lv) return;
  // Destroy old hls instance if any
  if (lv._hls) { lv._hls.destroy(); lv._hls = null; }
  if (!url) {
    // No video — revert to placeholder
    if (lv.tagName !== 'VIDEO') return;
    var ph = document.createElement('div');
    ph.id = 'mmaVideoPreview';
    ph.className = 'mma-video-placeholder';
    ph.innerHTML = '&#9654;';
    lv.parentNode.replaceChild(ph, lv);
    return;
  }
  if (lv.tagName !== 'VIDEO') {
    // Replace placeholder div with a video element
    var newVid = document.createElement('video');
    newVid.id = 'mmaVideoPreview';
    newVid.className = 'mma-video-preview';
    newVid.setAttribute('autoplay', '');
    newVid.setAttribute('muted', '');
    newVid.setAttribute('playsinline', '');
    newVid.setAttribute('loop', '');
    lv.parentNode.replaceChild(newVid, lv);
    lv = newVid;
  }
  lv.muted = true;
  if (url.includes('.m3u8') && typeof Hls !== 'undefined' && Hls.isSupported()) {
    var hls = lv._hls = new Hls();
    hls.loadSource(url);
    hls.attachMedia(lv);
    hls.on(Hls.Events.MANIFEST_PARSED, function() { lv.play().catch(function() {}); });
  } else {
    // MP4 keeps the cache-bust: a re-upload reuses the same file address
    lv.src = url.includes('.m3u8') ? url : url + '?t=' + Date.now();
    lv.load();
    lv.play().catch(function() {});
  }
}

// FIX 6: Wire autoplay on an already-in-DOM video element (after renderEditBody)
function _bootVideoPreview(id) {
  var vid = document.getElementById(id);
  if (!vid || vid.tagName !== 'VIDEO') return;
  vid.muted      = true;
  vid.playsInline = true;
  vid.load();
  vid.play().catch(function() { /* silently fail */ });
}

function _ensureRemoveBtn(btnId, label) {
  if (document.getElementById(btnId)) {
    // Already exists — make it visible
    document.getElementById(btnId).style.display = '';
    return;
  }
  // Create it and append to the right upload button's parent
  var uploadBtnId = (btnId === 'mmaPhotoRemoveBtn') ? 'mmaPhotoUploadBtn' : 'mmaVideoUploadBtn';
  var uploadBtn   = document.getElementById(uploadBtnId);
  if (!uploadBtn || !uploadBtn.parentNode) return;
  var btn           = document.createElement('button');
  btn.id            = btnId;
  btn.className     = 'mma-remove-bg-btn';
  btn.textContent   = label;
  btn.addEventListener('click', removeBg);
  uploadBtn.parentNode.appendChild(btn);
}

// ─── Mux processing status poller ────────────────────────────────────────────
function _pollMuxStatus(clientId) {
  var statusEl  = document.getElementById('mmaVideoStatus');
  var statusBar = document.getElementById('mmaVideoStatusBar');
  var statusText = document.getElementById('mmaVideoStatusText');
  if (!statusEl) return;
  statusEl.style.display = 'block';
  statusBar.style.width = '30%';
  statusBar.style.background = '#f59e0b';
  statusText.textContent = '⏳ Processing — live in a few minutes…';

  var attempts = 0;
  var maxAttempts = 24; // 4 minutes at 10s intervals
  var interval = setInterval(async function() {
    attempts++;
    try {
      var sessionResult = await mmaSb.auth.getSession();
      var sess = sessionResult.data && sessionResult.data.session;
      if (!sess) { clearInterval(interval); return; }
      var res = await fetch(
        MMA_SUPABASE_URL + '/rest/v1/clients?select=video_processing_status&id=eq.' + clientId,
        { headers: { 'Authorization': 'Bearer ' + sess.access_token, 'apikey': MMA_SUPABASE_ANON_KEY } }
      );
      var data = await res.json();
      if (data && data[0] && data[0].video_processing_status === 'live') {
        clearInterval(interval);
        statusBar.style.width = '100%';
        statusBar.style.background = '#10b981';
        statusText.textContent = '✅ Video is live';
        setTimeout(function() { statusEl.style.display = 'none'; }, 4000);
      } else if (data && data[0] && data[0].video_processing_status === 'processing') {
        statusBar.style.width = '60%';
        statusBar.style.background = '#10b981';
        statusText.textContent = '⏳ Processing — will be live in a few minutes';
      } else if (attempts >= maxAttempts) {
        clearInterval(interval);
        statusBar.style.width = '100%';
        statusBar.style.background = '#f59e0b';
        statusText.textContent = 'Still processing — refresh the page to check';
      }
    } catch (e) {
      console.warn('[mux poll] error:', e);
    }
  }, 10000);
}

// ─── Client-side poster extraction (JOB 1: instant-look video load) ─────────
// Called immediately after a video upload completes. Creates a hidden <video>,
// seeks to 0.1 s (avoids a pitch-black opener frame), draws the frame to a
// canvas, converts to JPEG, uploads to <clientId>/poster.jpg in Storage, and
// writes the public URL to clients.middle_man_background_poster_url.
//
// Entirely non-fatal — wrapped in try/catch so a canvas security restriction,
// CORS issue, or network hiccup never blocks the main upload flow.
async function _extractAndUploadPoster(videoUrl, clientId) {
  console.log('[poster] START — clientId:', clientId, '| url:', videoUrl);
  try {
    var vid = document.createElement('video');
    vid.crossOrigin = 'anonymous';
    vid.muted       = true;
    vid.preload     = 'metadata';

    // Wait for the video to load enough metadata to seek, then move to 0.1 s
    console.log('[poster] creating video element, waiting for loadedmetadata…');
    await new Promise(function(resolve, reject) {
      var timer = setTimeout(function() { reject(new Error('timeout waiting for seeked')); }, 12000);
      vid.addEventListener('loadedmetadata', function() {
        console.log('[poster] loadedmetadata fired — dimensions:', vid.videoWidth, 'x', vid.videoHeight, '| seeking to 0.1s');
        vid.currentTime = 0.1; // 100 ms — skips any all-black open frame
      }, { once: true });
      vid.addEventListener('seeked', function() {
        clearTimeout(timer);
        console.log('[poster] seeked fired — ready to draw');
        resolve();
      }, { once: true });
      vid.addEventListener('error', function(e) {
        clearTimeout(timer);
        var code = vid.error ? vid.error.code : '?';
        reject(new Error('video element error (code ' + code + ')'));
      }, { once: true });
      vid.src = videoUrl;
    });

    // Draw the seeked frame to a canvas
    console.log('[poster] drawing frame to canvas (' + (vid.videoWidth || 1280) + 'x' + (vid.videoHeight || 720) + ')');
    var canvas    = document.createElement('canvas');
    canvas.width  = vid.videoWidth  || 1280;
    canvas.height = vid.videoHeight || 720;
    var ctx = canvas.getContext('2d');
    ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);

    // Extract as JPEG blob (0.85 quality balances file size vs. clarity)
    console.log('[poster] extracting JPEG blob…');
    var blob = await new Promise(function(resolve) {
      canvas.toBlob(resolve, 'image/jpeg', 0.85);
    });
    if (!blob) {
      console.warn('[poster] FAIL — canvas.toBlob returned null (canvas may be tainted by CORS)');
      return;
    }
    console.log('[poster] blob ready —', blob.size, 'bytes');

    // Upload to R2 via edge function
    console.log('[poster] uploading to R2 via upload-middle-man-poster…');
    var sessionResult2 = await mmaSb.auth.getSession();
    var sess2 = sessionResult2.data && sessionResult2.data.session;
    if (!sess2) {
      console.warn('[poster] FAIL — no session for poster upload');
      return;
    }
    var posterFd = new FormData();
    posterFd.append('client_id', clientId);
    posterFd.append('file', blob, 'poster.jpg');
    var posterResp = await fetch(MMA_SUPABASE_URL + '/functions/v1/upload-middle-man-poster', {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + sess2.access_token,
        'apikey': MMA_SUPABASE_ANON_KEY,
      },
      body: posterFd,
    });
    var posterJson = await posterResp.json().catch(function() { return {}; });
    if (!posterResp.ok || !posterJson.ok) {
      console.warn('[poster] FAIL — edge function error:', posterJson.error || posterResp.status);
      return;
    }
    console.log('[poster] upload OK');
    var publicUrl = posterJson.url;

    if (_editClientData) _editClientData.middle_man_background_poster_url = publicUrl;
    console.log('[poster] SUCCESS — poster saved →', publicUrl);
  } catch (err) {
    // Non-fatal — the video still plays without a poster; caller sees dark background
    console.warn('[poster] FAIL (caught) —', (err && err.message) || String(err));
  }
}

// ─── Remove background ────────────────────────────────────────────────────────
async function removeBg() {
  if (!_editClientId || !_editClientData) return;
  var bizName  = _editClientData.business_name || 'this client';
  var isVideo  = _editClientData.middle_man_background_type === 'video';
  var typeLabel = isVideo ? 'video' : 'photo';
  if (!confirm('Remove ' + typeLabel + ' background for ' + bizName + '?')) return;

  var btnEarly = document.getElementById(isVideo ? 'mmaVideoRemoveBtn' : 'mmaPhotoRemoveBtn');
  if (btnEarly) { btnEarly.disabled = true; btnEarly.textContent = 'Removing…'; }

  try {
    var result = await mmaSb.from('clients')
      .update({ middle_man_background_url: null, middle_man_background_type: null, middle_man_background_poster_url: null })
      .eq('id', _editClientId);
    if (result.error) throw result.error;

    _editClientData.middle_man_background_url         = null;
    _editClientData.middle_man_background_type        = null;
    _editClientData.middle_man_background_poster_url  = null;

    if (isVideo) {
      _bootLeftVideo(null);
    } else {
      _setPhotoThumb(null);
    }
    _bootLeftVideo(null);
    renderPreview();

    var btn = document.getElementById(isVideo ? 'mmaVideoRemoveBtn' : 'mmaPhotoRemoveBtn');
    if (btn) btn.style.display = 'none';
  } catch (err) {
    var btn = document.getElementById(isVideo ? 'mmaVideoRemoveBtn' : 'mmaPhotoRemoveBtn');
    if (btn) { btn.disabled = false; btn.textContent = 'Remove ' + typeLabel; }
    alert('Remove failed: ' + err.message);
  }
}

// ─── Live preview ────────────────────────────────────────────────────────────
function renderPreview() {
  var phone  = document.getElementById('mmaPreviewPhone');
  var screen = document.getElementById('mmaPreviewScreen');
  if (!phone || !screen) return;

  // Remove any existing background element
  var existingBg = phone.querySelector('.mma-preview-bg');
  if (existingBg) existingBg.parentNode.removeChild(existingBg);
  if (phone._hls) { phone._hls.destroy(); phone._hls = null; }

  // Insert background (video or image) if one is set
  if (_editClientData && _editClientData.middle_man_background_url) {
    var pBgUrl  = _editClientData.middle_man_background_url;
    var pBgType = _editClientData.middle_man_background_type || 'image';
    if (pBgType === 'video') {
      var vid = document.createElement('video');
      vid.className = 'mma-preview-bg';
      vid.setAttribute('autoplay', '');
      vid.setAttribute('muted', '');
      vid.setAttribute('loop', '');
      vid.setAttribute('playsinline', '');
      vid.muted = true;
      if (_editClientData.middle_man_background_poster_url) {
        vid.setAttribute('poster', _editClientData.middle_man_background_poster_url);
      }
      phone.insertBefore(vid, screen);
      if (pBgUrl.includes('.m3u8') && typeof Hls !== 'undefined' && Hls.isSupported()) {
        var hls = phone._hls = new Hls();
        hls.loadSource(pBgUrl);
        hls.attachMedia(vid);
        hls.on(Hls.Events.MANIFEST_PARSED, function() { vid.play().catch(function() {}); });
      } else {
        var vsrc = document.createElement('source');
        vsrc.src  = pBgUrl;
        if (!pBgUrl.includes('.m3u8')) vsrc.type = 'video/mp4';
        vid.appendChild(vsrc);
        vid.load();
        vid.play().catch(function() {});
      }
    } else {
      var bgImg = document.createElement('img');
      bgImg.className = 'mma-preview-bg';
      bgImg.src = pBgUrl + '?v=' + Date.now();
      bgImg.alt = '';
      phone.insertBefore(bgImg, screen);
    }
  }

  // Build screen content
  var logoUrl = _editClientData ? (_editClientData.middle_man_logo_url || null) : null;
  var bizName = _editClientData ? (_editClientData.business_name || '') : '';

  var hasBg = !!(_editClientData && _editClientData.middle_man_background_url);

  screen.innerHTML =
    '<div style="height:105px;width:100%;display:flex;align-items:center;justify-content:center;flex-shrink:0;padding:0 12px;">' +
      (logoUrl
        ? '<img src="' + logoUrl + '" alt="' + _e(bizName) + '" style="max-height:70px;max-width:85%;object-fit:contain;display:block;" />'
        : '') +
    '</div>' +
    '<div style="height:38px;flex-shrink:0;"></div>' +
    '<div style="width:100%;padding:0 12px;flex-shrink:0;">' +
      (function() {
        var rows = document.querySelectorAll('#mmaBtnBuilder .mma-btn-row');
        var html = '';
        rows.forEach(function(row) {
          var label       = (row.querySelector('.mma-btn-label').value || '').trim();
          var enabled     = row.querySelector('.mma-btn-enabled-cb').checked;
          var color       = row.querySelector('.mma-btn-color') ? row.querySelector('.mma-btn-color').value : '#00D4FF';
          var pulseBtn    = row.querySelector('.mma-btn-pulse');
          var animate     = pulseBtn ? pulseBtn.classList.contains('mma-btn-pulse-on') : true;
          var sparklesBtn = row.querySelector('.mma-btn-sparkles');
          var hasSparkles = sparklesBtn ? sparklesBtn.classList.contains('mma-btn-sparkles-on') : false;
          var bgSel       = row.querySelector('.mma-btn-bg');
          var bgVal       = bgSel ? bgSel.value : 'opaque';
          var bgStyle     = bgVal === 'clear' ? 'background:transparent;backdrop-filter:none;' :
                            bgVal === 'solid' ? 'background:' + color + ';color:#0E1419;' : '';
          if (!label || !enabled) return;
          html += '<div class="mma-preview-btn' + (!animate ? ' glow-off' : '') + '" style="--prev-neon:' + color + ';position:relative;' + bgStyle + '">' +
            _e(label) +
            (hasSparkles ? '<span style="position:absolute;top:1px;right:3px;font-size:6px;line-height:1;opacity:0.7;pointer-events:none;">✨</span>' : '') +
            '</div>';
        });
        return html;
      })() +
    '</div>' +
    '<div class="mma-preview-footer">★ CallMagnet</div>';
}

function wirePreview() {
  document.querySelectorAll('.mma-btn-label').forEach(function(el) {
    el.addEventListener('input', renderPreview);
  });
  document.querySelectorAll('.mma-btn-color').forEach(function(el) {
    el.addEventListener('change', renderPreview);
    el.addEventListener('input', renderPreview);
  });
  document.querySelectorAll('.mma-btn-pulse').forEach(function(el) {
    el.addEventListener('click', function() { setTimeout(renderPreview, 10); });
  });
  document.querySelectorAll('.mma-btn-bg').forEach(function(el) {
    el.addEventListener('change', renderPreview);
  });
}


async function sendTestSmsFromEdit() {
  var toEl   = document.getElementById('mmaSmsTestTo');
  var tag    = document.getElementById('mmaSmsTestTag');
  var btn    = document.getElementById('mmaSmsTestBtn');
  var tmplEl = document.getElementById('mmaSmsTmpl');

  var to      = toEl   ? toEl.value.trim()        : '';
  var slug    = _editClientData ? (_editClientData.middle_man_slug || '') : '';
  // The edge function sends the text as-is, so swap [LINK] here (the preview box used to do it).
  var message = tmplEl ? tmplEl.value.replace(/\[LINK\]/gi, slug ? 'https://cm1.au/' + slug : '[LINK]').trim() : '';

  if (tag) { tag.textContent = ''; }
  if (!to)                         { if (tag) { tag.textContent = '✗ Phone number is required.';         tag.style.color = '#CC0000'; } return; }
  if (!message || message === '—') { if (tag) { tag.textContent = '✗ SMS message is empty.';             tag.style.color = '#CC0000'; } return; }

  var sessionResult = await mmaSb.auth.getSession();
  var sess = sessionResult.data && sessionResult.data.session;
  if (!sess) {
    if (tag) { tag.textContent = '✗ Not signed in — please refresh'; tag.style.color = '#CC0000'; }
    return;
  }

  if (btn) { btn.disabled = true; btn.textContent = 'Sending…'; }

  try {
    var res  = await fetch(MMA_SUPABASE_URL + '/functions/v1/send-test-sms', {
      method:  'POST',
      headers: {
        'Content-Type':  'application/json',
        'Authorization': 'Bearer ' + sess.access_token,
        'apikey':        MMA_SUPABASE_ANON_KEY,
      },
      body:    JSON.stringify({ to: to, message: message, slug: slug, from: (_editClientData && _editClientData.twilio_number) || '' }),
    });
    var data = await res.json().catch(function() { return {}; });
    if (data.ok && data.sid) {
      if (tag) { tag.textContent = '✓ Sent — SID: ' + data.sid; tag.style.color = '#06D6A0'; }
      var saveBtn = document.getElementById('mmaSmsSaveBtn');
      if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.style.background = '#000';
        saveBtn.style.cursor = 'pointer';
      }
    } else {
      if (tag) { tag.textContent = '✗ ' + (data.error || 'Unknown error'); tag.style.color = '#CC0000'; }
    }
  } catch (err) {
    if (tag) { tag.textContent = '✗ ' + (err.message || 'Network error'); tag.style.color = '#CC0000'; }
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Send test SMS'; }
  }
}

async function saveSmsToSystem() {
  var tmplEl  = document.getElementById('mmaSmsTmpl');
  var saveBtn = document.getElementById('mmaSmsSaveBtn');
  var msgEl   = document.getElementById('mmaSmsSaveMsg');

  var template = tmplEl ? tmplEl.value.trim() : '';
  if (msgEl) { msgEl.style.display = 'none'; }

  if (!template || !/\[LINK\]/i.test(template)) {
    if (msgEl) { msgEl.textContent = '✗ Template must contain [LINK]'; msgEl.style.color = '#CC0000'; msgEl.style.display = 'block'; }
    return;
  }

  if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = 'Saving…'; }

  try {
    var result = await mmaSb.from('clients').update({ customer_sms_template: template }).eq('id', _editClientData.id);
    if (result.error) throw result.error;
    _editClientData.customer_sms_template = template;
    if (msgEl) { msgEl.textContent = '✓ Saved'; msgEl.style.color = '#06D6A0'; msgEl.style.display = 'block'; }
    setTimeout(function() { if (msgEl) msgEl.style.display = 'none'; }, 2500);
  } catch (err) {
    if (msgEl) { msgEl.textContent = '✗ ' + err.message; msgEl.style.color = '#CC0000'; msgEl.style.display = 'block'; }
  } finally {
    if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = 'Save SMS'; }
  }
}

// ─── Boot ─────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async function() {
  var gateEl = document.getElementById('mmaAuthGate');
  var pageEl = document.getElementById('mmaPage');

  // Initialise Supabase (same storage key as dashboard — shared session)
  mmaSb = supabase.createClient(MMA_SUPABASE_URL, MMA_SUPABASE_ANON_KEY, {
    auth: {
      persistSession: true,
      storage: window.localStorage,
      storageKey: 'callmagnet-auth-token',
      autoRefreshToken: true,
      detectSessionInUrl: false,
    }
  });

  // Auth check
  var sessionResult = await mmaSb.auth.getSession();
  var sess = sessionResult.data && sessionResult.data.session;

  if (!sess) {
    window.location.href = '/';
    return;
  }

  var isAdmin = sess.user && sess.user.app_metadata && sess.user.app_metadata.is_admin === true;
  var email   = ((sess.user && sess.user.email) || '').toLowerCase();

  if (!isAdmin || email !== MMA_REAL_ADMIN_EMAIL) {
    window.location.href = '/';
    return;
  }

  // Show page
  if (gateEl) gateEl.style.display = 'none';
  if (pageEl) pageEl.style.display  = 'block';

  // Wire back button
  var backBtn = document.getElementById('mmaBackToDashboard');
  if (backBtn) backBtn.addEventListener('click', function() { window.location.href = '/'; });

  // Deep-link: ?client=<uuid> opens edit directly
  var params   = new URLSearchParams(window.location.search);
  var clientId = params.get('client');
  if (clientId) {
    showEditView(clientId);
  } else {
    showManagerView();
  }
});
