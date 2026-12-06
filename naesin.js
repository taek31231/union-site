/* uniON · 2028 수시 내신 등급 변환 */
(function () {
  "use strict";
  const DATA = (window.SUSI && window.SUSI.univs) || [];
  const GROUPS = ["국어", "수학", "영어", "한국사", "사회", "과학", "기타"];
  const SEMS = ["1-1", "1-2", "2-1", "2-2", "3-1"];
  const QUICK_CR = { 국어: 16, 수학: 16, 영어: 16, 한국사: 6, 사회: 16, 과학: 16, 기타: 8 };
  const PRESET = {
    "1-1": [["국어", "공통국어1", 4], ["수학", "공통수학1", 4], ["영어", "공통영어1", 4], ["한국사", "한국사1", 3], ["사회", "통합사회1", 4], ["과학", "통합과학1", 4], ["과학", "과학탐구실험1", 1, true]],
    "1-2": [["국어", "공통국어2", 4], ["수학", "공통수학2", 4], ["영어", "공통영어2", 4], ["한국사", "한국사2", 3], ["사회", "통합사회2", 4], ["과학", "통합과학2", 4], ["과학", "과학탐구실험2", 1, true]],
    "2-1": [["국어", "문학", 4], ["수학", "대수", 4], ["영어", "영어Ⅰ", 4], ["사회", "사회 선택", 3], ["과학", "과학 선택", 3], ["기타", "제2외국어 등", 2]],
    "2-2": [["국어", "독서와 작문", 4], ["수학", "미적분Ⅰ", 4], ["영어", "영어Ⅱ", 4], ["사회", "사회 선택", 3], ["과학", "과학 선택", 3], ["기타", "정보 등", 2]],
    "3-1": [["국어", "국어 선택", 4], ["수학", "수학 선택", 4], ["영어", "영어 선택", 4], ["사회", "사회 선택", 3], ["과학", "과학 선택", 3]],
  };

  /* ---------- 5등급 → 9등급 환산 ---------- */
  const C5 = [0, 10, 34, 66, 90, 100];
  const C9 = [0, 4, 11, 23, 40, 60, 77, 89, 96, 100];
  function g9(p) { // 백분위(상위 %) → 9등급제 연속값 (구간 가운데 = 정수 등급)
    for (let k = 1; k <= 9; k++) if (p <= C9[k] || k === 9) return k - 0.5 + (p - C9[k - 1]) / (C9[k] - C9[k - 1]);
  }
  function lerpGrade(gr, f) { // 소수 등급은 이웃 정수 등급 값을 선형 보간
    const a = Math.max(1, Math.min(5, Math.floor(gr))), b = Math.min(5, a + 1), t = Math.max(0, Math.min(1, gr - a));
    return f(a) * (1 - t) + f(b) * t;
  }
  const nineMid = gr => lerpGrade(gr, g => g9((C5[g - 1] + C5[g]) / 2));
  const nineLo = gr => Math.max(1, lerpGrade(gr, g => g9(C5[g - 1])));
  const nineHi = gr => Math.min(9, lerpGrade(gr, g => g9(C5[g])));

  /* ---------- 상태 ---------- */
  const KEY = "union-naesin-v1";
  let S = { mode: "quick", quick: {}, subj: {}, sem: "1-1", univ: null, showEtc: false };
  try { const s = JSON.parse(localStorage.getItem(KEY) || "null"); if (s) S = Object.assign(S, s); } catch (e) { /* 저장소 없음 */ }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* 무시 */ } }
  SEMS.forEach(s => { if (!S.subj[s]) S.subj[s] = []; });

  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const f2 = x => (Math.round(x * 100) / 100).toFixed(2);
  const f1 = x => (Math.round(x * 10) / 10).toFixed(1);

  /* ---------- 입력 → 과목 목록 ---------- */
  function subjects() {
    if (S.mode === "quick") {
      return GROUPS.map(g => {
        const q = S.quick[g] || {}; const gr = parseFloat(q.gr); const cr = parseFloat(q.cr);
        return gr >= 1 && gr <= 5 ? { sem: null, g, name: g + " 평균", cr: cr > 0 ? cr : QUICK_CR[g], gr } : null;
      }).filter(Boolean);
    }
    const out = [];
    SEMS.forEach(s => S.subj[s].forEach(r => {
      const gr = parseInt(r.gr, 10); const cr = parseFloat(r.cr);
      out.push({ sem: s, g: r.g, name: r.name, cr: cr > 0 ? cr : 0, gr: gr >= 1 && gr <= 5 ? gr : null, ach: r.ach || "" });
    }));
    return out;
  }

  /* ---------- 대학별 계산 ---------- */
  function metrics(list, w) { // 가중 평균: 5등급, 9등급 대표·하한·상한, 환산점수
    let W = 0; const m = { g5: 0, mid: 0, lo: 0, hi: 0, pt: 0 };
    list.forEach(x => { const k = w(x); W += k; m.g5 += k * x.gr; m.mid += k * nineMid(x.gr); m.lo += k * nineLo(x.gr); m.hi += k * nineHi(x.gr); m.pt += k * (x.pt || 0); });
    if (!W) return null;
    Object.keys(m).forEach(k => m[k] /= W); m.n = list.length; m.cr = list.reduce((a, x) => a + (x.cr || 0), 0);
    return m;
  }
  function combine(parts, weights) { // {key: metrics}, {key: weight}
    let W = 0; const m = { g5: 0, mid: 0, lo: 0, hi: 0, pt: 0, n: 0, cr: 0 };
    Object.keys(parts).forEach(k => { const p = parts[k]; const w = +weights[k] || 0; if (!p || !w) return; W += w; ["g5", "mid", "lo", "hi", "pt"].forEach(f => m[f] += w * p[f]); m.n += p.n; m.cr += p.cr; });
    if (!W) return null; ["g5", "mid", "lo", "hi", "pt"].forEach(f => m[f] /= W); return m;
  }
  function tablePt(table, gr) {
    if (!table) return 0;
    const v = g => { const x = parseFloat(table[String(g)]); return isFinite(x) ? x : 0; };
    return lerpGrade(gr, v);
  }
  function calcScore(calc, subs) {
    const inGroup = x => calc.groups === "all" || !calc.groups || (Array.isArray(calc.groups) && calc.groups.indexOf(x.g) >= 0);
    let list = subs.filter(x => x.gr != null && inGroup(x)).map(x => Object.assign({}, x, { pt: tablePt(calc.table, x.gr) }));
    if (!list.length) return null;
    const pick = calc.pick || "all";
    const w = calc.unitWeighted === false ? () => 1 : x => x.cr || 1;
    const best = (arr, n) => arr.slice().sort((a, b) => a.gr - b.gr || b.cr - a.cr).slice(0, n);
    const flags = [];
    if (pick.topN) { list = best(list, pick.topN); }
    else if (pick.perGroupTopN) {
      const by = {}; list.forEach(x => (by[x.g] = by[x.g] || []).push(x));
      list = [].concat.apply([], Object.keys(by).map(g => best(by[g], pick.perGroupTopN)));
    }
    if ((pick.topN || pick.perGroupTopN) && S.mode === "quick") flags.push("간단 입력에서는 교과 평균을 한 과목처럼 다뤄 상위 과목 선택이 정확하지 않습니다.");
    let m;
    if (calc.groupWeights && Object.keys(calc.groupWeights).length) {
      const parts = {}; Object.keys(calc.groupWeights).forEach(g => { parts[g] = metrics(list.filter(x => g.split("·").indexOf(x.g) >= 0), w); });
      m = combine(parts, calc.groupWeights);
    } else if (calc.yearWeights && Object.keys(calc.yearWeights).length && S.mode === "detail") {
      const parts = {}; Object.keys(calc.yearWeights).forEach(y => { parts[y] = metrics(list.filter(x => x.sem && x.sem[0] === y), w); });
      m = combine(parts, calc.yearWeights);
    } else {
      if (calc.yearWeights && Object.keys(calc.yearWeights).length) flags.push("학년별 반영 비율은 과목별 입력에서만 적용됩니다.");
      m = metrics(list, w);
    }
    if (m) m.flags = flags;
    return m;
  }

  function describe(calc) {
    const parts = [];
    parts.push(calc.groups === "all" || !calc.groups ? "석차등급이 나오는 전 과목" : calc.groups.join("·"));
    const p = calc.pick || "all";
    if (p.topN) parts.push(`상위 ${p.topN}과목`);
    else if (p.perGroupTopN) parts.push(`교과별 상위 ${p.perGroupTopN}과목`);
    parts.push(calc.unitWeighted === false ? "과목 수 평균" : "학점(이수단위) 가중");
    if (calc.yearWeights) parts.push("학년 비율 " + Object.keys(calc.yearWeights).map(y => `${y}학년 ${calc.yearWeights[y]}`).join(" : "));
    if (calc.groupWeights) parts.push("교과 비율 " + Object.keys(calc.groupWeights).map(g => `${g} ${calc.groupWeights[g]}`).join(" : "));
    return parts.join(" · ");
  }

  /* ---------- 렌더: 입력 ---------- */
  function renderQuick() {
    $("#quick-grid").innerHTML = GROUPS.map(g => {
      const q = S.quick[g] || {};
      return `<label class="qf"><span>${g}</span>
        <input inputmode="decimal" data-q="${g}" data-k="gr" value="${esc(q.gr)}" placeholder="등급" aria-label="${g} 평균등급">
        <input inputmode="numeric" data-q="${g}" data-k="cr" value="${esc(q.cr)}" placeholder="${QUICK_CR[g]}학점" aria-label="${g} 학점"></label>`;
    }).join("");
  }
  function renderSemTabs() {
    $("#sem-tabs").innerHTML = SEMS.map(s => {
      const n = S.subj[s].length;
      return `<button class="chip" type="button" role="tab" data-sem="${s}" aria-selected="${s === S.sem}" aria-pressed="${s === S.sem}">${s.replace("-", "학년 ")}학기${n ? ` <small>${n}</small>` : ""}</button>`;
    }).join("");
  }
  function renderRows() {
    const rows = S.subj[S.sem];
    const opt = (arr, v) => arr.map(a => `<option value="${a[0]}"${String(a[0]) === String(v) ? " selected" : ""}>${a[1]}</option>`).join("");
    $("#subj-body").innerHTML = rows.length ? rows.map((r, i) => `<tr data-i="${i}">
      <td><select data-k="g" aria-label="교과">${opt(GROUPS.map(g => [g, g]), r.g)}</select></td>
      <td><input data-k="name" value="${esc(r.name)}" aria-label="과목명"></td>
      <td><input data-k="cr" inputmode="numeric" value="${esc(r.cr)}" class="num" aria-label="학점"></td>
      <td><select data-k="gr" aria-label="석차등급">${opt([["", "–"], [1, "1"], [2, "2"], [3, "3"], [4, "4"], [5, "5"]], r.gr)}</select></td>
      <td><select data-k="ach" aria-label="성취도">${opt([["", "-"], ["A", "A"], ["B", "B"], ["C", "C"], ["D", "D"], ["E", "E"]], r.ach)}</select></td>
      <td><button class="x" type="button" data-del="${i}" aria-label="삭제">×</button></td></tr>`).join("")
      : `<tr><td colspan="6" class="empty">아직 과목이 없습니다. '기본 과목 채우기'를 누르거나 과목을 추가하세요.</td></tr>`;
  }
  function renderMine() {
    const subs = subjects().filter(x => x.gr != null);
    if (!subs.length) { $("#mine").innerHTML = `<p class="hint">등급을 입력하면 평균이 여기에 나옵니다.</p>`; return; }
    const all = metrics(subs, x => x.cr || 1);
    const core = metrics(subs.filter(x => ["국어", "수학", "영어", "사회", "과학", "한국사"].indexOf(x.g) >= 0), x => x.cr || 1);
    const box = (t, m) => m ? `<div class="stat"><span class="stat-l">${t}</span><b>${f2(m.g5)}</b><span class="stat-s">9등급제 약 ${f1(m.mid)} <small>(${f1(m.lo)}~${f1(m.hi)})</small></span></div>` : "";
    $("#mine").innerHTML = `<div class="stats">${box("전 과목 평균(5등급)", all)}${box("국·수·영·한·사·과", core)}</div>`;
  }

  /* ---------- 렌더: 대학 ---------- */
  function label(u) { return u.name + (u.campus ? ` (${u.campus})` : ""); }
  function renderList() {
    const q = $("#uq").value.trim().replace(/\s+/g, "");
    const hit = u => !q || (u.name + (u.campus || "") + (u.tier || "") + (u.region || "") + u.jeonhyeong.map(j => j.name).join("")).replace(/\s+/g, "").indexOf(q) >= 0
      || (q === "교대" && /교육대학교/.test(u.name));
    const list = DATA.filter(hit);
    $("#univ-count").textContent = `${DATA.length}개 대학`;
    $("#univ-list").innerHTML = list.length ? list.map(u => `<button class="chip${u.jonghapOnly ? " jo" : ""}" type="button" role="listitem" data-u="${u.id}" aria-pressed="${S.univ === u.id}">${esc(label(u))}</button>`).join("")
      : `<p class="hint">검색 결과가 없습니다.</p>`;
  }
  function seatsTxt(j) {
    const a = j.seats, b = j.seatsOut;
    if (a == null && !b) return "-";
    if (a && b) return `${a}<small> + 정원외 ${b}</small>`;
    if (!a && b) return `<small>정원외</small> ${b}`;
    return String(a);
  }

  /* ---------- 2025 수시 결과 비교 ---------- */
  const TIER = { 안정: "t1", 적정: "t3", 소신: "t4", 어려움: "t6" };
  function judge(m, cut) {
    if (!m || cut == null) return null;
    const lo = m.mid - (m.mid - m.lo) / 2, hi = m.mid + (m.hi - m.mid) / 2; // 극단 범위의 가운데 절반
    if (hi <= cut) return "안정";
    if (m.mid <= cut) return "적정";
    if (lo <= cut) return "소신";
    return "어려움";
  }
  function bar(m, g50, g70) {
    const MAX = 6, x = v => Math.max(0, Math.min(100, (v - 1) / (MAX - 1) * 100));
    if (!m) return "";
    const lo = m.mid - (m.mid - m.lo) / 2, hi = m.mid + (m.hi - m.mid) / 2;
    return `<span class="gbar" aria-hidden="true">
      <i class="gb-full" style="left:${x(m.lo)}%;width:${Math.max(1, x(m.hi) - x(m.lo))}%"></i>
      <i class="gb-core" style="left:${x(lo)}%;width:${Math.max(1, x(hi) - x(lo))}%"></i>
      <i class="gb-mid" style="left:${x(m.mid)}%"></i>
      ${g50 != null ? `<i class="gb-cut c50" style="left:${x(g50)}%"></i>` : ""}
      ${g70 != null ? `<i class="gb-cut" style="left:${x(g70)}%"></i>` : ""}</span>`;
  }
  // 학과 검색: 다시 그리지 않고 행만 숨긴다(다시 그리면 한글 조합 입력이 깨짐)
  function filterRes() {
    const q = (S.rq || "").replace(/\s+/g, ""); let any = false;
    document.querySelectorAll("#result .res-g").forEach(g => {
      let vis = 0;
      g.querySelectorAll("tbody tr").forEach(tr => { const ok = !q || tr.dataset.k.indexOf(q) >= 0; tr.hidden = !ok; if (ok) vis++; });
      g.hidden = !vis; if (vis) any = true;
    });
    const em = $("#rq-empty"); if (em) em.hidden = any || !document.querySelector("#result .res-g");
  }
  function renderResults(u, subs) {
    const R = u.results; if (!R || !R.rows || !R.rows.length) return "";
    const has = subs.some(x => x.gr != null);
    const js = u.jeonhyeong || [];
    const allM = has ? metrics(subs.filter(x => x.gr != null), x => x.cr || 1) : null;
    let h = `<h3>${R.year}학년도 수시 결과와 비교</h3>
      <p class="hint">최종등록자 교과 등급 50%·70% 컷(9등급제)입니다. 막대: 옅은 칸은 내 9등급 환산의 가능 범위, 진한 칸은 판정에 쓰는 가운데 범위, 세로선은 70% 컷(점선 50% 컷). 왼쪽일수록 좋은 등급입니다.${R.basis ? ` 등급 기준: ${esc(R.basis)}.` : ""}</p>
      <input id="rq" type="search" placeholder="학과 이름으로 찾기" value="${esc(S.rq || "")}" aria-label="학과 검색"><p class="hint" id="rq-empty" hidden>찾는 학과가 없습니다.</p>`;
    R.jh.forEach((g, gi) => {
      const rows = R.rows.filter(r => r[0] === gi);
      if (!rows.length) return;
      const j28 = g.jh2028 ? js.find(j => j.name === g.jh2028) : null;
      const calc = j28 && j28.calc && u.calc ? u.calc[j28.calc] : null;
      const m = has ? (calc ? calcScore(calc, subs) : allM) : null;
      const isG = g.type === "교과";
      const hasAvg = rows.some(r => r[7] != null);
      const minTxt = j28 ? (j28.min && j28.min.length ? j28.min.join(" / ") : "없음") : null;
      h += `<div class="res-g"><div class="res-h"><b>${esc(g.name)}</b> <span class="ty ty-${esc(g.type)}">${esc(g.type)}</span>
        ${j28 ? `<span class="hint">→ 2028 ${esc(j28.name)}</span>` : `<span class="hint">2028 대응 전형 없음</span>`}</div>
        ${minTxt ? `<p class="res-min"><b>2028 수능최저</b> ${esc(minTxt)}</p>` : ""}
        ${g.basis ? `<p class="hint">등급 기준: ${esc(g.basis)}</p>` : ""}
        ${m ? `<p class="hint">내 9등급 환산(${calc ? "이 전형 반영 방식" : "전 과목"}): 대표 ${f2(m.mid)}, 판정 범위 ${f2(m.mid - (m.mid - m.lo) / 2)}~${f2(m.mid + (m.hi - m.mid) / 2)}</p>` : ""}
        ${!isG ? `<p class="hint">학생부종합전형은 서류를 정성평가하므로 등급은 참고만 하세요. 판정을 내지 않습니다.</p>` : ""}
        <div class="table-wrap"><table class="res"><thead><tr><th>모집단위</th><th>인원</th><th>경쟁률</th><th>충원</th>${hasAvg ? "<th>평균</th>" : ""}<th>50%</th><th>70%</th>${m ? "<th>내 위치</th>" : ""}</tr></thead><tbody>`;
      h += rows.map(r => {
        const [, unit, seats, comp, fill, g50, g70, avg] = r;
        const cut = g70 != null ? g70 : avg != null ? avg : null;
        const t = isG ? judge(m, cut) : null;
        const n = v => v == null ? "-" : v;
        return `<tr data-k="${esc(String(unit).replace(/\s+/g, ""))}"><td>${esc(unit)}</td><td class="num" data-l="인원">${n(seats)}</td><td class="num" data-l="경쟁률">${n(comp)}</td><td class="num" data-l="충원">${n(fill)}</td>
          ${hasAvg ? `<td class="num" data-l="평균">${n(avg)}</td>` : ""}<td class="num" data-l="50% 컷">${n(g50)}</td><td class="num" data-l="70% 컷"><b>${n(g70)}</b></td>
          ${m ? `<td class="pos" data-l="내 위치"><div class="posw">${bar(m, g50, g70 != null ? g70 : avg)}${t ? `<span class="tier ${TIER[t]}">${t}</span>` : ""}</div></td>` : ""}</tr>`;
      }).join("");
      h += `</tbody></table></div></div>`;
    });
    h += `<p class="hint">2025학년도 결과는 9등급제 학생들의 성적이고, 내 값은 5등급제를 환산한 추정치입니다. 모집단위·전형이 바뀐 곳이 있고, 수능최저 충족 여부가 합격을 크게 가르니 참고용으로만 보세요.</p>`;
    return h;
  }

  function renderResult() {
    const box = $("#result"); const u = DATA.find(x => x.id === S.univ);
    if (!u) { box.hidden = true; return; }
    box.hidden = false;
    const subs = subjects();
    const js = u.jeonhyeong || [];
    const main = js.filter(j => j.type !== "기타"), etc = js.filter(j => j.type === "기타");
    const shown = S.showEtc ? js : main;
    const sum = arr => arr.reduce((a, j) => a + (+j.seats || 0), 0);
    let h = `<div class="card-head"><h2>${esc(label(u))}</h2><span class="hint">2028학년도 수시 · 정원 내 ${sum(main) + sum(etc)}명</span></div>`;
    if (u.summary) h += `<p class="u-sum">${esc(u.summary)}</p>`;
    if (u.jonghapOnly) h += `<div class="notice">${esc(u.name)}는 수시를 <b>학생부종합전형</b>으로만 선발합니다. 서류를 정성평가하기 때문에 내신으로 환산점수를 표현하기 어렵습니다. 아래 전형 정보와 9등급제 환산 평균만 참고하세요.</div>`;

    h += `<h3>전형별 모집인원·수능최저</h3><div class="table-wrap"><table class="jh"><thead><tr><th>전형</th><th>유형</th><th>인원</th><th>전형방법</th><th>수능최저</th></tr></thead><tbody>`;
    h += shown.map(j => `<tr><td><b>${esc(j.name)}</b>${j.recommend ? `<small class="sub">${esc(j.recommend)}</small>` : ""}${j.note ? `<small class="sub">${esc(j.note)}</small>` : ""}</td>
      <td data-l="유형"><span class="ty ty-${esc(j.type)}">${esc(j.type)}</span></td><td class="num" data-l="인원">${seatsTxt(j)}</td><td data-l="전형방법">${esc(j.method)}</td>
      <td data-l="수능최저">${j.min && j.min.length ? j.min.map(esc).join("<br>") : `<span class="none">없음</span>`}</td></tr>`).join("");
    h += `</tbody></table></div>`;
    if (etc.length) h += `<button class="btn ghost small" type="button" id="toggle-etc">${S.showEtc ? "정원 외·특별전형 숨기기" : `정원 외·특별전형 ${etc.length}개 더 보기`}</button>`;

    const calcs = u.calc || {};
    const keys = Object.keys(calcs).filter(k => js.some(j => j.calc === k));
    h += `<h3>이 대학 방식으로 본 내 교과 성적</h3>`;
    if (!subs.some(x => x.gr != null)) h += `<p class="hint">위에서 내신을 입력하면 계산됩니다.</p>`;
    else if (!keys.length) {
      const m = metrics(subs.filter(x => x.gr != null), x => x.cr || 1);
      h += `<p class="hint">이 대학 수시에는 교과 성적을 점수로 환산하는 전형이 없습니다(서류 정성평가).</p>`;
      if (m) h += `<div class="stats"><div class="stat"><span class="stat-l">전 과목 평균(5등급)</span><b>${f2(m.g5)}</b><span class="stat-s">9등급제 약 ${f1(m.mid)} <small>(${f1(m.lo)}~${f1(m.hi)})</small></span></div></div>`;
    } else {
      h += keys.map(k => {
        const c = calcs[k]; const m = calcScore(c, subs);
        const who = js.filter(j => j.calc === k).map(j => j.name).join(", ");
        let body;
        if (!m) body = `<p class="hint">반영 교과에 해당하는 등급이 없습니다.</p>`;
        else {
          const top = c.table ? parseFloat(c.table["1"]) : null;
          body = `<div class="stats">
            <div class="stat"><span class="stat-l">반영 교과 평균(5등급)</span><b>${f2(m.g5)}</b><span class="stat-s">${m.n}과목${m.cr ? ` · ${m.cr}학점` : ""}</span></div>
            <div class="stat"><span class="stat-l">9등급제로 환산하면</span><b>${f2(m.mid)}</b><span class="stat-s">가능 범위 ${f1(m.lo)} ~ ${f1(m.hi)}등급</span></div>
            ${c.table ? `<div class="stat"><span class="stat-l">대학 환산점수 평균</span><b>${f2(m.pt)}</b><span class="stat-s">1등급 = ${top}점${c.tableScale ? ` · 교과 만점 ${c.tableScale}` : ""}${c.tableScale && top ? ` → ${f1(m.pt / top * c.tableScale)}점` : ""}</span></div>`
              : `<div class="stat muted"><span class="stat-l">대학 환산점수</span><b>미공개</b><span class="stat-s">등급별 점수표는 모집요강에서 공개</span></div>`}
          </div>`;
          if (m.flags.length) body += m.flags.map(f => `<p class="hint">※ ${esc(f)}</p>`).join("");
        }
        return `<div class="calc"><div class="calc-h"><b>${esc(who)}</b><span class="hint">${esc(describe(c))}</span></div>${body}
          ${c.achieve && typeof c.achieve === "object" ? `<p class="hint">성취도만 있는 과목: ${Object.keys(c.achieve).map(a => `${a} ${c.achieve[a]}`).join(", ")}</p>` : c.achieve === "미반영" ? `<p class="hint">성취도만 있는 과목은 반영하지 않습니다.</p>` : ""}
          ${c.note ? `<p class="hint">${esc(c.note)}</p>` : ""}</div>`;
      }).join("");
    }
    h += renderResults(u, subs);
    if (u.todo && u.todo.length) h += `<details class="todo"><summary>아직 확인되지 않은 부분</summary><ul>${u.todo.map(t => `<li>${esc(t)}</li>`).join("")}</ul></details>`;
    h += `<p class="hint">2028학년도 시행계획(1차) 기준입니다. 모집요강에서 바뀔 수 있으니 원서 전에 대학 공식 자료로 확인하세요.</p>`;
    box.innerHTML = h; filterRes();
  }

  function renderAll() {
    document.querySelectorAll("[data-mode]").forEach(b => { if (b.classList.contains("chip")) b.setAttribute("aria-pressed", b.dataset.mode === S.mode); });
    $("#quick").hidden = S.mode !== "quick"; $("#detail").hidden = S.mode !== "detail";
    renderQuick(); renderSemTabs(); renderRows(); renderMine(); renderList(); renderResult();
  }
  const update = () => { save(); renderMine(); renderResult(); };

  /* ---------- 이벤트 ---------- */
  document.querySelector(".card-head .chips").addEventListener("click", e => {
    const b = e.target.closest("[data-mode]"); if (!b) return; S.mode = b.dataset.mode; save(); renderAll();
  });
  $("#quick-grid").addEventListener("input", e => {
    const t = e.target; if (!t.dataset.q) return;
    (S.quick[t.dataset.q] = S.quick[t.dataset.q] || {})[t.dataset.k] = t.value; update();
  });
  $("#sem-tabs").addEventListener("click", e => { const b = e.target.closest("[data-sem]"); if (!b) return; S.sem = b.dataset.sem; save(); renderSemTabs(); renderRows(); });
  $("#subj-body").addEventListener("change", e => {
    const tr = e.target.closest("tr[data-i]"); if (!tr || !e.target.dataset.k) return;
    S.subj[S.sem][+tr.dataset.i][e.target.dataset.k] = e.target.value; update();
  });
  $("#subj-body").addEventListener("input", e => {
    const tr = e.target.closest("tr[data-i]"); if (!tr || e.target.tagName !== "INPUT") return;
    S.subj[S.sem][+tr.dataset.i][e.target.dataset.k] = e.target.value; update();
  });
  $("#subj-body").addEventListener("click", e => {
    const b = e.target.closest("[data-del]"); if (!b) return; S.subj[S.sem].splice(+b.dataset.del, 1); save(); renderSemTabs(); renderRows(); update();
  });
  $("#add-row").addEventListener("click", () => { S.subj[S.sem].push({ g: "국어", name: "", cr: 4, gr: "", ach: "" }); save(); renderSemTabs(); renderRows(); });
  $("#preset").addEventListener("click", () => {
    S.subj[S.sem] = S.subj[S.sem].concat(PRESET[S.sem].map(p => ({ g: p[0], name: p[1], cr: p[2], gr: "", ach: p[3] ? "" : "" })));
    save(); renderSemTabs(); renderRows();
  });
  $("#clear-sem").addEventListener("click", () => { S.subj[S.sem] = []; save(); renderSemTabs(); renderRows(); update(); });
  $("#uq").addEventListener("input", renderList);
  $("#univ-list").addEventListener("click", e => {
    const b = e.target.closest("[data-u]"); if (!b) return; S.univ = b.dataset.u; S.showEtc = false; save(); renderList(); renderResult();
    $("#result").scrollIntoView({ behavior: "smooth", block: "start" });
  });
  $("#result").addEventListener("input", e => {
    if (e.target.id !== "rq") return; S.rq = e.target.value; save(); filterRes();
  });
  $("#result").addEventListener("click", e => { if (e.target.id === "toggle-etc") { S.showEtc = !S.showEtc; save(); renderResult(); } });

  renderAll();
})();
