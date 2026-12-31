"use strict";
(() => {
  const { h, ico, KIND, CATS, AREAS, imgURL, fDT, fDate, rpc, errText, toast, copy, store, fld, opts } = LF;
  const app = document.getElementById("app");
  const stats = window.LFStats || { view() {} };
  let posts = null, shown = 24;
  const F = { q: "", kind: "", cat: "", area: "", days: "", status: "open" };

  const base = () => LF.cfg.site && location.origin === new URL(LF.cfg.site).origin ? LF.cfg.site : location.origin + location.pathname;
  const link = (code, from) => `${base()}?p=${encodeURIComponent(code)}${from ? "&s=" + from : ""}`;
  const keys = () => store.get("keys", {});
  const saveKey = (c, k) => { const o = keys(); o[c] = k; store.set("keys", o); };
  const dropKey = c => { const o = keys(); delete o[c]; store.set("keys", o); };

  function go(q) { history.pushState(null, "", q || location.pathname); render(); scrollTo(0, 0); }
  document.addEventListener("click", e => {
    const a = e.target.closest("a[data-go]");
    if (a && !e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); go(a.getAttribute("href")); }
  });
  addEventListener("popstate", render);
  const A = (href, attrs, ...k) => h("a", { href, "data-go": "", ...attrs }, ...k);
  const load = async force => { if (!posts || force) posts = await rpc("list_posts"); return posts; };

  const cls = p => p.kind === "notice" ? "is-notice" : p.status === "returned" ? "is-returned" : p.kind === "found" ? "is-found" : "";
  const kindIcon = p => p.kind === "notice" ? "news" : p.status === "returned" ? "check" : p.kind === "lost" ? "search" : "eye";
  const real = p => p.kind !== "notice" && !p.sample;
  const bandText = p => p.kind === "notice" ? KIND.notice : p.status === "returned" ? "ได้คืนแล้ว" : KIND[p.kind];
  const areaText = a => !a ? "" : a === "พื้นที่ใกล้เคียง" ? a : "แขวง" + a;

  function photo(p, i, thumb) {
    const src = p.images[i];
    if (!src) return h("div", { class: "photo" }, h("span", { class: "none" }, "ไม่มีรูป"));
    return h("div", { class: "photo" }, h("img", { class: "blur", src: imgURL(src, true), alt: "", loading: "lazy" }),
      h("img", { class: "pic", src: imgURL(src, thumb), alt: p.title, loading: thumb ? "lazy" : "eager" }), thumb && p.images.length > 1 && h("span", { class: "n" }, `${p.images.length} รูป`));
  }
  const card = p => A(`?p=${p.code}`, { class: `note ${cls(p)}` },
    h("div", { class: "cap" }, h("span", { class: "pill" }, ico(kindIcon(p), 15), bandText(p)), p.sample && h("span", { class: "sample" }, "ตัวอย่าง"), h("small", null, "#" + p.code)),
    photo(p, 0, true),
    h("div", { class: "in" }, h("h3", null, p.title), p.description && h("p", { class: "d" }, p.description),
      h("div", { class: "lines" }, h("span", null, ico("pin", 15, "pi"), p.place), h("span", null, ico("clock", 15, "ci"), (p.kind === "lost" ? "หายเมื่อ " : p.kind === "found" ? "พบเมื่อ " : "") + fDT(p.happened_at)))));

  function filtered() {
    const q = F.q.trim().toLowerCase().split(/\s+/).filter(Boolean), since = F.days ? Date.now() - F.days * 864e5 : 0;
    const syn = { หมา: "สุนัข", สุนัข: "หมา" };
    return posts.filter(p => {
      if (F.kind === "news" ? real(p) : F.kind && !(real(p) && p.kind === F.kind)) return false;
      if (F.cat && p.category !== F.cat || F.status && p.status !== F.status) return false;
      if (F.area && p.area !== F.area || since && new Date(p.happened_at) < since) return false;
      const t = [p.code, p.title, p.description, p.species, p.color, p.marks, p.place, p.area, CATS[p.category]].join(" ").toLowerCase();
      return q.every(w => t.includes(w) || syn[w] && t.includes(syn[w]));
    });
  }

  function home() {
    const out = h("div"), seg = h("div", { class: "seg", role: "group", "aria-label": "ประเภทประกาศ" });
    const cnt = (k, s) => posts.filter(p => real(p) && p.status === s && (!k || p.kind === k)).length;
    const stat = (icon, label, n, kind, status, cl) => h("button", { type: "button", class: cl, onclick() { Object.assign(F, { q: "", cat: "", area: "", days: "", kind, status }); shown = 24; render(); document.querySelector(".seg").scrollIntoView({ block: "center" }); } }, ico(icon, 18), label, h("b", null, n));
    function draw() {
      seg.replaceChildren(...[["", "ทั้งหมด"], ["lost", "ตามหา"], ["found", "พบเจอ"], ["news", "แจ้งข่าว"]].map(([k, t]) => h("button", { type: "button", "aria-pressed": String(F.kind === k), onclick() { F.kind = k; shown = 24; draw(); } }, t)));
      const r = filtered(), active = F.q || F.kind || F.cat || F.area || F.days || F.status !== "open";
      const clear = active && h("button", { type: "button", class: "btn small", onclick() { Object.assign(F, { q: "", kind: "", cat: "", area: "", days: "", status: "open" }); render(); } }, "ล้างตัวกรอง");
      out.replaceChildren(h("div", { class: "count" }, h("span", { role: "status" }, `${r.length} ประกาศ เรียงจากใหม่ไปเก่า`), clear),
        r.length ? h("div", { class: "grid" }, r.slice(0, shown).map(card)) : h("div", { class: "empty" }, h("p", null, "ไม่มีประกาศที่ตรงกับที่เลือก"), h("div", { class: "row" }, clear && clear.cloneNode && h("button", { class: "btn", onclick() { Object.assign(F, { q: "", kind: "", cat: "", area: "", days: "", status: "" }); render(); } }, "ดูทุกประกาศ"), A("?new=lost", { class: "btn main" }, "ลงประกาศใหม่"))),
        r.length > shown ? h("div", { class: "more" }, h("button", { class: "btn", onclick() { shown += 24; draw(); } }, "ดูเพิ่ม")) : "");
    }
    const sel = (key, label, list, first) => h("label", null, label, h("select", { onchange(e) { F[key] = e.target.value; shown = 24; draw(); } }, opts(list, F[key], first)));
    const q = h("input", { type: "search", value: F.q, placeholder: "ค้นหา เช่น แมว กุญแจ ตลาดน้ำ", "aria-label": "ค้นหาประกาศ", oninput() { F.q = q.value; shown = 24; draw(); } });
    app.replaceChildren(
      h("section", { class: "hero" }, h("div", { class: "wrap" },
        h("div", null, h("h1", null, "เก็บได้-ให้คืน"), h("p", null, "พื้นที่กลางของคนตลิ่งชัน ไว้ประกาศของหาย สัตว์หาย และของที่เก็บได้ ลงประกาศได้เลย ไม่ต้องสมัครสมาชิก"),
          h("div", { class: "stats" }, stat("news", "แจ้งข่าว", posts.filter(p => !real(p)).length, "news", "", "b"), stat("search", "กำลังตามหา", cnt("lost", "open"), "lost", "open", "o"), stat("eye", "พบแล้วรอเจ้าของ", cnt("found", "open"), "found", "open"),
            stat("check", "ได้คืนแล้ว", cnt("", "returned"), "", "returned"))),
        h("div", { class: "acts" }, A("?new=lost", { class: "btn lost" }, ico("search", 22), "ฉันทำหาย", h("small", null, "ลงประกาศตามหา")), A("?new=found", { class: "btn found" }, ico("eye", 22), "ฉันพบเจอ", h("small", null, "ลงประกาศหาเจ้าของ"))))),
      h("div", { class: "wrap" }, h("div", { class: "tools" }, h("div", { class: "search" }, ico("search", 18), q), seg,
        h("div", { class: "filters" }, sel("cat", "ประเภทของ", Object.entries(CATS), "ทุกประเภท"), sel("area", "แขวง", AREAS, "ทุกพื้นที่"),
          sel("days", "ช่วงเวลา", [["7", "7 วันล่าสุด"], ["30", "30 วันล่าสุด"], ["365", "1 ปีล่าสุด"]], "ทุกช่วงเวลา"), sel("status", "สถานะ", [["open", "ยังไม่ได้คืน"], ["returned", "ได้คืนแล้ว"]], "ทุกสถานะ"))), out));
    draw();
  }

  // จับคู่ประกาศหายกับพบ
  function matches(p) {
    if (p.status !== "open" || !real(p)) return [];
    const col = s => (s || "").split(/[\s,และ/]+/).map(x => x.replace(/^สี/, "")).filter(x => x.length > 1);
    const km = (a, b) => { const r = Math.PI / 180, x = (b.lng - a.lng) * r * Math.cos((a.lat + b.lat) / 2 * r), y = (b.lat - a.lat) * r; return 6371 * Math.hypot(x, y); };
    return posts.map(o => {
      if (o.code === p.code || !real(o) || o.kind === p.kind || o.category !== p.category || o.status !== "open") return null;
      let s = 1; const why = [];
      if (p.category === "pet" && p.species && o.species) { if (p.species !== o.species) return null; s += 2; why.push(p.species + "เหมือนกัน"); }
      const L0 = p.kind === "lost" ? p : o, F0 = p.kind === "lost" ? o : p, gap = (new Date(F0.happened_at) - new Date(L0.happened_at)) / 864e5;
      if (gap < -1) return null;
      if (gap <= 30) { s += 2; why.push("เวลาใกล้กัน"); }
      if (col(p.color).some(c => col(o.color).includes(c))) { s += 2; why.push("สีใกล้เคียง"); }
      if (p.lat != null && o.lat != null) { const d = km(p, o); if (d < 3) { s += 3; why.push(`ห่างกันราว ${d.toFixed(1)} กม.`); } }
      else if (p.area && p.area === o.area) { s += 2; why.push(areaText(p.area)); }
      return s >= 5 ? { o, s, why } : null;
    }).filter(Boolean).sort((a, b) => b.s - a.s).slice(0, 3);
  }
  const matchBox = p => { const m = matches(p); return m.length ? h("section", { style: "margin-top:28px" }, h("h2", { style: "margin-bottom:12px" }, p.kind === "lost" ? "มีคนพบที่อาจใช่" : "มีคนตามหาที่อาจใช่"),
    h("div", { class: "grid", style: "padding-bottom:0" }, m.map(x => h("div", null, card(x.o), h("p", { class: "hint" }, x.why.join(", ")))))) : null; };

  function contactNodes(t) {
    const out = []; let i = 0;
    for (const m of t.matchAll(/https:\/\/[^\s]+|0\d(?:[ -]?\d){7,8}(?!\d)/g)) {
      out.push(t.slice(i, m.index)); const s = m[0];
      out.push(s.startsWith("http") ? h("a", { href: s, target: "_blank", rel: "noopener nofollow" }, s) : h("a", { href: "tel:" + s.replace(/\D/g, "") }, s)); i = m.index + s.length;
    }
    out.push(t.slice(i)); return out;
  }

  function infoBox(p, contactText) {
    const cv = h("canvas", { role: "img", "aria-label": `อินโฟประกาศ ${p.title}` }), chk = h("input", { type: "checkbox", onchange: () => { job = draw(); } });
    let contact = contactText || "", job;
    async function draw() {
      try { if (chk.checked && !contact) contact = (await rpc("get_contact", { p_code: p.code })).contact; } catch (e) { chk.checked = false; toast(errText(e)); }
      await drawPoster(cv, p, { url: link(p.code, "qr"), contact: chk.checked ? contact : "" });
    }
    const blob = async () => { await job; return new Promise((ok, no) => { try { cv.toBlob(b => b ? ok(b) : no(new Error("สร้างรูปไม่สำเร็จ")), "image/png"); } catch (e) { no(e); } }); };
    const name = `เก็บได้-ให้คืน-${p.code}.png`;
    const save = async () => { try { const u = URL.createObjectURL(await blob()); h("a", { href: u, download: name }).click(); setTimeout(() => URL.revokeObjectURL(u), 9e3); } catch (e) { toast(errText(e)); } };
    const share = async () => { try { await navigator.share({ files: [new File([await blob()], name, { type: "image/png" })], text: `${KIND[p.kind]}: ${p.title}\n${link(p.code)}` }); } catch (e) { if (e.name !== "AbortError") save(); } };
    let can = false; try { can = navigator.canShare && navigator.canShare({ files: [new File(["x"], "x.png", { type: "image/png" })] }); } catch {}
    const u = s => encodeURIComponent(link(p.code, s)), L = h("input", { readOnly: true, value: link(p.code), "aria-label": "ลิงก์ประกาศ" });
    job = draw();
    return h("section", { class: "box" }, h("h2", null, "รูปสำหรับโพสต์ตามโซเชียล"),
      h("div", { class: "info" }, cv, h("div", { class: "side" }, h("p", null, "เซฟรูปนี้ไปโพสต์ได้เลย คนที่เห็นสแกน QR แล้วเข้ามาดูประกาศเต็มและช่องทางติดต่อ"),
        h("label", { class: "check" }, chk, h("span", null, "ใส่ช่องทางติดต่อลงในรูปด้วย")),
        h("div", { class: "row" }, h("button", { class: "btn main", onclick: save }, "เซฟรูป"), can && h("button", { class: "btn", onclick: share }, "แชร์รูป")),
        h("div", { class: "link" }, L, h("button", { class: "btn small", onclick: () => copy(link(p.code), L) }, "คัดลอกลิงก์")),
        h("div", { class: "row" }, h("a", { class: "btn small", target: "_blank", rel: "noopener", href: `https://social-plugins.line.me/lineit/share?url=${u("line")}` }, "ส่งลิงก์ใน LINE"), h("a", { class: "btn small", target: "_blank", rel: "noopener", href: `https://www.facebook.com/sharer/sharer.php?u=${u("fb")}` }, "แชร์ลิงก์ใน Facebook")))));
  }

  function closeForm(p) {
    const pics = LF.shots(4), err = h("p", { class: "err", role: "alert", hidden: true }), go2 = h("button", { class: "btn main" }, "ส่งให้แอดมินตรวจ");
    const i = (n, a) => h("input", { name: n, type: "text", required: true, ...a });
    const f = h("form", { class: "f", async onsubmit(e) {
      e.preventDefault(); err.hidden = true;
      if (!pics.count()) { err.textContent = "แนบรูปหลักฐานอย่างน้อย 1 รูป"; err.hidden = false; return; }
      go2.disabled = true; go2.textContent = "กำลังส่ง…";
      try {
        const v = n => f.elements[n].value.trim();
        await rpc("request_close", { p_code: p.code, p: { name: v("name"), contact: v("contact"), detail: v("detail"), evidence: await pics.save("evidence") } });
        f.replaceWith(h("div", { class: "box", role: "status" }, h("h2", null, "ส่งหลักฐานแล้ว"), h("p", null, "แอดมินจะตรวจก่อน ประกาศจะยังแสดงอยู่จนกว่าจะอนุมัติ")));
      } catch (x) { err.textContent = errText(x); err.hidden = false; go2.disabled = false; go2.textContent = "ส่งให้แอดมินตรวจ"; }
    } }, h("h2", null, "แจ้งว่าได้คืนแล้ว"), h("p", null, "สำหรับคนที่ไม่ใช่ผู้ลงประกาศ ข้อมูลและหลักฐานนี้แอดมินเห็นเท่านั้น ไม่แสดงบนเว็บ"),
      h("div", { class: "two" }, fld("ชื่อของคุณ", i("name", { maxLength: 80 })), fld("ช่องทางติดต่อ", i("contact", { minLength: 3, maxLength: 200 }))),
      fld("ได้คืนอย่างไร", h("textarea", { name: "detail", required: true, minLength: 5, maxLength: 1000, placeholder: "เช่น เจ้าของมารับแล้วเมื่อวานที่หน้าวัด" })),
      h("div", { class: "fld" }, h("span", null, "รูปหลักฐาน (1 ถึง 4 รูป)"), h("small", { class: "hint" }, "เช่น รูปตอนส่งคืน หรือภาพหน้าจอแชตกับเจ้าของ"), pics.el), err, go2);
    return f;
  }

  function keyBox(p, k, fresh) {
    const url = `${link(p.code)}#k=${k}`, i = h("input", { readOnly: true, value: url, "aria-label": "ลิงก์สำหรับเจ้าของประกาศ" });
    return h("section", { class: "box key" }, h("h2", null, fresh ? "เก็บลิงก์นี้ไว้ อย่าส่งให้คนอื่น" : "ลิงก์เจ้าของประกาศ"),
      h("p", null, "ใช้แก้ไขหรือปิดประกาศจากเครื่องไหนก็ได้ ใครมีลิงก์นี้จะแก้ประกาศของคุณได้"), h("div", { class: "link" }, i, h("button", { class: "btn main", onclick: () => copy(url, i) }, "คัดลอกลิงก์")));
  }

  async function detail(code, fresh) {
    const m = location.hash.match(/^#k=([0-9a-f]{36})$/);
    let bad = null, own = null;
    if (m) { saveKey(code, m[1]); history.replaceState(null, "", `?p=${encodeURIComponent(code)}`); }
    const k = keys()[code];
    if (k) try { own = await rpc("owner_get", { p_code: code, p_key: k }); } catch (e) { if (/BAD_KEY/.test(e.message)) { dropKey(code); bad = errText(e); } }
    const p = posts.find(x => x.code === code);
    if (!p) return app.replaceChildren(h("div", { class: "wrap page" }, h("div", { class: "empty" }, h("h1", null, "ไม่พบประกาศนี้"), h("p", null, own ? "ทีมงานซ่อนประกาศนี้อยู่ ติดต่อทีมงานได้ที่หน้าติดต่อเรา" : "ประกาศอาจถูกลบหรือซ่อนไปแล้ว"), A("./", { class: "btn main" }, "ดูประกาศทั้งหมด"))));
    document.title = `${KIND[p.kind]}: ${p.title} | เก็บได้-ให้คืน`;
    const open = p.status === "open", pic = h("div"), th = h("div", { class: "thumbs", hidden: p.images.length < 2 });
    const show = i => { pic.replaceChildren(photo(p, i)); th.replaceChildren(...p.images.map((s, n) => h("button", { type: "button", "aria-pressed": String(n === i), "aria-label": `รูปที่ ${n + 1}`, onclick: () => show(n) }, h("img", { src: imgURL(s, true), alt: "" })))); };
    show(0);
    const tear = h("div", { class: "tear" }), btn = h("button", { type: "button", async onclick() {
      btn.disabled = true;
      try { const c = await rpc("get_contact", { p_code: p.code }); tear.replaceChildren(h("div", { class: "slip", role: "status" }, h("span", null, `ผู้แจ้ง: ${c.reporter}`), h("b", null, p.sample ? c.contact : contactNodes(c.contact)), h("span", { class: "hint" }, "ก่อนโอนเงินหรือนัดรับ ให้ขอดูรูปหรือถามจุดสังเกตเพื่อยืนยันก่อน"))); }
      catch (e) { btn.disabled = false; toast(errText(e)); }
    } }, h("span", null, "ดูช่องทางติดต่อ"));
    tear.append(btn);
    const row = (a, b) => b && h("div", null, h("dt", null, a), h("dd", null, b));
    const mapEl = p.lat != null && h("div", { class: "map" });
    const setStatus = async r => { try { await rpc("owner_set_status", { p_code: code, p_key: k, p_returned: r }); await load(true); await detail(code); toast(r ? "ปิดประกาศแล้ว ดีใจด้วยที่ได้คืน" : "เปิดประกาศอีกครั้งแล้ว"); } catch (e) { toast(errText(e)); } };
    const holder = h("div", { style: "margin-top:20px" }), bClose = h("button", { class: "btn", onclick() { holder.replaceChildren(closeForm(p)); holder.scrollIntoView({ behavior: "smooth" }); } }, "แจ้งว่าได้คืนแล้ว");
    app.replaceChildren(h("div", { class: "wrap page" }, A("./", { class: "back" }, "กลับไปดูประกาศทั้งหมด"),
      bad && h("p", { class: "err", style: "margin-bottom:14px" }, bad),
      fresh && h("div", { class: "box", role: "status", style: "margin:0 0 20px" }, h("h2", null, "ลงประกาศแล้ว"), h("p", null, `รหัสประกาศ ${code} แสดงบนเว็บแล้ว`)),
      fresh && k && h("div", { style: "margin-bottom:20px" }, keyBox(p, k, true)),
      own && !fresh && h("section", { class: "box key", style: "margin:0 0 20px" }, h("h2", null, "นี่คือประกาศของคุณ"), h("div", { class: "row" },
        open ? h("button", { class: "btn found", onclick: () => setStatus(true) }, "ได้คืนแล้ว ปิดประกาศ") : h("button", { class: "btn", onclick: () => setStatus(false) }, "ยังไม่ได้คืน เปิดประกาศอีกครั้ง"), A(`?edit=${code}`, { class: "btn" }, "แก้ไขประกาศ"))),
      h("article", { class: `poster ${cls(p)}` }, h("div", { class: "band" }, h("span", null, bandText(p)), p.sample && h("span", { class: "sample", style: "margin-right:auto" }, "ตัวอย่าง"), h("small", null, `รหัส ${p.code}`)),
        h("div", { class: "cols" }, h("div", null, pic, th), h("div", { class: "txt" }, h("h1", null, p.title), p.sample && h("p", { class: "warn" }, "นี่คือประกาศตัวอย่าง ไม่ใช่ของหายจริง"), p.description && h("p", { class: "desc" }, p.description),
          h("dl", { class: "facts" }, p.kind !== "notice" && row("ประเภท", CATS[p.category]), row("ชนิด", p.species), row("สี", p.color), row("จุดสังเกต", p.marks), row("สถานที่", p.place), row("พื้นที่", areaText(p.area)), row(p.kind === "lost" ? "หายเมื่อ" : p.kind === "found" ? "พบเมื่อ" : "วันที่", fDT(p.happened_at)), row("ลงประกาศ", fDate(p.created_at)), !open && row("ได้คืนเมื่อ", fDate(p.closed_at))))),
        open && p.kind !== "notice" && tear),
      mapEl && h("section", { class: "box" }, h("h2", null, "จุดบนแผนที่"), mapEl, h("a", { href: `https://www.google.com/maps?q=${p.lat},${p.lng}`, target: "_blank", rel: "noopener" }, "เปิดใน Google Maps")),
      open && p.kind !== "notice" && infoBox(p, own && own.contact), matchBox(p),
      open && real(p) && !own && h("section", { class: "box" }, h("h2", null, "เรื่องนี้จบแล้วใช่ไหม"), h("p", null, "ถ้ารู้ว่าได้คืนแล้ว แจ้งพร้อมหลักฐานได้ แอดมินจะตรวจก่อนปิดประกาศ ถ้าคุณเป็นคนลงประกาศ ให้เปิดลิงก์เจ้าของที่ได้ตอนลงประกาศ"), h("div", null, bClose)),
      holder, own && !fresh && keyBox(p, k)));
    if (mapEl) L.marker([p.lat, p.lng], { icon: LF.icon() }).addTo(LF.makeMap(mapEl, p.lat, p.lng, true));
  }

  function create(kind) {
    const pageTitle = h("h1", null, "ลงประกาศ");
    app.replaceChildren(h("div", { class: "wrap narrow page" }, A("./", { class: "back" }, "กลับไปดูประกาศทั้งหมด"), h("div", { style: "margin-bottom:16px" }, pageTitle),
      LF.postForm({ isNew: true, init: { kind: kind === "found" ? "found" : "lost" }, submitText: "ลงประกาศ", async onSave(p) {
        const r = await rpc("create_post", { p }); saveKey(r.code, r.key); await load(true); history.pushState(null, "", `?p=${r.code}`); await detail(r.code, true); stats.view(); scrollTo(0, 0);
      } })));
  }
  async function edit(code) {
    const k = keys()[code]; const own = await rpc("owner_get", { p_code: code, p_key: k || "" });
    app.replaceChildren(h("div", { class: "wrap narrow page" }, A(`?p=${code}`, { class: "back" }, "กลับไปที่ประกาศ"), h("h1", { style: "margin-bottom:16px" }, "แก้ไขประกาศ"),
      LF.postForm({ init: own, submitText: "บันทึกการแก้ไข", async onSave(p) { await rpc("owner_update", { p_code: code, p_key: k, p }); await load(true); go(`?p=${code}`); toast("บันทึกการแก้ไขแล้ว"); } })));
  }
  function mine() {
    const ks = Object.keys(keys()), list = posts.filter(p => ks.includes(p.code));
    app.replaceChildren(h("div", { class: "wrap page" }, h("h1", null, "ประกาศของฉัน"), h("p", { class: "hint", style: "margin-block:6px 18px" }, "แสดงประกาศที่ลงหรือเคยเปิดลิงก์เจ้าของบนเครื่องนี้"),
      list.length ? h("div", { class: "grid" }, list.map(card)) : h("div", { class: "empty" }, h("p", null, "ยังไม่มีประกาศบนเครื่องนี้ ถ้าเคยลงจากเครื่องอื่น ให้เปิดลิงก์เจ้าของที่เก็บไว้"), A("?new=lost", { class: "btn main" }, "ลงประกาศใหม่"))));
  }
  function about() {
    app.replaceChildren(h("div", { class: "wrap narrow page" }, h("h1", null, "ติดต่อเรา"),
      h("section", { class: "box" }, h("h2", null, "ตลิ่งชันอยากอยู่ดี"), h("p", null, "กลุ่มที่ก่อตั้งขึ้นเพื่อแก้ไข ปรับปรุง และพัฒนาคุณภาพชีวิตในเขตตลิ่งชัน จุดเริ่มต้นจากประชาชนคนธรรมดาสองคน น้ำ - นนท์ จากเรื่องรอบบ้านไปสู่ระแวก ต่อไปรอบเขต"),
        h("div", { class: "row" }, h("a", { class: "btn main", href: "https://www.facebook.com/LiveBetter.Talingchan", target: "_blank", rel: "noopener" }, ico("fb", 20), "เพจ Facebook"), h("a", { class: "btn", href: "https://www.facebook.com/groups/572073318207113", target: "_blank", rel: "noopener" }, ico("users", 20), "Community ทุกเรื่องสำหรับชาวตลิ่งชัน"), h("a", { class: "btn", href: "mailto:susri.work@gmail.com?subject=" + encodeURIComponent("ติดต่อเรื่องเว็บเก็บได้-ให้คืน") }, ico("mail", 20), "อีเมล susri.work@gmail.com"))),
      h("section", { class: "box" }, h("h2", null, "วิธีใช้"), h("p", null, "ลงประกาศได้โดยไม่ต้องสมัคร ระบบจะให้ลิงก์เจ้าของไว้แก้ไขหรือปิดประกาศ ถ้าทำลิงก์หาย ติดต่อทีมงานพร้อมรหัสประกาศเพื่อขอลิงก์ใหม่"), h("p", null, "คนอื่นแจ้งปิดประกาศแทนได้ โดยต้องแนบหลักฐานและรอแอดมินอนุมัติ")),
      h("section", { class: "box" }, h("h2", null, "ข้อมูลส่วนตัว"), h("p", null, "เว็บเก็บชื่อ ช่องทางติดต่อ รูป และรายละเอียดที่ผู้แจ้งกรอก เพื่อให้คนติดต่อคืนของกันได้เท่านั้น ชื่อและช่องทางติดต่อแสดงเมื่อมีคนกดดู และหยุดแสดงเมื่อปิดประกาศ"), h("p", null, "หลักฐานการปิดประกาศเห็นเฉพาะแอดมิน ขอให้ลบข้อมูลของคุณได้ทางเพจหรืออีเมลด้านบน"),
        stats.enabled && h("p", null, "ถ้าคุณกดยินยอม เว็บจะใช้คุกกี้ของ Google Analytics นับผู้เข้าชม ข้อมูลที่ส่งให้ Google คือหน้าที่เปิด เวลา ที่มาของการเข้าชม พื้นที่โดยประมาณ และรุ่นเครื่อง ไม่มีชื่อหรือช่องทางติดต่อที่กรอกในประกาศ และไม่ได้ใช้เพื่อโฆษณา"),
        stats.enabled && h("div", { class: "row" }, h("button", { class: "btn small", onclick: stats.ask }, "เปลี่ยนการยินยอมเรื่องคุกกี้"))),
      h("p", { style: "margin-top:20px" }, h("a", { href: "admin.html" }, "สำหรับแอดมิน"))));
  }

  async function render() { await page(); stats.view(); }
  async function page() {
    const s = new URLSearchParams(location.search);
    document.title = "เก็บได้-ให้คืน | ตลิ่งชันอยากอยู่ดี";
    for (const a of document.querySelectorAll(".top nav a")) a.toggleAttribute("aria-current", a.getAttribute("href") === (location.search || "./"));
    if (s.has("about")) return about();
    if (s.has("new")) return create(s.get("new"));
    try {
      if (!posts) { app.replaceChildren(h("div", { class: "wrap page" }, h("p", { role: "status" }, "กำลังโหลดประกาศ…"))); await load(); }
      if (s.get("p")) return await detail(s.get("p").toUpperCase());
      if (s.get("edit")) return await edit(s.get("edit").toUpperCase());
      if (s.has("mine")) return mine();
      home();
    } catch (e) { app.replaceChildren(h("div", { class: "wrap page" }, h("div", { class: "empty" }, h("p", { role: "alert" }, errText(e)), h("button", { class: "btn main", onclick: render }, "ลองใหม่")))); }
  }
  render();
})();
