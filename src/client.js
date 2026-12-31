import {
  Gift,
  MapPin,
  RefreshCw,
  Settings,
  Search,
  SlidersHorizontal,
  Bookmark,
  X,
  Copy,
  Check,
  Globe,
  CalendarDays,
  TriangleAlert,
  Ticket,
  Monitor,
  LayoutGrid,
  ClipboardList,
  Cpu,
  Armchair,
  Smartphone,
  Sparkles,
  Download,
  Upload,
} from "lucide";
import hero from "./hero.svg";
import { picture } from "./art.js";
import {
  active,
  today,
  secure,
  videoID,
  CATEGORIES,
  TECH_KINDS,
  normalizeKind,
  shipping,
  wonAmount,
} from "./rules.js";

const icons = {
  Gift,
  MapPin,
  RefreshCw,
  Settings,
  Search,
  SlidersHorizontal,
  Bookmark,
  X,
  Copy,
  Check,
  Globe,
  CalendarDays,
  TriangleAlert,
  Ticket,
  Monitor,
  LayoutGrid,
  ClipboardList,
  Cpu,
  Armchair,
  Smartphone,
  Sparkles,
  Download,
  Upload,
};
const ico = (n) =>
  '<svg class="ico" aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" fill="none">' +
  icons[n]
    .map(
      ([t, a]) =>
        "<" +
        t +
        " " +
        Object.entries(a)
          .map(([k, v]) => k + '="' + v + '"')
          .join(" ") +
        "/>",
    )
    .join("") +
  "</svg>";
const $ = (s) => document.querySelector(s);
const esc = (s) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
document
  .querySelectorAll("[data-icon]")
  .forEach((a) => (a.outerHTML = ico(a.dataset.icon)));
$("#art").innerHTML = hero;
const modal = $("#modal");
let state = { records: [], reports: [], staticMode: false },
  tab = 0,
  category = "전체",
  filters = JSON.parse(localStorage.getItem("filters") || "{}"),
  timer;
const levels = ["쉬움", "중간", "어려움"];
const LOCAL_KEY = "luckypick_personal_v4";

const readLocal = () => {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_KEY) || "{}");
  } catch {
    return {};
  }
};
const writeLocal = (obj) =>
  localStorage.setItem(LOCAL_KEY, JSON.stringify(obj));

const days = (x) =>
  Math.round((Date.parse(x.end) - Date.parse(today())) / 86400000);
const stamp = (t) =>
  t
    ? new Date(t).toLocaleString("ko-KR", {
        timeZone: "Asia/Seoul",
        dateStyle: "short",
        timeStyle: "short",
      })
    : "기록 없음";

function toast(s) {
  $("#toast").textContent = s;
  $("#toast").classList.add("show");
  clearTimeout(timer);
  timer = setTimeout(() => $("#toast").classList.remove("show"), 3500);
}

async function api(path, data) {
  const r = await fetch(
    "/api/" + path,
    data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : {},
  );
  if (path === "events" && r.status === 401) return api("public");
  if (path === "events" && r.status === 404) return loadStaticBundle();
  const v = await r.json();
  if (!r.ok) throw Error(v.error || "처리하지 못했습니다.");
  return v;
}

async function loadStaticBundle() {
  const raw = window.__LUCKYPICK_STATIC__
    ? window.__LUCKYPICK_STATIC__
    : await (await fetch("./events.json")).json();
  const personal = readLocal();
  const entries = personal.entries || {};
  const records = [...(raw.records || []), ...(personal.customEvents || [])]
    .map((x) => {
      const p = entries[x.id] || {};
      return {
        ...x,
        kind: normalizeKind(x),
        value: wonAmount(x.prize || x.title),
        shipping: shipping(x),
        saved: !!p.saved,
        status: p.status || "",
        note: p.note || "",
        updated: p.updated || 0,
        noticeUrl: p.noticeUrl || "",
        outcome: p.outcome || "",
        publicLink: p.noticeUrl || x.url || x.ref,
      };
    })
    .filter((x) => x.status || active(x));
  return {
    records,
    reports: raw.reports || [],
    time: raw.time || Date.now(),
    agent: raw.agent || "static",
    aliases: personal.aliases || "",
    staticMode: true,
    guest: false,
  };
}

async function load() {
  try {
    state = await api("events");
    state.records = (state.records || []).map((x) => ({
      ...x,
      kind: normalizeKind(x),
    }));
    $("#signIn").hidden = !state.guest;
    render();
  } catch (e) {
    $("#list").innerHTML = '<p class="empty">' + esc(e.message) + "</p>";
  }
}

function login() {
  show(
    "로그인 필요",
    '<p>저장, 영상 등록 및 당첨 확인은 로그인 후 사용할 수 있습니다.</p><a href="/signin-with-chatgpt?return_to=/" target="_top">ChatGPT로 로그인</a>',
  );
}

async function patch(x, p) {
  if (state.guest) {
    login();
    return false;
  }
  const v = {
    id: x.id,
    status: x.status || "",
    note: x.note || "",
    saved: !!x.saved,
    ...p,
  };
  try {
    if (state.staticMode) {
      const personal = readLocal();
      personal.entries = personal.entries || {};
      personal.entries[x.id] = {
        ...(personal.entries[x.id] || {}),
        ...v,
        updated: Date.now(),
      };
      writeLocal(personal);
    } else {
      await api("state", v);
    }
    Object.assign(x, v, { updated: Date.now() });
    render();
    return true;
  } catch (e) {
    toast(e.message);
    return false;
  }
}

function show(title, content) {
  $("#inside").innerHTML =
    '<div class="row top"><h2>' +
    esc(title) +
    '</h2><button aria-label="닫기" id="close">' +
    ico("X") +
    "</button></div>" +
    content;
  $("#close").onclick = () => modal.close();
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}
modal.onclick = (e) => {
  if (e.target === modal) modal.close();
};

function fees(x) {
  return x.fees.length
    ? '<strong class="fee">' +
        ico("TriangleAlert") +
        x.fees.join(" · ") +
        " 조건 확인</strong>"
    : x.world && x.shipping !== "배송지 불필요"
      ? '<strong class="fee">' +
        ico("TriangleAlert") +
        "한국 참여·배송비·관세 확인</strong>"
      : "";
}
const won = (x) =>
  x.value > 0
    ? "공고 금액 " + x.value.toLocaleString("ko-KR") + "원"
    : "원화 가치 확인 바람";
const title = (x) => x.prize || x.title.replace(/ Giveaway$/i, "");
const tags = (x) =>
  '<span class="channel">' +
  (x.channel === "YouTube"
    ? '<b class="yt">▶</b>'
    : x.channel === "Instagram"
      ? '<b class="ig">◎</b>'
      : ico("Globe")) +
  esc(x.channel) +
  "</span> · " +
  esc(x.kind) +
  " · " +
  (x.world ? "해외" : "국내") +
  '<span class="level l' +
  levels.indexOf(x.level) +
  '">' +
  x.level +
  "</span>";

function card(x) {
  const d = days(x),
    alert = fees(x);
  return (
    '<article data-id="' +
    esc(x.id) +
    '">' +
    picture(x) +
    '<span class="day ' +
    (d <= 1 ? "urgent" : "") +
    '">' +
    (x.status || (!d ? "오늘 마감" : "D-" + d)) +
    '</span><button class="mark ' +
    (x.saved ? "saved" : "") +
    '" aria-label="' +
    (x.saved ? "저장 취소" : "저장") +
    '">' +
    ico("Bookmark") +
    '</button><div class="body"><div class="meta">' +
    tags(x) +
    '</div><h3><button class="open">' +
    esc(title(x)) +
    '</button></h3><p class="sub">' +
    esc(x.prize ? x.title : x.actions.join(" · ") || "주최사 참여 조건 확인") +
    '</p><div class="amount">' +
    won(x) +
    (x.duration ? " · " + esc(x.duration) : "") +
    '</div><div class="bottom">' +
    esc(x.shipping) +
    "<span>" +
    esc((x.sources || [x.source]).join(" · ") + (x.via ? " · " + x.via : "")) +
    '</span></div><div class="extra">' +
    (x.status
      ? ico("CalendarDays") +
        (x.outcome || (x.announce ? "발표 " + x.announce : "발표일 확인 필요"))
      : alert ||
        (x.needs.length
          ? "확인 필요 · " + x.needs.join(", ")
          : ico("Check") + "무료 응모")) +
    "</div></div></article>"
  );
}

const catIcons = [
  "LayoutGrid",
  "Cpu",
  "Armchair",
  "Smartphone",
  "Ticket",
  "Sparkles",
  "ClipboardList",
  "Gift",
];

function render() {
  const all = state.records,
    live = all.filter((x) => active(x) && !x.status),
    saved = all.filter((x) => x.saved && active(x)),
    history = all.filter((x) => x.status);
  $("h1").textContent = ["무료 경품 이벤트", "저장한 이벤트", "나의 응모 기록"][
    tab
  ];
  $("#stats").innerHTML = (
    tab === 2
      ? [
          ["응모", history.length],
          [
            "당첨",
            history.filter((x) => ["당첨", "수령 완료"].includes(x.status))
              .length,
          ],
          ["수령", history.filter((x) => x.status === "수령 완료").length],
        ]
      : [
          ["진행 중", live.length],
          ["유튜브", live.filter((x) => x.channel === "YouTube").length],
          ["오늘 마감", live.filter((x) => !days(x)).length],
          ["저장", saved.length],
        ]
  )
    .map(([k, n]) => "<span>" + k + " <b>" + n + "</b></span>")
    .join("");
  const target = [live, saved, history][tab];
  const catCounts = new Map();
  for (const x of target)
    catCounts.set(x.kind, (catCounts.get(x.kind) || 0) + 1);
  $("#categories").innerHTML = CATEGORIES.map((k, i) => {
    const cnt = k === "전체" ? target.length : catCounts.get(k) || 0;
    return (
      '<button data-cat="' +
      k +
      '" class="' +
      (category === k ? "selected" : "") +
      '">' +
      ico(catIcons[i] || "Gift") +
      k +
      '<span class="cnt">' +
      cnt +
      "</span></button>"
    );
  }).join("");
  $("#categories")
    .querySelectorAll("button")
    .forEach(
      (b) =>
        (b.onclick = () => {
          category = b.dataset.cat;
          render();
        }),
    );
  const f = tab === 2 ? {} : filters,
    q = $("#search").value.toLowerCase().trim();
  const nf = Object.values(f).filter(Boolean).length;
  $("#filter").innerHTML =
    ico("SlidersHorizontal") + "필터" + (nf ? " " + nf : "");
  $("#filter").hidden = tab === 2;
  const opts = (id, label, choices) => {
    const node = $(id),
      old = node.value;
    const numbers = new Map();
    for (const values of choices)
      for (const v of values) numbers.set(v, (numbers.get(v) || 0) + 1);
    node.innerHTML =
      '<option value="">' +
      label +
      "</option>" +
      [...numbers]
        .sort((a, b) => b[1] - a[1])
        .map(
          ([v, n]) =>
            '<option value="' +
            esc(v) +
            '">' +
            esc(v) +
            " (" +
            n +
            ")</option>",
        )
        .join("");
    if (numbers.has(old)) node.value = old;
    node.onchange = render;
    return node.value;
  };
  const origin = opts(
    "#sourcePick",
    "전체 수집처",
    target.map((x) => x.sources || [x.source]),
  );
  const channel = opts(
    "#channelPick",
    "전체 플랫폼",
    target.map((x) => [x.channel]),
  );
  const ship = opts(
    "#shipPick",
    "전체 배송 조건",
    target.map((x) => [x.shipping]),
  );
  const hits = history.filter(
    (x) => x.status === "응모 완료" && x.outcome === "당첨 후보",
  );
  $("#found").textContent = hits.length || "";
  $("#matches").innerHTML = hits.length
    ? "<button>당첨 후보 " + hits.length + "건 · 발표 원문 확인하기</button>"
    : "";
  $("#matches").onclick = watch;
  let rows = target.filter(
    (x) =>
      (category === "전체" || category === x.kind) &&
      (!origin || (x.sources || [x.source]).includes(origin)) &&
      (!channel || channel === x.channel) &&
      (!ship || ship === x.shipping) &&
      [
        x.title,
        x.prize,
        x.kind,
        x.channel,
        x.host,
        x.body,
        x.video,
        x.url,
        x.via,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q) &&
      (!f.level || f.level === x.level) &&
      (!f.region || f.region === (x.world ? "해외" : "국내")) &&
      (x.value ? !f.min || x.value >= f.min : !f.known) &&
      (!f.clear || !x.needs.length) &&
      (!f.yt || x.channel === "YouTube") &&
      (!f.fee || !fees(x)),
  );
  const rank = (x) =>
    (x.channel === "YouTube" ? 28 : 0) +
    (!x.needs.length ? 30 : 0) +
    (TECH_KINDS.includes(x.kind) ? 20 : 0) +
    (x.kind === "생활·기타" ? 5 : 12) +
    Math.max(0, 6 - days(x)) +
    (x.value >= 10000 ? 5 : 0) -
    levels.indexOf(x.level) * 3;
  const sort = $("#sort").selectedIndex;
  rows.sort((a, b) =>
    sort === 1
      ? days(a) - days(b)
      : sort === 2
        ? levels.indexOf(a.level) - levels.indexOf(b.level)
        : sort === 3
          ? b.value - a.value
          : tab === 2
            ? b.updated - a.updated
            : rank(b) - rank(a) || days(a) - days(b),
  );
  $("#count").innerHTML =
    ["진행 중인 이벤트", "저장함", "응모 기록"][tab] +
    (category !== "전체" ? " · " + esc(category) : "") +
    " <em>" +
    rows.length +
    "</em>";
  $("#list").innerHTML =
    rows.map(card).join("") ||
    '<div class="empty">' +
      (tab === 2 && !history.length
        ? "응모 후 상세 화면에서 완료로 기록해 주세요."
        : tab === 1 && !saved.length
          ? "북마크를 누르면 여기에 저장됩니다."
          : '조건에 맞는 이벤트가 없습니다. <button id="reset">필터 초기화</button>') +
      "</div>";
  if ($("#reset"))
    $("#reset").onclick = () => {
      filters = {};
      localStorage.removeItem("filters");
      resetPicks();
      category = "전체";
      $("#search").value = "";
      render();
    };
  $("#list")
    .querySelectorAll("article")
    .forEach((a) => {
      const x = rows.find((x) => x.id === a.dataset.id);
      a.querySelector(".open").onclick = () => detail(x);
      a.querySelector(".mark").onclick = async () => {
        if (await patch(x, { saved: !x.saved }))
          toast(x.saved ? "저장함에 담았습니다." : "저장을 취소했습니다.");
      };
    });
  $("#foot").innerHTML =
    "마지막 수집 " +
    stamp(state.time) +
    " (한국 시간" +
    (state.agent ? " · " + esc(state.agent) : "") +
    ') · <button id="source">수집 상태 · 백업</button><br>공고를 자동 분류한 결과입니다. 응모 전 원문에서 마감 시각과 수령 조건을 확인하세요.';
  $("#source").onclick = settings;
}

function draft(x) {
  let s = x.body;
  if (/새해|다짐/.test(s))
    return "새해에는 [이루고 싶은 목표]를 위해 매주 [구체적인 실천]을 꾸준히 이어가고 싶어요!";
  if (/퀴즈|정답/.test(s))
    return "제 답은 [정답]입니다. 영상에서 [인상 깊었던 내용]이 특히 기억에 남아요. [그 이유]도 함께 배울 수 있었습니다.";
  if (/매력/.test(s))
    return "제가 생각하는 가장 큰 매력은 [장점]이에요. 특히 [어떤 상황]에서 유용할 것 같아요.";
  if (x.world)
    return "I’m especially interested in [feature] because [personal reason]. Thank you for the giveaway!";
  return "이벤트에 참여합니다. [주제에 대한 나의 생각]이 가장 기억에 남아요. [그 이유]를 덧붙이고 싶습니다.";
}
const link = (url, text, cl = "") =>
  secure(url)
    ? '<a target="_blank" rel="noopener noreferrer" class="' +
      cl +
      '" href="' +
      esc(url) +
      '">' +
      text +
      "</a>"
    : "";

function detail(x) {
  const live = active(x);
  show(
    "이벤트 상세",
    '<div class="meta">' +
      tags(x) +
      "</div><h2>" +
      esc(x.title) +
      "</h2><p>" +
      esc(x.host) +
      " · " +
      esc(
        (x.sources || [x.source]).join(" · ") + (x.via ? " · " + x.via : ""),
      ) +
      '</p><div class="box">분류　<b>' +
      esc(x.kind) +
      "</b><br>경품　<b>" +
      esc(title(x)) +
      "</b><br>금액　" +
      won(x) +
      (x.duration ? "<br>이용 기간　" + esc(x.duration) : "") +
      "<br>배송　" +
      esc(x.shipping) +
      "<br>마감　" +
      x.end +
      (x.zoneUnknown
        ? " (원문 날짜 · 시간대 미상)"
        : x.stop
          ? " · " + stamp(x.stop)
          : " (한국 시간 · 시각 미상)") +
      "<br>발표　" +
      (x.announce || "원문 확인") +
      "<br>참여　" +
      (x.actions.join(" · ") || "조건 확인 필요") +
      "</div><p>" +
      (x.needs.length
        ? "확인 필요 · " + x.needs.join(" / ")
        : x.digital
          ? "모바일 발송 또는 전자 쿠폰 · 지역별 사용처 확인"
          : "제주 배송 가능") +
      "</p>" +
      (fees(x) || "<p>당첨 후 비용은 원문에서 확인해 주세요.</p>") +
      '<details><summary>공고 내용 확인</summary><p class="text">' +
      esc(x.body) +
      '</p></details><div class="links">' +
      link(x.ref, "공고 원문") +
      link(x.form, "신청서 열기") +
      (x.video && !videoID(x.url) ? link(x.video, "영상 열기") : "") +
      (live
        ? link(
            x.url,
            x.url === x.ref ? "참여 방법 보기" : "응모 페이지 열기",
            "primary",
          )
        : "") +
      "</div>" +
      (x.status === "응모 완료" ? noticeBlock(x) : "") +
      (live && !x.status
        ? '<h3>응모 준비</h3><p>대괄호 안을 직접 채우고 원문에서 제출하세요.</p><textarea id="draft" maxlength="1800" aria-label="댓글과 신청서 초안">' +
          esc(
            x.note ||
              (x.actions.includes("댓글") || x.actions.includes("퀴즈")
                ? draft(x)
                : "참여 조건 · " +
                  (x.actions.join(" / ") || "원문 확인") +
                  "\n작성할 답변 · "),
          ) +
          '</textarea><div class="links"><button id="copy">' +
          ico("Copy") +
          '복사</button><button id="note">초안 저장</button></div><p>개인정보는 저장하지 마세요. 응모 기록은 외부로 제출되지 않습니다.</p><button id="done" class="primary full">직접 응모 후 완료로 기록</button>'
        : x.status
          ? '<h3>내 응모 상태</h3><div class="links"><select id="status">' +
            ["응모 완료", "당첨", "수령 완료", "미당첨", "기록 취소"]
              .map(
                (s) =>
                  "<option " +
                  (s === x.status ? "selected" : "") +
                  ">" +
                  s +
                  "</option>",
              )
              .join("") +
            '</select><button class="primary" id="change">기록 변경</button></div>'
          : "마감된 이벤트입니다."),
  );
  if ($("#publicSave"))
    $("#publicSave").onclick = async () => {
      try {
        const nextUrl = $("#publicUrl").value.trim();
        if (state.staticMode) {
          const personal = readLocal();
          personal.entries = personal.entries || {};
          personal.entries[x.id] = {
            ...(personal.entries[x.id] || {}),
            noticeUrl: nextUrl,
          };
          writeLocal(personal);
        } else {
          await api("notice", { id: x.id, url: nextUrl });
        }
        await load();
        modal.close();
        toast("확인할 주소를 저장했습니다.");
      } catch (e) {
        $("#publicError").textContent = e.message;
      }
    };
  if ($("#copy"))
    $("#copy").onclick = async () => {
      try {
        await navigator.clipboard.writeText($("#draft").value);
        $("#copy").textContent = "복사 완료";
      } catch {
        $("#draft").select();
        $("#copy").textContent = "직접 복사해 주세요";
      }
    };
  if ($("#note"))
    $("#note").onclick = async () => {
      if (await patch(x, { note: $("#draft").value, saved: true }))
        $("#note").textContent = "저장 완료";
    };
  if ($("#done"))
    $("#done").onclick = async () => {
      if (await patch(x, { status: "응모 완료" })) {
        await load();
        modal.close();
        toast("응모 기록에 추가했습니다.");
      }
    };
  if ($("#change"))
    $("#change").onclick = async () => {
      if (
        await patch(x, {
          status: $("#status").value === "기록 취소" ? "" : $("#status").value,
        })
      ) {
        modal.close();
        toast("기록을 변경했습니다.");
      }
    };
}

function settings() {
  show(
    "수집 상태 및 데이터 백업",
    "<p>무토큰 정기 수집 · GitHub Actions / 로컬 서버 / Antigravity 백업 연동</p><p>마지막 수집 · " +
      stamp(state.time) +
      (state.agent ? " (" + esc(state.agent) + ")" : "") +
      "</p>" +
      (state.reports || [])
        .map(
          (r) =>
            '<div class="row report">' +
            esc(r.name) +
            "<b>" +
            (r.error
              ? "연결 실패"
              : (r.name === "YouTube RSS"
                  ? r.seen + "채널 중 " + (r.seen - r.failed) + "개 연결 · "
                  : r.name === "네이버 동영상 검색" ||
                      r.name === "유튜브 웹 검색"
                    ? "후보 " + r.seen + "개 · "
                    : "") +
                r.count +
                "건" +
                (r.skipped ? " · 기존 " + r.skipped + "건 생략" : "") +
                (r.failed || r.detailFailed
                  ? " · 오류 " + (r.failed + (r.detailFailed || 0)) + "건"
                  : "")) +
            "</b></div>",
        )
        .join("") +
      "<p>이미 등록된 공고는 증분 캐시로 재요청을 생략합니다. 상단 [새로고침] 버튼으로 AI 토큰 소모 없이 신규 경품을 즉시 추가 탐색할 수 있습니다.</p>" +
      '<h3>내 응모 기록 백업 · 이전</h3><p>계정이나 호스팅 환경을 옮길 때(예: 비즈니스 플랜 종료 후 이전) 저장함·응모 기록·메모·닉네임을 JSON 파일로 백업하고 1초 만에 복원할 수 있습니다.</p><div class="links"><button id="exportBtn">' +
      ico("Download") +
      '응모 기록 백업 다운로드</button><button id="importBtn">' +
      ico("Upload") +
      '백업 파일 복원</button><input type="file" id="importFile" accept="application/json" hidden></div><p id="backupMsg"></p>' +
      "<h3>무키(No-API-Key) 유튜브 4단계 탐색</h3><p>API 키 없이 ① 유튜브 자체 최신 검색(이번 주·이번 달) + ② YouTube 공식 RSS(48채널 전문) + ③ 영상 본문 직접 추출 + ④ 네이버 교차 검색과 구글폼·네이버폼 병합으로 전 분야 경품을 찾습니다.</p>" +
      '<a href="/licenses" target="_blank">오픈소스 라이선스</a>',
  );
  $("#exportBtn").onclick = async () => {
    try {
      let data;
      if (state.staticMode || state.guest) {
        const personal = readLocal();
        data = {
          version: 4,
          exportedAt: Date.now(),
          aliases: state.aliases || personal.aliases || "",
          entries: state.records
            .filter((x) => x.saved || x.status || x.note)
            .map((x) => ({
              id: x.id,
              saved: +!!x.saved,
              status: x.status || "",
              note: x.note || "",
              updated: x.updated || Date.now(),
            })),
          checks: [],
          customEvents: personal.customEvents || [],
        };
      } else {
        data = await api("backup");
      }
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: "application/json",
      });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "luckypick-backup-" + today() + ".json";
      a.click();
      URL.revokeObjectURL(a.href);
      $("#backupMsg").textContent = "백업 파일을 내려받았습니다.";
    } catch (e) {
      $("#backupMsg").textContent = e.message;
    }
  };
  $("#importBtn").onclick = () => $("#importFile").click();
  $("#importFile").onchange = async (ev) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (state.staticMode) {
        const personal = readLocal();
        personal.aliases = parsed.aliases || personal.aliases || "";
        personal.entries = personal.entries || {};
        for (const e of parsed.entries || []) {
          personal.entries[e.id] = e;
        }
        personal.customEvents = [
          ...(personal.customEvents || []),
          ...(parsed.customEvents || []),
        ];
        writeLocal(personal);
      } else {
        await api("restore", parsed);
      }
      await load();
      $("#backupMsg").textContent = "응모 기록과 닉네임을 복원했습니다.";
      toast("백업 데이터를 복원했습니다.");
    } catch (e) {
      $("#backupMsg").textContent =
        e.message || "유효한 백업 파일이 아닙니다.";
    }
  };
}
$("#settings").onclick = settings;

$("#filter").onclick = () => {
  const select = (name, txt, opts) =>
    "<label>" +
    txt +
    '<select id="' +
    name +
    '"><option value="">전체</option>' +
    opts
      .map(
        (v) =>
          "<option " +
          (filters[name] === v ? "selected" : "") +
          ">" +
          v +
          "</option>",
      )
      .join("") +
    "</select></label>";
  const check = (n, t) =>
    '<label class="chk"><input type="checkbox" id="' +
    n +
    '" ' +
    (filters[n] ? "checked" : "") +
    ">" +
    t +
    "</label>";
  show(
    "이벤트 필터",
    select("region", "지역", ["국내", "해외"]) +
      select("level", "참여 난이도", levels) +
      '<label>최소 경품 금액 (원)<input type="number" min="0" id="min" placeholder="제한 없음" value="' +
      (filters.min || "") +
      '"></label><p>기본적으로 원화 가치가 불확실한 경품도 포함합니다.</p>' +
      check("known", "원화 가치 확인 바람 항목 숨기기") +
      check("clear", "확인 필요 항목 제외") +
      check("yt", "유튜브 이벤트만") +
      check("fee", "추가 비용 경고 제외") +
      '<div class="links"><button id="zero">초기화</button><button id="apply" class="primary">필터 적용</button></div>',
  );
  $("#zero").onclick = () => {
    filters = {};
    $("#filter").click();
  };
  $("#apply").onclick = () => {
    filters = {
      level: $("#level").value,
      region: $("#region").value,
      min: Math.max(0, Number($("#min").value)),
      known: $("#known").checked,
      clear: $("#clear").checked,
      yt: $("#yt").checked,
      fee: $("#fee").checked,
    };
    localStorage.setItem("filters", JSON.stringify(filters));
    modal.close();
    render();
  };
};

document.querySelectorAll("nav button").forEach(
  (b) =>
    (b.onclick = () => {
      tab = +b.dataset.tab;
      $("nav .on").classList.remove("on");
      b.classList.add("on");
      resetPicks();
      category = "전체";
      $("#search").value = "";
      render();
    }),
);

$("#refresh").onclick = async () => {
  const b = $("#refresh");
  b.disabled = true;
  b.classList.add("spin");
  try {
    let v = { cached: true };
    if (!state.guest && !state.staticMode) {
      v = await api("refresh", {}).catch(() => ({ cached: true }));
    }
    await load();
    toast(
      v.cached
        ? "최근 수집된 최신 목록입니다."
        : "신규 경품 탐색 완료 (" + (v.added || 0) + "건 갱신)",
    );
  } catch {
    toast("수집하지 못했습니다. 잠시 후 다시 시도하세요.");
  } finally {
    b.disabled = false;
    b.classList.remove("spin");
  }
};

initTools();
$("#sort").onchange = render;
$("#search").oninput = render;
await load();
setInterval(() => {
  if (!modal.open) render();
}, 60000);

function resetPicks() {
  for (const id of ["#sourcePick", "#channelPick", "#shipPick"])
    $(id).value = "";
}
function initTools() {
  $("#ytSearch").onclick = videos;
  $("#watch").onclick = watch;
}
function noticeBlock(x) {
  return (
    '<div class="box"><b>당첨 자동 확인</b><br>' +
    esc(
      x.outcome ||
        (state.aliases ? "발표일 이후 확인 예정" : "닉네임 등록 필요"),
    ) +
    (x.evidence ? " · " + esc(x.evidence) : "") +
    (x.lastCheck ? "<br>확인 시각　" + stamp(x.lastCheck) : "") +
    "<br>" +
    link(x.publicLink, "확인 대상 원문") +
    '<label>별도 발표 게시물 주소<input id="publicUrl" type="url" placeholder="미입력 시 기존 공고 확인" value="' +
    esc(x.noticeUrl) +
    '"></label><button id="publicSave">확인 주소 저장</button><p id="publicError"></p><p>유튜브, 인스타그램, 네이버 블로그와 수집처의 공개 게시물을 지원합니다. 로그인이나 앱이 필요한 발표는 직접 확인하세요.</p></div>'
  );
}
function watch() {
  if (state.guest) return login();
  const tracked = state.records
    .filter((x) => x.status === "응모 완료")
    .sort(
      (a, b) =>
        Number(b.outcome === "당첨 후보") - Number(a.outcome === "당첨 후보"),
    );
  show(
    "당첨 확인",
    '<p>응모 완료로 기록한 이벤트를 정기 수집 시 자동으로 대조합니다. 발표일이 없으면 마감일에 확인을 시작합니다.</p><label>내 공개 닉네임 또는 핸들<input id="aliases" maxlength="500" placeholder="예시  jeju_pick, 행운이" value="' +
      esc(state.aliases) +
      '"></label><p>쉼표로 최대 12개까지 등록하세요. 닉네임은 내 계정에 저장하며 외부 사이트로 보내지 않습니다. 비우고 저장하면 자동 확인을 중단합니다.</p><div class="links"><button id="profile" class="primary">닉네임 저장</button>' +
      (state.staticMode ? "" : '<button id="inspect">지금 확인</button>') +
      '</div><div role="status" id="feed"></div><h3>발표 확인 대상 ' +
      tracked.length +
      "건</h3><p>공개 명단과 일치하면 당첨 후보로 표시합니다. 별도 공지는 아래에서 이벤트를 선택해 주소를 지정하세요. 문자, DM, 이미지 속 명단은 직접 확인해야 합니다.</p>" +
      tracked
        .map(
          (x, i) =>
            '<button data-track="' +
            i +
            '" class="track"><b>' +
            esc(title(x)) +
            "</b><span>" +
            esc(x.outcome || (x.announce || x.end) + "부터 확인") +
            (x.lastCheck ? " · " + stamp(x.lastCheck) : "") +
            "</span></button>",
        )
        .join(""),
  );
  $("#inside")
    .querySelectorAll("[data-track]")
    .forEach((b) => (b.onclick = () => detail(tracked[+b.dataset.track])));
  $("#profile").onclick = async () => {
    try {
      const val = $("#aliases").value;
      if (state.staticMode) {
        const personal = readLocal();
        personal.aliases = val.trim();
        writeLocal(personal);
        await load();
        watch();
        $("#feed").textContent = val.trim()
          ? "닉네임을 브라우저에 저장했습니다."
          : "닉네임을 삭제했습니다.";
        return;
      }
      const v = await api("profile", { names: val });
      await load();
      watch();
      $("#feed").textContent = v.names
        ? "저장했습니다. 다음 수집부터 자동으로 확인합니다."
        : "닉네임을 삭제했습니다.";
    } catch (e) {
      $("#feed").textContent = e.message;
    }
  };
  if ($("#inspect"))
    $("#inspect").onclick = async () => {
      if (!state.aliases || $("#aliases").value !== state.aliases) {
        $("#feed").textContent = "먼저 닉네임을 저장해 주세요.";
        return;
      }
      $("#inspect").disabled = true;
      $("#feed").textContent = "공개 발표를 확인하고 있습니다.";
      try {
        const v = await api("check", {});
        await load();
        watch();
        $("#feed").textContent = v.checked
          ? "확인 " +
            v.checked +
            "건 · 일치 " +
            v.matches +
            "건 · 원문 확인 필요 " +
            v.unavailable +
            "건"
          : "지금 확인할 공고가 없습니다. 발표일과 최근 확인 시각을 확인하세요.";
      } catch (e) {
        $("#feed").textContent = e.message;
        $("#inspect").disabled = false;
      }
    };
}

function videos() {
  show(
    "유튜브 경품 탐색 · 등록 (API 키 불필요)",
    '<label>검색어 또는 영상 주소<input id="words" maxlength="100" value="' +
      esc($("#search").value || "구독자 이벤트 그래픽카드") +
      '"></label><div class="links"><button id="indexed">수집된 유튜브 보기</button><a id="naverLink" target="_blank" rel="noopener noreferrer">네이버 동영상 검색</a><a id="ytLink" target="_blank" rel="noopener noreferrer">유튜브에서 열기</a></div>' +
      (state.staticMode
        ? "<p>정적 미리보기 모드에서는 상단 외부 검색 링크를 이용하거나 로컬 서버 실행 시 실시간 수집 검색을 사용할 수 있습니다.</p>"
        : '<button class="primary full" id="apiSearch">API 키 없이 럭키픽에서 실시간 유튜브 검색</button><p id="response"></p>') +
      '<details open><summary>유튜브 영상 링크로 바로 등록</summary><label>유튜브 영상 주소<input id="url" type="url" placeholder="https://youtu.be/… (주소만 넣어도 자동 추출)"></label><label>영상 제목 (선택 · 미입력 시 자동 추출)<input id="videoTitle" maxlength="200"></label><label>설명란의 이벤트 공지 (선택 · 미입력 시 영상 본문·신청폼 자동 확인)<textarea id="description" maxlength="6000" placeholder="비워두면 영상 본문과 구글폼·네이버폼을 자동으로 읽어 마감일을 판별합니다."></textarea></label><button class="primary full" id="add">조건 확인 후 등록</button><p id="error"></p></details>',
  );
  const update = () => {
    const value = $("#words").value.trim();
    const id = videoID(value);
    const query = encodeURIComponent(id || value || "구독자 이벤트");
    $("#ytLink").href = id
      ? "https://www.youtube.com/watch?v=" + id
      : "https://www.youtube.com/results?search_query=" + query;
    $("#ytLink").textContent = id ? "영상 열기" : "유튜브에서 검색";
    $("#naverLink").href =
      "https://search.naver.com/search.naver?" +
      (id ? "" : "where=video&") +
      "query=" +
      query;
    $("#indexed").textContent = id ? "수집 여부 확인" : "수집된 유튜브 보기";
  };
  update();
  $("#words").oninput = update;
  $("#indexed").onclick = () => {
    const id = videoID($("#words").value.trim());
    if (id) {
      const x = state.records.find(
        (x) => videoID(x.url) === id || videoID(x.video) === id,
      );
      if (x) return detail(x);
      $("#url").value = $("#words").value.trim();
      $("#error").textContent =
        "수집 목록에 없습니다. 아래 [조건 확인 후 등록]을 누르면 자동으로 본문을 읽어 등록합니다.";
      $("#url").scrollIntoView({ block: "center" });
      return;
    }
    modal.close();
    $('nav [data-tab="0"]').click();
    $("#channelPick").value = "YouTube";
    render();
    if (!$("#channelPick").value) toast("진행 중인 유튜브 이벤트가 없습니다.");
  };
  if ($("#apiSearch"))
    $("#apiSearch").onclick = async () => {
      if (state.guest) return login();
      const result = $("#response");
      $("#apiSearch").disabled = true;
      result.textContent =
        "API 키 없이 유튜브 최신 영상과 공식 RSS·신청폼을 분석하고 있습니다...";
      try {
        const data = await api("videos", { q: $("#words").value });
        await load();
        const rows = state.records.filter(
          (x) =>
            data.ids.includes(x.id.split(".")[0]) ||
            data.ids.some((id) => x.video?.endsWith(id.slice(1))),
        );
        result.innerHTML = rows.length
          ? "조건을 통과한 영상 " +
            rows.length +
            "건을 목록에 추가했습니다." +
            rows
              .map(
                (x, i) =>
                  '<button class="track" data-index="' +
                  i +
                  '"><b>' +
                  esc(x.kind + " · " + title(x)) +
                  "</b><span>마감 " +
                  esc(x.end) +
                  " · " +
                  esc(x.host) +
                  "</span></button>",
              )
              .join("")
          : "마감일과 무료 참여 조건을 확인할 수 있는 진행 중 영상이 없습니다.";
        result
          .querySelectorAll("button")
          .forEach((b) => (b.onclick = () => detail(rows[+b.dataset.index])));
      } catch (e) {
        result.textContent = e.message;
      } finally {
        if ($("#apiSearch")) $("#apiSearch").disabled = false;
      }
    };
  $("#add").onclick = async () => {
    if (state.guest) return login();
    $("#add").disabled = true;
    $("#error").textContent = "영상 공지를 확인하고 있습니다...";
    try {
      const v = await api("video", {
        url: $("#url").value.trim(),
        title: $("#videoTitle").value,
        description: $("#description").value,
      });
      await load();
      const x = state.records.find(
        (x) => x.id === v.id || x.video?.endsWith(v.id.split(".")[0].slice(1)),
      );
      if (x) detail(x);
      else {
        modal.close();
        toast("기존 공고에 합쳤습니다.");
      }
    } catch (e) {
      $("#error").textContent = e.message;
    } finally {
      if ($("#add")) $("#add").disabled = false;
    }
  };
}
