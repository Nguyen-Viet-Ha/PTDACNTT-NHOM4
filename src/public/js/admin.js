// ============================================================================
// Admin Dashboard SPA - 5 Screens with RBAC Role Awareness (Mục 3.2.2)
// ============================================================================
let currentUser = null;
let currentTab = 'dashboard';
let cachedCategories = [];

const ROLE_VI = {
  ADMIN: 'Quản trị viên',
  EDITOR: 'Biên tập viên',
  STAFF: 'Nhân viên đơn hàng',
  CUSTOMER: 'Khách hàng',
};
const STATUS_VI = {
  PENDING: 'Chờ xác nhận',
  PACKING: 'Đang đóng gói',
  SHIPPING: 'Đang giao hàng',
  DELIVERED: 'Giao hàng thành công',
  CANCELLED: 'Đã hủy',
};

function fmtVnd(n) { return Number(n || 0).toLocaleString('vi-VN') + 'đ'; }
function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function toast(msg, type = 'ok') {
  const c = document.getElementById('adminToast');
  const d = document.createElement('div');
  d.className = `toast toast-${type}`;
  d.textContent = msg;
  c.appendChild(d);
  setTimeout(() => d.remove(), 3400);
}
async function api(url, opts = {}) {
  const cfg = { credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, ...opts };
  if (cfg.body && typeof cfg.body !== 'string') cfg.body = JSON.stringify(cfg.body);
  const res = await fetch(url, cfg);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Lỗi HTTP ${res.status}`);
  return data;
}
function openModal(title, html) {
  document.getElementById('modalTitle').textContent = title;
  document.getElementById('modalBody').innerHTML = html;
  document.getElementById('modalBackdrop').classList.remove('hidden');
}
function closeModal() {
  document.getElementById('modalBackdrop').classList.add('hidden');
}

async function adminLogout() {
  await api('/api/auth/logout', { method: 'POST' });
  window.location.href = '/';
}

// ---- TAB 1: DASHBOARD OVERVIEW ----
async function renderDashboard() {
  document.getElementById('pageTitle').textContent = 'Tổng quan vận hành hệ thống';
  const data = await api('/api/admin/dashboard');
  const k = data.kpis;
  document.getElementById('adminContent').innerHTML = `
    <div class="kpi-grid">
      <div class="kpi-card" style="border-left-color:#059669;"><small>Doanh thu đơn giao thành công</small><strong>${fmtVnd(k.revenue)}</strong></div>
      <div class="kpi-card" style="border-left-color:#D97706;"><small>Đơn hàng chờ xác nhận</small><strong>${k.pendingOrders} đơn</strong></div>
      <div class="kpi-card" style="border-left-color:#0284C7;"><small>Tổng đầu sách đang bán</small><strong>${k.totalBooks} đầu sách</strong></div>
      <div class="kpi-card" style="border-left-color:#D51C24;"><small>Tổng thành viên / Sắp hết kho</small><strong>${k.totalUsers} / ${k.lowStockCount}</strong></div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-head"><h2>Biểu đồ doanh thu theo danh mục sách</h2></div>
        <canvas id="revChart" width="540" height="230" style="width:100%;height:auto;"></canvas>
      </div>
      <div class="card">
        <div class="card-head"><h2>Cảnh báo đầu sách tồn kho thấp (≤ 5)</h2></div>
        ${data.lowStock.length === 0 ? '<p>Tồn kho toàn bộ đầu sách đang ổn định.</p>' : `
          <table class="tbl">
            <thead><tr><th>SKU</th><th>Tên sách</th><th>Tồn kho</th></tr></thead>
            <tbody>
              ${data.lowStock.map((b) => `
                <tr>
                  <td><code>${esc(b.MaSKU)}</code></td>
                  <td>${esc(b.TenSach)}</td>
                  <td><span class="badge ${b.TonKho === 0 ? 'b-err' : 'b-warn'}">${b.TonKho === 0 ? 'Hết hàng (0)' : b.TonKho + ' cuốn'}</span></td>
                </tr>
              `).join('')}
            </tbody>
          </table>`}
      </div>
    </div>

    <div class="card">
      <div class="card-head"><h2>Đơn hàng gần đây</h2></div>
      <table class="tbl">
        <thead><tr><th>Mã đơn</th><th>Khách nhận</th><th>Tổng tiền</th><th>Thanh toán</th><th>Trạng thái</th><th>Thời điểm</th></tr></thead>
        <tbody>
          ${data.recentOrders.map((o) => `
            <tr>
              <td><strong>${esc(o.MaDonCode)}</strong></td>
              <td>${esc(o.TenNguoiNhan)}</td>
              <td><strong>${fmtVnd(o.TongTien)}</strong></td>
              <td>${esc(o.PhuongThucTT)}</td>
              <td><span class="badge ${o.TrangThai === 'DELIVERED' ? 'b-ok' : o.TrangThai === 'CANCELLED' ? 'b-err' : 'b-warn'}">${STATUS_VI[o.TrangThai] || o.TrangThai}</span></td>
              <td>${esc(o.NgayDat)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;

  drawRevenueChart(data.revenueByCategory);
}

function drawRevenueChart(rows) {
  const cv = document.getElementById('revChart');
  if (!cv) return;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, cv.width, cv.height);
  const maxV = Math.max(100000, ...rows.map((r) => r.DoanhThu));
  const barW = 54, gap = 28, startX = 48, baseY = 188, maxH = 148;
  ctx.strokeStyle = '#E2E8F0';
  ctx.beginPath(); ctx.moveTo(startX - 10, baseY); ctx.lineTo(cv.width - 15, baseY); ctx.stroke();

  rows.forEach((r, i) => {
    const h = Math.max(6, (r.DoanhThu / maxV) * maxH);
    const x = startX + i * (barW + gap);
    const y = baseY - h;
    ctx.fillStyle = i % 2 === 0 ? '#D51C24' : '#0284C7';
    ctx.fillRect(x, y, barW, h);
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 11px Segoe UI';
    ctx.textAlign = 'center';
    ctx.fillText(Math.round(r.DoanhThu / 1000) + 'k', x + barW / 2, y - 6);
    ctx.fillStyle = '#475569';
    ctx.font = '11px Segoe UI';
    const lbl = r.TenDanhMuc.length > 10 ? r.TenDanhMuc.slice(0, 10) + '…' : r.TenDanhMuc;
    ctx.fillText(lbl, x + barW / 2, baseY + 18);
  });
}

// ---- TAB 2: BOOKS MANAGEMENT (US07 / TC07) ----
async function renderBooksAdmin() {
  document.getElementById('pageTitle').textContent = 'Quản lý kho & sản phẩm đầu sách';
  const [bRes, cRes] = await Promise.all([api('/api/admin/books'), api('/api/categories')]);
  cachedCategories = cRes.categories;
  const canEdit = ['ADMIN', 'EDITOR'].includes(currentUser.VaiTro);

  document.getElementById('adminContent').innerHTML = `
    <div class="card">
      <div class="card-head">
        <h2>Danh sách đầu sách (${bRes.books.length})</h2>
        ${canEdit ? `<button class="btn btn-primary" onclick="openBookModal()">+ Thêm đầu sách mới</button>` : ''}
      </div>
      <table class="tbl">
        <thead><tr><th>SKU</th><th>Tên sách</th><th>Danh mục / Độ tuổi</th><th>Giá ưu đãi</th><th>Tồn kho</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
        <tbody>
          ${bRes.books.map((b) => `
            <tr>
              <td><code>${esc(b.MaSKU)}</code></td>
              <td>
                <div style="display:flex;align-items:center;gap:10px;">
                  <img src="${esc(b.AnhBia || '/img/cover_manga_sky.jpg')}" alt="" style="width:36px;height:48px;object-fit:cover;border-radius:4px;border:1px solid #E2E8F0;" />
                  <div><strong>${esc(b.TenSach)}</strong><div style="font-size:12px;color:#64748B;">${esc(b.TacGia)}</div></div>
                </div>
              </td>
              <td>${esc(b.TenDanhMuc)}<div style="font-size:12px;color:#64748B;">Tuổi ${esc(b.NhomDoTuoi)}</div></td>
              <td><strong>${fmtVnd(b.GiaUuDai)}</strong></td>
              <td>
                <input type="number" min="0" value="${b.TonKho}" style="width:68px;padding:4px 6px;border:1px solid #CBD5E1;border-radius:6px;"
                  ${canEdit ? `onchange="quickUpdateStock(${b.MaSach}, this.value)"` : 'disabled'} />
              </td>
              <td>
                <span class="badge ${b.TonKho <= 0 ? 'b-err' : 'b-ok'}">${b.TonKho <= 0 ? 'Tạm hết hàng' : 'Đang bán'}</span>
              </td>
              <td>
                ${canEdit ? `<button class="btn btn-outline btn-sm" onclick='openBookModal(${JSON.stringify(b).replace(/'/g, "&#39;")})'>Sửa</button>
                <button class="btn btn-danger btn-sm" onclick="deleteBook(${b.MaSach})">Xóa</button>` : '—'}
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

async function quickUpdateStock(id, val) {
  try {
    await api(`/api/admin/books/${id}`, { method: 'PUT', body: { tonKho: Number(val) } });
    toast('Đã cập nhật tồn kho!');
    renderBooksAdmin();
  } catch (err) { toast(err.message, 'err'); }
}

function openBookModal(b = null) {
  const catOpts = cachedCategories.map((c) => `<option value="${c.MaDanhMuc}" ${b && b.MaDanhMuc === c.MaDanhMuc ? 'selected' : ''}>${esc(c.TenDanhMuc)}</option>`).join('');
  openModal(b ? `Cập nhật sách: ${b.TenSach}` : 'Thêm đầu sách mới', `
    <form id="bookForm">
      <div class="form-grid">
        <div class="fg"><label>Mã SKU *</label><input id="bfSku" required value="${b ? esc(b.MaSKU) : ''}" ${b ? 'disabled' : ''} placeholder="KD-NEW-01"/></div>
        <div class="fg"><label>Danh mục *</label><select id="bfCat">${catOpts}</select></div>
        <div class="fg"><label>Tên sách *</label><input id="bfTitle" required value="${b ? esc(b.TenSach) : ''}"/></div>
        <div class="fg"><label>Nhóm độ tuổi</label><select id="bfAge">${['0-6','6-11','11-15','15-18','18+'].map(a=>`<option value="${a}" ${b && b.NhomDoTuoi===a?'selected':''}>${a}</option>`).join('')}</select></div>
        <div class="fg"><label>Tác giả *</label><input id="bfAuthor" required value="${b ? esc(b.TacGia) : ''}"/></div>
        <div class="fg"><label>Tủ sách</label><input id="bfImprint" value="${b ? esc(b.TuSach) : 'Kim Đồng'}"/></div>
        <div class="fg"><label>Giá bìa (VNĐ) *</label><input id="bfPrice" type="number" required value="${b ? b.GiaBia : 50000}"/></div>
        <div class="fg"><label>Giá ưu đãi (VNĐ) *</label><input id="bfSale" type="number" required value="${b ? b.GiaUuDai : 45000}"/></div>
        <div class="fg"><label>Số lượng tồn kho *</label><input id="bfStock" type="number" min="0" required value="${b ? b.TonKho : 20}"/></div>
        <div class="fg"><label>Ảnh bìa sách</label>
          <select id="bfImg">
            ${[
              ['/img/cover_manga_sky.jpg', 'Manga Bầu trời (Doraemon)'],
              ['/img/cover_detective_kyoto.jpg', 'Trinh thám Kyoto (Holmes/Conan)'],
              ['/img/cover_manga_ocean.jpg', 'Manga Phiêu lưu (One Piece)'],
              ['/img/cover_manga_family.jpg', 'Manga Gia đình (Spy x Family / Shin)'],
              ['/img/cover_manga_fantasy.jpg', 'Manga Hành động / Kỳ ảo'],
              ['/img/cover_vn_nature.jpg', 'Văn học Việt Nam (Dế Mèn / Đất Rừng)'],
              ['/img/cover_vn_history.jpg', 'Lịch sử – Truyền thống'],
              ['/img/cover_ehon_whale.jpg', 'Ehon Cá Voi 0–6 tuổi'],
              ['/img/cover_ehon_animals.jpg', 'Ehon Khu rừng Đọc sách 0–6 tuổi'],
              ['/img/cover_wings_youth.jpg', 'Wings Books / Tuổi mới lớn'],
              ['/img/cover_scifi_space.jpg', '2045 Books / Khoa học Vũ trụ'],
              ['/img/cover_stem_mars.jpg', '2045 Books / Sao Hỏa & Công nghệ'],
              ['/img/cover_real_marnie.jpg', 'Bìa thật: Marnie Yêu Dấu'],
              ['/img/cover_real_hoahonganh.jpg', 'Bìa thật: Ngọn Đồi Hoa Hồng Anh'],
              ['/img/cover_real_chobay.jpg', 'Bìa thật: Có Một Con Chó Bay Qua Nóc Nhà'],
              ['/img/cover_real_nittitmit.jpg', 'Bìa thật: Nít Tít Mít'],
            ].map(([u, l]) => `<option value="${u}" ${b && b.AnhBia === u ? 'selected' : ''}>${l}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="fg"><label>Mô tả nội dung</label><textarea id="bfDesc" rows="3">${b ? esc(b.MoTa) : ''}</textarea></div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button type="button" class="btn btn-outline" onclick="closeModal()">Hủy</button>
        <button type="submit" class="btn btn-primary">Lưu đầu sách</button>
      </div>
    </form>
  `);
  document.getElementById('bookForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      maSKU: document.getElementById('bfSku').value,
      maDanhMuc: Number(document.getElementById('bfCat').value),
      tenSach: document.getElementById('bfTitle').value,
      nhomDoTuoi: document.getElementById('bfAge').value,
      tacGia: document.getElementById('bfAuthor').value,
      tuSach: document.getElementById('bfImprint').value,
      giaBia: Number(document.getElementById('bfPrice').value),
      giaUuDai: Number(document.getElementById('bfSale').value),
      tonKho: Number(document.getElementById('bfStock').value),
      anhBia: document.getElementById('bfImg').value,
      moTa: document.getElementById('bfDesc').value,
    };
    try {
      if (b) await api(`/api/admin/books/${b.MaSach}`, { method: 'PUT', body: payload });
      else await api('/api/admin/books', { method: 'POST', body: payload });
      toast('Lưu thông tin đầu sách thành công!');
      closeModal();
      renderBooksAdmin();
    } catch (err) { toast(err.message, 'err'); }
  });
}

async function deleteBook(id) {
  if (!confirm('Xác nhận xóa/ẩn đầu sách này?')) return;
  try {
    const res = await api(`/api/admin/books/${id}`, { method: 'DELETE' });
    toast(res.message);
    renderBooksAdmin();
  } catch (err) { toast(err.message, 'err'); }
}

// ---- TAB 3: CATEGORIES MANAGEMENT (US11 / TC11) ----
async function renderCategoriesAdmin() {
  document.getElementById('pageTitle').textContent = 'Quản lý danh mục sản phẩm';
  const { categories } = await api('/api/admin/categories');
  document.getElementById('adminContent').innerHTML = `
    <div class="card">
      <div class="card-head">
        <h2>Cây danh mục tủ sách (${categories.length})</h2>
        <button class="btn btn-primary" onclick="openCatModal()">+ Tạo danh mục mới</button>
      </div>
      <table class="tbl">
        <thead><tr><th>ID</th><th>Tên danh mục</th><th>Danh mục cha</th><th>Số đầu sách</th><th>Thứ tự</th><th>Thao tác</th></tr></thead>
        <tbody>
          ${categories.map((c) => `
            <tr>
              <td>#${c.MaDanhMuc}</td>
              <td><strong>${c.MaDanhMucCha ? '↳ ' : ''}${esc(c.TenDanhMuc)}</strong><div style="font-size:12px;color:#64748B;">${esc(c.MoTa)}</div></td>
              <td>${esc(c.TenDanhMucCha || '— (Cấp gốc)')}</td>
              <td><span class="badge b-info">${c.SoLuongSach} sách</span></td>
              <td>${c.ThuTu}</td>
              <td>
                <button class="btn btn-danger btn-sm" onclick="deleteCategory(${c.MaDanhMuc})">Xóa</button>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
  cachedCategories = categories;
}

function openCatModal() {
  const opts = cachedCategories.filter((c) => !c.MaDanhMucCha).map((c) => `<option value="${c.MaDanhMuc}">${esc(c.TenDanhMuc)}</option>`).join('');
  openModal('Tạo danh mục sách mới', `
    <form id="catForm">
      <div class="fg"><label>Tên danh mục *</label><input id="cfName" required placeholder="VD: Sách kỹ năng sống"/></div>
      <div class="fg"><label>Danh mục cha (tùy chọn)</label><select id="cfParent"><option value="">Không (Danh mục gốc)</option>${opts}</select></div>
      <div class="fg"><label>Mô tả</label><textarea id="cfDesc" rows="2"></textarea></div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button type="button" class="btn btn-outline" onclick="closeModal()">Hủy</button>
        <button type="submit" class="btn btn-primary">Tạo danh mục</button>
      </div>
    </form>
  `);
  document.getElementById('catForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/api/admin/categories', {
        method: 'POST',
        body: {
          tenDanhMuc: document.getElementById('cfName').value,
          maDanhMucCha: document.getElementById('cfParent').value || null,
          moTa: document.getElementById('cfDesc').value,
        },
      });
      toast('Tạo danh mục thành công!');
      closeModal();
      renderCategoriesAdmin();
    } catch (err) { toast(err.message, 'err'); }
  });
}

async function deleteCategory(id) {
  if (!confirm('Xác nhận xóa danh mục này? (Hệ thống tự động chặn nếu còn sách trực thuộc)')) return;
  try {
    const res = await api(`/api/admin/categories/${id}`, { method: 'DELETE' });
    toast(res.message);
    renderCategoriesAdmin();
  } catch (err) { toast(err.message, 'err'); }
}

// ---- TAB 4: ORDERS MANAGEMENT (US06 / TC06) ----
async function renderOrdersAdmin() {
  document.getElementById('pageTitle').textContent = 'Quản lý & xử lý đơn hàng';
  const { orders } = await api('/api/admin/orders');
  const nextMap = {
    PENDING: [['PACKING', 'Chuyển Đang đóng gói'], ['CANCELLED', 'Hủy đơn']],
    PACKING: [['SHIPPING', 'Chuyển Đang giao'], ['CANCELLED', 'Hủy đơn']],
    SHIPPING: [['DELIVERED', 'Xác nhận Giao thành công']],
    DELIVERED: [],
    CANCELLED: [],
  };

  document.getElementById('adminContent').innerHTML = `
    <div class="card">
      <div class="card-head"><h2>Danh sách đơn hàng (${orders.length})</h2></div>
      <table class="tbl">
        <thead><tr><th>Mã đơn</th><th>Khách hàng & Địa chỉ</th><th>Sản phẩm</th><th>Tổng tiền</th><th>Trạng thái</th><th>Cập nhật tiến trình</th></tr></thead>
        <tbody>
          ${orders.map((o) => `
            <tr>
              <td><strong>${esc(o.MaDonCode)}</strong><div style="font-size:12px;color:#64748B;">${esc(o.NgayDat)}</div></td>
              <td><strong>${esc(o.TenNguoiNhan)}</strong> (${esc(o.SoDienThoaiNhan)})<div style="font-size:12px;color:#64748B;">${esc(o.DiaChiGiao)}</div></td>
              <td>${o.Items.map((i) => `<div>${esc(i.TenSachLuu)} × ${i.SoLuong}</div>`).join('')}</td>
              <td><strong>${fmtVnd(o.TongTien)}</strong><div style="font-size:12px;color:#64748B;">${esc(o.PhuongThucTT)}</div></td>
              <td><span class="badge ${o.TrangThai === 'DELIVERED' ? 'b-ok' : o.TrangThai === 'CANCELLED' ? 'b-err' : 'b-warn'}">${STATUS_VI[o.TrangThai]}</span></td>
              <td>
                <div style="display:flex;flex-direction:column;gap:5px;">
                  ${(nextMap[o.TrangThai] || []).map(([st, lbl]) => `
                    <button class="btn btn-sm ${st === 'CANCELLED' ? 'btn-danger' : 'btn-success'}" onclick="changeOrderStatus(${o.MaDonHang}, '${st}')">${lbl}</button>
                  `).join('') || '<span style="color:#94A3B8;">Đã kết thúc</span>'}
                </div>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

async function changeOrderStatus(id, trangThai) {
  try {
    const res = await api(`/api/admin/orders/${id}/status`, { method: 'PUT', body: { trangThai } });
    toast(res.message);
    renderOrdersAdmin();
  } catch (err) { toast(err.message, 'err'); }
}

// ---- TAB 5: USERS & RBAC AUDIT LOG (US08 / TC08) ----
async function renderUsersAdmin() {
  document.getElementById('pageTitle').textContent = 'Quản lý người dùng & Phân quyền RBAC';
  const { users, auditLogs } = await api('/api/admin/users');
  document.getElementById('adminContent').innerHTML = `
    <div class="card">
      <div class="card-head"><h2>Danh sách tài khoản (${users.length})</h2></div>
      <table class="tbl">
        <thead><tr><th>Họ tên</th><th>Email</th><th>SĐT</th><th>Vai trò RBAC</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
        <tbody>
          ${users.map((u) => `
            <tr>
              <td><strong>${esc(u.HoTen)}</strong></td>
              <td>${esc(u.Email)}</td>
              <td>${esc(u.SoDienThoai)}</td>
              <td>
                <select onchange="updateUserRbac(${u.MaNguoiDung}, this.value, ${u.TrangThai})" style="padding:5px;border-radius:6px;border:1px solid #CBD5E1;">
                  ${['ADMIN','EDITOR','STAFF','CUSTOMER'].map(r => `<option value="${r}" ${u.VaiTro === r ? 'selected' : ''}>${ROLE_VI[r]}</option>`).join('')}
                </select>
              </td>
              <td><span class="badge ${u.TrangThai ? 'b-ok' : 'b-err'}">${u.TrangThai ? 'Hoạt động' : 'Đang khóa'}</span></td>
              <td>
                <button class="btn btn-sm ${u.TrangThai ? 'btn-danger' : 'btn-success'}" onclick="updateUserRbac(${u.MaNguoiDung}, '${u.VaiTro}', ${u.TrangThai ? 0 : 1})">
                  ${u.TrangThai ? 'Khóa TK' : 'Mở khóa'}
                </button>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>

    <div class="card">
      <div class="card-head"><h2>Nhật ký thay đổi phân quyền (US08 Audit Log)</h2></div>
      ${auditLogs.length === 0 ? '<p style="color:#64748B;">Chưa có lịch sử thay đổi phân quyền nào.</p>' : `
        <table class="tbl">
          <thead><tr><th>Thời gian</th><th>Người thực hiện</th><th>Tài khoản tác động</th><th>Chi tiết</th></tr></thead>
          <tbody>
            ${auditLogs.map((l) => `<tr><td>${esc(l.ThoiGian)}</td><td>${esc(l.TenNguoiThucHien)}</td><td>${esc(l.TenBiTacDong)}</td><td>${esc(l.ChiTiet)}</td></tr>`).join('')}
          </tbody>
        </table>`}
    </div>
  `;
}

async function updateUserRbac(id, vaiTro, trangThai) {
  try {
    const res = await api(`/api/admin/users/${id}`, { method: 'PUT', body: { vaiTro, trangThai } });
    toast(res.message);
    renderUsersAdmin();
  } catch (err) { toast(err.message, 'err'); renderUsersAdmin(); }
}

// ---- TAB 6: PROMOTIONS (US12) ----
async function renderPromosAdmin() {
  document.getElementById('pageTitle').textContent = 'Quản lý mã khuyến mãi';
  const { promos } = await api('/api/admin/promos');
  document.getElementById('adminContent').innerHTML = `
    <div class="card">
      <div class="card-head">
        <h2>Danh sách mã giảm giá (${promos.length})</h2>
        <button class="btn btn-primary" onclick="openPromoModal()">+ Tạo mã mới</button>
      </div>
      <table class="tbl">
        <thead><tr><th>Mã Code</th><th>Chương trình</th><th>Mức giảm</th><th>Đơn tối thiểu</th><th>Hiệu lực</th><th>Lượt dùng</th><th>Trạng thái</th></tr></thead>
        <tbody>
          ${promos.map((p) => `
            <tr>
              <td><strong><code>${esc(p.MaCode)}</code></strong></td>
              <td>${esc(p.TenChuongTrinh)}</td>
              <td>${p.LoaiGiam === 'PERCENT' ? p.GiaTriGiam + '%' : fmtVnd(p.GiaTriGiam)}</td>
              <td>${fmtVnd(p.DonToiThieu)}</td>
              <td>${esc(p.NgayBatDau)} → ${esc(p.NgayKetThuc)}</td>
              <td>${p.DaDung} / ${p.GioiHanLuot}</td>
              <td><span class="badge ${p.TrangThai ? 'b-ok' : 'b-err'}">${p.TrangThai ? 'Đang bật' : 'Đã tắt'}</span></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

function openPromoModal() {
  openModal('Tạo mã khuyến mãi mới', `
    <form id="promoForm">
      <div class="form-grid">
        <div class="fg"><label>Mã Code *</label><input id="pfCode" required placeholder="KIMDONG25"/></div>
        <div class="fg"><label>Loại giảm</label><select id="pfType"><option value="PERCENT">Phần trăm (%)</option><option value="FIXED">Số tiền cố định (VNĐ)</option></select></div>
        <div class="fg"><label>Giá trị giảm *</label><input id="pfVal" type="number" required value="15"/></div>
        <div class="fg"><label>Đơn tối thiểu (VNĐ)</label><input id="pfMin" type="number" value="100000"/></div>
        <div class="fg"><label>Ngày bắt đầu</label><input id="pfStart" type="date" value="2026-01-01"/></div>
        <div class="fg"><label>Ngày kết thúc</label><input id="pfEnd" type="date" value="2027-12-31"/></div>
      </div>
      <div class="fg"><label>Tên chương trình *</label><input id="pfName" required placeholder="Ưu đãi chào năm học mới"/></div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button type="button" class="btn btn-outline" onclick="closeModal()">Hủy</button>
        <button type="submit" class="btn btn-primary">Lưu mã</button>
      </div>
    </form>
  `);
  document.getElementById('promoForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/api/admin/promos', {
        method: 'POST',
        body: {
          maCode: document.getElementById('pfCode').value,
          tenChuongTrinh: document.getElementById('pfName').value,
          loaiGiam: document.getElementById('pfType').value,
          giaTriGiam: Number(document.getElementById('pfVal').value),
          donToiThieu: Number(document.getElementById('pfMin').value),
          ngayBatDau: document.getElementById('pfStart').value,
          ngayKetThuc: document.getElementById('pfEnd').value,
        },
      });
      toast('Tạo mã giảm giá thành công!');
      closeModal();
      renderPromosAdmin();
    } catch (err) { toast(err.message, 'err'); }
  });
}

// ---- TAB 7: REVIEWS MODERATION (US10) ----
async function renderReviewsAdmin() {
  document.getElementById('pageTitle').textContent = 'Kiểm duyệt đánh giá & bình luận';
  const { reviews } = await api('/api/admin/reviews');
  document.getElementById('adminContent').innerHTML = `
    <div class="card">
      <div class="card-head"><h2>Danh sách đánh giá độc giả (${reviews.length})</h2></div>
      <table class="tbl">
        <thead><tr><th>Sách</th><th>Độc giả</th><th>Sao</th><th>Nội dung</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
        <tbody>
          ${reviews.map((r) => `
            <tr>
              <td><strong>${esc(r.TenSach)}</strong></td>
              <td>${esc(r.HoTen)}</td>
              <td style="color:#D97706;">${'★'.repeat(r.SoSao)}</td>
              <td>${r.NoiDung}</td>
              <td><span class="badge ${r.TrangThai === 'APPROVED' ? 'b-ok' : 'b-err'}">${r.TrangThai === 'APPROVED' ? 'Hiển thị' : 'Đã ẩn'}</span></td>
              <td>
                <button class="btn btn-sm btn-outline" onclick="toggleReview(${r.MaDanhGia}, '${r.TrangThai === 'APPROVED' ? 'HIDDEN' : 'APPROVED'}')">
                  ${r.TrangThai === 'APPROVED' ? 'Ẩn' : 'Duyệt hiện'}
                </button>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

async function toggleReview(id, trangThai) {
  try {
    const res = await api(`/api/admin/reviews/${id}`, { method: 'PUT', body: { trangThai } });
    toast(res.message);
    renderReviewsAdmin();
  } catch (err) { toast(err.message, 'err'); }
}

// ---- ROUTER ----
async function switchTab(tab) {
  currentTab = tab;
  document.querySelectorAll('#sbNav button').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  try {
    if (tab === 'dashboard') await renderDashboard();
    else if (tab === 'books') await renderBooksAdmin();
    else if (tab === 'categories') await renderCategoriesAdmin();
    else if (tab === 'orders') await renderOrdersAdmin();
    else if (tab === 'users') await renderUsersAdmin();
    else if (tab === 'promos') await renderPromosAdmin();
    else if (tab === 'reviews') await renderReviewsAdmin();
  } catch (err) {
    document.getElementById('adminContent').innerHTML = `
      <div class="card" style="border-left:5px solid #DC2626;">
        <h3>Không có quyền truy cập chức năng này</h3>
        <p>${esc(err.message)}</p>
      </div>`;
  }
}

(async function initAdmin() {
  const { user } = await api('/api/auth/me');
  if (!user || !['ADMIN', 'EDITOR', 'STAFF'].includes(user.VaiTro)) {
    window.location.href = '/?view=login&next=/admin';
    return;
  }
  currentUser = user;
  document.getElementById('adminUserBadge').textContent = `${user.HoTen} • ${ROLE_VI[user.VaiTro]}`;
  switchTab('dashboard');
})();
