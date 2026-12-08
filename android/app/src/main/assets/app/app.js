/* Author: clang (LanMay Studio · 岚芒工作室) */
const $ = (s) => document.querySelector(s);
const app = $("#app");
const toast$ = $("#toast");

const state = {
  profile: JSON.parse(localStorage.getItem("gk_profile") || "{}"),
  volunteer: JSON.parse(localStorage.getItem("gk_volunteer") || "[]"),
  compare: [],
  tab: "filter",
  collegeCache: null,
  majorCache: null,
  gradeFilter: null,
  filterForm: null,
  filterMode: "college",
  lastResult: null,
  plans: JSON.parse(localStorage.getItem("gk_plans") || "null"),
  planIdx: 0,
  token: localStorage.getItem("gk_token") || "",
};
if (!Array.isArray(state.plans) || !state.plans.length) {
  state.plans = [{ name: "方案A", items: Array.isArray(state.volunteer) ? state.volunteer.slice() : [] }];
}

/* ================= 主题 ================= */
function applyTheme() {
  const t = new URLSearchParams(location.search).get("theme") || localStorage.getItem("gk_theme") || "light";
  document.documentElement.dataset.theme = t;
  $("#themeBtn").textContent = t === "light" ? "🌙 暗色" : "☀️ 亮色";
}
$("#themeBtn").onclick = () => {
  const cur = document.documentElement.dataset.theme;
  localStorage.setItem("gk_theme", cur === "light" ? "dark" : "light");
  applyTheme();
};

/* ================= 通用 ================= */
function toast(msg) {
  toast$.textContent = msg;
  toast$.classList.add("show");
  clearTimeout(toast$._t);
  toast$._t = setTimeout(() => toast$.classList.remove("show"), 2200);
}
async function api(path, params, method = "GET", body) {
  const url = new URL("/api" + path, location.origin);
  if (params) for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, v);
  }
  const headers = {};
  if (state.token) headers["x-access-token"] = state.token;
  const opt = { method, headers };
  if (body) { headers["Content-Type"] = "application/json"; opt.body = JSON.stringify(body); }
  const r = await fetch(url, opt);
  if (!r.ok) {
    let msg = "HTTP " + r.status;
    try { msg = (await r.json()).error || msg; } catch (e) {}
    throw new Error(msg);
  }
  return r.json();
}
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (v) => (v === "" || v == null ? "-" : v);
function sparkline(vals, color) {
  const nums = vals.map((v) => (v === null || v === undefined || v === "" ? null : Number(v)));
  const pts = nums.map((v, i) => ({ v, i })).filter((p) => p.v != null && !isNaN(p.v));
  if (pts.length < 2) return "";
  const lo = Math.min(...pts.map((p) => p.v)), hi = Math.max(...pts.map((p) => p.v));
  const span = hi - lo || 1, W = 66, H = 22, pad = 3;
  const xs = pts.map((p) => pad + (p.i / Math.max(1, nums.length - 1)) * (W - 2 * pad));
  const ys = pts.map((p) => H - pad - ((p.v - lo) / span) * (H - 2 * pad));
  const col = color || "var(--accent)";
  return `<svg width="${W}" height="${H}" style="vertical-align:middle"><polyline fill="none" stroke="${col}" stroke-width="1.6" points="${pts.map((p, k) => xs[k] + "," + ys[k]).join(" ")}" />${pts.map((p, k) => `<circle cx="${xs[k]}" cy="${ys[k]}" r="1.6" fill="${col}"/>`).join("")}</svg>`;
}
const tagify = (s) => String(s || "").split("/").filter(Boolean)
  .map((t) => `<span class="tag ${/985|211|双一流/.test(t) ? "gold" : ""}">${esc(t)}</span>`).join("");
const baike = (n) => "https://baike.baidu.com/item/" + encodeURIComponent(n);
function adviceOf(g) {
  return { 险: "可冲·把握小", 冲: "有机会", 稳: "机会较大", 保: "把握大", 垫: "比较稳", 兜: "兜底用" }[g] || "";
}
const saveVol = () => {
  const cur = state.plans[state.planIdx] || (state.plans[state.planIdx] = { name: "方案A", items: [] });
  cur.items = state.volunteer.slice();
  localStorage.setItem("gk_plans", JSON.stringify(state.plans));
  localStorage.setItem("gk_volunteer", JSON.stringify(state.volunteer));
};

function modal(html) {
  const m = document.createElement("div");
  m.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:99;display:flex;align-items:center;justify-content:center;padding:16px";
  m.innerHTML = `<div class="panel" style="max-width:820px;width:100%;max-height:86vh;overflow:auto;position:relative">
    <button class="iconbtn" style="position:absolute;right:12px;top:12px" data-close>✕</button>${html}</div>`;
  m.onclick = (e) => { if (e.target === m || e.target.dataset.close !== undefined) m.remove(); };
  document.body.appendChild(m);
  return m;
}

const VOL_LIMIT = 40;

function addVol(item, fromEl) {
  if (state.volunteer.some((x) => x["院校"] === item["院校"] && x["专业"] === item["专业"] && x["组"] === item["组"])) return toast("已经在志愿表里了");
  if (state.volunteer.length >= VOL_LIMIT) return toast(`志愿表最多 ${VOL_LIMIT} 个组`);
  state.volunteer.push(item);
  saveVol();
  updateFab();
  if (fromEl) flyToCart(fromEl);
}

function flyToCart(fromEl) {
  const cart = document.getElementById("fab_cart");
  if (!cart || !fromEl) return;
  const a = fromEl.getBoundingClientRect();
  const b = cart.getBoundingClientRect();
  const dot = document.createElement("div");
  dot.className = "fly-dot";
  dot.style.left = a.left + a.width / 2 - 7 + "px";
  dot.style.top = a.top + a.height / 2 - 7 + "px";
  document.body.appendChild(dot);
  const dx = (b.left + b.width / 2) - (a.left + a.width / 2);
  const dy = (b.top + b.height / 2) - (a.top + a.height / 2);
  dot.animate([
    { transform: "translate(0,0) scale(1)", opacity: 1 },
    { transform: `translate(${dx}px, ${dy}px) scale(.3)`, opacity: 0.15 }
  ], { duration: 680, easing: "cubic-bezier(.2,.8,.3,1)", fill: "forwards" });
  setTimeout(() => dot.remove(), 720);
  cart.classList.add("bump");
  setTimeout(() => cart.classList.remove("bump"), 400);
}

function ensureFab() {
  if (document.getElementById("fabBar")) { updateFab(); return; }
  const d = document.createElement("div");
  d.id = "fabBar";
  d.className = "fab-bar";
  d.innerHTML = `
    <button class="fab" id="fab_gen" title="一键生成志愿表"><span class="fab-txt">生成</span></button>
    <button class="fab" id="fab_compare" title="院校对比"><span class="fab-txt">对比</span><i class="fab-badge" id="fabCmp">0</i></button>
    <button class="fab fab-cart" id="fab_cart" title="志愿表"><span class="fab-txt">志愿</span><i class="fab-badge" id="fabVol">0</i></button>`;
  document.body.appendChild(d);
  document.getElementById("fab_gen").onclick = openGenerate;
  document.getElementById("fab_compare").onclick = openCompare;
  document.getElementById("fab_cart").onclick = openCart;
  updateFab();
}
function removeFab() { const f = document.getElementById("fabBar"); if (f) f.remove(); }
function updateFab() {
  const v = document.getElementById("fabVol"), c = document.getElementById("fabCmp");
  if (v) v.textContent = state.volunteer.length;
  if (c) c.textContent = state.compare.length;
}

function exportCSV() {
  const v = state.volunteer;
  const rows = [["序号", "档位", "院校", "专业", "选科", "2025分", "2025位次", "2024分", "2024位次", "2023分", "2023位次"],
    ...v.map((x, i) => [i + 1, x["档位"] || "", x["院校"], x["专业"], x["选科"] || "", fmt(x["s25"]), fmt(x["r25"]), fmt(x["s24"]), fmt(x["r24"]), fmt(x["s23"]), fmt(x["r23"])])];
  const csv = "\ufeff" + rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = "志愿表.csv"; a.click();
}

function openCart() {
  const v = state.volunteer;
  const rows = v.length ? v.map((x, i) => `
    <div class="cart-row">
      <span class="cart-idx">${i + 1}</span>
      <span class="grade-badge gb-${x["档位"] || "兜"}">${x["档位"] || "-"}</span>
      <span class="cart-name">${esc(x["院校"])}</span>
      <span class="cart-major">${esc(x["专业"])}</span>
      <span class="cart-score">${fmt(x["s25"])}</span>
      <span class="cart-ops">
        <button class="sm ghost" data-cup="${i}">↑</button>
        <button class="sm ghost" data-cdown="${i}">↓</button>
        <button class="sm ghost" data-cdel="${i}">✕</button>
      </span>
    </div>`).join("") : `<div class="empty">还没加志愿，去分数筛选里点「＋ 志愿」</div>`;
  const m = modal(`<h2 style="margin:0 0 4px">志愿表 <span style="font-size:13px;color:var(--muted);font-weight:400">${v.length} / ${VOL_LIMIT} 组</span></h2>
    <div class="cart-list">${rows}</div>
    <div class="row" style="margin-top:14px">
      <button id="cart_csv">导出 CSV</button>
      <button class="ghost" id="cart_gen">一键生成</button>
      <button class="ghost" id="cart_clear">清空</button>
      <button class="ghost" id="cart_close">关闭</button>
    </div>`);
  m.querySelectorAll("[data-cdel]").forEach((b) => b.onclick = () => {
    state.volunteer.splice(+b.dataset.cdel, 1); saveVol(); updateFab(); m.remove(); openCart();
  });
  m.querySelectorAll("[data-cup]").forEach((b) => b.onclick = () => {
    const i = +b.dataset.cup; if (i === 0) return;
    [state.volunteer[i - 1], state.volunteer[i]] = [state.volunteer[i], state.volunteer[i - 1]];
    saveVol(); m.remove(); openCart();
  });
  m.querySelectorAll("[data-cdown]").forEach((b) => b.onclick = () => {
    const i = +b.dataset.cdown; if (i >= state.volunteer.length - 1) return;
    [state.volunteer[i + 1], state.volunteer[i]] = [state.volunteer[i], state.volunteer[i + 1]];
    saveVol(); m.remove(); openCart();
  });
  m.querySelector("#cart_csv").onclick = exportCSV;
  m.querySelector("#cart_gen").onclick = () => { m.remove(); openGenerate(); };
  m.querySelector("#cart_clear").onclick = () => { if (confirm("清空志愿表？")) { state.volunteer = []; saveVol(); updateFab(); m.remove(); openCart(); } };
  m.querySelector("#cart_close").onclick = () => m.remove();
}

async function openCompare() {
  if (!state.compare.length) return toast("先到「院校」里勾选，最多 4 所");
  try {
    const infos = await Promise.all(state.compare.map((n) => api("/colleges/" + encodeURIComponent(n))));
    const keys = [["所在省", "省份"], ["城市", "城市"], ["类型", "类型"], ["公私性质", "性质"], ["本科/专科", "层次"], ["院校排名", "排名"]];
    const m = modal(`<h2 style="margin:0 0 10px">院校对比</h2>
      <div class="tbl-wrap"><table><thead><tr><th>项目</th>${infos.map((r) => `<th>${esc(r.info["院校名称"])}</th>`).join("")}</tr></thead><tbody>
      <tr><td>标签</td>${infos.map((r) => `<td>${tagify(r.info["院校标签"])}</td>`).join("")}</tr>
      ${keys.map(([k, label]) => `<tr><td>${label}</td>${infos.map((r) => `<td>${esc(fmt(r.info[k]))}</td>`).join("")}</tr>`).join("")}
      <tr><td>有数据专业</td>${infos.map((r) => `<td>${r.program_total}</td>`).join("")}</tr>
      </tbody></table></div>
      <div class="row" style="margin-top:12px"><button class="ghost" id="cmp_clear2">清空对比</button><button class="ghost" id="cmp_close">关闭</button></div>`);
    m.querySelector("#cmp_clear2").onclick = () => { state.compare = []; updateFab(); m.remove(); };
    m.querySelector("#cmp_close").onclick = () => m.remove();
  } catch (e) { toast("读取失败：" + e.message); }
}

function openGenerate() {
  const p = state.profile;
  const onPage = document.getElementById("f_score") ? +document.getElementById("f_score").value : 0;
  const fromUrl = +(new URLSearchParams(location.search).get("score") || 0);
  const initScore = p.score || onPage || fromUrl || "";
  const defaults = { 冲: 6, 稳: 8, 保: 8, 垫: 4, 兜: 4 };
  const modalEl = modal(`<h2 style="margin:0 0 4px">一键生成志愿表</h2>
    <p class="sub" style="margin:0 0 14px">广西本科普通批最多 40 个院校专业组，按你的分数自动挑</p>
    <div class="row">
      <label>分数<input id="g_score" type="number" value="${esc(initScore)}" placeholder="如 580"></label>
      <label>科类<select id="g_ke"><option ${p.ke === "历史" ? "" : "selected"}>物理</option><option ${p.ke === "历史" ? "selected" : ""}>历史</option></select></label>
    </div>
    <div class="row" style="margin-top:12px">
      ${["冲", "稳", "保", "垫", "兜"].map((g) => `<label style="min-width:76px">${g} 档数量<input id="g_${g}" type="number" value="${defaults[g]}"></label>`).join("")}
    </div>
    <p class="sub" style="margin:12px 0 6px;font-size:12px">险档不给，录不上的放进去没意义。生成会覆盖当前方案。</p>
    <div class="row"><button id="g_go">生成</button><button class="ghost" id="g_close">取消</button></div>
    <div id="g_out" style="margin-top:10px;font-size:13px;color:var(--muted)"></div>`);
  const close = () => { if (modalEl) modalEl.remove(); };
  document.getElementById("g_close").onclick = close;
  document.getElementById("g_go").onclick = async () => {
    const out = document.getElementById("g_out");
    const score = +document.getElementById("g_score").value;
    if (!score) { out.textContent = "先填分数"; return; }
    const ke = document.getElementById("g_ke").value;
    out.textContent = "生成中…";
    try {
      const s2r = await api("/score2rank", { ke: ke + "类", score });
      const picked = [];
      for (const g of ["冲", "稳", "保", "垫", "兜"]) {
        const n = +document.getElementById("g_" + g).value || 0;
        if (!n) continue;
        const rr = await api("/filter", {
          ke, rank: s2r.rank, subs: (state.profile.subs || []).join(","),
          grade: g, limit: n,
        });
        (rr.items || []).slice(0, n).forEach((x) => picked.push(x));
      }
      if (!picked.length) { out.textContent = "这个分数没筛出东西，换个分数或者手动加"; return; }
      const cut = picked.slice(0, VOL_LIMIT);
      state.plans[state.planIdx].items = cut.slice();
      state.volunteer = cut;
      saveVol();
      updateFab();
      out.textContent = `已生成 ${cut.length} 个志愿组${picked.length > VOL_LIMIT ? "（超出的截掉了）" : ""}`;
      setTimeout(() => { close(); toast("志愿表已生成"); }, 700);
    } catch (e) { out.textContent = "出错：" + e.message; }
  };
}

/* ================= 主页 ================= */
let homeAnim = null;
function stopHomeAnim() {
  if (homeAnim) { cancelAnimationFrame(homeAnim); homeAnim = null; }
}

function startHomeAnim() {
  const canvas = document.getElementById("homeCanvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const dark = document.documentElement.dataset.theme === "dark";
  const LINE = dark ? "139,163,201" : "74,109,148";
  const DOT = dark ? "rgba(160,186,222,.85)" : "rgba(74,109,148,.62)";
  let W = 0, H = 0;
  function resize() {
    W = canvas.width = canvas.clientWidth * (window.devicePixelRatio || 1);
    H = canvas.height = canvas.clientHeight * (window.devicePixelRatio || 1);
  }
  resize();
  window.addEventListener("resize", resize);
  const COUNT = Math.max(36, Math.min(70, Math.round(window.innerWidth / 26)));
  const pts = Array.from({ length: COUNT }, () => ({
    x: Math.random() * W, y: Math.random() * H,
    vx: (Math.random() - 0.5) * 0.22, vy: (Math.random() - 0.5) * 0.22,
    r: (Math.random() * 1.9 + 1.5) * (window.devicePixelRatio || 1),
  }));
  const LINK = 150 * (window.devicePixelRatio || 1);
  function draw() {
    ctx.clearRect(0, 0, W, H);
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const dx = pts[i].x - pts[j].x, dy = pts[i].y - pts[j].y;
        const d = Math.hypot(dx, dy);
        if (d < LINK) {
          ctx.strokeStyle = `rgba(${LINE},${(1 - d / LINK) * 0.26})`;
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(pts[i].x, pts[i].y); ctx.lineTo(pts[j].x, pts[j].y); ctx.stroke();
        }
      }
    }
    for (const p of pts) {
      p.x += p.vx; p.y += p.vy;
      if (p.x < 0 || p.x > W) p.vx *= -1;
      if (p.y < 0 || p.y > H) p.vy *= -1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = DOT;
      ctx.fill();
    }
    homeAnim = requestAnimationFrame(draw);
  }
  draw();
}

function pageHome() {
  removeFab();
  stopHomeAnim();
  app.innerHTML = `<div class="home-hero">
    <div class="home-bg">
      <span class="orb orb1"></span>
      <span class="orb orb2"></span>
      <span class="orb orb3"></span>
      <div class="home-grid"></div>
      <canvas id="homeCanvas"></canvas>
      <span class="geo geo-ring g1"></span>
      <span class="geo geo-ring g2"></span>
      <span class="geo geo-sq g3"></span>
      <span class="geo geo-sq g4"></span>
      <span class="geo geo-tri g5"></span>
    </div>
    <div class="home-content">
      <div class="home-tag">广西 · 2026 高考志愿模拟</div>
      <h1 class="home-title">志愿填报模拟系统</h1>
      <p class="home-sub">2023-2026 真实录取数据 · 位次算法 · 冲稳保六档推荐</p>
      <a href="#/app" class="home-cta">进入系统 →</a>
      <div class="home-notice">
        <b>数据说明</b>
        <span>本站数据由网络公开渠道收集整理，不保证完整与准确，录取概率仅为算法估算。<br>正式填报请以广西招生考试院官方公布为准。</span>
      </div>
    </div>
    <footer class="home-footer">
      <div class="sig-en">LanMay Studio</div>
      <div class="sig-cn">岚芒工作室</div>
      <div class="sig-name">clang</div>
    </footer>
  </div>`;
  startHomeAnim();
}

/* ================= 功能页 ================= */
const TABS = [
  ["filter", "智能选校"], ["colleges", "院校"], ["majors", "专业"],
  ["data", "历年数据"], ["recommend", "冲稳保"],
];
function pageApp() {
  stopHomeAnim();
  ensureFab();
  const usp0 = new URLSearchParams(location.search);
  if (usp0.get("tab") && TABS.some(([k]) => k === usp0.get("tab"))) state.tab = usp0.get("tab");
  app.innerHTML = `<div style="margin:0 0 16px;padding:16px 20px;border-radius:8px;background:var(--accent-soft);border:1px solid var(--line)">
    <div style="font-size:17px;font-weight:600;color:var(--accent)">志愿填报模拟</div>
    <div style="font-size:12.5px;color:var(--muted);margin-top:3px">广西 · 2023-2026 真实录取数据 · 输入分数自动换算位次</div>
  </div>
  <div class="tabs" id="tabs">${TABS.map(([k, n]) => `<button data-tab="${k}" class="${state.tab === k ? "on" : ""}">${n}</button>`).join("")}</div>
  <div id="tabBody"></div>
  <p class="sub" style="margin-top:34px;font-size:12px">数据年份 2023-2025 · 来源：广西招生考试院公开一分一档、投档线与院校公布数据整理 · 仅用于模拟参考，以官方公布为准</p>`;
  document.querySelectorAll("#tabs button").forEach((b) => {
    b.onclick = () => { state.tab = b.dataset.tab; pageApp(); };
  });
  const fn = { filter: tabFilter, colleges: tabColleges, majors: tabMajors, data: tabData,
    recommend: tabRecommend };
  if (!fn[state.tab]) state.tab = "filter";
  fn[state.tab]();
}

/* ================= 分数筛选 ================= */
const SUBS = ["化学", "生物", "政治", "地理"];
const CAREERS = [
  ["老师", "教育"], ["医生", "医学"], ["护士", "护理"], ["程序员", "计算机"],
  ["公务员", "法学"], ["律师", "法学"], ["警察", "公安"], ["金融", "经济"],
  ["会计", "工商管理"], ["工程师", "工程"], ["设计师", "设计"], ["建筑师", "建筑"],
  ["记者", "新闻传播"], ["翻译", "外国语言"], ["药剂师", "药学"], ["机械师", "机械"],
  ["电气", "电气"], ["农艺师", "农学"], ["导游", "旅游"], ["营销", "市场营销"],
  ["人力资源", "工商管理"], ["物流", "物流"], ["电商", "电子商务"], ["幼师", "教育"],
];

function tabFilter() {
  const p = state.profile;
  const f = state.filterForm || {};
  const mode = state.filterMode || "college";
  const ke = f.ke || p.ke || "物理";
  const score = f.score != null ? f.score : (p.score || "");
  const subs = f.subs || p.subs || [];

  let conds = "";
  if (mode === "college") {
    conds = `
      <label>目标省份<select id="f_prov"><option value="">不限</option></select></label>
      <label>院校层次<select id="f_level"><option value="">不限</option><option ${f.level === "985" ? "selected" : ""}>985</option><option ${f.level === "211" ? "selected" : ""}>211</option><option ${f.level === "双一流" ? "selected" : ""}>双一流</option></select></label>
      <label>本专科<select id="f_kind"><option value="">不限</option><option ${f.kind === "本科" ? "selected" : ""}>本科</option><option ${f.kind === "专科" ? "selected" : ""}>专科</option></select></label>
      <label>性质<select id="f_nature"><option value="">不限</option><option ${f.nature === "公办" ? "selected" : ""}>公办</option><option ${f.nature === "民办" ? "selected" : ""}>民办</option><option ${f.nature === "中外合作" ? "selected" : ""}>中外合作</option></select></label>`;
  } else if (mode === "major") {
    conds = `
      <label>学科门类<select id="f_cat"><option value="">不限</option>
        ${["哲学", "经济学", "法学", "教育学", "文学", "历史学", "理学", "工学", "农学", "医学", "管理学", "艺术学"].map((c) => `<option ${f.category === c ? "selected" : ""}>${c}</option>`).join("")}
      </select></label>`;
  } else {
    conds = `<div style="flex:1 0 100%">
      <span style="font-size:12.5px;color:var(--muted);font-weight:500">想干什么工作</span>
      <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px">
        ${CAREERS.map(([name, cls]) => `<span class="chip chip-blue career-chip ${f.career === name ? "on" : ""}" data-career="${name}" data-cls="${cls}">${name}</span>`).join("")}
      </div>
    </div>`;
  }

  $("#tabBody").innerHTML = `<div class="mode-tabs">
      ${[["college", "院校优先"], ["major", "专业优先"], ["career", "职业优先"]].map(([k, n]) => `<button data-mode="${k}" class="${mode === k ? "on" : ""}">${n}</button>`).join("")}
    </div>
    <div class="panel">
    <div class="filterbar">
      <label>科类<select id="f_ke"><option ${ke === "历史" ? "" : "selected"}>物理</option><option ${ke === "历史" ? "selected" : ""}>历史</option></select></label>
      <label>高考分数<input id="f_score" type="number" value="${esc(score)}" placeholder="如 580"></label>
      ${conds}
      <button id="f_go">筛选</button>
    </div>
    <div style="display:flex;gap:14px;flex-wrap:wrap;margin-top:8px;align-items:center">
      <span class="pill">再选科目</span>
      ${SUBS.map((s) => `<label style="flex-direction:row;align-items:center;gap:6px;flex:0 0 auto;cursor:pointer;color:var(--text);font-weight:600;white-space:nowrap;min-width:auto!important;width:auto">
        <input type="checkbox" class="fsub" value="${s}" ${subs.includes(s) ? "checked" : ""}> ${s}</label>`).join("")}
      <label style="flex-direction:row;align-items:center;gap:6px;flex:0 0 auto;cursor:pointer;color:var(--text);font-weight:600;white-space:nowrap;min-width:auto!important;width:auto;margin-left:10px">
        <input type="checkbox" id="f_coop" ${f.excludeCoop ? "checked" : ""}> 排除中外合作</label>
    </div>
  </div><div id="f_out"></div>`;

  $("#tabBody").querySelectorAll("[data-mode]").forEach((b) => b.onclick = () => {
    // 切模式前把当前填的分保存下来，别丢了
    const curScore = +($("#f_score") ? $("#f_score").value : 0) || 0;
    if (curScore) {
      state.filterForm = Object.assign({}, state.filterForm || {}, {
        score: curScore,
        ke: $("#f_ke") ? $("#f_ke").value : undefined,
        subs: [...document.querySelectorAll(".fsub:checked")].map((x) => x.value),
      });
    }
    state.filterMode = b.dataset.mode;
    tabFilter();
  });
  if (mode === "college") {
    api("/provinces").then((list) => {
      const sel = $("#f_prov");
      if (!sel) return;
      const cur = f.province || p.province || "";
      sel.innerHTML = `<option value="">不限</option>` + list.map((x) => `<option ${cur === x ? "selected" : ""}>${esc(x)}</option>`).join("");
    }).catch(() => {});
  }
  if (mode === "career") {
    $("#tabBody").querySelectorAll(".career-chip").forEach((c) => c.onclick = () => {
      state.filterForm = Object.assign({}, state.filterForm || {}, { career: state.filterForm && state.filterForm.career === c.dataset.career ? "" : c.dataset.career });
      $("#tabBody").querySelectorAll(".career-chip").forEach((x) => x.classList.toggle("on", x.dataset.career === (state.filterForm || {}).career));
    });
  }
  $("#f_go").onclick = () => runFilter();
  const usp = new URLSearchParams(location.search);
  if (state.lastResult) {
    renderFilterResult();
  } else if (usp.get("score")) {
    $("#f_score").value = usp.get("score");
    if (usp.get("ke")) $("#f_ke").value = usp.get("ke");
    runFilter();
  } else if (p.score) {
    runFilter();
  }
}async function runFilter(grade) {
  const mode = state.filterMode || "college";
  const f = state.filterForm || {};
  const opts = {
    ke: $("#f_ke").value, score: +$("#f_score").value || 0,
    subs: [...document.querySelectorAll(".fsub:checked")].map((x) => x.value).join(","),
    limit: 800,
  };
  if (mode === "college") {
    opts.province = $("#f_prov") ? $("#f_prov").value : "";
    opts.level = $("#f_level") ? $("#f_level").value : "";
    opts.kind = $("#f_kind") ? $("#f_kind").value : "";
    opts.nature = $("#f_nature") ? $("#f_nature").value : "";
  } else if (mode === "major") {
    opts.category = $("#f_cat") ? $("#f_cat").value : "";
    opts.major_class = $("#f_cls") ? $("#f_cls").value : "";
  } else {
    const career = f.career || "";
    const hit = CAREERS.find((x) => x[0] === career);
    if (hit) opts.major_class = hit[1];
  }
  if (grade) opts.grade = grade;
  state.filterForm = {
    ke: opts.ke, score: opts.score, subs: opts.subs.split(",").filter(Boolean),
    province: opts.province, level: opts.level, kind: opts.kind, nature: opts.nature,
    cls: opts.major_class || "", category: opts.category || "",
    career: (state.filterForm && state.filterForm.career) || "",
    excludeCoop: !!($("#f_coop") && $("#f_coop").checked),
  };
  const out = $("#f_out");
  out.innerHTML = `<div class="empty">筛选中…</div>`;
  try {
    const r = await api("/filter", opts);
    state.lastResult = r;
    state.gradeFilter = grade || null;
    renderFilterResult();
  } catch (e) { out.innerHTML = `<div class="empty">出错：${esc(e.message)}</div>`; }
}

function renderFilterResult() {
  const r = state.lastResult;
  const out = $("#f_out");
  if (!r || !r.total) { out.innerHTML = `<div class="empty">没有符合条件的专业</div>`; return; }
  const c = r.counts;
  const gf = state.gradeFilter;
  const items = r.items;
  out.innerHTML = `<div class="statbar panel">
    <span class="pill">换算位次 <b>${r.rank}</b></span>
    <span class="pill">圈定 ${Math.round(r.rank*0.6)} ~ ${Math.round(r.rank*4.5)} 位</span>
    ${["险", "冲", "稳", "保", "垫", "兜"].map((g) => `<span class="pill grade-pill ${gf === g ? "on" : ""}" data-grade="${g}"><span class="grade g-${g}">${g}</span> ${c[g]}</span>`).join("")}
    <span class="pill">共 <b>${items.length}</b> 条${gf ? "（" + gf + "档）" : ""}</span>
    ${gf ? `<span class="pill grade-pill" data-grade="__clear">显示全部</span>` : ""}
  </div>
  <div class="result-list">
  ${items.map((x, i) => `
  <div class="result-item">
    <div class="grade-block gb-${x["档位"]}">
      <div class="gb-word">${x["档位"]}</div>
      <div class="gb-prob">${x["概率"]}%</div>
    </div>
    <div class="result-body">
      <div class="result-head">
        <span class="result-name" data-college="${esc(x["院校"])}">${esc(x["院校"])}</span>
        <span class="result-major" data-major="${esc(x["专业"])}">${esc(x["专业"])}</span>
        <span class="spacer"></span>
        <span class="head-trend" title="2023→2025 分数走势">${sparkline([x["s23"], x["s24"], x["s25"]], x["s23"] != null && x["s25"] != null && x["s25"] > x["s23"] ? "#c98080" : "#6fae8a")}</span>
        <span class="chip ${x["位次差"] > 0 ? "chip-red" : "chip-green"}">位次差 ${x["位次差"] > 0 ? "+" : ""}${x["位次差"]}</span>
        <span class="chip chip-purple">${adviceOf(x["档位"])}</span>
      </div>
      <div class="year-grid">
        <div class="year-cell"><i>2026 组线</i><b>${x["s26"] != null ? x["s26"] : "—"}</b><span>${x["s26"] != null ? "专业组投档" : "无数据"}</span></div>
        <div class="year-cell"><i>2025 分数</i><b>${x["s25"] != null ? x["s25"] : "—"}</b><span>${x["r25"] != null ? x["r25"] + " 位" : "无数据"}</span></div>
        <div class="year-cell"><i>2024 分数</i><b>${x["s24"] != null ? x["s24"] : "—"}</b><span>${x["r24"] != null ? x["r24"] + " 位" : "无数据"}</span></div>
        <div class="year-cell"><i>2023 分数</i><b>${x["s23"] != null ? x["s23"] : "—"}</b><span>${x["r23"] != null ? x["r23"] + " 位" : "无数据"}</span></div>
      </div>
      <div class="result-meta">
        <span class="chip chip-gray">${esc(x["省份"])} · ${esc(x["层次"])}</span>
        <span class="chip chip-blue">${esc(x["选科"] || "不限")}</span>
        <span class="chip chip-green">计划 ${fmt(x["计划"])}</span>
        <span class="chip chip-amber">学费 ${fmt(x["学费"])}</span>
        <span class="college-tags">${tagify(x["标签"])}</span>
      </div>
    </div>
    <div class="result-side">
      <button class="sm add-btn" data-add="${i}">＋ 志愿</button>
      <div class="side-links">
        <span data-college="${esc(x["院校"])}">院校</span>
        <span data-major="${esc(x["专业"])}">专业</span>
        <a href="${baike(x["院校"])}" target="_blank" rel="noopener">百科</a>
      </div>
    </div>
  </div>`).join("")}
  </div>`;
  out.querySelectorAll("[data-grade]").forEach((b) => b.onclick = () => {
    const g = b.dataset.grade;
    const next = (g === "__clear" || state.gradeFilter === g) ? null : g;
    runFilter(next);
  });
  out.querySelectorAll("[data-add]").forEach((b) => b.onclick = (ev) => addVol(items[+b.dataset.add], ev.currentTarget));
  out.querySelectorAll("[data-college]").forEach((b) => b.onclick = () => showCollege(b.dataset.college));
  out.querySelectorAll("[data-major]").forEach((b) => b.onclick = () => showMajor(b.dataset.major));
}

async function showCollege(name) {
  try {
    const r = await api("/colleges/" + encodeURIComponent(name));
    const i = r.info;
    modal(`<h2 style="margin:0 0 6px">${esc(i["院校名称"])}
      <a href="${baike(i["院校名称"])}" target="_blank" rel="noopener" style="font-size:12.5px;font-weight:400;color:var(--accent);margin-left:10px">百度百科 ↗</a></h2>
      <div>${tagify(i["院校标签"])}</div>
      <div class="cards" style="margin:14px 0;grid-template-columns:repeat(auto-fit,minmax(130px,1fr))">
        <div class="card"><div class="k">省份城市</div><div class="v" style="font-size:15px">${esc(i["所在省"] || "")} ${esc(i["城市"] || "")}</div></div>
        <div class="card"><div class="k">类型</div><div class="v" style="font-size:15px">${esc(i["类型"] || "")}</div></div>
        <div class="card"><div class="k">性质</div><div class="v" style="font-size:15px">${esc(i["公私性质"] || "")}</div></div>
        <div class="card"><div class="k">层次</div><div class="v" style="font-size:15px">${esc(i["本科/专科"] || "")}</div></div>
        <div class="card"><div class="k">排名</div><div class="v" style="font-size:15px">${fmt(i["院校排名"])}</div></div>
      </div>
      <p class="sub">共 ${r.program_total} 个招生专业，展示前 200</p>
      <div class="tbl-wrap"><table><thead><tr><th>专业</th><th>专业组</th><th>选科</th><th>计划</th><th>25分</th><th>25位</th><th>24分</th><th>24位</th><th>23分</th><th>23位</th><th>走势</th></tr></thead><tbody>
      ${r.programs.map((x) => `<tr><td>${esc(x["专业名称"])}</td><td>${esc(x["专业组名称"] || "")}</td>
        <td><span class="tag">${esc(x["选科要求"] || "")}</span></td><td>${fmt(x["计划人数"])}</td>
        <td class="score">${fmt(x["最低分1"])}</td><td class="rank">${fmt(x["最低位次1"])}</td><td class="score">${fmt(x["最低分2"])}</td><td class="rank">${fmt(x["最低位次2"])}</td><td class="score">${fmt(x["最低分3"])}</td><td class="rank">${fmt(x["最低位次3"])}</td><td>${sparkline([x["最低分3"], x["最低分2"], x["最低分1"]])}</td></tr>`).join("")}
      </tbody></table></div>`);
  } catch (e) { toast("读取失败：" + e.message); }
}

async function tabColleges() {
  const body = $("#tabBody");
  body.innerHTML = `<div class="panel"><div class="filterbar">
    <label>院校名<input id="c_name" placeholder="搜索院校"></label>
    <label>省份<select id="c_prov"><option value="">不限</option></select></label>
    <label>层次<select id="c_level"><option value="">不限</option><option>985</option><option>211</option><option>双一流</option></select></label>
    <label>本专科<select id="c_kind"><option value="">不限</option><option>本科</option><option>专科</option></select></label>
    <label>性质<select id="c_nature"><option value="">不限</option><option>公办</option><option>民办</option><option>中外合作</option></select></label>
    <button id="c_cmp" class="ghost">对比已选(${state.compare.length})</button>
  </div></div><div id="c_out"></div>`;
  try {
    if (!state.collegeCache) {
      const parts = [];
      for (let page = 1; page <= 25; page++) {
        const r = await api("/colleges", { page, size: 100 });
        parts.push(...r.items);
        if (parts.length >= r.total || r.items.length === 0) break;
      }
      state.collegeCache = parts;
    }
    const list = state.collegeCache;
    const provs = [...new Set(list.map((x) => x["所在省"]).filter(Boolean))].sort();
    $("#c_prov").innerHTML = `<option value="">不限</option>` + provs.map((x) => `<option>${esc(x)}</option>`).join("");
    const render = () => {
      const name = $("#c_name").value.trim(), prov = $("#c_prov").value, lv = $("#c_level").value,
        kind = $("#c_kind").value, nat = $("#c_nature").value;
      const f = list.filter((x) => (!name || String(x["院校名称"]).includes(name)) &&
        (!prov || x["所在省"] === prov) && (!lv || String(x["院校标签"]).includes(lv)) &&
        (!kind || x["本科/专科"] === kind) && (!nat || x["公私性质"] === nat));
      $("#c_out").innerHTML = `<div class="panel" style="margin:14px 0"><span class="pill">共 <b>${f.length}</b> 所</span></div>
      <div class="tbl-wrap"><table><thead><tr><th>选</th><th>院校</th><th>省份</th><th>城市</th><th>标签</th><th>类型</th><th>性质</th><th>层次</th><th>排名</th></tr></thead><tbody>
      ${f.map((x) => `<tr><td><input type="checkbox" data-cmp="${esc(x["院校名称"])}" ${state.compare.includes(x["院校名称"]) ? "checked" : ""}></td>
        <td><b style="cursor:pointer;color:var(--accent)" data-college="${esc(x["院校名称"])}">${esc(x["院校名称"])}</b></td>
        <td>${esc(x["所在省"])}</td><td>${esc(x["城市"])}</td><td>${tagify(x["院校标签"])}</td>
        <td>${esc(x["类型"])}</td><td>${esc(x["公私性质"])}</td><td>${esc(x["本科/专科"])}</td><td>${fmt(x["院校排名"])}</td></tr>`).join("")}</tbody></table></div>`;
      $("#c_out").querySelectorAll("[data-college]").forEach((b) => b.onclick = () => showCollege(b.dataset.college));
      $("#c_out").querySelectorAll("[data-cmp]").forEach((b) => b.onchange = () => {
        const n = b.dataset.cmp;
        if (b.checked) { if (state.compare.length >= 4) { b.checked = false; return toast("最多选 4 所"); } if (!state.compare.includes(n)) state.compare.push(n); }
        else state.compare = state.compare.filter((x) => x !== n);
        state.tab = "compare"; pageApp();
      });
    };
    ["c_name", "c_prov", "c_level", "c_kind", "c_nature"].forEach((id) => { $(("#" + id)).oninput = render; });
    $("#c_cmp").onclick = () => { state.tab = "compare"; pageApp(); };
    render();
  } catch (e) { body.innerHTML = `<div class="empty">出错：${esc(e.message)}</div>`; }
}

/* ================= 专业 ================= */
async function tabMajors() {
  const body = $("#tabBody");
  body.innerHTML = `<div class="panel"><div class="filterbar">
    <label>专业名<input id="m_name" placeholder="搜索专业"></label>
    <label>专业类<input id="m_cls" placeholder="如 计算机类"></label>
  </div></div><div id="m_out"></div>`;
  try {
    if (!state.majorCache) {
      const parts = [];
      for (let page = 1; page <= 20; page++) {
        const r = await api("/majors", { page, size: 100 });
        parts.push(...r.items);
        if (parts.length >= r.total || r.items.length === 0) break;
      }
      state.majorCache = parts;
    }
    const list = state.majorCache;
    const render = () => {
      const name = $("#m_name").value.trim(), cls = $("#m_cls").value.trim();
      const f = list.filter((x) => (!name || String(x["专业名称"]).includes(name)) && (!cls || String(x["专业类"]).includes(cls)));
      $("#m_out").innerHTML = `<div class="panel" style="margin:14px 0"><span class="pill">共 <b>${f.length}</b> 个专业</span></div>
      <div class="tbl-wrap"><table><thead><tr><th>专业</th><th>门类</th><th>专业类</th><th>软科评级</th><th>学科评估</th><th>专业水平</th></tr></thead><tbody>
      ${f.map((x) => `<tr><td><b style="cursor:pointer;color:var(--accent)" data-major="${esc(x["专业名称"])}">${esc(x["专业名称"])}</b></td><td>${esc(fmt(x["门类"]))}</td><td>${esc(fmt(x["专业类"]))}</td>
        <td>${x["软科评级"] ? `<span class="tag gold">${esc(x["软科评级"])}</span>` : "-"}</td>
        <td>${esc(fmt(x["学科评估"]))}</td><td>${esc(fmt(x["专业水平"]))}</td></tr>`).join("")}</tbody></table></div>`;
      $("#m_out").querySelectorAll("[data-major]").forEach((b) => b.onclick = () => showMajor(b.dataset.major));
    };
    $("#m_name").oninput = render; $("#m_cls").oninput = render;
    render();
  } catch (e) { body.innerHTML = `<div class="empty">出错：${esc(e.message)}</div>`; }
}

async function showMajor(name) {
  try {
    const r = await api("/major_detail", { name });
    const i = r.info || {};
    modal(`<h2 style="margin:0 0 6px">${esc(name)}
      <a href="${baike(name)}" target="_blank" rel="noopener" style="font-size:12.5px;font-weight:400;color:var(--accent);margin-left:10px">百度百科 ↗</a></h2>
      <div class="cards" style="margin:12px 0;grid-template-columns:repeat(auto-fit,minmax(120px,1fr))">
        <div class="card"><div class="k">门类</div><div class="v" style="font-size:14px">${esc(fmt(i["门类"]))}</div></div>
        <div class="card"><div class="k">专业类</div><div class="v" style="font-size:14px">${esc(fmt(i["专业类"]))}</div></div>
        <div class="card"><div class="k">软科评级</div><div class="v" style="font-size:14px">${esc(fmt(i["软科评级"]))}</div></div>
        <div class="card"><div class="k">学科评估</div><div class="v" style="font-size:14px">${esc(fmt(i["学科评估"]))}</div></div>
      </div>
      <p class="sub">在广西招这个专业的院校共 <b>${r.school_count}</b> 所，按 2025 位次排前 60</p>
      <div class="tbl-wrap"><table><thead><tr><th>院校</th><th>省份</th><th>25分</th><th>25位</th><th>24分</th><th>24位</th><th>23分</th><th>23位</th><th>走势</th></tr></thead><tbody>
      ${r.schools.map((x) => `<tr><td><b>${esc(x["院校名称"])}</b></td><td>${esc(x["所在省"])}</td>
        <td class="score">${fmt(x["最低分1"])}</td><td class="rank">${fmt(x["最低位次1"])}</td><td class="score">${fmt(x["最低分2"])}</td><td class="rank">${fmt(x["最低位次2"])}</td>
        <td class="score">${fmt(x["最低分3"])}</td><td class="rank">${fmt(x["最低位次3"])}</td><td>${sparkline([x["最低分3"], x["最低分2"], x["最低分1"]])}</td></tr>`).join("")}
      </tbody></table></div>`);
  } catch (e) { toast("读取失败：" + e.message); }
}

/* ================= 历年数据 ================= */
function tabData() {
  $("#tabBody").innerHTML = `<div class="panel"><div class="filterbar">
    <label>年份<select id="k_year">${[2026, 2025, 2024, 2023, 2022].map((y) => `<option>${y}</option>`).join("")}</select></label>
    <label>科类<select id="k_ke"><option>物理类</option><option>历史类</option><option>理科</option><option>文科</option></select></label>
    <label>分数<input id="k_score" type="number" placeholder="如 600"></label>
    <button id="k_go">查一分一段</button>
  </div>
  <div class="filterbar" style="margin-top:12px">
    <label>院校名（看历年趋势）<input id="t_name" placeholder="如 广西大学"></label>
    <button id="t_go" class="ghost">查院校趋势</button>
  </div></div><div id="k_out"></div><div id="t_out"></div>`;
  $("#k_go").onclick = async () => {
    const out = $("#k_out");
    out.innerHTML = `<div class="empty">查询中…</div>`;
    try {
      const r = await api("/rank", { year: $("#k_year").value, ke: $("#k_ke").value, score: $("#k_score").value });
      out.innerHTML = `<div class="tbl-wrap" style="margin:14px 0"><table><thead><tr>
        <th>年份</th><th>科类</th><th>批次</th><th>控制线</th><th>分数</th><th>本段人数</th><th>累计人数</th><th>排名区间</th></tr></thead><tbody>
        ${r.items.map((x) => `<tr><td>${esc(x["源年份"])}</td><td>${esc(x["科类"])}</td><td>${esc(x["批次"])}</td><td>${esc(x["控制线(分)"])}</td>
          <td><b>${esc(x["分数(分)"])}</b></td><td>${esc(x["本段人数(人)"])}</td><td>${esc(x["累计人数(人)"])}</td><td>${esc(x["排名区间"])}</td></tr>`).join("")}
        </tbody></table></div>`;
    } catch (e) { out.innerHTML = `<div class="empty">出错：${esc(e.message)}</div>`; }
  };
  $("#t_go").onclick = async () => {
    const name = $("#t_name").value.trim();
    if (!name) return toast("填个院校名");
    const out = $("#t_out");
    out.innerHTML = `<div class="empty">查询中…</div>`;
    try {
      const r = await api("/college_trend", { name });
      if (!r.rows.length) { out.innerHTML = `<div class="empty">没找到这所院校的专业数据</div>`; return; }
      out.innerHTML = `<div class="tbl-wrap" style="margin:14px 0"><table><thead><tr>
        <th>专业</th><th>2025 分/位次</th><th>2024 分/位次</th><th>2023 分/位次</th></tr></thead><tbody>
        ${r.rows.map((x) => `<tr><td>${esc(x["专业名称"])}</td><td>${fmt(x["s25"])} / ${fmt(x["r25"])}</td>
          <td>${fmt(x["s24"])} / ${fmt(x["r24"])}</td><td>${fmt(x["s23"])} / ${fmt(x["r23"])}</td></tr>`).join("")}
        </tbody></table></div>`;
    } catch (e) { out.innerHTML = `<div class="empty">出错：${esc(e.message)}</div>`; }
  };
}

/* ================= 冲稳保 ================= */
function tabRecommend() {
  const p = state.profile;
  $("#tabBody").innerHTML = `<div class="panel"><div class="filterbar">
    <label>分数<input id="r_score" type="number" value="${esc(p.score || "")}" placeholder="如 580"></label>
    <label>科类<select id="r_ke"><option ${p.ke === "历史" ? "" : "selected"}>物理</option><option ${p.ke === "历史" ? "selected" : ""}>历史</option></select></label>
    <label>省份<select id="r_prov"><option value="">不限</option></select></label>
    <button id="r_go">生成冲稳保</button>
    <button id="r_build" class="ghost">一键生成志愿表</button>
  </div></div><div id="r_out"></div>`;
  api("/provinces").then((list) => {
    const sel = $("#r_prov");
    if (!sel) return;
    sel.innerHTML = `<option value="">不限</option>` + list.map((x) => `<option ${p.province === x ? "selected" : ""}>${esc(x)}</option>`).join("");
  }).catch(() => {});
  $("#r_build").onclick = async () => {
    const score = +$("#r_score").value;
    if (!score) return toast("先填分数");
    try {
      const s2r = await api("/score2rank", { ke: $("#r_ke").value + "类", score });
      const r = await api("/filter", {
        ke: $("#r_ke").value, rank: s2r.rank, subs: (state.profile.subs || []).join(","),
        province: $("#r_prov").value, limit: 600,
      });
      const byGrade = {};
      r.items.forEach((x) => { (byGrade[x["档位"]] = byGrade[x["档位"]] || []).push(x); });
      const picked = [];
      for (const [g, n] of [["冲", 3], ["稳", 4], ["保", 4], ["垫", 2], ["兜", 2]]) {
        (byGrade[g] || []).slice(0, n).forEach((x) => picked.push(x));
      }
      if (!picked.length) return toast("没生成出来，换个分数试试");
      state.volunteer = picked;
      saveVol();
      state.tab = "volunteer"; pageApp();
      toast("已生成 " + picked.length + " 条志愿");
    } catch (e) { toast("出错：" + e.message); }
  };
  $("#r_go").onclick = async () => {
    const score = +$("#r_score").value;
    if (!score) return toast("先填分数");
    const out = $("#r_out");
    out.innerHTML = `<div class="empty">生成中…</div>`;
    try {
      const s2r = await api("/score2rank", { ke: $("#r_ke").value + "类", score });
      const rec = await api("/recommend", {
        ke: $("#r_ke").value, rank: s2r.rank, subs: (state.profile.subs || []).join(","),
        province: $("#r_prov").value, level: state.profile.level, limit: 20,
      });
      const order = ["险", "冲", "稳", "保", "垫", "兜"];
      out.innerHTML = `<div class="panel" style="margin:14px 0"><span class="pill">${score} 分 → 位次 <b>${s2r.rank}</b></span></div>` +
        order.map((g) => {
          const b = rec[g];
          if (!b || !b.top.length) return "";
          return `<h2><span class="grade g-${g}">${g}</span> 档 <span style="color:var(--muted);font-size:13px;font-weight:400">共 ${b.count} 个</span></h2>
          <div class="tbl-wrap"><table><thead><tr><th>院校</th><th>专业</th><th>选科</th><th>25分</th><th>25位</th><th>24分</th><th>24位</th><th>23分</th><th>23位</th><th>操作</th></tr></thead><tbody>
          ${b.top.map((x) => `<tr><td><b>${esc(x["院校"])}</b></td><td>${esc(x["专业"])}</td>
            <td><span class="tag">${esc(x["选科"] || "")}</span></td>
            <td class="score">${fmt(x["s25"])}</td><td class="rank">${fmt(x["r25"])}</td><td class="score">${fmt(x["s24"])}</td><td class="rank">${fmt(x["r24"])}</td><td class="score">${fmt(x["s23"])}</td><td class="rank">${fmt(x["r23"])}</td>
            <td><button class="sm ghost" data-addrec='${JSON.stringify(x).replace(/'/g, "&#39;")}'>+志愿</button></td></tr>`).join("")}
          </tbody></table></div>`;
        }).join("");
      out.querySelectorAll("[data-addrec]").forEach((b) => b.onclick = (ev) => addVol(JSON.parse(b.dataset.addrec), ev.currentTarget));
    } catch (e) { out.innerHTML = `<div class="empty">出错：${esc(e.message)}</div>`; }
  };
}

/* ================= 志愿表 + 风险检测 ================= */
function tabVolunteer() {
  const v = state.volunteer;
  const body = $("#tabBody");
  const planBar = `<div class="panel" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px">
    <span class="pill">方案</span>
    <select id="v_plan" style="width:auto;min-width:150px">${state.plans.map((p, i) => `<option value="${i}" ${i === state.planIdx ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select>
    <button class="sm ghost" id="v_new">新建</button>
    <button class="sm ghost" id="v_dup">复制当前</button>
    <button class="sm ghost" id="v_delplan">删除方案</button>
  </div>`;
  const bindPlan = () => {
    $("#v_plan").onchange = (e) => { state.planIdx = +e.target.value; state.volunteer = state.plans[state.planIdx].items.slice(); tabVolunteer(); };
    $("#v_new").onclick = () => { state.plans.push({ name: "方案" + (state.plans.length + 1), items: [] }); state.planIdx = state.plans.length - 1; state.volunteer = []; saveVol(); tabVolunteer(); };
    $("#v_dup").onclick = () => { state.plans.push({ name: state.plans[state.planIdx].name + " 副本", items: state.volunteer.slice() }); state.planIdx = state.plans.length - 1; saveVol(); tabVolunteer(); };
    $("#v_delplan").onclick = () => { if (state.plans.length <= 1) return toast("至少留一个方案"); state.plans.splice(state.planIdx, 1); state.planIdx = 0; state.volunteer = state.plans[0].items.slice(); saveVol(); tabVolunteer(); };
  };
  if (!v.length) {
    body.innerHTML = planBar + `<div class="panel"><div class="empty">这个方案还是空的<br>去「分数筛选」或「冲稳保」里点「+志愿」加进来</div></div>`;
    bindPlan();
    return;
  }
  const counts = { 险: 0, 冲: 0, 稳: 0, 保: 0, 垫: 0, 兜: 0 };
  v.forEach((x) => { if (counts[x["档位"]] !== undefined) counts[x["档位"]]++; });
  body.innerHTML = planBar + `<div class="panel" style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:14px">
      ${["险", "冲", "稳", "保", "垫", "兜"].map((g) => `<span class="pill"><span class="grade g-${g}">${g}</span> ${counts[g]}</span>`).join("")}
      <span class="pill">已填 <b>${v.length}</b> / ${VOL_LIMIT} 组</span>
      <button class="ghost sm" id="v_risk">风险检测</button>
      <button class="ghost sm" id="v_csv">导出 CSV</button>
      <button class="ghost sm" id="v_clear">清空</button>
    </div>
    <div class="tbl-wrap"><table><thead><tr><th>#</th><th>档</th><th>院校</th><th>专业</th><th>选科</th><th>25分</th><th>25位</th><th>24分</th><th>24位</th><th>23分</th><th>23位</th><th>操作</th></tr></thead><tbody>
    ${v.map((x, i) => `<tr><td>${i + 1}</td><td><span class="grade-badge gb-${x["档位"] || "兜"}">${x["档位"] || "-"}</span></td>
      <td><b>${esc(x["院校"])}</b></td><td>${esc(x["专业"])}</td><td><span class="tag">${esc(x["选科"] || "")}</span></td>
      <td class="score">${fmt(x["s25"])}</td><td class="rank">${fmt(x["r25"])}</td><td class="score">${fmt(x["s24"])}</td><td class="rank">${fmt(x["r24"])}</td><td class="score">${fmt(x["s23"])}</td><td class="rank">${fmt(x["r23"])}</td>
      <td><button class="sm ghost" data-up="${i}">↑</button><button class="sm ghost" data-down="${i}">↓</button><button class="sm ghost" data-del="${i}">删</button></td></tr>`).join("")}
    </tbody></table></div><div id="risk_out"></div>`;
  bindPlan();
  body.querySelectorAll("[data-del]").forEach((b) => b.onclick = () => { state.volunteer.splice(+b.dataset.del, 1); saveVol(); tabVolunteer(); });
  body.querySelectorAll("[data-up]").forEach((b) => b.onclick = () => {
    const i = +b.dataset.up; if (i === 0) return;
    [state.volunteer[i - 1], state.volunteer[i]] = [state.volunteer[i], state.volunteer[i - 1]];
    saveVol(); tabVolunteer();
  });
  body.querySelectorAll("[data-down]").forEach((b) => b.onclick = () => {
    const i = +b.dataset.down; if (i === state.volunteer.length - 1) return;
    [state.volunteer[i + 1], state.volunteer[i]] = [state.volunteer[i], state.volunteer[i + 1]];
    saveVol(); tabVolunteer();
  });
  $("#v_clear").onclick = () => { if (confirm("清空志愿表？")) { state.volunteer = []; saveVol(); tabVolunteer(); } };
  $("#v_csv").onclick = () => {
    const rows = [["序号", "档位", "院校", "专业", "选科", "2025分", "2025位次", "2024分", "2024位次", "2023分", "2023位次"],
    ...v.map((x, i) => [i + 1, x["档位"] || "", x["院校"], x["专业"], x["选科"] || "", fmt(x["s25"]), fmt(x["r25"]), fmt(x["s24"]), fmt(x["r24"]), fmt(x["s23"]), fmt(x["r23"])])];
    const csv = "\ufeff" + rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = "志愿表.csv"; a.click();
  };
  $("#v_risk").onclick = () => {
    const total = v.length;
    const nu = counts["险"] + counts["冲"], jiu = counts["保"] + counts["垫"] + counts["兜"];
    const issues = [];
    if (!counts["险"] && !counts["冲"]) issues.push("没有冲的志愿，略保守");
    if (nu / total > 0.5) issues.push("冲险比例偏高，容易滑档");
    if (!jiu) issues.push("缺保底志愿，有落榜风险");
    if (counts["兜"] === 0 && counts["垫"] === 0) issues.push("没有兜底，最后一道防线是空的");
    const subs = state.profile.subs || [];
    const bad = v.filter((x) => {
      const need = String(x["选科"] || "").split(",").filter((s) => ["化学", "生物", "政治", "地理"].includes(s));
      return need.some((n) => !subs.includes(n));
    });
    if (bad.length) issues.push(`${bad.length} 条志愿选科不符合你的选科`);
    $("#risk_out").innerHTML = `<div class="panel" style="margin-top:16px">
      <h2 style="margin:0 0 10px">风险检测</h2>
      ${issues.length ? `<ul style="margin:0;padding-left:20px">${issues.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`
        : `<p class="sub">没发现明显问题，冲稳保还算均衡</p>`}
      <p class="sub" style="margin-top:10px;font-size:12px">比例：冲险 ${(nu / total * 100).toFixed(0)}% · 保垫兜 ${(jiu / total * 100).toFixed(0)}%</p>
    </div>`;
  };
}

/* ================= 对比 ================= */
async function tabCompare() {
  const body = $("#tabBody");
  if (!state.compare.length) {
    body.innerHTML = `<div class="panel"><div class="empty">还没选院校<br>去「院校」里勾选，最多 4 所</div></div>`;
    return;
  }
  body.innerHTML = `<div class="panel"><div class="empty">加载中…</div></div>`;
  try {
    const infos = await Promise.all(state.compare.map((n) => api("/colleges/" + encodeURIComponent(n))));
    const keys = [["所在省", "省份"], ["城市", "城市"], ["类型", "类型"], ["公私性质", "性质"], ["本科/专科", "层次"], ["院校排名", "排名"]];
    body.innerHTML = `<div class="tbl-wrap"><table><thead><tr><th>项目</th>
      ${infos.map((r) => `<th>${esc(r.info["院校名称"])}</th>`).join("")}</tr></thead><tbody>
      <tr><td>标签</td>${infos.map((r) => `<td>${tagify(r.info["院校标签"])}</td>`).join("")}</tr>
      ${keys.map(([k, label]) => `<tr><td>${label}</td>${infos.map((r) => `<td>${esc(fmt(r.info[k]))}</td>`).join("")}</tr>`).join("")}
      <tr><td>有数据专业数</td>${infos.map((r) => `<td>${r.program_total}</td>`).join("")}</tr>
    </tbody></table></div>
    <div class="panel" style="margin-top:14px"><button class="ghost sm" id="cmp_clear">清空对比</button></div>`;
    $("#cmp_clear").onclick = () => { state.compare = []; tabCompare(); };
  } catch (e) { body.innerHTML = `<div class="empty">出错：${esc(e.message)}</div>`; }
}

/* ================= 路由 ================= */
const PAGES = { home: pageHome, app: pageApp };
function router() {
  const name = (location.hash || "#/home").replace("#/", "") || "home";
  document.querySelectorAll("#nav a").forEach((a) => a.classList.toggle("active", a.dataset.page === name));
  try { (PAGES[name] || pageHome)(); } catch (e) { app.innerHTML = `<div class="empty">页面出错：${esc(e.message)}</div>`; }
}
window.addEventListener("hashchange", router);
applyTheme();
router();
