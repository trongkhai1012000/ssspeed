/* SSspeed - mã VietQR cho từng gói, tạo ngay trên trình duyệt (không gửi dữ liệu đi đâu).
   Cùng cách tạo với cửa sổ Tài khoản trong SSspeed (Core/QrCode.cs + AboutWindow.cs):
   VietQR NAPAS 247, ngân hàng + số tài khoản + số tiền + nội dung "SSSPEED G<gói>-<mã 6 ký tự từ email>".
   Cách dùng: <article class="plan" data-pack="12T" data-price="449000">; nạp file này cuối trang. */
(function () {
  var BANK = { bin: '970407', name: 'Techcombank', account: '100120008386', owner: 'NGUYEN TRONG KHAI' };
  var SALE = { pct: 10, until: Date.parse('2026-12-31T23:59:59+07:00'), name: 'Giáng sinh', packs: ['VV'] };
  var NAMES = { '1T': 'Gói 1 tháng', '6T': 'Gói 6 tháng', '12T': 'Gói 12 tháng', 'VV': 'Gói vĩnh viễn' };
  var KEY = 'ssspeed-qr-email';

  /* ---------------------------------------------------------------- VietQR (EMVCo) */
  function tlv(id, v) { return id + (v.length < 10 ? '0' : '') + v.length + v; }
  function crc16(s) {
    var c = 0xFFFF;
    for (var i = 0; i < s.length; i++) {
      c ^= s.charCodeAt(i) << 8;
      for (var j = 0; j < 8; j++) c = (c & 0x8000) ? ((c << 1) ^ 0x1021) & 0xFFFF : (c << 1) & 0xFFFF;
    }
    return ('000' + c.toString(16).toUpperCase()).slice(-4);
  }
  function vietQr(amount, info) {
    var mai = tlv('00', 'A000000727') + tlv('01', tlv('00', BANK.bin) + tlv('01', BANK.account)) + tlv('02', 'QRIBFTTA');
    var s = tlv('00', '01') + tlv('01', amount > 0 ? '12' : '11') + tlv('38', mai) + tlv('53', '704');
    if (amount > 0) s += tlv('54', String(amount));
    s += tlv('58', 'VN');
    if (info) s += tlv('62', tlv('08', info));
    s += '6304';
    return s + crc16(s);
  }

  /* ---------------------------------------------------------------- mã QR (byte, mức M, phiên bản 1-10) */
  var DATA_CW = [0, 16, 28, 44, 64, 86, 108, 124, 154, 182, 216];
  var EC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
  var BLOCKS = [null, [1, 16, 0, 0], [1, 28, 0, 0], [1, 44, 0, 0], [2, 32, 0, 0], [2, 43, 0, 0],
    [4, 27, 0, 0], [4, 31, 0, 0], [2, 38, 2, 39], [3, 36, 2, 37], [4, 43, 1, 44]];
  var ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

  function mul(x, y) { var z = 0; for (var i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >> 7) * 0x11D); z ^= ((y >> i) & 1) * x; } return z; }
  function rsDiv(deg) {
    var r = []; for (var i = 0; i < deg; i++) r.push(0); r[deg - 1] = 1;
    var root = 1;
    for (i = 0; i < deg; i++) {
      for (var j = 0; j < deg; j++) { r[j] = mul(r[j], root); if (j + 1 < deg) r[j] ^= r[j + 1]; }
      root = mul(root, 2);
    }
    return r;
  }
  function rsRem(data, div) {
    var r = div.map(function () { return 0; });
    data.forEach(function (b) {
      var f = b ^ r[0]; r.shift(); r.push(0);
      for (var i = 0; i < r.length; i++) r[i] ^= mul(div[i], f);
    });
    return r;
  }
  function utf8(s) {
    var out = [], e = unescape(encodeURIComponent(s));
    for (var i = 0; i < e.length; i++) out.push(e.charCodeAt(i));
    return out;
  }
  function maskBit(m, r, c) {
    switch (m) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return r * c % 2 + r * c % 3 === 0;
      case 6: return (r * c % 2 + r * c % 3) % 2 === 0;
      default: return ((r + c) % 2 + r * c % 3) % 2 === 0;
    }
  }
  function encode(text) {
    var data = utf8(text), ver = 0, v;
    for (v = 1; v <= 10; v++) if (Math.floor((4 + (v < 10 ? 8 : 16) + 8 * data.length + 7) / 8) <= DATA_CW[v]) { ver = v; break; }
    if (!ver) throw new Error('QR quá dài');

    var bits = [];
    function put(val, n) { for (var i = n - 1; i >= 0; i--) bits.push((val >> i) & 1); }
    put(4, 4); put(data.length, ver < 10 ? 8 : 16);
    data.forEach(function (b) { put(b, 8); });
    put(0, Math.min(4, DATA_CW[ver] * 8 - bits.length));
    while (bits.length % 8) bits.push(0);
    var cw = [];
    for (var i = 0; i < bits.length; i += 8) { var x = 0; for (var j = 0; j < 8; j++) x = (x << 1) | bits[i + j]; cw.push(x); }
    for (var p = 0; cw.length < DATA_CW[ver]; p++) cw.push(p % 2 === 0 ? 0xEC : 0x11);

    var bl = BLOCKS[ver], ec = EC[ver], div = rsDiv(ec), dB = [], eB = [], k = 0;
    for (var g = 0; g < 2; g++) for (var n = 0; n < bl[g * 2]; n++) {
      var blk = cw.slice(k, k + bl[g * 2 + 1]); k += blk.length;
      dB.push(blk); eB.push(rsRem(blk, div));
    }
    var all = [], maxD = Math.max.apply(null, dB.map(function (b) { return b.length; }));
    for (i = 0; i < maxD; i++) dB.forEach(function (b) { if (i < b.length) all.push(b[i]); });
    for (i = 0; i < ec; i++) eB.forEach(function (b) { all.push(b[i]); });

    var size = 17 + 4 * ver, m = [], fn = [];
    for (i = 0; i < size; i++) { m.push(new Array(size).fill(false)); fn.push(new Array(size).fill(false)); }
    function set(r, c, val) { m[r][c] = val; fn[r][c] = true; }
    function finder(r0, c0) {
      for (var r = -1; r <= 7; r++) for (var c = -1; c <= 7; c++) {
        var rr = r0 + r, cc = c0 + c;
        if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
        var inner = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        set(rr, cc, inner && (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4)));
      }
    }
    finder(0, 0); finder(0, size - 7); finder(size - 7, 0);
    for (i = 8; i < size - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    var al = ALIGN[ver], last = al.length - 1;
    for (var a = 0; a < al.length; a++) for (var b = 0; b < al.length; b++) {
      if ((a === 0 && b === 0) || (a === 0 && b === last) || (a === last && b === 0)) continue;
      for (var dr = -2; dr <= 2; dr++) for (var dc = -2; dc <= 2; dc++)
        set(al[a] + dr, al[b] + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
    }
    for (i = 0; i < 9; i++) { fn[8][i] = true; fn[i][8] = true; }
    for (i = 0; i < 8; i++) { fn[8][size - 1 - i] = true; fn[size - 1 - i][8] = true; }
    if (ver >= 7) for (i = 0; i < 6; i++) for (j = 0; j < 3; j++) { fn[i][size - 11 + j] = true; fn[size - 11 + j][i] = true; }

    var idx = 0, total = all.length * 8;
    for (var right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var vert = 0; vert < size; vert++) for (j = 0; j < 2; j++) {
        var c = right - j, up = ((right + 1) & 2) === 0, r = up ? size - 1 - vert : vert;
        if (fn[r][c]) continue;
        if (idx < total) m[r][c] = ((all[idx >> 3] >> (7 - (idx & 7))) & 1) === 1;
        idx++;
      }
    }

    var best = null, bestPen = Infinity;
    for (var mask = 0; mask < 8; mask++) {
      var t = m.map(function (row) { return row.slice(); });
      for (r = 0; r < size; r++) for (c = 0; c < size; c++) if (!fn[r][c] && maskBit(mask, r, c)) t[r][c] = !t[r][c];
      drawFormat(t, size, mask);
      if (ver >= 7) drawVersion(t, size, ver);
      var pen = penalty(t, size);
      if (pen < bestPen) { bestPen = pen; best = t; }
    }
    return best;
  }
  function drawFormat(t, size, mask) {
    var data = mask, rem = data;
    for (var i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >> 9) * 0x537);
    var bits = ((data << 10) | rem) ^ 0x5412;
    function B(i) { return ((bits >> i) & 1) === 1; }
    for (i = 0; i <= 5; i++) t[i][8] = B(i);
    t[7][8] = B(6); t[8][8] = B(7); t[8][7] = B(8);
    for (i = 9; i < 15; i++) t[8][14 - i] = B(i);
    for (i = 0; i < 8; i++) t[8][size - 1 - i] = B(i);
    for (i = 8; i < 15; i++) t[size - 15 + i][8] = B(i);
    t[size - 8][8] = true;
  }
  function drawVersion(t, size, ver) {
    var rem = ver;
    for (var i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >> 11) * 0x1F25);
    var bits = (ver << 12) | rem;
    for (i = 0; i < 18; i++) {
      var bit = ((bits >> i) & 1) === 1, a = size - 11 + i % 3, b = Math.floor(i / 3);
      t[b][a] = bit; t[a][b] = bit;
    }
  }
  function penalty(t, n) {
    var p = 0;
    for (var pass = 0; pass < 2; pass++) for (var i = 0; i < n; i++) {
      var run = 1;
      for (var j = 1; j < n; j++) {
        var a = pass ? t[j][i] : t[i][j], b = pass ? t[j - 1][i] : t[i][j - 1];
        if (a === b) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1;
      }
      for (j = 0; j + 10 < n; j++) {
        var F = function (x) { return pass ? t[j + x][i] : t[i][j + x]; };
        var core = F(0) && !F(1) && F(2) && F(3) && F(4) && !F(5) && F(6);
        if ((core && !F(7) && !F(8) && !F(9) && !F(10)) ||
          (!F(0) && !F(1) && !F(2) && !F(3) && F(4) && !F(5) && F(6) && F(7) && F(8) && !F(9) && F(10))) p += 40;
      }
    }
    for (var r = 0; r + 1 < n; r++) for (var c = 0; c + 1 < n; c++)
      if (t[r][c] === t[r + 1][c] && t[r][c] === t[r][c + 1] && t[r][c] === t[r + 1][c + 1]) p += 3;
    var dark = 0; t.forEach(function (row) { row.forEach(function (v) { if (v) dark++; }); });
    var total = n * n, kk = Math.floor((Math.abs(dark * 20 - total * 10) + total - 1) / total) - 1;
    return p + Math.max(0, kk) * 10;
  }
  function toSvg(m, label) {
    var n = m.length, q = 4, w = n + 2 * q, d = '';
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (m[r][c]) d += 'M' + (c + q) + ' ' + (r + q) + 'h1v1h-1z';
    return '<svg viewBox="0 0 ' + w + ' ' + w + '" shape-rendering="crispEdges" role="img" aria-label="' + label + '">' +
      '<rect width="' + w + '" height="' + w + '" fill="#fff"/><path d="' + d + '" fill="#000"/></svg>';
  }

  /* ---------------------------------------------------------------- nội dung chuyển khoản */
  var tag = '------';
  function emailTag(email, done) {
    email = (email || '').trim().toLowerCase();
    if (!email || email.indexOf('@') < 1 || !(window.crypto && crypto.subtle)) return done('------');
    crypto.subtle.digest('SHA-256', new TextEncoder().encode(email)).then(function (h) {
      var b = new Uint8Array(h), s = '';
      for (var i = 0; i < 3; i++) s += ('0' + b[i].toString(16).toUpperCase()).slice(-2);
      done(s);
    }, function () { done('------'); });
  }
  function ck(pack) { return 'SSSPEED G' + pack + '-' + tag; }
  function onSale() { return SALE.packs.length > 0 && Date.now() <= SALE.until; }
  function amountOf(price, pack) { return onSale() && SALE.packs.indexOf(pack) >= 0 ? Math.round(price * (100 - SALE.pct) / 100) : price; }
  function vnd(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' đ'; }

  /* ---------------------------------------------------------------- giao diện */
  var css = '' +
    '.vq-bar{position:relative;margin:22px 0 4px;padding:16px 18px;border:1.5px solid #156B73;border-radius:18px;display:grid;grid-template-columns:minmax(0,1fr);gap:10px;font-size:15px;background:linear-gradient(160deg,rgba(21,107,115,.16),rgba(21,107,115,.03) 60%),var(--surface);box-shadow:0 18px 40px -26px rgba(21,107,115,.7)}' +
    '.vq-bar::before{content:"";position:absolute;left:22px;right:22px;top:-1.5px;height:3px;border-radius:0 0 3px 3px;background:linear-gradient(90deg,#156B73,#E8862E)}' +
    '.gsi-btn{background:transparent;border-radius:999px;overflow:hidden}' +
    '.gsi-btn iframe{background:transparent!important;color-scheme:normal}' +
    '.vq-bar b{font-size:16px}.vq-bar p{margin:0;opacity:.8;line-height:1.5}' +
    '.vq-bar label{display:flex;flex-wrap:wrap;gap:8px;align-items:center;font-weight:600}' +
    '.vq-bar input{flex:1 1 240px;min-width:0;font:inherit;padding:10px 12px;border-radius:10px;border:1px solid rgba(127,127,127,.5);background:transparent;color:inherit}' +
    '.vq-bar .vq-ok{font-size:13px;opacity:.75}' +
    '.vq{margin-top:14px;display:grid;justify-items:center;gap:6px;text-align:center}' +
    '.vq button.vq-code{all:unset;cursor:pointer;display:block;width:148px;aspect-ratio:1;background:#fff;border-radius:12px;padding:6px;box-shadow:0 0 0 1px rgba(0,0,0,.12);transition:transform .2s ease}' +
    '.vq button.vq-code:hover{transform:scale(1.04)}.vq button.vq-code:focus-visible{outline:3px solid #E8862E;outline-offset:3px}' +
    '.vq svg{display:block;width:100%;height:100%}' +
    '.vq small{font-size:12.5px;opacity:.75;line-height:1.35}' +
    '.vq-pop{position:fixed;inset:0;z-index:9999;background:rgba(8,12,14,.72);display:none;align-items:center;justify-content:center;padding:16px}' +
    '.vq-pop.on{display:flex}' +
    '.vq-card{background:#fff;color:#1B2226;border-radius:18px;max-width:420px;width:100%;padding:22px;display:grid;gap:12px;font-family:inherit;max-height:100%;overflow:auto}' +
    '.vq-card h3{margin:0;font-size:20px}.vq-card .vq-big{width:min(300px,100%);justify-self:center;aspect-ratio:1}' +
    '.vq-card dl{margin:0;display:grid;grid-template-columns:auto 1fr auto;gap:6px 10px;align-items:center;font-size:14.5px}' +
    '.vq-card dt{color:#5b6670}.vq-card dd{margin:0;font-weight:700;overflow-wrap:break-word;min-width:0}' +
    '.vq-card .cp{font:inherit;font-size:12.5px;padding:4px 10px;border-radius:8px;border:1px solid #c9d3d6;background:#f4f6f6;cursor:pointer;color:#1B2226}' +
    '.vq-card .x{justify-self:end;font:inherit;font-weight:700;padding:9px 18px;border-radius:10px;border:0;background:#156B73;color:#fff;cursor:pointer}' +
    '.vq-card .warn{font-size:13px;background:#FFF4E5;color:#8A4B0F;border-radius:10px;padding:8px 10px;margin:0}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  var plans = Array.prototype.slice.call(document.querySelectorAll('[data-pack][data-price]'));
  if (!plans.length) return;

  // ---------------------------------------------------------------- đăng nhập Google (bắt buộc trước khi xem mã QR)
  // Client ID loại "Web application" của dự án Google Cloud SSspeed; nguồn JavaScript được phép:
  // https://trongkhai1012000.github.io (và http://localhost:8812 khi thử). Để trống = chưa bật đăng nhập.
  var CLIENT_ID = window.SSSPEED_GOOGLE_CLIENT_ID || '';
  var SKEY = 'ssspeed-web-user';
  var IDKEY = 'ssspeed-web-id';
  var SERVER = window.SSSPEED_SERVER_URL || '';
  var user = null;                       // { email, name, picture, exp }

  css = '' +
    '.vq-bar .vq-row{display:flex;flex-wrap:wrap;align-items:center;gap:12px}' +
    '.vq-bar .vq-ava{width:36px;height:36px;border-radius:50%;object-fit:cover;background:rgba(127,127,127,.25)}' +
    '.vq-bar .vq-who{display:grid;line-height:1.35}.vq-bar .vq-who small{opacity:.75;font-size:13px}' +
    '.vq-bar .vq-out{margin-left:auto;font:inherit;font-size:13px;font-weight:600;padding:7px 14px;border-radius:999px;border:1px solid rgba(127,127,127,.5);background:transparent;color:inherit;cursor:pointer}' +
    '.vq-bar .vq-err{font-size:13px;color:#E8862E;margin:0}' +
    '.vq button.vq-lock{all:unset;cursor:pointer;box-sizing:border-box;width:150px;aspect-ratio:1;border-radius:12px;border:1.5px dashed rgba(127,127,127,.55);display:grid;place-items:center;align-content:center;gap:6px;text-align:center;font-size:12.5px;line-height:1.35;padding:12px;opacity:.85;transition:border-color .2s ease,opacity .2s ease}' +
    '.vq button.vq-lock:hover{border-color:#E8862E;opacity:1}.vq button.vq-lock:focus-visible{outline:3px solid #E8862E;outline-offset:3px}' +
    '.vq .vq-lock svg{width:26px;height:26px}' +
    '[data-pack].is-picked{box-shadow:0 0 0 2px #E8862E}' +
    '.buyer{margin-top:2px;width:100%;padding:14px;border-radius:20px;border:1px solid rgba(127,127,127,.3);background:linear-gradient(160deg,rgba(127,127,127,.06),transparent 60%);display:grid;gap:16px}' +
    '.buyer-steps{display:flex;gap:8px;flex-wrap:wrap;font-size:12px;font-weight:700}' +
    '.buyer-steps span{padding:5px 12px;border-radius:999px;border:1px solid rgba(127,127,127,.35);opacity:.55}.buyer-steps span.on{opacity:1;background:#156B73;color:#fff;border-color:#156B73}' +
    '.buyer-title h4{margin:0;font-size:18px;letter-spacing:-.01em}.buyer-title p{margin:4px 0 0;font-size:13px;opacity:.75;line-height:1.5}' +
    '.bp-set{border:0;margin:0;padding:0;min-width:0}.bp-set legend{font-size:13px;font-weight:700;margin-bottom:8px;opacity:.9}' +
    '.bp-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(74px,1fr));gap:8px}' +
    '@media (max-width:620px){.bp-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}' +
    '@media (max-width:380px){.bp-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}' +
    '.bp{position:relative;cursor:pointer;display:block}.bp input{position:absolute;opacity:0;pointer-events:none}' +
    '.bp-in{display:grid;gap:1px;padding:8px 6px 7px;text-align:center;border-radius:14px;border:1.5px solid rgba(127,127,127,.35);transition:transform .2s ease,border-color .2s ease,box-shadow .2s ease;background:var(--bg)}' +
    '.bp-in b{font-size:12.5px;white-space:nowrap}.bp-in small{font-size:11px;white-space:nowrap;opacity:.75;font-variant-numeric:tabular-nums}' +
    '.bp:hover .bp-in{transform:translateY(-2px)}' +
    '.bp input:checked + .bp-in{border-color:transparent;color:#fff;background:linear-gradient(135deg,var(--c1),var(--c2));box-shadow:0 12px 24px -14px var(--c2)}' +
    '.bp input:focus-visible + .bp-in{outline:3px solid #E8862E;outline-offset:2px}' +
    '.buyer select{width:100%;font:inherit;padding:10px 12px;border-radius:10px;border:1px solid rgba(127,127,127,.5);background:transparent;color:inherit}' +
    '.buyer-file{width:100%;font:inherit;font-size:13px}.buyer-fname{font-size:12.5px;opacity:.75;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:block}' +
    '.buyer-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}' +
    '.bf{display:grid;gap:6px;min-width:0}.bf.wide{grid-column:1/-1}' +
    '.bf-lab{display:flex;align-items:center;gap:7px;font-size:12.5px;font-weight:700;opacity:.9}' +
    '.bf-lab svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:none}' +
    '.buyer input,.buyer textarea{font:inherit;font-size:14.5px;padding:11px 13px;border-radius:12px;border:1.5px solid rgba(127,127,127,.35);background:var(--bg);color:inherit;min-width:0;width:100%;box-sizing:border-box;transition:border-color .2s ease,box-shadow .2s ease}' +
    '.buyer input:focus,.buyer textarea:focus{outline:0;border-color:#156B73;box-shadow:0 0 0 4px rgba(21,107,115,.18)}' +
    '.buyer textarea{resize:vertical}' +
    '.buyer-act{display:flex;align-items:center;gap:14px;flex-wrap:wrap}' +
    '.buyer-send{font:inherit;font-weight:800;font-size:15px;padding:13px 26px;border-radius:999px;border:0;color:#fff;cursor:pointer;background:linear-gradient(135deg,#F97316,#DC2626);box-shadow:0 16px 28px -16px rgba(220,38,38,.8);transition:transform .2s ease,box-shadow .2s ease}' +
    '.buyer-send:hover{transform:translateY(-2px)}.buyer-send:disabled{opacity:.6;cursor:default;transform:none}' +
    '.buyer-msg{font-size:13.5px;color:#E8862E}.buyer-msg.ok{color:#2E7D32}' +
    '@media (max-width:560px){.buyer-grid{grid-template-columns:1fr}.buyer{padding:16px}}' +
    '.mp{margin-top:26px;display:grid;gap:14px;max-width:760px}' +
    '.mp-pick{display:flex;flex-wrap:wrap;gap:8px}' +
    '.mp-chip{position:relative;cursor:pointer}.mp-chip input{position:absolute;opacity:0;pointer-events:none}' +
    '.mp-chip span{display:inline-block;padding:9px 16px;border-radius:999px;border:1.5px solid rgba(127,127,127,.4);font-weight:700;font-size:14px}' +
    '.mp-chip input:checked + span{background:#156B73;border-color:#156B73;color:#fff}' +
    '.mp-chip input:focus-visible + span{outline:3px solid #E8862E;outline-offset:2px}' +
    '.mp-card{border:1px solid rgba(127,127,127,.3);border-radius:18px;padding:6px 16px;background:var(--surface)}' +
    '.mp-row{display:grid;grid-template-columns:130px 1fr auto;gap:12px;align-items:center;padding:11px 0;border-bottom:1px dashed rgba(127,127,127,.3)}' +
    '.mp-row:last-child{border-bottom:0}' +
    '.mp-k{font-size:13px;opacity:.7}.mp-v{font-size:15px;font-variant-numeric:tabular-nums;word-break:break-word}' +
    '.mp-cp{font:inherit;font-size:12.5px;font-weight:700;padding:7px 14px;border-radius:999px;border:1px solid rgba(127,127,127,.5);background:transparent;color:inherit;cursor:pointer;white-space:nowrap}' +
    '.mp-cp:hover{border-color:#156B73;color:#156B73}' +
    '.mp-note{margin:0;font-size:13px;opacity:.78;line-height:1.55}' +
    '@media (max-width:560px){.mp-row{grid-template-columns:1fr auto}.mp-k{grid-column:1/-1}}';
  st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  // Khung đăng nhập, đặt trước nhóm bảng giá
  var group = plans[0].parentElement;
  var bar = document.createElement('div');
  bar.className = 'vq-bar';
  bar.setAttribute('aria-live', 'polite');
  group.parentElement.insertBefore(bar, group);

  function b64urlJson(part) {
    var s = part.replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var bin = atob(s), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return JSON.parse(new TextDecoder().decode(bytes));
  }
  // Đọc thông tin từ ID token Google. Mã QR không chứa bí mật nên chỉ cần kiểm tra trên trình duyệt:
  // đúng ứng dụng (aud), đúng Google (iss), email đã xác minh, còn hạn.
  function userFromCredential(jwt) {
    try {
      var p = b64urlJson(String(jwt).split('.')[1]);
      if (p.aud !== CLIENT_ID) return null;
      if (p.iss !== 'accounts.google.com' && p.iss !== 'https://accounts.google.com') return null;
      if (!p.email || p.email_verified === false) return null;
      if (!p.exp || p.exp * 1000 < Date.now()) return null;
      return { email: String(p.email).toLowerCase(), name: p.name || '', picture: p.picture || '', exp: p.exp * 1000 };
    } catch (e) { return null; }
  }
  function save() { try { if (user) localStorage.setItem(SKEY, JSON.stringify(user)); else localStorage.removeItem(SKEY); localStorage.removeItem(KEY); } catch (e) {} }
  function restore() {
    try { var u = JSON.parse(localStorage.getItem(SKEY) || 'null'); if (u && u.email && u.exp > Date.now()) return u; } catch (e) {}
    return null;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  var gisState = CLIENT_ID ? 'loading' : 'off';   // off | loading | ready | fail
  var PACKS = [
    { v: '1T', t: '1 tháng', p: '49.000 đ', c: ['#2563EB', '#06B6D4'] },
    { v: '6T', t: '6 tháng', p: '249.000 đ', c: ['#7C3AED', '#DB2777'] },
    { v: '12T', t: '12 tháng', p: '449.000 đ', c: ['#F97316', '#DC2626'] },
    { v: 'VV', t: 'Vĩnh viễn', p: '<s>990.000</s> 891.000 đ', c: ['#B45309', '#1F2937'] }
  ];
  function buyerFormHtml() {
    var ic = {
      user: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>',
      phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/></svg>',
      pack: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8l9-5 9 5-9 5z"/><path d="M3 8v8l9 5 9-5V8"/></svg>',
      img: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-8 8"/></svg>'
    };
    var f = function (icon, label, inner, wide) {
      return '<label class="bf' + (wide ? ' wide' : '') + '"><span class="bf-lab">' + ic[icon] + label + '</span>' + inner + '</label>';
    };
    var opts = [['', 'Chọn gói'], ['1T', '1 tháng - 49.000 đ'], ['6T', '6 tháng - 249.000 đ'], ['12T', '12 tháng - 449.000 đ'], ['VV', 'Vĩnh viễn - 891.000 đ']]
      .map(function (o) { return '<option value="' + o[0] + '"' + (picked && picked.pack === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('');
    return '<form id="buyer-form" class="buyer" novalidate>' +
      '<div class="buyer-title"><h4>Yêu cầu kích hoạt gói</h4><p>Đã chuyển khoản? Chọn gói, tải ảnh chuyển khoản rồi gửi. Tác giả sẽ kích hoạt gói cho tài khoản Gmail này.</p></div>' +
      '<div class="buyer-grid">' +
      f('user', 'Họ và tên *', '<input name="name" autocomplete="name" maxlength="80" value="' + esc(user.name || '') + '" placeholder="Nguyễn Văn A">') +
      f('phone', 'Số điện thoại *', '<input name="phone" type="tel" autocomplete="tel" maxlength="16" placeholder="0912 345 678">') +
      f('pack', 'Gói đã chuyển khoản *', '<select name="pack" required>' + opts + '</select>') +
      f('img', 'Ảnh chuyển khoản *', '<input name="proof" type="file" accept="image/*" class="buyer-file"><span class="buyer-fname">Chưa chọn ảnh</span>', false) +
      '</div>' +
      '<div class="buyer-act"><button type="submit" class="buyer-send"><span>Gửi yêu cầu kích hoạt</span></button><span class="buyer-msg" aria-live="polite"></span></div>' +
      '</form>';
  }

  function bindBuyerForm() {
    var f = document.getElementById('buyer-form');
    if (!f) return;
    var msg = f.querySelector('.buyer-msg'), btn = f.querySelector('.buyer-send');
    var file = f.querySelector('input[name=proof]'), fname = f.querySelector('.buyer-fname');
    if (file) file.addEventListener('change', function () {
      fname.textContent = file.files && file.files[0] ? file.files[0].name : 'Chưa chọn ảnh';
    });
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      msg.classList.remove('ok');
      var name = f.name.value.trim(), ph = f.phone.value.trim().replace(/[\s.\-]/g, '');
      var pack = f.pack.value;
      if (name.length < 2) { msg.textContent = 'Nhập họ và tên.'; f.name.focus(); return; }
      if (!/^(\+?84|0)[0-9]{9}$/.test(ph)) { msg.textContent = 'Số điện thoại chưa đúng (ví dụ 0912345678).'; f.phone.focus(); return; }
      if (!pack) { msg.textContent = 'Chọn gói đã chuyển khoản.'; f.pack.focus(); return; }
      var img = file && file.files && file.files[0];
      if (!img) { msg.textContent = 'Tải ảnh chuyển khoản.'; return; }
      if (img.size > 4 * 1024 * 1024) { msg.textContent = 'Ảnh quá lớn (tối đa 4 MB).'; return; }
      var idTok = '';
      try { idTok = sessionStorage.getItem(IDKEY) || ''; } catch (x) {}
      if (!idTok || !SERVER) { msg.textContent = 'Phiên đăng nhập đã hết. Hãy đăng nhập lại Google rồi gửi lại.'; return; }
      btn.disabled = true; msg.textContent = 'Đang gửi…';
      var reader = new FileReader();
      reader.onload = function () {
        var b64 = String(reader.result || '').split(',')[1] || '';
        var body = {
          product: 'SSspeed', landing: 'web', id_token: idTok, machine: 'Landing web', user: name, version: 'landing',
          buy_pack: pack, buy_ck: ck(pack) + ' | ' + name + ' | ' + ph,
          image: b64, imageType: img.type || 'image/png', imageName: img.name || 'chuyen-khoan.png'
        };
        fetch(SERVER, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })
          .then(function (r) { return r.json(); })
          .then(function (j) {
            msg.textContent = j.message || (j.ok ? 'Đã gửi yêu cầu. Tác giả sẽ kích hoạt gói sớm nhất.' : 'Chưa gửi được.');
            msg.classList.toggle('ok', !!j.ok);
            btn.disabled = false;
          })
          .catch(function () { msg.textContent = 'Không gửi được. Thử lại sau, hoặc nhắn Zalo 0346 413 770.'; btn.disabled = false; });
      };
      reader.onerror = function () { msg.textContent = 'Không đọc được ảnh, thử ảnh khác.'; btn.disabled = false; };
      reader.readAsDataURL(img);
    });
  }

  var manualPack = '12T';
  function renderManual() {
    var box = document.getElementById('manual-pay');
    if (!box) return;
    var PK = [['1T', '1 tháng', 49000], ['6T', '6 tháng', 249000], ['12T', '12 tháng', 449000], ['VV', 'Vĩnh viễn', 990000]];
    var pk = PK.filter(function (k) { return k[0] === manualPack; })[0] || PK[2];
    var amt = amountOf(pk[2], pk[0]), info = ck(pk[0]);
    var row = function (label, value, copyVal) {
      return '<div class="mp-row"><span class="mp-k">' + label + '</span><b class="mp-v">' + value + '</b>' +
        '<button type="button" class="mp-cp" data-c="' + esc(copyVal) + '">Chép</button></div>';
    };
    box.innerHTML = '<div class="mp-pick" role="radiogroup" aria-label="Chọn gói">' + PK.map(function (k) {
        return '<label class="mp-chip"><input type="radio" name="mp-pack" value="' + k[0] + '"' + (k[0] === pk[0] ? ' checked' : '') + '><span>' + k[1] + '</span></label>';
      }).join('') + '</div>' +
      '<div class="mp-card">' +
        row('Ngân hàng', BANK.name, BANK.name) +
        row('Số tài khoản', BANK.account, BANK.account) +
        row('Chủ tài khoản', 'NGUYỄN TRỌNG KHẢI', 'NGUYEN TRONG KHAI') +
        row('Số tiền', vnd(amt), String(amt)) +
        row('Nội dung', info, info) +
      '</div>' +
      '<p class="mp-note">' + (tag === '------' ? 'Đăng nhập Gmail ở mục Bảng giá để nội dung có đoạn mã riêng của bạn. Nếu chưa đăng nhập, ghi thêm Gmail vào lời nhắn chuyển khoản.' : 'Nội dung đã có mã tài khoản của bạn: ' + tag + '.') +
        ' Sau khi chuyển, nhắn Zalo 0346 413 770 kèm Gmail để được kích hoạt.</p>';
    box.querySelectorAll('input[name=mp-pack]').forEach(function (r) {
      r.addEventListener('change', function () { manualPack = r.value; renderManual(); });
    });
    box.querySelectorAll('.mp-cp').forEach(function (b) {
      b.addEventListener('click', function () { copy(b.getAttribute('data-c'), b); });
    });
  }

  function drawAccount() {
    var kh = document.getElementById('kh-account');
    if (kh) {
      if (user) {
        kh.innerHTML = '<div class="vq-row kh-who">' +
          (user.picture ? '<img class="vq-ava" src="' + esc(user.picture) + '" alt="" referrerpolicy="no-referrer">' : '') +
          '<div class="vq-who"><b>' + esc(user.name || user.email) + '</b><small>' + esc(user.email) + ' · mã tài khoản ' + tag + '</small></div>' +
          '<a class="btn btn-line kh-gia" href="#gia">Xem bảng giá</a><button type="button" class="vq-out kh-out">Đăng xuất</button></div>';
        kh.querySelector('.kh-out').addEventListener('click', signOut);
      } else {
        kh.innerHTML = '<div class="kh-login"><div class="gsi-btn"></div>' +
          '<p class="kh-note">Đăng nhập lần đầu cũng là đăng ký: tự động dùng thử 30 ngày, không cần thẻ. Dùng đúng Gmail đã đăng nhập trong SSspeed.</p>' +
          (gisState === 'off' ? '<p class="vq-err">Đăng nhập Google đang được thiết lập. Trong lúc chờ, nhắn Zalo 0346 413 770.</p>' : '') +
          (gisState === 'fail' ? '<p class="vq-err">Không tải được nút đăng nhập Google. Hãy tải lại trang.</p>' : '') + '</div>';
        if (gisState === 'ready') renderGoogleButton();
      }
    }
    var hd = document.getElementById('hdr-login');
    if (hd) { var full = user ? String(user.name || '').trim() : ''; hd.textContent = user ? (full || 'Tài khoản') : 'Đăng nhập'; hd.title = user ? (user.email || '') : ''; hd.classList.toggle('hdr-signed', !!user); }
  }

  function drawBar() {
    drawAccount();
    renderManual();
    if (user) {
      bar.innerHTML = '<div class="vq-row">' +
        (user.picture ? '<img class="vq-ava" src="' + esc(user.picture) + '" alt="" referrerpolicy="no-referrer">' : '') +
        '<div class="vq-who"><b>' + esc(user.name || user.email) + '</b><small>' + esc(user.email) + ' · mã tài khoản ' + tag + '</small></div>' +
        '<button type="button" class="vq-out">Đăng xuất</button></div>' +
        '<p>Mã QR ở mỗi gói đã điền sẵn ngân hàng, số tiền và nội dung chuyển khoản theo tài khoản này, giống hệt cửa sổ Tài khoản trong SSspeed. Bấm vào mã để phóng to.</p>' +
        buyerFormHtml();
      bar.querySelector('.vq-out').addEventListener('click', signOut);
      bindBuyerForm();
      return;
    }
    bar.innerHTML = '<b>Đăng nhập để xem mã QR chuyển khoản</b>' +
      '<p>Dùng đúng Gmail bạn đăng nhập trong SSspeed. Nội dung chuyển khoản sẽ gắn với tài khoản đó để tác giả kích hoạt đúng người.</p>' +
      '<div class="vq-row"><div class="gsi-btn"></div></div>' +
      (gisState === 'off' ? '<p class="vq-err">Đăng nhập Google đang được thiết lập. Trong lúc chờ, nhắn Zalo 0346 413 770 để nhận thông tin chuyển khoản.</p>' : '') +
      (gisState === 'fail' ? '<p class="vq-err">Không tải được nút đăng nhập Google. Kiểm tra kết nối hoặc trình chặn quảng cáo rồi tải lại trang.</p>' : '');
    if (gisState === 'ready') renderGoogleButton();
  }
  function renderGoogleButton() {
    if (!window.google || !google.accounts || !google.accounts.id) return;
    document.querySelectorAll('.gsi-btn').forEach(function (el) {
      google.accounts.id.renderButton(el, { type: 'standard', theme: 'filled_black', size: 'large', shape: 'pill', text: 'signin_with', logo_alignment: 'left', locale: 'vi' });
    });
  }
  function onCredential(resp) {
    var u = userFromCredential(resp && resp.credential);
    if (!u) { drawBar(); return; }
    try { sessionStorage.setItem(IDKEY, resp.credential); } catch (e) {}
    setUser(u, true);
  }
  function setUser(u, fresh) {
    user = u; save();
    emailTag(u ? u.email : '', function (t) {
      tag = t;
      drawBar(); render();
      if (u && fresh && picked && picked.pack !== 'FREE') {
        var bq = picked.el.querySelector('.vq button');
        if (bq) bq.click();
      }
    });
  }
  function signOut() {
    try { if (window.google && google.accounts && google.accounts.id) google.accounts.id.disableAutoSelect(); } catch (e) {}
    user = null; tag = '------'; save(); try { sessionStorage.removeItem(IDKEY); } catch (e) {} drawBar(); render();
  }
  function loadGis() {
    if (!CLIENT_ID) return;
    var s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.defer = true;
    s.onload = function () {
      try {
        google.accounts.id.initialize({ client_id: CLIENT_ID, callback: onCredential, auto_select: false, ux_mode: 'popup', context: 'signin', itp_support: true });
        gisState = 'ready';
      } catch (e) { gisState = 'fail'; }
      if (!user) drawBar();
    };
    s.onerror = function () { gisState = 'fail'; if (!user) drawBar(); };
    document.head.appendChild(s);
  }

  // ---------------------------------------------------------------- hộp phóng to mã QR
  var pop = document.createElement('div');
  pop.className = 'vq-pop';
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-modal', 'true');
  pop.innerHTML = '<div class="vq-card"></div>';
  document.body.appendChild(pop);
  var card = pop.firstChild, lastBtn = null;
  function close() { pop.classList.remove('on'); if (lastBtn) lastBtn.focus(); }
  pop.addEventListener('click', function (e) { if (e.target === pop || e.target.classList.contains('x')) close(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && pop.classList.contains('on')) close(); });

  function copy(text, btn) {
    function ok() { var t = btn.textContent; btn.textContent = 'Đã chép'; setTimeout(function () { btn.textContent = t; }, 1400); }
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(ok, function () {});
    else { var ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); ok(); } catch (e) {} ta.remove(); }
  }
  function open(pack, price, btn) {
    if (!user) return;
    lastBtn = btn;
    var amt = amountOf(price, pack), info = ck(pack);
    card.innerHTML = '<h3>' + NAMES[pack] + ' · ' + vnd(amt) + '</h3>' +
      '<div class="vq-big">' + toSvg(encode(vietQr(amt, info)), 'Mã VietQR ' + NAMES[pack]) + '</div>' +
      '<dl>' +
      '<dt>Ngân hàng</dt><dd>' + BANK.name + '</dd><span></span>' +
      '<dt>Số TK</dt><dd>' + BANK.account + '</dd><button class="cp" data-c="' + BANK.account + '">Chép</button>' +
      '<dt>Chủ TK</dt><dd>' + BANK.owner + '</dd><span></span>' +
      '<dt>Số tiền</dt><dd>' + vnd(amt) + '</dd><button class="cp" data-c="' + amt + '">Chép</button>' +
      '<dt>Nội dung</dt><dd>' + info + '</dd><button class="cp" data-c="' + info + '">Chép</button>' +
      '<dt>Tài khoản</dt><dd>' + esc(user.email) + '</dd><span></span>' +
      '</dl>' +
      '<p style="margin:0;font-size:13.5px;color:#5b6670">Hỗ trợ kỹ thuật: Zalo 0346413770</p>' +
      '<button class="x" type="button">Đóng</button>';
    card.querySelectorAll('.cp').forEach(function (b) { b.addEventListener('click', function () { copy(b.getAttribute('data-c'), b); }); });
    pop.classList.add('on');
    card.querySelector('.x').focus();
  }

  var LOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
  function render() {
    plans.forEach(function (pl) {
      var pack = pl.getAttribute('data-pack'), price = +pl.getAttribute('data-price');
      var box = pl.querySelector('.vq');
      if (!box) {
        box = document.createElement('div'); box.className = 'vq';
        var anchor = pl.querySelector('.btn, a.btn');
        if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(box, anchor); else pl.appendChild(box);
      }
      var amt = amountOf(price, pack);
      if (!user) {
        box.innerHTML = '<button type="button" class="vq-lock" aria-label="Đăng nhập để xem mã QR ' + NAMES[pack] + '">' + LOCK +
          '<span>Đăng nhập Gmail để xem mã QR</span></button>' +
          '<small><b>' + vnd(amt) + '</b></small>';
        box.querySelector('button').addEventListener('click', function () {
          bar.scrollIntoView({ behavior: 'smooth', block: 'center' });
          var g = document.querySelector('#gia .gsi-btn');
          if (g) { g.style.outline = '2px solid #E8862E'; g.style.borderRadius = '999px'; setTimeout(function () { g.style.outline = ''; }, 1600); }
        });
        return;
      }
      box.innerHTML = '<button type="button" class="vq-code" aria-label="Phóng to mã QR ' + NAMES[pack] + '">' +
        toSvg(encode(vietQr(amt, ck(pack))), 'Mã VietQR ' + NAMES[pack]) + '</button>' +
        '<small><b>' + vnd(amt) + '</b><br><span style="white-space:nowrap">' + ck(pack) + '</span><br>Bấm vào mã để phóng to</small>';
      var b = box.querySelector('button');
      b.addEventListener('click', function () { open(pack, price, b); });
    });
  }

  // Gói được chọn từ SSspeed (Tài khoản > Chi tiết gói): ?goi=12T#gia -> làm nổi thẻ gói, đăng nhập xong mở mã QR gói đó
  var picked = null;
  (function () {
    var m = /[?&]goi=([A-Za-z0-9]+)/.exec(location.search);
    if (!m) return;
    var code = m[1].toUpperCase(), el = null;
    plans.forEach(function (pl) { if (pl.getAttribute('data-pack') === code) el = pl; });
    if (!el && code === 'FREE') el = group.querySelector('article:not([data-pack])');
    if (!el) return;
    el.classList.add('is-picked');
    picked = { pack: code, el: el };
  })();

  renderManual();
  user = restore();
  if (user) { setUser(user, false); } else { drawBar(); render(); }
  loadGis();

  // Đếm lượt xem bảng giá và lượt bấm Zalo / Facebook / Chọn gói (ẩn danh, gửi nền, lỗi thì bỏ qua)
  function track(ev, pack) {
    if (!SERVER) return;
    try {
      fetch(SERVER, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'landing_event', event: ev, pack: pack || '' }) }).catch(function () {});
    } catch (e) { /* bỏ qua */ }
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href*="zalo.me"], a[href*="facebook.com"]');
    if (a) track(a.href.indexOf('zalo.me') >= 0 ? 'zalo' : 'facebook', '');
    var b = e.target.closest && e.target.closest('#gia .pr-card .btn');
    if (b) { var c = b.closest('.pr-card'); track('buy_click', c ? c.getAttribute('data-pack') : ''); }
  });
  if ('IntersectionObserver' in window) {
    var seen = false, gia = document.getElementById('gia');
    if (gia) new IntersectionObserver(function (en) {
      if (!seen && en[0].isIntersecting) { seen = true; track('pricing_view', ''); }
    }, { threshold: 0.2 }).observe(gia);
  }

  window.SSspeedQR = { encode: encode, vietQr: vietQr, emailTag: emailTag, signOut: signOut,
    // chỉ dùng khi thử trang: đưa ID token vào như khi Google trả về
    _credential: function (jwt) { onCredential({ credential: jwt }); } };
})();
