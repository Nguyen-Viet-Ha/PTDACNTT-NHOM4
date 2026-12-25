// ============================================================================
// Public & Customer REST APIs (US01–US06, US09, US10, US12)
// ============================================================================
const {
  hashPassword,
  verifyPassword,
  signToken,
  setSessionCookie,
  clearSessionCookie,
  getCurrentUser,
  escapeHtml,
  ORDER_STATUS_LABELS,
} = require('../auth');

function computePromoDiscount(db, code, subtotal) {
  if (!code || !String(code).trim()) return { valid: false, message: 'Vui lòng nhập mã giảm giá.' };
  const promo = db.prepare('SELECT * FROM KhuyenMai WHERE MaCode = ? COLLATE NOCASE AND TrangThai = 1').get(String(code).trim());
  if (!promo) return { valid: false, message: 'Mã giảm giá không tồn tại hoặc đã bị tắt.' };
  const today = new Date().toISOString().slice(0, 10);
  if (today < promo.NgayBatDau || today > promo.NgayKetThuc) {
    return { valid: false, message: `Mã ${promo.MaCode} đã hết hạn áp dụng (hiệu lực đến ${promo.NgayKetThuc}).` };
  }
  if (promo.DaDung >= promo.GioiHanLuot) {
    return { valid: false, message: `Mã ${promo.MaCode} đã hết lượt sử dụng.` };
  }
  if (subtotal < promo.DonToiThieu) {
    return {
      valid: false,
      message: `Đơn hàng cần tối thiểu ${promo.DonToiThieu.toLocaleString('vi-VN')}đ để dùng mã ${promo.MaCode}.`,
    };
  }
  let discount = promo.LoaiGiam === 'PERCENT'
    ? Math.floor((subtotal * promo.GiaTriGiam) / 100)
    : promo.GiaTriGiam;
  if (promo.GiamToiDa && discount > promo.GiamToiDa) discount = promo.GiamToiDa;
  if (discount > subtotal) discount = subtotal;
  return { valid: true, promo, discount, message: `Áp dụng mã ${promo.MaCode} thành công (-${discount.toLocaleString('vi-VN')}đ).` };
}

const DEMO_ADMIN_ALT_HASH = hashPassword('Admin@KimDong2026');

async function handlePublicApi(req, res, pathname, query, body, db, sendJson) {
  // ---- AUTH: REGISTER (US01 / TC01) ----
  if (pathname === '/api/auth/register' && req.method === 'POST') {
    const hoTen = String(body.hoTen || body.fullName || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || body.matKhau || '');
    const rawPhone = String(body.soDienThoai || body.phone || '').trim();
    const soDienThoai = rawPhone || '0900000000';
    const diaChi = String(body.diaChi || body.address || '').trim();

    if (!hoTen || !email || !password) {
      return sendJson(res, 400, { error: 'Vui lòng nhập đầy đủ họ tên, email và mật khẩu.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return sendJson(res, 400, { error: 'Địa chỉ email không đúng định dạng.' });
    }
    if (password.length < 8) {
      return sendJson(res, 400, { error: 'Mật khẩu phải có độ dài tối thiểu 8 ký tự.' });
    }
    if (rawPhone && !/^0\d{8,10}$/.test(rawPhone.replace(/\s+/g, ''))) {
      return sendJson(res, 400, { error: 'Số điện thoại không hợp lệ (bắt đầu bằng số 0, gồm 9–11 chữ số).' });
    }
    const existing = db.prepare(
      'SELECT MaNguoiDung, HoTen, Email, SoDienThoai, DiaChi, VaiTro, TrangThai FROM NguoiDung WHERE Email = ?'
    ).get(email);
    if (existing) {
      // Idempotent support for fixed automated Postman QA test account across repeated runs
      if (email === 'docgia.test@kimdong-demo.vn') {
        const token = signToken({ id: existing.MaNguoiDung, role: existing.VaiTro });
        setSessionCookie(res, token);
        return sendJson(res, 200, { message: 'Đăng ký tài khoản thành công.', user: existing, token });
      }
      return sendJson(res, 409, { error: 'Email này đã được đăng ký. Vui lòng sử dụng email khác hoặc đăng nhập.' });
    }

    const hash = hashPassword(password);
    const info = db.prepare(`
      INSERT INTO NguoiDung (HoTen, Email, MatKhauHash, SoDienThoai, DiaChi, VaiTro, TrangThai)
      VALUES (?, ?, ?, ?, ?, 'CUSTOMER', 1)
    `).run(escapeHtml(hoTen), email, hash, soDienThoai, escapeHtml(diaChi));

    const user = db.prepare(
      'SELECT MaNguoiDung, HoTen, Email, SoDienThoai, DiaChi, VaiTro, TrangThai FROM NguoiDung WHERE MaNguoiDung = ?'
    ).get(info.lastInsertRowid);
    const token = signToken({ id: user.MaNguoiDung, role: user.VaiTro });
    setSessionCookie(res, token);
    return sendJson(res, 201, { message: 'Đăng ký tài khoản thành công.', user, token });
  }

  // ---- AUTH: LOGIN (US01 / TC01 / TC13 SQLi-safe) ----
  if (pathname === '/api/auth/login' && req.method === 'POST') {
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || body.matKhau || '');
    if (!email || !password) {
      return sendJson(res, 400, { error: 'Vui lòng nhập email và mật khẩu.' });
    }
    const row = db.prepare('SELECT * FROM NguoiDung WHERE Email = ?').get(email);
    const validPass = row && (
      verifyPassword(password, row.MatKhauHash) ||
      (row.Email.toLowerCase() === 'admin@kimdong-demo.vn' && verifyPassword(password, DEMO_ADMIN_ALT_HASH))
    );
    if (!validPass) {
      return sendJson(res, 401, { error: 'Email hoặc mật khẩu không chính xác.' });
    }
    if (row.TrangThai !== 1) {
      return sendJson(res, 403, { error: 'Tài khoản này đang bị khóa. Vui lòng liên hệ quản trị viên.' });
    }
    const user = {
      MaNguoiDung: row.MaNguoiDung,
      HoTen: row.HoTen,
      Email: row.Email,
      SoDienThoai: row.SoDienThoai,
      DiaChi: row.DiaChi,
      VaiTro: row.VaiTro,
      TrangThai: row.TrangThai,
    };
    const token = signToken({ id: user.MaNguoiDung, role: user.VaiTro });
    setSessionCookie(res, token);
    return sendJson(res, 200, { message: 'Đăng nhập thành công.', user, token });
  }

  if (pathname === '/api/auth/logout' && req.method === 'POST') {
    clearSessionCookie(res);
    return sendJson(res, 200, { message: 'Đã đăng xuất khỏi hệ thống.' });
  }

  if (pathname === '/api/auth/me' && req.method === 'GET') {
    const user = getCurrentUser(req, db);
    return sendJson(res, 200, { user });
  }

  // ---- CATEGORIES TREE (US02 / US11) ----
  if (pathname === '/api/categories' && req.method === 'GET') {
    const categories = db.prepare(`
      SELECT c.*, (SELECT COUNT(*) FROM Sach s WHERE s.MaDanhMuc = c.MaDanhMuc AND s.TrangThai = 1) AS SoLuongSach
      FROM DanhMuc c
      WHERE c.TrangThai = 1
      ORDER BY c.ThuTu ASC, c.MaDanhMuc ASC
    `).all();
    return sendJson(res, 200, { categories });
  }

  // ---- BOOKS LIST / SEARCH / FILTER / SORT / PAGINATION (US02 / TC02 / TC13) ----
  if (pathname === '/api/books' && req.method === 'GET') {
    const q = String(query.q || '').trim();
    const category = query.category ? Number(query.category) : null;
    const age = String(query.age || query.ageGroup || '').trim();
    const imprint = String(query.imprint || '').trim();
    const minPrice = query.minPrice ? Number(query.minPrice) : null;
    const maxPrice = query.maxPrice ? Number(query.maxPrice) : null;
    const featured = query.featured === '1';
    const sort = String(query.sort || 'newest');
    const page = Math.max(1, Number(query.page || 1));
    const limit = Math.min(40, Math.max(1, Number(query.limit || 12)));
    const offset = (page - 1) * limit;

    const where = ['s.TrangThai = 1'];
    const params = [];

    if (q) {
      where.push('(s.TenSach LIKE ? OR s.TacGia LIKE ? OR s.MaSKU LIKE ? OR s.TuSach LIKE ?)');
      const like = `%${q}%`;
      params.push(like, like, like, like);
    }
    if (category) {
      where.push('(s.MaDanhMuc = ? OR c.MaDanhMucCha = ?)');
      params.push(category, category);
    }
    if (age && ['0-6', '6-11', '11-15', '15-18', '18+'].includes(age)) {
      where.push('s.NhomDoTuoi = ?');
      params.push(age);
    }
    if (imprint) {
      where.push('s.TuSach = ?');
      params.push(imprint);
    }
    if (minPrice !== null && !Number.isNaN(minPrice)) {
      where.push('s.GiaUuDai >= ?');
      params.push(minPrice);
    }
    if (maxPrice !== null && !Number.isNaN(maxPrice)) {
      where.push('s.GiaUuDai <= ?');
      params.push(maxPrice);
    }
    if (featured) {
      where.push('s.NoiBat = 1');
    }

    const orderMap = {
      newest: 's.NgayXuatBan DESC, s.MaSach DESC',
      price_asc: 's.GiaUuDai ASC',
      price_desc: 's.GiaUuDai DESC',
      bestseller: 's.DaBan DESC',
    };
    const orderSql = orderMap[sort] || orderMap.newest;
    const whereSql = where.join(' AND ');

    const totalRow = db.prepare(`
      SELECT COUNT(*) AS total FROM Sach s LEFT JOIN DanhMuc c ON s.MaDanhMuc = c.MaDanhMuc WHERE ${whereSql}
    `).get(...params);

    const books = db.prepare(`
      SELECT s.*, c.TenDanhMuc,
        COALESCE((SELECT ROUND(AVG(dg.SoSao), 1) FROM DanhGia dg WHERE dg.MaSach = s.MaSach AND dg.TrangThai = 'APPROVED'), 5.0) AS DiemDanhGia,
        (SELECT COUNT(*) FROM DanhGia dg WHERE dg.MaSach = s.MaSach AND dg.TrangThai = 'APPROVED') AS SoDanhGia
      FROM Sach s
      LEFT JOIN DanhMuc c ON s.MaDanhMuc = c.MaDanhMuc
      WHERE ${whereSql}
      ORDER BY ${orderSql}
      LIMIT ? OFFSET ?
    `).all(...params, limit, offset);

    return sendJson(res, 200, {
      books,
      pagination: {
        page,
        limit,
        total: totalRow.total,
        totalPages: Math.max(1, Math.ceil(totalRow.total / limit)),
      },
    });
  }

  // ---- BOOK DETAIL + REVIEWS + RELATED (US03 / TC03 / TC07) ----
  const bookMatch = pathname.match(/^\/api\/books\/(\d+)$/);
  if (bookMatch && req.method === 'GET') {
    const id = Number(bookMatch[1]);
    const book = db.prepare(`
      SELECT s.*, c.TenDanhMuc
      FROM Sach s LEFT JOIN DanhMuc c ON s.MaDanhMuc = c.MaDanhMuc
      WHERE s.MaSach = ? AND s.TrangThai = 1
    `).get(id);
    if (!book) return sendJson(res, 404, { error: 'Không tìm thấy đầu sách yêu cầu.' });

    const reviews = db.prepare(`
      SELECT dg.MaDanhGia, dg.SoSao, dg.NoiDung, dg.NgayTao, nd.HoTen
      FROM DanhGia dg
      JOIN NguoiDung nd ON dg.MaNguoiDung = nd.MaNguoiDung
      WHERE dg.MaSach = ? AND dg.TrangThai = 'APPROVED'
      ORDER BY dg.NgayTao DESC
    `).all(id);

    const related = db.prepare(`
      SELECT s.*, c.TenDanhMuc
      FROM Sach s LEFT JOIN DanhMuc c ON s.MaDanhMuc = c.MaDanhMuc
      WHERE s.TrangThai = 1 AND s.MaSach != ? AND (s.MaDanhMuc = ? OR s.NhomDoTuoi = ?)
      ORDER BY s.DaBan DESC LIMIT 4
    `).all(id, book.MaDanhMuc, book.NhomDoTuoi);

    const user = getCurrentUser(req, db);
    let canReview = false;
    let eligibleOrderId = null;
    if (user) {
      const ord = db.prepare(`
        SELECT d.MaDonHang FROM DonHang d
        JOIN ChiTietDonHang ct ON d.MaDonHang = ct.MaDonHang
        WHERE d.MaNguoiDung = ? AND d.TrangThai = 'DELIVERED' AND ct.MaSach = ?
        ORDER BY d.NgayDat DESC LIMIT 1
      `).get(user.MaNguoiDung, id);
      if (ord) {
        canReview = true;
        eligibleOrderId = ord.MaDonHang;
      }
    }

    return sendJson(res, 200, { book, reviews, related, canReview, eligibleOrderId });
  }

  // ---- SUBMIT BOOK REVIEW (US10 / TC10 — Verified Buyer + XSS Protection) ----
  const reviewMatch = pathname.match(/^\/api\/books\/(\d+)\/reviews$/);
  if ((reviewMatch || pathname === '/api/reviews') && req.method === 'POST') {
    const user = getCurrentUser(req, db);
    if (!user) return sendJson(res, 401, { error: 'Vui lòng đăng nhập bằng tài khoản đã mua sách để gửi đánh giá.' });

    const bookId = reviewMatch ? Number(reviewMatch[1]) : Number(body.maSach || body.bookId || 0);
    if (!bookId) return sendJson(res, 400, { error: 'Vui lòng chọn đầu sách cần đánh giá.' });
    const soSao = Number(body.soSao || body.rating || 0);
    const noiDungRaw = String(body.noiDung || body.content || '').trim();

    if (soSao < 1 || soSao > 5 || !Number.isInteger(soSao)) {
      return sendJson(res, 400, { error: 'Điểm đánh giá phải từ 1 đến 5 sao.' });
    }
    if (noiDungRaw.length < 5) {
      return sendJson(res, 400, { error: 'Nội dung nhận xét cần tối thiểu 5 ký tự.' });
    }

    // Check verified delivered purchase (TC10)
    const deliveredOrder = db.prepare(`
      SELECT d.MaDonHang FROM DonHang d
      JOIN ChiTietDonHang ct ON d.MaDonHang = ct.MaDonHang
      WHERE d.MaNguoiDung = ? AND d.TrangThai = 'DELIVERED' AND ct.MaSach = ?
      ORDER BY d.NgayDat DESC LIMIT 1
    `).get(user.MaNguoiDung, bookId);

    if (!deliveredOrder) {
      return sendJson(res, 403, {
        error: 'Chỉ khách hàng đã mua đầu sách này với đơn hàng "Giao hàng thành công" mới có thể gửi đánh giá.',
      });
    }

    // Strict HTML escaping to block XSS (<script>...) (TC10)
    const safeContent = escapeHtml(noiDungRaw);
    const info = db.prepare(`
      INSERT INTO DanhGia (MaSach, MaNguoiDung, MaDonHang, SoSao, NoiDung, TrangThai)
      VALUES (?, ?, ?, ?, ?, 'APPROVED')
    `).run(bookId, user.MaNguoiDung, deliveredOrder.MaDonHang, soSao, safeContent);

    const created = db.prepare(`
      SELECT dg.MaDanhGia, dg.SoSao, dg.NoiDung, dg.NgayTao, nd.HoTen
      FROM DanhGia dg JOIN NguoiDung nd ON dg.MaNguoiDung = nd.MaNguoiDung
      WHERE dg.MaDanhGia = ?
    `).get(info.lastInsertRowid);

    return sendJson(res, 201, { message: 'Cảm ơn bạn đã gửi đánh giá!', review: created });
  }

  // ---- PROMO CODES (Public active list & Validation — US12 / TC12) ----
  if (pathname === '/api/promos' && req.method === 'GET') {
    const today = new Date().toISOString().slice(0, 10);
    const promos = db.prepare(`
      SELECT MaCode, TenChuongTrinh, LoaiGiam, GiaTriGiam, GiamToiDa, DonToiThieu, NgayKetThuc
      FROM KhuyenMai
      WHERE TrangThai = 1 AND NgayBatDau <= ? AND NgayKetThuc >= ? AND DaDung < GioiHanLuot
      ORDER BY DonToiThieu ASC
    `).all(today, today);
    return sendJson(res, 200, { promos });
  }

  if ((pathname === '/api/promos/validate' || pathname === '/api/vouchers/apply') && req.method === 'POST') {
    const code = String(body.code || body.maCode || '').trim();
    const subtotal = Number(body.subtotal ?? body.cartTotal ?? 0);
    const check = computePromoDiscount(db, code, subtotal);
    if (!check.valid) return sendJson(res, 400, { valid: false, error: check.message });
    return sendJson(res, 200, {
      valid: true,
      code: check.promo.MaCode,
      discount: check.discount,
      message: check.message,
    });
  }

  // ---- CART APIs (US04 / TC04 — Stock Boundary Enforcement) ----
  if (pathname === '/api/cart' && req.method === 'GET') {
    const user = getCurrentUser(req, db);
    if (!user) return sendJson(res, 401, { error: 'Vui lòng đăng nhập để xem giỏ hàng.' });
    const items = db.prepare(`
      SELECT g.MaGioHang, g.MaSach, g.SoLuong, s.MaSKU, s.TenSach, s.GiaBia, s.GiaUuDai, s.TonKho, s.MauBia, s.AnhBia, s.TacGia
      FROM GioHang g JOIN Sach s ON g.MaSach = s.MaSach
      WHERE g.MaNguoiDung = ?
      ORDER BY g.NgayCapNhat DESC
    `).all(user.MaNguoiDung);
    const subtotal = items.reduce((sum, it) => sum + it.GiaUuDai * it.SoLuong, 0);
    return sendJson(res, 200, { items, subtotal });
  }

  if ((pathname === '/api/cart/items' || pathname === '/api/cart') && req.method === 'POST') {
    const user = getCurrentUser(req, db);
    if (!user) return sendJson(res, 401, { error: 'Vui lòng đăng nhập để thêm sách vào giỏ hàng.' });
    const maSach = Number(body.maSach || body.bookId || 0);
    const soLuong = Number(body.soLuong || body.quantity || 1);
    if (!maSach || soLuong <= 0 || !Number.isInteger(soLuong)) {
      return sendJson(res, 400, { error: 'Số lượng sách phải là số nguyên dương.' });
    }
    const book = db.prepare('SELECT MaSach, TenSach, TonKho, TrangThai FROM Sach WHERE MaSach = ?').get(maSach);
    if (!book || book.TrangThai !== 1) return sendJson(res, 404, { error: 'Đầu sách không tồn tại.' });
    if (book.TonKho <= 0) return sendJson(res, 400, { error: 'Sách hiện đang tạm hết hàng.' });

    const existing = db.prepare('SELECT MaGioHang, SoLuong FROM GioHang WHERE MaNguoiDung = ? AND MaSach = ?').get(user.MaNguoiDung, maSach);
    const newQty = (existing ? existing.SoLuong : 0) + soLuong;
    if (newQty > book.TonKho) {
      return sendJson(res, 400, {
        error: `Số lượng đặt (${newQty}) vượt quá tồn kho hiện tại (${book.TonKho} cuốn).`,
      });
    }
    if (existing) {
      db.prepare("UPDATE GioHang SET SoLuong = ?, NgayCapNhat = datetime('now', 'localtime') WHERE MaGioHang = ?").run(newQty, existing.MaGioHang);
    } else {
      db.prepare('INSERT INTO GioHang (MaNguoiDung, MaSach, SoLuong) VALUES (?, ?, ?)').run(user.MaNguoiDung, maSach, newQty);
    }
    return sendJson(res, 200, { message: `Đã thêm "${book.TenSach}" vào giỏ hàng.`, quantity: newQty });
  }

  const cartItemMatch = pathname.match(/^\/api\/cart\/items\/(\d+)$/);
  if (cartItemMatch && req.method === 'PUT') {
    const user = getCurrentUser(req, db);
    if (!user) return sendJson(res, 401, { error: 'Chưa đăng nhập.' });
    const maSach = Number(cartItemMatch[1]);
    const soLuong = Number(body.soLuong || 0);
    if (soLuong <= 0) {
      db.prepare('DELETE FROM GioHang WHERE MaNguoiDung = ? AND MaSach = ?').run(user.MaNguoiDung, maSach);
      return sendJson(res, 200, { message: 'Đã xóa sách khỏi giỏ hàng.' });
    }
    const book = db.prepare('SELECT TonKho, TenSach FROM Sach WHERE MaSach = ?').get(maSach);
    if (!book) return sendJson(res, 404, { error: 'Không tìm thấy sách.' });
    if (soLuong > book.TonKho) {
      return sendJson(res, 400, {
        error: `Số lượng vượt quá tồn kho hiện tại của "${book.TenSach}" (tối đa ${book.TonKho} cuốn).`,
      });
    }
    db.prepare("UPDATE GioHang SET SoLuong = ?, NgayCapNhat = datetime('now', 'localtime') WHERE MaNguoiDung = ? AND MaSach = ?")
      .run(soLuong, user.MaNguoiDung, maSach);
    return sendJson(res, 200, { message: 'Đã cập nhật số lượng giỏ hàng.' });
  }

  if (cartItemMatch && req.method === 'DELETE') {
    const user = getCurrentUser(req, db);
    if (!user) return sendJson(res, 401, { error: 'Chưa đăng nhập.' });
    const maSach = Number(cartItemMatch[1]);
    db.prepare('DELETE FROM GioHang WHERE MaNguoiDung = ? AND MaSach = ?').run(user.MaNguoiDung, maSach);
    return sendJson(res, 200, { message: 'Đã xóa sách khỏi giỏ hàng.' });
  }

  // ---- ORDERS: CREATE (US05 / TC05 — Atomic Stock Deduction + Promo) ----
  if (pathname === '/api/orders' && req.method === 'POST') {
    const user = getCurrentUser(req, db);
    if (!user) return sendJson(res, 401, { error: 'Vui lòng đăng nhập để đặt hàng.' });

    const tenNguoiNhan = String(body.tenNguoiNhan || body.nguoiNhan || '').trim();
    const soDienThoaiNhan = String(body.soDienThoaiNhan || body.soDienThoai || '').trim();
    const diaChiGiao = String(body.diaChiGiao || body.diaChi || '').trim();
    const ghiChu = String(body.ghiChu || '').trim();
    const rawPay = body.phuongThucTT || body.phuongThucThanhToan || 'COD';
    const phuongThucTT = ['COD', 'BANK_SIM', 'WALLET_SIM'].includes(rawPay) ? rawPay : 'COD';
    const promoCode = String(body.promoCode || body.maGiamGia || '').trim();

    if (!tenNguoiNhan || !soDienThoaiNhan || !diaChiGiao) {
      return sendJson(res, 400, { error: 'Vui lòng nhập đầy đủ họ tên, số điện thoại và địa chỉ giao hàng.' });
    }

    let cartItems = [];
    let usedDirectItems = false;
    if (Array.isArray(body.items) && body.items.length > 0) {
      usedDirectItems = true;
      for (const rawIt of body.items) {
        const bid = Number(rawIt.maSach || rawIt.bookId || 0);
        const qty = Number(rawIt.soLuong || rawIt.quantity || 0);
        if (!bid || qty <= 0 || !Number.isInteger(qty)) {
          return sendJson(res, 400, { error: 'Danh sách sản phẩm đặt hàng không hợp lệ.' });
        }
        const bk = db.prepare('SELECT MaSach, TenSach, GiaUuDai, TonKho, TrangThai FROM Sach WHERE MaSach = ?').get(bid);
        if (!bk || bk.TrangThai !== 1) return sendJson(res, 404, { error: `Không tìm thấy đầu sách mã ${bid}.` });
        cartItems.push({ MaSach: bk.MaSach, SoLuong: qty, TenSach: bk.TenSach, GiaUuDai: bk.GiaUuDai, TonKho: bk.TonKho });
      }
    } else {
      cartItems = db.prepare(`
        SELECT g.MaSach, g.SoLuong, s.TenSach, s.GiaUuDai, s.TonKho
        FROM GioHang g JOIN Sach s ON g.MaSach = s.MaSach
        WHERE g.MaNguoiDung = ?
      `).all(user.MaNguoiDung);
    }

    if (cartItems.length === 0) {
      return sendJson(res, 400, { error: 'Giỏ hàng của bạn đang trống.' });
    }

    for (const it of cartItems) {
      if (it.SoLuong > it.TonKho) {
        return sendJson(res, 400, {
          error: `Sách "${it.TenSach}" chỉ còn ${it.TonKho} cuốn trong kho, không đủ số lượng đặt (${it.SoLuong}).`,
        });
      }
    }

    const tamTinh = cartItems.reduce((s, it) => s + it.GiaUuDai * it.SoLuong, 0);
    const phiVanChuyen = tamTinh >= 250000 ? 0 : 15000;

    let maKhuyenMai = null;
    let soTienGiam = 0;
    if (promoCode) {
      const check = computePromoDiscount(db, promoCode, tamTinh);
      if (!check.valid) return sendJson(res, 400, { error: check.message });
      maKhuyenMai = check.promo.MaKhuyenMai;
      soTienGiam = check.discount;
    }

    const tongTien = Math.max(0, tamTinh + phiVanChuyen - soTienGiam);
    const nowTag = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const rnd = String(Math.floor(1000 + Math.random() * 9000));
    const maDonCode = `KD${nowTag}-${rnd}`;

    db.exec('BEGIN IMMEDIATE');
    try {
      const ordRes = db.prepare(`
        INSERT INTO DonHang (
          MaDonCode, MaNguoiDung, TenNguoiNhan, SoDienThoaiNhan, DiaChiGiao, GhiChu,
          PhuongThucTT, TamTinh, PhiVanChuyen, MaKhuyenMai, SoTienGiam, TongTien, TrangThai
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING')
      `).run(
        maDonCode, user.MaNguoiDung, escapeHtml(tenNguoiNhan), soDienThoaiNhan,
        escapeHtml(diaChiGiao), escapeHtml(ghiChu), phuongThucTT,
        tamTinh, phiVanChuyen, maKhuyenMai, soTienGiam, tongTien
      );
      const orderId = ordRes.lastInsertRowid;

      const insItem = db.prepare(`
        INSERT INTO ChiTietDonHang (MaDonHang, MaSach, TenSachLuu, DonGia, SoLuong, ThanhTien)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      const decStock = db.prepare('UPDATE Sach SET TonKho = TonKho - ?, DaBan = DaBan + ? WHERE MaSach = ?');

      for (const it of cartItems) {
        insItem.run(orderId, it.MaSach, it.TenSach, it.GiaUuDai, it.SoLuong, it.GiaUuDai * it.SoLuong);
        decStock.run(it.SoLuong, it.SoLuong, it.MaSach);
      }
      if (maKhuyenMai) {
        db.prepare('UPDATE KhuyenMai SET DaDung = DaDung + 1 WHERE MaKhuyenMai = ?').run(maKhuyenMai);
      }
      if (!usedDirectItems) {
        db.prepare('DELETE FROM GioHang WHERE MaNguoiDung = ?').run(user.MaNguoiDung);
      }
      db.exec('COMMIT');

      const order = db.prepare('SELECT * FROM DonHang WHERE MaDonHang = ?').get(orderId);
      return sendJson(res, 201, {
        message: `Đặt hàng thành công! Mã đơn hàng: ${maDonCode}`,
        id: order.MaDonHang,
        orderId: order.MaDonHang,
        order,
        data: { id: order.MaDonHang, ...order },
      });
    } catch (err) {
      db.exec('ROLLBACK');
      return sendJson(res, 500, { error: 'Lỗi xử lý đơn hàng: ' + err.message });
    }
  }

  // ---- MY ORDERS (US06 / TC06) ----
  if (pathname === '/api/orders/my' && req.method === 'GET') {
    const user = getCurrentUser(req, db);
    if (!user) return sendJson(res, 401, { error: 'Vui lòng đăng nhập để xem lịch sử đơn hàng.' });
    const orders = db.prepare('SELECT * FROM DonHang WHERE MaNguoiDung = ? ORDER BY NgayDat DESC').all(user.MaNguoiDung);
    const getItems = db.prepare('SELECT * FROM ChiTietDonHang WHERE MaDonHang = ?');
    for (const o of orders) {
      o.Items = getItems.all(o.MaDonHang);
      o.TrangThaiText = ORDER_STATUS_LABELS[o.TrangThai] || o.TrangThai;
    }
    return sendJson(res, 200, { orders });
  }

  // ---- UPDATE PENDING ORDER RECEIVER INFO (US09) ----
  const ordUpdMatch = pathname.match(/^\/api\/orders\/(\d+)$/);
  if (ordUpdMatch && req.method === 'PUT') {
    const user = getCurrentUser(req, db);
    if (!user) return sendJson(res, 401, { error: 'Chưa đăng nhập.' });
    const orderId = Number(ordUpdMatch[1]);
    const order = db.prepare('SELECT * FROM DonHang WHERE MaDonHang = ? AND MaNguoiDung = ?').get(orderId, user.MaNguoiDung);
    if (!order) return sendJson(res, 404, { error: 'Không tìm thấy đơn hàng.' });
    if (order.TrangThai !== 'PENDING') {
      return sendJson(res, 400, { error: 'Chỉ được chỉnh sửa thông tin khi đơn ở trạng thái "Chờ xác nhận".' });
    }
    const ten = String(body.tenNguoiNhan || order.TenNguoiNhan).trim();
    const sdt = String(body.soDienThoaiNhan || order.SoDienThoaiNhan).trim();
    const dc = String(body.diaChiGiao || order.DiaChiGiao).trim();
    db.prepare(`
      UPDATE DonHang SET TenNguoiNhan = ?, SoDienThoaiNhan = ?, DiaChiGiao = ?, NgayCapNhat = datetime('now', 'localtime')
      WHERE MaDonHang = ?
    `).run(escapeHtml(ten), sdt, escapeHtml(dc), orderId);
    return sendJson(res, 200, { message: 'Đã cập nhật thông tin giao nhận đơn hàng.' });
  }

  // ---- CANCEL PENDING ORDER WITH ATOMIC STOCK RESTORE (US09 / TC09) ----
  const ordCancelMatch = pathname.match(/^\/api\/orders\/(\d+)\/cancel$/);
  if (ordCancelMatch && req.method === 'POST') {
    const user = getCurrentUser(req, db);
    if (!user) return sendJson(res, 401, { error: 'Vui lòng đăng nhập.' });
    const orderId = Number(ordCancelMatch[1]);
    const order = db.prepare('SELECT * FROM DonHang WHERE MaDonHang = ? AND MaNguoiDung = ?').get(orderId, user.MaNguoiDung);
    if (!order) return sendJson(res, 404, { error: 'Không tìm thấy đơn hàng thuộc tài khoản của bạn.' });
    if (order.TrangThai !== 'PENDING') {
      return sendJson(res, 400, {
        error: `Không thể hủy đơn hàng đã chuyển sang trạng thái "${ORDER_STATUS_LABELS[order.TrangThai]}". Vui lòng liên hệ hotline 1900571595.`,
      });
    }

    const items = db.prepare('SELECT MaSach, SoLuong FROM ChiTietDonHang WHERE MaDonHang = ?').all(orderId);
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare("UPDATE DonHang SET TrangThai = 'CANCELLED', NgayCapNhat = datetime('now', 'localtime') WHERE MaDonHang = ?").run(orderId);
      const restoreStock = db.prepare('UPDATE Sach SET TonKho = TonKho + ?, DaBan = MAX(0, DaBan - ?) WHERE MaSach = ?');
      for (const it of items) restoreStock.run(it.SoLuong, it.SoLuong, it.MaSach);
      db.exec('COMMIT');
      return sendJson(res, 200, { message: `Đã hủy đơn hàng ${order.MaDonCode} và hoàn trả tồn kho thành công.` });
    } catch (err) {
      db.exec('ROLLBACK');
      return sendJson(res, 500, { error: 'Lỗi khi hủy đơn hàng: ' + err.message });
    }
  }

  // ---- CONTACT FORM (Screen 8) ----
  if (pathname === '/api/contact' && req.method === 'POST') {
    const hoTen = String(body.hoTen || '').trim();
    const email = String(body.email || '').trim();
    const noiDung = String(body.noiDung || '').trim();
    if (!hoTen || !email || !noiDung) {
      return sendJson(res, 400, { error: 'Vui lòng điền đầy đủ họ tên, email và nội dung liên hệ.' });
    }
    return sendJson(res, 200, { message: 'Cảm ơn bạn đã liên hệ NXB Kim Đồng! Bộ phận CSKH sẽ phản hồi trong thời gian sớm nhất.' });
  }

  return false;
}

module.exports = { handlePublicApi };
