// ============================================================================
// HTTP Server Entry Point - Website bán sách NXB Kim Đồng (PTDA01 - Nhóm 04)
// ============================================================================
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');
const { getDb } = require('./db');
const { getCurrentUser } = require('./auth');
const { handlePublicApi } = require('./routes/public');
const { handleAdminApi } = require('./routes/admin');
const { handleChatbotApi } = require('./routes/chatbot');

const PORT = Number(process.env.APP_PORT || process.env.PORT || 3000);
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

function sendJson(res, statusCode, data) {
  if (res.headersSent) return true;
  const payload = JSON.stringify(data);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  });
  res.end(payload);
  return true;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 2 * 1024 * 1024) reject(new Error('Payload quá lớn'));
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Dữ liệu JSON không hợp lệ'));
      }
    });
    req.on('error', reject);
  });
}

function serveFile(res, filePath, statusCode = 200) {
  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  const content = fs.readFileSync(filePath);
  res.writeHead(statusCode, {
    'Content-Type': mime,
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(content);
}

function createAppServer(db) {
  return http.createServer(async (req, res) => {
    const cleanReqUrl = String(req.url || '/').replace(/^\/{2,}/, '/');
    const parsed = new URL(cleanReqUrl, `http://${req.headers.host || 'localhost'}`);
    const pathname = parsed.pathname.replace(/\/{2,}/g, '/');
    const query = Object.fromEntries(parsed.searchParams.entries());

    try {
      // 1. API Routes (with CORS preflight support)
      if (pathname.startsWith('/api/')) {
        if (req.method === 'OPTIONS') {
          res.writeHead(204, {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization',
            'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
          });
          return res.end();
        }
        const body = ['POST', 'PUT', 'PATCH'].includes(req.method) ? await readJsonBody(req) : {};
        if (await handleChatbotApi(req, res, pathname, body, db, sendJson)) return;
        if (await handleAdminApi(req, res, pathname, query, body, db, sendJson)) return;
        if (await handlePublicApi(req, res, pathname, query, body, db, sendJson)) return;
        return sendJson(res, 404, { error: 'Đường dẫn API không tồn tại.' });
      }

      // 2. Strict Server-Side RBAC Guard on /admin HTML route (TC08)
      if (pathname === '/admin' || pathname.startsWith('/admin/')) {
        const user = getCurrentUser(req, db);
        if (!user) {
          res.writeHead(302, { Location: '/?view=login&next=/admin' });
          return res.end();
        }
        if (!['ADMIN', 'EDITOR', 'STAFF'].includes(user.VaiTro)) {
          res.writeHead(403, { 'Content-Type': 'text/html; charset=utf-8' });
          return res.end(`<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>403 – Từ chối truy cập</title>
            <style>body{font-family:'Segoe UI',sans-serif;background:#faf8f5;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0}
            .box{background:#fff;padding:36px;border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.08);max-width:460px;text-align:center;border-top:5px solid #D51C24}
            h1{color:#D51C24;margin:0 0 10px}p{color:#475569;line-height:1.6}
            a{display:inline-block;margin-top:16px;padding:10px 20px;background:#D51C24;color:#fff;text-decoration:none;border-radius:8px;font-weight:600}</style></head>
            <body><div class="box"><h1>403 – Từ chối truy cập</h1>
            <p>Tài khoản <b>${user.Email}</b> (Vai trò: Khách hàng) không có quyền truy cập khu vực quản trị <code>/admin</code>.</p>
            <a href="/">Quay về Trang chủ</a></div></body></html>`);
        }
        return serveFile(res, path.join(PUBLIC_DIR, 'admin.html'));
      }

      // 3. Static Assets (CSS, JS, Images)
      if (pathname.startsWith('/css/') || pathname.startsWith('/js/') || pathname.startsWith('/img/')) {
        const safeRel = path.normalize(pathname).replace(/^(\.\.(\/|\\|$))+/, '');
        const fullPath = path.join(PUBLIC_DIR, safeRel);
        if (fullPath.startsWith(PUBLIC_DIR) && fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
          return serveFile(res, fullPath);
        }
        res.writeHead(404);
        return res.end('Not found');
      }

      // 4. Customer Storefront SPA Fallback
      return serveFile(res, path.join(PUBLIC_DIR, 'index.html'));
    } catch (err) {
      if (pathname.startsWith('/api/')) {
        return sendJson(res, 400, { error: err.message || 'Lỗi máy chủ nội bộ.' });
      }
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Lỗi máy chủ: ' + err.message);
    }
  });
}

if (require.main === module) {
  const db = getDb(false);
  const server = createAppServer(db);
  server.listen(PORT, () => {
    console.log(`==========================================================`);
    console.log(`  WEBSITE BÁN SÁCH NXB KIM ĐỒNG (PTDA01 - NHÓM 04)`);
    console.log(`  Trang khách hàng : http://localhost:${PORT}/`);
    console.log(`  Trang quản trị   : http://localhost:${PORT}/admin`);
    console.log(`==========================================================`);
  });
}

module.exports = { createAppServer };
