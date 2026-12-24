// ============================================================================
// Customer Storefront SPA - NXB Kim Đồng Visual Edition (8 Screens + Wishlist + QuickView)
// ============================================================================
const state = {
  user: null,
  categories: [],
  cart: { items: [], subtotal: 0 },
  wishlist: JSON.parse(localStorage.getItem('kd_wishlist') || '[]'),
  recentIds: JSON.parse(localStorage.getItem('kd_recent') || '[]'),
  view: 'home',
  bookId: null,
  homeTab: 'all',
  heroIdx: 0,
  heroTimer: null,
  filters: { q: '', category: '', age: '', sort: 'newest', page: 1, minPrice: '', maxPrice: '' },
  appliedPromo: null,
};

function fmtVnd(n) { return Number(n || 0).toLocaleString('vi-VN') + 'đ'; }
function escHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function showToast(msg, type = 'ok') {
  const wrap = document.getElementById('toastContainer');
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.textContent = msg;
  wrap.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

async function api(url, opts = {}) {
  const cfg = { credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, ...opts };
  if (cfg.body && typeof cfg.body !== 'string') cfg.body = JSON.stringify(cfg.body);
  const res = await fetch(url, cfg);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Lỗi HTTP ${res.status}`);
  return data;
}

// ---- WISHLIST & RECENTLY VIEWED ----
function toggleWishlist(bookId, btnEl) {
  const idx = state.wishlist.indexOf(bookId);
  if (idx >= 0) {
    state.wishlist.splice(idx, 1);
    showToast('Đã bỏ khỏi danh sách yêu thích.', 'info');
  } else {
    state.wishlist.push(bookId);
    showToast('Đã thêm vào sách yêu thích ♥', 'ok');
  }
  localStorage.setItem('kd_wishlist', JSON.stringify(state.wishlist));
  updateBadges();
  if (btnEl) btnEl.classList.toggle('wished', state.wishlist.includes(bookId));
  if (state.view === 'wishlist') renderWishlist();
}

function recordRecentBook(bookId) {
  state.recentIds = [bookId, ...state.recentIds.filter((id) => id !== bookId)].slice(0, 4);
  localStorage.setItem('kd_recent', JSON.stringify(state.recentIds));
}

function updateBadges() {
  const qty = state.cart.items.reduce((s, it) => s + it.SoLuong, 0);
  document.getElementById('cartBadge').textContent = qty;
  document.getElementById('wishBadge').textContent = state.wishlist.length;
}

// ---- HEADER, MEGA-MENU & LIVE SEARCH SUGGESTIONS ----
function renderHeaderAuth() {
  const slot = document.getElementById('authHeaderSlot');
  if (!state.user) {
    slot.innerHTML = `
      <button class="btn btn-ghost btn-sm" onclick="navigate('login')">↪ Đăng nhập</button>
      <button class="btn btn-primary btn-sm" onclick="navigate('register')">Đăng ký</button>
    `;
  } else {
    const isStaff = ['ADMIN', 'EDITOR', 'STAFF'].includes(state.user.VaiTro);
    slot.innerHTML = `
      ${isStaff ? `<a class="btn btn-outline btn-sm" href="/admin">⚙ Quản trị</a>` : ''}
      <button class="btn btn-ghost btn-sm" onclick="navigate('account')">👤 ${escHtml(state.user.HoTen.split('(')[0].trim())}</button>
      <button class="btn btn-outline btn-sm" onclick="logout()">Thoát</button>
    `;
  }
  updateBadges();
}

function renderMegaCategories() {
  const host = document.getElementById('megaCatList');
  if (!host) return;
  host.innerHTML = state.categories.map((c) => `
    <a href="#cat-${c.MaDanhMuc}" onclick="filterByCategory(${c.MaDanhMuc}); closeMegaMenu(); return false;">
      <span>${c.MaDanhMucCha ? '↳ ' : ''}${escHtml(c.TenDanhMuc)}</span>
      <small style="color:#94A3B8;">(${c.SoLuongSach})</small>
    </a>
  `).join('');
}

function toggleMegaMenu() {
  document.getElementById('megaTrigger')?.classList.toggle('open');
}
function closeMegaMenu() {
  document.getElementById('megaTrigger')?.classList.remove('open');
}

async function refreshAuthAndCart() {
  try {
    const { user } = await api('/api/auth/me');
    state.user = user;
  } catch { state.user = null; }
  if (state.user) {
    try { state.cart = await api('/api/cart'); } catch { state.cart = { items: [], subtotal: 0 }; }
  } else {
    state.cart = { items: [], subtotal: 0 };
  }
  renderHeaderAuth();
}

async function logout() {
  await api('/api/auth/logout', { method: 'POST' });
  state.user = null;
  state.cart = { items: [], subtotal: 0 };
  state.appliedPromo = null;
  renderHeaderAuth();
  showToast('Đã đăng xuất khỏi hệ thống.', 'info');
  navigate('home');
}

// ---- QUICK VIEW MODAL ----
async function openQuickView(bookId) {
  try {
    const { book: b } = await api(`/api/books/${bookId}`);
    const oos = b.TonKho <= 0;
    document.getElementById('quickViewBody').innerHTML = `
      <div class="qv-grid">
        <div style="display:flex;justify-content:center;">${renderBook3D(b, false)}</div>
        <div>
          <span style="font-size:12px;font-weight:800;color:var(--red);">${escHtml(b.TenDanhMuc)} • Tuổi ${escHtml(b.NhomDoTuoi)}</span>
          <h3 style="margin:6px 0 8px;font-size:21px;">${escHtml(b.TenSach)}</h3>
          <div style="font-size:13.5px;color:#64748B;margin-bottom:10px;">Tác giả: <strong>${escHtml(b.TacGia)}</strong> | Mã: <code>${escHtml(b.MaSKU)}</code></div>
          <div style="display:flex;align-items:baseline;gap:10px;margin-bottom:12px;">
            <strong style="font-size:24px;color:var(--red);">${fmtVnd(b.GiaUuDai)}</strong>
            ${b.GiaBia > b.GiaUuDai ? `<span class="price-old">${fmtVnd(b.GiaBia)}</span>` : ''}
            <span class="stock-pill ${oos ? 'stock-out' : 'stock-in'}">${oos ? 'Tạm hết hàng' : `Còn ${b.TonKho} cuốn`}</span>
          </div>
          <p style="font-size:14px;color:#334155;margin:0 0 16px;">${escHtml(b.MoTa)}</p>
          <div style="display:flex;gap:10px;flex-wrap:wrap;">
            <button class="btn btn-primary" ${oos ? 'disabled' : ''} onclick="addToCart(${b.MaSach}, 1); closeQuickView();">🛒 Thêm vào giỏ</button>
            <button class="btn btn-outline" onclick="closeQuickView(); openBook(${b.MaSach});">Xem trang chi tiết →</button>
          </div>
        </div>
      </div>
    `;
    document.getElementById('quickViewBackdrop').classList.remove('hidden');
  } catch (err) {
    showToast(err.message, 'err');
  }
}
function closeQuickView() {
  document.getElementById('quickViewBackdrop').classList.add('hidden');
}

// ---- BOOK CARD COMPONENT (3D ARTWORK + WISHLIST + QUICK VIEW) ----
function bookCardHtml(b, rankNum = null) {
  const disc = b.GiaBia > b.GiaUuDai ? Math.round(((b.GiaBia - b.GiaUuDai) / b.GiaBia) * 100) : 0;
  const oos = b.TonKho <= 0;
  const wished = state.wishlist.includes(b.MaSach);
  return `
    <article class="book-card">
      <div class="book-cover-stage" onclick="openBook(${b.MaSach})">
        ${disc > 0 ? `<span class="badge-disc-circle">-${disc}%</span>` : ''}
        ${oos ? `<span class="badge-oos">Tạm hết hàng</span>` : (rankNum ? `<span class="badge-rank">TOP #${rankNum}</span>` : '')}
        ${renderBook3D(b, false)}
        <div class="card-hover-tools" onclick="event.stopPropagation()">
          <button type="button" class="tool-icon-btn ${wished ? 'wished' : ''}" title="Yêu thích" onclick="toggleWishlist(${b.MaSach}, this)">♥</button>
          <button type="button" class="tool-icon-btn" title="Xem nhanh" onclick="openQuickView(${b.MaSach})">👁</button>
        </div>
      </div>
      <div class="book-body">
        <div class="book-meta">
          <span>${escHtml(b.TenDanhMuc || b.TuSach)}</span>
          <span>Tuổi ${escHtml(b.NhomDoTuoi)}</span>
        </div>
        <h3 class="book-title" onclick="openBook(${b.MaSach})">${escHtml(b.TenSach)}</h3>
        <div class="book-author">
          <span>${escHtml(b.TacGia)}</span>
          <span>★ ${b.DiemDanhGia || '5.0'} (${b.DaBan || 0})</span>
        </div>
        <div class="book-price-row">
          <span class="price-now">${fmtVnd(b.GiaUuDai)}</span>
          ${b.GiaBia > b.GiaUuDai ? `<span class="price-old">${fmtVnd(b.GiaBia)}</span>` : ''}
        </div>
        <div class="book-card-actions">
          <button class="btn btn-outline" onclick="openBook(${b.MaSach})">Chi tiết</button>
          <button class="btn btn-primary" ${oos ? 'disabled' : ''} onclick="addToCart(${b.MaSach}, 1)">
            ${oos ? 'Hết hàng' : '+ Giỏ hàng'}
          </button>
        </div>
      </div>
    </article>
  `;
}

async function addToCart(maSach, qty = 1, goCart = false) {
  if (!state.user) {
    showToast('Vui lòng đăng nhập để thêm sách vào giỏ hàng.', 'info');
    return navigate('login');
  }
  try {
    const res = await api('/api/cart/items', { method: 'POST', body: { maSach, soLuong: qty } });
    state.cart = await api('/api/cart');
    renderHeaderAuth();
    showToast(res.message, 'ok');
    if (goCart) navigate('cart');
  } catch (err) {
    showToast(err.message, 'err');
  }
}

function copyPromo(code) {
  if (navigator.clipboard) navigator.clipboard.writeText(code).catch(() => {});
  state.appliedPromo = { code, message: `Đã chọn mã ${code}` };
  showToast(`Đã sao chép mã "${code}" – tự động áp dụng khi vào Giỏ hàng!`, 'ok');
}

// ============================================================================
// SCREEN 1: TRANG CHỦ (OFFICIAL nxbkimdong.com.vn VIBRANT SHOWCASE)
// ============================================================================
function startHeroCarousel() {
  if (state.heroTimer) clearInterval(state.heroTimer);
  state.heroTimer = setInterval(() => moveHero(1), 6000);
}
function moveHero(delta) {
  const track = document.getElementById('heroSlidesTrack');
  if (!track) return;
  state.heroIdx = (state.heroIdx + delta + 3) % 3;
  track.style.transform = `translateX(-${state.heroIdx * 100}%)`;
  document.querySelectorAll('.c-dot').forEach((d, i) => d.classList.toggle('active', i === state.heroIdx));
}
function goHero(idx) {
  state.heroIdx = idx;
  moveHero(0);
  startHeroCarousel();
}

async function switchHomeTab(tabKey) {
  state.homeTab = tabKey;
  document.querySelectorAll('#homeTabBar .tab-pill').forEach((b) => b.classList.toggle('active', b.dataset.tab === tabKey));
  const grid = document.getElementById('homeFeaturedGrid');
  if (!grid) return;
  let url = '/api/books?limit=8&sort=newest';
  if (tabKey === 'manga') url = '/api/books?category=1&limit=8';
  else if (tabKey === 'vn') url = '/api/books?category=2&limit=8';
  else if (tabKey === 'wings') url = '/api/books?imprint=Wings%20Books&limit=8';
  else if (tabKey === '2045') url = '/api/books?imprint=2045%20Books&limit=8';
  const res = await api(url);
  grid.innerHTML = res.books.map((b) => bookCardHtml(b)).join('');
}

async function renderHome() {
  const root = document.getElementById('appRoot');
  const [featRes, bestRes, promoRes] = await Promise.all([
    api('/api/books?featured=1&limit=8&sort=newest'),
    api('/api/books?limit=4&sort=bestseller'),
    api('/api/promos'),
  ]);

  let recentBooks = [];
  if (state.recentIds.length > 0) {
    const allRes = await api('/api/books?limit=20');
    recentBooks = state.recentIds.map((id) => allRes.books.find((x) => x.MaSach === id)).filter(Boolean);
  }

  root.innerHTML = `
    <!-- Full-Bleed 3-Slide Interactive Hero Carousel -->
    <section class="hero-carousel">
      <div class="hero-slides" id="heroSlidesTrack">
        <div class="hero-slide light-theme" style="background-image:url('/img/hero_festival.jpg')">
          <div class="container">
            <div class="hero-content">
              <span class="hero-kicker">ƯU ĐÃI SÁCH MỚI • NXB KIM ĐỒNG 2026</span>
              <h1>Ngày hội đọc sách<br/><span>Giảm đến 43%</span> toàn tủ sách</h1>
              <p>Hàng loạt bộ Combo Manga, Văn học thiếu nhi Việt Nam, Ehon Nhật Bản và sách STEM mới nhất đang sẵn kho giao nhanh toàn quốc.</p>
              <div class="hero-badges">
                <span class="hb-pill hb-blue">GIẢM 10% – 43%</span>
                <span class="hb-pill hb-gold">MÃ: KIMDONG10</span>
              </div>
              <div class="hero-btns">
                <button class="btn btn-primary" onclick="navigate('books')">Khám phá tủ sách →</button>
                <button class="btn btn-outline" onclick="toggleChatbot(true)">✨ Nhờ Trợ lý AI chọn sách</button>
              </div>
            </div>
          </div>
        </div>

        <div class="hero-slide light-theme" style="background-image:url('/img/hero_heritage.jpg')">
          <div class="container">
            <div class="hero-content">
              <span class="hero-kicker">HÀNH TRÌNH DI SẢN • VĂN HỌC & LỊCH SỬ VIỆT</span>
              <h1>Những Người Thầy<br/><span>Trong Sử Việt</span> & Tác phẩm kinh điển</h1>
              <p>Tôn vinh bản sắc văn hóa dân tộc qua Dế Mèn Phiêu Lưu Ký bản minh họa màu, Lịch sử Việt Nam bằng tranh và Kính Vạn Hoa.</p>
              <div class="hero-btns">
                <button class="btn btn-primary" onclick="filterByCategory(5)">Xem tủ Lịch sử – Truyền thống</button>
                <button class="btn btn-outline" onclick="filterByCategory(2)">Văn học Việt Nam</button>
              </div>
            </div>
          </div>
        </div>

        <div class="hero-slide dark-theme" style="background-image:url('/img/hero_manga.jpg')">
          <div class="container">
            <div class="hero-content">
              <span class="hero-kicker">MANGA – COMIC & WINGS BOOKS</span>
              <h1>Thế giới <span>Manga bản quyền</span><br/>& Light Novel tuổi mới lớn</h1>
              <p>Trọn bộ Combo Holmes ở Kyoto, Doraemon, Thám Tử Lừng Danh Conan tập mới nhất, One Piece và Tiệm Tạp Hóa Namiya.</p>
              <div class="hero-btns">
                <button class="btn btn-primary" onclick="filterByCategory(1)">Khám phá Manga – Comic</button>
                <button class="btn btn-outline" style="background:rgba(255,255,255,0.14);color:#fff;border-color:rgba(255,255,255,0.5);" onclick="filterByCategory(8)">Xem Combo tiết kiệm</button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <button class="carousel-arrow prev" onclick="moveHero(-1); startHeroCarousel();" aria-label="Slide trước">‹</button>
      <button class="carousel-arrow next" onclick="moveHero(1); startHeroCarousel();" aria-label="Slide sau">›</button>
      <div class="carousel-dots">
        <button class="c-dot active" onclick="goHero(0)" aria-label="Banner 1"></button>
        <button class="c-dot" onclick="goHero(1)" aria-label="Banner 2"></button>
        <button class="c-dot" onclick="goHero(2)" aria-label="Banner 3"></button>
      </div>
    </section>

    <div class="container">
      <!-- Trust & Service Strip -->
      <section class="trust-strip">
        <div class="trust-item"><div class="trust-ico">📖</div><div><strong>100% Sách bản quyền</strong><small>Phát hành trực tiếp NXB Kim Đồng</small></div></div>
        <div class="trust-item"><div class="trust-ico">🚚</div><div><strong>Miễn phí vận chuyển</strong><small>Cho đơn hàng từ 250.000đ</small></div></div>
        <div class="trust-item"><div class="trust-ico">🛡️</div><div><strong>Hủy đơn & hoàn kho</strong><small>Chủ động hủy khi Chờ xác nhận</small></div></div>
        <div class="trust-item" style="cursor:pointer" onclick="toggleChatbot(true)"><div class="trust-ico">🤖</div><div><strong>Trợ lý AI tư vấn 24/7</strong><small>Gợi ý sách chuẩn tuổi & ngân sách</small></div></div>
      </section>

      <!-- Visual 5 Age-Group Cards with Studio Artwork -->
      <div class="section-head">
        <h2>Chọn sách theo độ tuổi độc giả</h2>
        <span style="color:var(--red);font-weight:700;font-size:14px;cursor:pointer;" onclick="toggleChatbot(true)">Không biết chọn cuốn nào? Hỏi AI →</span>
      </div>
      <section class="age-strip">
        ${[
          ['0-6',   'Nhà trẻ – Mẫu giáo', 'Ehon, sách bồi cứng',     '/img/cover_ehon_whale.jpg'],
          ['6-11',  'Nhi đồng',           'Doraemon, Dế Mèn, STEM',  '/img/cover_vn_nature.jpg'],
          ['11-15', 'Thiếu niên',         'Conan, One Piece, Sử Việt','/img/cover_manga_ocean.jpg'],
          ['15-18', 'Tuổi mới lớn',       'Wings Books, Holmes Kyoto','/img/cover_wings_youth.jpg'],
          ['18+',   'Tuổi trưởng thành',  '2045 Books, AI & Vũ trụ', '/img/cover_scifi_space.jpg'],
        ].map(([code, name, sub, img]) => `
          <div class="age-card" onclick="filterByAge('${code}')">
            <img src="${img}" alt="${name}" loading="lazy" />
            <div class="age-overlay">
              <span class="age-tag">${code} tuổi</span>
              <strong>${name}</strong>
              <small>${sub}</small>
            </div>
          </div>
        `).join('')}
      </section>

      <!-- Featured Showcase with Category Tabs -->
      <div class="section-head">
        <h2>Sách mới & Tủ sách nổi bật</h2>
        <div class="section-tabs" id="homeTabBar">
          <button class="tab-pill active" data-tab="all" onclick="switchHomeTab('all')">Tất cả nổi bật</button>
          <button class="tab-pill" data-tab="manga" onclick="switchHomeTab('manga')">Manga – Comic</button>
          <button class="tab-pill" data-tab="vn" onclick="switchHomeTab('vn')">Văn học Việt</button>
          <button class="tab-pill" data-tab="wings" onclick="switchHomeTab('wings')">Wings Books</button>
          <button class="tab-pill" data-tab="2045" onclick="switchHomeTab('2045')">2045 Books</button>
        </div>
      </div>
      <div class="book-grid" id="homeFeaturedGrid">${featRes.books.map((b) => bookCardHtml(b)).join('')}</div>

      <!-- Voucher Ticket Strip -->
      <div class="section-head"><h2>Mã ưu đãi độc giả hôm nay</h2></div>
      <section class="voucher-grid">
        ${promoRes.promos.map((p) => `
          <div class="voucher-card">
            <div>
              <div class="voucher-code">🏷️ ${escHtml(p.MaCode)}</div>
              <div class="voucher-desc">${escHtml(p.TenChuongTrinh)}</div>
            </div>
            <button class="btn btn-primary btn-sm" onclick="copyPromo('${escHtml(p.MaCode)}')">Lưu mã</button>
          </div>
        `).join('')}
      </section>

      <!-- Bestsellers Top 4 -->
      <div class="section-head">
        <h2>Top sách bán chạy nhất</h2>
        <span style="color:var(--red);font-weight:700;font-size:14px;cursor:pointer;" onclick="state.filters.sort='bestseller'; navigate('books')">Xem bảng xếp hạng →</span>
      </div>
      <div class="book-grid">${bestRes.books.map((b, i) => bookCardHtml(b, i + 1)).join('')}</div>

      <!-- Recently Viewed Strip -->
      ${recentBooks.length > 0 ? `
        <div class="section-head"><h2>Sách bạn vừa xem gần đây</h2></div>
        <div class="book-grid">${recentBooks.map((b) => bookCardHtml(b)).join('')}</div>
      ` : ''}

      <!-- Editorial News & Release Schedule -->
      <div class="section-head">
        <h2>Tin tức & Lịch phát hành NXB Kim Đồng</h2>
        <span style="color:var(--red);font-weight:700;font-size:14px;cursor:pointer;" onclick="navigate('about')">Hệ thống nhà sách →</span>
      </div>
      <section class="news-grid">
        <article class="news-card" onclick="filterByCategory(5)">
          <img src="/img/hero_heritage.jpg" alt="Hành trình di sản" loading="lazy" />
          <div class="news-body">
            <span class="news-tag">Góc đọc cuối tuần • 14/11/2026</span>
            <h4>Hành trình Di sản: Giao lưu ra mắt bộ “Những Người Thầy Trong Sử Việt”</h4>
            <p>Sự kiện giới thiệu tủ sách lịch sử tại trụ sở 55 Quang Trung, Hai Bà Trưng, Hà Nội dành cho độc giả và phụ huynh.</p>
          </div>
        </article>
        <article class="news-card" onclick="filterByCategory(1)">
          <img src="/img/hero_manga.jpg" alt="Lịch phát hành Manga" loading="lazy" />
          <div class="news-body">
            <span class="news-tag">Lịch phát hành định kỳ • Tháng 11/2026</span>
            <h4>Lịch phát hành Manga – Wings Books mới: Conan 105, One Piece 108 & Combo Holmes</h4>
            <p>Tổng hợp các tập truyện mới kèm quà tặng bookmark và postcard phiên bản giới hạn cho độc giả đặt sớm.</p>
          </div>
        </article>
        <article class="news-card" onclick="navigate('about')">
          <img src="/img/about_store.jpg" alt="Không gian nhà sách Kim Đồng" loading="lazy" />
          <div class="news-body">
            <span class="news-tag">Hệ thống nhà sách • Từ 1957</span>
            <h4>Khám phá không gian đọc sách thân thiện tại hệ thống Nhà sách Kim Đồng toàn quốc</h4>
            <p>Kết nối trải nghiệm mua trực tuyến tiện lợi và đọc sách trực tiếp tại Hà Nội, TP. Hồ Chí Minh và Đà Nẵng.</p>
          </div>
        </article>
      </section>
    </div>
  `;
  startHeroCarousel();
}

// ============================================================================
// SCREEN: WISHLIST (SÁCH YÊU THÍCH)
// ============================================================================
async function renderWishlist() {
  const root = document.getElementById('appRoot');
  if (state.wishlist.length === 0) {
    root.innerHTML = `<div class="container" style="padding-top:24px;"><div class="empty-state"><h3>Danh sách yêu thích đang trống</h3><p>Nhấn biểu tượng trái tim ♥ trên bìa sách để lưu lại những cuốn bạn quan tâm.</p><button class="btn btn-primary" onclick="navigate('books')">Khám phá kho sách</button></div></div>`;
    return;
  }
  const res = await api('/api/books?limit=40');
  const liked = res.books.filter((b) => state.wishlist.includes(b.MaSach));
  root.innerHTML = `
    <div class="container">
      <div class="section-head"><h2>Sách yêu thích của bạn (${liked.length})</h2></div>
      <div class="book-grid">${liked.map((b) => bookCardHtml(b)).join('')}</div>
    </div>
  `;
}

// ============================================================================
// SCREEN 4: DANH MỤC SẢN PHẨM & BỘ LỌC ĐA TIÊU CHÍ (US02 / TC02)
// ============================================================================
async function renderBooks() {
  const root = document.getElementById('appRoot');
  const f = state.filters;
  const params = new URLSearchParams();
  if (f.q) params.set('q', f.q);
  if (f.category) params.set('category', f.category);
  if (f.age) params.set('age', f.age);
  if (f.minPrice) params.set('minPrice', f.minPrice);
  if (f.maxPrice) params.set('maxPrice', f.maxPrice);
  params.set('sort', f.sort || 'newest');
  params.set('page', f.page || 1);
  params.set('limit', 9);

  const data = await api(`/api/books?${params.toString()}`);
  const catOpts = state.categories.map((c) => `
    <option value="${c.MaDanhMuc}" ${String(f.category) === String(c.MaDanhMuc) ? 'selected' : ''}>
      ${c.MaDanhMucCha ? '— ' : ''}${escHtml(c.TenDanhMuc)} (${c.SoLuongSach})
    </option>
  `).join('');

  const pagesHtml = Array.from({ length: data.pagination.totalPages }, (_, i) => i + 1)
    .map((p) => `<button class="page-btn ${p === data.pagination.page ? 'active' : ''}" onclick="state.filters.page=${p}; renderBooks()">${p}</button>`)
    .join('');

  root.innerHTML = `
    <div class="container catalog-layout">
      <aside class="filter-box">
        <h3>Bộ lọc tìm kiếm sách</h3>
        <div class="filter-group">
          <label>Từ khóa (Tên, Tác giả, SKU)</label>
          <input id="fKeyword" type="text" value="${escHtml(f.q)}" placeholder="VD: Doraemon, Tô Hoài..." />
        </div>
        <div class="filter-group">
          <label>Danh mục tủ sách</label>
          <select id="fCategory"><option value="">Tất cả danh mục</option>${catOpts}</select>
        </div>
        <div class="filter-group">
          <label>Nhóm độ tuổi</label>
          <select id="fAge">
            <option value="">Mọi độ tuổi</option>
            ${['0-6', '6-11', '11-15', '15-18', '18+'].map((a) => `<option value="${a}" ${f.age === a ? 'selected' : ''}>${a} tuổi</option>`).join('')}
          </select>
        </div>
        <div class="filter-group">
          <label>Khoảng giá ưu đãi (VNĐ)</label>
          <div style="display:flex;gap:8px;">
            <input id="fMinPrice" type="number" placeholder="Từ" value="${escHtml(f.minPrice)}" />
            <input id="fMaxPrice" type="number" placeholder="Đến" value="${escHtml(f.maxPrice)}" />
          </div>
        </div>
        <div style="display:flex;gap:8px;margin-bottom:14px;">
          <button class="btn btn-primary" style="flex:1" onclick="applyCatalogFilter()">Áp dụng</button>
          <button class="btn btn-outline" onclick="resetCatalogFilter()">Xóa lọc</button>
        </div>
        <div style="background:var(--red-soft);border:1px solid #FECACA;border-radius:10px;padding:12px;font-size:13px;">
          <strong style="color:var(--red);display:block;margin-bottom:4px;">🤖 Cần tư vấn chọn sách?</strong>
          <span style="color:#475569;">Nhắn tuổi và sở thích cho Trợ lý Kim Đồng AI để nhận gợi ý ngay!</span>
          <button class="btn btn-primary btn-sm" style="width:100%;margin-top:8px;" onclick="toggleChatbot(true)">Mở Trợ lý AI</button>
        </div>
      </aside>

      <section>
        <div class="catalog-toolbar">
          <div>Tìm thấy <strong>${data.pagination.total}</strong> đầu sách ${f.q ? `cho "<strong>${escHtml(f.q)}</strong>"` : ''}</div>
          <div style="display:flex;align-items:center;gap:8px;">
            <label for="fSort" style="font-size:13.5px;color:#64748B;">Sắp xếp:</label>
            <select id="fSort" style="padding:7px 10px;border:1.5px solid #E5E7EB;border-radius:8px;" onchange="state.filters.sort=this.value; state.filters.page=1; renderBooks()">
              <option value="newest" ${f.sort === 'newest' ? 'selected' : ''}>Mới xuất bản</option>
              <option value="bestseller" ${f.sort === 'bestseller' ? 'selected' : ''}>Bán chạy nhất</option>
              <option value="price_asc" ${f.sort === 'price_asc' ? 'selected' : ''}>Giá tăng dần</option>
              <option value="price_desc" ${f.sort === 'price_desc' ? 'selected' : ''}>Giá giảm dần</option>
            </select>
          </div>
        </div>

        ${data.books.length > 0
          ? `<div class="catalog-grid">${data.books.map((b) => bookCardHtml(b)).join('')}</div>
             <div class="pagination">${pagesHtml}</div>`
          : `<div class="empty-state"><h3>Không tìm thấy đầu sách phù hợp</h3><p>Hãy thử đổi từ khóa hoặc nhờ Trợ lý AI gợi ý các tựa sách tương tự.</p><button class="btn btn-primary" onclick="resetCatalogFilter()">Xem toàn bộ sách</button></div>`}
      </section>
    </div>
  `;
}

function applyCatalogFilter() {
  state.filters.q = document.getElementById('fKeyword').value.trim();
  state.filters.category = document.getElementById('fCategory').value;
  state.filters.age = document.getElementById('fAge').value;
  state.filters.minPrice = document.getElementById('fMinPrice').value;
  state.filters.maxPrice = document.getElementById('fMaxPrice').value;
  state.filters.page = 1;
  renderBooks();
}
function resetCatalogFilter() {
  state.filters = { q: '', category: '', age: '', sort: 'newest', page: 1, minPrice: '', maxPrice: '' };
  document.getElementById('globalSearchInput').value = '';
  if (state.view === 'books') renderBooks();
}
function filterByAge(age) {
  state.filters = { q: '', category: '', age, sort: 'newest', page: 1, minPrice: '', maxPrice: '' };
  navigate('books');
}
function filterByCategory(catId) {
  state.filters = { q: '', category: String(catId), age: '', sort: 'newest', page: 1, minPrice: '', maxPrice: '' };
  navigate('books');
}

// ============================================================================
// SCREEN 5: CHI TIẾT SÁCH & ĐÁNH GIÁ (MATCHING Hình 3.5 nxbkimdong.com.vn)
// ============================================================================
function openBook(id) {
  state.bookId = id;
  recordRecentBook(id);
  navigate('detail');
}

async function renderBookDetail() {
  const root = document.getElementById('appRoot');
  try {
    const data = await api(`/api/books/${state.bookId}`);
    const b = data.book;
    const oos = b.TonKho <= 0;
    const saved = Math.max(0, b.GiaBia - b.GiaUuDai);
    const disc = b.GiaBia > b.GiaUuDai ? Math.round((saved / b.GiaBia) * 100) : 0;
    const wished = state.wishlist.includes(b.MaSach);

    const reviewsHtml = data.reviews.length > 0
      ? data.reviews.map((rv) => `
        <div class="review-item">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
            <strong>${escHtml(rv.HoTen)}</strong>
            <span style="font-size:12.5px;color:#64748B;">${escHtml(rv.NgayTao)}</span>
          </div>
          <div class="stars">${'★'.repeat(rv.SoSao)}${'☆'.repeat(5 - rv.SoSao)}</div>
          <p style="margin:6px 0 0;">${rv.NoiDung}</p>
        </div>
      `).join('')
      : `<p style="color:#64748B;">Chưa có nhận xét nào cho đầu sách này.</p>`;

    root.innerHTML = `
      <div class="container detail-wrap">
        <div style="margin-bottom:14px;font-size:14px;color:#64748B;">
          <a href="#home" onclick="navigate('home');return false;">Trang chủ</a> /
          <a href="#books" onclick="filterByCategory(${b.MaDanhMuc});return false;">${escHtml(b.TenDanhMuc)}</a> /
          <strong>${escHtml(b.TenSach)}</strong>
        </div>

        <section class="detail-card">
          <div class="detail-cover">
            ${disc > 0 ? `<span class="badge-disc-circle" style="width:52px;height:52px;font-size:14px;">-${disc}%</span>` : ''}
            ${renderBook3D(b, true)}
            <div style="margin-top:16px;font-size:13.5px;color:#64748B;">Đã bán: <strong>${b.DaBan}</strong> cuốn • Tủ sách <strong>${escHtml(b.TuSach)}</strong></div>
          </div>
          <div>
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;">
              <h1 class="detail-title">${escHtml(b.TenSach)}</h1>
              <button class="tool-icon-btn ${wished ? 'wished' : ''}" onclick="toggleWishlist(${b.MaSach}, this)" title="Yêu thích">♥</button>
            </div>
            <div style="color:#64748B;font-size:14px;margin-bottom:14px;">
              Mã Kim Đồng: <strong>${escHtml(b.MaSKU)}</strong> &nbsp;|&nbsp; Tác giả: <strong style="color:var(--red);">${escHtml(b.TacGia)}</strong>
            </div>

            <div class="detail-price-box">
              <span class="detail-price-now">${fmtVnd(b.GiaUuDai)}</span>
              ${saved > 0 ? `<span class="price-old" style="font-size:16px;">${fmtVnd(b.GiaBia)}</span><span style="font-size:13.5px;color:#334155;">(Tiết kiệm <strong>${fmtVnd(saved)}</strong>)</span>` : ''}
              <span class="stock-pill ${oos ? 'stock-out' : 'stock-in'}">${oos ? 'Tạm hết hàng' : `Còn hàng (${b.TonKho} cuốn)`}</span>
            </div>

            <p style="margin:0 0 16px;color:#334155;font-size:15px;">${escHtml(b.MoTa)}</p>

            <div class="qty-row">
              <div class="qty-stepper">
                <button type="button" onclick="stepDetailQty(-1, ${b.TonKho})">−</button>
                <input id="detailQty" type="number" value="1" min="1" max="${Math.max(1, b.TonKho)}" ${oos ? 'disabled' : ''} />
                <button type="button" onclick="stepDetailQty(1, ${b.TonKho})">+</button>
              </div>
              <button class="btn btn-outline" ${oos ? 'disabled' : ''} onclick="addToCart(${b.MaSach}, Number(document.getElementById('detailQty').value || 1), false)">
                🛒 Thêm vào giỏ hàng
              </button>
              <button class="btn btn-primary" ${oos ? 'disabled' : ''} onclick="addToCart(${b.MaSach}, Number(document.getElementById('detailQty').value || 1), true)">
                ${oos ? 'Tạm hết hàng' : 'Mua ngay'}
              </button>
            </div>

            <table class="specs-table">
              <tr><td>Đơn vị phát hành</td><td>Nhà xuất bản Kim Đồng (${escHtml(b.TuSach)})</td></tr>
              <tr><td>Tác giả / Dịch giả</td><td>${escHtml(b.TacGia)}${b.DichGia ? ' / ' + escHtml(b.DichGia) : ''}</td></tr>
              <tr><td>Đối tượng độc giả</td><td><strong style="color:var(--red);">Nhóm ${escHtml(b.NhomDoTuoi)} tuổi</strong></td></tr>
              <tr><td>Ngày xuất bản</td><td>${escHtml(b.NgayXuatBan)}</td></tr>
              <tr><td>Khuôn khổ & Số trang</td><td>${escHtml(b.KhuonKho)} • ${b.SoTrang} trang</td></tr>
              <tr><td>Định dạng & Trọng lượng</td><td>${escHtml(b.LoaiBia)} • ${b.TrongLuongGram} gram</td></tr>
            </table>
          </div>
        </section>

        <section class="panel">
          <h3>Đánh giá từ độc giả đã mua sách (${data.reviews.length})</h3>
          ${data.canReview ? `
            <form id="reviewForm" style="background:#FAF8F5;padding:16px;border-radius:10px;margin-bottom:18px;border:1px solid #E2E8F0;">
              <div style="font-weight:700;margin-bottom:8px;">Viết đánh giá của bạn (Đơn hàng đã giao thành công)</div>
              <div class="form-field">
                <label>Số sao</label>
                <select id="rvStars">
                  <option value="5">★★★★★ (5 sao – Rất hài lòng)</option>
                  <option value="4">★★★★☆ (4 sao – Hài lòng)</option>
                  <option value="3">★★★☆☆ (3 sao – Bình thường)</option>
                  <option value="2">★★☆☆☆ (2 sao – Chưa tốt)</option>
                  <option value="1">★☆☆☆☆ (1 sao – Không hài lòng)</option>
                </select>
              </div>
              <div class="form-field">
                <label>Nhận xét chi tiết</label>
                <textarea id="rvContent" rows="3" placeholder="Chia sẻ cảm nhận về chất lượng in ấn, nội dung sách..."></textarea>
              </div>
              <button type="submit" class="btn btn-primary btn-sm">Gửi đánh giá</button>
            </form>
          ` : `
            <p style="font-size:13.5px;color:#64748B;background:#F8FAFC;padding:10px 14px;border-radius:8px;margin-bottom:14px;">
              Chỉ tài khoản đã mua đầu sách này với trạng thái <strong>“Giao hàng thành công”</strong> mới có thể gửi đánh giá (US10).
            </p>
          `}
          <div>${reviewsHtml}</div>
        </section>

        <div class="section-head"><h2>Đầu sách liên quan gợi ý</h2></div>
        <div class="book-grid">${data.related.map((rb) => bookCardHtml(rb)).join('')}</div>
      </div>
    `;

    const rvForm = document.getElementById('reviewForm');
    if (rvForm) {
      rvForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const res = await api(`/api/books/${b.MaSach}/reviews`, {
            method: 'POST',
            body: {
              soSao: Number(document.getElementById('rvStars').value),
              noiDung: document.getElementById('rvContent').value,
            },
          });
          showToast(res.message, 'ok');
          renderBookDetail();
        } catch (err) { showToast(err.message, 'err'); }
      });
    }
  } catch (err) {
    root.innerHTML = `<div class="container" style="padding-top:24px;"><div class="empty-state"><h3>${escHtml(err.message)}</h3><button class="btn btn-primary" onclick="navigate('books')">Quay lại danh mục</button></div></div>`;
  }
}

function stepDetailQty(delta, maxStock) {
  const inp = document.getElementById('detailQty');
  if (!inp) return;
  inp.value = Math.max(1, Math.min(maxStock, Number(inp.value || 1) + delta));
}

// ============================================================================
// SCREEN 6: GIỎ HÀNG & THANH TOÁN (US04, US05, US12)
// ============================================================================
async function renderCart() {
  const root = document.getElementById('appRoot');
  if (!state.user) {
    root.innerHTML = `<div class="container" style="padding-top:28px;"><div class="empty-state"><h3>Vui lòng đăng nhập để xem giỏ hàng và đặt mua sách</h3><button class="btn btn-primary" onclick="navigate('login')">Đăng nhập ngay</button></div></div>`;
    return;
  }

  state.cart = await api('/api/cart');
  const { promos } = await api('/api/promos');
  renderHeaderAuth();

  if (state.cart.items.length === 0) {
    root.innerHTML = `<div class="container" style="padding-top:28px;"><div class="empty-state"><h3>Giỏ hàng của bạn đang trống</h3><p>Hãy chọn sách từ danh mục hoặc nhờ Trợ lý Kim Đồng AI tư vấn nhé!</p><div style="display:flex;gap:10px;justify-content:center;"><button class="btn btn-primary" onclick="navigate('books')">Tiếp tục mua sách</button><button class="btn btn-outline" onclick="toggleChatbot(true)">✨ Nhờ AI chọn sách</button></div></div></div>`;
    return;
  }

  const subtotal = state.cart.subtotal;
  const shipFee = subtotal >= 250000 ? 0 : 15000;
  let discount = 0;
  if (state.appliedPromo) {
    try {
      const pCheck = await api('/api/promos/validate', { method: 'POST', body: { code: state.appliedPromo.code, subtotal } });
      discount = pCheck.discount;
      state.appliedPromo = pCheck;
    } catch {
      state.appliedPromo = null;
      discount = 0;
    }
  }
  const total = Math.max(0, subtotal + shipFee - discount);

  root.innerHTML = `
    <div class="container">
      <div class="section-head"><h2>Giỏ hàng & Thanh toán</h2></div>
      <div class="cart-layout">
        <div class="panel">
          <table class="cart-table">
            <thead><tr><th>Đầu sách</th><th>Đơn giá</th><th>Số lượng</th><th>Thành tiền</th><th></th></tr></thead>
            <tbody>
              ${state.cart.items.map((it) => `
                <tr>
                  <td>
                    <div style="display:flex;align-items:center;gap:10px;">
                      <img src="${escHtml(getBookCoverUrl(it))}" alt="" style="width:44px;height:60px;object-fit:cover;border-radius:5px;cursor:pointer;" onclick="openBook(${it.MaSach})" />
                      <div>
                        <strong style="cursor:pointer" onclick="openBook(${it.MaSach})">${escHtml(it.TenSach)}</strong>
                        <div style="font-size:12px;color:#64748B;">Kho còn: ${it.TonKho} cuốn</div>
                      </div>
                    </div>
                  </td>
                  <td>${fmtVnd(it.GiaUuDai)}</td>
                  <td>
                    <div class="qty-stepper" style="transform:scale(0.9);transform-origin:left;">
                      <button onclick="updateCartQty(${it.MaSach}, ${it.SoLuong - 1})">−</button>
                      <input type="number" value="${it.SoLuong}" min="1" max="${it.TonKho}" onchange="updateCartQty(${it.MaSach}, Number(this.value))" />
                      <button onclick="updateCartQty(${it.MaSach}, ${it.SoLuong + 1})">+</button>
                    </div>
                  </td>
                  <td><strong>${fmtVnd(it.GiaUuDai * it.SoLuong)}</strong></td>
                  <td><button class="btn btn-outline btn-sm" onclick="updateCartQty(${it.MaSach}, 0)">Xóa</button></td>
                </tr>
              `).join('')}
            </tbody>
          </table>

          <div style="margin-top:16px;padding-top:14px;border-top:1px dashed #CBD5E1;">
            <div style="font-size:13.5px;font-weight:700;margin-bottom:8px;">Mã giảm giá khả dụng (nhấn để áp dụng):</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              ${promos.map((p) => `
                <button type="button" class="btn btn-outline btn-sm" onclick="document.getElementById('promoInput').value='${escHtml(p.MaCode)}'; applyPromoCode()">
                  🏷️ ${escHtml(p.MaCode)}
                </button>
              `).join('')}
            </div>
          </div>
        </div>

        <div class="panel">
          <h3>Thông tin giao nhận & đặt hàng</h3>
          <form id="checkoutForm">
            <div class="form-field"><label>Họ tên người nhận *</label><input id="ckName" required value="${escHtml(state.user.HoTen.split('(')[0].trim())}" /></div>
            <div class="form-field"><label>Số điện thoại nhận hàng *</label><input id="ckPhone" required value="${escHtml(state.user.SoDienThoai)}" /></div>
            <div class="form-field"><label>Địa chỉ giao hàng chi tiết *</label><textarea id="ckAddress" rows="2" required>${escHtml(state.user.DiaChi || '')}</textarea></div>
            <div class="form-field"><label>Ghi chú đơn hàng</label><input id="ckNote" placeholder="VD: Giao giờ hành chính..." /></div>
            <div class="form-field">
              <label>Phương thức thanh toán</label>
              <select id="ckPay">
                <option value="COD">Thanh toán tiền mặt khi nhận hàng (COD)</option>
                <option value="BANK_SIM">Chuyển khoản VietQR (Mô phỏng quy trình)</option>
                <option value="WALLET_SIM">Ví điện tử VNPay / MoMo (Mô phỏng quy trình)</option>
              </select>
            </div>
            <div class="form-field">
              <label>Mã khuyến mãi</label>
              <div style="display:flex;gap:8px;">
                <input id="promoInput" value="${escHtml(state.appliedPromo ? state.appliedPromo.code : '')}" placeholder="Nhập mã (VD: KIMDONG10)" />
                <button type="button" class="btn btn-outline" onclick="applyPromoCode()">Áp dụng</button>
              </div>
              <div id="promoMsg" style="font-size:13px;margin-top:5px;color:${state.appliedPromo ? '#059669' : '#64748B'};">
                ${state.appliedPromo ? escHtml(state.appliedPromo.message) : ''}
              </div>
            </div>

            <div style="background:#FAF8F5;padding:14px;border-radius:10px;margin:14px 0;">
              <div class="summary-row"><span>Tạm tính:</span><strong>${fmtVnd(subtotal)}</strong></div>
              <div class="summary-row"><span>Phí vận chuyển (miễn phí từ 250k):</span><strong>${shipFee === 0 ? 'Miễn phí' : fmtVnd(shipFee)}</strong></div>
              <div class="summary-row"><span>Giảm giá mã ưu đãi:</span><strong style="color:#059669;">−${fmtVnd(discount)}</strong></div>
              <div class="summary-row summary-total"><span>Tổng thanh toán:</span><span>${fmtVnd(total)}</span></div>
            </div>

            <button type="submit" class="btn btn-primary" style="width:100%;padding:12px;font-size:15.5px;">Hoàn tất đặt hàng</button>
          </form>
        </div>
      </div>
    </div>
  `;

  document.getElementById('checkoutForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await api('/api/orders', {
        method: 'POST',
        body: {
          tenNguoiNhan: document.getElementById('ckName').value,
          soDienThoaiNhan: document.getElementById('ckPhone').value,
          diaChiGiao: document.getElementById('ckAddress').value,
          ghiChu: document.getElementById('ckNote').value,
          phuongThucTT: document.getElementById('ckPay').value,
          promoCode: state.appliedPromo ? state.appliedPromo.code : '',
        },
      });
      state.appliedPromo = null;
      await refreshAuthAndCart();
      showToast(res.message, 'ok');
      navigate('account');
    } catch (err) { showToast(err.message, 'err'); }
  });
}

async function updateCartQty(maSach, newQty) {
  try {
    if (newQty <= 0) await api(`/api/cart/items/${maSach}`, { method: 'DELETE' });
    else await api(`/api/cart/items/${maSach}`, { method: 'PUT', body: { soLuong: newQty } });
    renderCart();
  } catch (err) {
    showToast(err.message, 'err');
    renderCart();
  }
}

async function applyPromoCode() {
  const code = document.getElementById('promoInput').value.trim();
  const msgEl = document.getElementById('promoMsg');
  if (!code) { state.appliedPromo = null; return renderCart(); }
  try {
    const res = await api('/api/promos/validate', { method: 'POST', body: { code, subtotal: state.cart.subtotal } });
    state.appliedPromo = res;
    showToast(res.message, 'ok');
    renderCart();
  } catch (err) {
    state.appliedPromo = null;
    if (msgEl) { msgEl.style.color = '#DC2626'; msgEl.textContent = err.message; }
    showToast(err.message, 'err');
  }
}

// ============================================================================
// SCREEN 2 & 3: ĐĂNG NHẬP & ĐĂNG KÝ
// ============================================================================
function renderLogin() {
  document.getElementById('appRoot').innerHTML = `
    <div class="container">
      <div class="auth-box">
        <h2>Đăng nhập tài khoản</h2>
        <p style="color:#64748B;margin:0 0 18px;font-size:14px;">Đăng nhập để đặt sách, quản lý đơn hàng và gửi đánh giá.</p>
        <form id="loginForm">
          <div class="form-field"><label>Email</label><input id="lgEmail" type="email" required placeholder="khachhang@kimdong-demo.vn" /></div>
          <div class="form-field"><label>Mật khẩu</label><input id="lgPass" type="password" required placeholder="Nhập mật khẩu..." /></div>
          <button type="submit" class="btn btn-primary" style="width:100%;padding:11px;">Đăng nhập</button>
        </form>
        <p style="text-align:center;margin:14px 0 0;font-size:14px;">
          Chưa có tài khoản? <a href="#register" style="color:var(--red);font-weight:700;" onclick="navigate('register');return false;">Đăng ký mới</a>
        </p>
        <div class="demo-accounts">
          <strong>Tài khoản thử nghiệm (Bảng 3.5 – PTDA01):</strong><br/>
          • Khách hàng: <code>khachhang@kimdong-demo.vn</code> / <code>KimDong@2026</code><br/>
          • Quản trị viên: <code>admin@kimdong-demo.vn</code> / <code>Admin@2026</code><br/>
          • Biên tập viên: <code>editor@kimdong-demo.vn</code> / <code>Editor@2026</code><br/>
          • NV Đơn hàng: <code>staff@kimdong-demo.vn</code> / <code>Staff@2026</code>
        </div>
      </div>
    </div>
  `;
  document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await api('/api/auth/login', {
        method: 'POST',
        body: { email: document.getElementById('lgEmail').value, password: document.getElementById('lgPass').value },
      });
      await refreshAuthAndCart();
      showToast(`Chào mừng ${res.user.HoTen}!`, 'ok');
      const params = new URLSearchParams(window.location.search);
      if (params.get('next') === '/admin' && ['ADMIN', 'EDITOR', 'STAFF'].includes(res.user.VaiTro)) {
        window.location.href = '/admin';
      } else navigate('home');
    } catch (err) { showToast(err.message, 'err'); }
  });
}

function renderRegister() {
  document.getElementById('appRoot').innerHTML = `
    <div class="container">
      <div class="auth-box">
        <h2>Đăng ký thành viên mới</h2>
        <p style="color:#64748B;margin:0 0 18px;font-size:14px;">Mật khẩu tối thiểu 8 ký tự, băm bảo mật bằng thuật toán scrypt.</p>
        <form id="regForm">
          <div class="form-field"><label>Họ và tên *</label><input id="rgName" required placeholder="Nguyễn Văn A" /></div>
          <div class="form-field"><label>Email *</label><input id="rgEmail" type="email" required placeholder="email@example.com" /></div>
          <div class="form-field"><label>Số điện thoại *</label><input id="rgPhone" required placeholder="0912345678" /></div>
          <div class="form-field"><label>Địa chỉ giao hàng</label><input id="rgAddr" placeholder="Quận/Huyện, Tỉnh/Thành phố" /></div>
          <div class="form-field"><label>Mật khẩu (≥ 8 ký tự) *</label><input id="rgPass" type="password" required minlength="8" /></div>
          <button type="submit" class="btn btn-primary" style="width:100%;padding:11px;">Tạo tài khoản</button>
        </form>
        <p style="text-align:center;margin:14px 0 0;font-size:14px;">
          Đã có tài khoản? <a href="#login" style="color:var(--red);font-weight:700;" onclick="navigate('login');return false;">Đăng nhập</a>
        </p>
      </div>
    </div>
  `;
  document.getElementById('regForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await api('/api/auth/register', {
        method: 'POST',
        body: {
          hoTen: document.getElementById('rgName').value,
          email: document.getElementById('rgEmail').value,
          soDienThoai: document.getElementById('rgPhone').value,
          diaChi: document.getElementById('rgAddr').value,
          password: document.getElementById('rgPass').value,
        },
      });
      await refreshAuthAndCart();
      showToast(res.message, 'ok');
      navigate('home');
    } catch (err) { showToast(err.message, 'err'); }
  });
}

// ============================================================================
// SCREEN 7: TÀI KHOẢN & LỊCH SỬ ĐƠN HÀNG (US06, US09)
// ============================================================================
async function renderAccount() {
  const root = document.getElementById('appRoot');
  if (!state.user) return navigate('login');
  const { orders } = await api('/api/orders/my');

  root.innerHTML = `
    <div class="container">
      <div class="section-head"><h2>Tài khoản & Đơn hàng của tôi</h2></div>
      <div class="panel" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
        <div>
          <strong style="font-size:18px;">${escHtml(state.user.HoTen)}</strong>
          <div style="color:#64748B;font-size:14px;">${escHtml(state.user.Email)} &nbsp;|&nbsp; SĐT: ${escHtml(state.user.SoDienThoai)}</div>
        </div>
        ${['ADMIN', 'EDITOR', 'STAFF'].includes(state.user.VaiTro)
          ? `<a class="btn btn-primary" href="/admin">Vào khu vực Quản trị (/admin)</a>`
          : `<button class="btn btn-outline" onclick="navigate('books')">Tiếp tục mua sách</button>`}
      </div>

      ${orders.length === 0
        ? `<div class="empty-state"><h3>Bạn chưa có đơn hàng nào</h3><button class="btn btn-primary" onclick="navigate('books')">Mua sách ngay</button></div>`
        : orders.map((o) => `
          <div class="order-card">
            <div class="order-head">
              <div>
                <strong>Mã đơn: ${escHtml(o.MaDonCode)}</strong>
                <span style="color:#64748B;font-size:13px;margin-left:10px;">Đặt lúc: ${escHtml(o.NgayDat)}</span>
              </div>
              <span class="status-badge st-${o.TrangThai}">${escHtml(o.TrangThaiText)}</span>
            </div>
            <div style="font-size:13.5px;color:#475569;margin-bottom:10px;">
              Người nhận: <strong>${escHtml(o.TenNguoiNhan)}</strong> (${escHtml(o.SoDienThoaiNhan)}) — ${escHtml(o.DiaChiGiao)}
            </div>
            <div style="border-top:1px dashed #E2E8F0;padding-top:8px;">
              ${o.Items.map((it) => `
                <div style="display:flex;justify-content:space-between;align-items:center;padding:4px 0;font-size:14px;">
                  <span>${escHtml(it.TenSachLuu)} × <strong>${it.SoLuong}</strong></span>
                  <div style="display:flex;align-items:center;gap:10px;">
                    <span>${fmtVnd(it.ThanhTien)}</span>
                    ${o.TrangThai === 'DELIVERED' ? `<button class="btn btn-outline btn-sm" onclick="openBook(${it.MaSach})">★ Đánh giá</button>` : ''}
                  </div>
                </div>
              `).join('')}
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px;padding-top:10px;border-top:1px solid #E5E7EB;flex-wrap:wrap;gap:10px;">
              <div>Tổng tiền: <strong style="color:var(--red);font-size:17px;">${fmtVnd(o.TongTien)}</strong> ${o.SoTienGiam > 0 ? `<small style="color:#059669;">(Đã giảm ${fmtVnd(o.SoTienGiam)})</small>` : ''}</div>
              <div>
                ${o.TrangThai === 'PENDING' ? `<button class="btn btn-danger btn-sm" onclick="cancelMyOrder(${o.MaDonHang}, '${escHtml(o.MaDonCode)}')">Hủy đơn & hoàn kho</button>` : ''}
              </div>
            </div>
          </div>
        `).join('')}
    </div>
  `;
}

async function cancelMyOrder(orderId, code) {
  if (!confirm(`Xác nhận hủy đơn hàng ${code}? Số lượng sách sẽ được hoàn trả vào kho.`)) return;
  try {
    const res = await api(`/api/orders/${orderId}/cancel`, { method: 'POST' });
    showToast(res.message, 'ok');
    renderAccount();
  } catch (err) { showToast(err.message, 'err'); }
}

// ============================================================================
// SCREEN 8: GIỚI THIỆU NXB KIM ĐỒNG & LIÊN HỆ (WITH REAL STORE INTERIOR PHOTO)
// ============================================================================
function renderAbout() {
  document.getElementById('appRoot').innerHTML = `
    <div class="container" style="padding-top:22px;">
      <img src="/img/about_store.jpg" alt="Không gian Nhà sách Kim Đồng" class="about-hero-img" />
      <div class="about-grid">
        <div class="panel">
          <h3>Công ty TNHH MTV Nhà xuất bản Kim Đồng (Từ 1957)</h3>
          <p>Thành lập ngày 17/06/1957, Nhà xuất bản Kim Đồng là nhà xuất bản tổng hợp lớn nhất dành cho thiếu nhi tại Việt Nam với sứ mệnh mang tới những ấn phẩm chất lượng, giàu giá trị giáo dục và nhân văn.</p>
          <p>Các dòng sách chủ lực bao gồm Manga – Comic bản quyền, Văn học thiếu nhi Việt Nam, Lịch sử Việt Nam bằng tranh, Ehon Nhật Bản và hai thương hiệu trẻ <strong>Wings Books</strong>, <strong>2045 Books</strong>.</p>
          <table class="specs-table">
            <tr><td>Trụ sở chính</td><td>Số 55 Quang Trung, Phường Nguyễn Du, Quận Hai Bà Trưng, Hà Nội</td></tr>
            <tr><td>Tổng đài CSKH</td><td>1900571595 (8:00 – 17:30, Thứ 2 – Thứ 7)</td></tr>
            <tr><td>Email hỗ trợ</td><td>cskh_online@nxbkimdong.com.vn</td></tr>
            <tr><td>Chi nhánh TP.HCM</td><td>Số 248 Cống Quỳnh, Phường Phạm Ngũ Lão, Quận 1, TP. HCM</td></tr>
            <tr><td>Chi nhánh Đà Nẵng</td><td>Số 102 Ông Ích Khiêm, Quận Hải Châu, TP. Đà Nẵng</td></tr>
          </table>
        </div>
        <div class="panel">
          <h3>Gửi yêu cầu hỗ trợ / Liên hệ</h3>
          <form id="contactForm">
            <div class="form-field"><label>Họ tên của bạn *</label><input id="ctName" required /></div>
            <div class="form-field"><label>Email liên hệ *</label><input id="ctEmail" type="email" required /></div>
            <div class="form-field"><label>Nội dung cần hỗ trợ *</label><textarea id="ctMsg" rows="4" required placeholder="Nhập mã đơn hàng hoặc câu hỏi của bạn..."></textarea></div>
            <button type="submit" class="btn btn-primary" style="width:100%;">Gửi liên hệ</button>
          </form>
        </div>
      </div>
    </div>
  `;
  document.getElementById('contactForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await api('/api/contact', {
        method: 'POST',
        body: {
          hoTen: document.getElementById('ctName').value,
          email: document.getElementById('ctEmail').value,
          noiDung: document.getElementById('ctMsg').value,
        },
      });
      showToast(res.message, 'ok');
      e.target.reset();
    } catch (err) { showToast(err.message, 'err'); }
  });
}

// ---- ROUTER & LIVE SEARCH AUTOCOMPLETE ----
function navigate(view) {
  state.view = view;
  if (view !== 'home' && state.heroTimer) { clearInterval(state.heroTimer); state.heroTimer = null; }
  window.scrollTo({ top: 0, behavior: 'smooth' });
  document.querySelectorAll('.nav-links a').forEach((a) => a.classList.toggle('active', a.dataset.nav === view));
  if (view === 'home') return renderHome();
  if (view === 'books') return renderBooks();
  if (view === 'detail') return renderBookDetail();
  if (view === 'cart') return renderCart();
  if (view === 'wishlist') return renderWishlist();
  if (view === 'login') return renderLogin();
  if (view === 'register') return renderRegister();
  if (view === 'account') return renderAccount();
  if (view === 'about') return renderAbout();
}

let suggestTimer = null;
const searchInp = document.getElementById('globalSearchInput');
const suggestBox = document.getElementById('searchSuggest');

searchInp.addEventListener('input', () => {
  clearTimeout(suggestTimer);
  const q = searchInp.value.trim();
  if (q.length < 2) { suggestBox.classList.add('hidden'); return; }
  suggestTimer = setTimeout(async () => {
    try {
      const { books } = await api(`/api/books?q=${encodeURIComponent(q)}&limit=5`);
      if (books.length === 0) { suggestBox.classList.add('hidden'); return; }
      suggestBox.innerHTML = books.map((b) => `
        <div class="suggest-item" onclick="suggestBox.classList.add('hidden'); openBook(${b.MaSach});">
          <img src="${escHtml(getBookCoverUrl(b))}" alt="" />
          <div><strong>${escHtml(b.TenSach)}</strong><small>${fmtVnd(b.GiaUuDai)} • ${escHtml(b.TacGia)}</small></div>
        </div>
      `).join('');
      suggestBox.classList.remove('hidden');
    } catch { suggestBox.classList.add('hidden'); }
  }, 220);
});

document.addEventListener('click', (e) => {
  if (!e.target.closest('.search-wrap')) suggestBox.classList.add('hidden');
  if (!e.target.closest('#megaTrigger')) closeMegaMenu();
});

document.getElementById('globalSearchForm').addEventListener('submit', (e) => {
  e.preventDefault();
  suggestBox.classList.add('hidden');
  state.filters.q = searchInp.value.trim();
  state.filters.page = 1;
  navigate('books');
});

(async function init() {
  const [catRes] = await Promise.all([api('/api/categories'), refreshAuthAndCart()]);
  state.categories = catRes.categories || [];
  renderMegaCategories();
  const params = new URLSearchParams(window.location.search);
  navigate(params.get('view') || 'home');
})();
