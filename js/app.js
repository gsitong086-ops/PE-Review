/* 光电子技术 · 开卷复习系统 前端逻辑（纯本地，无外部服务） */
(function () {
  "use strict";

  var CHAPTERS = [window.KB_CH1, window.KB_CH2, window.KB_CH3, window.KB_CH4, window.KB_CH5, window.KB_CH7].filter(Boolean);
  var FORMULAS = window.KB_FORMULAS || [];
  var TEACHERS = window.KB_TEACHERS || [];
  var GLOSSARY = window.KB_GLOSSARY || [];
  var SOURCES = window.KB_SOURCES || [];
  var TRANSCRIPT = window.KB_TRANSCRIPT || { meta: {}, segments: [] };
  var TEXTBOOK = window.KB_TEXTBOOK || [];
  var TB_NAV = window.KB_TB_NAV || {};
  var QUIZ = window.KB_QUIZ || [];
  var EXPERIMENTS = window.KB_EXPERIMENTS || [];
  var SYLLABUS = window.KB_SYLLABUS || {};
  var ENRICH = window.KB_ENRICH || {};

  var POINTS = [];
  CHAPTERS.forEach(function (ch) {
    (ch.sections || []).forEach(function (sec) {
      (sec.points || []).forEach(function (p) {
        var merged = Object.assign({}, p, ENRICH[p.id] || {});
        POINTS.push(Object.assign({}, merged, { chapterId: ch.id, chapterNo: ch.no, chapterTitle: ch.title, sectionId: sec.id, sectionTitle: sec.title }));
      });
    });
  });
  function pointById(id) { return POINTS.find(function (p) { return p.id === id; }); }
  function quizById(id) { return QUIZ.find(function (q) { return q.id === id; }); }
  function chapterOf(cid) { var c = CHAPTERS.find(function (x) { return x.id === cid; }); return c ? c.title : "其他"; }
  function expById(id) { return EXPERIMENTS.find(function (e) { return e.id === id; }); }

  // 知识点 → 相关练习题：优先显式 qrefs，否则按同章 + 题干/知识点关键词匹配
  function quizzesForPoint(p) {
    var out = [];
    (p.qrefs || []).forEach(function (id) { var q = quizById(id); if (q && out.indexOf(q) < 0) out.push(q); });
    var hay = p.title + " " + (p.definition || "") + " " + (p.bullets || []).join(" ");
    QUIZ.forEach(function (q) {
      if (out.indexOf(q) >= 0) return;
      if (q.chapter !== p.chapterId) return;
      if (q.topic && hay.indexOf(q.topic) >= 0) out.push(q);
    });
    return out.slice(0, 6);
  }
  var pendingOpenQuiz = null;
  function openQuiz(id) { pendingOpenQuiz = id; nav("quiz"); }
  function openExp(id) { var e = expById(id); if (!e) return; nav("experiments"); setTimeout(function () { var n = document.getElementById("exp-" + id); if (n) { n.scrollIntoView({ behavior: "smooth", block: "center" }); n.style.outline = "2px solid var(--accent)"; setTimeout(function () { n.style.outline = ""; }, 1600); } }, 30); }

  // ---------- 本地持久化 ----------
  var LS_KEY = "pe_review_v1";
  var state = { favs: [], mastered: [], notes: {}, mistakes: [], recent: [], theme: "light", quizFavs: [], quizRecords: {} };
  try { var saved = JSON.parse(localStorage.getItem(LS_KEY) || "null"); if (saved) state = Object.assign(state, saved); } catch (e) {}
  function save() { localStorage.setItem(LS_KEY, JSON.stringify(state)); }
  save();

  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function stripAns(t) { return String(t == null ? "" : t).replace(/^参考答案[（(][^）)]*[)）]\s*：?/, "").replace(/^参考答案\s*：?/, ""); }
  function escapeReg(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
  function richText(text) {
    // 支持 $...$ 行内公式：分段渲染，公式段交 KaTeX，普通文本段做转义/关键词高亮
    var parts = String(text == null ? "" : text).split(/\$([^$]+)\$/g);
    var html = "";
    for (var i = 0; i < parts.length; i++) {
      if (i % 2 === 1) {
        html += '<span class="math math-inline" data-latex="' + esc(parts[i]) + '"></span>';
      } else {
        html += highlight(parts[i], null);
      }
    }
    return html;
  }
  function highlight(text, kw) {
    var t = esc(text);
    if (!kw) return t;
    kw.split(/\s+/).filter(Boolean).forEach(function (k) { t = t.replace(new RegExp("(" + escapeReg(esc(k)) + ")", "gi"), "<mark>$1</mark>"); });
    return t;
  }

  // KaTeX 渲染
  function renderMath(scope) {
    var els = (scope || document).querySelectorAll(".math");
    Array.prototype.forEach.call(els, function (el) {
      if (el.dataset.mathDone === "1") return;
      var tex = el.getAttribute("data-latex") || "";
      if (window.katex && tex) {
        try { katex.render(tex, el, { displayMode: el.classList.contains("math-display"), throwOnError: false, output: "html", trust: false }); el.dataset.mathDone = "1"; return; } catch (e) {}
      }
      el.dataset.mathDone = "1";
    });
  }

  // 灯箱
  function ensureLightbox() {
    var lb = document.getElementById("lightbox");
    if (lb) return lb;
    lb = document.createElement("div"); lb.id = "lightbox";
    lb.innerHTML = '<button class="lb-close" aria-label="关闭">×</button><img alt=""><div class="lb-cap"></div>';
    document.body.appendChild(lb);
    lb.querySelector(".lb-close").onclick = function () { lb.classList.remove("open"); };
    lb.onclick = function (e) { if (e.target === lb) lb.classList.remove("open"); };
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") lb.classList.remove("open"); });
    return lb;
  }
  function bindLightbox(scope) {
    var lb = ensureLightbox();
    (scope || document).querySelectorAll("img[data-cap]").forEach(function (img) {
      img.onclick = function () { lb.querySelector("img").src = img.src; lb.querySelector(".lb-cap").textContent = img.dataset.cap || ""; lb.classList.add("open"); };
    });
  }

  var SRC_LABEL = { "大纲": "课程大纲", "课件": "老师课件", "教材": "教材", "录音": "课堂录音", "整理": "笔记归纳", "note": "说明", "实验报告": "实验报告" };
  function fmtSources(srcs) {
    if (!srcs || !srcs.length) return "";
    var parts = srcs.map(function (s) {
      var lbl = SRC_LABEL[s.type] || s.type || "其他";
      return '<span class="src-tag src-' + esc(s.type || "其他") + '">' + esc(lbl) + "</span> " + esc(s.file || "");
    }).join("；");
    return '<div class="src">依据：' + parts + "</div>";
  }
  function addRecent(id) { state.recent = [id].concat(state.recent.filter(function (x) { return x !== id; })).slice(0, 8); save(); }

  function applyTheme() {
    document.documentElement.setAttribute("data-theme", state.theme);
    var lbl = state.theme === "dark" ? "☀️ 浅色" : "🌙 深色";
    var t1 = document.getElementById("themeToggle"), t2 = document.getElementById("themeToggleTop");
    if (t1) t1.textContent = lbl; if (t2) t2.textContent = lbl;
  }
  function toggleTheme() { state.theme = state.theme === "dark" ? "light" : "dark"; save(); applyTheme(); }

  var current = "home";
  var content = document.getElementById("content");
  function nav(view) { current = view; document.querySelectorAll(".nav-item").forEach(function (b) { b.classList.toggle("active", b.dataset.view === view); }); document.getElementById("sidebar").classList.remove("open"); render(); }

  // ---------- 首页 ----------
  function renderHome() {
    var mastered = state.mastered.length, favs = state.favs.length;
    var recent = state.recent.map(pointById).filter(Boolean);
    var hot = GLOSSARY.slice(0, 8).map(function (g) { return '<span class="chip" data-g="' + esc(g.term) + '">' + esc(g.term) + "</span>"; }).join("");
    content.innerHTML =
      '<h1>' + esc(KB_META.name) + " · 复习总览</h1>" +
      '<div class="grid stat-grid">' +
        '<div class="card stat"><div class="num">' + CHAPTERS.length + '</div><div class="lbl">讲授章节</div></div>' +
        '<div class="card stat"><div class="num">' + POINTS.length + '</div><div class="lbl">已整理知识点</div></div>' +
        '<div class="card stat"><div class="num">' + FORMULAS.length + '</div><div class="lbl">收录公式</div></div>' +
        '<div class="card stat"><div class="num">' + QUIZ.length + '</div><div class="lbl">练习题</div></div>' +
        '<div class="card stat"><div class="num">' + TEACHERS.length + '</div><div class="lbl">老师重点条目</div></div>' +
        '<div class="card stat"><div class="num">' + mastered + '/' + POINTS.length + '</div><div class="lbl">已掌握</div></div>' +
      "</div>" +
      '<div class="grid" style="grid-template-columns:1fr 1fr;margin-top:14px;">' +
        '<div class="card"><h3>考试规则（开卷·仅带课本）</h3><ul>' + KB_META.exam.allowed.map(function (x) { return "<li>可带：" + esc(x) + "</li>"; }).join("") + KB_META.exam.forbidden.map(function (x) { return "<li>不可带：" + esc(x) + "</li>"; }).join("") + "</ul>" +
          '<div class="src">题型：' + esc(KB_META.exam.questionTypes.join("、")) + "</div>" +
          '<div class="src-note">' + esc(KB_META.scopeNote) + "</div></div>" +
        '<div class="card"><h3>高频概念快捷入口</h3><div>' + hot + "</div><h3 style='margin-top:14px;'>最近查看</h3>" +
          (recent.length ? recent.map(function (p) { return '<div class="result" data-point="' + p.id + '"><div class="point-title">' + esc(p.title) + '</div><div class="src">' + esc(p.chapterTitle) + " · " + esc(p.sectionTitle) + "</div></div>"; }).join("") : '<div class="empty">暂无最近查看。</div>') + "</div>" +
      "</div>" +
      '<div class="card" style="margin-top:14px;"><h3>复习建议</h3><ul>' + KB_META.exam.advice.map(function (a) { return "<li>" + esc(a) + "</li>"; }).join("") + "</ul></div>";
    content.querySelectorAll("[data-point]").forEach(function (n) { n.onclick = function () { openPoint(n.dataset.point); }; });
    content.querySelectorAll("[data-g]").forEach(function (n) { n.onclick = function () { doSearch(n.dataset.g); }; });
  }

  // ---------- 知识库 ----------
  function renderFigures(figs) {
    if (!figs || !figs.length) return "";
    return '<div class="fig-grid">' + figs.map(function (f) {
      return '<figure class="fig-card"><div class="fig-img-wrap"><img src="' + esc(f.src) + '" alt="' + esc(f.title) + '" data-cap="' + esc(f.title) + '"></div>' +
        '<figcaption><div class="fig-title">' + esc(f.title) + '</div><div class="fig-caption">' + richText(f.caption || "") + '</div><div class="fig-src">来源：' + esc(f.source || "") + "</div></figcaption></figure>";
    }).join("") + "</div>";
  }
  function pointHtml(p, kw) {
    var fav = state.favs.includes(p.id), mas = state.mastered.includes(p.id);
    var h = '<div class="point" id="pt-' + p.id + '"><div class="point-head"><div><span class="point-title">' + highlight(p.title, kw) + "</span> <span class='badge'>" + esc(p.level || "") + "</span></div><div class='src'>" + esc(p.chapterTitle) + " · " + esc(p.sectionTitle) + "</div></div><div class='point-body'>";
    if (p.definition) h += '<div class="def"><span class="sub-label">基本概念：</span>' + richText(p.definition) + "</div>";
    if (p.principle) h += '<div class="def"><span class="sub-label">物理机制：</span>' + richText(p.principle) + "</div>";
    if (p.bullets && p.bullets.length) h += '<div class="block-label">核心原理</div><ul>' + p.bullets.map(function (b) { return "<li>" + richText(b) + "</li>"; }).join("") + "</ul>";
    if (p.process && p.process.length) h += '<div class="block-label">工作 / 推导过程</div><ol>' + p.process.map(function (b) { return "<li>" + richText(b) + "</li>"; }).join("") + "</ol>";
    if (p.features && p.features.length) h += '<div class="block-label">特点与对比</div><ul>' + p.features.map(function (b) { return "<li>" + richText(b) + "</li>"; }).join("") + "</ul>";
    if (p.examFocus && p.examFocus.length) h += '<div class="block-label">考试重点</div><ul>' + p.examFocus.map(function (b) { return "<li>" + richText(b) + "</li>"; }).join("") + "</ul>";
    if (p.example) h += '<div class="example-card"><div class="block-label">典型例题：' + esc(String(p.example.title).replace(/^典型例题[:：]/, "")) + '</div><ol>' + (p.example.steps || []).map(function (s) { return "<li>" + richText(s) + "</li>"; }).join("") + "</ol></div>";
    var relQ = quizzesForPoint(p);
    if (relQ.length) h += '<div class="block-label">相关练习题（' + relQ.length + '）</div><div class="rel-chips">' + relQ.map(function (q) { return '<button class="rel-chip" data-qref="' + esc(q.id) + '">' + esc(q.topic || q.id) + " · " + esc(q.type) + "</button>"; }).join("") + "</div>";
    var relF = (p.formulaRefs || []).map(function (fid) { return FORMULAS.find(function (f) { return f.id === fid; }); }).filter(Boolean);
    if (relF.length) h += '<div class="block-label">关联公式</div><div class="rel-chips">' + relF.map(function (f) { return '<button class="rel-chip" data-fref="' + esc(f.id) + '">' + esc(f.name) + "</button>"; }).join("") + "</div>";
    if (p.relations && p.relations.length) h += "<div class='src'>关联：" + p.relations.map(esc).join("；") + "</div>";
    if (p.pitfalls && p.pitfalls.length) h += '<div class="pitfall">⚠️ 易错：' + p.pitfalls.map(richText).join("；") + "</div>";
    h += fmtSources(p.sources);
    h += '<div class="actions"><button class="btn-ghost" data-act="fav" data-id="' + p.id + '">' + (fav ? "⭐ 已收藏" : "☆ 收藏") + "</button>" +
      '<button class="btn-ghost" data-act="master" data-id="' + p.id + '">' + (mas ? "✅ 已掌握" : "标记掌握") + "</button>" +
      '<button class="btn-ghost" data-act="note" data-id="' + p.id + '">📝 笔记</button></div>';
    var note = state.notes[p.id]; if (note) h += '<div class="def" style="margin-top:8px;">📒 个人笔记：' + esc(note) + "</div>";
    h += "</div></div>";
    return h;
  }
  var kbChapter = "all";
  function renderKnowledge() {
    var bar = '<div class="chap-bar" id="kbChapBar"><button class="chap-btn' + (kbChapter === "all" ? " active" : "") + '" data-chap="all">全部章节</button>';
    CHAPTERS.forEach(function (ch) {
      var pts = POINTS.filter(function (p) { return p.chapterId === ch.id; }).length;
      bar += '<button class="chap-btn' + (kbChapter === ch.id ? " active" : "") + '" data-chap="' + ch.id + '">第' + ch.no + "章 " + esc(ch.title) + ' <span class="chap-count">(' + pts + ")</span></button>";
    });
    bar += "</div>";
    var html = "<h1>章节知识库</h1>" + bar + '<div class="toolbar"><input id="kbFilter" placeholder="在当前章节内筛选知识点…"></div>';
    CHAPTERS.filter(function (ch) { return kbChapter === "all" || ch.id === kbChapter; }).forEach(function (ch) {
      var pts = POINTS.filter(function (p) { return p.chapterId === ch.id; });
      html += '<details class="chapter-card card" open><summary class="chapter-head"><span>第' + ch.no + "章 " + esc(ch.title) + '</span><span class="badge">' + pts.length + " 点</span></summary>";
      if (ch.objective) html += '<div class="src" style="margin:6px 0;">教学要求：' + esc(ch.objective) + "</div>";
      html += renderFigures(ch.figures);
      (ch.sections || []).forEach(function (sec) {
        var sp = pts.filter(function (p) { return p.sectionId === sec.id; });
        html += '<details open><summary>' + esc(sec.title) + ' <span class="badge">' + esc(sec.level || "") + "</span></summary>";
        sp.forEach(function (p) { html += pointHtml(p, ""); });
        html += "</details>";
      });
      html += "</details>";
    });
    content.innerHTML = html;
    content.querySelectorAll("#kbChapBar .chap-btn").forEach(function (b) { b.onclick = function () { kbChapter = b.dataset.chap; renderKnowledge(); }; });
    document.getElementById("kbFilter").oninput = function () {
      var q = this.value.trim().toLowerCase();
      content.querySelectorAll(".point").forEach(function (p) { p.style.display = (!q || p.textContent.toLowerCase().indexOf(q) >= 0) ? "" : "none"; });
    };
    bindPointActions(content); bindLightbox(content); renderMath(content);
  }
  function openPoint(id) { var p = pointById(id); if (p) kbChapter = p.chapterId; nav("knowledge"); if (!p) return; addRecent(id); var n = document.getElementById("pt-" + id); if (n) { n.scrollIntoView({ behavior: "smooth", block: "center" }); n.style.outline = "2px solid var(--accent)"; setTimeout(function () { n.style.outline = ""; }, 1600); } }
  function bindPointActions(scope) {
    scope.querySelectorAll("[data-act]").forEach(function (b) {
      b.onclick = function () {
        var id = b.dataset.id, act = b.dataset.act, p = pointById(id); if (!p) return;
        if (act === "fav") { var i = state.favs.indexOf(id); i >= 0 ? state.favs.splice(i, 1) : state.favs.push(id); save(); }
        else if (act === "master") { var j = state.mastered.indexOf(id); j >= 0 ? state.mastered.splice(j, 1) : state.mastered.push(id); save(); }
        else if (act === "note") { var cur = state.notes[id] || "", v = prompt("个人笔记（保存在本机浏览器）：", cur); if (v != null) { if (v.trim()) state.notes[id] = v.trim(); else delete state.notes[id]; save(); } }
        render();
      };
    });
    scope.querySelectorAll("[data-qref]").forEach(function (b) { b.onclick = function () { openQuiz(b.dataset.qref); }; });
    scope.querySelectorAll("[data-fref]").forEach(function (b) { b.onclick = function () { var f = FORMULAS.find(function (x) { return x.id === b.dataset.fref; }); if (!f) return; nav("formulas"); setTimeout(function () { var n = document.getElementById("f-" + f.id); if (n) { n.scrollIntoView({ block: "center" }); n.style.outline = "2px solid var(--accent)"; setTimeout(function () { n.style.outline = ""; }, 1600); } }, 30); }; });
  }

  // ---------- 搜索 ----------
  var INDEX = [];
  function buildIndex() {
    POINTS.forEach(function (p) { INDEX.push({ type: "知识点", id: p.id, title: p.title, text: [p.definition || "", (p.bullets || []).join(" ")].join(" "), chapter: p.chapterTitle, point: p }); });
    FORMULAS.forEach(function (f) { INDEX.push({ type: "公式", id: f.id, title: f.name, text: [f.expr || "", (f.symbols || []).map(function (s) { return s.s + " " + s.m; }).join(" "), f.meaning || ""].join(" "), chapter: chapterOf(f.chapter), formula: f }); });
    GLOSSARY.forEach(function (g) { INDEX.push({ type: "概念", id: g.term, title: g.term, text: g.def, chapter: chapterOf(g.chapter) }); });
    TEACHERS.forEach(function (t) { INDEX.push({ type: "老师重点", id: t.id, title: t.category + "：" + (t.text || "").slice(0, 20), text: t.text || "", chapter: chapterOf(t.chapter) }); });
    TEXTBOOK.forEach(function (b) { INDEX.push({ type: "教材索引", id: b.id, title: b.title, text: b.text || "", chapter: chapterOf(b.chapter) }); });
    QUIZ.forEach(function (q) { INDEX.push({ type: "题目", id: q.id, title: q.question || "", text: [q.question || "", q.answer || "", q.topic || ""].join(" "), chapter: chapterOf(q.chapter), quiz: q }); });
    EXPERIMENTS.forEach(function (e) { INDEX.push({ type: "实验", id: e.id, title: e.title, text: [e.title, (e.purpose || []).join(" "), (e.principle || []).join(" "), (e.conclusion || []).join(" ")].join(" "), chapter: chapterOf(e.chapter), exp: e }); });
  }
  function tokenize(q) {
    var parts = q.toLowerCase().split(/[\s,，。、；;：:？?！!（）()/]+/).filter(Boolean), grams = [];
    parts.forEach(function (k) { if (k.length > 1) { grams.push(k); for (var i = 0; i < k.length - 1; i++) grams.push(k.slice(i, i + 2)); } else grams.push(k); });
    return Array.from(new Set(grams));
  }
  function doSearch(kw) { nav("search"); setTimeout(function () { renderSearch(kw); }, 10); }
  function renderSearch(preQ) {
    var typeOpts = ["all", "知识点", "教材索引", "公式", "概念", "老师重点", "题目", "实验"].map(function (t) { return '<option value="' + t + '">' + (t === "all" ? "全部来源" : t) + "</option>"; }).join("");
    var chapOpts = ["all"].concat(CHAPTERS.map(function (c) { return c.id; })).map(function (id) { return '<option value="' + id + '">' + (id === "all" ? "全部章节" : "第" + CHAPTERS.find(function (x) { return x.id === id; }).no + "章 " + chapterOf(id)) + "</option>"; }).join("");
    content.innerHTML = '<h1>全局搜索</h1><div class="toolbar"><input id="q" placeholder="关键词 / 概念 / 公式名 / 章节" value="' + esc(preQ || "") + '"><select id="fType">' + typeOpts + '</select><select id="fChap">' + chapOpts + "</select></div><div id='srResults'></div>";
    var qInput = document.getElementById("q"), fType = document.getElementById("fType"), fChap = document.getElementById("fChap"), box = document.getElementById("srResults");
    function run() {
      var q = qInput.value.trim();
      if (!q) { box.innerHTML = '<div class="empty">输入关键词开始检索。</div>'; return; }
      var kws = tokenize(q), res = [];
      INDEX.forEach(function (it) {
        if (fType.value !== "all" && it.type !== fType.value) return;
        if (fChap.value !== "all" && it.chapter !== chapterOf(fChap.value)) return;
        var title = (it.title || ""), hay = (title + " " + (it.text || "")).toLowerCase(), score = 0;
        kws.forEach(function (k) { k = k.replace(/\s+/g, ""); if (!k) return; if (title.toLowerCase().indexOf(k) >= 0) score += 3; else if (hay.indexOf(k) >= 0) score += 1; });
        if (score > 0) res.push({ it: it, score: score });
      });
      res.sort(function (a, b) { return b.score - a.score; }); res = res.slice(0, 60);
      if (!res.length) { box.innerHTML = '<div class="empty">未检索到匹配内容。</div>'; return; }
      box.innerHTML = res.map(function (r) { var it = r.it; return '<div class="result" data-id="' + esc(it.id) + '" data-type="' + esc(it.type) + '"><div class="point-title">[' + esc(it.type) + "] " + highlight(it.title, q) + "</div><div class='src'>" + esc(it.chapter) + "</div><div>" + highlight((it.text || "").slice(0, 160), q) + "</div></div>"; }).join("");
      box.querySelectorAll(".result").forEach(function (n) {
        n.onclick = function () {
          var id = n.dataset.id, type = n.dataset.type;
          if (type === "知识点") openPoint(id); else if (type === "公式") { nav("formulas"); var f = document.getElementById("f-" + id); if (f) f.scrollIntoView({ block: "center" }); }
          else if (type === "题目") nav("quiz"); else if (type === "老师重点") nav("teacher"); else if (type === "教材索引") nav("nav"); else if (type === "实验") nav("experiments"); else doSearch(id);
        };
      });
    }
    qInput.oninput = run; fType.onchange = run; fChap.onchange = run; if (preQ) run();
  }

  // ---------- 老师重点 ----------
  function renderTeacher() {
    var cats = ["考试提示", "强调重点", "对比辨析", "易错点", "补充知识", "了解", "复习建议"];
    var html = '<h1>老师课堂重点</h1><div class="src">“明确”=录音金句时刻原话；“归纳”=据智能纪要章节归纳，非老师逐字表述。</div>';
    cats.forEach(function (c) {
      var items = TEACHERS.filter(function (t) { return t.category === c; }); if (!items.length) return;
      html += "<h2>" + esc(c) + "</h2>";
      items.forEach(function (t) {
        var conf = t.confidence === "direct" ? '<span class="badge master">明确·原话</span>' : '<span class="badge warn">归纳</span>';
        var linkLine = (t.links && t.links.length) ? "<div class='src'>关联：" + esc(t.links.join("；")) + "</div>" : "";
        html += '<div class="point"><div class="point-head"><div class="point-title">' + esc(t.text || "") + "</div>" + conf + "</div><div class='src'>" + esc(chapterOf(t.chapter)) + (t.ts ? " · " + esc(t.ts) : "") + (t.source ? " · " + esc(t.source) : "") + "</div>" + linkLine + "</div>";
      });
    });
    content.innerHTML = html;
  }

  // ---------- 课程教学大纲 ----------
  function openKbChapter(siteId) { kbChapter = siteId; nav("knowledge"); }
  function renderSyllabus() {
    var S = SYLLABUS || {};
    if (!S.meta) { content.innerHTML = "<h1>课程教学大纲</h1><div class='empty'>大纲数据未加载。</div>"; return; }
    var m = S.meta;
    var html = "<h1>课程教学大纲</h1>";
    html += '<div class="src">本栏目以《光电子技术》课程教学大纲 PDF（编号 ' + esc(m.code) + '，2026-11-05 制修订）为唯一主要依据；标注【大纲原文】的条目直接取自大纲，标注【网站归纳】的条目为本站据大纲目标层级整理的辅助说明，不代表大纲原文。大纲是课程教学要求的独立展示，不等同于知识库。</div>';

    // 课程基本信息
    html += '<h2>① 课程基本信息</h2><div class="card"><table>' +
      "<tr><th>课程名称</th><td>" + esc(m.name) + "</td><th>课程编号</th><td>" + esc(m.code) + "</td></tr>" +
      "<tr><th>开课单位</th><td>" + esc(m.unit) + "</td><th>授课对象</th><td>" + esc(m.students) + "</td></tr>" +
      "<tr><th>课程性质</th><td>" + esc(m.nature) + "</td><th>学分</th><td>" + esc(m.credits) + "</td></tr>" +
      "<tr><th>总学时</th><td>" + esc(m.hours) + "</td><th>先修课程</th><td>" + esc(m.prerequisite) + "</td></tr>" +
      "<tr><th>制修订</th><td colspan='3'>" + esc(m.draft) + "</td></tr>" +
      "</table>";
    html += "<div class='block-label'>课程简介</div><p>" + richText(m.introZh) + "</p>";
    html += "<div class='block-label'>推荐教材</div><ul>" + m.textbook.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>";
    html += "<div class='block-label'>参考教材</div><ul>" + m.additional.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul></div>";

    // 教学目标
    html += "<h2>② 课程目标（OBE：知识 / 能力 / 素质）</h2><div class='grid'>";
    (S.objectives || []).forEach(function (o) {
      html += '<div class="card"><div class="badge master">' + esc(o.kind) + "</div><h3>" + esc(o.title) + "</h3><div>" + richText(o.text) + "</div></div>";
    });
    html += "</div>";

    // 教学内容与章节安排
    html += "<h2>③ 教学内容、章节安排与教学要求</h2>";
    (S.chapters || []).forEach(function (c) {
      var pts = POINTS.filter(function (p) { return p.chapterId === c.site; });
      var qs = QUIZ.filter(function (q) { return q.chapter === c.site; });
      var exps = EXPERIMENTS.filter(function (e) { return e.chapter === c.site; });
      html += '<details class="chapter-card card" open><summary class="chapter-head"><span>大纲第 ' + c.no + " 章 · " + esc(c.title) + '</span><span class="badge">' + pts.length + " 知识点 · " + qs.length + " 题</span></summary>";
      html += '<div class="src">编号对应：' + esc(c.textbookNote) + "</div>";
      html += '<div class="block-label">教学内容（大纲原文）</div><ul>' + c.content.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>";
      function objList(label, arr, cls) {
        if (!arr || !arr.length) return "";
        var lv = label.replace(/【|】/g, "");
        return '<div class="block-label">' + label + "</div><ul>" + arr.map(function (x) {
          var clean = x.replace(/^(掌握|理解|了解)/, "").trim();
          return "<li><span class='badge " + cls + "'>" + lv + "</span> " + esc(clean) + "</li>";
        }).join("") + "</ul>";
      }
      html += objList("【掌握】", c.master, "master");
      html += objList("【理解】", c.comprehend, "warn");
      html += objList("【了解】", c.know, "");
      if (c.focus) html += '<div class="pitfall">' + richText(c.focus) + "</div>";
      // 站点联动
      html += '<div class="actions">';
      html += '<button class="btn-ghost" data-kbjump="' + esc(c.site) + '">📚 跳转本站知识库：' + esc(c.title) + "</button>";
      if (exps.length) html += '<span class="src" style="align-self:center;">关联实验：' + exps.map(function (e) { return '<button class="rel-chip" data-exp="' + esc(e.id) + '">' + esc(e.title) + "</button>"; }).join(" ") + "</span>";
      html += "</div>";
      html += "</details>";
    });

    // 课内实践
    var P = S.practice || {};
    html += "<h2>④ 实验教学安排</h2><div class='card'>";
    html += "<div class='block-label'>应掌握的实验技术与基本技能</div><ul>" + (P.skills || []).map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>";
    html += "<div class='block-label'>开设实验项目</div><table><tr><th>序号</th><th>实验项目名称</th><th>类型</th><th>性质</th><th>学时</th><th>站点实验条目</th></tr>";
    (P.projects || []).forEach(function (p) {
      var exp = expById(p.mapExp);
      html += "<tr><td>" + p.no + "</td><td>" + esc(p.name) + "</td><td>" + esc(p.type) + "</td><td>" + esc(p.nature) + "</td><td>" + p.hours + "</td><td>" + (exp ? '<button class="rel-chip" data-exp="' + esc(exp.id) + '">' + esc(exp.title) + "</button>" : "—") + "</td></tr>";
    });
    html += "</table>";
    html += "<div class='src'>" + esc(P.equipment || "") + "</div>";
    html += "<div class='block-label'>各实验教学内容与目标</div>";
    (P.projects || []).forEach(function (p) {
      html += '<details class="chapter-card"><summary>' + p.no + " · " + esc(p.name) + "</summary>";
      html += "<div class='block-label'>教学内容</div><ul>" + p.content.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>";
      html += "<div class='block-label'>学习目标</div><ul>" + p.objective.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul></details>";
    });
    html += "<div class='block-label'>实验考核内容</div><ul>" + (P.assessment || []).map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>";
    html += '<div class="src-note">' + esc(P.scoreNote || "") + "</div></div>";

    // 教学进度
    html += "<h2>⑤ 教学进度表</h2><div class='card'><table><tr><th>周次</th><th>学时</th><th>主要教学内容</th><th>实验实践</th><th>思政融入点</th></tr>";
    (S.weekly || []).forEach(function (w) {
      html += "<tr><td>" + w.week + "</td><td>" + w.hours + "</td><td>" + esc(w.content) + "</td><td>" + esc(w.practice || "") + "</td><td>" + esc(w.ideology || "") + "</td></tr>";
    });
    html += "</table><div class='src-note'>" + esc(S.weeklyNote || "") + "</div></div>";

    // 考核方式
    var G = S.grading || {};
    html += "<h2>⑥ 考核方式及占比</h2><div class='card'><div class='def'>" + richText(G.formula || "") + "</div><table><tr><th>成绩项</th><th>占比</th><th>说明</th></tr>";
    (G.parts || []).forEach(function (p) { html += "<tr><td>" + esc(p.label) + "</td><td>" + esc(p.weight) + "</td><td>" + esc(p.note) + "</td></tr>"; });
    html += "</table><div class='src-note'>" + esc(G.note || "") + "</div></div>";

    // 毕业要求支撑
    html += "<h2>⑦ 课程目标与毕业要求支撑关系</h2><div class='card'>";
    html += "<ul>" + (S.graduation || []).map(function (g) { return "<li><b>" + esc(g.indicator) + "</b>：" + esc(g.detail) + "</li>"; }).join("") + "</ul>";
    html += "<table><tr><th>课程目标</th><th>指标点 1.3</th><th>指标点 4.2</th><th>指标点 9.1</th></tr>";
    (S.supportTable || []).forEach(function (r) { html += "<tr><td>" + esc(r.objective) + "</td><td>" + r.i13 + "</td><td>" + r.i42 + "</td><td>" + r.i91 + "</td></tr>"; });
    html += "</table></div>";

    content.innerHTML = html;
    content.querySelectorAll("[data-kbjump]").forEach(function (b) { b.onclick = function () { openKbChapter(b.dataset.kbjump); }; });
    content.querySelectorAll("[data-exp]").forEach(function (b) { b.onclick = function () { openExp(b.dataset.exp); }; });
  }

  // ---------- 公式速查 ----------
  function renderFormulas() {
    content.innerHTML = '<h1>公式速查</h1><div class="toolbar"><input id="fSearch" placeholder="按公式名/符号/含义搜索…"></div><div id="fList"></div>';
    var box = document.getElementById("fList");
    function draw(q) {
      var list = FORMULAS.filter(function (f) { if (!q) return true; return (f.name + f.expr + (f.meaning || "") + (f.symbols || []).map(function (s) { return s.s + s.m; }).join(" ")).toLowerCase().indexOf(q.toLowerCase()) >= 0; });
      box.innerHTML = list.map(function (f) {
        var syms = (f.symbols || []).map(function (s) { return "<li><b>" + esc(s.s) + "</b>：" + esc(s.m) + "</li>"; }).join("");
        return '<div class="point" id="f-' + f.id + '"><div class="point-head"><div class="point-title">' + esc(f.name) + "</div><span class='badge'>" + esc(chapterOf(f.chapter)) + "</span></div>" +
          '<div class="math math-display" data-latex="' + esc(f.latex || "") + '">' + esc(f.expr) + "</div><ul>" + syms + "</ul>" +
          (f.condition ? "<div class='src'>适用条件：" + esc(f.condition) + "</div>" : "") +
          (f.meaning ? "<div>" + esc(f.meaning) + "</div>" : "") + fmtSources(f.source) + "</div>";
      }).join("") || '<div class="empty">无匹配公式。</div>';
      renderMath(box);
    }
    document.getElementById("fSearch").oninput = function () { draw(this.value.trim()); }; draw("");
  }

  // ---------- 课本导航 ----------
  function renderNav() {
    var tbByCh = {}; TEXTBOOK.forEach(function (b) { (tbByCh[b.chapter] = tbByCh[b.chapter] || []).push(b); });
    var html = "<h1>开卷考试课本导航</h1><div class='src'>页码为教材书内印刷页码；扫描件无文本层，细节目录内页码标“待核验”，未编造页码。本模块只辅助利用允许携带的课本，不提供额外纸质资料。</div>";
    if (TB_NAV.outOfScope) html += '<div class="pitfall">超范围：' + TB_NAV.outOfScope.map(esc).join("；") + "</div>";

    html += "<h2>① 章节与教材页码</h2>";
    CHAPTERS.forEach(function (c) {
      var arr = tbByCh[c.id] || []; if (!arr.length) return;
      html += '<details class="chapter-card"><summary>第' + c.no + "章 " + esc(c.title) + "（" + arr.length + " 节）</summary><ul>" +
        arr.map(function (b) { return "<li>" + esc(b.title) + ' <span class="src">' + esc(b.page) + "</span><div class='src-note'>" + esc(b.text) + "</div></li>"; }).join("") + "</ul></details>";
    });

    html += "<h2>② 重要公式索引</h2><table><tr><th>公式</th><th>位置</th><th>符号/说明</th></tr>" +
      (TB_NAV.formulas || []).map(function (f) { return "<tr><td><div class='math math-inline' data-latex='" + esc(f.latex) + "'>" + esc(f.expr || f.latex) + "</div></td><td>" + esc(f.where) + "</td><td>" + esc(f.note || "") + "</td></tr>"; }).join("") + "</table>";

    html += "<h2>③ 重要原理图索引</h2><ul>" + (TB_NAV.figures || []).map(function (f) { return "<li><b>" + esc(f.name) + "</b> <span class='src'>" + esc(f.where) + "</span><div class='src-note'>" + esc(f.source) + "</div></li>"; }).join("") + "</ul>";

    html += "<h2>④ 重要概念/定义索引</h2><table><tr><th>术语</th><th>位置</th><th>定义</th></tr>" +
      (TB_NAV.concepts || []).map(function (g) { return "<tr><td><b>" + esc(g.term) + "</b></td><td>" + esc(g.where) + "</td><td>" + esc(g.def) + "</td></tr>"; }).join("") + "</table>";

    html += "<h2>⑤ 典型计算方法索引</h2><ul>" + (TB_NAV.methods || []).map(function (m) { return "<li><b>" + esc(m.name) + "</b> <span class='src'>" + esc(m.where) + "</span><div>" + esc(m.steps) + "</div></li>"; }).join("") + "</ul>";

    html += "<h2>⑥ 易混淆知识点对照</h2><table><tr><th>概念 A</th><th>概念 B</th><th>区别</th></tr>" +
      (TB_NAV.confusion || []).map(function (c) { return "<tr><td>" + esc(c.a) + "</td><td>" + esc(c.b) + "</td><td>" + esc(c.note) + "</td></tr>"; }).join("") + "</table>";

    html += "<h2>⑦ 按题目关键词定位章节</h2><table><tr><th>关键词</th><th>定位章节</th></tr>" +
      (TB_NAV.keywordMap || []).map(function (k) { return "<tr><td>" + esc(k.kw.join("、")) + "</td><td>" + esc(k.chapter) + " · " + esc(k.section) + "</td></tr>"; }).join("") + "</table>";

    html += "<h2>⑧ 课本空白处标记建议</h2><ul>" + (TB_NAV.marginTips || []).map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>";

    content.innerHTML = html; renderMath(content);
  }

  // ---------- 题目专区 ----------
  var QUIZ_TYPES = ["名词解释", "填空题", "选择题", "判断题", "简答题", "原理分析题", "计算题", "综合应用题"];
  var qFilter = { type: "all", chap: "all", kw: "" };
  function renderQuiz() {
    var typeOpts = ["all"].concat(QUIZ_TYPES).map(function (t) { return '<option value="' + t + '">' + (t === "all" ? "全部题型" : t) + "</option>"; }).join("");
    var chapOpts = ["all"].concat(CHAPTERS.map(function (c) { return c.id; })).map(function (id) { var c = CHAPTERS.find(function (x) { return x.id === id; }); return '<option value="' + id + '">' + (id === "all" ? "全部章节" : "第" + c.no + "章 " + c.title) + "</option>"; }).join("");
    content.innerHTML = '<h1>题目专区</h1><div class="src">除标注外均为生成练习，答案为参考答案、非老师标准答案；计算题附完整过程。可收藏题目、标记掌握；错题可在「我的复习」中手动记录。</div>' +
      '<div class="toolbar"><select id="qType">' + typeOpts + "</select><select id='qChap'>" + chapOpts + '</select><input id="qKw" placeholder="关键词搜索题干/知识点…"></div><div id="qStat" class="meta-mini" style="margin-bottom:10px;"></div><div id="qList"></div>';
    var box = document.getElementById("qList"), stat = document.getElementById("qStat");
    function draw() {
      var list = QUIZ.filter(function (q) {
        if (qFilter.type !== "all" && q.type !== qFilter.type) return false;
        if (qFilter.chap !== "all" && q.chapter !== qFilter.chap) return false;
        if (qFilter.kw) { var hay = (q.question + " " + (q.options || []).join(" ") + " " + q.answer + " " + q.topic).toLowerCase(); if (hay.indexOf(qFilter.kw) < 0) return false; }
        return true;
      });
      var byType = {}; QUIZ.forEach(function (q) { (byType[q.type] = byType[q.type] || []).push(q); });
      stat.textContent = "共 " + list.length + " 题；" + QUIZ_TYPES.map(function (t) { return t + " " + (byType[t] || []).length; }).join("，");
      if (!list.length) { box.innerHTML = '<div class="empty">当前筛选下暂无题目。</div>'; return; }
      box.innerHTML = list.map(function (q) {
        var fav = state.quizFavs.includes(q.id), mas = state.mastered.includes(q.id);
        var opts = (q.options || []).map(function (o) { return "<li>" + richText(o) + "</li>"; }).join("");
        var ans = q.answer ? richText(stripAns(q.answer)).replace(/\n/g, "<br>") : "";
        return '<div class="point q-card" id="' + esc(q.id) + '"><div class="point-head"><div><span class="badge">' + esc(q.type) + "</span> <span class='badge warn'>" + esc(q.source) + "</span> <span class='badge'>" + esc(chapterOf(q.chapter)) + "</span></div><div class='actions'>" +
          '<button class="btn-ghost" data-qact="fav" data-qid="' + esc(q.id) + '">' + (fav ? "⭐ 已收藏" : "☆ 收藏") + "</button>" +
          '<button class="btn-ghost" data-qact="master" data-qid="' + esc(q.id) + '">' + (mas ? "✅ 已掌握" : "标记掌握") + "</button></div></div>" +
          '<div class="q-topic">知识点：' + richText(q.topic) + "</div><div class='q-question'>" + richText(q.question) + "</div>" + (opts ? "<ul>" + opts + "</ul>" : "") +
          "<details class='q-detail'><summary>查看答案与解析</summary>" +
          (ans ? '<div class="def" style="white-space:normal;">参考答案：' + ans + "</div>" : "") +
          (q.keyPoints && q.keyPoints.length ? "<div><b>答题要点：</b><ul>" + q.keyPoints.map(function (k) { return "<li>" + richText(k) + "</li>"; }).join("") + "</ul></div>" : "") +
          (q.analysis ? "<div class='src'>解析：" + richText(q.analysis) + "</div>" : "") +
          (q.ref ? "<div class='src'>依据：" + richText(q.ref) + "</div>" : "") + "</details></div>";
      }).join("");
      box.querySelectorAll("[data-qact]").forEach(function (b) {
        b.onclick = function () {
          var id = b.dataset.qid, act = b.dataset.qact;
          if (act === "fav") { var i = state.quizFavs.indexOf(id); i >= 0 ? state.quizFavs.splice(i, 1) : state.quizFavs.push(id); save(); }
          else if (act === "master") { var j = state.mastered.indexOf(id); j >= 0 ? state.mastered.splice(j, 1) : state.mastered.push(id); save(); }
          draw();
        };
      });
      renderMath(box);
      if (pendingOpenQuiz) {
        var target = document.getElementById(pendingOpenQuiz);
        if (target) { target.scrollIntoView({ behavior: "smooth", block: "center" }); target.style.outline = "2px solid var(--accent)"; setTimeout(function () { target.style.outline = ""; }, 1600); }
        pendingOpenQuiz = null;
      }
    }
    document.getElementById("qType").onchange = function () { qFilter.type = this.value; draw(); };
    document.getElementById("qChap").onchange = function () { qFilter.chap = this.value; draw(); };
    document.getElementById("qKw").oninput = function () { qFilter.kw = this.value.trim(); draw(); };
    draw();
  }

  // ---------- 课本定位训练 ----------
  var locatorPool = [];
  function renderLocator() {
    var loc = QUIZ.filter(function (q) { return q.ref; });
    content.innerHTML = '<h1>课本定位训练</h1><div class="src">先判断这道题应翻到教材哪一章、哪一节，再点“查看参考定位”核对；训练开卷考试时快速翻书的能力。</div>' +
      '<div class="toolbar"><button class="btn-ghost" id="locNext">下一题</button><button class="btn-ghost" id="locKnown">我已会定位</button><span class="src-note">记录保存在本机浏览器。</span></div><div id="locBox"></div>';
    if (!locatorPool.length) locatorPool = loc.slice();
    var box = document.getElementById("locBox");
    function show() {
      if (!locatorPool.length) { box.innerHTML = '<div class="empty">本题库定位训练已完成。</div>'; return; }
      var q = locatorPool[0];
      var rec = state.quizRecords[q.id] || { loc: false, ans: false };
      box.innerHTML = '<div class="point q-card"><div class="point-head"><span class="badge">' + esc(q.type) + "</span><span class='badge'>" + esc(chapterOf(q.chapter)) + "</span></div>" +
        '<div class="q-topic">知识点：' + richText(q.topic) + "</div><div class='q-question'>" + richText(q.question) + "</div>" +
        '<div class="actions"><button class="btn-ghost" id="locReveal">查看参考定位与解题方法</button></div>' +
        '<div id="locAns" style="display:none;"><div class="src">参考定位：' + richText(q.ref) + "</div>" +
        (q.keyPoints ? "<div><b>答题要点：</b><ul>" + q.keyPoints.map(function (k) { return "<li>" + richText(k) + "</li>"; }).join("") + "</ul></div>" : "") +
        (q.answer ? '<div class="def" style="white-space:normal;">参考答案：' + richText(stripAns(q.answer)).replace(/\n/g, "<br>") + "</div>" : "") + "</div></div>";
      document.getElementById("locReveal").onclick = function () { document.getElementById("locAns").style.display = "block"; rec.loc = true; state.quizRecords[q.id] = rec; save(); };
      document.getElementById("locKnown").onclick = function () { locatorPool.shift(); state.quizRecords[q.id] = Object.assign(rec, { ans: true }); save(); show(); };
      renderMath(box);
    }
    document.getElementById("locNext").onclick = function () { locatorPool.shift(); show(); };
    show();
  }

  // ---------- 实验复习 ----------
  function renderExperiments() {
    var html = "<h1>实验复习（6 次课内实践）</h1>" +
      '<div class="src">内容依据本人 6 份实验报告正文与教学大纲逐份核对整理；个人身份信息不入库。报告内逐行原始数据表多以图表形式留存，文本层未完整保留处已标注待核验，未补造数值；报告笔误保留原始记录并注明核验结果。</div>';
    if (!EXPERIMENTS.length) { content.innerHTML = html + '<div class="empty">暂无实验内容。</div>'; return; }
    EXPERIMENTS.forEach(function (e) {
      var src = e.source ? '<div class="src">依据：<span class="src-tag src-' + esc(e.source.type || "其他") + '">' + esc(SRC_LABEL[e.source.type] || e.source.type || "其他") + "</span> " + esc(e.source.file || "") + "</div>" : "";
      var dataRows = (e.data || []).map(function (d) { return "<tr><td><b>" + esc(d.label) + "</b></td><td>" + richText(d.value) + "</td></tr>"; }).join("");
      var thinking = (e.thinking || []).length ? "<div class='block-label'>思考题与参考答案</div><ul>" + e.thinking.map(function (t) {
        return "<li><b>问：</b>" + richText(t.q) + "<div class='def'>答：" + richText(t.a) + "</div></li>";
      }).join("") + "</ul>" : "";
      html += '<details class="chapter-card card" open id="exp-' + esc(e.id) + '"><summary class="chapter-head"><span>' + esc(e.code) + " · " + esc(e.title) + '</span><span class="badge">' + esc(chapterOf(e.chapter)) + "</span></summary>" +
        '<div class="src">理论对应：' + esc(e.theory) + " ｜ 报告文件：" + esc(e.reportFile) + "</div>" +
        '<div class="block-label">实验目的</div><ul>' + (e.purpose || []).map(function (x) { return "<li>" + richText(x) + "</li>"; }).join("") + "</ul>" +
        '<div class="block-label">实验原理</div><ul>' + (e.principle || []).map(function (x) { return "<li>" + richText(x) + "</li>"; }).join("") + "</ul>" +
        '<div class="block-label">实验仪器与装置</div><ul>' + (e.instruments || []).map(function (x) { return "<li>" + richText(x) + "</li>"; }).join("") + "</ul>" +
        '<div class="block-label">实验步骤</div><ol>' + (e.steps || []).map(function (x) { return "<li>" + richText(x) + "</li>"; }).join("") + "</ol>" +
        (dataRows ? '<div class="block-label">实测数据与处理</div><table><tr><th>项目</th><th>记录 / 结果</th></tr>' + dataRows + "</table>" : "") +
        '<div class="block-label">现象与结论</div><ul>' + (e.results || []).map(function (x) { return "<li>" + richText(x) + "</li>"; }).join("") + "</ul>" +
        '<ul>' + (e.conclusion || []).map(function (x) { return "<li>" + richText(x) + "</li>"; }).join("") + "</ul>" +
        thinking +
        (e.note ? '<div class="pitfall">⚠️ 核验与注意：' + richText(e.note) + "</div>" : "") +
        src + "</details>";
    });
    content.innerHTML = html; renderMath(content);
  }

  // ---------- 答题助手 ----------
  function renderAssistant() {
    content.innerHTML = '<h1>答题助手（本机知识库检索）</h1><div class="src">基于本机资料检索相关条目与依据；不调用外部 AI，依据不足时明确提示，不凭空编写结论。</div>' +
      '<div class="toolbar"><input id="aq" placeholder="输入题目，如：PIN 与 APD 区别 / 布拉格条件 / CCD 转移效率" style="flex:1;"><select id="aqType"><option>名词解释</option><option>简答题</option><option>原理分析题</option><option>计算题</option><option>综合应用题</option></select><button class="btn-ghost" id="aqBtn">检索并整理</button></div><div id="aqOut"></div>';
    var out = document.getElementById("aqOut");
    function run() {
      var q = document.getElementById("aq").value.trim(), type = document.getElementById("aqType").value;
      if (!q) { out.innerHTML = '<div class="empty">请先输入题目。</div>'; return; }
      var res = INDEX.filter(function (it) { var hay = ((it.title || "") + " " + (it.text || "")).toLowerCase(); return hay.indexOf(q.toLowerCase()) >= 0; }).slice(0, 8);
      if (!res.length) { out.innerHTML = '<div class="answer-box">⚠️ 本机知识库未检索到足够依据，请回到教材/课件原件核对。<div class="src">题目：' + esc(q) + "</div></div>"; return; }
      var ev = res.map(function (r) { return '<div class="evidence"><div class="point-title">[' + esc(r.type) + "] " + esc(r.title) + "</div><div>" + richText((r.text || "").slice(0, 220)) + "</div></div>"; }).join("");
      var pts = res.filter(function (r) { return r.type === "知识点"; }).map(function (r) { return r.point; });
      out.innerHTML = '<div class="answer-box"><div class="src">题型：' + esc(type) + " ｜ 题目：" + esc(q) + "</div><h3>可参考要点</h3><ul>" +
        pts.slice(0, 5).map(function (p) { var l = []; if (p.definition) l.push(p.definition); (p.bullets || []).slice(0, 3).forEach(function (b) { l.push(b); }); return "<li><b>" + esc(p.title) + "</b>：" + l.map(richText).join("；") + "</li>"; }).join("") + "</ul><h3>资料依据（点击可定位）</h3>" + ev + "</div>";
      renderMath(out);
    }
    document.getElementById("aqBtn").onclick = run;
    document.getElementById("aq").onkeydown = function (e) { if (e.key === "Enter") run(); };
  }

  // ---------- 资料中心 ----------
  function renderSources() {
    var byType = {}; SOURCES.forEach(function (s) { (byType[s.type] = byType[s.type] || []).push(s); });
    var html = "<h1>原始资料中心</h1>";
    Object.keys(byType).forEach(function (t) {
      html += "<h2>" + esc(t) + "（" + byType[t].length + "）</h2><table><tr><th>文件</th><th>规模</th><th>处理状态</th><th>说明</th></tr>";
      byType[t].forEach(function (s) { html += "<tr><td>" + esc(s.file) + "</td><td>" + (s.char_count ? "文本 " + s.char_count : (s.size ? Math.round(s.size / 1024) + " KB" : "—")) + "</td><td>" + esc(s.status) + "</td><td>" + esc(s.reason || "—") + "</td></tr>"; });
      html += "</table>";
    });
    html += "<h2>教材章节索引（安毓英《光电子技术》第五版）</h2>";
    var tbByCh = {}; TEXTBOOK.forEach(function (b) { (tbByCh[b.chapter] = tbByCh[b.chapter] || []).push(b); });
    CHAPTERS.forEach(function (c) { var arr = tbByCh[c.id] || []; if (!arr.length) return; html += '<details class="chapter-card"><summary>第' + c.no + "章 " + esc(c.title) + "</summary><ul>" + arr.map(function (b) { return "<li>" + esc(b.title) + " <span class='src'>" + esc(b.page) + "</span></li>"; }).join("") + "</ul></details>"; });
    html += "<h2>课堂录音智能纪要（AI 章节归纳，非逐字稿）</h2><div class='src'>标题：" + esc(TRANSCRIPT.meta.title) + " ｜ " + esc(TRANSCRIPT.meta.date) + " ｜ 时长 " + esc(TRANSCRIPT.meta.duration) + "</div>";
    TRANSCRIPT.segments.forEach(function (s) { html += '<div class="tx-seg"><span class="tx-ts">' + esc(s.ts) + "</span><div>" + esc(s.text) + "</div></div>"; });
    content.innerHTML = html;
  }

  // ---------- 考前速查 ----------
  function renderQuick() {
    var html = "<h1>考前速查（按章节）</h1>";
    CHAPTERS.forEach(function (c) {
      var pts = POINTS.filter(function (p) { return p.chapterId === c.id; });
      var gl = GLOSSARY.filter(function (g) { return g.chapter === c.id; });
      var fs = FORMULAS.filter(function (f) { return f.chapter === c.id; });
      html += '<details class="chapter-card card" open><summary class="chapter-head"><span>第' + c.no + "章 " + esc(c.title) + '</span><span class="badge">' + pts.length + " 点</span></summary>";
      if (gl.length) html += '<div class="block-label">高频概念</div><ul>' + gl.map(function (g) { return "<li><b>" + esc(g.term) + "</b>：" + richText(g.def) + "</li>"; }).join("") + "</ul>";
      if (fs.length) html += '<div class="block-label">重要公式</div>' + fs.map(function (f) { return '<div class="math math-display" data-latex="' + esc(f.latex || "") + '">' + esc(f.expr) + "</div><div class='src'>" + esc(f.name) + "</div>"; }).join("");
      html += "</details>";
    });
    html += "<h2>全部核心概念</h2><table><tr><th>术语</th><th>定义</th></tr>" + GLOSSARY.map(function (g) { return "<tr><td><b>" + esc(g.term) + "</b></td><td>" + richText(g.def) + "</td></tr>"; }).join("") + "</table>";
    content.innerHTML = html; renderMath(content);
  }

  // ---------- 我的复习 ----------
  function renderReview() {
    var byCh = CHAPTERS.map(function (c) { var pts = POINTS.filter(function (p) { return p.chapterId === c.id; }); var m = pts.filter(function (p) { return state.mastered.includes(p.id); }).length; return { c: c, total: pts.length, m: m }; });
    var html = "<h1>我的复习</h1><div class='grid stat-grid'>" +
      '<div class="card stat"><div class="num">' + state.favs.length + '</div><div class="lbl">收藏知识点</div></div>' +
      '<div class="card stat"><div class="num">' + state.quizFavs.length + '</div><div class="lbl">收藏题目</div></div>' +
      '<div class="card stat"><div class="num">' + state.mastered.length + '</div><div class="lbl">已掌握</div></div>' +
      '<div class="card stat"><div class="num">' + Object.keys(state.notes).length + '</div><div class="lbl">个人笔记</div></div>' +
      '<div class="card stat"><div class="num">' + state.mistakes.length + '</div><div class="lbl">错题记录</div></div></div>';
    html += "<h2>各章掌握进度</h2><table><tr><th>章节</th><th>掌握/总数</th><th>进度</th></tr>" + byCh.map(function (x) { var pct = x.total ? Math.round(x.m / x.total * 100) : 0; return "<tr><td>" + esc(x.c.title) + "</td><td>" + x.m + "/" + x.total + "</td><td>" + pct + "%</td></tr>"; }).join("") + "</table>";
    html += "<h2>收藏的知识点</h2>" + (state.favs.map(function (id) { var p = pointById(id); return p ? '<div class="result" data-point="' + p.id + '"><div class="point-title">' + esc(p.title) + '</div><div class="src">' + esc(p.chapterTitle) + "</div></div>" : ""; }).join("") || '<div class="empty">暂无收藏。</div>');
    html += "<h2>收藏的题目</h2>" + (state.quizFavs.map(function (id) { var q = quizById(id); return q ? '<div class="result"><div class="point-title">' + esc(q.question) + '</div><div class="src">题目 · ' + esc(chapterOf(q.chapter)) + "</div></div>" : ""; }).join("") || '<div class="empty">暂无收藏题目。</div>');
    html += "<h2>个人笔记</h2>" + Object.keys(state.notes).map(function (id) { var p = pointById(id); return '<div class="point"><div class="point-title">' + esc(p ? p.title : id) + "</div><div>" + esc(state.notes[id]) + "</div></div>"; }).join("") || '<div class="empty">暂无笔记。</div>';
    html += "<h2>错题记录</h2><div class='toolbar'><input id='mq' placeholder='题目'><input id='ma' placeholder='备注/错误原因'><button class='btn-ghost' id='mAdd'>添加</button></div><div id='mList'></div>";
    html += "<h2>数据管理</h2><div class='actions'><button class='btn-ghost' id='expBtn'>导出复习数据 (JSON)</button><button class='btn-ghost' id='impBtn'>导入/恢复数据</button><input type='file' id='impFile' accept='application/json' hidden></div>";
    content.innerHTML = html;
    content.querySelectorAll("[data-point]").forEach(function (n) { n.onclick = function () { openPoint(n.dataset.point); }; });
    function drawMistakes() {
      var box = document.getElementById("mList");
      box.innerHTML = state.mistakes.map(function (m, i) { return '<div class="point"><div class="point-title">Q：' + esc(m.q) + '</div><div>' + esc(m.a || "") + '</div><div class="src">' + esc(m.ts) + ' <button class="btn-ghost" data-m="' + i + '">删除</button></div></div>'; }).join("") || '<div class="empty">暂无错题。</div>';
      box.querySelectorAll("[data-m]").forEach(function (b) { b.onclick = function () { state.mistakes.splice(+b.dataset.m, 1); save(); drawMistakes(); }; });
    }
    drawMistakes();
    document.getElementById("mAdd").onclick = function () { var q = document.getElementById("mq").value.trim(), a = document.getElementById("ma").value.trim(); if (!q) return; state.mistakes.push({ q: q, a: a, ts: new Date().toLocaleString() }); save(); drawMistakes(); document.getElementById("mq").value = ""; document.getElementById("ma").value = ""; };
    document.getElementById("expBtn").onclick = function () { var b = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" }); var a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "光电子技术复习数据.json"; a.click(); };
    document.getElementById("impBtn").onclick = function () { document.getElementById("impFile").click(); };
    document.getElementById("impFile").onchange = function (e) { var f = e.target.files[0]; if (!f) return; var r = new FileReader(); r.onload = function () { try { var d = JSON.parse(r.result); state = Object.assign(state, d); save(); render(); } catch (err) { alert("文件格式不正确，恢复失败。"); } }; r.readAsText(f, "utf-8"); };
  }

  function render() {
    switch (current) {
      case "home": renderHome(); break;
      case "knowledge": renderKnowledge(); break;
      case "syllabus": renderSyllabus(); break;
      case "search": renderSearch(""); break;
      case "quiz": renderQuiz(); break;
      case "locator": renderLocator(); break;
      case "experiments": renderExperiments(); break;
      case "nav": renderNav(); break;
      case "teacher": renderTeacher(); break;
      case "formulas": renderFormulas(); break;
      case "assistant": renderAssistant(); break;
      case "sources": renderSources(); break;
      case "quick": renderQuick(); break;
      case "review": renderReview(); break;
      default: renderHome();
    }
  }

  buildIndex();
  document.querySelectorAll(".nav-item").forEach(function (b) { b.onclick = function () { nav(b.dataset.view); }; });
  document.getElementById("themeToggle").onclick = toggleTheme;
  document.getElementById("themeToggleTop").onclick = toggleTheme;
  document.getElementById("menuBtn").onclick = function () { document.getElementById("sidebar").classList.toggle("open"); };
  var sideBar = document.getElementById("sidebar");
  function applyCollapse() {
    sideBar.classList.toggle("collapsed", !!state.collapsed);
    var b = document.getElementById("sideCollapse");
    if (b) { b.innerHTML = state.collapsed ? "⇥ <span class='nav-label'>展开</span>" : "⇤ <span class='nav-label'>折叠</span>"; b.title = state.collapsed ? "展开侧边栏" : "折叠侧边栏"; }
  }
  document.getElementById("sideCollapse").onclick = function () { state.collapsed = !state.collapsed; save(); applyCollapse(); };
  applyCollapse();
  var qk = document.getElementById("globalQuick");
  qk.onkeydown = function (e) { if (e.key === "Enter") doSearch(qk.value.trim()); };
  applyTheme(); render();
})();
