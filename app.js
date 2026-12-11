/* uniON 화면: 성적 입력, 검색·필터, 환산점수 목록, 모의지원
 * body[data-mode]가 "mock"이면 1·2학년 모의지원: 학평 백분위를 입력받아 수능 기준으로 보정한 뒤 같은 엔진으로 계산한다. */
(function () {
  "use strict";
  const D = window.UNION_DATA;
  const E = window.UnionEngine;
  const $ = (s) => document.querySelector(s);
  const PAGE = 100;
  const MODE = document.body.dataset.mode === "mock" ? "mock" : "jungsi";
  // 대학별 판정용: 정시는 2027 수능 실제 영역별 표·영어 등급 비율, 모의지원은 두 영역 평균 표·5개년 평균 영어 비율
  const VCTX = MODE === "mock"
    ? { exam: D.exam, tables: D.correction.pctToStd, engCum: D.correction.engCum && D.correction.engCum.avg5, mode: MODE }
    : { exam: D.exam, tables: D.correction.csat2027 || D.correction.pctToStd, engCum: D.correction.engCum && D.correction.engCum["2027"], mode: MODE };
  const K = (name) => (MODE === "mock" ? `union.mock.${name}` : `union.${name}`);
  // 1·2학년 희망 계열 → 2027 규칙에 맞춘 가정 선택과목
  const MED_CATS = new Set(["med", "dent", "kmed", "pharm", "vet"]);

  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 저장 불가 환경 */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* 무시 */ } },
  };

  const catName = Object.fromEntries(D.categories.map((c) => [c.code, c.name]));
  const catGroup = Object.fromEntries(D.categories.map((c) => [c.code, c.group]));
  const subjArea = {};
  for (const [area, list] of Object.entries(D.exam.inquiry)) for (const s of list) subjArea[s] = area;
  subjArea["통합사회"] = "사탐"; subjArea["통합과학"] = "과탐";

  /* ---------- 성적 입력 ---------- */

  function fillSubjects() {
    for (const sel of document.querySelectorAll("select.subj")) {
      let html = '<option value="">-</option>';
      if (MODE === "mock") html += '<optgroup label="고1 통합"><option>통합사회</option><option>통합과학</option></optgroup>';
      for (const [area, list] of Object.entries(D.exam.inquiry)) {
        html += `<optgroup label="${area}">` + list.map((s) => `<option>${s}</option>`).join("") + "</optgroup>";
      }
      sel.innerHTML = html;
    }
  }

  function readForm() {
    const f = new FormData($("#scoreForm"));
    if (MODE === "mock") return readMock(f);
    const v = (k) => { const x = f.get(k); return x === null || x === "" ? null : x; };
    const n = (k) => { const x = v(k); return x === null ? null : Number(x); };
    const st = {
      korean: { choice: v("korean.choice"), std: n("korean.std"), pct: n("korean.pct"), grade: n("korean.grade") },
      math: { choice: v("math.choice"), std: n("math.std"), pct: n("math.pct"), grade: n("math.grade") },
      english: { grade: n("english.grade") },
      history: { grade: n("history.grade") },
      inquiry: [0, 1].map((i) => {
        const subject = v(`inq${i}.subject`);
        return subject ? { subject, area: subjArea[subject], std: n(`inq${i}.std`), pct: n(`inq${i}.pct`), grade: n(`inq${i}.grade`) } : null;
      }).filter(Boolean),
    };
    return st;
  }

  // 2028 수능(2022 개정 교육과정): 국어·수학 공통, 탐구는 통합사회·통합과학 고정
  function readMock(f) {
    const v = (k) => { const x = f.get(k); return x === null || x === "" ? null : x; };
    const n = (k) => { const x = v(k); return x === null ? null : Number(x); };
    // 모두 같은 과목을 보므로 사탐·과탐 구분이 없고, 과탐·사탐 가산점도 붙지 않는다(area "통합")
    const inq = [["soc", "통합사회"], ["sci", "통합과학"]]
      .map(([k, subject]) => (n(`${k}.pct`) === null && n(`${k}.std`) === null ? null
        : { subject, area: "통합", choice: "통합", std: n(`${k}.std`), pct: n(`${k}.pct`), grade: n(`${k}.grade`) }))
      .filter(Boolean);
    return {
      year: v("year"),
      korean: { choice: "공통", std: n("korean.std"), pct: n("korean.pct"), grade: n("korean.grade") },
      math: { choice: "공통", std: n("math.std"), pct: n("math.pct"), grade: n("math.grade") },
      english: { grade: n("english.grade") },
      history: { grade: n("history.grade") },
      inquiry: inq,
    };
  }

  // 저장된 입력값 → 엔진에 넣을 성적
  function toStudent(saved) {
    if (!saved) return null;
    return MODE === "mock" ? window.UnionCorrection.project(saved, D.correction) : saved;
  }

  function writeForm(st) {
    if (!st) return;
    const set = (k, val) => { const el = $(`[name="${k}"]`); if (el && val !== null && val !== undefined) el.value = val; };
    for (const a of ["korean", "math"]) for (const k of ["choice", "std", "pct", "grade"]) set(`${a}.${k}`, st[a] && st[a][k]);
    set("english.grade", st.english && st.english.grade);
    set("history.grade", st.history && st.history.grade);
    set("year", st.year);
    if (MODE === "mock") for (const x of st.inquiry || []) { const k = x.subject === "통합사회" ? "soc" : "sci"; set(`${k}.std`, x.std); set(`${k}.pct`, x.pct); set(`${k}.grade`, x.grade); }
    (st.inquiry || []).forEach((s, i) => { for (const k of ["subject", "std", "pct", "grade"]) set(`inq${i}.${k}`, s[k]); });
  }

  function hasScores(st) {
    return !!(st && (st.korean.std || st.korean.pct || st.math.std || st.math.pct || st.inquiry.length));
  }

  // 1·2학년: 학평 → 예상 수능 보정 결과 표
  function renderProjection() {
    const el = $("#projection");
    if (!el) return;
    if (!student || !hasScores(student)) { el.hidden = true; return; }
    const row = (name, s) => (s && s.pct !== undefined && s.pct !== null
      ? `<tr><th>${name}</th><td>${s.fromStd ?? "-"}</td><td>${s.viaStd ? `<span class="est" title="백분위를 넣지 않아 표준점수로 추정">약 ${s.fromPct}</span>` : (s.fromPct ?? "-")}</td><td>${s.pct}<span class="drop"> ${s.drop >= 0 ? "−" + s.drop : "+" + (-s.drop)}</span></td><td>${s.std}</td><td>${s.grade}</td></tr>` : "");
    el.hidden = false;
    el.querySelector("tbody").innerHTML = row("국어", student.korean) + row("수학", student.math)
      + (student.inquiry || []).map((s, i) => row(s.subject, s)).join("");
  }

  // 1·2학년(2028 수능)은 선택과목이 없어 2027 선택과목 조건(미적·과탐 지정 등)을 적용하지 않는다
  function computeFor(u, univ) {
    const r = E.compute(u, univ, student, D.exam);
    if (MODE === "mock") { r.eligible = true; r.reasons = []; }
    return r;
  }

  /* ---------- 필터 ---------- */

  const state = Object.assign(
    { q: "", guns: [], group: "", catGroup: "", cat: "", sort: "univ", eligible: true, special: false, tiers: [] },
    store.get(K("filters")) || {}
  );
  // 예전 버전에서 잘못 저장된 값 정리(판정 칩을 누르면 빈 군 값이 들어가던 문제)
  state.guns = (state.guns || []).filter((g) => ["가", "나", "다", "군외"].includes(g));
  state.tiers = (state.tiers || []).filter((t) => ["안정", "적정", "소신", "위험", "무모", "불가"].includes(t));
  let saved = store.get(K("scores"));
  let student = toStudent(saved);
  let shown = PAGE;

  function initFilters() {
    const groups = [...new Set(D.groups.map((g) => g.group))];
    $("#fGroup").innerHTML += groups.map((g) => `<option>${g}</option>`).join("");
    $("#fCatGroup").innerHTML += D.catGroups.map((g) => `<option>${g}</option>`).join("");
    fillCats();
    $("#q").value = state.q;
    $("#fGroup").value = state.group;
    $("#fCatGroup").value = state.catGroup;
    fillCats();
    $("#fCat").value = state.cat;
    $("#fSort").value = state.sort;
    $("#fEligible").checked = state.eligible;
    $("#fSpecial").checked = state.special;
    for (const b of document.querySelectorAll(".chip[data-gun]")) b.setAttribute("aria-pressed", state.guns.includes(b.dataset.gun));
  }

  function fillCats() {
    const g = $("#fCatGroup").value;
    const list = D.categories.filter((c) => !g || c.group === g);
    $("#fCat").innerHTML = '<option value="">전체 학과</option>' + list.map((c) => `<option value="${c.code}">${c.name}</option>`).join("");
  }

  const groupIds = {};
  for (const g of D.groups) (groupIds[g.group] ||= new Set());
  for (const g of D.groups) for (const id of g.ids) groupIds[g.group].add(id);

  /* ---------- 결과 계산 ---------- */

  const perfectCache = new Map();
  function perfect(u) {
    const k = `${u.u}|${u.i}`;
    if (!perfectCache.has(k)) perfectCache.set(k, E.perfectScore(u, D.univs[u.u], D.exam));
    return perfectCache.get(k);
  }

  function rows() {
    const words = state.q.trim().split(/\s+/).filter(Boolean); // 띄어 쓴 낱말은 모두 들어 있어야 함
    const out = [];
    for (const u of D.units) {
      const univ = D.univs[u.u];
      if (state.group === "메디컬") { if (!MED_CATS.has(u.cat)) continue; }
      else if (state.group && !(groupIds[state.group] && groupIds[state.group].has(u.u))) continue;
      if (state.cat && u.cat !== state.cat) continue;
      if (!state.cat && state.catGroup && catGroup[u.cat] !== state.catGroup) continue;
      if (words.length) {
        const hay = (univ.name + u.c + u.n + (u.cp || "") + (catName[u.cat] || "")).replace(/\s+/g, "");
        if (!words.every((w) => hay.includes(w))) continue;
      }
      // 군별로 한 줄씩
      const byGun = new Map();
      for (const t of u.q) {
        if (!state.special && t.s) continue;
        const g = t.g || "?";
        if (state.guns.length && !state.guns.includes(g)) continue;
        if (!byGun.has(g)) byGun.set(g, { n: 0, tracks: [] });
        const x = byGun.get(g); x.n += t.n; x.tracks.push(t.t + (t.s ? "(특별)" : ""));
      }
      if (!byGun.size) continue;
      let r = null;
      if (hasScores(student)) {
        r = computeFor(u, univ);
        if (state.eligible && !r.eligible) continue;
      }
      const v = r && r.eligible ? E.verdict(student, u, univ, VCTX) : null;
      if (state.tiers.length && !(v && state.tiers.includes(v.tier))) continue;
      for (const [g, x] of byGun) out.push({ u, univ, gun: g, quota: x.n, tracks: x.tracks, r, v });
    }
    if (state.sort === "verdict") {
      const pr = (row) => (row.v ? row.v.prob : -1);
      out.sort((a, b) => pr(b) - pr(a));
    } else if (state.sort === "ratio") {
      const ratio = (row) => (row.r && row.r.score !== null ? row.r.score / (perfect(row.u) || 1) : -1);
      out.sort((a, b) => ratio(b) - ratio(a));
    } else if (state.sort === "quota") out.sort((a, b) => b.quota - a.quota);
    else out.sort((a, b) => a.univ.order - b.univ.order || a.univ.name.localeCompare(b.univ.name, "ko") || a.u.i - b.u.i);
    return out;
  }

  /* ---------- 그리기 ---------- */

  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fmt = (x) => (Math.round(x * 10) / 10).toLocaleString("ko-KR", { maximumFractionDigits: 1 });

  function scoreCell(row) {
    const r = row.r;
    if (!r) return '<span class="of">성적 입력 필요</span>';
    if (r.error) return `<span class="of">${esc(r.error)}</span>`;
    const pf = perfect(row.u);
    const ratio = pf ? Math.max(0, Math.min(1, r.score / pf)) : 0;
    const tags = r.flags.length ? `<span class="tag warn" title="${esc(r.flags.join(" · "))}">추정</span>` : "";
    return `<b>${fmt(r.score)}</b> <span class="of">/ ${pf ? fmt(pf) : "-"}</span> ${tags}
      <div class="bar" aria-hidden="true"><i style="width:${(ratio * 100).toFixed(1)}%"></i></div>`;
  }

  const TIER_CLASS = { "안정": "t1", "적정": "t2", "소신": "t3", "위험": "t4", "무모": "t5", "불가": "t6" };

  function verdictCell(row) {
    if (row.r && !row.r.eligible) return `<span class="tier t7">지원불가</span><div class="of">${esc(row.r.reasons.join(", "))}</div>`;
    if (!row.r) return "";
    if (!row.u.ct || !row.u.ct.length) return '<span class="of">합격선 자료 없음</span>';
    const v = row.v;
    if (!v) return '<span class="of">국·수·탐 2과목 점수 필요</span>';
    return `<span class="tier ${TIER_CLASS[v.tier]}">${v.tier}</span>${cutLine(v)}`;
  }

  // 가장 최근 학년도 합격선을 그 대학 환산점수로 바꾼 값과 내 환산점수 차이
  function cutLine(v) {
    const latest = Math.max(...v.detail.map((d) => d.year));
    const ds = v.detail.filter((d) => d.year === latest);
    if (!ds.length) return "";
    const R = ds.reduce((a, d) => a + d.R, 0) / ds.length;
    const d = v.M - R;
    const label = ds[0].label || "합격선";
    return `<div class="cut"><span>${String(latest).slice(2)}학년도 ${label}</span><span>환산 ${fmt(R)} <b>(${d >= 0 ? "+" : ""}${fmt(d)})</b></span></div>`;
  }


  /* ---------- 모의지원 (가·나·다군 하나씩, 이 브라우저에만 저장) ---------- */

  const GUNS = ["가", "나", "다"];
  const unitByKey = new Map(D.units.map((u) => [`${u.u}|${u.i}`, u]));
  let picks = store.get(K("picks")) || {};

  function pickButton(row) {
    if (!GUNS.includes(row.gun)) return "";
    const key = `${row.u.u}|${row.u.i}`;
    const on = picks[row.gun] === key;
    return `<button type="button" class="pick${on ? " on" : ""}" data-gun="${row.gun}" data-key="${key}" aria-pressed="${on}">${on ? "담김" : row.gun + "군 담기"}</button>`;
  }

  function renderPicks() {
    const el = $("#picks");
    el.innerHTML = GUNS.map((g) => {
      const u = unitByKey.get(picks[g]);
      if (!u) return `<div class="slot empty"><div class="slot-gun">${g}군</div><div class="of">검색 결과에서 "${g}군 담기"를 누르세요</div></div>`;
      const univ = D.univs[u.u];
      let score = "", tier = "", cut = "";
      if (hasScores(student)) {
        const r = computeFor(u, univ);
        if (!r.eligible) tier = '<span class="tier t7">지원불가</span>';
        else {
          const v = E.verdict(student, u, univ, VCTX);
          if (v) { tier = `<span class="tier ${TIER_CLASS[v.tier]}">${v.tier}</span>`; cut = cutLine(v).replace('class="cut"', 'class="cut slot-cut"'); }
          if (r.score !== null) score = `<span class="of">환산 ${fmt(r.score)}</span>`;
        }
      }
      return `<div class="slot"><div class="slot-gun">${g}군</div>
        <div class="u-name">${esc(univ.name)}${u.cp ? ` <span class="tag camp">${esc(u.cp)}</span>` : ""}</div><div class="u-unit">${esc(u.n)}</div>
        <div class="slot-foot">${tier} ${score}<button type="button" class="unpick" data-gun="${g}">빼기</button></div>${cut}</div>`;
    }).join("");
  }

  function setPick(gun, key) {
    if (picks[gun] === key) delete picks[gun]; else picks[gun] = key;
    store.set(K("picks"), picks);
    renderPicks(); render();
  }

  function render() {
    const list = rows();
    const el = $("#results");
    $("#count").textContent = `${list.length.toLocaleString("ko-KR")}개 모집단위`;
    if (!list.length) {
      el.innerHTML = '<li class="empty">조건에 맞는 모집단위가 없습니다.</li>';
      $("#more").hidden = true;
      return;
    }
    const head = '<li class="row head"><span>대학 · 모집단위</span><span class="gun">군</span><span class="quota">인원</span><span>환산점수</span><span class="verdict">판정</span></li>';
    el.innerHTML = head + list.slice(0, shown).map((row) => {
      const u = row.u;
      const meta = `${row.gun === "군외" ? "군외" : row.gun + "군"} · ${row.quota}명`;
      return `<li class="row">
        <div class="who"><div class="u-name">${esc(row.univ.name)}${u.cp ? ` <span class="tag camp">${esc(u.cp)}</span>` : ""}</div>
          <div class="u-unit">${esc(u.n)}${u.p ? ' <span class="tag">실기</span>' : ""}</div>
          <div class="u-col">${esc([u.c, catName[u.cat]].filter(Boolean).join(" · "))}${state.special ? " · " + esc(row.tracks.join(", ")) : ""}</div></div>
        <span class="meta">${meta}</span>
        <span class="gun">${esc(row.gun)}</span>
        <span class="quota">${row.quota}</span>
        <div class="score">${scoreCell(row)}</div>
        <div class="verdict">${verdictCell(row)}${pickButton(row)}</div>
      </li>`;
    }).join("");
    $("#more").hidden = list.length <= shown;
  }

  function saveFilters() { store.set(K("filters"), state); }
  function update() { shown = PAGE; saveFilters(); render(); }

  /* ---------- 이벤트 ---------- */

  function bind() {
    $("#scoreForm").addEventListener("submit", (e) => {
      e.preventDefault();
      saved = readForm();
      student = toStudent(saved);
      store.set(K("scores"), saved);
      renderProjection();
      update(); renderPicks();
      $("#results").scrollIntoView({ behavior: "smooth", block: "start" });
    });
    $("#clearScores").addEventListener("click", () => {
      $("#scoreForm").reset(); saved = null; student = null; store.del(K("scores")); renderProjection(); update();
    });
    $("#toggleScores").addEventListener("click", () => {
      const p = $("#scorePanel"); p.hidden = !p.hidden;
      $("#toggleScores").setAttribute("aria-expanded", String(!p.hidden));
    });
    let t;
    $("#q").addEventListener("input", (e) => { clearTimeout(t); t = setTimeout(() => { state.q = e.target.value; update(); }, 150); });
    $("#fGroup").addEventListener("change", (e) => { state.group = e.target.value; update(); });
    $("#fCatGroup").addEventListener("change", (e) => { state.catGroup = e.target.value; state.cat = ""; fillCats(); update(); });
    $("#fCat").addEventListener("change", (e) => { state.cat = e.target.value; update(); });
    $("#fSort").addEventListener("change", (e) => { state.sort = e.target.value; update(); });
    $("#fEligible").addEventListener("change", (e) => { state.eligible = e.target.checked; update(); });
    $("#fSpecial").addEventListener("change", (e) => { state.special = e.target.checked; update(); });
    for (const b of document.querySelectorAll(".chip[data-gun]")) {
      b.addEventListener("click", () => {
        const g = b.dataset.gun;
        state.guns = state.guns.includes(g) ? state.guns.filter((x) => x !== g) : [...state.guns, g];
        b.setAttribute("aria-pressed", state.guns.includes(g));
        update();
      });
    }
    $("#more").addEventListener("click", () => { shown += PAGE; render(); });
    $("#results").addEventListener("click", (e) => {
      const b = e.target.closest("button.pick");
      if (b) setPick(b.dataset.gun, b.dataset.key);
    });
    $("#picks").addEventListener("click", (e) => {
      const b = e.target.closest("button.unpick");
      if (b) { delete picks[b.dataset.gun]; store.set(K("picks"), picks); renderPicks(); render(); }
    });
    for (const b of document.querySelectorAll(".tchip")) {
      b.setAttribute("aria-pressed", state.tiers.includes(b.dataset.tier));
      b.addEventListener("click", () => {
        const t = b.dataset.tier;
        state.tiers = state.tiers.includes(t) ? state.tiers.filter((x) => x !== t) : [...state.tiers, t];
        b.setAttribute("aria-pressed", state.tiers.includes(t));
        update();
      });
    }
  }

  fillSubjects();
  renderProjection();
  if (MODE === "mock") { state.eligible = false; const t = $("#fEligible"); if (t) t.closest("label").style.display = "none"; }
  writeForm(saved);
  initFilters();
  bind();
  $("#notice").textContent = MODE === "mock"
    ? "학평 성적을 N수생이 들어오는 실제 수능 기준으로 보정해 계산합니다. 대학별 반영 비율은 2028학년도 요강이 나오기 전이라 2027학년도 기준이며, 선택과목 조건은 적용하지 않습니다."
    : D.exam.provisional
      ? "수능 성적 발표 전이라 표준점수 최고점과 탐구 변환표준점수는 임시값을 씁니다. 판정은 지난 입시 합격선을 각 대학 환산 방식으로 계산해 내 환산점수와 비교한 참고용입니다."
      : "2027학년도 수능 채점 결과(표준점수 최고점·도수분포·영어 등급 비율)를 반영했습니다. 탐구 변환표준점수는 대학 발표 전이라 백분위로 추정합니다. 판정은 지난 입시 합격선을 각 대학 환산 방식으로 계산해 내 환산점수와 비교한 참고용입니다.";
  if (hasScores(student)) $("#scorePanel").hidden = false;
  renderPicks();
  render();
})();
