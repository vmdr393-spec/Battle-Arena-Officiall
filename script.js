const INSFORGE_BASE_URL = 'https://dc39aasq.ap-southeast.insforge.app';
const INSFORGE_PUBLIC_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3OC0xMjM0LTU2NzgtOTBhYi1jZGVmMTIzNDU2NzgiLCJlbWFpbCI6ImFub25AaW5zZm9yZ2UuY29tIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU2MDMyNDN9.HF_RUAkGamBdgwyb2vccqj0CROOZPiL_TM9gyc2yRzU';

let currentUser = JSON.parse(localStorage.getItem('currentUser'));
let siteSettings = {};
let allTournaments = [];
let currentTournamentObj = null;
let globalRegsCache = [];

// DOM Elements
const authModal = document.getElementById('auth-modal');
const profileModal = document.getElementById('profile-modal');
const tourRegModal = document.getElementById('tour-reg-modal');
const loadingOverlay = document.getElementById('loading-overlay');
const toastContainer = document.getElementById('toast-container');
const viewSections = document.querySelectorAll('.view-section');

// Init
document.addEventListener('DOMContentLoaded', () => {
  initNav();
  loadSiteSettings();
  loadHomeContent();
  loadTournaments();
  loadLeaderboard('daily');
  updateAuthUI();
});

// SHA-256 Polyfill / Web Crypto
async function hashPW(pass) {
  const msgUint8 = new TextEncoder().encode(pass);
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

// API Fetch Helper
async function apiFetch(endpoint, method = 'GET', body = null) {
  try {
    const headers = { 
      'Authorization': `Bearer ${INSFORGE_PUBLIC_KEY}`,
      'Content-Type': 'application/json'
    };
    if (method === 'PATCH' || method === 'POST') headers['Prefer'] = 'return=representation';

    const config = { method, headers, cache: 'no-store' };
    if (body) config.body = JSON.stringify(body);

    const res = await fetch(`${INSFORGE_BASE_URL}/api/database/records/${endpoint}`, config);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    
    if (res.status === 204) return true;
    return await res.json();
  } catch(e) {
    console.error(e);
    throw e;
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
      headers: { 'Authorization': `Bearer ${INSFORGE_PUBLIC_KEY}` },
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

// Navigation
function initNav() {
  const links = document.querySelectorAll('nav a[data-target]');
  links.forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const targetId = link.getAttribute('data-target');
      
      // Hook for My Regs
      if(targetId === 'my-regs-section') {
        if(!currentUser) {
          showToast('Please login to view your registrations', 'error');
          authModal.classList.add('active');
          switchAuth('login');
          return;
        }
        loadMyRegistrations();
      }
      
      // Update UI active states
      links.forEach(l => l.classList.remove('active'));
      document.querySelectorAll(`nav a[data-target="${targetId}"]`).forEach(l => l.classList.add('active'));
      
      // Show Section
      viewSections.forEach(s => s.classList.remove('active'));
      const sec = document.getElementById(targetId);
      if(sec) sec.classList.add('active');
      window.scrollTo(0,0);
    });
  });

  document.getElementById('nav-home').addEventListener('click', () => {
    document.querySelector('nav a[data-target="home-section"]').click();
  });
}

// Site Settings
async function loadSiteSettings() {
  try {
    const data = await apiFetch('site_settings?id=eq.main');
    if(data && data[0]) {
      siteSettings = data[0];
      
      // Apply UI text
      document.getElementById('header-title').textContent = siteSettings.site_name || 'Tournament Hub';
      if(siteSettings.site_name) document.title = `${siteSettings.site_name} - Join the Battle`;
      
      if(siteSettings.site_logo_url) {
        const logoImg = document.getElementById('header-logo');
        logoImg.src = siteSettings.site_logo_url;
        logoImg.style.display = 'block';
        logoImg.style.width = '40px';
        logoImg.style.height = '40px';
        logoImg.style.borderRadius = '50%';
        logoImg.style.objectFit = 'cover';
      }
      
      const formatText = (txt) => txt ? txt.replace(/\n/g, '<br>') : 'Not defined.';
      document.getElementById('rules-text').innerHTML = formatText(siteSettings.tournament_rules);
      document.getElementById('privacy-text').innerHTML = formatText(siteSettings.privacy_policy);
      document.getElementById('refund-text').innerHTML = formatText(siteSettings.refund_policy);
      
      document.getElementById('footer-copy').textContent = siteSettings.copyright_text || '© 2026 Tournament Hub. All rights reserved.';
      
      // Socials
      let sHtml = '';
      if(siteSettings.social_whatsapp) sHtml += `<a href="${siteSettings.social_whatsapp}" class="social-icon wa" target="_blank" style="margin:0 15px; font-size:24px; color:#25D366; text-decoration:none;"><i class="fab fa-whatsapp"></i><span style="font-size:14px; margin-left:5px; vertical-align:middle;">WhatsApp</span></a>`;
      if(siteSettings.social_facebook) sHtml += `<a href="${siteSettings.social_facebook}" class="social-icon fb" target="_blank" style="margin:0 15px; font-size:24px; color:#1877F2; text-decoration:none;"><i class="fab fa-facebook"></i><span style="font-size:14px; margin-left:5px; vertical-align:middle;">Facebook</span></a>`;
      if(siteSettings.social_instagram) sHtml += `<a href="${siteSettings.social_instagram}" class="social-icon ig" target="_blank" style="margin:0 15px; font-size:24px; color:#E4405F; text-decoration:none;"><i class="fab fa-instagram"></i><span style="font-size:14px; margin-left:5px; vertical-align:middle;">Instagram</span></a>`;
      if(siteSettings.social_telegram) sHtml += `<a href="${siteSettings.social_telegram}" class="social-icon tg" target="_blank" style="margin:0 15px; font-size:24px; color:#0088cc; text-decoration:none;"><i class="fab fa-telegram"></i><span style="font-size:14px; margin-left:5px; vertical-align:middle;">Telegram</span></a>`;
      if(siteSettings.social_youtube) sHtml += `<a href="${siteSettings.social_youtube}" class="social-icon yt" target="_blank" style="margin:0 15px; font-size:24px; color:#FF0000; text-decoration:none;"><i class="fab fa-youtube"></i><span style="font-size:14px; margin-left:5px; vertical-align:middle;">YouTube</span></a>`;
      
      document.getElementById('social-links').innerHTML = sHtml;;
      document.getElementById('footer-socials').innerHTML = sHtml;
      
      // WhatsApp support link update
      const supportLink = document.getElementById('forgot-link');
      supportLink.href = siteSettings.whatsapp_support_link || '#';
      if(currentUser && siteSettings.whatsapp_support_link) {
        supportLink.href = `${siteSettings.whatsapp_support_link}?text=Hi I forgot my password. Name: ${currentUser.name}, Gmail: ${currentUser.gmail}`;
      }
    }
  } catch(e) { }
}

// Home Content
async function loadHomeContent() {
  // Use siteSettings for hero section
  if (siteSettings) {
    const heroTitle = document.getElementById('home-hero-title');
    const heroLogo = document.getElementById('home-hero-logo');
    const heroInit = document.getElementById('home-hero-initial');
    
    if (siteSettings.site_name) {
      heroTitle.textContent = siteSettings.site_name;
      heroInit.textContent = siteSettings.site_name.charAt(0).toUpperCase();
    }
    if (siteSettings.site_logo_url) {
      heroLogo.src = siteSettings.site_logo_url;
      heroLogo.style.display = 'block';
      heroInit.style.display = 'none';
      
      const logoWrap = document.getElementById('home-logo-wrap');
      logoWrap.style.background = 'transparent';
      logoWrap.style.border = 'none';
      logoWrap.style.boxShadow = 'none';
      heroLogo.style.width = '120px';
      heroLogo.style.height = '120px';
      heroLogo.style.borderRadius = '50%';
      heroLogo.style.objectFit = 'cover';
      heroLogo.style.border = '4px solid var(--accent)';
      heroLogo.style.boxShadow = '0 0 30px rgba(245, 166, 35, 0.4)';
    }
  }

  // Fetch from home_content table
  try {
    const data = await apiFetch('home_content?is_active=eq.true&order=display_order.asc');
    const videosGrid = document.getElementById('home-videos-grid');
    const proofsGrid = document.getElementById('home-proofs-grid');
    
    videosGrid.innerHTML = '';
    proofsGrid.innerHTML = '';
    
    let hasVideos = false;
    let hasProofs = false;

    data.forEach(item => {
      if (item.type === 'video') {
        hasVideos = true;
        videosGrid.innerHTML += `
          <div class="video-card">
            <div class="video-wrapper">
              <iframe src="${convertYTUrl(item.url)}" allowfullscreen></iframe>
            </div>
            <div class="video-info">
              <h3>${item.title}</h3>
              ${item.description ? `<p>${item.description}</p>` : ''}
            </div>
          </div>
        `;
      } else if (item.type === 'proof') {
        hasProofs = true;
        proofsGrid.innerHTML += `
          <div class="proof-card" onclick="openLightbox('${item.url}', '${item.title.replace(/'/g, "\\'")}')">
            <img src="${item.url}" alt="${item.title}" class="proof-img" loading="lazy">
            <div class="proof-overlay"><i class="fas fa-search-plus"></i></div>
            <div class="proof-info">
              <h4>${item.title}</h4>
              ${item.description ? `<p>${item.description}</p>` : ''}
            </div>
          </div>
        `;
      }
    });
    
    if (!hasVideos) videosGrid.innerHTML = '<p class="text-center full-width text-sm">No videos available at the moment.</p>';
    if (!hasProofs) proofsGrid.innerHTML = '<p class="text-center full-width text-sm">No proofs available at the moment.</p>';
    
  } catch(e) {
    console.error('Failed to load home content');
  }
}

function convertYTUrl(url) {
  let videoId = '';
  if (url.includes('youtu.be/')) videoId = url.split('youtu.be/')[1].split(/[?#]/)[0];
  else if (url.includes('youtube.com/shorts/')) videoId = url.split('shorts/')[1].split(/[?#]/)[0];
  else if (url.includes('v=')) videoId = new URLSearchParams(url.split('?')[1]).get('v');
  return videoId ? `https://www.youtube.com/embed/${videoId}` : url;
}

// Lightbox
function openLightbox(imgSrc, captionText) {
  const lb = document.getElementById('lightbox');
  document.getElementById('lightbox-img').src = imgSrc;
  document.getElementById('lightbox-caption').textContent = captionText || '';
  lb.classList.add('active');
}
function closeLightbox() {
  document.getElementById('lightbox').classList.remove('active');
}

// Global UI
function showLoader() { loadingOverlay.classList.add('active'); }
function hideLoader() { loadingOverlay.classList.remove('active'); }
function showToast(msg, type = 'success') {
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = msg;
  toastContainer.appendChild(toast);
  setTimeout(() => toast.remove(), 3000);
}

// Authentication
function updateAuthUI() {
  const authBtn = document.getElementById('nav-auth-btn');
  const profileDiv = document.getElementById('nav-profile');
  const btmProfileBtn = document.getElementById('bottom-profile-btn');
  
  if (currentUser) {
    authBtn.style.display = 'none';
    profileDiv.style.display = 'flex';
    document.getElementById('nav-username').textContent = currentUser.name;
  } else {
    authBtn.style.display = 'inline-block';
    profileDiv.style.display = 'none';
  }
}

document.getElementById('nav-auth-btn').addEventListener('click', () => {
  authModal.classList.add('active');
  switchAuth('login');
});

document.getElementById('nav-profile-btn').addEventListener('click', openProfile);
document.getElementById('bottom-profile-btn').addEventListener('click', (e) => {
  e.preventDefault();
  if(currentUser) openProfile();
  else {
    authModal.classList.add('active');
    switchAuth('login');
  }
});

function closeAuth() { authModal.classList.remove('active'); }
function switchAuth(view) {
  document.getElementById('login-view').style.display = view === 'login' ? 'block' : 'none';
  document.getElementById('register-view').style.display = view === 'register' ? 'block' : 'none';
}

// Login
document.getElementById('user-login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const em = document.getElementById('login-email').value;
  const pw = await hashPW(document.getElementById('login-pass').value);
  showLoader();
  try {
    const data = await apiFetch(`users?gmail=eq.${em}`);
    hideLoader();
    if (data.length > 0 && data[0].password_hash === pw) {
      currentUser = data[0];
      localStorage.setItem('currentUser', JSON.stringify(currentUser));
      updateAuthUI();
      closeAuth();
      showToast('Logged in successfully');
      loadSiteSettings(); // Update support link with user data
    } else {
      showToast('Invalid Email or Password', 'error');
    }
  } catch(e) { hideLoader(); showToast('Error logging in', 'error'); }
});

// Register
document.getElementById('user-register-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const pw = await hashPW(document.getElementById('reg-pass').value);
  const upiFile = document.getElementById('reg-upi-file').files[0];
  
  let upiUrl = null;
  if (upiFile) upiUrl = await uploadFile(upiFile, 'upi-qr');
  
  const payload = {
    name: document.getElementById('reg-name').value,
    in_game_name: document.getElementById('reg-ign').value,
    uid: document.getElementById('reg-uid').value,
    gmail: document.getElementById('reg-email').value,
    whatsapp_number: document.getElementById('reg-whatsapp').value,
    password_hash: pw,
    address: document.getElementById('reg-addr').value,
    upi_phone_number: document.getElementById('reg-upi').value,
    upi_qr_screenshot_url: upiUrl
  };
  
  try {
    showLoader();
    await apiFetch('users', 'POST', [payload]);
    hideLoader();
    showToast('Registration successful! Please login.');
    switchAuth('login');
  } catch(e) { hideLoader(); showToast('Email or UID might already exist.', 'error'); }
});

// Profile Management
function openProfile() {
  profileModal.classList.add('active');
  
  // Prefill details
  document.getElementById('p-name').value = currentUser.name;
  document.getElementById('p-ign').value = currentUser.in_game_name;
  document.getElementById('p-uid').value = currentUser.uid;
  document.getElementById('p-whatsapp').value = currentUser.whatsapp_number;
  document.getElementById('p-addr').value = currentUser.address || '';
  document.getElementById('p-upi').value = currentUser.upi_phone_number || '';
  document.getElementById('p-email').value = currentUser.gmail;
}

function closeProfile() { profileModal.classList.remove('active'); }

document.getElementById('profile-edit-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  
  const upiFile = document.getElementById('p-upi-file').files[0];
  let upiUrl = currentUser.upi_qr_screenshot_url;
  if(upiFile) upiUrl = await uploadFile(upiFile, 'upi-qr');
  
  const payload = {
    name: document.getElementById('p-name').value,
    in_game_name: document.getElementById('p-ign').value,
    uid: document.getElementById('p-uid').value,
    whatsapp_number: document.getElementById('p-whatsapp').value,
    address: document.getElementById('p-addr').value,
    upi_phone_number: document.getElementById('p-upi').value,
    upi_qr_screenshot_url: upiUrl
  };
  
  showLoader();
  try {
    const res = await apiFetch(`users?id=eq.${currentUser.id}`, 'PATCH', payload);
    hideLoader();
    if(res && res[0]) {
      currentUser = res[0];
      localStorage.setItem('currentUser', JSON.stringify(currentUser));
      showToast('Profile updated');
      updateAuthUI();
    }
  } catch(e) { hideLoader(); showToast('Update failed', 'error'); }
});

function userLogout() {
  localStorage.removeItem('currentUser');
  currentUser = null;
  closeProfile();
  updateAuthUI();
  document.querySelector('nav a[data-target="home-section"]').click();
}

async function loadMyRegistrations() {
  const container = document.getElementById('my-regs-list');
  container.innerHTML = '<p class="text-center">Loading...</p>';
  try {
    const data = await apiFetch(`tournament_registrations?user_id=eq.${currentUser.id}&select=*,tournaments(title,date,time,mode,map,room_id,room_password)`);
    if(data.length === 0) {
      container.innerHTML = `
        <div class="text-center" style="padding: 40px 20px; background: #162230; border-radius: 8px; border: 1px solid #2a3b4c; margin-top: 20px;">
          <h3 style="color: #f5a623; margin-bottom: 10px;">No Tournaments Registered</h3>
          <p style="color: #7a8fa6; margin-bottom: 20px;">Pehle kisi tournament me register karein! Aapke Room ID aur details tabhi yahan dikhenge jab aap register kar lenge.</p>
          <button class="btn outline-btn" onclick="document.querySelector('nav a[data-target=\\'tournaments-section\\']').click()">Find a Tournament</button>
        </div>
      `;
      return;
    }
    let html = '';
    data.forEach(r => {
      const t = r.tournaments;
      const bColor = r.payment_confirmed ? 'badge-success' : 'badge-warning';
      const bText = r.payment_confirmed ? 'Confirmed' : 'Pending';
      
      let roomHtml = '<div class="room-box">Room details will be visible after payment confirmation.</div>';
      if(r.payment_confirmed && t.room_id) {
        roomHtml = `<div class="room-box"><strong>Room ID:</strong> ${t.room_id} <br><strong>Password:</strong> ${t.room_password}</div>`;
      }
      
      html += `
        <div class="reg-card">
          <h3>${t?.title || 'Unknown'} <span class="badge ${bColor} right" style="color:white">${bText}</span></h3>
          <p class="text-sm mt-1">Date: ${t?.date} | Time: ${t?.time} | Mode: ${r.mode}</p>
          ${roomHtml}
          ${r.payment_confirmed ? `<button class="btn outline-btn mt-1 text-sm" onclick='downloadReceipt(${JSON.stringify(r)})'>Download Receipt</button>` : ''}
        </div>
      `;
    });
    container.innerHTML = html;
  } catch(e) { container.innerHTML = '<p class="text-center error">Failed to load</p>'; }
}

function downloadReceipt(r) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  const t = r.tournaments;
  const siteName = siteSettings.site_name || 'Tournament Hub';
  
  // Outer Border for billing look
  doc.setLineWidth(0.5);
  doc.setDrawColor(42, 59, 76);
  doc.rect(10, 10, 190, 270); 
  
  // Header Background
  doc.setFillColor(31, 45, 61); // Dark theme header
  doc.rect(10, 10, 190, 35, 'F');
  
  // Header Text
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(22);
  doc.setFont('helvetica', 'bold');
  doc.text(siteName, 20, 26);
  
  doc.setFontSize(14);
  doc.text('OFFICIAL RECEIPT', 20, 36);
  
  // Receipt ID & Date
  const receiptId = 'RCPT-' + r.id.substring(0, 8).toUpperCase();
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Receipt ID: ${receiptId}`, 130, 26);
  doc.text(`Date: ${new Date(r.payment_confirmed_at || r.created_at).toLocaleDateString()}`, 130, 36);
  
  // Reset text color to black for body
  doc.setTextColor(0, 0, 0);
  
  // Billing details
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('Billed To:', 20, 60);
  
  doc.setFont('helvetica', 'normal');
  doc.text(`Player: ${currentUser.name} (${currentUser.in_game_name})`, 20, 68);
  doc.text(`UID: ${currentUser.uid}`, 20, 75);
  if(currentUser.gmail) doc.text(`Email: ${currentUser.gmail}`, 20, 82);
  if(currentUser.whatsapp_number) doc.text(`WhatsApp: ${currentUser.whatsapp_number}`, 20, 89);
  
  // Registration Title
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Tournament Details', 20, 105);
  
  // Line separator
  doc.setLineWidth(0.2);
  doc.line(20, 108, 190, 108);
  
  // Detail Box Background
  doc.setFillColor(245, 247, 250);
  doc.rect(20, 115, 170, 35, 'F');
  
  // Tournament Details inside box
  doc.setFontSize(11);
  doc.setFont('helvetica', 'normal');
  doc.text(`Tournament:  ${t.title}`, 25, 125);
  doc.text(`Date & Time: ${t.date} | ${t.time}`, 25, 135);
  doc.text(`Mode & Map:  ${r.mode.toUpperCase()} / ${t.map || '-'}`, 25, 145);
  
  // Team details if squad/duo
  let startY = 165;
  if (r.team_data && r.team_data.length > 1) {
    doc.setFont('helvetica', 'bold');
    doc.text('Registered Team :', 20, startY);
    doc.setFont('helvetica', 'normal');
    let teamString = r.team_data.map(p => `${p.name} (${p.in_game_name})`).join(', ');
    const splitTitle = doc.splitTextToSize(teamString, 170);
    doc.text(splitTitle, 20, startY + 8);
    startY += 10 + (splitTitle.length * 6);
  } else {
    startY += 10;
  }
  
  // Payment Calculation Table Header
  startY += 10;
  doc.setFillColor(31, 45, 61);
  doc.rect(20, startY, 170, 10, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.text('Description', 25, startY + 7);
  doc.text('Amount (INR)', 150, startY + 7);
  
  // Payment rows
  startY += 10;
  doc.setTextColor(0, 0, 0);
  doc.setFont('helvetica', 'normal');
  doc.rect(20, startY, 170, 15);
  doc.text('Tournament Entry Fee', 25, startY + 10);
  doc.text(`Rs. ${r.amount_paid || 0}`, 150, startY + 10);
  
  // Total Row
  startY += 15;
  doc.rect(20, startY, 170, 12);
  doc.setFont('helvetica', 'bold');
  doc.text('TOTAL PAID:', 110, startY + 8);
  doc.setTextColor(40, 167, 69); // Greenish color for total
  doc.text(`Rs. ${r.amount_paid || 0}`, 150, startY + 8);
  doc.setTextColor(0, 0, 0);
  
  // Footer
  doc.setFontSize(10);
  doc.setFont('helvetica', 'italic');
  doc.text('This is a computer generated receipt. No signature is required.', 105, 260, null, null, 'center');
  doc.text('Thank you for participating!', 105, 268, null, null, 'center');
  
  doc.save(`Invoice_${t.title}_${receiptId}.pdf`);
}

// Tournaments
async function loadTournaments() {
  try {
    if (currentUser) {
      globalRegsCache = await apiFetch(`tournament_registrations?user_id=eq.${currentUser.id}&select=tournament_id,payment_confirmed`);
    } else {
      globalRegsCache = [];
    }
    allTournaments = await apiFetch('tournaments?order=date.asc');
    renderTournaments(allTournaments);
  } catch(e) {
    console.error("Error loading tournaments in User Site:", e);
  }
}

function renderTournaments(tournaments) {
  const heroContainer = document.getElementById('hero-tournament');
  const gridContainer = document.getElementById('tour-grid');
  
  heroContainer.innerHTML = '';
  gridContainer.innerHTML = '';
  
  if (tournaments.length === 0) {
    gridContainer.innerHTML = '<p class="text-center full-width">No tournaments found.</p>';
    return;
  }
  
  // --- Helpers ---
  const formatDate = (dateStr) => {
    if (!dateStr) return 'TBA';
    const d = new Date(dateStr + 'T00:00:00');
    const months = ['January','February','March','April','May','June','July','August','September','October','November','December'];
    return `${String(d.getDate()).padStart(2,'0')}-${months[d.getMonth()]}-${d.getFullYear()}`;
  };
  
  const formatTime = (timeStr) => {
    if (!timeStr) return 'TBA';
    const [hStr, mStr] = timeStr.split(':');
    let h = parseInt(hStr);
    const m = mStr || '00';
    const ampm = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return `${h}:${m} ${ampm}`;
  };

  const getBtnHtml = (t, isHero) => {
    const defaultBtnCls = isHero ? 'btn primary-btn large-btn' : 'btn outline-btn full-width mt-auto';
    const activeText = isHero ? 'Register Now' : 'Register';
    
    // Registration closed by admin
    if (t.registration_open === false) {
      return `<button class="${defaultBtnCls.replace('outline-btn','primary-btn')}" style="background-color:#6c757d; cursor:not-allowed; border:none;" disabled>Registration Closed</button>`;
    }
    
    if (!currentUser) return `<button class="${defaultBtnCls}" onclick="openTourReg('${t.id}')">${activeText}</button>`;
    
    const myReg = globalRegsCache.find(r => r.tournament_id === t.id);
    if (myReg) {
      if (myReg.payment_confirmed) {
        return `<button class="${defaultBtnCls.replace('outline-btn', 'primary-btn')}" style="opacity:0.7; cursor:not-allowed;" disabled>Register Done</button>`;
      } else {
        return `<button class="${defaultBtnCls.replace('outline-btn', 'primary-btn')}" style="background-color:#6c757d; color:white; border:none; cursor:not-allowed;" disabled>Payment in Progress</button>`;
      }
    }
    return `<button class="${defaultBtnCls}" onclick="openTourReg('${t.id}')">${activeText}</button>`;
  };
  
  // First item becomes hero
  const heroT = tournaments[0];
  heroContainer.innerHTML = `
    <div class="hero-t-card">
      ${heroT.banner_url ? `<img src="${heroT.banner_url}" class="t-banner">` : `<div class="t-banner" style="background:#1f2d3d;"></div>`}
      <div class="hero-t-body">
        <h2>${heroT.title} <span class="badge ${heroT.status}">${heroT.status}</span></h2>
        <div class="t-meta-row">
          <span class="t-meta-item">🎮 ${heroT.mode}</span>
          <span class="t-meta-item">🗺️ ${heroT.map || 'TBA'}</span>
          <span class="t-meta-item">📅 ${formatDate(heroT.date)} | ${formatTime(heroT.time)}</span>
          <span class="t-meta-item">💸 Entry: ₹${heroT.entry_fee}</span>
          <span class="t-meta-item">🏆 Pool: ${heroT.prize_pool || 'TBA'}</span>
        </div>
        <div style="display:flex; gap:10px; flex-wrap:wrap; margin-top:12px;">
          ${getBtnHtml(heroT, true)}
          ${heroT.rules ? `<button class="btn outline-btn large-btn" onclick="showRulesModal('${heroT.id}')">📋 Rules</button>` : ''}
        </div>
      </div>
    </div>
  `;
  
  // Others
  const others = tournaments.slice(1);
  others.forEach(t => {
    gridContainer.innerHTML += `
      <div class="t-card">
        ${t.banner_url ? `<img src="${t.banner_url}" class="t-banner">` : `<div class="t-banner" style="background:#1f2d3d;"></div>`}
        <div class="t-card-body">
          <h3>${t.title}</h3>
          <p class="text-sm mb-1">${formatDate(t.date)} | ${formatTime(t.time)}</p>
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
            <span class="badge" style="background:#1f2d3d;">${t.mode}</span>
            <span class="badge ${t.status}">${t.status}</span>
          </div>
          ${t.rules ? `<button class="btn outline-btn full-width" style="margin-bottom:8px;" onclick="showRulesModal('${t.id}')">📋 Rules</button>` : ''}
          ${getBtnHtml(t, false)}
        </div>
      </div>
    `;
  });
}

function showRulesModal(tournamentId) {
  const t = allTournaments.find(x => x.id === tournamentId);
  if (!t || !t.rules) return;
  document.getElementById('rules-modal-body').textContent = t.rules;
  document.getElementById('rules-modal').classList.add('active');
}

// Tournament Filters
const tFilters = { status: '', mode: '', search: '' };

function applyTFilters() {
  let filtered = allTournaments;
  if(tFilters.status) filtered = filtered.filter(t => t.status === tFilters.status);
  if(tFilters.mode) filtered = filtered.filter(t => t.mode === tFilters.mode);
  if(tFilters.search) filtered = filtered.filter(t => t.title.toLowerCase().includes(tFilters.search));
  renderTournaments(filtered);
}

document.querySelectorAll('.filter-bar .pill').forEach(pill => {
  pill.addEventListener('click', (e) => {
    const parent = pill.parentElement;
    parent.querySelectorAll('.pill').forEach(p => p.classList.remove('active'));
    pill.classList.add('active');
    
    const prop = pill.getAttribute('data-filter');
    tFilters[prop] = pill.getAttribute('data-val');
    applyTFilters();
  });
});
document.getElementById('tour-search').addEventListener('input', (e) => {
  tFilters.search = e.target.value.toLowerCase();
  applyTFilters();
});

// Registration Flow
function openTourReg(tourId) {
  if(!currentUser) {
    showToast('Please login or register to participate', 'error');
    authModal.classList.add('active');
    switchAuth('login');
    return;
  }
  
  currentTournamentObj = allTournaments.find(x => x.id === tourId);
  const t = currentTournamentObj;
  
  if(t.status === 'completed') { showToast('Tournament completed', 'error'); return; }
  
  document.getElementById('tour-reg-title').textContent = `Register: ${t.title}`;
  document.getElementById('tour-reg-fee').textContent = t.entry_fee;
  
  const qrImg = document.getElementById('tour-reg-qr');
  const upiNoP = document.getElementById('tour-reg-upi-no');
  
  // Reset payment visibility
  qrImg.style.display = 'none';
  upiNoP.style.display = 'none';
  
  if(t.entry_fee > 0) {
    if(t.admin_upi_qr_url) {
      qrImg.src = t.admin_upi_qr_url;
      qrImg.style.display = 'block';
    }
    if(t.admin_upi_number) {
      upiNoP.innerHTML = `UPI No: <strong style="color:var(--accent);">${t.admin_upi_number}</strong>`;
      upiNoP.style.display = 'inline-block';
    }
  }
  
  document.getElementById('tr-tour-id').value = tourId;
  document.getElementById('tr-mode').value = t.mode;
  
  generateTeamInputs(t.mode);
  tourRegModal.classList.add('active');
}
function closeTourReg() { tourRegModal.classList.remove('active'); }

function generateTeamInputs(mode) {
  const cont = document.getElementById('team-inputs-container');
  cont.innerHTML = '';
  
  let html = `<h4>Player 1 (You)</h4>
    <div class="form-grid-2 mb-2">
      <input type="text" value="${currentUser.name}" readonly>
      <input type="text" value="${currentUser.uid}" readonly>
    </div>`;
    
  if(mode === 'duo' || mode === 'squad') {
    const count = mode === 'duo' ? 1 : 3;
    for(let i=1; i<=count; i++) {
        html += `<h4>Player ${i+1}</h4>
        <div class="form-grid-2 mb-1">
          <input type="text" id="p${i}_name" placeholder="Name" required>
          <input type="text" id="p${i}_ign" placeholder="In-Game Name" required>
          <input type="text" id="p${i}_uid" placeholder="UID" required>
          <input type="text" id="p${i}_wa" placeholder="WhatsApp (Optional)">
        </div>`;
    }
  }
  cont.innerHTML = html;
}

document.getElementById('tour-reg-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  
  const mode = document.getElementById('tr-mode').value;
  let teamData = [{
    name: currentUser.name,
    in_game_name: currentUser.in_game_name,
    uid: currentUser.uid,
    whatsapp: currentUser.whatsapp_number,
    gmail: currentUser.gmail
  }];
  
  if (mode === 'duo' || mode === 'squad') {
    const count = mode === 'duo' ? 1 : 3;
    for(let i=1; i<=count; i++) {
      teamData.push({
        name: document.getElementById(`p${i}_name`).value,
        in_game_name: document.getElementById(`p${i}_ign`).value,
        uid: document.getElementById(`p${i}_uid`).value,
        whatsapp: document.getElementById(`p${i}_wa`).value
      });
    }
  }
  
  const file = document.getElementById('tr-payment-file').files[0];
  let ssUrl = null;
  if(file) ssUrl = await uploadFile(file, 'payment-screenshots');
  
  const payload = {
    tournament_id: document.getElementById('tr-tour-id').value,
    user_id: currentUser.id,
    mode: mode,
    payment_screenshot_url: ssUrl,
    amount_paid: currentTournamentObj.entry_fee,
    team_data: teamData
  };
  
  try {
    showLoader();
    await apiFetch('tournament_registrations', 'POST', [payload]);
    hideLoader();
    showToast('Registration submitted! Please wait for admin approval.');
    closeTourReg();
    loadTournaments(); // Refresh the tournament list & buttons
  } catch(e) {
    hideLoader(); showToast('Error submitting registration', 'error');
  }
});

// Leaderboard
async function loadLeaderboard(period) {
  const tbody = document.getElementById('lb-body');
  tbody.innerHTML = '<tr><td colspan="5">Loading...</td></tr>';
  try {
    const data = await apiFetch(`leaderboard?period=eq.${period}&order=points.desc`);
    if(data.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5">No records yet.</td></tr>';
      return;
    }
    
    let html = '';
    data.forEach((l, index) => {
      const rank = index + 1;
      let rankClass = `rank-${rank}`;
      if(rank > 3) rankClass = '';
      
      html += `<tr>
        <td class="${rankClass}">#${rank}</td>
        <td>${l.player_name}</td>
        <td>${l.kills}</td>
        <td>${l.points}</td>
        <td>${l.prize || '-'}</td>
      </tr>`;
    });
    tbody.innerHTML = html;
  } catch(e) {}
}

document.querySelectorAll('[data-lb-period]').forEach(btn => {
  btn.addEventListener('click', (e) => {
    document.querySelectorAll('[data-lb-period]').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    loadLeaderboard(btn.getAttribute('data-lb-period'));
  });
});
