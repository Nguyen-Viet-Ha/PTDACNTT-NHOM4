// ============================================================================
// Admin RBAC-Protected REST APIs (US06, US07, US08, US11, US12 & TC07/08/11)
// ============================================================================
const {
  hashPassword,
  getCurrentUser,
  escapeHtml,
  ROLE_LABELS,
  ORDER_STATUS_LABELS,
  ALLOWED_ORDER_TRANSITIONS,
  normalizeOrderStatus,
} = require('../auth');

function checkRbac(req, res, db, allowedRoles, sendJson) {
  const user = getCurrentUser(req, db);
  if (!user) {
    sendJson(res, 401, { error: 'Vui lòng đăng nhập để truy cập khu vực quản trị.' });
    return null;
  }
  if (!allowedRoles.includes(user.VaiTro)) {
    sendJson(res, 403, {
      error: `Từ chối truy cập (HTTP 403): Vai trò "${ROLE_LABELS[user.VaiTro]}" không có quyền thực hiện chức năng này.`,
    });
    return null;
  }
  return user;
}

async function handleAdminApi(req, res, pathname, query, body, db, sendJson) {
  if (!pathname.startsWith('/api/admin')) return false;

  // ---- DASHBOARD OVERVIEW (ADMIN, EDITOR, STAFF) ----
  if (pathname === '/api/admin/dashboard' && req.method === 'GET') {
    const user = checkRbac(req, res, db, ['ADMIN', 'EDITOR', 'STAFF'], sendJson);
    if (!user) return true;

    const revenue = db.prepare("SELECT COALESCE(SUM(TongTien), 0) AS v FROM DonHang WHERE TrangThai = 'DELIVERED'").get().v;
    const pendingOrders = db.prepare("SELECT COUNT(*) AS c FROM DonHang WHERE TrangThai = 'PENDING'").get().c;
    const totalBooks = db.prepare('SELECT COUNT(*) AS c FROM Sach WHERE TrangThai = 1').get().c;
    const totalUsers = db.prepare('SELECT COUNT(*) AS c FROM NguoiDung').get().c;
    const lowStock = db.prepare('SELECT MaSach, MaSKU, TenSach, TonKho, GiaUuDai FROM Sach WHERE TrangThai = 1 AND TonKho <= 5 ORDER BY TonKho ASC LIMIT 8').all();
    const recentOrders = db.prepare(`
      SELECT d.MaDonHang, d.MaDonCode, d.TenNguoiNhan, d.TongTien, d.TrangThai, d.NgayDat, d.PhuongThucTT
      FROM DonHang d ORDER BY d.NgayDat DESC LIMIT 6
    `).all();
    const revenueByCategory = db.prepare(`
      SELECT c.TenDanhMuc, COALESCE(SUM(ct.ThanhTien), 0) AS DoanhThu, COALESCE(SUM(ct.SoLuong), 0) AS SoCuon
      FROM DanhMuc c
      LEFT JOIN Sach s ON c.MaDanhMuc = s.MaDanhMuc
      LEFT JOIN ChiTietDonHang ct ON s.MaSach = ct.MaSach
      LEFT JOIN DonHang d ON ct.MaDonHang = d.MaDonHang AND d.TrangThai != 'CANCELLED'
      GROUP BY c.MaDanhMuc
      ORDER BY DoanhThu DESC
      LIMIT 6
    `).all();
    const ordersByStatus = db.prepare('SELECT TrangThai, COUNT(*) AS SoLuong FROM DonHang GROUP BY TrangThai').all();

    return sendJson(res, 200, {
      kpis: { revenue, pendingOrders, totalBooks, totalUsers, lowStockCount: lowStock.length },
      lowStock,
      recentOrders,
      revenueByCategory,
      ordersByStatus,
    });
  }

  // ---- BOOKS CRUD (ADMIN, EDITOR — US07 / TC07) ----
  if (pathname === '/api/admin/books' && req.method === 'GET') {
    const user = checkRbac(req, res, db, ['ADMIN', 'EDITOR', 'STAFF'], sendJson);
    if (!user) return true;
    const books = db.prepare(`
      SELECT s.*, c.TenDanhMuc
      FROM Sach s LEFT JOIN DanhMuc c ON s.MaDanhMuc = c.MaDanhMuc
      ORDER BY s.MaSach DESC
    `).all();
    return sendJson(res, 200, { books });
  }

  if (pathname === '/api/admin/books' && req.method === 'POST') {
    const user = checkRbac(req, res, db, ['ADMIN', 'EDITOR'], sendJson);
    if (!user) return true;
    const sku = String(body.maSKU || '').trim();
    const ten = String(body.tenSach || '').trim();
    const maDanhMuc = Number(body.maDanhMuc || 0);
    const nhomDoTuoi = String(body.nhomDoTuoi || '6-11');
    const tacGia = String(body.tacGia || '').trim();
    const giaBia = Number(body.giaBia || 0);
    const giaUuDai = Number(body.giaUuDai || giaBia);
    const tonKho = Math.max(0, Number(body.tonKho ?? 0));

    if (!sku || !ten || !maDanhMuc || !tacGia || giaBia <= 0) {
      return sendJson(res, 400, { error: 'Vui lòng nhập đầy đủ mã SKU, tên sách, danh mục, tác giả và giá bìa.' });
    }
    const dup = db.prepare('SELECT MaSach FROM Sach WHERE MaSKU = ?').get(sku);
    if (dup) return sendJson(res, 409, { error: `Mã SKU "${sku}" đã tồn tại.` });

    const info = db.prepare(`
      INSERT INTO Sach (
        MaSKU, TenSach, MaDanhMuc, NhomDoTuoi, TuSach, TacGia, DichGia,
        GiaBia, GiaUuDai, TonKho, KhuonKho, SoTrang, LoaiBia, TrongLuongGram,
        NgayXuatBan, MoTa, MauBia, AnhBia, NoiBat, TrangThai
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `).run(
      escapeHtml(sku), escapeHtml(ten), maDanhMuc, nhomDoTuoi,
      escapeHtml(body.tuSach || 'Kim Đồng'), escapeHtml(tacGia), escapeHtml(body.dichGia || ''),
      giaBia, giaUuDai, tonKho, escapeHtml(body.khuonKho || '13 x 19 cm'),
      Number(body.soTrang || 180), escapeHtml(body.loaiBia || 'Bìa mềm'),
      Number(body.trongLuongGram || 220), String(body.ngayXuatBan || '2026-10-01'),
      escapeHtml(body.moTa || ''), String(body.mauBia || '#D51C24'),
      String(body.anhBia || '/img/cover_manga_sky.jpg'), body.noiBat ? 1 : 0
    );
    const book = db.prepare('SELECT * FROM Sach WHERE MaSach = ?').get(info.lastInsertRowid);
    return sendJson(res, 201, { message: 'Thêm đầu sách mới thành công.', book });
  }

  const adminBookMatch = pathname.match(/^\/api\/admin\/books\/(\d+)$/);
  if (adminBookMatch && req.method === 'PUT') {
    const user = checkRbac(req, res, db, ['ADMIN', 'EDITOR'], sendJson);
    if (!user) return true;
    const id = Number(adminBookMatch[1]);
    const old = db.prepare('SELECT * FROM Sach WHERE MaSach = ?').get(id);
    if (!old) return sendJson(res, 404, { error: 'Không tìm thấy đầu sách.' });

    const tonKho = body.tonKho !== undefined ? Math.max(0, Number(body.tonKho)) : old.TonKho;
    db.prepare(`
      UPDATE Sach SET
        TenSach = ?, MaDanhMuc = ?, NhomDoTuoi = ?, TuSach = ?, TacGia = ?, DichGia = ?,
        GiaBia = ?, GiaUuDai = ?, TonKho = ?, KhuonKho = ?, SoTrang = ?, LoaiBia = ?,
        MoTa = ?, MauBia = ?, AnhBia = ?, NoiBat = ?, TrangThai = ?
      WHERE MaSach = ?
    `).run(
      escapeHtml(body.tenSach ?? old.TenSach),
      Number(body.maDanhMuc ?? old.MaDanhMuc),
      String(body.nhomDoTuoi ?? old.NhomDoTuoi),
      escapeHtml(body.tuSach ?? old.TuSach),
      escapeHtml(body.tacGia ?? old.TacGia),
      escapeHtml(body.dichGia ?? old.DichGia),
      Number(body.giaBia ?? old.GiaBia),
      Number(body.giaUuDai ?? old.GiaUuDai),
      tonKho,
      escapeHtml(body.khuonKho ?? old.KhuonKho),
      Number(body.soTrang ?? old.SoTrang),
      escapeHtml(body.loaiBia ?? old.LoaiBia),
      escapeHtml(body.moTa ?? old.MoTa),
      String(body.mauBia ?? old.MauBia),
      String(body.anhBia ?? old.AnhBia),
      body.noiBat !== undefined ? (body.noiBat ? 1 : 0) : old.NoiBat,
      body.trangThai !== undefined ? (body.trangThai ? 1 : 0) : old.TrangThai,
      id
    );
    const updated = db.prepare('SELECT * FROM Sach WHERE MaSach = ?').get(id);
    return sendJson(res, 200, { message: 'Cập nhật đầu sách thành công.', book: updated });
  }

  if (adminBookMatch && req.method === 'DELETE') {
    const user = checkRbac(req, res, db, ['ADMIN', 'EDITOR'], sendJson);
    if (!user) return true;
    const id = Number(adminBookMatch[1]);
    const inOrders = db.prepare('SELECT COUNT(*) AS c FROM ChiTietDonHang WHERE MaSach = ?').get(id).c;
    if (inOrders > 0) {
      db.prepare('UPDATE Sach SET TrangThai = 0 WHERE MaSach = ?').run(id);
      return sendJson(res, 200, { message: 'Sách đã phát sinh đơn hàng nên được chuyển sang trạng thái ẩn để bảo toàn lịch sử.' });
    }
    db.prepare('DELETE FROM Sach WHERE MaSach = ?').run(id);
    return sendJson(res, 200, { message: 'Đã xóa đầu sách khỏi hệ thống.' });
  }

  // ---- CATEGORIES CRUD + STRICT NON-EMPTY DELETE GUARD (US11 / TC11) ----
  if (pathname === '/api/admin/categories' && req.method === 'GET') {
    const user = checkRbac(req, res, db, ['ADMIN', 'EDITOR'], sendJson);
    if (!user) return true;
    const categories = db.prepare(`
      SELECT c.*, p.TenDanhMuc AS TenDanhMucCha,
        (SELECT COUNT(*) FROM Sach s WHERE s.MaDanhMuc = c.MaDanhMuc) AS SoLuongSach
      FROM DanhMuc c
      LEFT JOIN DanhMuc p ON c.MaDanhMucCha = p.MaDanhMuc
      ORDER BY c.ThuTu ASC, c.MaDanhMuc ASC
    `).all();
    return sendJson(res, 200, { categories });
  }

  if (pathname === '/api/admin/categories' && req.method === 'POST') {
    const user = checkRbac(req, res, db, ['ADMIN', 'EDITOR'], sendJson);
    if (!user) return true;
    const ten = String(body.tenDanhMuc || '').trim();
    const slug = String(body.duongDan || '').trim() || ten.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (!ten) return sendJson(res, 400, { error: 'Vui lòng nhập tên danh mục.' });
    const dup = db.prepare('SELECT MaDanhMuc FROM DanhMuc WHERE DuongDan = ?').get(slug);
    if (dup) return sendJson(res, 409, { error: 'Đường dẫn danh mục đã tồn tại.' });

    const info = db.prepare(`
      INSERT INTO DanhMuc (TenDanhMuc, DuongDan, MoTa, MaDanhMucCha, ThuTu, TrangThai)
      VALUES (?, ?, ?, ?, ?, 1)
    `).run(escapeHtml(ten), slug, escapeHtml(body.moTa || ''), body.maDanhMucCha ? Number(body.maDanhMucCha) : null, Number(body.thuTu || 0));
    const cat = db.prepare('SELECT * FROM DanhMuc WHERE MaDanhMuc = ?').get(info.lastInsertRowid);
    return sendJson(res, 201, { message: 'Tạo danh mục mới thành công.', category: cat });
  }

  const adminCatMatch = pathname.match(/^\/api\/admin\/categories\/(\d+)$/);
  if (adminCatMatch && req.method === 'PUT') {
    const user = checkRbac(req, res, db, ['ADMIN', 'EDITOR'], sendJson);
    if (!user) return true;
    const id = Number(adminCatMatch[1]);
    const old = db.prepare('SELECT * FROM DanhMuc WHERE MaDanhMuc = ?').get(id);
    if (!old) return sendJson(res, 404, { error: 'Không tìm thấy danh mục.' });
    db.prepare(`
      UPDATE DanhMuc SET TenDanhMuc = ?, MoTa = ?, MaDanhMucCha = ?, ThuTu = ?, TrangThai = ?
      WHERE MaDanhMuc = ?
    `).run(
      escapeHtml(body.tenDanhMuc ?? old.TenDanhMuc),
      escapeHtml(body.moTa ?? old.MoTa),
      body.maDanhMucCha !== undefined ? (body.maDanhMucCha ? Number(body.maDanhMucCha) : null) : old.MaDanhMucCha,
      Number(body.thuTu ?? old.ThuTu),
      body.trangThai !== undefined ? (body.trangThai ? 1 : 0) : old.TrangThai,
      id
    );
    return sendJson(res, 200, { message: 'Cập nhật danh mục thành công.' });
  }

  if (adminCatMatch && req.method === 'DELETE') {
    const user = checkRbac(req, res, db, ['ADMIN', 'EDITOR'], sendJson);
    if (!user) return true;
    const id = Number(adminCatMatch[1]);
    // Strict guard (TC11): Prevent deleting category that has books or child categories
    const bookCount = db.prepare('SELECT COUNT(*) AS c FROM Sach WHERE MaDanhMuc = ?').get(id).c;
    if (bookCount > 0) {
      return sendJson(res, 400, {
        error: `Không thể xóa danh mục này vì đang chứa ${bookCount} đầu sách trực thuộc. Vui lòng chuyển sách sang danh mục khác hoặc chọn ẩn danh mục.`,
      });
    }
    const childCount = db.prepare('SELECT COUNT(*) AS c FROM DanhMuc WHERE MaDanhMucCha = ?').get(id).c;
    if (childCount > 0) {
      return sendJson(res, 400, { error: `Không thể xóa danh mục cha vì đang có ${childCount} danh mục con trực thuộc.` });
    }
    db.prepare('DELETE FROM DanhMuc WHERE MaDanhMuc = ?').run(id);
    return sendJson(res, 200, { message: 'Đã xóa danh mục thành công.' });
  }

  // ---- ORDERS MANAGEMENT (ADMIN, STAFF — US06 / TC06) ----
  if (pathname === '/api/admin/orders' && req.method === 'GET') {
    const user = checkRbac(req, res, db, ['ADMIN', 'STAFF'], sendJson);
    if (!user) return true;
    const status = String(query.status || '').trim();
    let sql = `
      SELECT d.*, nd.Email AS EmailKhach
      FROM DonHang d LEFT JOIN NguoiDung nd ON d.MaNguoiDung = nd.MaNguoiDung
    `;
    const params = [];
    if (status) {
      sql += ' WHERE d.TrangThai = ?';
      params.push(status);
    }
    sql += ' ORDER BY d.NgayDat DESC';
    const orders = db.prepare(sql).all(...params);
    const getItems = db.prepare('SELECT * FROM ChiTietDonHang WHERE MaDonHang = ?');
    for (const o of orders) {
      o.Items = getItems.all(o.MaDonHang);
      o.TrangThaiText = ORDER_STATUS_LABELS[o.TrangThai] || o.TrangThai;
    }
    return sendJson(res, 200, { orders });
  }

  const adminOrdStatusMatch = pathname.match(/^\/api\/admin\/orders\/(\d+)\/status$/);
  if (adminOrdStatusMatch && ['PUT', 'PATCH'].includes(req.method)) {
    const user = checkRbac(req, res, db, ['ADMIN', 'STAFF'], sendJson);
    if (!user) return true;
    const orderId = Number(adminOrdStatusMatch[1]);
    const nextStatus = normalizeOrderStatus(body.trangThai || body.status);
    const order = db.prepare('SELECT * FROM DonHang WHERE MaDonHang = ?').get(orderId);
    if (!order) return sendJson(res, 404, { error: 'Không tìm thấy đơn hàng.' });

    const allowed = ALLOWED_ORDER_TRANSITIONS[order.TrangThai] || [];
    if (!allowed.includes(nextStatus)) {
      return sendJson(res, 400, {
        error: `Không thể chuyển trạng thái từ "${ORDER_STATUS_LABELS[order.TrangThai]}" sang "${ORDER_STATUS_LABELS[nextStatus] || nextStatus}".`,
      });
    }

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare("UPDATE DonHang SET TrangThai = ?, NgayCapNhat = datetime('now', 'localtime') WHERE MaDonHang = ?").run(nextStatus, orderId);
      if (nextStatus === 'CANCELLED') {
        const items = db.prepare('SELECT MaSach, SoLuong FROM ChiTietDonHang WHERE MaDonHang = ?').all(orderId);
        const restore = db.prepare('UPDATE Sach SET TonKho = TonKho + ?, DaBan = MAX(0, DaBan - ?) WHERE MaSach = ?');
        for (const it of items) restore.run(it.SoLuong, it.SoLuong, it.MaSach);
      }
      db.exec('COMMIT');
      return sendJson(res, 200, {
        message: `Đã cập nhật đơn ${order.MaDonCode} sang trạng thái "${ORDER_STATUS_LABELS[nextStatus]}".`,
        trangThai: nextStatus,
      });
    } catch (err) {
      db.exec('ROLLBACK');
      return sendJson(res, 500, { error: 'Lỗi cập nhật trạng thái: ' + err.message });
    }
  }

  // ---- USERS & RBAC AUDIT LOG (ADMIN ONLY — US08 / TC08) ----
  if (pathname === '/api/admin/users' && req.method === 'GET') {
    const user = checkRbac(req, res, db, ['ADMIN'], sendJson);
    if (!user) return true;
    const users = db.prepare(`
      SELECT u.MaNguoiDung, u.HoTen, u.Email, u.SoDienThoai, u.DiaChi, u.VaiTro, u.TrangThai, u.NgayTao,
        (SELECT COUNT(*) FROM DonHang d WHERE d.MaNguoiDung = u.MaNguoiDung) AS SoDonHang
      FROM NguoiDung u ORDER BY u.MaNguoiDung ASC
    `).all();
    const auditLogs = db.prepare(`
      SELECT l.*, u1.HoTen AS TenBiTacDong, u2.HoTen AS TenNguoiThucHien
      FROM LichSuPhanQuyen l
      LEFT JOIN NguoiDung u1 ON l.MaNguoiBiTacDong = u1.MaNguoiDung
      LEFT JOIN NguoiDung u2 ON l.MaNguoiThucHien = u2.MaNguoiDung
      ORDER BY l.ThoiGian DESC LIMIT 20
    `).all();
    return sendJson(res, 200, { users, auditLogs });
  }

  const adminUserMatch = pathname.match(/^\/api\/admin\/users\/(\d+)$/);
  if (adminUserMatch && req.method === 'PUT') {
    const actor = checkRbac(req, res, db, ['ADMIN'], sendJson);
    if (!actor) return true;
    const targetId = Number(adminUserMatch[1]);
    const target = db.prepare('SELECT * FROM NguoiDung WHERE MaNguoiDung = ?').get(targetId);
    if (!target) return sendJson(res, 404, { error: 'Không tìm thấy tài khoản.' });

    const newRole = body.vaiTro && ['ADMIN', 'EDITOR', 'STAFF', 'CUSTOMER'].includes(body.vaiTro) ? body.vaiTro : target.VaiTro;
    const newStatus = body.trangThai !== undefined ? (body.trangThai ? 1 : 0) : target.TrangThai;

    if (targetId === actor.MaNguoiDung && (newRole !== 'ADMIN' || newStatus !== 1)) {
      return sendJson(res, 400, { error: 'Không thể tự hạ quyền hoặc tự khóa chính tài khoản quản trị đang đăng nhập.' });
    }

    db.prepare('UPDATE NguoiDung SET VaiTro = ?, TrangThai = ? WHERE MaNguoiDung = ?').run(newRole, newStatus, targetId);
    const changes = [];
    if (newRole !== target.VaiTro) changes.push(`Vai trò: ${target.VaiTro} → ${newRole}`);
    if (newStatus !== target.TrangThai) changes.push(`Trạng thái: ${newStatus ? 'Mở khóa' : 'Khóa'}`);
    if (changes.length > 0) {
      db.prepare('INSERT INTO LichSuPhanQuyen (MaNguoiBiTacDong, MaNguoiThucHien, HanhDong, ChiTiet) VALUES (?, ?, ?, ?)')
        .run(targetId, actor.MaNguoiDung, 'Cập nhật phân quyền/trạng thái', changes.join('; '));
    }
    return sendJson(res, 200, { message: 'Cập nhật tài khoản và ghi nhật ký phân quyền thành công.' });
  }

  // ---- PROMOTIONS CRUD (ADMIN, EDITOR — US12) ----
  if (pathname === '/api/admin/promos' && req.method === 'GET') {
    const user = checkRbac(req, res, db, ['ADMIN', 'EDITOR'], sendJson);
    if (!user) return true;
    const promos = db.prepare('SELECT * FROM KhuyenMai ORDER BY MaKhuyenMai DESC').all();
    return sendJson(res, 200, { promos });
  }

  if (pathname === '/api/admin/promos' && req.method === 'POST') {
    const user = checkRbac(req, res, db, ['ADMIN', 'EDITOR'], sendJson);
    if (!user) return true;
    const code = String(body.maCode || '').trim().toUpperCase();
    const ten = String(body.tenChuongTrinh || '').trim();
    const loai = body.loaiGiam === 'FIXED' ? 'FIXED' : 'PERCENT';
    const val = Number(body.giaTriGiam || 0);
    if (!code || !ten || val <= 0) return sendJson(res, 400, { error: 'Vui lòng nhập đầy đủ mã, tên chương trình và giá trị giảm.' });
    const dup = db.prepare('SELECT MaKhuyenMai FROM KhuyenMai WHERE MaCode = ? COLLATE NOCASE').get(code);
    if (dup) return sendJson(res, 409, { error: `Mã khuyến mãi "${code}" đã tồn tại.` });

    db.prepare(`
      INSERT INTO KhuyenMai (MaCode, TenChuongTrinh, LoaiGiam, GiaTriGiam, GiamToiDa, DonToiThieu, NgayBatDau, NgayKetThuc, GioiHanLuot, TrangThai)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `).run(
      escapeHtml(code), escapeHtml(ten), loai, val,
      body.giamToiDa ? Number(body.giamToiDa) : null,
      Number(body.donToiThieu || 0),
      String(body.ngayBatDau || '2026-01-01'),
      String(body.ngayKetThuc || '2027-12-31'),
      Number(body.gioiHanLuot || 100)
    );
    return sendJson(res, 201, { message: `Tạo mã khuyến mãi ${code} thành công.` });
  }

  const adminPromoMatch = pathname.match(/^\/api\/admin\/promos\/(\d+)$/);
  if (adminPromoMatch && req.method === 'DELETE') {
    const user = checkRbac(req, res, db, ['ADMIN', 'EDITOR'], sendJson);
    if (!user) return true;
    const id = Number(adminPromoMatch[1]);
    db.prepare('UPDATE KhuyenMai SET TrangThai = 0 WHERE MaKhuyenMai = ?').run(id);
    return sendJson(res, 200, { message: 'Đã ngừng kích hoạt mã khuyến mãi.' });
  }

  // ---- REVIEWS MODERATION (ADMIN, EDITOR — US10) ----
  if (pathname === '/api/admin/reviews' && req.method === 'GET') {
    const user = checkRbac(req, res, db, ['ADMIN', 'EDITOR'], sendJson);
    if (!user) return true;
    const reviews = db.prepare(`
      SELECT dg.*, s.TenSach, nd.HoTen, nd.Email
      FROM DanhGia dg
      JOIN Sach s ON dg.MaSach = s.MaSach
      JOIN NguoiDung nd ON dg.MaNguoiDung = nd.MaNguoiDung
      ORDER BY dg.NgayTao DESC
    `).all();
    return sendJson(res, 200, { reviews });
  }

  const adminRevMatch = pathname.match(/^\/api\/admin\/reviews\/(\d+)$/);
  if (adminRevMatch && req.method === 'PUT') {
    const user = checkRbac(req, res, db, ['ADMIN', 'EDITOR'], sendJson);
    if (!user) return true;
    const id = Number(adminRevMatch[1]);
    const st = ['APPROVED', 'HIDDEN'].includes(body.trangThai) ? body.trangThai : 'APPROVED';
    db.prepare('UPDATE DanhGia SET TrangThai = ? WHERE MaDanhGia = ?').run(st, id);
    return sendJson(res, 200, { message: st === 'APPROVED' ? 'Đã duyệt hiển thị bình luận.' : 'Đã ẩn bình luận.' });
  }

  return false;
}

module.exports = { handleAdminApi };
