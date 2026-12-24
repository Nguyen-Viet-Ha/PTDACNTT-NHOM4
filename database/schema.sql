-- ============================================================================
-- CƠ SỞ DỮ LIỆU WEBSITE BÁN SÁCH NXB KIM ĐỒNG (PTDA01 - NHÓM 04)
-- Hệ quản trị: Microsoft SQL Server (T-SQL) - Chuẩn hóa 3NF (8 thực thể lõi)
-- ============================================================================

CREATE DATABASE KimDongBookStore;
GO
USE KimDongBookStore;
GO

-- 1. Bảng Người dùng (NguoiDung) - Hỗ trợ phân quyền RBAC 4 vai trò
CREATE TABLE NguoiDung (
    MaNguoiDung INT IDENTITY(1,1) PRIMARY KEY,
    HoTen NVARCHAR(120) NOT NULL,
    Email NVARCHAR(150) NOT NULL UNIQUE,
    MatKhauHash NVARCHAR(255) NOT NULL,
    SoDienThoai NVARCHAR(20) NOT NULL,
    DiaChi NVARCHAR(300) NULL,
    VaiTro NVARCHAR(20) NOT NULL DEFAULT 'CUSTOMER'
        CHECK (VaiTro IN ('ADMIN', 'EDITOR', 'STAFF', 'CUSTOMER')),
    TrangThai BIT NOT NULL DEFAULT 1, -- 1: Hoạt động, 0: Bị khóa
    NgayTao DATETIME2 NOT NULL DEFAULT GETDATE()
);

-- 2. Bảng Danh mục sách (DanhMuc) - Hỗ trợ cây phân cấp cha - con
CREATE TABLE DanhMuc (
    MaDanhMuc INT IDENTITY(1,1) PRIMARY KEY,
    TenDanhMuc NVARCHAR(120) NOT NULL,
    DuongDan NVARCHAR(140) NOT NULL UNIQUE,
    MoTa NVARCHAR(300) NULL,
    MaDanhMucCha INT NULL REFERENCES DanhMuc(MaDanhMuc),
    ThuTu INT NOT NULL DEFAULT 0,
    TrangThai BIT NOT NULL DEFAULT 1
);

-- 3. Bảng Sách / Sản phẩm (Sach)
CREATE TABLE Sach (
    MaSach INT IDENTITY(1,1) PRIMARY KEY,
    MaSKU NVARCHAR(40) NOT NULL UNIQUE,
    TenSach NVARCHAR(220) NOT NULL,
    MaDanhMuc INT NOT NULL REFERENCES DanhMuc(MaDanhMuc),
    NhomDoTuoi NVARCHAR(40) NOT NULL
        CHECK (NhomDoTuoi IN ('0-6', '6-11', '11-15', '15-18', '18+')),
    TuSach NVARCHAR(80) NULL, -- VD: Kim Đồng, Wings Books, 2045 Books
    TacGia NVARCHAR(150) NOT NULL,
    DichGia NVARCHAR(150) NULL,
    GiaBia INT NOT NULL CHECK (GiaBia >= 0),
    GiaUuDai INT NOT NULL CHECK (GiaUuDai >= 0),
    TonKho INT NOT NULL DEFAULT 0 CHECK (TonKho >= 0),
    KhuonKho NVARCHAR(40) NULL,
    SoTrang INT NULL,
    LoaiBia NVARCHAR(50) NULL,
    TrongLuongGram INT NULL,
    NgayXuatBan DATE NULL,
    MoTa NVARCHAR(MAX) NULL,
    MauBia NVARCHAR(20) NULL,
    NoiBat BIT NOT NULL DEFAULT 0,
    DaBan INT NOT NULL DEFAULT 0,
    TrangThai BIT NOT NULL DEFAULT 1,
    NgayTao DATETIME2 NOT NULL DEFAULT GETDATE()
);

-- 4. Bảng Giỏ hàng (GioHang)
CREATE TABLE GioHang (
    MaGioHang INT IDENTITY(1,1) PRIMARY KEY,
    MaNguoiDung INT NOT NULL REFERENCES NguoiDung(MaNguoiDung) ON DELETE CASCADE,
    MaSach INT NOT NULL REFERENCES Sach(MaSach) ON DELETE CASCADE,
    SoLuong INT NOT NULL CHECK (SoLuong > 0),
    NgayCapNhat DATETIME2 NOT NULL DEFAULT GETDATE(),
    CONSTRAINT UQ_GioHang_User_Book UNIQUE (MaNguoiDung, MaSach)
);

-- 5. Bảng Khuyến mãi / Mã giảm giá (KhuyenMai)
CREATE TABLE KhuyenMai (
    MaKhuyenMai INT IDENTITY(1,1) PRIMARY KEY,
    MaCode NVARCHAR(40) NOT NULL UNIQUE,
    TenChuongTrinh NVARCHAR(180) NOT NULL,
    LoaiGiam NVARCHAR(20) NOT NULL CHECK (LoaiGiam IN ('PERCENT', 'FIXED')),
    GiaTriGiam INT NOT NULL CHECK (GiaTriGiam > 0),
    GiamToiDa INT NULL,
    DonToiThieu INT NOT NULL DEFAULT 0,
    NgayBatDau DATE NOT NULL,
    NgayKetThuc DATE NOT NULL,
    GioiHanLuot INT NOT NULL DEFAULT 100,
    DaDung INT NOT NULL DEFAULT 0,
    TrangThai BIT NOT NULL DEFAULT 1
);

-- 6. Bảng Đơn hàng (DonHang)
CREATE TABLE DonHang (
    MaDonHang INT IDENTITY(1,1) PRIMARY KEY,
    MaDonCode NVARCHAR(40) NOT NULL UNIQUE,
    MaNguoiDung INT NOT NULL REFERENCES NguoiDung(MaNguoiDung),
    TenNguoiNhan NVARCHAR(120) NOT NULL,
    SoDienThoaiNhan NVARCHAR(20) NOT NULL,
    DiaChiGiao NVARCHAR(350) NOT NULL,
    GhiChu NVARCHAR(300) NULL,
    PhuongThucTT NVARCHAR(40) NOT NULL CHECK (PhuongThucTT IN ('COD', 'BANK_SIM', 'WALLET_SIM')),
    TamTinh INT NOT NULL,
    PhiVanChuyen INT NOT NULL DEFAULT 0,
    MaKhuyenMai INT NULL REFERENCES KhuyenMai(MaKhuyenMai),
    SoTienGiam INT NOT NULL DEFAULT 0,
    TongTien INT NOT NULL,
    TrangThai NVARCHAR(30) NOT NULL DEFAULT 'PENDING'
        CHECK (TrangThai IN ('PENDING', 'PACKING', 'SHIPPING', 'DELIVERED', 'CANCELLED')),
    NgayDat DATETIME2 NOT NULL DEFAULT GETDATE(),
    NgayCapNhat DATETIME2 NOT NULL DEFAULT GETDATE()
);

-- 7. Bảng Chi tiết đơn hàng (ChiTietDonHang) - Tách quan hệ N-N
CREATE TABLE ChiTietDonHang (
    MaChiTiet INT IDENTITY(1,1) PRIMARY KEY,
    MaDonHang INT NOT NULL REFERENCES DonHang(MaDonHang) ON DELETE CASCADE,
    MaSach INT NOT NULL REFERENCES Sach(MaSach),
    TenSachLuu NVARCHAR(220) NOT NULL,
    DonGia INT NOT NULL,
    SoLuong INT NOT NULL CHECK (SoLuong > 0),
    ThanhTien INT NOT NULL
);

-- 8. Bảng Đánh giá / Bình luận (DanhGia)
CREATE TABLE DanhGia (
    MaDanhGia INT IDENTITY(1,1) PRIMARY KEY,
    MaSach INT NOT NULL REFERENCES Sach(MaSach) ON DELETE CASCADE,
    MaNguoiDung INT NOT NULL REFERENCES NguoiDung(MaNguoiDung),
    MaDonHang INT NOT NULL REFERENCES DonHang(MaDonHang),
    SoSao TINYINT NOT NULL CHECK (SoSao BETWEEN 1 AND 5),
    NoiDung NVARCHAR(1000) NOT NULL,
    TrangThai NVARCHAR(20) NOT NULL DEFAULT 'APPROVED'
        CHECK (TrangThai IN ('PENDING', 'APPROVED', 'HIDDEN')),
    NgayTao DATETIME2 NOT NULL DEFAULT GETDATE()
);

-- Bảng nhật ký phân quyền phục vụ kiểm toán US08
CREATE TABLE LichSuPhanQuyen (
    MaLog INT IDENTITY(1,1) PRIMARY KEY,
    MaNguoiBiTacDong INT NOT NULL REFERENCES NguoiDung(MaNguoiDung),
    MaNguoiThucHien INT NOT NULL REFERENCES NguoiDung(MaNguoiDung),
    HanhDong NVARCHAR(120) NOT NULL,
    ChiTiet NVARCHAR(300) NULL,
    ThoiGian DATETIME2 NOT NULL DEFAULT GETDATE()
);

-- Chỉ mục tối ưu truy vấn (Cải tiến Sprint 2 -> Sprint 3)
CREATE INDEX IX_Sach_DanhMuc_DoTuoi ON Sach(MaDanhMuc, NhomDoTuoi);
CREATE INDEX IX_Sach_TenSach ON Sach(TenSach);
CREATE INDEX IX_DonHang_NguoiDung_TrangThai ON DonHang(MaNguoiDung, TrangThai);
CREATE INDEX IX_DanhGia_Sach_TrangThai ON DanhGia(MaSach, TrangThai);
GO
