// ============================================================================
// Book Cover Component (Studio Illustrated Artwork + Realistic 3D Book Spine)
// ============================================================================
(function (global) {
  function esc(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getBookCoverUrl(book) {
    if (book && book.AnhBia) return book.AnhBia;
    const cat = Number(book && book.MaDanhMuc);
    if (cat === 2) return '/img/cover_vn_nature.jpg';
    if (cat === 5) return '/img/cover_vn_history.jpg';
    if (cat === 6) return '/img/cover_wings_youth.jpg';
    if (cat === 7) return '/img/cover_scifi_space.jpg';
    if (cat === 4 && book.NhomDoTuoi === '0-6') return '/img/cover_ehon_whale.jpg';
    if (cat === 8) return '/img/cover_detective_kyoto.jpg';
    return '/img/cover_manga_sky.jpg';
  }

  function renderBook3D(book, large = false) {
    const rawUrl = getBookCoverUrl(book);
    const imgUrl = esc(rawUrl);
    const imprint = esc(book.TuSach || 'NXB Kim Đồng');
    const title = esc(book.TenSach || '');
    const cls = large ? 'detail-book-3d' : 'book-3d';
    const isRealCover = rawUrl.includes('cover_real_');
    return `
      <div class="${cls}">
        <img src="${imgUrl}" alt="${title}" loading="lazy" />
        ${isRealCover ? '' : `
          <div class="book-spine-ribbon">
            <small>${imprint}</small>
            <span>${title}</span>
          </div>
        `}
      </div>
    `;
  }

  global.getBookCoverUrl = getBookCoverUrl;
  global.renderBook3D = renderBook3D;
})(window);
