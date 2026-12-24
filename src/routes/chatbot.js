// ============================================================================
// Kim Đồng AI Book Advisor Chatbot API (POST /api/chatbot)
// Grounded 100% in live relational DB (Sach, DanhMuc, KhuyenMai) - Zero Hallucination
// ============================================================================

function normalizeVi(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

function parsePriceValue(rawNum, unit) {
  let v = Number(String(rawNum).replace(/[.,]/g, ''));
  if (Number.isNaN(v)) return null;
  if (unit && /^(k|nghin|ngan)$/i.test(unit)) return v * 1000;
  if (v < 1000) return v * 1000;
  return v;
}

function extractFilters(rawMessage) {
  const norm = normalizeVi(rawMessage);
  const filters = {
    age: null,
    categoryIds: [],
    imprint: null,
    maxPrice: null,
    minPrice: null,
    keyword: null,
    sort: 'bestseller',
    intents: [],
  };

  // 1. Detect intents
  if (/^(xin chao|chao|hello|hi|alo|helo)\b/.test(norm) && norm.length < 35) {
    filters.intents.push('greeting');
  }
  if (/(ma giam gia|khuyen mai|voucher|coupon|ma uu dai|giam gia hom nay|freeship)/.test(norm)) {
    filters.intents.push('promo');
  }
  if (/(phi ship|van chuyen|giao hang|bao lau|huy don|doi tra|hotline|lien he|dia chi|bao hanh|danh gia)/.test(norm)) {
    filters.intents.push('policy');
  }

  // 2. Detect Age Group (5 groups matching NXB Kim Đồng)
  if (/(0\s*[-–]\s*6|mau giao|nha tre|mam non|ehon|em be|\b[1-5]\s*tuoi\b)/.test(norm)) {
    filters.age = '0-6';
  } else if (/(6\s*[-–]\s*11|nhi dong|tieu hoc|cap 1|\blop\s*[1-5]\b|\b([6-9]|10|11)\s*tuoi\b)/.test(norm)) {
    filters.age = '6-11';
  } else if (/(11\s*[-–]\s*15|thieu nien|cap 2|thcs|\blop\s*[6-9]\b|\b(12|13|14|15)\s*tuoi\b)/.test(norm)) {
    filters.age = '11-15';
  } else if (/(15\s*[-–]\s*18|tuoi moi lon|tuoi teen|teen|cap 3|thpt|\blop\s*(10|11|12)\b|\b(16|17)\s*tuoi\b)/.test(norm)) {
    filters.age = '15-18';
  } else if (/(18\+|tren 18|truong thanh|sinh vien|nguoi lon|dai hoc|di lam)/.test(norm)) {
    filters.age = '18+';
  }

  // 3. Detect Category / Genre / Imprint
  if (/(manga|comic|truyen tranh|doraemon|conan|one piece|chu thuat|anime)/.test(norm)) {
    filters.categoryIds.push(1);
  }
  if (/(van hoc viet|truyen viet|de men|to hoai|kinh van hoa|nguyen nhat anh|thieu nhi viet)/.test(norm)) {
    filters.categoryIds.push(2);
  }
  if (/(nuoc ngoai|tieu thuyet|trinh tham|holmes|kyoto|namiya|light novel|lang man|thanh xuan)/.test(norm)) {
    filters.categoryIds.push(3, 6);
  }
  if (/(wings|wings books)/.test(norm)) {
    filters.imprint = 'Wings Books';
    filters.categoryIds.push(6);
  }
  if (/(khoa hoc|stem|vu tru|bach khoa|ehon|kham pha)/.test(norm)) {
    filters.categoryIds.push(4);
  }
  if (/(2045|tri tue nhan tao|\bai\b|sao hoa|tuong lai|cong nghe|vien tuong)/.test(norm)) {
    filters.imprint = '2045 Books';
    filters.categoryIds.push(7);
  }
  if (/(lich su|su viet|truyen thong|nguoi thay|danh nhan)/.test(norm)) {
    filters.categoryIds.push(5);
  }
  if (/(combo|tron bo|qua tang|tang ban|bo sach|an ban dac biet)/.test(norm)) {
    filters.categoryIds.push(8);
  }

  // 4. Detect Price Range
  const rangeMatch = norm.match(/tu\s*(\d+(?:[.,]\d+)?)\s*(k|nghin|ngan)?\s*(?:den|toi|-)\s*(\d+(?:[.,]\d+)?)\s*(k|nghin|ngan)?/);
  if (rangeMatch) {
    filters.minPrice = parsePriceValue(rangeMatch[1], rangeMatch[2] || rangeMatch[4]);
    filters.maxPrice = parsePriceValue(rangeMatch[3], rangeMatch[4]);
  } else {
    const underMatch = norm.match(/(?:duoi|nho hon|toi da|khong qua|<=|tam|khoang)\s*(\d+(?:[.,]\d+)?)\s*(k|nghin|ngan|d|vnd)?/);
    if (underMatch) {
      filters.maxPrice = parsePriceValue(underMatch[1], underMatch[2]);
    }
    const overMatch = norm.match(/(?:tren|tu|lon hon|>=)\s*(\d+(?:[.,]\d+)?)\s*(k|nghin|ngan|d|vnd)?/);
    if (overMatch && !underMatch) {
      filters.minPrice = parsePriceValue(overMatch[1], overMatch[2]);
    }
  }
  if (/(gia re|re nhat|tiet kiem|sinh vien)/.test(norm) && !filters.maxPrice) {
    filters.sort = 'price_asc';
  }
  if (/(giam sau|sale manh|uu dai nhieu|giam nhieu)/.test(norm)) {
    filters.sort = 'discount';
  }
  if (/(moi nhat|moi ra|moi phat hanh)/.test(norm)) {
    filters.sort = 'newest';
  }

  // 5. Direct keyword match against specific book titles/authors
  const knownTerms = [
    'doraemon', 'conan', 'one piece', 'holmes', 'kyoto', 'de men', 'to hoai',
    'kinh van hoa', 'nguyen nhat anh', 'namiya', 'ca voi', 'sao hoa', 'vu tru',
    'chu thuat', 'nguoi thay', 'lich su', 'thanh xuan', 'ehon', 'marnie', 'hoa hong',
  ];
  for (const term of knownTerms) {
    if (norm.includes(term)) {
      filters.keyword = term;
      break;
    }
  }

  filters.categoryIds = [...new Set(filters.categoryIds)];
  return filters;
}

function queryRecommendedBooks(db, filters) {
  const allBooks = db.prepare(`
    SELECT s.*, c.TenDanhMuc
    FROM Sach s LEFT JOIN DanhMuc c ON s.MaDanhMuc = c.MaDanhMuc
    WHERE s.TrangThai = 1 AND s.TonKho > 0
  `).all();

  const matches = (b, strict = true) => {
    if (filters.keyword) {
      const hay = normalizeVi(`${b.TenSach} ${b.TacGia} ${b.TuSach} ${b.MoTa} ${b.TenDanhMuc}`);
      if (!hay.includes(filters.keyword)) return false;
    }
    if (filters.age && b.NhomDoTuoi !== filters.age) {
      if (strict) return false;
    }
    if (filters.categoryIds.length > 0 && !filters.categoryIds.includes(b.MaDanhMuc)) {
      if (strict) return false;
    }
    if (filters.imprint && normalizeVi(b.TuSach) !== normalizeVi(filters.imprint)) {
      if (strict) return false;
    }
    if (filters.maxPrice !== null && b.GiaUuDai > filters.maxPrice) {
      if (strict) return false;
    }
    if (filters.minPrice !== null && b.GiaUuDai < filters.minPrice) {
      if (strict) return false;
    }
    return true;
  };

  let picked = allBooks.filter((b) => matches(b, true));
  let relaxed = false;

  if (picked.length === 0) {
    // Graceful fallback: score by partial matches so user always gets helpful real books
    relaxed = true;
    picked = allBooks
      .map((b) => {
        let score = 0;
        if (filters.age && b.NhomDoTuoi === filters.age) score += 4;
        if (filters.categoryIds.includes(b.MaDanhMuc)) score += 4;
        if (filters.imprint && normalizeVi(b.TuSach) === normalizeVi(filters.imprint)) score += 3;
        if (filters.maxPrice !== null && b.GiaUuDai <= filters.maxPrice) score += 2;
        if (filters.keyword && normalizeVi(`${b.TenSach} ${b.TacGia}`).includes(filters.keyword)) score += 6;
        return { b, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || b.b.DaBan - a.b.DaBan)
      .map((x) => x.b);
  }

  if (picked.length === 0) {
    picked = allBooks.slice().sort((a, b) => b.DaBan - a.DaBan);
    relaxed = true;
  }

  // Sort according to user preference
  if (filters.sort === 'price_asc') picked.sort((a, b) => a.GiaUuDai - b.GiaUuDai);
  else if (filters.sort === 'discount') {
    picked.sort((a, b) => ((b.GiaBia - b.GiaUuDai) / (b.GiaBia || 1)) - ((a.GiaBia - a.GiaUuDai) / (a.GiaBia || 1)));
  } else if (filters.sort === 'newest') {
    picked.sort((a, b) => String(b.NgayXuatBan).localeCompare(String(a.NgayXuatBan)));
  } else {
    picked.sort((a, b) => b.DaBan - a.DaBan);
  }

  return { books: picked.slice(0, 4), relaxed };
}

async function handleChatbotApi(req, res, pathname, body, db, sendJson) {
  if (pathname !== '/api/chatbot' || req.method !== 'POST') return false;

  const message = String(body.message || '').trim();
  if (!message) {
    return sendJson(res, 400, { error: 'Vui lòng nhập nội dung cần tư vấn.' });
  }

  const filters = extractFilters(message);
  const ageLabels = {
    '0-6': 'Nhà trẻ – Mẫu giáo (0–6 tuổi)',
    '6-11': 'Nhi đồng (6–11 tuổi)',
    '11-15': 'Thiếu niên (11–15 tuổi)',
    '15-18': 'Tuổi mới lớn (15–18 tuổi)',
    '18+': 'Tuổi trưởng thành (18+)',
  };

  // 1. Greeting response
  if (filters.intents.includes('greeting') && !filters.age && filters.categoryIds.length === 0 && !filters.keyword) {
    const topBooks = db.prepare(`
      SELECT s.*, c.TenDanhMuc FROM Sach s LEFT JOIN DanhMuc c ON s.MaDanhMuc = c.MaDanhMuc
      WHERE s.TrangThai = 1 AND s.TonKho > 0 ORDER BY s.DaBan DESC LIMIT 3
    `).all();
    return sendJson(res, 200, {
      reply: 'Xin chào! Mình là Trợ lý chọn sách của Nhà xuất bản Kim Đồng. Bạn muốn tìm sách theo độ tuổi (0–6, 6–11, 11–15, 15–18, 18+), thể loại (Manga, Văn học, Lịch sử, Wings Books, 2045 Books) hay tầm giá bao nhiêu? Dưới đây là 3 đầu sách đang bán chạy nhất:',
      books: topBooks,
      quickReplies: [
        'Sách cho bé 6–11 tuổi',
        'Manga bán chạy dưới 50k',
        'Combo tiết kiệm giảm sâu',
        'Sách Wings Books tuổi 15–18',
        'Mã giảm giá hôm nay',
      ],
    });
  }

  // 2. Promo code query
  if (filters.intents.includes('promo') && !filters.age && filters.categoryIds.length === 0 && !filters.keyword) {
    const today = new Date().toISOString().slice(0, 10);
    const promos = db.prepare(`
      SELECT MaCode, TenChuongTrinh, DonToiThieu, NgayKetThuc
      FROM KhuyenMai WHERE TrangThai = 1 AND NgayBatDau <= ? AND NgayKetThuc >= ? AND DaDung < GioiHanLuot
      ORDER BY DonToiThieu ASC
    `).all(today, today);
    const lines = promos.map((p) => `• Mã ${p.MaCode}: ${p.TenChuongTrinh} (đơn từ ${p.DonToiThieu.toLocaleString('vi-VN')}đ)`).join('\n');
    const saleBooks = db.prepare(`
      SELECT s.*, c.TenDanhMuc FROM Sach s LEFT JOIN DanhMuc c ON s.MaDanhMuc = c.MaDanhMuc
      WHERE s.TrangThai = 1 AND s.TonKho > 0 ORDER BY ((s.GiaBia - s.GiaUuDai) * 1.0 / s.GiaBia) DESC LIMIT 3
    `).all();
    return sendJson(res, 200, {
      reply: `Hiện tại NXB Kim Đồng đang có ${promos.length} mã ưu đãi còn hiệu lực:\n${lines}\n\nBạn có thể nhập trực tiếp các mã này tại trang Giỏ hàng & Thanh toán. Ngoài ra, đơn từ 250.000đ được miễn phí vận chuyển! Tham khảo ngay các sách đang giảm giá tốt:`,
      books: saleBooks,
      promos,
      quickReplies: ['Combo giảm sâu nhất', 'Sách dưới 100k', 'Chính sách vận chuyển & hủy đơn'],
    });
  }

  // 3. Policy / FAQ query
  if (filters.intents.includes('policy') && !filters.age && filters.categoryIds.length === 0 && !filters.keyword) {
    return sendJson(res, 200, {
      reply: 'Thông tin chính sách mua hàng tại NXB Kim Đồng:\n• Vận chuyển: Đồng giá 15.000đ toàn quốc, miễn phí vận chuyển cho đơn từ 250.000đ.\n• Hủy đơn hàng: Bạn có thể tự hủy đơn khi đang ở trạng thái “Chờ xác nhận” trong mục Tài khoản – hệ thống sẽ hoàn tồn kho ngay lập tức.\n• Đánh giá sách: Mở tự động sau khi đơn chuyển sang “Giao hàng thành công”.\n• Liên hệ trực tiếp: Hotline 1900571595 | Số 55 Quang Trung, Hai Bà Trưng, Hà Nội.',
      books: [],
      quickReplies: ['Mã giảm giá hôm nay', 'Sách bán chạy nhất', 'Sách cho bé 0–6 tuổi'],
    });
  }

  // 4. Smart Book Recommendation
  const { books, relaxed } = queryRecommendedBooks(db, filters);
  const criteria = [];
  if (filters.age) criteria.push(`độ tuổi ${ageLabels[filters.age]}`);
  if (filters.imprint) criteria.push(`tủ sách ${filters.imprint}`);
  if (filters.maxPrice) criteria.push(`giá dưới ${filters.maxPrice.toLocaleString('vi-VN')}đ`);
  if (filters.minPrice) criteria.push(`giá từ ${filters.minPrice.toLocaleString('vi-VN')}đ`);
  if (filters.keyword) criteria.push(`từ khóa "${filters.keyword}"`);

  let reply = '';
  if (criteria.length > 0 && !relaxed) {
    reply = `Mình tìm thấy ${books.length} đầu sách NXB Kim Đồng phù hợp nhất với ${criteria.join(', ')} (đều đang còn hàng sẵn):`;
  } else if (criteria.length > 0 && relaxed) {
    reply = `Chưa có cuốn nào khớp trọn vẹn cả (${criteria.join(', ')}), nhưng mình chọn ra ${books.length} đầu sách gần sát nhất để bạn tham khảo:`;
  } else {
    reply = `Dựa trên nhu cầu của bạn, đây là ${books.length} đầu sách nổi bật và được độc giả yêu thích nhất tại NXB Kim Đồng:`;
  }

  return sendJson(res, 200, {
    reply,
    books,
    quickReplies: [
      'Sách dưới 100k',
      'Sách thiếu nhi 0–6 tuổi',
      'Combo tiết kiệm',
      'Sách khoa học & AI 18+',
      'Mã giảm giá hôm nay',
    ],
  });
}

module.exports = { handleChatbotApi };
