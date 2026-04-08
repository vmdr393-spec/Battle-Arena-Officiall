const INSFORGE_BASE_URL = 'https://dc39aasq.ap-southeast.insforge.app';
const INSFORGE_ADMIN_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3OC0xMjM0LTU2NzgtOTBhYi1jZGVmMTIzNDU2NzgiLCJlbWFpbCI6ImFub25AaW5zZm9yZ2UuY29tIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU2MDMyNDN9.HF_RUAkGamBdgwyb2vccqj0CROOZPiL_TM9gyc2yRzU'; // Temporary Anon Key for testing

// DOM Elements
const appContainer = document.getElementById('app-container');
const loginOverlay = document.getElementById('login-overlay');
const loginForm = document.getElementById('login-form');
const navItems = document.querySelectorAll('.nav-item');
const pageSections = document.querySelectorAll('.page-section');
const pageTitle = document.getElementById('page-title');
const sidebar = document.getElementById('sidebar');
const loadingOverlay = document.getElementById('loading-overlay');
const toastContainer = document.getElementById('toast-container');
const modalContainer = document.getElementById('modal-container');
const modalBody = document.getElementById('modal-body');

// State
let users = [];
let tournaments = [];
let registrations = [];
let leaderboard = [];
let homeContent = [];

// Init
document.addEventListener('DOMContentLoaded', () => {
  if (sessionStorage.getItem('adminLoggedIn') === 'true') {
    showApp();
  }
});

// Login Logic
loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const u = document.getElementById('login-user').value;
  const p = document.getElementById('login-pass').value;
  
  try {
    const data = await apiFetch(`admin_sign?username=eq.${u}&password=eq.${p}`);
    if (data && data.length > 0) {
      sessionStorage.setItem('adminLoggedIn', 'true');
      showApp();
    } else {
      document.getElementById('login-error').textContent = 'Invalid credentials';
    }
  } catch (err) {
    document.getElementById('login-error').textContent = 'Error connecting to server';
  }
});

document.getElementById('logout-btn').addEventListener('click', () => {
  sessionStorage.removeItem('adminLoggedIn');
  appContainer.style.display = 'none';
  loginOverlay.style.display = 'flex';
});

function showApp() {
  loginOverlay.style.display = 'none';
  appContainer.style.display = 'flex';
  loadDashboard();
}

// Navigation
navItems.forEach(item => {
  item.addEventListener('click', (e) => {
    e.preventDefault();
    navItems.forEach(n => n.classList.remove('active'));
    item.classList.add('active');
    
    // Hide all sections
    pageSections.forEach(sec => sec.classList.remove('active'));
    
    const sectionId = item.getAttribute('data-section');
    document.getElementById(`section-${sectionId}`).classList.add('active');
    pageTitle.textContent = item.textContent;
    
    if (window.innerWidth <= 768) sidebar.classList.remove('open');
    
    // Load data based on section
    if (sectionId === 'dashboard') loadDashboard();
    else if (sectionId === 'home') loadHomeContent();
    else if (sectionId === 'users') loadUsers();
    else if (sectionId === 'tournaments') loadTournaments();
    else if (sectionId === 'registrations') loadRegistrations();
    else if (sectionId === 'leaderboard') loadLeaderboard();
    else if (sectionId === 'settings') loadSettings();
  });
});

document.getElementById('hamburger-btn').addEventListener('click', () => sidebar.classList.add('open'));
document.getElementById('close-sidebar-btn').addEventListener('click', () => sidebar.classList.remove('open'));

// API Helper
async function apiFetch(endpoint, method = 'GET', body = null, isUpload = false) {
  showLoader();
  try {
    const headers = { 'Authorization': `Bearer ${INSFORGE_ADMIN_KEY}` };
    if (!isUpload && body) headers['Content-Type'] = 'application/json';
    if (method === 'PATCH' || method === 'POST') headers['Prefer'] = 'return=representation';

    const config = { method, headers, cache: 'no-store' };
    if (body) {
      config.body = isUpload ? body : JSON.stringify(body);
    }

    const res = await fetch(`${INSFORGE_BASE_URL}/api/database/records/${endpoint}`, config);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    
    // 204 No Content for Delete
    if (res.status === 204) {
      hideLoader();
      return true;
    }
    
    const data = await res.json();
    hideLoader();
    return data;
  } catch (error) {
    hideLoader();
    showToast(`Error: ${error.message}`, 'error');
    throw error;
  }
}

async function uploadFile(file, bucket) {
  if (!file) return null;
  const formData = new FormData();
  formData.append('file', file);
  
  try {
    showLoader();
    const res = await fetch(`${INSFORGE_BASE_URL}/api/storage/buckets/${bucket}/objects`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${INSFORGE_ADMIN_KEY}` },
      body: formData
    });
    if (!res.ok) throw new Error('Upload failed');
    const data = await res.json();
    hideLoader();
    if (data.url && data.url.startsWith('http')) return data.url;
    return `${INSFORGE_BASE_URL}${data.url}`;
  } catch (err) {
    hideLoader();
    showToast('File upload failed', 'error');
    return null;
  }
}

// UI Helpers
function showLoader() { loadingOverlay.classList.add('active'); }
function hideLoader() { loadingOverlay.classList.remove('active'); }

function showToast(msg, type = 'success') {
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = msg;
  toastContainer.appendChild(toast);
  setTimeout(() => toast.remove(), 3000);
}

function openModal(contentHtml) {
  modalBody.innerHTML = contentHtml;
  modalContainer.classList.add('active');
}
function closeModal() {
  modalContainer.classList.remove('active');
  modalBody.innerHTML = '';
}
document.querySelector('.modal-backdrop').addEventListener('click', closeModal);

function confirmAction(msg, onConfirm) {
  openModal(`
    <div class="modal-header"><h2>Confirm Action</h2><button class="icon-btn" onclick="closeModal()">&times;</button></div>
    <div class="modal-body"><p>${msg}</p></div>
    <div class="modal-footer">
      <button class="btn outline-btn" onclick="closeModal()">Cancel</button>
      <button class="btn danger-btn" id="confirm-btn">Yes, Delete</button>
    </div>
  `);
  document.getElementById('confirm-btn').addEventListener('click', () => {
    closeModal();
    onConfirm();
  });
}

// Loaders
async function loadDashboard() {
  try {
    const [u, t, r] = await Promise.all([
      apiFetch('users?select=id'),
      apiFetch('tournaments?select=id'),
      apiFetch('tournament_registrations?select=id,payment_confirmed')
    ]);
    document.getElementById('stat-users').textContent = u.length;
    document.getElementById('stat-tournaments').textContent = t.length;
    document.getElementById('stat-registrations').textContent = r.length;
    document.getElementById('stat-pending').textContent = r.filter(x => !x.payment_confirmed).length;
  } catch(e) {}
}

// HOME CONTENT
async function loadHomeContent() {
  homeContent = await apiFetch('home_content?order=display_order.asc');
  renderHomeContent();
}

function renderHomeContent() {
  const vBody = document.getElementById('admin-home-videos-body');
  const pBody = document.getElementById('admin-home-proofs-body');
  vBody.innerHTML = '';
  pBody.innerHTML = '';

  const videos = homeContent.filter(h => h.type === 'video');
  const proofs = homeContent.filter(h => h.type === 'proof');

  if(!videos.length) vBody.innerHTML = '<tr><td colspan="5">No videos</td></tr>';
  else videos.forEach(v => {
    vBody.innerHTML += `
      <tr>
        <td>${v.display_order}</td>
        <td>${v.title}</td>
        <td><a href="${v.url}" target="_blank">Link</a></td>
        <td><span class="badge" style="cursor:pointer; background:${v.is_active ? 'rgba(40,167,69,0.2)' : 'rgba(220,53,69,0.2)'}; color:${v.is_active ? 'var(--success)' : 'var(--danger)'};" onclick="toggleHomeStatus('${v.id}', ${!v.is_active})">${v.is_active ? 'Active' : 'Hidden'}</span></td>
        <td class="action-links">
          <a onclick="editHomeContent('${v.id}')">Edit</a>
          <a onclick="deleteHomeContent('${v.id}')" class="delete-text">Delete</a>
        </td>
      </tr>
    `;
  });

  if(!proofs.length) pBody.innerHTML = '<tr><td colspan="5">No proofs</td></tr>';
  else proofs.forEach(p => {
    pBody.innerHTML += `
      <tr>
        <td>${p.display_order}</td>
        <td><img src="${p.url}" class="image-preview" style="max-width:80px; max-height:40px;"></td>
        <td>${p.title}</td>
        <td><span class="badge" style="cursor:pointer; background:${p.is_active ? 'rgba(40,167,69,0.2)' : 'rgba(220,53,69,0.2)'}; color:${p.is_active ? 'var(--success)' : 'var(--danger)'};" onclick="toggleHomeStatus('${p.id}', ${!p.is_active})">${p.is_active ? 'Active' : 'Hidden'}</span></td>
        <td class="action-links">
          <a onclick="editHomeContent('${p.id}')">Edit</a>
          <a onclick="deleteHomeContent('${p.id}')" class="delete-text">Delete</a>
        </td>
      </tr>
    `;
  });
}

function editHomeContent(id = null, defaultType = 'video') {
  const item = id ? homeContent.find(h => h.id === id) : { type: defaultType, display_order: 0, is_active: true };
  const isVideo = item.type === 'video';
  
  openModal(`
    <div class="modal-header"><h2>${id ? 'Edit' : 'Add'} ${isVideo ? 'Guide Video' : 'Proof Image'}</h2><button class="icon-btn" onclick="closeModal()">&times;</button></div>
    <div class="modal-body">
      <form id="home-content-form">
        <input type="hidden" id="hc-type" value="${item.type}">
        
        <div class="form-group"><label>Title</label><input type="text" id="hc-title" value="${item.title || ''}" required></div>
        
        ${isVideo ? `
          <div class="form-group"><label>YouTube URL</label><input type="url" id="hc-url" value="${item.url || ''}" required placeholder="https://youtu.be/..."></div>
        ` : `
          <div class="form-group"><label>Proof Image</label><input type="file" id="hc-img" ${!id ? 'required' : ''} accept="image/*">
          ${item.url ? `<img src="${item.url}" class="image-preview mt-1">` : ''}</div>
        `}
        
        <div class="form-group"><label>Description (Optional)</label><textarea id="hc-desc" rows="2">${item.description || ''}</textarea></div>
        
        <div class="form-grid" style="grid-template-columns: 1fr 1fr; gap:15px;">
          <div class="form-group"><label>Display Order</label><input type="number" id="hc-order" value="${item.display_order}"></div>
          <div class="form-group"><label>Status</label>
            <select id="hc-status">
              <option value="true" ${item.is_active ? 'selected' : ''}>Active (Visible)</option>
              <option value="false" ${!item.is_active ? 'selected' : ''}>Hidden</option>
            </select>
          </div>
        </div>
        
        <button type="submit" class="btn primary-btn right">Save</button>
      </form>
    </div>
  `);

  document.getElementById('home-content-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    let finalUrl = item.url;
    
    if (isVideo) {
      finalUrl = document.getElementById('hc-url').value;
    } else {
      const file = document.getElementById('hc-img') ? document.getElementById('hc-img').files[0] : null;
      if (file) finalUrl = await uploadFile(file, 'proof-images');
    }

    const payload = {
      type: item.type,
      title: document.getElementById('hc-title').value,
      description: document.getElementById('hc-desc').value,
      url: finalUrl,
      display_order: parseInt(document.getElementById('hc-order').value) || 0,
      is_active: document.getElementById('hc-status').value === 'true'
    };

    if (id) await apiFetch(`home_content?id=eq.${id}`, 'PATCH', payload);
    else await apiFetch('home_content', 'POST', [payload]);

    showToast('Saved successfully');
    closeModal();
    loadHomeContent();
  });
}

async function toggleHomeStatus(id, newStatus) {
  await apiFetch(`home_content?id=eq.${id}`, 'PATCH', { is_active: newStatus });
  loadHomeContent();
}

function deleteHomeContent(id) {
  confirmAction('Delete this item completely?', async () => {
    await apiFetch(`home_content?id=eq.${id}`, 'DELETE');
    showToast('Deleted');
    loadHomeContent();
  });
}

// USERS
async function loadUsers() {
  users = await apiFetch('users?order=created_at.desc');
  renderUsers(users);
}
function renderUsers(data) {
  const tbody = document.getElementById('users-tbody');
  tbody.innerHTML = '';
  if(!data.length) return tbody.innerHTML = '<tr><td colspan="7">No records found</td></tr>';
  data.forEach(user => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${user.name}</td>
      <td>${user.in_game_name}</td>
      <td>${user.uid}</td>
      <td>${user.gmail}</td>
      <td>${user.whatsapp_number}</td>
      <td>${new Date(user.created_at).toLocaleDateString()}</td>
      <td class="action-links">
        <a onclick="viewUser('${user.id}')">View</a>
        <a onclick="deleteUser('${user.id}')" class="delete-text">Delete</a>
      </td>
    `;
    tbody.appendChild(tr);
  });
}
document.getElementById('user-search').addEventListener('input', (e) => {
  const v = e.target.value.toLowerCase();
  renderUsers(users.filter(u => u.name.toLowerCase().includes(v) || u.gmail.toLowerCase().includes(v)));
});

function viewUser(id) {
  const user = users.find(u => u.id === id);
  openModal(`
    <div class="modal-header"><h2>User Profile</h2><button class="icon-btn" onclick="closeModal()">&times;</button></div>
    <div class="modal-body">
      <p><strong>Name:</strong> ${user.name}</p>
      <p><strong>IGN:</strong> ${user.in_game_name}</p>
      <p><strong>UID:</strong> ${user.uid}</p>
      <p><strong>Gmail:</strong> ${user.gmail}</p>
      <p><strong>WhatsApp:</strong> ${user.whatsapp_number}</p>
      <p><strong>Address:</strong> ${user.address || 'N/A'}</p>
      <p><strong>UPI Phone:</strong> ${user.upi_phone_number || 'N/A'}</p>
      ${user.upi_qr_screenshot_url ? `<img src="${user.upi_qr_screenshot_url}" class="image-preview">` : ''}
    </div>
  `);
}

function deleteUser(id) {
  confirmAction('Are you sure you want to delete this user? This cannot be undone.', async () => {
    await apiFetch(`users?id=eq.${id}`, 'DELETE');
    showToast('User deleted');
    loadUsers();
  });
}

// TOURNAMENTS
async function loadTournaments() {
  tournaments = await apiFetch('tournaments?order=date.asc');
  renderTournaments();
  
  const tFilter = document.getElementById('reg-filter-tournament');
  tFilter.innerHTML = '<option value="">All Tournaments</option>';
  tournaments.forEach(t => tFilter.innerHTML += `<option value="${t.id}">${t.title}</option>`);
}
function renderTournaments() {
  const tbody = document.getElementById('tournaments-tbody');
  tbody.innerHTML = '';
  if(!tournaments.length) return tbody.innerHTML = '<tr><td colspan="7">No records found</td></tr>';
  tournaments.forEach(t => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${t.title}</td>
      <td>${t.date}</td>
      <td>${t.time}</td>
      <td>${t.mode}</td>
      <td><span class="badge ${t.status === 'live' ? 'badge-success' : 'badge-secondary'}">${t.status}</span></td>
      <td>${t.entry_fee}</td>
      <td class="action-links">
        <a onclick="editTournament('${t.id}')">Edit</a>
        <a onclick="deleteTournament('${t.id}')" class="delete-text">Delete</a>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

document.getElementById('add-tournament-btn').addEventListener('click', () => editTournament());

function editTournament(id = null) {
  const t = id ? tournaments.find(x => x.id === id) : {};
  openModal(`
    <div class="modal-header"><h2>${id ? 'Edit' : 'Add'} Tournament</h2><button class="icon-btn" onclick="closeModal()">&times;</button></div>
    <div class="modal-body">
      <form id="tour-form">
        <div class="form-group"><label>Title</label><input type="text" id="t-title" value="${t.title || ''}" required></div>
        <div class="form-group">
          <label>Banner Image (16:9)</label>
          <input type="file" id="t-banner">
          ${t.banner_url ? `<img src="${t.banner_url}" class="image-preview">` : ''}
        </div>
        <div class="form-grid">
          <div class="form-group"><label>Date</label><input type="date" id="t-date" value="${t.date || ''}" required></div>
          <div class="form-group"><label>Time</label><input type="time" id="t-time" value="${t.time || ''}" required></div>
          <div class="form-group"><label>Mode</label>
            <select id="t-mode">
              <option value="solo" ${t.mode==='solo'?'selected':''}>Solo</option>
              <option value="duo" ${t.mode==='duo'?'selected':''}>Duo</option>
              <option value="squad" ${t.mode==='squad'?'selected':''}>Squad</option>
              <option value="free" ${t.mode==='free'?'selected':''}>Free</option>
              <option value="other" ${t.mode==='other'?'selected':''}>Other</option>
            </select>
          </div>
          <div class="form-group"><label>Map</label><input type="text" id="t-map" value="${t.map || ''}"></div>
          <div class="form-group"><label>Entry Fee</label><input type="number" id="t-fee" value="${t.entry_fee || '0'}"></div>
          <div class="form-group"><label>Prize Pool</label><input type="text" id="t-prize" value="${t.prize_pool || ''}"></div>
          <div class="form-group"><label>Status</label>
            <select id="t-status">
              <option value="upcoming" ${t.status==='upcoming'?'selected':''}>Upcoming</option>
              <option value="live" ${t.status==='live'?'selected':''}>Live</option>
              <option value="completed" ${t.status==='completed'?'selected':''}>Completed</option>
            </select>
          </div>
          <div class="form-group">
            <label>Registration</label>
            <select id="t-reg-open">
              <option value="true" ${t.registration_open !== false ? 'selected' : ''}>Open (Users can Register)</option>
              <option value="false" ${t.registration_open === false ? 'selected' : ''}>Closed (Registration Disabled)</option>
            </select>
          </div>
          <div class="form-group"><label>Room ID</label><input type="text" id="t-rid" value="${t.room_id || ''}"></div>
          <div class="form-group"><label>Room Password</label><input type="text" id="t-rpass" value="${t.room_password || ''}"></div>
        </div>
        <div class="form-grid">
          <div class="form-group">
            <label>Admin UPI Number</label>
            <input type="text" id="t-upi-no" value="${t.admin_upi_number || ''}" placeholder="e.g. 9876543210@ybl">
          </div>
          <div class="form-group">
            <label>Admin UPI QR Image</label>
            <input type="file" id="t-upi">
            ${t.admin_upi_qr_url ? `<img src="${t.admin_upi_qr_url}" class="image-preview">` : ''}
          </div>
        </div>
        <div class="form-group full-width"><label>Rules</label><textarea id="t-rules" rows="3">${t.rules || ''}</textarea></div>
        <button type="submit" class="btn primary-btn right">Save Tournament</button>
      </form>
    </div>
  `);
  
  document.getElementById('tour-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const bannerFile = document.getElementById('t-banner').files[0];
    const upiFile = document.getElementById('t-upi').files[0];
    
    let bannerUrl = t.banner_url;
    let upiUrl = t.admin_upi_qr_url;
    
    if (bannerFile) bannerUrl = await uploadFile(bannerFile, 'tournament-banners');
    if (upiFile) upiUrl = await uploadFile(upiFile, 'admin-upi-qr');
    
    const payload = {
      title: document.getElementById('t-title').value,
      banner_url: bannerUrl,
      date: document.getElementById('t-date').value,
      time: document.getElementById('t-time').value,
      mode: document.getElementById('t-mode').value,
      map: document.getElementById('t-map').value,
      entry_fee: parseFloat(document.getElementById('t-fee').value),
      prize_pool: document.getElementById('t-prize').value,
      status: document.getElementById('t-status').value,
      registration_open: document.getElementById('t-reg-open').value === 'true',
      room_id: document.getElementById('t-rid').value,
      room_password: document.getElementById('t-rpass').value,
      admin_upi_qr_url: upiUrl,
      admin_upi_number: document.getElementById('t-upi-no').value,
      rules: document.getElementById('t-rules').value
    };
    
    if (id) await apiFetch(`tournaments?id=eq.${id}`, 'PATCH', payload);
    else await apiFetch('tournaments', 'POST', [payload]);
    
    showToast('Tournament saved');
    closeModal();
    loadTournaments();
  });
}

function deleteTournament(id) {
  confirmAction('Are you sure?', async () => {
    await apiFetch(`tournaments?id=eq.${id}`, 'DELETE');
    showToast('Deleted');
    loadTournaments();
  });
}

// REGISTRATIONS
async function loadRegistrations() {
  registrations = await apiFetch('tournament_registrations?select=*,tournaments(title,date)');
  renderRegistrations();
}
function renderRegistrations() {
  const tbody = document.getElementById('registrations-tbody');
  tbody.innerHTML = '';
  
  let temp = [...registrations];
  const tFilter = document.getElementById('reg-filter-tournament').value;
  const sFilter = document.getElementById('reg-filter-status').value;
  const mFilter = document.getElementById('reg-filter-mode').value;
  const search = document.getElementById('reg-search').value.toLowerCase();
  
  if(tFilter) temp = temp.filter(r => r.tournament_id === tFilter);
  if(sFilter) temp = temp.filter(r => String(r.payment_confirmed) === sFilter);
  if(mFilter) temp = temp.filter(r => r.mode === mFilter);
  if(search) {
    temp = temp.filter(r => {
      if(!r.team_data) return false;
      return JSON.stringify(r.team_data).toLowerCase().includes(search);
    });
  }
  
  if(!temp.length) return tbody.innerHTML = '<tr><td colspan="9">No records</td></tr>';
  
  temp.forEach(r => {
    const players = r.team_data ? r.team_data.map(p => p.name).join(', ') : '';
    const uids = r.team_data ? r.team_data.map(p => p.uid).join(', ') : '';
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${r.tournaments ? r.tournaments.title : 'Unknown'}</td>
      <td>${r.mode}</td>
      <td>${players}</td>
      <td>${uids}</td>
      <td>${r.team_data && r.team_data[0] ? r.team_data[0].whatsapp : ''}</td>
      <td><a onclick="viewProof('${r.payment_screenshot_url}')" style="cursor:pointer; color:var(--accent);">View</a></td>
      <td>₹${r.amount_paid || 0}</td>
      <td><span class="badge ${r.payment_confirmed ? 'badge-success' : 'badge-warning'}">${r.payment_confirmed ? 'Confirmed' : 'Pending'}</span></td>
      <td class="action-links">
        ${!r.payment_confirmed ? `<a onclick="confirmPayment('${r.id}')">Confirm</a>` : `<a onclick="adminDownloadReceipt('${r.id}')" style="color:#28a745;">Receipt</a>`}
        <a onclick="deleteRegistration('${r.id}')" class="delete-text">Delete</a>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

document.getElementById('reg-filter-tournament').addEventListener('change', renderRegistrations);
document.getElementById('reg-filter-status').addEventListener('change', renderRegistrations);
document.getElementById('reg-filter-mode').addEventListener('change', renderRegistrations);
document.getElementById('reg-search').addEventListener('input', renderRegistrations);

function viewProof(url) {
  openModal(`<div class="modal-header"><h2>Payment Proof</h2><button class="icon-btn" onclick="closeModal()">&times;</button></div><div class="modal-body text-center"><img src="${url}" class="image-preview" style="max-height:80vh;"></div>`);
}

async function confirmPayment(id) {
  if(confirm('Confirm payment?')) {
    await apiFetch(`tournament_registrations?id=eq.${id}`, 'PATCH', { payment_confirmed: true, payment_confirmed_at: new Date().toISOString() });
    showToast('Payment confirmed');
    loadRegistrations();
  }
}
function deleteRegistration(id) {
  confirmAction('Delete this registration?', async () => {
    await apiFetch(`tournament_registrations?id=eq.${id}`, 'DELETE');
    showToast('Deleted');
    loadRegistrations();
  });
}

// Admin: Download Receipt PDF
function adminDownloadReceipt(id) {
  const r = registrations.find(x => x.id === id);
  if (!r) return showToast('Registration not found', 'error');
  
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  const t = r.tournaments;
  const player = r.team_data && r.team_data[0] ? r.team_data[0] : {};
  const siteName = 'Tournament Hub'; // fallback
  
  // Outer border
  doc.setLineWidth(0.5);
  doc.setDrawColor(42, 59, 76);
  doc.rect(10, 10, 190, 270);
  
  // Dark header
  doc.setFillColor(31, 45, 61);
  doc.rect(10, 10, 190, 35, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(22);
  doc.setFont('helvetica', 'bold');
  doc.text(siteName, 20, 26);
  doc.setFontSize(14);
  doc.text('OFFICIAL RECEIPT', 20, 36);
  
  const receiptId = 'RCPT-' + r.id.substring(0, 8).toUpperCase();
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Receipt ID: ${receiptId}`, 130, 26);
  doc.text(`Date: ${new Date(r.payment_confirmed_at || r.created_at).toLocaleDateString()}`, 130, 36);
  
  // Body
  doc.setTextColor(0, 0, 0);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('Billed To:', 20, 60);
  doc.setFont('helvetica', 'normal');
  doc.text(`Player: ${player.name || '-'} (${player.in_game_name || '-'})`, 20, 68);
  doc.text(`UID: ${player.uid || '-'}`, 20, 75);
  if (player.whatsapp) doc.text(`WhatsApp: ${player.whatsapp}`, 20, 82);
  
  // Tournament details box
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Tournament Details', 20, 105);
  doc.setLineWidth(0.2);
  doc.line(20, 108, 190, 108);
  doc.setFillColor(245, 247, 250);
  doc.rect(20, 115, 170, 35, 'F');
  doc.setFontSize(11);
  doc.setFont('helvetica', 'normal');
  doc.text(`Tournament:  ${t ? t.title : '-'}`, 25, 125);
  doc.text(`Date & Time: ${t ? t.date : '-'} | ${t ? (t.time || '') : ''}`, 25, 135);
  doc.text(`Mode:        ${r.mode ? r.mode.toUpperCase() : '-'}`, 25, 145);
  
  // Team
  let startY = 165;
  if (r.team_data && r.team_data.length > 1) {
    doc.setFont('helvetica', 'bold');
    doc.text('Registered Team:', 20, startY);
    doc.setFont('helvetica', 'normal');
    const teamStr = r.team_data.map(p => `${p.name} (${p.in_game_name})`).join(', ');
    const split = doc.splitTextToSize(teamStr, 170);
    doc.text(split, 20, startY + 8);
    startY += 10 + split.length * 6;
  } else {
    startY += 10;
  }
  
  // Payment table
  startY += 10;
  doc.setFillColor(31, 45, 61);
  doc.rect(20, startY, 170, 10, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.text('Description', 25, startY + 7);
  doc.text('Amount (INR)', 150, startY + 7);
  
  startY += 10;
  doc.setTextColor(0, 0, 0);
  doc.setFont('helvetica', 'normal');
  doc.rect(20, startY, 170, 15);
  doc.text('Tournament Entry Fee', 25, startY + 10);
  doc.text(`Rs. ${r.amount_paid || 0}`, 150, startY + 10);
  
  startY += 15;
  doc.rect(20, startY, 170, 12);
  doc.setFont('helvetica', 'bold');
  doc.text('TOTAL PAID:', 110, startY + 8);
  doc.setTextColor(40, 167, 69);
  doc.text(`Rs. ${r.amount_paid || 0}`, 150, startY + 8);
  doc.setTextColor(0, 0, 0);
  
  // Footer
  doc.setFontSize(10);
  doc.setFont('helvetica', 'italic');
  doc.text('This is a computer generated receipt. No signature is required.', 105, 260, null, null, 'center');
  doc.text('Thank you for participating!', 105, 268, null, null, 'center');
  
  doc.save(`AdminReceipt_${receiptId}.pdf`);
}

// LEADERBOARD
async function loadLeaderboard() {
  const period = document.querySelector('.tab-btn.active').getAttribute('data-period');
  leaderboard = await apiFetch(`leaderboard?period=eq.${period}&order=points.desc`);
  renderLeaderboard();
}

document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', (e) => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    e.target.classList.add('active');
    loadLeaderboard();
  });
});

function renderLeaderboard() {
  const tbody = document.getElementById('leaderboard-tbody');
  tbody.innerHTML = '';
  if(!leaderboard.length) return tbody.innerHTML = '<tr><td colspan="6">No records</td></tr>';
  leaderboard.forEach(l => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${l.player_name}</td>
      <td>${l.kills}</td>
      <td>${l.points}</td>
      <td>${l.prize || '-'}</td>
      <td>${l.period_date || '-'}</td>
      <td class="action-links">
        <a onclick="editLeaderboard('${l.id}')">Edit</a>
        <a onclick="deleteLeaderboard('${l.id}')" class="delete-text">Delete</a>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

document.getElementById('add-leaderboard-btn').addEventListener('click', () => editLeaderboard());

function editLeaderboard(id = null) {
  const l = id ? leaderboard.find(x => x.id === id) : {};
  openModal(`
    <div class="modal-header"><h2>${id ? 'Edit' : 'Add'} Entry</h2><button class="icon-btn" onclick="closeModal()">&times;</button></div>
    <div class="modal-body">
      <form id="lead-form">
        <div class="form-group"><label>Player Name</label><input type="text" id="l-name" value="${l.player_name || ''}" required></div>
        <div class="form-grid">
          <div class="form-group"><label>Kills</label><input type="number" id="l-kills" value="${l.kills || 0}"></div>
          <div class="form-group"><label>Points</label><input type="number" id="l-points" value="${l.points || 0}"></div>
          <div class="form-group"><label>Prize</label><input type="text" id="l-prize" value="${l.prize || ''}"></div>
          <div class="form-group"><label>Period</label>
            <select id="l-period">
              <option value="daily" ${l.period==='daily'?'selected':''}>Daily</option>
              <option value="weekly" ${l.period==='weekly'?'selected':''}>Weekly</option>
              <option value="monthly" ${l.period==='monthly'?'selected':''}>Monthly</option>
            </select>
          </div>
          <div class="form-group"><label>Period Date</label><input type="date" id="l-date" value="${l.period_date || ''}"></div>
        </div>
        <button type="submit" class="btn primary-btn right">Save</button>
      </form>
    </div>
  `);
  document.getElementById('lead-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      player_name: document.getElementById('l-name').value,
      kills: parseInt(document.getElementById('l-kills').value),
      points: parseInt(document.getElementById('l-points').value),
      prize: document.getElementById('l-prize').value,
      period: document.getElementById('l-period').value,
      period_date: document.getElementById('l-date').value || null
    };
    if (id) await apiFetch(`leaderboard?id=eq.${id}`, 'PATCH', payload);
    else await apiFetch('leaderboard', 'POST', [payload]);
    showToast('Saved');
    closeModal();
    loadLeaderboard();
  });
}
function deleteLeaderboard(id) {
  confirmAction('Delete entry?', async () => {
    await apiFetch(`leaderboard?id=eq.${id}`, 'DELETE');
    loadLeaderboard();
  });
}

// SETTINGS
async function loadSettings() {
  const sets = await apiFetch("site_settings?id=eq.main");
  if(sets && sets[0]) {
    const s = sets[0];
    document.getElementById('set-site-name').value = s.site_name || '';
    document.getElementById('set-copyright').value = s.copyright_text || '';
    document.getElementById('set-wa-support').value = s.whatsapp_support_link || '';
    document.getElementById('set-social-wa').value = s.social_whatsapp || '';
    document.getElementById('set-social-fb').value = s.social_facebook || '';
    document.getElementById('set-social-ig').value = s.social_instagram || '';
    document.getElementById('set-social-tg').value = s.social_telegram || '';
    document.getElementById('set-social-yt').value = s.social_youtube || '';
    document.getElementById('set-privacy').value = s.privacy_policy || '';
    document.getElementById('set-refund').value = s.refund_policy || '';
    document.getElementById('set-rules').value = s.tournament_rules || '';
    if(s.site_logo_url) document.getElementById('set-logo-preview').src = s.site_logo_url;
  }
}

document.getElementById('settings-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const file = document.getElementById('set-site-logo').files[0];
  let logoUrl = document.getElementById('set-logo-preview').src || null;
  // If the src is a local blob URL, it means a new file was chosen, so we MUST upload it!
  // Actually, 'file' check is enough.
  if (file) logoUrl = await uploadFile(file, 'site-assets');
  
  const formatUrl = (url) => {
    if (!url) return '';
    if (!url.startsWith('http://') && !url.startsWith('https://')) return `https://${url}`;
    return url;
  };

  const payload = {
    site_name: document.getElementById('set-site-name').value,
    site_logo_url: logoUrl,
    copyright_text: document.getElementById('set-copyright').value,
    whatsapp_support_link: formatUrl(document.getElementById('set-wa-support').value),
    social_whatsapp: formatUrl(document.getElementById('set-social-wa').value),
    social_facebook: formatUrl(document.getElementById('set-social-fb').value),
    social_instagram: formatUrl(document.getElementById('set-social-ig').value),
    social_telegram: formatUrl(document.getElementById('set-social-tg').value),
    social_youtube: formatUrl(document.getElementById('set-social-yt').value),
    privacy_policy: document.getElementById('set-privacy').value,
    refund_policy: document.getElementById('set-refund').value,
    tournament_rules: document.getElementById('set-rules').value
  };
  
  await apiFetch('site_settings?id=eq.main', 'PATCH', payload);
  // Remove blob after upload
  if(file) document.getElementById('set-logo-preview').src = logoUrl;
  
  showToast('Settings saved');
});

// Image Preview Handlers for inputs
document.getElementById('set-site-logo').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if(file) {
    document.getElementById('set-logo-preview').src = URL.createObjectURL(file);
    document.getElementById('set-logo-preview').style.display = 'block';
  }
});
