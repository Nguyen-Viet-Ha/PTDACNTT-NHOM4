// ============================================================================
// Kim Đồng AI Book Advisor Chatbot Widget (Live DB-backed /api/chatbot)
// ============================================================================
(function (global) {
  let cbInitialized = false;
  let cbOpen = false;

  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtPrice(n) {
    return Number(n || 0).toLocaleString('vi-VN') + 'đ';
  }

  function appendMessage(role, text, books = []) {
    const box = document.getElementById('cbMessages');
    const wrap = document.createElement('div');
    wrap.className = `cb-msg ${role}`;

    const bubble = document.createElement('div');
    bubble.className = 'cb-bubble';
    bubble.textContent = text;
    wrap.appendChild(bubble);

    if (books && books.length > 0) {
      const list = document.createElement('div');
      list.className = 'cb-book-list';
      list.innerHTML = books.map((b) => `
        <div class="cb-book-card">
          <img src="${esc(global.getBookCoverUrl(b))}" alt="${esc(b.TenSach)}" onclick="openBook(${b.MaSach}); toggleChatbot(false);" />
          <div class="cb-book-info">
            <strong onclick="openBook(${b.MaSach}); toggleChatbot(false);">${esc(b.TenSach)}</strong>
            <small>${esc(b.TacGia)} • Tuổi ${esc(b.NhomDoTuoi)} • Kho: ${b.TonKho}</small>
            <div class="cb-book-price">${fmtPrice(b.GiaUuDai)}</div>
            <div class="cb-book-btns">
              <button type="button" class="cb-mini-btn" onclick="openBook(${b.MaSach}); toggleChatbot(false);">Xem chi tiết</button>
              <button type="button" class="cb-mini-btn buy" onclick="addToCart(${b.MaSach}, 1)">+ Thêm giỏ</button>
            </div>
          </div>
        </div>
      `).join('');
      wrap.appendChild(list);
    }

    box.appendChild(wrap);
    box.scrollTop = box.scrollHeight;
  }

  function renderQuickReplies(chips) {
    const bar = document.getElementById('cbQuickBar');
    bar.innerHTML = (chips || []).map((c) => `
      <button type="button" class="cb-chip" onclick="sendChatbotQuery('${esc(c).replace(/'/g, "\\'")}')">${esc(c)}</button>
    `).join('');
  }

  async function sendChatbotQuery(message) {
    const trimmed = String(message || '').trim();
    if (!trimmed) return;
    appendMessage('user', trimmed);
    const input = document.getElementById('cbInput');
    if (input) input.value = '';

    // Typing indicator
    const box = document.getElementById('cbMessages');
    const typing = document.createElement('div');
    typing.className = 'cb-msg bot';
    typing.innerHTML = `<div class="cb-bubble" style="color:#64748B;">Đang tìm sách phù hợp trong kho NXB Kim Đồng...</div>`;
    box.appendChild(typing);
    box.scrollTop = box.scrollHeight;

    try {
      const res = await fetch('/api/chatbot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: trimmed }),
      });
      const data = await res.json();
      typing.remove();
      if (!res.ok) {
        appendMessage('bot', data.error || 'Xin lỗi, mình chưa thể tra cứu lúc này.');
        return;
      }
      appendMessage('bot', data.reply, data.books || []);
      if (data.quickReplies) renderQuickReplies(data.quickReplies);
    } catch {
      typing.remove();
      appendMessage('bot', 'Không thể kết nối máy chủ tư vấn. Vui lòng thử lại.');
    }
  }

  function resetChatbot() {
    const box = document.getElementById('cbMessages');
    box.innerHTML = '';
    appendMessage(
      'bot',
      'Xin chào! Mình là Trợ lý chọn sách AI của NXB Kim Đồng 📚.\nBạn cứ nhắn độ tuổi (VD: "bé 6–11 tuổi"), thể loại ("Manga", "Wings Books", "Lịch sử", "Khoa học"), hoặc tầm giá ("dưới 100k") — mình sẽ tìm ngay những cuốn còn hàng phù hợp nhất!'
    );
    renderQuickReplies([
      'Sách cho bé 6–11 tuổi',
      'Manga bán chạy dưới 50k',
      'Combo tiết kiệm giảm sâu',
      'Sách Wings Books 15–18',
      'Mã giảm giá hôm nay',
    ]);
  }

  function toggleChatbot(forceState) {
    const win = document.getElementById('chatbotWindow');
    const tip = document.getElementById('chatbotTooltip');
    cbOpen = typeof forceState === 'boolean' ? forceState : !cbOpen;
    win.classList.toggle('hidden', !cbOpen);
    if (tip) tip.classList.toggle('hidden', cbOpen);
    if (cbOpen && !cbInitialized) {
      cbInitialized = true;
      resetChatbot();
    }
    if (cbOpen) {
      setTimeout(() => document.getElementById('cbInput')?.focus(), 100);
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('cbForm');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        sendChatbotQuery(document.getElementById('cbInput').value);
      });
    }
  });

  global.toggleChatbot = toggleChatbot;
  global.resetChatbot = resetChatbot;
  global.sendChatbotQuery = sendChatbotQuery;
})(window);
