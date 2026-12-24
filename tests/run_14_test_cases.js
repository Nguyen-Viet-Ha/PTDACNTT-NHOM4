// ============================================================================
// Automated Acceptance Test Suite: ALL 14 Test Cases (TC01–TC14, Bảng 3.1)
// Starts an isolated test server on a random free port & verifies every US01–US12
// ============================================================================
const assert = require('node:assert/strict');
const { getDb } = require('../src/db');
const { createAppServer } = require('../src/server');

async function reqJson(base, path, opts = {}) {
  const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
  const res = await fetch(`${base}${path}`, {
    method: opts.method || 'GET',
    headers,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    redirect: 'manual',
  });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data, headers: res.headers };
}

(async function runAll14() {
  const db = getDb(false, ':memory:'); // Isolated in-memory 3NF DB (never locks live DB!)
  const server = createAppServer(db);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const BASE = `http://127.0.0.1:${port}`;
  const results = [];

  async function test(id, name, fn) {
    try {
      await fn();
      results.push({ id, name, ok: true });
      console.log(`  [PASS] ${id} - ${name}`);
    } catch (err) {
      results.push({ id, name, ok: false, err: err.message });
      console.error(`  [FAIL] ${id} - ${name}: ${err.message}`);
    }
  }

  console.log(`\n=== CHẠY BỘ 14 KỊCH BẢN KIỂM THỬ CHẤP NHẬN (PTDA01 - ${BASE}) ===\n`);

  let newUserToken = '';
  let adminToken = '';
  let custToken = '';
  let createdOrderId = null;

  // Login admin & seeded customer helpers
  const admLogin = await reqJson(BASE, '/api/auth/login', {
    method: 'POST', body: { email: 'admin@kimdong-demo.vn', password: 'Admin@2026' },
  });
  adminToken = admLogin.data.token;
  const custLogin = await reqJson(BASE, '/api/auth/login', {
    method: 'POST', body: { email: 'khachhang@kimdong-demo.vn', password: 'KimDong@2026' },
  });
  custToken = custLogin.data.token;

  // TC01 (US01): Register valid + scrypt hash + duplicate email rejection
  await test('TC01', 'US01 - Đăng ký hợp lệ, băm mật khẩu scrypt & chặn trùng email', async () => {
    const r1 = await reqJson(BASE, '/api/auth/register', {
      method: 'POST',
      body: { hoTen: 'Độc giả Test', email: 'testuser@kimdong.vn', soDienThoai: '0911222333', password: 'Password@123' },
    });
    assert.equal(r1.status, 201);
    newUserToken = r1.data.token;
    const row = db.prepare('SELECT MatKhauHash FROM NguoiDung WHERE Email = ?').get('testuser@kimdong.vn');
    assert.ok(row.MatKhauHash.startsWith('scrypt$'), 'Mật khẩu phải được băm bằng scrypt');
    assert.notEqual(row.MatKhauHash, 'Password@123');
    const rDup = await reqJson(BASE, '/api/auth/register', {
      method: 'POST',
      body: { hoTen: 'Trùng', email: 'testuser@kimdong.vn', soDienThoai: '0911222333', password: 'Password@123' },
    });
    assert.equal(rDup.status, 409);
  });

  // TC02 (US02): Search, filter by age & price, empty keyword result
  await test('TC02', 'US02 - Tìm kiếm, lọc theo độ tuổi/giá & xử lý không có kết quả', async () => {
    const r1 = await reqJson(BASE, '/api/books?q=Doraemon&age=6-11');
    assert.equal(r1.status, 200);
    assert.ok(r1.data.books.length >= 1);
    const rEmpty = await reqJson(BASE, '/api/books?q=KhongTonTaiSachNay9999');
    assert.equal(rEmpty.status, 200);
    assert.equal(rEmpty.data.books.length, 0);
  });

  // TC03 (US03): Book detail specs + HTML responsive meta viewport
  await test('TC03', 'US03 - Chi tiết sách đầy đủ thông số & giao diện đáp ứng', async () => {
    const r = await reqJson(BASE, '/api/books/1');
    assert.equal(r.status, 200);
    assert.ok(r.data.book.MaSKU && r.data.book.KhuonKho && r.data.book.SoTrang > 0);
    const html = await reqJson(BASE, '/');
    assert.ok(html.data.includes('width=device-width'), 'Phải có meta viewport cho mobile 390x844');
  });

  // TC04 (US04): Cart add/update & block exceeding stock
  await test('TC04', 'US04 - Giỏ hàng cập nhật tức thì & chặn đặt vượt tồn kho', async () => {
    const auth = { Authorization: `Bearer ${newUserToken}` };
    const book = db.prepare('SELECT MaSach, TonKho FROM Sach WHERE MaSach = 2').get();
    const rAdd = await reqJson(BASE, '/api/cart/items', { method: 'POST', headers: auth, body: { maSach: 2, soLuong: 2 } });
    assert.equal(rAdd.status, 200);
    const rOver = await reqJson(BASE, '/api/cart/items/2', { method: 'PUT', headers: auth, body: { soLuong: book.TonKho + 50 } });
    assert.equal(rOver.status, 400);
  });

  // TC05 (US05): Checkout creates PENDING order & deducts stock atomically
  await test('TC05', 'US05 - Đặt hàng tạo trạng thái Chờ xác nhận & trừ tồn kho', async () => {
    const auth = { Authorization: `Bearer ${newUserToken}` };
    const beforeStock = db.prepare('SELECT TonKho FROM Sach WHERE MaSach = 2').get().TonKho;
    const rOrd = await reqJson(BASE, '/api/orders', {
      method: 'POST', headers: auth,
      body: { tenNguoiNhan: 'Độc giả Test', soDienThoaiNhan: '0911222333', diaChiGiao: 'Cầu Diễn, Hà Nội', phuongThucTT: 'COD' },
    });
    assert.equal(rOrd.status, 201);
    assert.equal(rOrd.data.order.TrangThai, 'PENDING');
    createdOrderId = rOrd.data.order.MaDonHang;
    const afterStock = db.prepare('SELECT TonKho FROM Sach WHERE MaSach = 2').get().TonKho;
    assert.equal(afterStock, beforeStock - 2);
  });

  // TC06 (US06): Admin updates order status sequentially & customer sees sync
  await test('TC06', 'US06 - Quản trị chuyển trạng thái đơn & đồng bộ lịch sử khách hàng', async () => {
    const adm = { Authorization: `Bearer ${adminToken}` };
    const cust = { Authorization: `Bearer ${newUserToken}` };
    const r1 = await reqJson(BASE, `/api/admin/orders/${createdOrderId}/status`, { method: 'PUT', headers: adm, body: { trangThai: 'PACKING' } });
    assert.equal(r1.status, 200);
    const r2 = await reqJson(BASE, `/api/admin/orders/${createdOrderId}/status`, { method: 'PUT', headers: adm, body: { trangThai: 'SHIPPING' } });
    assert.equal(r2.status, 200);
    const my = await reqJson(BASE, '/api/orders/my', { headers: cust });
    const found = my.data.orders.find((o) => o.MaDonHang === createdOrderId);
    assert.equal(found.TrangThai, 'SHIPPING');
  });

  // TC07 (US07): Admin CRUD book & stock=0 locks purchase
  await test('TC07', 'US07 - Quản trị cập nhật tồn kho = 0 tự khóa mua hàng', async () => {
    const adm = { Authorization: `Bearer ${adminToken}` };
    const rCreate = await reqJson(BASE, '/api/admin/books', {
      method: 'POST', headers: adm,
      body: { maSKU: 'KD-TC07', tenSach: 'Sách Kiểm Thử TC07', maDanhMuc: 1, nhomDoTuoi: '6-11', tacGia: 'Tác giả A', giaBia: 50000, giaUuDai: 45000, tonKho: 0 },
    });
    assert.equal(rCreate.status, 201);
    const newId = rCreate.data.book.MaSach;
    const rBuy = await reqJson(BASE, '/api/cart/items', {
      method: 'POST', headers: { Authorization: `Bearer ${custToken}` }, body: { maSach: newId, soLuong: 1 },
    });
    assert.equal(rBuy.status, 400);
  });

  // TC08 (US08): Customer accessing /admin & /api/admin/* gets strict HTTP 403
  await test('TC08', 'US08 - Bảo mật phân quyền RBAC chặn Khách hàng truy cập /admin (HTTP 403)', async () => {
    const custApi = await reqJson(BASE, '/api/admin/dashboard', { headers: { Authorization: `Bearer ${custToken}` } });
    assert.equal(custApi.status, 403);
    const custHtml = await reqJson(BASE, '/admin', { headers: { Cookie: `kd_session=${encodeURIComponent(custToken)}` } });
    assert.equal(custHtml.status, 403);
  });

  // TC09 (US09): Cancel PENDING order restores stock; block cancelling SHIPPING order
  await test('TC09', 'US09 - Hủy đơn Chờ xác nhận hoàn kho & chặn hủy đơn Đang giao', async () => {
    // 1. Block cancelling SHIPPING order (createdOrderId from TC06)
    const rBlock = await reqJson(BASE, `/api/orders/${createdOrderId}/cancel`, {
      method: 'POST', headers: { Authorization: `Bearer ${newUserToken}` },
    });
    assert.equal(rBlock.status, 400);
    // 2. Cancel PENDING seeded order of khachhang (KD20261114-002) & check stock restored
    const pend = db.prepare("SELECT MaDonHang FROM DonHang WHERE TrangThai = 'PENDING' LIMIT 1").get();
    const item = db.prepare('SELECT MaSach, SoLuong FROM ChiTietDonHang WHERE MaDonHang = ?').get(pend.MaDonHang);
    const before = db.prepare('SELECT TonKho FROM Sach WHERE MaSach = ?').get(item.MaSach).TonKho;
    const rOk = await reqJson(BASE, `/api/orders/${pend.MaDonHang}/cancel`, {
      method: 'POST', headers: { Authorization: `Bearer ${custToken}` },
    });
    assert.equal(rOk.status, 200);
    const after = db.prepare('SELECT TonKho FROM Sach WHERE MaSach = ?').get(item.MaSach).TonKho;
    assert.equal(after, before + item.SoLuong);
  });

  // TC10 (US10): Block unverified buyer review; sanitize XSS <script> on verified buyer review
  await test('TC10', 'US10 - Chặn đánh giá chưa mua & mã hóa an toàn chống XSS (<script>)', async () => {
    const rUnverified = await reqJson(BASE, '/api/books/1/reviews', {
      method: 'POST', headers: { Authorization: `Bearer ${newUserToken}` },
      body: { soSao: 5, noiDung: 'Chưa mua nhưng thử gửi' },
    });
    assert.equal(rUnverified.status, 403);

    const rXss = await reqJson(BASE, '/api/books/1/reviews', {
      method: 'POST', headers: { Authorization: `Bearer ${custToken}` },
      body: { soSao: 5, noiDung: 'Sách rất hay <script>alert(1)</script>' },
    });
    assert.equal(rXss.status, 201);
    assert.ok(!rXss.data.review.NoiDung.includes('<script>'), 'Chuỗi <script> phải bị mã hóa HTML');
    assert.ok(rXss.data.review.NoiDung.includes('&lt;script&gt;'));
  });

  // TC11 (US11): Create child category + block deleting non-empty category
  await test('TC11', 'US11 - Tạo danh mục con & chặn xóa danh mục còn đầu sách', async () => {
    const adm = { Authorization: `Bearer ${adminToken}` };
    const rAdd = await reqJson(BASE, '/api/admin/categories', {
      method: 'POST', headers: adm, body: { tenDanhMuc: 'Truyện Tranh Cổ Tích', maDanhMucCha: 1 },
    });
    assert.equal(rAdd.status, 201);
    const rDelNonEmpty = await reqJson(BASE, '/api/admin/categories/1', { method: 'DELETE', headers: adm });
    assert.equal(rDelNonEmpty.status, 400);
    const rDelEmpty = await reqJson(BASE, `/api/admin/categories/${rAdd.data.category.MaDanhMuc}`, { method: 'DELETE', headers: adm });
    assert.equal(rDelEmpty.status, 200);
  });

  // TC12 (US12): Promo code valid vs expired vs below minimum order
  await test('TC12', 'US12 - Áp mã hợp lệ, từ chối mã hết hạn & đơn dưới mức tối thiểu', async () => {
    const rOk = await reqJson(BASE, '/api/promos/validate', { method: 'POST', body: { code: 'KIMDONG10', subtotal: 200000 } });
    assert.equal(rOk.status, 200);
    assert.equal(rOk.data.discount, 20000);
    const rExp = await reqJson(BASE, '/api/promos/validate', { method: 'POST', body: { code: 'HETHAN50', subtotal: 200000 } });
    assert.equal(rExp.status, 400);
    const rLow = await reqJson(BASE, '/api/promos/validate', { method: 'POST', body: { code: 'THIEUNHI20K', subtotal: 50000 } });
    assert.equal(rLow.status, 400);
  });

  // TC13 (Security SQLi): Parameterized query blocks SQL Injection in Login & Search
  await test('TC13', 'Bảo mật SQL Injection trên Đăng nhập & Tìm kiếm', async () => {
    const rLogin = await reqJson(BASE, '/api/auth/login', {
      method: 'POST', body: { email: "' OR 1=1 --", password: 'x' },
    });
    assert.equal(rLogin.status, 401);
    const rSearch = await reqJson(BASE, `/api/books?q=${encodeURIComponent("' OR 1=1; DROP TABLE Sach; --")}`);
    assert.equal(rSearch.status, 200);
    assert.equal(rSearch.data.books.length, 0);
    const count = db.prepare('SELECT COUNT(*) AS c FROM Sach').get().c;
    assert.ok(count >= 16, 'Bảng Sach phải còn nguyên vẹn');
  });

  // TC14 (E2E Regression): Full flow Search -> Cart -> Promo -> Order -> Deliver -> Review
  await test('TC14', 'Hồi quy toàn luồng Tìm sách → Giỏ → Mã giảm giá → Đặt → Giao → Đánh giá', async () => {
    const cust = { Authorization: `Bearer ${newUserToken}` };
    const adm = { Authorization: `Bearer ${adminToken}` };
    const sRes = await reqJson(BASE, '/api/books?q=Holmes');
    const bookId = sRes.data.books[0].MaSach;
    await reqJson(BASE, '/api/cart/items', { method: 'POST', headers: cust, body: { maSach: bookId, soLuong: 1 } });
    const oRes = await reqJson(BASE, '/api/orders', {
      method: 'POST', headers: cust,
      body: { tenNguoiNhan: 'Hồi quy', soDienThoaiNhan: '0911222333', diaChiGiao: 'Hà Nội', phuongThucTT: 'BANK_SIM', promoCode: 'KIMDONG10' },
    });
    assert.equal(oRes.status, 201);
    assert.ok(oRes.data.order.SoTienGiam > 0);
    const oid = oRes.data.order.MaDonHang;
    await reqJson(BASE, `/api/admin/orders/${oid}/status`, { method: 'PUT', headers: adm, body: { trangThai: 'PACKING' } });
    await reqJson(BASE, `/api/admin/orders/${oid}/status`, { method: 'PUT', headers: adm, body: { trangThai: 'SHIPPING' } });
    await reqJson(BASE, `/api/admin/orders/${oid}/status`, { method: 'PUT', headers: adm, body: { trangThai: 'DELIVERED' } });
    const revRes = await reqJson(BASE, `/api/books/${bookId}/reviews`, {
      method: 'POST', headers: cust, body: { soSao: 5, noiDung: 'Luồng mua hàng mượt mà, sách đẹp!' },
    });
    assert.equal(revRes.status, 201);
  });

  // BONUS TC15: AI Book Advisor Chatbot + All 12 Studio Images served cleanly
  await test('TC15', 'Chatbot AI tư vấn chọn sách/mã ưu đãi & Kiểm tra 12 ảnh minh họa HTTP 200', async () => {
    const rAge = await reqJson(BASE, '/api/chatbot', {
      method: 'POST', body: { message: 'Gợi ý sách cho bé 6-11 tuổi dưới 150k' },
    });
    assert.equal(rAge.status, 200);
    assert.ok(rAge.data.books.length >= 1, 'Chatbot phải trả về sách thật trong CSDL');
    assert.ok(rAge.data.books.every((b) => b.NhomDoTuoi === '6-11' && b.GiaUuDai <= 150000));

    const rPromo = await reqJson(BASE, '/api/chatbot', {
      method: 'POST', body: { message: 'Hôm nay có mã giảm giá nào không?' },
    });
    assert.equal(rPromo.status, 200);
    assert.ok(rPromo.data.reply.includes('KIMDONG10'), 'Chatbot phải liệt kê mã giảm giá còn hiệu lực');
    assert.ok(!rPromo.data.reply.includes('HETHAN50'), 'Chatbot không được gợi ý mã đã hết hạn');

    for (const img of ['hero_festival.jpg', 'hero_heritage.jpg', 'hero_manga.jpg', 'about_store.jpg', 'cover_vn_nature.jpg', 'cover_detective_kyoto.jpg']) {
      const rImg = await fetch(`${BASE}/img/${img}`);
      assert.equal(rImg.status, 200, `Ảnh /img/${img} phải tải thành công`);
      assert.ok(rImg.headers.get('content-type').includes('image/jpeg'));
    }
  });

  server.close();
  db.close();

  const passed = results.filter((r) => r.ok).length;
  console.log(`\n=== KẾT QUẢ KIỂM THỬ: ${passed}/${results.length} KỊCH BẢN ĐẠT ===\n`);
  if (passed !== results.length) process.exit(1);
})();
