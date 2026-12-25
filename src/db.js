// ============================================================================
// Relational Database Layer (Node 22 built-in node:sqlite) - 8 Tables 3NF
// Mirrors /database/schema.sql & /database/seed.sql (SQL Server T-SQL)
// ============================================================================
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { hashPassword } = require('./auth');

const DB_DIR = path.join(__dirname, '..', 'database');
const DB_PATH = path.join(DB_DIR, 'KimDongBookStore.db');

let dbInstance = null;

function createSchema(db) {
  db.exec(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS NguoiDung (
      MaNguoiDung INTEGER PRIMARY KEY AUTOINCREMENT,
      HoTen TEXT NOT NULL,
      Email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      MatKhauHash TEXT NOT NULL,
      SoDienThoai TEXT NOT NULL,
      DiaChi TEXT DEFAULT '',
      VaiTro TEXT NOT NULL DEFAULT 'CUSTOMER' CHECK (VaiTro IN ('ADMIN', 'EDITOR', 'STAFF', 'CUSTOMER')),
      TrangThai INTEGER NOT NULL DEFAULT 1,
      NgayTao TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS DanhMuc (
      MaDanhMuc INTEGER PRIMARY KEY AUTOINCREMENT,
      TenDanhMuc TEXT NOT NULL,
      DuongDan TEXT NOT NULL UNIQUE,
      MoTa TEXT DEFAULT '',
      MaDanhMucCha INTEGER NULL REFERENCES DanhMuc(MaDanhMuc),
      ThuTu INTEGER NOT NULL DEFAULT 0,
      TrangThai INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS Sach (
      MaSach INTEGER PRIMARY KEY AUTOINCREMENT,
      MaSKU TEXT NOT NULL UNIQUE,
      TenSach TEXT NOT NULL,
      MaDanhMuc INTEGER NOT NULL REFERENCES DanhMuc(MaDanhMuc),
      NhomDoTuoi TEXT NOT NULL CHECK (NhomDoTuoi IN ('0-6', '6-11', '11-15', '15-18', '18+')),
      TuSach TEXT DEFAULT 'Kim Đồng',
      TacGia TEXT NOT NULL,
      DichGia TEXT DEFAULT '',
      GiaBia INTEGER NOT NULL CHECK (GiaBia >= 0),
      GiaUuDai INTEGER NOT NULL CHECK (GiaUuDai >= 0),
      TonKho INTEGER NOT NULL DEFAULT 0 CHECK (TonKho >= 0),
      KhuonKho TEXT DEFAULT '13 x 19 cm',
      SoTrang INTEGER DEFAULT 180,
      LoaiBia TEXT DEFAULT 'Bìa mềm',
      TrongLuongGram INTEGER DEFAULT 220,
      NgayXuatBan TEXT DEFAULT '2026-01-15',
      MoTa TEXT DEFAULT '',
      MauBia TEXT DEFAULT '#D51C24',
      AnhBia TEXT DEFAULT '/img/cover_manga_sky.jpg',
      NoiBat INTEGER NOT NULL DEFAULT 0,
      DaBan INTEGER NOT NULL DEFAULT 0,
      TrangThai INTEGER NOT NULL DEFAULT 1,
      NgayTao TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS GioHang (
      MaGioHang INTEGER PRIMARY KEY AUTOINCREMENT,
      MaNguoiDung INTEGER NOT NULL REFERENCES NguoiDung(MaNguoiDung) ON DELETE CASCADE,
      MaSach INTEGER NOT NULL REFERENCES Sach(MaSach) ON DELETE CASCADE,
      SoLuong INTEGER NOT NULL CHECK (SoLuong > 0),
      NgayCapNhat TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      UNIQUE (MaNguoiDung, MaSach)
    );

    CREATE TABLE IF NOT EXISTS KhuyenMai (
      MaKhuyenMai INTEGER PRIMARY KEY AUTOINCREMENT,
      MaCode TEXT NOT NULL UNIQUE COLLATE NOCASE,
      TenChuongTrinh TEXT NOT NULL,
      LoaiGiam TEXT NOT NULL CHECK (LoaiGiam IN ('PERCENT', 'FIXED')),
      GiaTriGiam INTEGER NOT NULL CHECK (GiaTriGiam > 0),
      GiamToiDa INTEGER NULL,
      DonToiThieu INTEGER NOT NULL DEFAULT 0,
      NgayBatDau TEXT NOT NULL,
      NgayKetThuc TEXT NOT NULL,
      GioiHanLuot INTEGER NOT NULL DEFAULT 100,
      DaDung INTEGER NOT NULL DEFAULT 0,
      TrangThai INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS DonHang (
      MaDonHang INTEGER PRIMARY KEY AUTOINCREMENT,
      MaDonCode TEXT NOT NULL UNIQUE,
      MaNguoiDung INTEGER NOT NULL REFERENCES NguoiDung(MaNguoiDung),
      TenNguoiNhan TEXT NOT NULL,
      SoDienThoaiNhan TEXT NOT NULL,
      DiaChiGiao TEXT NOT NULL,
      GhiChu TEXT DEFAULT '',
      PhuongThucTT TEXT NOT NULL CHECK (PhuongThucTT IN ('COD', 'BANK_SIM', 'WALLET_SIM')),
      TamTinh INTEGER NOT NULL,
      PhiVanChuyen INTEGER NOT NULL DEFAULT 0,
      MaKhuyenMai INTEGER NULL REFERENCES KhuyenMai(MaKhuyenMai),
      SoTienGiam INTEGER NOT NULL DEFAULT 0,
      TongTien INTEGER NOT NULL,
      TrangThai TEXT NOT NULL DEFAULT 'PENDING'
        CHECK (TrangThai IN ('PENDING', 'PACKING', 'SHIPPING', 'DELIVERED', 'CANCELLED')),
      NgayDat TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      NgayCapNhat TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS ChiTietDonHang (
      MaChiTiet INTEGER PRIMARY KEY AUTOINCREMENT,
      MaDonHang INTEGER NOT NULL REFERENCES DonHang(MaDonHang) ON DELETE CASCADE,
      MaSach INTEGER NOT NULL REFERENCES Sach(MaSach),
      TenSachLuu TEXT NOT NULL,
      DonGia INTEGER NOT NULL,
      SoLuong INTEGER NOT NULL CHECK (SoLuong > 0),
      ThanhTien INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS DanhGia (
      MaDanhGia INTEGER PRIMARY KEY AUTOINCREMENT,
      MaSach INTEGER NOT NULL REFERENCES Sach(MaSach) ON DELETE CASCADE,
      MaNguoiDung INTEGER NOT NULL REFERENCES NguoiDung(MaNguoiDung),
      MaDonHang INTEGER NOT NULL REFERENCES DonHang(MaDonHang),
      SoSao INTEGER NOT NULL CHECK (SoSao BETWEEN 1 AND 5),
      NoiDung TEXT NOT NULL,
      TrangThai TEXT NOT NULL DEFAULT 'APPROVED' CHECK (TrangThai IN ('PENDING', 'APPROVED', 'HIDDEN')),
      NgayTao TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS LichSuPhanQuyen (
      MaLog INTEGER PRIMARY KEY AUTOINCREMENT,
      MaNguoiBiTacDong INTEGER NOT NULL REFERENCES NguoiDung(MaNguoiDung),
      MaNguoiThucHien INTEGER NOT NULL REFERENCES NguoiDung(MaNguoiDung),
      HanhDong TEXT NOT NULL,
      ChiTiet TEXT DEFAULT '',
      ThoiGian TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE INDEX IF NOT EXISTS IX_Sach_DanhMuc_DoTuoi ON Sach(MaDanhMuc, NhomDoTuoi);
    CREATE INDEX IF NOT EXISTS IX_Sach_TenSach ON Sach(TenSach);
    CREATE INDEX IF NOT EXISTS IX_DonHang_NguoiDung_TrangThai ON DonHang(MaNguoiDung, TrangThai);
    CREATE INDEX IF NOT EXISTS IX_DanhGia_Sach_TrangThai ON DanhGia(MaSach, TrangThai);
  `);

  // Safe auto-migration for existing DBs created before AnhBia was added
  const cols = db.prepare('PRAGMA table_info(Sach)').all().map((c) => c.name);
  if (!cols.includes('AnhBia')) {
    db.exec("ALTER TABLE Sach ADD COLUMN AnhBia TEXT DEFAULT '/img/cover_manga_sky.jpg'");
    const coverMap = {
      'CB513700001': '/img/cover_detective_kyoto.jpg',
      'KD-DR-001': '/img/cover_manga_sky.jpg',
      'KD-CN-105': '/img/cover_detective_kyoto.jpg',
      'KD-OP-108': '/img/cover_manga_ocean.jpg',
      'KD-VH-001': '/img/cover_vn_nature.jpg',
      'KD-VH-002': '/img/cover_wings_youth.jpg',
      'KD-LS-001': '/img/cover_vn_history.jpg',
      'KD-LS-002': '/img/cover_vn_history.jpg',
      'KD-NT-001': '/img/cover_ehon_whale.jpg',
      'KD-NT-002': '/img/cover_ehon_whale.jpg',
      'KD-WB-001': '/img/cover_wings_youth.jpg',
      'KD-WB-002': '/img/cover_wings_youth.jpg',
      'KD-2045-01': '/img/cover_scifi_space.jpg',
      'KD-2045-02': '/img/cover_scifi_space.jpg',
      'KD-KH-001': '/img/cover_scifi_space.jpg',
      'KD-CB-002': '/img/cover_manga_ocean.jpg',
    };
    const upd = db.prepare('UPDATE Sach SET AnhBia = ? WHERE MaSKU = ?');
    for (const [sku, img] of Object.entries(coverMap)) upd.run(img, sku);
  }
}

function getCatalogSeedBooks() {
  return [
    ['CB513700001', 'Combo Holmes ở Kyoto (9 Cuốn)', 8, '15-18', 'Wings Books', 'Mai Mochizuki', 'Hoàng Lan',
      315000, 180000, 120, '13 x 19 cm', 1800, 'Bìa mềm', 1950, '2026-08-10',
      'Trọn bộ 9 tập tiểu thuyết trinh thám nhẹ nhàng bối cảnh cố đô Kyoto cổ kính kết hợp kiến thức cổ vật và văn hóa Nhật Bản.', '#991B1B', '/img/cover_detective_kyoto.jpg', 1, 142],
    ['KD-DR-001', 'Doraemon - Truyện ngắn Tập 1 (Bản mới)', 1, '6-11', 'Kim Đồng', 'Fujiko F Fujio', 'Nguyễn Thị Bích Hà',
      25000, 22500, 65, '11.3 x 17.6 cm', 192, 'Bìa mềm', 140, '2026-06-01',
      'Mở đầu hành trình kỳ diệu của chú mèo máy Doraemon đến từ thế kỷ 22 cùng cậu bé Nobita và những bảo bối thần kỳ.', '#0284C7', '/img/cover_manga_sky.jpg', 1, 320],
    ['KD-CN-105', 'Thám Tử Lừng Danh Conan - Tập 105', 1, '11-15', 'Kim Đồng', 'Gosho Aoyama', 'Hương Giang',
      28000, 25000, 44, '11.3 x 17.6 cm', 184, 'Bìa mềm', 145, '2026-09-15',
      'Cuộc đối đầu nghẹt thở giữa Conan, Kid và các vụ án hóc búa liên quan tới Tổ chức Áo Đen.', '#1D4ED8', '/img/cover_detective_kyoto.jpg', 1, 285],
    ['KD-OP-108', 'One Piece - Tập 108: Thế Giới Sẵn Sàng Chết', 1, '11-15', 'Kim Đồng', 'Eiichiro Oda', 'Tuyết Minh',
      28000, 25200, 32, '11.3 x 17.6 cm', 208, 'Bìa mềm', 155, '2026-09-20',
      'Băng Mũ Rơm đối mặt sự kiện chấn động tại đảo Egghead với nhiều bí mật thế giới dần hé lộ.', '#DC2626', '/img/cover_manga_ocean.jpg', 1, 240],
    ['KD-VH-001', 'Dế Mèn Phiêu Lưu Ký (Bản minh họa màu)', 2, '6-11', 'Kim Đồng', 'Tô Hoài', '',
      150000, 128000, 28, '17 x 24 cm', 216, 'Bìa cứng', 480, '2026-05-19',
      'Kiệt tác văn học thiếu nhi Việt Nam của nhà văn Tô Hoài trong ấn bản bìa cứng minh họa màu công phu của họa sĩ Đậu Đũa.', '#15803D', '/img/cover_vn_nature.jpg', 1, 198],
    ['KD-VH-002', 'Kính Vạn Hoa - Tập 1 (Ấn bản kỉ niệm)', 2, '11-15', 'Kim Đồng', 'Nguyễn Nhật Ánh', '',
      95000, 82000, 22, '13 x 20.5 cm', 312, 'Bìa mềm', 340, '2026-07-05',
      'Những câu chuyện học trò dí dỏm, trong sáng của bộ ba Quý Ròm, Tiểu Long và nhỏ Hạnh qua ngòi bút Nguyễn Nhật Ánh.', '#D97706', '/img/cover_wings_youth.jpg', 1, 176],
    ['KD-LS-001', 'Những Người Thầy Trong Sử Việt', 5, '11-15', 'Kim Đồng', 'Nhiều tác giả', '',
      85000, 76500, 25, '14.5 x 20.5 cm', 240, 'Bìa mềm', 290, '2026-08-14',
      'Chân dung các bậc hiền tài, nhà giáo mẫu mực trong lịch sử Việt Nam như Chu Văn An, Nguyễn Bỉnh Khiêm, Nguyễn Thiếp.', '#7C2D12', '/img/cover_vn_history.jpg', 1, 134],
    ['KD-LS-002', 'Lịch Sử Việt Nam Bằng Tranh - Bộ 5 Tập Tiêu Biểu', 5, '6-11', 'Kim Đồng', 'Trần Bạch Đằng (Chủ biên)', '',
      240000, 199000, 15, '17 x 24 cm', 360, 'Bìa mềm', 650, '2026-04-30',
      'Tái hiện sống động các triều đại và chiến công dựng nước, giữ nước qua tranh vẽ giàu bản sắc.', '#B45309', '/img/cover_vn_history.jpg', 0, 112],
    ['KD-NT-001', 'Ehon Nhật Bản: Cá Voi Con Đi Học', 4, '0-6', 'Kim Đồng', 'Hiroshi Sato', 'Thu Thảo',
      42000, 36000, 40, '20 x 20 cm', 36, 'Bìa cứng', 210, '2026-06-15',
      'Sách tranh Ehon giúp bé từ 0–6 tuổi phát triển ngôn ngữ, cảm xúc và thói quen vui vẻ mỗi ngày tới lớp.', '#0891B2', '/img/cover_ehon_whale.jpg', 1, 164],
    ['KD-NT-002', '100 Từ Đầu Tiên Cho Bé Khám Phá Thế Giới', 4, '0-6', 'Kim Đồng', 'Ban Biên Tập Thiếu Nhi', '',
      58000, 49000, 35, '19 x 21 cm', 48, 'Bìa bồi cứng', 310, '2026-05-10',
      'Sách tranh tương tác nhiều màu sắc giúp trẻ mầm non làm quen động vật, phương tiện và đồ vật quanh nhà.', '#0D9488', '/img/cover_ehon_animals.jpg', 0, 129],
    ['KD-WB-001', 'Tiệm Tạp Hóa Namiya (Ấn bản Wings)', 6, '15-18', 'Wings Books', 'Keigo Higashino', 'Uyên Thiểm',
      118000, 98000, 26, '13 x 20.5 cm', 376, 'Bìa mềm', 390, '2026-07-22',
      'Những lá thư vượt thời gian kết nối quá khứ và hiện tại bằng sự ấm áp, nhân văn sâu sắc.', '#4338CA', '/img/cover_wings_youth.jpg', 1, 210],
    ['KD-WB-002', 'Thanh Xuân Rực Rỡ Của Chúng Ta', 6, '15-18', 'Wings Books', 'Minh Khôi', '',
      89000, 75000, 19, '13 x 19 cm', 280, 'Bìa mềm', 270, '2026-08-01',
      'Tập truyện ngắn viết cho tuổi học trò với những rung động đầu đời, ước mơ đại học và tình bạn bền chặt.', '#BE185D', '/img/cover_wings_youth.jpg', 0, 88],
    ['KD-2045-01', '2045: Trí Tuệ Nhân Tạo Và Tương Lai Loài Người', 7, '18+', '2045 Books', 'TS. Lê Hoàng Nam', '',
      145000, 123000, 14, '14.5 x 20.5 cm', 320, 'Bìa mềm', 360, '2026-09-01',
      'Góc nhìn khoa học dễ tiếp cận về trí tuệ nhân tạo, đạo đức công nghệ và kỹ năng thích nghi của thế hệ trẻ.', '#0F766E', '/img/cover_scifi_space.jpg', 1, 95],
    ['KD-2045-02', 'Hành Tinh Đỏ & Bước Chân Lên Sao Hỏa', 7, '18+', '2045 Books', 'Claire Vance', 'Quốc Bảo',
      135000, 114000, 9, '14.5 x 20.5 cm', 296, 'Bìa mềm', 340, '2026-08-25',
      'Tổng hợp các nghiên cứu mới nhất về công nghệ du hành vũ trụ và kế hoạch định cư ngoài Trái Đất.', '#9A3412', '/img/cover_stem_mars.jpg', 0, 62],
    ['KD-KH-001', 'Bách Khoa Thư Khoa Học Vũ Trụ (STEM)', 4, '6-11', 'Kim Đồng', 'DK Publishing', 'Minh Trí',
      195000, 165000, 4, '21 x 27 cm', 160, 'Bìa cứng', 720, '2026-07-12',
      'Hàng trăm hình ảnh trực quan về hệ Mặt Trời, lỗ đen, tên lửa và trạm không gian dành cho học sinh tiểu học.', '#1E3A8A', '/img/cover_scifi_space.jpg', 0, 118],
    ['KD-CB-002', 'Combo Chú Thuật Hồi Chiến (Tập 1–5) + Postcard', 8, '15-18', 'Kim Đồng', 'Gege Akutami', 'Liên Vũ',
      160000, 136000, 3, '11.3 x 17.6 cm', 960, 'Bìa mềm', 750, '2026-09-28',
      'Bộ 5 tập mở đầu series hành động giả tưởng ăn khách kèm bộ 5 postcard sưu tầm độc quyền.', '#312E81', '/img/cover_manga_ocean.jpg', 1, 155],
    // ---- 14 ĐẦU SÁCH BỔ SUNG ĐA DẠNG ĐẦY ĐỦ 30 ĐẦU SÁCH NXB KIM ĐỒNG ----
    ['KD-NN-001', 'Tiểu Thuyết Marnie Yêu Dấu (Ghibli Edition)', 3, '11-15', 'Kim Đồng', 'Joan G. Robinson', 'Phan Cao Hoài Nam',
      115000, 92000, 34, '13 x 20.5 cm', 316, 'Bìa mềm', 320, '2026-10-02',
      'Tác phẩm kinh điển được Studio Ghibli chuyển thể thành phim hoạt hình nổi tiếng về tình bạn diệu kỳ bên đầm lầy ven biển.', '#0284C7', '/img/cover_real_marnie.jpg', 1, 215],
    ['KD-MG-004', 'Ngọn Đồi Hoa Hồng Anh - Tập 1 (Ghibli Comic)', 1, '11-15', 'Kim Đồng', 'Goro Miyazaki & Hayao Miyazaki', 'Nhi Ân',
      65000, 55000, 42, '13 x 18 cm', 176, 'Bìa mềm', 230, '2026-10-05',
      'Bản truyện tranh màu rực rỡ của bộ phim hoạt hình kinh điển Ghibli lấy bối cảnh Yokohama thập niên 1960.', '#D51C24', '/img/cover_real_hoahonganh.jpg', 1, 189],
    ['KD-VH-003', 'Có Một Con Chó Bay Qua Nóc Nhà', 2, '6-11', 'Kim Đồng', 'Trần Đức Tiến', 'Minh họa: Kim Duẩn',
      78000, 66000, 38, '14.5 x 20.5 cm', 152, 'Bìa mềm', 210, '2026-10-08',
      'Tập truyện đồng thoại trong trẻo, giàu chất thơ của nhà văn Trần Đức Tiến với tranh minh họa màu tuyệt đẹp.', '#1D4ED8', '/img/cover_real_chobay.jpg', 1, 148],
    ['KD-NT-003', 'Nít Tít Mít – Cậu Bé Muốn Mình Lớn Nhanh Như Thổi', 2, '0-6', 'Kim Đồng', 'Phạm Thị Hoài Anh', 'Tranh: Đậu Đũa',
      62000, 52000, 45, '20 x 20 cm', 44, 'Bìa mềm', 180, '2026-10-10',
      'Cuốn sách tranh hồn nhiên, rực rỡ sắc xanh kể về ước mơ lớn nhanh của cậu bé Nít cùng gia đình thân yêu.', '#15803D', '/img/cover_real_nittitmit.jpg', 1, 167],
    ['KD-MG-005', 'Spy x Family – Tập 13 (Bản Phổ Thông)', 1, '11-15', 'Kim Đồng', 'Tatsuya Endo', 'Kiều Oanh',
      30000, 27000, 55, '11.3 x 17.6 cm', 196, 'Bìa mềm', 150, '2026-10-12',
      'Gia đình điệp viên Forger tiếp tục mang đến những tình huống hài hước, ấm áp trong chuyến dã ngoại mùa xuân.', '#EC4899', '/img/cover_manga_family.jpg', 1, 295],
    ['KD-MG-006', 'Shin – Cậu Bé Bút Chì Tập 45 (Bản Mới)', 1, '6-11', 'Kim Đồng', 'Yoshito Usui', 'Minh Hằng',
      25000, 22500, 50, '11.3 x 17.6 cm', 128, 'Bìa mềm', 120, '2026-09-25',
      'Những câu chuyện đời thường hài hước của nhóc Shin 5 tuổi cùng gia đình Nohara và chú chó Bạch Tuyết.', '#F59E0B', '/img/cover_manga_family.jpg', 0, 230],
    ['KD-MG-007', 'Thanh Gươm Diệt Quỷ – Tập 23 (Tập Cuối)', 1, '15-18', 'Kim Đồng', 'Koyoharu Gotouge', 'Khánh Linh',
      32000, 28800, 36, '11.3 x 17.6 cm', 224, 'Bìa mềm', 165, '2026-09-18',
      'Trận chiến cuối cùng đầy cảm xúc khép lại hành trình bảo vệ em gái Nezuko của Tanjiro và Sát Quỷ Đoàn.', '#991B1B', '/img/cover_manga_fantasy.jpg', 0, 278],
    ['KD-VH-004', 'Đất Rừng Phương Nam (Ấn Bản Đặc Biệt)', 2, '11-15', 'Kim Đồng', 'Đoàn Giỏi', '',
      110000, 93500, 30, '14.5 x 20.5 cm', 304, 'Bìa cứng', 420, '2026-08-20',
      'Hành trình phiêu lưu kỳ thú của cậu bé An qua miền sông nước Nam Bộ trù phú, hào sảng và giàu lòng yêu nước.', '#166534', '/img/cover_vn_nature.jpg', 0, 184],
    ['KD-NT-004', 'Ehon Khu Rừng Đọc Sách Của Thỏ Con & Gấu Nhỏ', 4, '0-6', 'Kim Đồng', 'Yuki Tanaka', 'Thanh Mai',
      48000, 41000, 48, '20 x 20 cm', 40, 'Bìa bồi cứng', 220, '2026-09-30',
      'Câu chuyện dịu dàng nuôi dưỡng tình yêu đọc sách và tình bạn cho các bé mầm non trước giờ đi ngủ.', '#D97706', '/img/cover_ehon_animals.jpg', 0, 152],
    ['KD-KH-002', '10 Vạn Câu Hỏi Vì Sao – Thế Giới Tự Nhiên', 4, '6-11', 'Kim Đồng', 'Ban Biên Tập Khoa Học', '',
      98000, 83000, 33, '16 x 24 cm', 208, 'Bìa mềm', 310, '2026-08-12',
      'Giải đáp ngắn gọn, dễ hiểu hàng trăm thắc mắc thú vị về động vật, thực vật và hiện tượng thiên nhiên kỳ thú.', '#0D9488', '/img/cover_ehon_animals.jpg', 0, 141],
    ['KD-NN-002', 'Hoàng Tử Bé (Bản Dịch Mới Minh Họa Màu)', 3, '11-15', 'Kim Đồng', 'Antoine de Saint-Exupéry', 'Nguyễn Thành Long',
      85000, 72000, 40, '14.5 x 20.5 cm', 144, 'Bìa cứng', 280, '2026-09-05',
      'Câu chuyện triết lý trong sáng và cảm động về tình bạn, bông hồng và hành tinh nhỏ B612 dành cho mọi thế hệ.', '#3B82F6', '/img/cover_manga_fantasy.jpg', 0, 260],
    ['KD-LS-003', 'Sử Việt – 12 Khúc Tráng Ca Hào Hùng', 5, '15-18', 'Kim Đồng', 'Dũng Phan', '',
      138000, 117000, 24, '14.5 x 20.5 cm', 356, 'Bìa mềm', 390, '2026-09-10',
      'Những trang sử oanh liệt của dân tộc được kể lại bằng văn phong cuốn hút, hiện đại và dễ tiếp cận với người trẻ.', '#9A3412', '/img/cover_vn_history.jpg', 0, 168],
    ['KD-2045-03', '2045: Kỹ Năng Tư Duy Số Cho Thế Hệ Gen Z', 7, '18+', '2045 Books', 'TS. Phạm Minh Tuấn', '',
      128000, 108000, 21, '14.5 x 20.5 cm', 288, 'Bìa mềm', 330, '2026-10-01',
      'Cẩm nang tư duy phản biện, quản lý thời gian và làm chủ công cụ số hiệu quả trong kỷ nguyên trí tuệ nhân tạo.', '#0369A1', '/img/cover_stem_mars.jpg', 0, 114],
    ['KD-CB-003', 'Combo Doraemon Truyện Dài (5 Tập Kinh Điển)', 8, '6-11', 'Kim Đồng', 'Fujiko F Fujio', 'Nhiều dịch giả',
      140000, 115000, 20, '11.3 x 17.6 cm', 960, 'Bìa mềm', 720, '2026-10-06',
      'Trọn bộ 5 tập truyện dài phiêu lưu đáng nhớ nhất của nhóm bạn Nobita – Doraemon kèm hộp quà sưu tầm.', '#0284C7', '/img/cover_manga_sky.jpg', 0, 204],
  ];
}

function seedMissingCatalogBooks(db) {
  const insertBook = db.prepare(`
    INSERT OR IGNORE INTO Sach (
      MaSKU, TenSach, MaDanhMuc, NhomDoTuoi, TuSach, TacGia, DichGia,
      GiaBia, GiaUuDai, TonKho, KhuonKho, SoTrang, LoaiBia, TrongLuongGram,
      NgayXuatBan, MoTa, MauBia, AnhBia, NoiBat, DaBan
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const b of getCatalogSeedBooks()) insertBook.run(...b);
}

function seedData(db) {
  const userCount = db.prepare('SELECT COUNT(*) AS c FROM NguoiDung').get().c;
  if (userCount > 0) {
    // Auto-append any newly added catalog books & expired test promos cleanly
    seedMissingCatalogBooks(db);
    db.prepare(`
      INSERT OR IGNORE INTO KhuyenMai (MaCode, TenChuongTrinh, LoaiGiam, GiaTriGiam, GiamToiDa, DonToiThieu, NgayBatDau, NgayKetThuc, GioiHanLuot, DaDung, TrangThai)
      VALUES ('EXPIRED10', 'Mã ưu đãi hết hạn kiểm thử TC12', 'PERCENT', 10, 50000, 50000, '2024-01-01', '2024-12-31', 10, 0, 1)
    `).run();
    return;
  }

  // 1. Seed 4 RBAC Demo Accounts (matching Bảng 3.5 & US08)
  const insertUser = db.prepare(`
    INSERT INTO NguoiDung (HoTen, Email, MatKhauHash, SoDienThoai, DiaChi, VaiTro, TrangThai)
    VALUES (?, ?, ?, ?, ?, ?, 1)
  `);
  insertUser.run('Nguyễn Việt Hà (Quản trị)', 'admin@kimdong-demo.vn', hashPassword('Admin@2026'), '0888678999', 'Số 55 Quang Trung, Hai Bà Trưng, Hà Nội', 'ADMIN');
  insertUser.run('Dương Hữu Hiệp (Biên tập)', 'editor@kimdong-demo.vn', hashPassword('Editor@2026'), '0987867345', 'Nam Từ Liêm, Hà Nội', 'EDITOR');
  insertUser.run('Nguyễn Huy Hoàng (Đơn hàng)', 'staff@kimdong-demo.vn', hashPassword('Staff@2026'), '0978485358', 'Hà Đông, Hà Nội', 'STAFF');
  insertUser.run('Trần Minh Anh (Độc giả)', 'khachhang@kimdong-demo.vn', hashPassword('KimDong@2026'), '0912345678', 'Số 298 Cầu Diễn, Bắc Từ Liêm, Hà Nội', 'CUSTOMER');

  // 2. Seed 8 Categories (including parent-child tree)
  const insertCat = db.prepare(`
    INSERT INTO DanhMuc (TenDanhMuc, DuongDan, MoTa, MaDanhMucCha, ThuTu) VALUES (?, ?, ?, ?, ?)
  `);
  insertCat.run('Manga - Comic', 'manga-comic', 'Truyện tranh Nhật Bản và comic bản quyền NXB Kim Đồng', null, 1);
  insertCat.run('Văn học Việt Nam', 'van-hoc-viet-nam', 'Tác phẩm văn học thiếu nhi và tuổi mới lớn trong nước', null, 2);
  insertCat.run('Văn học nước ngoài', 'van-hoc-nuoc-ngoai', 'Tiểu thuyết, light novel và văn học kinh điển thế giới', null, 3);
  insertCat.run('Kiến thức - Khoa học', 'kien-thuc-khoa-hoc', 'Sách bách khoa, STEM và khám phá thế giới cho trẻ em', null, 4);
  insertCat.run('Lịch sử - Truyền thống', 'lich-su-truyen-thong', 'Lịch sử Việt Nam bằng tranh, danh nhân và văn hóa dân tộc', null, 5);
  insertCat.run('Wings Books', 'wings-books', 'Thương hiệu sách trẻ hiện đại thuộc NXB Kim Đồng', 3, 6);
  insertCat.run('2045 Books', '2045-books', 'Tủ sách khoa học viễn tưởng và công nghệ tương lai', 4, 7);
  insertCat.run('Combo & Ấn bản đặc biệt', 'combo-dac-biet', 'Trọn bộ combo ưu đãi và phiên bản giới hạn sưu tầm', null, 8);

  // 3. Seed all 30 Authentic NXB Kim Đồng Books
  seedMissingCatalogBooks(db);

  // 4. Seed 4 Promotions (3 active + 1 expired for TC12 verification)
  const insertPromo = db.prepare(`
    INSERT INTO KhuyenMai (MaCode, TenChuongTrinh, LoaiGiam, GiaTriGiam, GiamToiDa, DonToiThieu, NgayBatDau, NgayKetThuc, GioiHanLuot, DaDung, TrangThai)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);
  insertPromo.run('KIMDONG10', 'Giảm 10% tối đa 50.000đ (đơn từ 100.000đ)', 'PERCENT', 10, 50000, 100000, '2024-01-01', '2029-12-31', 500, 12);
  insertPromo.run('THIEUNHI20K', 'Giảm trực tiếp 20.000đ (đơn từ 150.000đ)', 'FIXED', 20000, 20000, 150000, '2024-01-01', '2029-12-31', 300, 8);
  insertPromo.run('FREESHIP', 'Hỗ trợ 15.000đ phí vận chuyển (đơn từ 80.000đ)', 'FIXED', 15000, 15000, 80000, '2024-01-01', '2029-12-31', 500, 21);
  insertPromo.run('HETHAN50', 'Mã ưu đãi đã hết hạn (kiểm thử TC12)', 'PERCENT', 50, 100000, 50000, '2024-01-01', '2024-12-31', 10, 0);
  insertPromo.run('EXPIRED10', 'Mã ưu đãi hết hạn kiểm thử TC12', 'PERCENT', 10, 50000, 50000, '2024-01-01', '2024-12-31', 10, 0);

  // 5. Seed 2 Sample Orders for khachhang@kimdong-demo.vn (1 DELIVERED for review demo + 1 PENDING for cancel demo)
  const customer = db.prepare('SELECT MaNguoiDung FROM NguoiDung WHERE Email = ?').get('khachhang@kimdong-demo.vn');
  const b1 = db.prepare('SELECT MaSach, TenSach, GiaUuDai FROM Sach WHERE MaSKU = ?').get('CB513700001');
  const b2 = db.prepare('SELECT MaSach, TenSach, GiaUuDai FROM Sach WHERE MaSKU = ?').get('KD-DR-001');
  const b5 = db.prepare('SELECT MaSach, TenSach, GiaUuDai FROM Sach WHERE MaSKU = ?').get('KD-VH-001');

  const insOrder = db.prepare(`
    INSERT INTO DonHang (MaDonCode, MaNguoiDung, TenNguoiNhan, SoDienThoaiNhan, DiaChiGiao, GhiChu, PhuongThucTT, TamTinh, PhiVanChuyen, MaKhuyenMai, SoTienGiam, TongTien, TrangThai, NgayDat)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insItem = db.prepare(`
    INSERT INTO ChiTietDonHang (MaDonHang, MaSach, TenSachLuu, DonGia, SoLuong, ThanhTien)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const rOrd1 = insOrder.run(
    'KD20261110-001', customer.MaNguoiDung, 'Trần Minh Anh', '0912345678',
    'Số 298 Cầu Diễn, Bắc Từ Liêm, Hà Nội', 'Giao giờ hành chính', 'COD',
    b1.GiaUuDai + b2.GiaUuDai * 2, 0, 1, 22500, b1.GiaUuDai + b2.GiaUuDai * 2 - 22500,
    'DELIVERED', '2026-11-10 09:30:00'
  );
  insItem.run(rOrd1.lastInsertRowid, b1.MaSach, b1.TenSach, b1.GiaUuDai, 1, b1.GiaUuDai);
  insItem.run(rOrd1.lastInsertRowid, b2.MaSach, b2.TenSach, b2.GiaUuDai, 2, b2.GiaUuDai * 2);

  const rOrd2 = insOrder.run(
    'KD20261114-002', customer.MaNguoiDung, 'Trần Minh Anh', '0912345678',
    'Số 298 Cầu Diễn, Bắc Từ Liêm, Hà Nội', 'Gọi trước khi giao', 'BANK_SIM',
    b5.GiaUuDai, 15000, null, 0, b5.GiaUuDai + 15000,
    'PENDING', '2026-11-14 14:15:00'
  );
  insItem.run(rOrd2.lastInsertRowid, b5.MaSach, b5.TenSach, b5.GiaUuDai, 1, b5.GiaUuDai);

  // 6. Seed Verified Reviews
  const insRev = db.prepare(`
    INSERT INTO DanhGia (MaSach, MaNguoiDung, MaDonHang, SoSao, NoiDung, TrangThai, NgayTao)
    VALUES (?, ?, ?, ?, ?, 'APPROVED', ?)
  `);
  insRev.run(b1.MaSach, customer.MaNguoiDung, rOrd1.lastInsertRowid, 5, 'Bộ sách đóng gói cẩn thận, giấy in đẹp và tặng kèm bookmark rất xinh. Rất hài lòng với NXB Kim Đồng!', '2026-11-12 10:20:00');
  insRev.run(b2.MaSach, customer.MaNguoiDung, rOrd1.lastInsertRowid, 5, 'Bản in mới sắc nét, giao hàng nhanh đúng hẹn.', '2026-11-12 10:25:00');
}

function getDb(reset = false, customPath = null) {
  if (customPath === ':memory:') {
    const mem = new DatabaseSync(':memory:');
    createSchema(mem);
    seedData(mem);
    return mem;
  }
  if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });
  const targetPath = customPath || DB_PATH;
  if (reset) {
    if (dbInstance) {
      dbInstance.close();
      dbInstance = null;
    }
    if (fs.existsSync(targetPath)) fs.unlinkSync(targetPath);
  }
  if (!dbInstance) {
    dbInstance = new DatabaseSync(targetPath);
    createSchema(dbInstance);
    seedData(dbInstance);
  }
  return dbInstance;
}

if (require.main === module) {
  const isReset = process.argv.includes('--reset');
  const db = getDb(isReset);
  const stats = {
    users: db.prepare('SELECT COUNT(*) AS c FROM NguoiDung').get().c,
    categories: db.prepare('SELECT COUNT(*) AS c FROM DanhMuc').get().c,
    books: db.prepare('SELECT COUNT(*) AS c FROM Sach').get().c,
    promos: db.prepare('SELECT COUNT(*) AS c FROM KhuyenMai').get().c,
    orders: db.prepare('SELECT COUNT(*) AS c FROM DonHang').get().c,
  };
  console.log('Database initialized at:', DB_PATH, stats);
}

module.exports = { getDb, DB_PATH };
