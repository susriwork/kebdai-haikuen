"use strict";
const LF = (() => {
  const cfg = window.LF_CONFIG || {};
  const ready = /^https?:\/\//.test(cfg.url || "");
  const sb = ready ? supabase.createClient(cfg.url, cfg.key) : null;

  const CATS = { pet: "สัตว์เลี้ยง", key: "กุญแจ", wallet: "กระเป๋าและเงิน", document: "บัตรและเอกสาร", device: "มือถือและอุปกรณ์", clothing: "เสื้อผ้าและเครื่องประดับ", vehicle: "รถและจักรยาน", other: "อื่น ๆ" };
  const SPECIES = ["สุนัข", "แมว", "นก", "กระต่าย", "อื่น ๆ"];
  const AREAS = ["คลองชักพระ", "ตลิ่งชัน", "ฉิมพลี", "บางพรม", "บางระมาด", "บางเชือกหนัง", "พื้นที่ใกล้เคียง"];
  const KIND = { lost: "ตามหา", found: "พบเจอ", notice: "แจ้งข่าว" };
  const ERR = {
    RATE_LIMIT: "ทำรายการถี่เกินไป รอสักครู่แล้วลองใหม่", NO_CONSENT: "ต้องกดยินยอมให้แสดงช่องทางติดต่อก่อน จึงลงประกาศได้",
    BAD_IMAGE: "มีรูปที่อัปโหลดไม่สำเร็จ ลบรูปนั้นแล้วเพิ่มใหม่", TOO_MANY_IMAGES: "แนบรูปเกินจำนวนที่กำหนด", BAD_TIME: "วันเวลาอยู่ในอนาคต ตรวจอีกครั้ง",
    BAD_KEY: "ลิงก์แก้ไขนี้ใช้ไม่ได้ ติดต่อทีมงานเพื่อขอลิงก์ใหม่", NOT_FOUND: "ไม่พบประกาศนี้ หรือปิดไปแล้ว", NO_EVIDENCE: "แนบรูปหลักฐานอย่างน้อย 1 รูป",
    BAD_KIND: "แจ้งข่าวลงได้เฉพาะแอดมิน เข้าสู่ระบบแอดมินแล้วลองใหม่", NOT_ADMIN: "บัญชีนี้ยังไม่ได้รับสิทธิ์แอดมิน"
  };
  const errText = e => {
    const m = String(e && e.message || e || "");
    for (const k in ERR) if (m.includes(k)) return ERR[k];
    if (/Invalid login/i.test(m)) return "อีเมลหรือรหัสผ่านไม่ถูกต้อง";
    if (/fetch|network|load failed/i.test(m)) return "เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่";
    if (/violates check|null value/i.test(m)) return "ข้อมูลบางช่องสั้นหรือยาวเกินไป ตรวจแล้วส่งใหม่";
    return m && /[ก-๙]/.test(m) ? m : "ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง";
  };

  // สร้าง element โดยใส่ข้อความเป็น text เสมอ ไม่แปลงเป็น HTML
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else if (k === "class") el.className = v;
      else if (k in el && typeof v !== "string") el[k] = v;
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (const c of kids.flat(9)) if (c != null && c !== false) el.append(c);
    return el;
  }

  const ico = (n, size = 16, cls) => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"), p = document.createElementNS(s.namespaceURI, "path"), [vb, d] = LF_ICONS[n];
    const [, , w, ht] = vb.split(" ").map(Number); s.setAttribute("viewBox", vb); s.setAttribute("height", size); s.setAttribute("width", Math.round(size * w / ht)); s.setAttribute("aria-hidden", "true"); s.setAttribute("fill", "currentColor"); if (cls) s.setAttribute("class", cls); p.setAttribute("d", d); s.append(p); return s; };
  for (const a of document.querySelectorAll("[data-ico]")) a.prepend(ico(a.dataset.ico, 15));

  const TZ = "Asia/Bangkok";
  const fDate = d => new Date(d).toLocaleDateString("th-TH-u-ca-buddhist", { timeZone: TZ, day: "numeric", month: "short", year: "numeric" });
  const fTime = d => new Date(d).toLocaleTimeString("th-TH", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false });
  const fDT = d => `${fDate(d)} เวลา ${fTime(d)} น.`;
  const toLocal = d => new Date(new Date(d).getTime() + 7 * 36e5).toISOString().slice(0, 16);
  const fromLocal = v => new Date(v + ":00+07:00").toISOString();

  const imgURL = (p, thumb) => {
    const q = thumb ? p.replace(/\.jpg$/, "_t.jpg") : p;
    return p.startsWith("legacy/") ? q : `${cfg.url}/storage/v1/object/public/posts/${q}`;
  };

  async function rpc(name, args) {
    if (!sb) throw new Error("ระบบยังไม่ได้เชื่อมฐานข้อมูล");
    const { data, error } = await sb.rpc(name, args);
    if (error) throw error;
    return data;
  }

  async function shrink(file, max, q) {
    const url = URL.createObjectURL(file);
    try {
      const im = new Image(); im.src = url;
      await im.decode();
      const s = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
      const c = h("canvas"); c.width = Math.max(1, Math.round(im.naturalWidth * s)); c.height = Math.max(1, Math.round(im.naturalHeight * s));
      const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
      return await new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error("เปิดรูปไม่ได้")), "image/jpeg", q));
    } catch { throw new Error(`เปิดรูป ${file.name || ""} ไม่ได้ ลองใช้ไฟล์ JPG หรือ PNG`); }
    finally { URL.revokeObjectURL(url); }
  }

  async function uploadAll(bucket, blobs) {
    if (!blobs.length) return [];
    const t = await rpc("new_upload_ticket", { p_bucket: bucket });
    const put = async (name, blob) => {
      const { error } = await sb.storage.from(bucket).upload(`${t}/${name}`, blob, { contentType: "image/jpeg", cacheControl: "31536000" });
      if (error) throw error;
    };
    const out = [];
    for (let i = 0; i < blobs.length; i++) {
      let b = await shrink(blobs[i], 1400, .8);
      if (b.size > 1000000) b = await shrink(blobs[i], 1100, .7);
      await put(`${i + 1}.jpg`, b);
      if (bucket === "posts") await put(`${i + 1}_t.jpg`, await shrink(blobs[i], 640, .74));
      out.push(`${t}/${i + 1}.jpg`);
    }
    return out;
  }

  let tt;
  function toast(msg) {
    let t = document.getElementById("toast");
    if (!t) document.body.append(t = h("div", { id: "toast", role: "status" }));
    t.textContent = msg; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => t.hidden = true, 3500);
  }
  async function copy(text, input) {
    try { await navigator.clipboard.writeText(text); toast("คัดลอกแล้ว"); }
    catch { if (input) { input.focus(); input.select(); } toast("กดค้างที่ลิงก์เพื่อคัดลอก"); }
  }

  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem("lf." + k)) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem("lf." + k, JSON.stringify(v)); } catch {} }
  };

  // ลากรูปสลับลำดับ: เมาส์ลากได้ทันที นิ้วต้องแตะค้างก่อน เพื่อไม่ให้ชนกับการเลื่อนหน้าจอ
  function dragSort(list, onEnd) {
    let d = null;
    const figs = () => [...list.children];
    const move = () => {
      const r = list.getBoundingClientRect(), px = d.x - r.left, py = d.y - r.top;
      const to = figs().find(f => f !== d.fig && px >= f.offsetLeft && px <= f.offsetLeft + f.offsetWidth && py >= f.offsetTop && py <= f.offsetTop + f.offsetHeight);
      if (to) { // ย้ายรูปอื่นข้ามรูปที่จับอยู่ ไม่ถอดรูปที่จับออกจากหน้า นิ้วจะได้ไม่หลุด
        const a = figs(), i = a.indexOf(d.fig), j = a.indexOf(to);
        if (j > i) a.slice(i + 1, j + 1).forEach(f => list.insertBefore(f, d.fig));
        else { let ref = d.fig.nextSibling; a.slice(j, i).forEach(f => list.insertBefore(f, ref)); }
      }
      d.fig.style.transform = `translate(${px - d.gx - d.fig.offsetLeft}px,${py - d.gy - d.fig.offsetTop}px) scale(1.05)`;
    };
    const start = () => { clearTimeout(d.timer); d.on = true; d.fig.classList.add("drag"); list.classList.add("sorting"); move(); };
    const stop = () => {
      const { on, fig, timer } = d; clearTimeout(timer); d = null;
      for (const [t, f] of ev) window.removeEventListener(t, f);
      if (on) { fig.classList.remove("drag"); fig.style.transform = ""; list.classList.remove("sorting"); onEnd(figs()); }
    };
    const ev = [["pointermove", e => {
      if (e.pointerId !== d.id) return;
      d.x = e.clientX; d.y = e.clientY;
      if (d.on) return move();
      if (Math.hypot(d.x - d.x0, d.y - d.y0) > 7) d.touch ? stop() : start();
    }], ["pointerup", e => { if (e.pointerId === d.id) stop(); }], ["pointercancel", e => { if (e.pointerId === d.id) stop(); }]];
    list.addEventListener("pointerdown", e => {
      const fig = e.target.closest("figure");
      if (d || !fig || e.button || e.target.closest("button") || list.children.length < 2) return;
      const r = list.getBoundingClientRect(), x = e.clientX, y = e.clientY;
      d = { fig, id: e.pointerId, touch: e.pointerType !== "mouse", x, y, x0: x, y0: y, gx: x - r.left - fig.offsetLeft, gy: y - r.top - fig.offsetTop };
      if (d.touch) d.timer = setTimeout(start, 220);
      for (const [t, f] of ev) window.addEventListener(t, f);
    });
    list.addEventListener("touchmove", e => { if (d && d.on) e.preventDefault(); }, { passive: false });
    list.addEventListener("contextmenu", e => { if (d && d.touch) e.preventDefault(); });
  }

  // ช่องเลือกรูปใช้ร่วมกันทั้งประกาศและหลักฐาน (order = จัดลำดับได้ รูปแรกเป็นรูปหลัก)
  function shots(max, existing = [], order = false) {
    let items = existing.map(p => ({ path: p, src: imgURL(p, true) }));
    const list = h("div", { class: order ? "shots ord" : "shots" });
    const tip = h("small", { class: "hint" }, "ลากรูปเพื่อสลับลำดับ บนมือถือให้แตะรูปค้างแล้วลาก รูปแรกคือรูปหลัก");
    const inp = h("input", { type: "file", accept: "image/jpeg,image/png,image/webp", multiple: true, "aria-label": "เลือกรูป", onchange() {
      for (const f of inp.files) { if (items.length >= max) { toast(`แนบได้ไม่เกิน ${max} รูป`); break; } items.push({ file: f, src: URL.createObjectURL(f) }); }
      inp.value = ""; draw();
    } });
    const pick = h("label", { class: "pick" }, inp, h("span", { class: "btn small" }, "เพิ่มรูป"));
    function draw() {
      list.replaceChildren(...items.map((it, i) => Object.assign(h("figure", null, h("img", { src: it.src, alt: `รูปที่ ${i + 1}`, draggable: "false" }),
        h("button", { type: "button", "aria-label": `ลบรูปที่ ${i + 1}`, onclick() { items.splice(i, 1); draw(); } }, "×"),
        order && (i ? h("button", { type: "button", class: "first", "aria-label": `ตั้งรูปที่ ${i + 1} เป็นรูปหลัก`, onclick() { items.unshift(...items.splice(i, 1)); draw(); toast("ตั้งเป็นรูปหลักแล้ว"); } }, "ตั้งเป็นรูปหลัก") : h("figcaption", null, "รูปหลัก"))), { item: it })));
      list.hidden = !items.length; pick.hidden = items.length >= max; tip.hidden = !order || items.length < 2;
    }
    if (order) dragSort(list, figs => { items = figs.map(f => f.item); draw(); });
    draw();
    return { el: h("div", { style: "display:grid;gap:14px;justify-items:start" }, list, tip, pick), count: () => items.length,
      async save(bucket) {
        const up = await uploadAll(bucket, items.filter(i => i.file).map(i => i.file)); let n = 0;
        for (const i of items) if (i.file) { i.path = up[n++]; delete i.file; }
        return items.map(i => i.path);
      } };
  }

  const fld = (label, input, hint) => h("label", { class: "fld" }, h("span", null, label), input, hint && h("small", { class: "hint" }, hint));
  const opts = (list, cur, first) => [first != null && h("option", { value: "" }, first), ...list.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return h("option", { value: v, selected: v === cur }, t); })];

  function makeMap(el, lat, lng, pin) {
    const m = L.map(el, { scrollWheelZoom: false }).setView([lat, lng], pin ? 16 : 13);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }).addTo(m);
    setTimeout(() => m.invalidateSize(), 60);
    return m;
  }
  const icon = () => L.icon({ iconUrl: "vendor/images/marker-icon.png", iconRetinaUrl: "vendor/images/marker-icon-2x.png", shadowUrl: "vendor/images/marker-shadow.png", iconSize: [25, 41], iconAnchor: [12, 41], shadowSize: [41, 41] });

  // ฟอร์มประกาศ ใช้ทั้งลงใหม่ เจ้าของแก้ไข และแอดมินแก้ไข
  function postForm({ init = {}, isNew, submitText, onSave }) {
    const v = { kind: "lost", category: "pet", ...init }, news = v.kind === "notice";
    const radios = (name, list, cur, on) => h("div", { class: "chips", role: "radiogroup" }, list.map(([k, t]) => h("label", null, h("input", { type: "radio", name, value: k, checked: k === cur, required: true, onchange: on }), h("span", null, t))));
    const inp = (name, a) => h("input", { name, type: "text", value: v[name] || "", ...a });
    const pics = shots(5, v.images || [], true);
    const petRow = h("div", { class: "two" });
    const docWarn = h("p", { class: "warn" }, "ก่อนลงรูปบัตรหรือเอกสาร ให้ปิดเลขบัตร ที่อยู่ และบาร์โค้ดก่อน");
    const descHint = h("small", { class: "hint" });
    const timeText = h("small", { class: "hint" });
    const err = h("p", { class: "err", role: "alert", hidden: true });
    const species = h("select", { name: "species" }, opts(SPECIES, v.species, "เลือกชนิด"));
    petRow.append(fld("ชนิดสัตว์", species));
    const when = h("input", { name: "happened_at", type: "datetime-local", required: true, value: v.happened_at ? toLocal(v.happened_at) : "", max: toLocal(Date.now() + 6e4), oninput: showTime });
    function showTime() { timeText.textContent = when.value ? fDT(fromLocal(when.value)) : "ถ้าไม่แน่ใจ ใส่เวลาโดยประมาณ"; }
    let lat = v.lat, lng = v.lng, map, mk;
    const mapBox = h("div", { class: "map", hidden: true });
    const pinText = h("small", { class: "hint" });
    const drop = (a, b) => { lat = +a.toFixed(6); lng = +b.toFixed(6); mk ? mk.setLatLng([lat, lng]) : mk = L.marker([lat, lng], { icon: icon() }).addTo(map); pinText.textContent = "ปักหมุดแล้ว แตะที่อื่นเพื่อย้าย"; bClear.hidden = false; };
    function openMap() {
      mapBox.hidden = false; bMap.hidden = true;
      if (!map) { map = makeMap(mapBox, lat ?? 13.777, lng ?? 100.456, lat != null); map.on("click", e => drop(e.latlng.lat, e.latlng.lng)); if (lat != null) drop(lat, lng); else pinText.textContent = "แตะบนแผนที่ตรงจุดที่หายหรือพบ"; }
    }
    const bMap = h("button", { type: "button", class: "btn small", onclick: openMap }, lat != null ? "ดูหรือย้ายหมุด" : "ปักหมุดบนแผนที่");
    const bHere = h("button", { type: "button", class: "btn small", onclick() {
      if (!navigator.geolocation) return toast("อุปกรณ์นี้ไม่รองรับการหาตำแหน่ง");
      navigator.geolocation.getCurrentPosition(p => { openMap(); drop(p.coords.latitude, p.coords.longitude); map.setView([lat, lng], 17); }, () => toast("หาตำแหน่งไม่ได้ แตะปักหมุดเองบนแผนที่ได้"));
    } }, "ใช้ตำแหน่งตอนนี้");
    const bClear = h("button", { type: "button", class: "btn small", hidden: lat == null, onclick() { lat = lng = null; if (mk) { mk.remove(); mk = null; } bClear.hidden = true; pinText.textContent = "ลบหมุดแล้ว"; } }, "ลบหมุด");
    const consent = isNew && !news && h("label", { class: "check" }, h("input", { type: "checkbox", name: "consent", required: true }),
      h("span", null, "ฉันยินยอมให้เว็บไซต์แสดงชื่อและช่องทางติดต่อนี้ต่อสาธารณะ เพื่อให้คนที่พบหรือเจ้าของติดต่อกลับได้ เมื่อปิดประกาศ ระบบจะหยุดแสดงช่องทางติดต่อ และฉันขอให้ทีมงานลบข้อมูลได้ทุกเมื่อ"));
    const go = h("button", { class: "btn main", type: "submit" }, submitText);
    // แจ้งข่าว: ใช้เฉพาะหลังบ้านแอดมิน ฐานข้อมูลไม่รับจากคนทั่วไป
    const newsForm = () => [
      h("fieldset", null, h("legend", null, "แจ้งข่าวจากทีมงาน"),
        fld("หัวข้อข่าว", inp("title", { required: true, minLength: 2, maxLength: 80 })),
        h("label", { class: "fld" }, h("span", null, "รายละเอียด"), h("textarea", { name: "description", maxLength: 1500 }, v.description || ""), h("small", { class: "hint" }, "เบอร์โทร 9 ถึง 10 หลักที่พิมพ์ตรงนี้จะถูกซ่อนบนเว็บ ถ้าต้องการให้เห็นเบอร์ ให้ใส่ไว้ในรูป")),
        h("div", { class: "fld" }, h("span", null, "รูปภาพ (ไม่เกิน 5 รูป)"), pics.el)),
      h("fieldset", null, h("legend", null, "ที่ไหน เมื่อไร"),
        h("div", { class: "two" }, fld("สถานที่", inp("place", { required: true, minLength: 2, maxLength: 160 })), fld("แขวง", h("select", { name: "area" }, opts(AREAS, v.area, "ไม่ระบุ")))),
        h("label", { class: "fld" }, h("span", null, "วันและเวลา"), when, timeText))];
    const f = h("form", { class: "f", onsubmit }, ...(news ? newsForm() : [
      h("fieldset", null, h("legend", null, "เรื่องที่แจ้ง"),
        radios("kind", [["lost", "ตามหา"], ["found", "พบเจอ"]], v.kind, sync),
        h("div", { class: "fld" }, h("span", null, "ประเภท"), radios("category", Object.entries(CATS), v.category, sync))),
      h("fieldset", null, h("legend", null, "ลักษณะ"),
        fld("หัวข้อประกาศ", inp("title", { required: true, minLength: 2, maxLength: 80, placeholder: "เช่น แมวขาวดำปลอกคอแดง" })),
        petRow,
        h("div", { class: "two" }, fld("สี", inp("color", { maxLength: 60, placeholder: "เช่น ขาว ดำ" })), fld("จุดสังเกต", inp("marks", { maxLength: 200, placeholder: "เช่น ปลอกคอแดง หูซ้ายแหว่ง" }))),
        h("label", { class: "fld" }, h("span", null, "รายละเอียด"), h("textarea", { name: "description", maxLength: 1500 }, v.description || ""), descHint),
        h("div", { class: "fld" }, h("span", null, "รูปภาพ (ไม่เกิน 5 รูป)"), docWarn, pics.el)),
      h("fieldset", null, h("legend", null, "ที่ไหน เมื่อไร"),
        h("div", { class: "two" }, fld("สถานที่", inp("place", { required: true, minLength: 2, maxLength: 160, placeholder: "เช่น หน้าตลาดน้ำตลิ่งชัน" })),
          fld("แขวง", h("select", { name: "area" }, opts(AREAS, v.area, "ไม่แน่ใจ")))),
        h("div", { class: "row" }, bMap, bHere, bClear), mapBox, pinText,
        h("label", { class: "fld" }, h("span", null, "วันและเวลา"), when, timeText)),
      h("fieldset", null, h("legend", null, "ติดต่อกลับ"),
        h("div", { class: "two" }, fld("ชื่อผู้แจ้ง", inp("reporter", { required: true, maxLength: 80, autocomplete: "name" })),
          fld("ช่องทางติดต่อ", inp("contact", { required: true, minLength: 3, maxLength: 200, placeholder: "เบอร์โทร ไลน์ไอดี หรือเฟซบุ๊ก" }), "คนอื่นต้องกดดูก่อน จึงจะเห็น")), consent)]),
      err, go);
    function sync() {
      if (news) return;
      const k = f.elements.kind.value, c = f.elements.category.value;
      petRow.hidden = c !== "pet"; docWarn.hidden = !(c === "document" || c === "wallet");
      descHint.textContent = k === "found" ? "เว้นจุดสังเกตไว้หนึ่งอย่างไม่ต้องบอก เพื่อใช้ถามยืนยันว่าเป็นเจ้าของจริง" : "ใส่เบอร์โทรในช่องติดต่อกลับ ไม่ต้องใส่ตรงนี้";
    }
    async function onsubmit(e) {
      e.preventDefault(); err.hidden = true; go.disabled = true; const t = go.textContent; go.textContent = "กำลังบันทึก…";
      try {
        const g = n => (f.elements[n] ? f.elements[n].value : v[n] || "").trim();
        const p = { kind: g("kind"), category: g("category"), title: g("title"), description: g("description"), species: g("category") === "pet" ? g("species") : "", color: g("color"), marks: g("marks"),
          area: g("area"), place: g("place"), lat: lat ?? null, lng: lng ?? null, happened_at: fromLocal(when.value), reporter: g("reporter"), contact: g("contact"), images: await pics.save("posts") };
        if (isNew) p.consent = news || f.elements.consent.checked;
        await onSave(p);
      } catch (x) { err.textContent = errText(x); err.hidden = false; err.scrollIntoView({ block: "center" }); }
      finally { go.disabled = false; go.textContent = t; }
    }
    sync(); showTime();
    return f;
  }

  return { ico, cfg, sb, ready, CATS, SPECIES, AREAS, KIND, errText, h, fDate, fDT, imgURL, rpc, toast, copy, store, shots, fld, opts, makeMap, icon, postForm };
})();
