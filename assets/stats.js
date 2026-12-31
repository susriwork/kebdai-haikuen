"use strict";
// นับผู้เข้าชมด้วย Google Analytics โหลดเมื่อผู้เข้าชมกดยินยอมเท่านั้น
// ไม่ส่งรหัสลับของเจ้าของประกาศ ไม่ใช้เพื่อโฆษณา และไม่นับเครื่องที่ล็อกอินแอดมินอยู่
window.LFStats = (() => {
  const { h, store, cfg } = LF, id = cfg.ga, site = new URL(cfg.site || location.href), path = location.pathname.replace(/[^/]*$/, "");
  const SRC = { qr: ["qr", "infographic"], line: ["line", "social"], fb: ["facebook", "social"] };
  let last = "", on = false, box = null;

  // ลิงก์จาก QR, LINE, Facebook มี s= ต่อท้ายไว้บอกที่มา อ่านแล้วเอาออกจากช่องที่อยู่
  const q = new URLSearchParams(location.search), src = SRC[q.get("s")];
  if (q.has("s")) { q.delete("s"); history.replaceState(null, "", location.pathname + (String(q) ? "?" + q : "") + location.hash); }

  const isAdmin = () => { try { return Object.keys(localStorage).some(k => /^sb-.*-auth-token$/.test(k)); } catch { return false; } };
  const active = () => !!id && location.origin === site.origin && !isAdmin();
  function gtag() { window.dataLayer.push(arguments); }
  const consent = v => ({ analytics_storage: v, ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });

  // ที่อยู่ที่ส่งไปมีแค่หน้าและรหัสประกาศ
  function address() {
    const s = new URLSearchParams(location.search), k = ["about", "new", "edit", "mine"].find(x => s.has(x)), p = (s.get("p") || "").toUpperCase();
    return site.origin + path + (k ? "?" + k : /^[A-Z0-9]{3,12}$/.test(p) ? "?p=" + p : "");
  }
  // รายงานของ Google แยกหน้าตามชื่อ จึงตั้งชื่อหน้าย่อยให้ต่างกัน
  const NAMES = { about: "ติดต่อเรา", new: "ลงประกาศ", edit: "แก้ไขประกาศ", mine: "ประกาศของฉัน" };
  function pageName(to) { const k = to.split("?")[1]; return NAMES[k] || (k ? document.title.replace(/ \| เก็บได้-ให้คืน$/, "") : "หน้าแรก"); }
  function start() {
    window["ga-disable-" + id] = false;
    if (on) return gtag("consent", "update", consent("granted"));
    on = true; window.dataLayer = window.dataLayer || [];
    gtag("consent", "default", consent("denied")); gtag("consent", "update", consent("granted"));
    gtag("js", new Date());
    gtag("config", id, { send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false, cookie_path: path, page_location: address(), ...(src && { campaign_source: src[0], campaign_medium: src[1] }) });
    document.head.append(h("script", { async: true, src: "https://www.googletagmanager.com/gtag/js?id=" + id }));
  }
  function stop() {
    window["ga-disable-" + id] = true; last = "";
    if (on) gtag("consent", "update", consent("denied"));
    for (const c of document.cookie.split("; ").map(x => x.split("=")[0]).filter(x => /^_ga/.test(x)))
      for (const d of ["", "; domain=" + location.hostname, "; domain=." + location.hostname]) for (const p of [path, "/"]) document.cookie = `${c}=; Max-Age=0; path=${p}${d}`;
  }
  function view() {
    if (!active() || store.get("stats") !== "yes") return;
    start();
    const to = address();
    if (to === last) return;
    gtag("event", "page_view", { page_location: to, page_title: pageName(to), ...(last && { page_referrer: last }) });
    last = to;
  }
  function choose(v) { store.set("stats", v); box.remove(); box = null; document.body.classList.remove("asking"); v === "yes" ? view() : stop(); }
  function ask() {
    if (box) return;
    document.body.append(box = h("section", { class: "ask", "aria-label": "ขอความยินยอมเรื่องคุกกี้" },
      h("p", null, h("b", null, "ขอนับจำนวนผู้เข้าชมได้ไหม"), " ใช้คุกกี้ Google Analytics ไม่ใช้เพื่อโฆษณา ไม่ยินยอมก็ใช้เว็บได้ปกติ ", h("a", { href: "?about", "data-go": "" }, "อ่านรายละเอียด")),
      h("div", { class: "row" }, h("button", { class: "btn", onclick: () => choose("no") }, "ไม่ยินยอม"), h("button", { class: "btn", onclick: () => choose("yes") }, "ยินยอม"))));
    document.body.classList.add("asking");
  }
  if (active() && !["yes", "no"].includes(store.get("stats"))) ask();
  return { view, ask, enabled: !!id };
})();
