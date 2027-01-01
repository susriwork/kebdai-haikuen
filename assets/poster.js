"use strict";
// จัดหลายรูปในกรอบเดียวโดยยึดลำดับความสำคัญ: รูปแรกคือรูปหลัก ต้องเห็นใหญ่กว่ารูปอื่นชัดเจน รูปถัดไปลดหลั่นตามลำดับ
// KEEP = สัดส่วนภาพที่ต้องเห็นอย่างน้อย รูปหลักตัดได้น้อยกว่ารูปรอง ที่ว่างเหลือเติมด้วยพื้นเบลอ
const KEEP = [0.68, 0.5];
function photoLayout(ratios, X, Y, W, H, gap = 8) {
  const N = ratios.length, LEAD = N === 2 ? 1.4 : 1.6;
  const trees = (a, b) => {
    if (b - a === 1) return [{ i: a, r: Math.max(0.5, Math.min(2, ratios[a])) }];
    const out = [];
    for (let m = a + 1; m < b; m++) for (const p of trees(a, m)) for (const q of trees(m, b)) for (const row of [true, false]) {
      const r = row ? p.r + q.r : 1 / (1 / p.r + 1 / q.r), k = row ? p.r / r : r / p.r;
      out.push({ p, q, row, r, k }, { p, q, row, r, k: (m - a) / (b - a) });
    }
    return out;
  };
  const place = (t, x, y, w, h, out) => {
    if (!t.p) { out[t.i] = { x, y, w, h }; return out; }
    if (t.row) { const a = Math.round((w - gap) * t.k); place(t.p, x, y, a, h, out); place(t.q, x + a + gap, y, w - gap - a, h, out); }
    else { const a = Math.round((h - gap) * t.k); place(t.p, x, y, w, a, out); place(t.q, x, y + a + gap, w, h - gap - a, out); }
    return out;
  };
  const main = trees(0, 1)[0], rest = trees(1, N);
  let best, low = Infinity;
  for (let k = 0.36; k < 0.8; k += 0.02) for (const row of [true, false]) for (const q of rest) {
    const cells = place({ p: main, q, row, k }, X, Y, W, H, []);
    let cost = 0;
    const seen = cells.map((c, i) => { // พื้นที่ภาพที่ตาเห็นจริง ไม่นับพื้นเบลอ
      const keep = KEEP[i ? 1 : 0], iw = ratios[i], rw = c.w / iw, rh = c.h, r = Math.min(Math.max(rw, rh), Math.min(rw, rh) / keep);
      const area = Math.min(c.w, iw * r) * Math.min(c.h, r), cut = 1 - area / (iw * r * r);
      cost += (c.w * c.h - area) / (W * H) * 1.3 + (i ? cut * 0.45 / (N - 1) : cut * 0.8) + Math.max(0, 150 - Math.min(c.w, c.h)) / 100;
      return area;
    });
    for (let i = 1; i < N; i++) cost += Math.max(0, LEAD - seen[0] / seen[i]) * 3 + (i > 1 ? Math.max(0, seen[i] / seen[i - 1] - 1.05) * 0.6 : 0);
    if (cost < low) { low = cost; best = cells; }
  }
  return best;
}

// อินโฟ 1080 x 1350 สำหรับเซฟไปโพสต์ พร้อม QR กลับมาที่ประกาศ
async function drawPoster(canvas, p, { url, contact }) {
  const W = 1080, H = 1350, g = canvas.getContext("2d");
  const turn = canvas.turn = (canvas.turn || 0) + 1;
  if (canvas.width !== W) { canvas.width = W; canvas.height = H; }
  const D = "Sarabun, sans-serif", B = "Sarabun, sans-serif", lost = p.kind === "lost";
  const navy = "#065f46", ink = "#1f2937", muted = "#4b5563", band = lost ? ["#ea580c", "#c2410c"] : ["#0ea271", "#047857"], onBand = "#fff";
  const fonts = Promise.all(["600 40px Sarabun", "400 40px Sarabun", "700 40px Sarabun"].map(f => document.fonts.load(f, "กขตaA0")));
  const load = (src, cors) => new Promise(ok => { const i = new Image(); if (cors) i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
  // โหลดให้ครบก่อนแล้วค่อยวาดรวดเดียว ถ้ามีคำสั่งวาดใหม่เข้ามาระหว่างรอ ให้ทิ้งรอบเก่า
  const [pics, logo] = await Promise.all([Promise.all(p.images.map(s => load(LF.imgURL(s), true))).then(a => a.filter(Boolean)), load("assets/logo.png"), fonts]);
  if (turn !== canvas.turn) return;
  const words = s => window.Intl && Intl.Segmenter ? [...new Intl.Segmenter("th", { granularity: "word" }).segment(s)].map(x => x.segment) : s.match(/[฀-๿]|[^฀-๿]+/g) || [];
  const glyphs = s => window.Intl && Intl.Segmenter ? [...new Intl.Segmenter("th", { granularity: "grapheme" }).segment(s)].map(x => x.segment) : [...s];
  function lines(text, font, max, n) {
    g.font = font;
    const parts = words(String(text).replace(/\s+/g, " ").trim()).flatMap(w => g.measureText(w).width > max ? glyphs(w) : [w]);
    const out = []; let cur = "";
    for (const w of parts) { if (cur && g.measureText(cur + w).width > max) { out.push(cur.trimEnd()); cur = w.trimStart(); } else cur += w; }
    if (cur.trim()) out.push(cur.trimEnd());
    if (out.length > n) { const r = glyphs(out[n - 1]); while (r.length && g.measureText(r.join("") + "…").width > max) r.pop(); out[n - 1] = r.join("") + "…"; out.length = n; }
    return out;
  }
  const text = (s, x, y, font, color) => { g.font = font; g.fillStyle = color; g.fillText(s, x, y); };
  g.textBaseline = "alphabetic"; g.fillStyle = "#fff"; g.fillRect(0, 0, W, H);

  const bg = g.createLinearGradient(0, 0, W, 190); bg.addColorStop(0, band[0]); bg.addColorStop(1, band[1]); g.fillStyle = bg; g.fillRect(0, 0, W, 190);
  text(lost ? "ตามหา" : "พบเจอ", 54, 140, `700 118px ${D}`, onBand);
  g.textAlign = "right";
  text(LF.CATS[p.category], W - 54, 92, `600 40px ${D}`, onBand);
  text(lost ? "ใครเห็นช่วยแจ้งด้วย" : "ใครเป็นเจ้าของติดต่อได้เลย", W - 54, 146, `400 36px ${B}`, onBand);
  g.textAlign = "left";

  const t = lines(p.title, `700 58px ${D}`, W - 108, contact ? 1 : 2);
  const look = [p.species, p.color && "สี" + p.color.replace(/^สี/, ""), p.marks].filter(Boolean).join(" ");
  const rows = [["ลักษณะ", look || p.description, 2], ["สถานที่", p.place + (p.area ? ` (${p.area === "พื้นที่ใกล้เคียง" ? p.area : "แขวง" + p.area})` : ""), 1], [lost ? "หายเมื่อ" : "พบเมื่อ", LF.fDT(p.happened_at), 1]];
  if (contact) rows.push(["ติดต่อ", contact, 1]);
  const body = rows.filter(r => r[1]).map(([k, v, n]) => [k, lines(v, `700 36px ${B}`, W - 108 - 160, n)]);
  const base = 76 + t.length * 72 + body.reduce((n, r) => n + r[1].length, 0) * 50 - 14;
  // รายละเอียดจากผู้แจ้ง: ใส่เท่าที่ที่ว่างพอ โดยรูปต้องสูงอย่างน้อย MINP ที่เหลือให้สแกน QR อ่านต่อ
  const MINP = 420, full = String(p.description || "").replace(/https?:\/\/\S+/g, "").replace(/\(กดดูช่องทางติดต่อ\)/g, "(สแกน QR ดูช่องทางติดต่อ)").trim();
  const room = Math.min(5, Math.floor((1108 - 190 - MINP - base - 4) / 46)), more = look && full && room > 0 ? lines(full, `400 34px ${B}`, W - 108 - 160, room) : [];
  const need = base + (more.length ? more.length * 46 + 4 : 0);

  const py = 190, ph = Math.max(MINP, Math.min(700, 1108 - 190 - need));
  g.fillStyle = pics.length > 1 ? "#fff" : "#e5ece9"; g.fillRect(0, py, W, ph);
  const drawPhoto = (im, x, y, w, h, keep) => {
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    // พื้นหลังเบลอแบบย่อแล้วขยาย ใช้ได้ทุกเบราว์เซอร์
    const s = document.createElement("canvas"); s.width = 27; s.height = 14; const k = Math.max(27 / im.width, 14 / im.height);
    s.getContext("2d").drawImage(im, (27 - im.width * k) / 2, (14 - im.height * k) / 2, im.width * k, im.height * k);
    g.imageSmoothingQuality = "high"; g.drawImage(s, x, y, w, h); g.fillStyle = "#1f293755"; g.fillRect(x, y, w, h);
    const rw = w / im.width, rh = h / im.height, r = Math.min(Math.max(rw, rh), Math.min(rw, rh) / keep), dw = im.width * r, dh = im.height * r;
    g.drawImage(im, x + (w - dw) / 2, y + (h - dh) * (dh > h ? 0.4 : 0.5), dw, dh); g.restore(); // ตัดด้านบนน้อยกว่าด้านล่าง หัวจะได้ไม่ขาด
  };
  if (pics.length > 1) photoLayout(pics.map(i => i.width / i.height), 0, py + 8, W, ph - 8).forEach((c, i) => drawPhoto(pics[i], c.x, c.y, c.w, c.h, KEEP[i ? 1 : 0]));
  else if (pics.length) drawPhoto(pics[0], 0, py, W, ph, 1);
  else { g.textAlign = "center"; text("ไม่มีรูปภาพ", W / 2, py + ph / 2 + 16, `600 48px ${D}`, muted); g.textAlign = "left"; }

  let y = py + ph + 76;
  for (const l of t) { text(l, 54, y, `700 58px ${D}`, ink); y += 72; }
  y -= 8;
  for (const [k, ls] of body) {
    text(k, 54, y, `400 34px ${B}`, muted);
    for (const l of ls) { text(l, 214, y, `700 36px ${B}`, ink); y += 50; }
  }
  if (more.length) text("รายละเอียด", 54, y, `400 30px ${B}`, muted);
  for (const l of more) { text(l, 214, y, `400 34px ${B}`, ink); y += 46; }

  const cy = 1108;
  g.strokeStyle = "#8a9a93"; g.lineWidth = 4; g.setLineDash([18, 12]); g.beginPath(); g.moveTo(0, cy); g.lineTo(W, cy); g.stroke(); g.setLineDash([]);
  g.fillStyle = "#ecfdf5"; g.fillRect(0, cy + 2, W, H - cy);
  const q = qrcode(0, "M"); q.addData(url); q.make();
  const n = q.getModuleCount(), box = 210, quiet = 4, cell = Math.floor(box / (n + quiet * 2)), qs = cell * (n + quiet * 2), qx = 54, qy = cy + 2 + (H - cy - 2 - qs) / 2;
  g.fillStyle = "#fff"; g.fillRect(qx, qy, qs, qs); g.fillStyle = "#000";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) g.fillRect(qx + (c + quiet) * cell, qy + (r + quiet) * cell, cell, cell);
  const tx = qx + qs + 34;
  text("สแกนดูประกาศเต็ม", tx, cy + 82, `700 46px ${D}`, navy);
  text("และช่องทางติดต่อ", tx, cy + 136, `700 46px ${D}`, navy);
  text(`รหัสประกาศ ${p.code}`, tx, cy + 190, `400 34px ${B}`, muted);
  if (logo) { const lh = 200, lw = logo.width * lh / logo.height, bx = W - 54 - lw - 24; g.fillStyle = "#fff"; g.fillRect(bx, cy + 14, lw + 24, 214); g.drawImage(logo, bx + 12, cy + 21, lw, lh); }
}
