// ============================================================================
// Authentication (scrypt hashing + HMAC-SHA256 HttpOnly cookie) & RBAC Middleware
// ============================================================================
const crypto = require('node:crypto');

const SESSION_SECRET = process.env.SESSION_SECRET || 'KimDong_PTDA01_Nhom4_Secret_2026!@#';
const COOKIE_NAME = 'kd_session';

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.startsWith('scrypt$')) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3) return false;
  const [, salt, originalHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

function signToken(payloadObj) {
  const payload = {
    ...payloadObj,
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000, // 7 ngày
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (data.exp && Date.now() > data.exp) return null;
    return data;
  } catch {
    return null;
  }
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const cookies = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > -1) {
      const k = part.slice(0, idx).trim();
      const v = decodeURIComponent(part.slice(idx + 1).trim());
      cookies[k] = v;
    }
  }
  return cookies;
}

function setSessionCookie(res, token) {
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 24 * 3600}`
  );
}

function clearSessionCookie(res) {
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`
  );
}

function getCurrentUser(req, db) {
  let token = '';
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    token = req.headers.authorization.slice(7).trim();
  }
  if (!token) {
    const cookies = parseCookies(req);
    token = cookies[COOKIE_NAME];
  }
  const decoded = verifyToken(token);
  if (!decoded || !decoded.id) return null;
  const user = db.prepare(
    'SELECT MaNguoiDung, HoTen, Email, SoDienThoai, DiaChi, VaiTro, TrangThai, NgayTao FROM NguoiDung WHERE MaNguoiDung = ?'
  ).get(decoded.id);
  if (!user || user.TrangThai !== 1) return null;
  return user;
}

// Strict HTML escaping against Stored/Reflected XSS (TC10)
function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const ROLE_LABELS = {
  ADMIN: 'Quản trị viên',
  EDITOR: 'Biên tập viên',
  STAFF: 'Nhân viên đơn hàng',
  CUSTOMER: 'Khách hàng',
};

const ORDER_STATUS_LABELS = {
  PENDING: 'Chờ xác nhận',
  PACKING: 'Đang đóng gói',
  SHIPPING: 'Đang giao hàng',
  DELIVERED: 'Giao hàng thành công',
  CANCELLED: 'Đã hủy',
};

const ALLOWED_ORDER_TRANSITIONS = {
  PENDING: ['PACKING', 'SHIPPING', 'CANCELLED'],
  PACKING: ['SHIPPING', 'CANCELLED'],
  SHIPPING: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

const ORDER_STATUS_ALIASES = {
  PENDING: 'PENDING',
  'CHỜ XÁC NHẬN': 'PENDING',
  'CHO XAC NHAN': 'PENDING',
  PACKING: 'PACKING',
  'ĐANG ĐÓNG GÓI': 'PACKING',
  'DANG DONG GOI': 'PACKING',
  'ĐÃ XÁC NHẬN': 'PACKING',
  SHIPPING: 'SHIPPING',
  'ĐANG GIAO': 'SHIPPING',
  'ĐANG GIAO HÀNG': 'SHIPPING',
  'DANG GIAO': 'SHIPPING',
  'DANG GIAO HANG': 'SHIPPING',
  DELIVERED: 'DELIVERED',
  'ĐÃ GIAO': 'DELIVERED',
  'GIAO HÀNG THÀNH CÔNG': 'DELIVERED',
  'HOÀN THÀNH': 'DELIVERED',
  CANCELLED: 'CANCELLED',
  'ĐÃ HỦY': 'CANCELLED',
  'DA HUY': 'CANCELLED',
};

function normalizeOrderStatus(raw) {
  const key = String(raw || '').trim().toUpperCase();
  return ORDER_STATUS_ALIASES[key] || String(raw || '').trim();
}

module.exports = {
  hashPassword,
  verifyPassword,
  signToken,
  verifyToken,
  setSessionCookie,
  clearSessionCookie,
  getCurrentUser,
  escapeHtml,
  ROLE_LABELS,
  ORDER_STATUS_LABELS,
  ALLOWED_ORDER_TRANSITIONS,
  normalizeOrderStatus,
};
