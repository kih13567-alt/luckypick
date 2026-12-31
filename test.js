import { test } from "node:test";
import assert from "node:assert/strict";
import { wonAmount, active, analyze, costs, today } from "./src/rules.js";
import { unique } from "./src/sources.js";
import { local } from "./scripts/db.js";
import worker from "./dist/server/index.js";
const now = Date.parse("2027-01-01T12:00:00+09:00");
const item = {
  title: "유튜브 경품 추첨",
  url: "https://example.com/",
  source: "위비티",
  end: "2027-01-01",
};
const parse = (body) => analyze({ ...item, body }, now);
test("한국 시간과 종료 시각", () => {
  assert.equal(today(Date.parse("2026-12-31T15:01:00Z")), "2027-01-01");
  assert.ok(active(item, now));
  for (const end of ["2026-12-31", "2027-02-31", "", undefined])
    assert.ok(!active({ end }, now));
  assert.ok(!active({ ...item, start: "2027-01-02" }, now));
  assert.equal(parse("무료 구독 마감 11:59"), null);
});
test("참여와 수령 제한", () => {
  for (const s of [
    "구매 필수",
    "매장에서 확인 후 지급",
    "제주도 배송 불가",
    "유료 회원",
    "배송 불가 지역은 제주도",
    "도서산간 제외",
    "US only",
    "purchase required",
  ])
    assert.equal(parse(s), null, s);
  assert.ok(parse("no purchase required, free entry"));
});
test("조건과 난이도", () => {
  for (const [input, level] of [
    ["좋아요와 구독", "쉬움"],
    ["퀴즈와 설문", "쉬움"],
    ["앱 설치", "중간"],
    ["회원가입", "중간"],
    ["친구 태그", "어려움"],
    ["SNS 공유하기", "어려움"],
  ])
    assert.equal(parse(input).level, level);
  assert.ok(parse("무료 댓글 아이폰").needs.length);
  assert.equal(parse("무료 댓글 아이폰 제주 포함").needs.length, 0);
});
test("당첨 비용", () => {
  assert.deepEqual(costs("제주 배송비 별도, 관세 및 제세공과금 당첨자 부담"), [
    "배송비",
    "관세",
    "제세공과금",
  ]);
  assert.deepEqual(costs("배송비 무료"), []);
  assert.deepEqual(costs("배송비 무료. 관세 당첨자 부담"), ["관세"]);
});
test("원화 가치 확인 바람", () => {
  for (const s of [
    "총 20만 원 상당",
    "10만원 또는 20만원",
    "100 USD",
    "미정",
    "배송비 4천원",
    "5000원 이상 구매",
  ])
    assert.equal(wonAmount(s), 0);
  assert.equal(wonAmount("배달의민족 5천원 기프티콘 20명"), 5000);
  assert.equal(wonAmount("1만 원권"), 10000);
  assert.equal(wonAmount("50,000원"), 50000);
});
test("게시물의 추적 매개변수 중복 제거", () => {
  assert.equal(
    unique([
      { url: "https://www.instagram.com/p/ab/?utm_source=x" },
      { url: "https://instagram.com/p/ab" },
    ]).length,
    1,
  );
});
test("수집, 저장 및 응모 상태를 계정별로 보존", async () => {
  const DB = local();
  const send = async (path, body, uid = "test") =>
    worker.fetch(
      new Request("https://localhost/api/" + path, {
        method: body ? "POST" : "GET",
        headers: {
          "Content-Type": "application/json",
          "oai-authenticated-user-id": uid,
          ...(path === "import" ? await permit(DB) : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      }),
      { DB },
    );
  assert.equal((await send("events", null, "")).status, 401);
  const data = {
    reports: [],
    records: [
      {
        ...item,
        id: "a100",
        source: "올콘",
        ref: "https://www.all-con.co.kr/view/event/100",
        body: "무료 구독 네이버페이 모바일 경품",
        end: "2090-01-01",
      },
    ],
  };
  assert.equal((await send("import", data, "")).status, 200);
  assert.equal(
    (
      await send("state", {
        id: "a100",
        saved: true,
        status: "응모 완료",
        note: "초안",
      })
    ).status,
    200,
  );
  await send("import", data, "");
  const record = async (uid) =>
    (await (await send("events", null, uid)).json()).records.find(
      (r) => r.id === "a100",
    );
  assert.equal((await record("test")).note, "초안");
  assert.equal((await record("test")).status, "응모 완료");
  assert.equal((await record("other")).note, null);
});

import { aiPass, shipping, videoID } from "./src/rules.js";
import { aliases, matchWinner, noticeLink } from "./src/winners.js";
import { ytEvent, parseExtra } from "./src/extra.js";
test("AI 구독권과 참여 도구 분리", () => {
  assert.equal(aiPass("ChatGPT Plus 3개월 구독권"), "3개월");
  assert.equal(aiPass("Claude Pro 무료 체험"), "");
  assert.equal(
    aiPass("KLACC AI챗봇 이용 인증 이벤트 · 경품 네이버페이 1만원권"),
    "",
  );
  const pass = parse("댓글로 추첨 · 경품: Gemini Pro 6개월 이용권");
  assert.equal(pass.kind, "AI 구독권");
  assert.equal(shipping(pass), "배송지 불필요");
  assert.equal(parse("유료 구독 필수 Claude Pro 3개월 추첨"), null);
});
test("배송 지역 미기재와 해외 거주 제한", () => {
  assert.equal(shipping(parse("무료 댓글 추첨 노트북")), "배송 지역 미기재");
  assert.equal(
    shipping(parse("전국 무료 배송 노트북 댓글 추첨")),
    "제주 배송 가능",
  );
  assert.equal(parse("Giveaway Open to US residents 18+"), null);
  assert.equal(
    parse("Open to residents age 18 or older in the U.S., U.K. and Canada"),
    null,
  );
});
test("유튜브 기간, 표준 주소와 중복", () => {
  const id = "AaBb_00-x2a",
    title = "구독자 이벤트";
  const e = ytEvent(id, {
    title,
    description: "이벤트 기간 2026. 1. 1 ~ 2099. 1. 2\n댓글 추첨",
  });
  assert.equal(e.end, "2099-01-02");
  assert.equal(videoID("https://youtu.be/" + id + "?x=1"), id);
  assert.equal(ytEvent(id, { title, description: "마감 2000-01-01" }), null);
  assert.equal(ytEvent(id, { title, description: "추첨 예정" }), null);
  assert.equal(unique([e, { url: "https://youtu.be/" + id }]).length, 1);
});
test("Gleam UTC 마감 시각의 한국 날짜 변환", () => {
  const e = parseExtra(
    {
      source: "Gleam",
      world: true,
      title: "Laptop Giveaway",
      ref: "https://gleam.io/giveaways/Ab123",
    },
    '<div class="campaign-bullet__text">Ends Monday, January 04, 2099 at 11:59PM UTC</div><div class="campaign-description">Free entry worldwide</div>',
  );
  assert.equal(e.end, "2099-01-05");
  assert.equal(new Date(e.stop).toISOString(), "2099-01-04T23:59:00.000Z");
});
test("공개 공지, 닉네임 일치와 부분 일치 구분", () => {
  const a = aliases(" @luckypick, 제주행운,제주행운");
  assert.equal(a.length, 2);
  assert.equal(
    matchWinner("🎉 당첨자 명단 @LuckyPick", a).outcome,
    "당첨 후보",
  );
  assert.notEqual(
    matchWinner("당첨자 명단 @luckypick_2", a).outcome,
    "당첨 후보",
  );
  assert.notEqual(
    matchWinner("댓글 @luckypick 응모했어요!", a).outcome,
    "당첨 후보",
  );
  assert.equal(noticeLink("https://www.youtube.com.example.com/abc"), "");
  assert.equal(noticeLink("https://www.youtube.com:1234/abc"), "");
});
test("정기 수집 시 발표 대조, 자동 확정 방지 및 닉네임 삭제", async (t) => {
  const DB = local();
  const request = async (path, data, uid = "u") => {
    const response = await worker.fetch(
      new Request("https://local.test/api/" + path, {
        method: data ? "POST" : "GET",
        headers: {
          "content-type": "application/json",
          "oai-authenticated-user-id": uid,
          ...(path === "import" ? await permit(DB) : {}),
        },
        body: data ? JSON.stringify(data) : undefined,
      }),
      { DB },
    );
    assert.equal(response.status, 200);
    return response.json();
  };
  const item = {
    source: "올콘",
    url: "https://www.all-con.co.kr/view/event/101",
    ref: "https://www.all-con.co.kr/view/event/101",
    title: "상품권 이벤트",
    id: "a101",
    body: "구독과 댓글로 추첨",
    end: "2099-01-01",
    announce: "2020-01-01",
  };
  const batch = { records: [item], reports: [{ name: "올콘" }] };
  await request("import", batch, "");
  await request("profile", { names: "행운픽" });
  await request("state", {
    id: item.id,
    saved: true,
    status: "응모 완료",
    note: "",
  });
  await request("notice", { id: item.id, url: item.ref });
  t.mock.method(globalThis, "fetch", async (url) => {
    assert.ok(!url.includes("행운픽"));
    return new Response("<main>무료 경품 당첨자 명단 발표 · 행운픽</main>", {
      headers: { "content-type": "text/html" },
    });
  });
  const summary = await request("import", batch, "");
  assert.equal(summary.winners.matches, 1);
  const r = (await request("events")).records.find((x) => x.id === item.id);
  assert.equal(r.status, "응모 완료");
  assert.equal(r.outcome, "당첨 후보");
  assert.equal((await request("events", null, "b")).aliases, "");
  await request("profile", { names: "" });
  assert.equal(
    (await request("events")).records.find((x) => x.id === item.id).outcome,
    "",
  );
});
test("유튜브 직접 검색과 마감 제외 (API 모의 응답)", async (t) => {
  const DB = local();
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (u, config) => {
    const url = new URL(u);
    assert.equal(url.hostname, "www.googleapis.com");
    assert.equal(config.headers["X-Goog-Api-Key"], "test-key");
    assert.equal(url.searchParams.has("key"), false);
    calls++;
    if (url.pathname.endsWith("/search")) {
      assert.equal(url.searchParams.get("q"), "구독자 이벤트");
      return Response.json({
        items: [
          { id: { videoId: "ABCD1234567" } },
          { id: { videoId: "ZZZZ1234567" } },
        ],
      });
    }
    return Response.json({
      items: [
        {
          id: "ABCD1234567",
          snippet: {
            title: "구독자 이벤트",
            description: "마감 2099-01-01 댓글 경품 추첨",
          },
        },
        {
          id: "ZZZZ1234567",
          snippet: {
            title: "구독자 이벤트",
            description: "마감 2001-01-01 경품 추첨",
          },
        },
      ],
    });
  });
  const res = await worker.fetch(
    new Request("https://local.test/api/videos", {
      method: "POST",
      headers: {
        "oai-authenticated-user-id": "test",
        "content-type": "application/json",
      },
      body: JSON.stringify({ q: "구독자 이벤트", key: "test-key" }),
    }),
    { DB },
  );
  assert.equal(calls, 2);
  assert.deepEqual((await res.json()).ids, ["yABCD1234567"]);
});

async function permit(DB) {
  const nonce = crypto.randomUUID();
  DB.prepare("INSERT OR REPLACE INTO writer_challenge VALUES(1,?,?)")
    .bind(nonce, Date.now())
    .run();
  return { "X-Luckypick-Write": nonce };
}
test("공개 목록에서 관리 권한을 분리하고 갱신 권한 재사용 차단", async () => {
  const DB = local();
  const api = (path, h = {}) =>
    worker.fetch(
      new Request("https://test/api/" + path, {
        method: "POST",
        headers: { "content-type": "application/json", ...h },
        body: "{}",
      }),
      { DB },
    );
  assert.equal((await api("report")).status, 200);
  assert.equal((await api("import")).status, 403);
  const headers = await permit(DB);
  await DB.prepare("UPDATE scans SET report=? WHERE id=1")
    .bind(JSON.stringify({ time: Date.now(), reports: [] }))
    .run();
  assert.equal((await api("sync", headers)).status, 200);
  assert.equal((await api("sync", headers)).status, 403);
  assert.equal((await api("profile")).status, 401);
  assert.equal((await (await api("public")).json()).guest, true);
});
