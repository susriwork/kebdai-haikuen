"use strict";
(() => {
  const { h, sb, rpc, KIND, CATS, imgURL, fDT, errText, toast, copy, fld } = LF;
  const app = document.getElementById("app");
  let data, tab = "req", q = "", onlyPending = true;

  const act = async (fn, msg) => { try { const r = await fn(); await refresh(); if (msg) toast(msg); return r; } catch (e) { toast(errText(e)); } };
  async function refresh() { data = await rpc("admin_overview"); draw(); }

  function login(msg) {
    const err = h("p", { class: "err", role: "alert", hidden: !msg }, msg || "");
    const f = h("form", { class: "f", async onsubmit(e) {
      e.preventDefault(); err.hidden = true;
      const { error } = await sb.auth.signInWithPassword({ email: f.elements.email.value.trim(), password: f.elements.password.value });
      if (error) { err.textContent = errText(error); err.hidden = false; } else start();
    } }, fld("อีเมล", h("input", { name: "email", type: "email", required: true, autocomplete: "username" })), fld("รหัสผ่าน", h("input", { name: "password", type: "password", required: true, autocomplete: "current-password" })), err, h("button", { class: "btn main" }, "เข้าสู่ระบบ"));
    app.replaceChildren(h("div", { class: "wrap narrow page" }, h("h1", { style: "margin-bottom:16px" }, "หลังบ้านแอดมิน"), f));
  }

  // กดซ้ำเพื่อยืนยัน แทนกล่องข้อความของเบราว์เซอร์
  function confirmBtn(label, sure, cl, fn) {
    let armed; const b = h("button", { class: "btn small " + cl, onclick() { if (armed) { clearTimeout(armed); armed = 0; b.textContent = label; fn(); } else { b.textContent = sure; armed = setTimeout(() => { armed = 0; b.textContent = label; }, 4000); } } }, label);
    return b;
  }

  function reqItem(r) {
    const ev = h("div", { class: "ev" }, "กำลังโหลดรูปหลักฐาน…"), note = h("input", { type: "text", maxLength: 500, placeholder: "บันทึกของแอดมิน (ไม่บังคับ)", "aria-label": "บันทึกของแอดมิน" });
    sb.storage.from("evidence").createSignedUrls(r.evidence, 3600).then(({ data: d, error }) => ev.replaceChildren(...(error ? ["เปิดรูปหลักฐานไม่ได้"] : d.map((x, i) => x.signedUrl ? h("a", { href: x.signedUrl, target: "_blank", rel: "noopener" }, h("img", { src: x.signedUrl, alt: `หลักฐานรูปที่ ${i + 1}` })) : "เปิดรูปไม่ได้"))));
    const pend = r.status === "pending";
    return h("article", { class: "item" }, h("div", null, h("span", { class: "tag " + (pend ? "l" : r.status === "approved" ? "g" : "r") }, { pending: "รอตรวจ", approved: "อนุมัติแล้ว", rejected: "ไม่อนุมัติ" }[r.status]), h("span", { class: "hint" }, `ส่งเมื่อ ${fDT(r.created_at)}`)),
      h("h3", null, h("a", { href: `./?p=${r.code}`, target: "_blank" }, `${KIND[r.kind]}: ${r.title} (${r.code})`)),
      h("dl", { class: "facts" }, h("div", null, h("dt", null, "ผู้แจ้งปิด"), h("dd", null, r.name)), h("div", null, h("dt", null, "ติดต่อ"), h("dd", null, r.contact)), h("div", null, h("dt", null, "เรื่อง"), h("dd", { class: "desc" }, r.detail)), r.admin_note && h("div", null, h("dt", null, "บันทึก"), h("dd", null, r.admin_note))),
      ev, pend && note, pend && h("div", { class: "row" },
        h("button", { class: "btn small found", onclick: () => act(() => rpc("admin_decide", { p_id: r.id, p_approve: true, p_note: note.value }), "อนุมัติแล้ว ประกาศปิดเรียบร้อย") }, "อนุมัติ ปิดประกาศ"),
        h("button", { class: "btn small danger", onclick: () => act(() => rpc("admin_decide", { p_id: r.id, p_approve: false, p_note: note.value }), "ไม่อนุมัติ ประกาศยังแสดงอยู่") }, "ไม่อนุมัติ")));
  }

  function postItem(p) {
    const news = p.kind === "notice", out = h("div"), set = (o, m) => act(() => rpc("admin_set", { p_code: p.code, ...o }), m);
    async function del() {
      await act(async () => {
        const ev = data.requests.filter(r => r.post_id === p.id).flatMap(r => r.evidence);
        await rpc("admin_delete", { p_code: p.code });
        const im = p.images.filter(x => !x.startsWith("legacy/")).flatMap(x => [x, x.replace(/\.jpg$/, "_t.jpg")]);
        const rs = await Promise.all([im.length && sb.storage.from("posts").remove(im), ev.length && sb.storage.from("evidence").remove(ev)]);
        if (rs.some(r => r && r.error)) throw new Error("ลบประกาศแล้ว แต่ลบไฟล์รูปบางส่วนไม่สำเร็จ");
      }, "ลบประกาศแล้ว");
    }
    async function newKey() {
      try { const k = await rpc("admin_new_key", { p_code: p.code }), u = new URL(`./?p=${p.code}#k=${k}`, location.href).href, i = h("input", { readOnly: true, value: u, "aria-label": "ลิงก์เจ้าของใหม่" });
        out.replaceChildren(h("p", { class: "hint" }, "ส่งลิงก์นี้ให้เจ้าของประกาศเท่านั้น ลิงก์เก่าใช้ไม่ได้แล้ว"), h("div", { class: "link" }, i, h("button", { class: "btn small", onclick: () => copy(u, i) }, "คัดลอก"))); } catch (e) { toast(errText(e)); }
    }
    return h("article", { class: "item" }, h("div", { class: "head" }, p.images[0] && h("img", { src: imgURL(p.images[0], true), alt: "" }), h("div", null,
      h("span", { class: "tag " + (p.kind === "lost" ? "l" : p.kind === "found" ? "g" : "") }, KIND[p.kind]), p.sample && h("span", { class: "tag" }, "ตัวอย่าง"), p.kind !== "notice" && h("span", { class: "tag" }, CATS[p.category]), p.status === "returned" && h("span", { class: "tag" }, "ได้คืนแล้ว"), p.hidden && h("span", { class: "tag r" }, "ซ่อนอยู่"),
      h("h3", null, h("a", { href: `./?p=${p.code}`, target: "_blank" }, `${p.title} (${p.code})`)), h("p", { class: "hint" }, `${p.place} / ${fDT(p.happened_at)}`), h("p", null, `${p.reporter}: ${p.contact}`))),
      h("div", { class: "row" }, h("button", { class: "btn small", onclick: () => editPost(p) }, "แก้ไข"),
        h("button", { class: "btn small", onclick: () => set({ p_hidden: !p.hidden }, p.hidden ? "แสดงประกาศแล้ว" : "ซ่อนประกาศแล้ว") }, p.hidden ? "แสดงบนเว็บ" : "ซ่อนจากเว็บ"),
        !news && h("button", { class: "btn small", onclick: () => set({ p_status: p.status === "open" ? "returned" : "open" }, p.status === "open" ? "ปิดประกาศแล้ว" : "เปิดประกาศอีกครั้งแล้ว") }, p.status === "open" ? "ปิดว่าได้คืนแล้ว" : "เปิดอีกครั้ง"),
        !news && confirmBtn("ออกลิงก์เจ้าของใหม่", "กดอีกครั้ง ลิงก์เก่าจะใช้ไม่ได้", "", newKey), confirmBtn("ลบถาวร", "กดอีกครั้งเพื่อลบถาวร", "danger", del)), out);
  }

  function editPost(p) {
    app.replaceChildren(h("div", { class: "wrap narrow page" }, h("button", { class: "btn small", onclick: draw, style: "margin-bottom:16px" }, "กลับ"), h("h1", { style: "margin-bottom:16px" }, `แก้ไข ${p.code}`),
      LF.postForm({ init: p, submitText: "บันทึกการแก้ไข", async onSave(v) { await rpc("admin_update", { p_code: p.code, p: v }); await refresh(); toast("บันทึกการแก้ไขแล้ว"); } })));
    scrollTo(0, 0);
  }

  function newNews() {
    app.replaceChildren(h("div", { class: "wrap narrow page" }, h("button", { class: "btn small", onclick: draw, style: "margin-bottom:16px" }, "กลับ"), h("h1", { style: "margin-bottom:16px" }, "เพิ่มแจ้งข่าว"),
      LF.postForm({ isNew: true, init: { kind: "notice", category: "other", place: "เขตตลิ่งชัน", reporter: "ตลิ่งชันอยากอยู่ดี", contact: "Facebook: ตลิ่งชันอยากอยู่ดี", happened_at: new Date().toISOString() },
        submitText: "ลงแจ้งข่าว", async onSave(v) { await rpc("create_post", { p: v }); tab = "news"; await refresh(); scrollTo(0, 0); toast("ลงแจ้งข่าวแล้ว แสดงบนเว็บทันที"); } })));
    scrollTo(0, 0);
  }

  function csv() {
    const cols = [["code", "รหัส"], ["kind", "เรื่อง"], ["category", "ประเภท"], ["title", "หัวข้อ"], ["description", "รายละเอียด"], ["species", "ชนิด"], ["color", "สี"], ["marks", "จุดสังเกต"], ["area", "แขวง"], ["place", "สถานที่"], ["lat", "ละติจูด"], ["lng", "ลองจิจูด"], ["happened_at", "วันเวลา"], ["reporter", "ผู้แจ้ง"], ["contact", "ติดต่อ"], ["status", "สถานะ"], ["hidden", "ซ่อน"], ["created_at", "ลงประกาศ"], ["closed_at", "ปิดเมื่อ"], ["images", "รูป"]];
    const val = (k, v) => k === "kind" ? KIND[v] : k === "category" ? CATS[v] : k === "status" ? (v === "open" ? "ยังไม่ได้คืน" : "ได้คืนแล้ว") : k === "hidden" ? (v ? "ซ่อน" : "") : k === "images" ? v.map(x => new URL(imgURL(x), location.href).href).join(" ") : /_at$/.test(k) && v ? fDT(v) : v ?? "";
    const cell = s => { s = String(s); if (/^0\d+$/.test(s)) s = `="${s}"`; else if (/^[=+\-@\t]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
    const t = "\ufeff" + [cols.map(c => cell(c[1])), ...data.posts.map(p => cols.map(([k]) => cell(val(k, p[k]))))].map(r => r.join(",")).join("\r\n");
    h("a", { href: URL.createObjectURL(new Blob([t], { type: "text/csv" })), download: `เก็บได้-ให้คืน-สำรอง-${new Date().toISOString().slice(0, 10)}.csv` }).click();
  }

  function draw() {
    const news = data.posts.filter(p => p.kind === "notice"), pend = data.requests.filter(r => r.status === "pending").length, body = h("div");
    const tb = (k, t) => h("button", { "aria-pressed": String(tab === k), onclick() { tab = k; draw(); } }, t);
    app.replaceChildren(h("div", { class: "wrap page" }, h("div", { class: "row", style: "justify-content:space-between;align-items:center" }, h("h1", null, "หลังบ้านแอดมิน"),
      h("div", { class: "row" }, h("button", { class: "btn small", onclick: csv }, "สำรองข้อมูล (CSV)"), h("button", { class: "btn small", async onclick() { await sb.auth.signOut(); login(); } }, "ออกจากระบบ"))),
      h("div", { class: "tabs" }, tb("req", `คำขอปิดประกาศ (${pend})`), tb("news", `แจ้งข่าว (${news.length})`), tb("posts", `ประกาศทั้งหมด (${data.posts.length})`)), body));
    if (tab === "req") {
      const list = data.requests.filter(r => !onlyPending || r.status === "pending");
      body.append(h("label", { class: "check", style: "margin-bottom:14px" }, h("input", { type: "checkbox", checked: !onlyPending, onchange(e) { onlyPending = !e.target.checked; draw(); } }), h("span", null, "แสดงคำขอที่ตรวจแล้วด้วย")),
        ...(list.length ? list.map(reqItem) : [h("div", { class: "empty" }, h("p", null, "ไม่มีคำขอที่รอตรวจ"))]));
    } else if (tab === "news") {
      body.append(h("div", { class: "row", style: "margin-bottom:14px" }, h("button", { class: "btn main", onclick: newNews }, "เพิ่มแจ้งข่าว")),
        ...(news.length ? news.map(postItem) : [h("div", { class: "empty" }, h("p", null, "ยังไม่มีแจ้งข่าว"))]));
    } else {
      const holder = h("div"), i = h("input", { type: "search", value: q, placeholder: "ค้นหารหัส หัวข้อ ผู้แจ้ง หรือเบอร์", "aria-label": "ค้นหาประกาศ", oninput() { q = i.value; list(); } });
      const list = () => { const s = q.trim().toLowerCase(); holder.replaceChildren(...data.posts.filter(p => [p.code, p.title, p.reporter, p.contact, p.place].join(" ").toLowerCase().includes(s)).map(postItem)); };
      list(); body.append(h("div", { style: "margin-bottom:14px" }, i), holder);
    }
  }

  async function start() {
    if (!sb) return app.replaceChildren(h("div", { class: "wrap page" }, h("p", { class: "err" }, "ระบบยังไม่ได้เชื่อมฐานข้อมูล")));
    const { data: s } = await sb.auth.getSession();
    if (!s.session) return login();
    try { await refresh(); } catch (e) { if (/NOT_ADMIN/.test(e.message)) await sb.auth.signOut(); login(errText(e)); }
  }
  start();
})();
