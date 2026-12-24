-- ============================================================================
-- DỮ LIỆU MẪU KHỞI TẠO - WEBSITE BÁN SÁCH NXB KIM ĐỒNG (PTDA01)
-- ============================================================================
USE KimDongBookStore;
GO

INSERT INTO DanhMuc (TenDanhMuc, DuongDan, MoTa, MaDanhMucCha, ThuTu) VALUES
(N'Manga - Comic', 'manga-comic', N'Truyện tranh Nhật Bản và comic bản quyền NXB Kim Đồng', NULL, 1),
(N'Văn học Việt Nam', 'van-hoc-viet-nam', N'Tác phẩm văn học thiếu nhi và tuổi mới lớn trong nước', NULL, 2),
(N'Văn học nước ngoài', 'van-hoc-nuoc-ngoai', N'Tiểu thuyết, light novel và văn học kinh điển thế giới', NULL, 3),
(N'Kiến thức - Khoa học', 'kien-thuc-khoa-hoc', N'Sách bách khoa, STEM và khám phá thế giới cho trẻ em', NULL, 4),
(N'Lịch sử - Truyền thống', 'lich-su-truyen-thong', N'Lịch sử Việt Nam bằng tranh, danh nhân và văn hóa dân tộc', NULL, 5),
(N'Wings Books', 'wings-books', N'Thương hiệu sách trẻ hiện đại thuộc NXB Kim Đồng', 3, 6),
(N'2045 Books', '2045-books', N'Tủ sách khoa học viễn tưởng và công nghệ tương lai', 4, 7),
(N'Combo & Ấn bản đặc biệt', 'combo-dac-biet', N'Trọn bộ combo ưu đãi và phiên bản giới hạn sưu tầm', NULL, 8);

INSERT INTO KhuyenMai (MaCode, TenChuongTrinh, LoaiGiam, GiaTriGiam, GiamToiDa, DonToiThieu, NgayBatDau, NgayKetThuc, GioiHanLuot) VALUES
('KIMDONG10', N'Ưu đãi độc giả Kim Đồng giảm 10%', 'PERCENT', 10, 50000, 100000, '2026-01-01', '2027-12-31', 500),
('THIEUNHI20K', N'Giảm trực tiếp 20.000đ cho đơn từ 150.000đ', 'FIXED', 20000, 20000, 150000, '2026-01-01', '2027-12-31', 300),
('FREESHIP', N'Hỗ trợ 15.000đ phí vận chuyển', 'FIXED', 15000, 15000, 80000, '2026-01-01', '2027-12-31', 500),
('HETHAN50', N'Mã ưu đãi đã hết hạn (phục vụ kiểm thử TC12)', 'PERCENT', 50, 100000, 50000, '2025-01-01', '2025-12-31', 10);
GO
