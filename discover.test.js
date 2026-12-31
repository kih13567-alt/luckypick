import { test } from "node:test";
import assert from "node:assert/strict";
import {
  naverVideos,
  feeds,
  formData,
  checkVideo,
  recent,
} from "./src/discover.js";
import { ytEvent } from "./src/extra.js";
import { local } from "./scripts/db.js";
import worker from "./dist/server/index.js";

const now = Date.parse("2026-12-31T01:00:00Z");
const channel = "UC" + "r".repeat(22);
const id = "zQdxTyXm8hk";
const v = {
  id,
  title: "[구독자 이벤트] 게이밍 의자",
  channelTitle: "해용",
  publishedAt: "2026-12-29",
  description:
    "구독자 이벤트 https://forms.gle/ExampleOnly\n투표 12월 30일 마감",
};
const form =
  "<form>시크릿랩 구독자 이벤트<br>이벤트 기간 12월 28일 ~ 1월 8일<br>당첨자 발표 1월 10일<br>유튜브 영상 https://youtu.be/G4JXtnI76g0<br>구독 좋아요 댓글 HYPE 회원아이디<div role='listitem'>받고 싶은 경품<div role='radio'>케이블 번들</div></div></form>";
test("동영상 검색 결과에서 동일 영상 링크를 묶고 게시일과 채널을 구분", () => {
  const card = (i) =>
    '<div><a href="https://www.youtube.com/channel/' +
    channel +
    '">채널</a><span>2일 전</span><a href="https://youtu.be/' +
    i +
    '">17:40</a><a href="https://www.youtube.com/watch?v=' +
    i +
    '">구독자 이벤트</a><a href="https://youtu.be/' +
    i +
    '">신청 링크</a></div>';
  const rows = naverVideos(card(id) + card("abcdefghijk"), now);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].publishedAt, "2026-12-29");
  assert.equal(rows[0].channelId, channel);
  assert.equal(rows[1].description, "신청 링크");
  assert.equal(recent(rows[0], now), true);
  assert.equal(recent(rows[0], now + 86400000 * 35), false);
});
test("공개 신청서에서 연말 연초 날짜, 경품, 영상 불일치 식별", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now });
  const e = await checkVideo(v, async () => formData(form));
  assert.equal(e.end, "2027-01-08");
  assert.equal(e.start, "2026-12-28");
  assert.equal(e.announce, "2027-01-10");
  assert.equal(e.prize, "케이블 번들");
  assert.ok(e.needs.some((t) => t.includes("다름")));
  assert.ok(e.actions.includes("HYPE"));
  assert.equal(e.level, "중간");
  assert.equal(
    await checkVideo(v, async () =>
      formData(form.replace("1월 8일", "12월 30일")),
    ),
    null,
  );
  assert.equal(
    await checkVideo(v, async () =>
      formData(form.replace("구독 좋아요", "구매 필수")),
    ),
    null,
  );
  assert.equal(
    formData("<body>이 양식은 더 이상 응답을 받지 않습니다.</body>"),
    null,
  );
  assert.equal(
    ytEvent(id, { ...v, description: "투표 마감 2027-01-10" }),
    null,
  );
  assert.equal(
    ytEvent(id, {
      ...v,
      description: "이벤트 기간 2026-12-28 ~\n당첨자 발표 2027-01-10",
    }),
    null,
  );
  assert.equal(
    ytEvent(id, {
      ...v,
      description: "이벤트 기간 12월 1일 ~ 12월 30일 당첨자 발표 1월 10일",
    }),
    null,
  );
});
test("RSS 구독 채널 검증, 부분 실패, XML 설명과 종료일 처리", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now });
  const xml =
    "<feed><yt:channelId>" +
    channel +
    "</yt:channelId><entry><yt:videoId>" +
    id +
    "</yt:videoId><title>구독자 이벤트</title><published>2026-12-28T01:00:00Z</published><author><name>테스트</name></author><media:group><media:description>구독 &amp; 댓글 추첨\n참여 기간 12.28 ~ 1.8</media:description></media:group></entry></feed>";
  const result = await feeds(
    [channel, channel, "UC" + "a".repeat(22), "bad"],
    async () => xml,
  );
  assert.equal(result.report.failed, 1);
  assert.equal(result.report.seen, 2);
  assert.equal(result.report.error, false);
  assert.equal(result.videos[0].channelTitle, "테스트");
  assert.equal((await checkVideo(result.videos[0])).end, "2027-01-08");
});
test("정기 갱신에서 공개 영상의 마감일을 재검사하고 임의 URL은 거부", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now });
  const DB = local();
  const event = await checkVideo(v, async () => formData(form));
  const row = { ...event, via: "네이버 동영상 검색", end: "2099-01-01" };
  const headers = {
    "content-type": "application/json",
    "X-Luckypick-Write": "test",
  };
  await DB.prepare("INSERT INTO writer_challenge VALUES (1,?,?)")
    .bind("test", Date.now())
    .run();
  const r = await worker.fetch(
    new Request("https://test/api/import", {
      method: "POST",
      headers,
      body: JSON.stringify({
        records: [
          row,
          { ...row, url: "https://invalid.example/" },
          { ...row, form: "https://invalid.example/" },
        ],
        reports: [{ name: row.via, seen: 3 }],
        channels: [],
      }),
    }),
    { DB },
  );
  assert.equal(r.status, 200);
  assert.equal((await r.json()).count, 1);
  const data = await (
    await worker.fetch(new Request("https://test/api/public"), { DB })
  ).json();
  assert.equal(data.records.find((x) => x.id === row.id).end, "2027-01-08");
});

test("실제 YouTube RSS(UC 접두사 생략), 다줄 마감일, 2자리 연도, 오픈 폼 병합 및 8개 탭 분류", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now });
  // Real YouTube RSS strips 'UC' from <yt:channelId>
  const realXml =
    "<feed><yt:channelId>" +
    channel.slice(2) +
    "</yt:channelId><entry><yt:videoId>" +
    id +
    "</yt:videoId><title>RTX 5070 그래픽카드 구독자 이벤트</title><published>2026-12-28T01:00:00Z</published><author><name>하이라이프</name></author><media:group><media:description>구독과 댓글 추첨!\n📅 이벤트 기간\n26.12.28(월) ~ 27.01.09(토)</media:description></media:group></entry></feed>";
  const rss = await feeds([channel], async () => realXml);
  assert.equal(rss.report.failed, 0);
  const gpuEv = await checkVideo(rss.videos[0]);
  assert.equal(gpuEv.end, "2027-01-09");
  assert.equal(gpuEv.kind, "PC·그래픽카드");

  // Open Google Form without repeated date inherits full video description deadline
  const beautyVideo = {
    id: "AL3IuhsdI00",
    title: "올리브영 스킨케어 박스 구독자 나눔 이벤트",
    channelTitle: "뷰티리피",
    publishedAt: "2026-12-29",
    full: true,
    description:
      "구독자 선물 나눔합니다!\n📌 참여 기간\n~ 2027년 1월 7일(목)까지\n신청 https://forms.gle/OpenEntryForm",
  };
  const openEntryForm =
    "<form>당첨자 배송지 입력 양식<br>유튜브 닉네임과 연락처를 적어주세요.</form>";
  const beautyEv = await checkVideo(beautyVideo, async () => ({
    ...formData(openEntryForm),
    resolvedUrl: "https://docs.google.com/forms/d/e/abc/viewform",
  }));
  assert.ok(beautyEv);
  assert.equal(beautyEv.end, "2027-01-07");
  assert.equal(beautyEv.kind, "뷰티·패션·식품");

  // Range with '~까지 진행합니다' without explicit '기간/마감' keyword
  const rangeEv = ytEvent("BVHoDyremBk", {
    title: "시크릿랩 게이밍 의자 구독자 이벤트",
    publishedAt: "2026-12-29",
    description: "좋아요 + 댓글\n✅12.28(월)-1.7(목)까지 진행합니다",
  });
  assert.ok(rangeEv);
  assert.equal(rangeEv.end, "2027-01-07");
  assert.equal(rangeEv.kind, "게이밍기어·의자");
});

test("Antigravity 이어받기 토큰 인증(LUCKYPICK_SYNC_TOKEN), 증분 ID 조회 및 백업·복원", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now });
  const DB = local();
  const env = {
    DB,
    LUCKYPICK_SYNC_TOKEN: "agy-secret-sync-token",
    STANDALONE_OWNER: "local-owner",
  };
  const ev = ytEvent(id, {
    title: "배민 상품권 구독자 이벤트",
    publishedAt: "2026-12-29",
    description: "댓글 쿠폰 추첨\n이벤트 기간: 2026.12.29 ~ 2027.01.10",
  });
  const importRes = await worker.fetch(
    new Request("https://test/api/import", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        Authorization: "Bearer agy-secret-sync-token",
      },
      body: JSON.stringify({
        agent: "antigravity",
        records: [{ ...ev, via: "유튜브 웹 검색", publishedAt: "2026-12-29" }],
        reports: [{ name: "유튜브 웹 검색", seen: 5 }],
        channels: [channel],
      }),
    }),
    env,
  );
  assert.equal(importRes.status, 200);
  const rep = await (
    await worker.fetch(new Request("https://test/api/report"), env)
  ).json();
  assert.equal(rep.lastAgent, "antigravity");
  assert.equal(rep.stale, false);
  const known = await (
    await worker.fetch(new Request("https://test/api/known"), env)
  ).json();
  assert.ok(known.ids.includes("y" + id));

  // Save state & test 1-click JSON backup -> restore into fresh DB
  await worker.fetch(
    new Request("https://test/api/state", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        id: "y" + id,
        saved: true,
        status: "응모 완료",
        note: "참여 메모",
      }),
    }),
    env,
  );
  const backup = await (
    await worker.fetch(new Request("https://test/api/backup"), env)
  ).json();
  assert.equal(backup.entries.length, 1);

  const DB2 = local();
  await worker.fetch(
    new Request("https://test/api/restore", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(backup),
    }),
    { DB: DB2, STANDALONE_OWNER: "migrated-user" },
  );
  const checkEntry = DB2.prepare(
    "SELECT note,status FROM entries WHERE owner='migrated-user'",
  ).first();
  assert.equal(checkEntry.note, "참여 메모");
  assert.equal(checkEntry.status, "응모 완료");
});

