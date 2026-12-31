import { parseDocument } from "htmlparser2";
import { selectAll, selectOne } from "css-select";
import { textContent, getElementsByTagName } from "domutils";
import { today, validDate, videoID } from "./rules.js";
import { ytEvent } from "./extra.js";

const day = 86400000;
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const text = (e) =>
  e
    ? textContent(e)
        .replace(/새 창 열림/g, "")
        .trim()
    : "";
const channelRE = /^UC[\w-]{22}$/;
const eventRE =
  /이벤트|나눔|추첨|증정|공짜|경품|기프티콘|상품권|구독자\s*선물|선물\s*(?:박스|드림|드려요)|giveaway|give away|プレゼント企画/i;
const resultRE =
  /당첨자?\s*(?:공개|발표)|(?:종료|마감)\s*[\])】]|이벤트\s*결과|결과\s*발표|winner[s ]*announcement|giveaway (?:closed|ended)/i;

// Known active Korean & global giveaway YouTube channels (seed pool)
const SEED_CHANNELS = [
  "UCXfFPHbEIw-LlxBQx7JSQsQ", // 해용 (테크·게이밍기어·의자)
  "UChvuTqB8OWpt7UVoTvJgYlQ", // 하이라이프PC (그래픽카드·조립PC)
  "UChXOKeqCxhM3AjyNb7rAAOw", // 미니PC·테크 리뷰
  "UCKmRwsGQK9ee93t8nZ0zn1A", // 조립PC·부품
  "UC07J3ad0m5xV4vR2C2C1c4Q", // IT·가전
];

export function publication(t, now = Date.now()) {
  if (!t) return "";
  const clean = t
    .replace(/^(?:스트리밍\s*시간|최초\s*공개|게시일|Streamed)\s*[:：]?\s*/i, "")
    .trim();
  const relative = clean.match(/^(\d+)\s*(초|분|시간|일|주|개월)\s*전$/);
  if (relative) {
    const unit = {
      초: 1000,
      분: 60000,
      시간: 3600000,
      일: day,
      주: 7 * day,
      개월: 28 * day,
    }[relative[2]];
    return today(now - Number(relative[1]) * unit);
  }
  const eng = clean.match(
    /^(\d+)\s*(second|minute|hour|day|week|month)s?\s*ago$/i,
  );
  if (eng) {
    const unit = {
      second: 1000,
      minute: 60000,
      hour: 3600000,
      day,
      week: 7 * day,
      month: 28 * day,
    }[eng[2].toLowerCase()];
    return today(now - Number(eng[1]) * unit);
  }
  const date = clean.replace(/\.$/, "").replaceAll(".", "-");
  return validDate(date) ? date : "";
}

export function naverVideos(raw, now = Date.now()) {
  const doc = parseDocument(raw);
  const videos = new Map();
  const video =
    'a[href*="youtube.com/watch?"], a[href*="youtube.com/shorts/"], a[href*="youtu.be/"]';
  const channel = 'a[href^="https://www.youtube.com/channel/"]';
  for (const a of selectAll(video, doc)) {
    const id = videoID(a.attribs.href);
    if (!id || videos.has(id)) continue;
    let row = a.parent;
    for (let i = 0; row && i < 8; i++, row = row.parent) {
      const host = selectOne(channel, row);
      if (!host) continue;
      const links = selectAll(video, row);
      if (links.length < 2) continue;
      if (links.some((l) => videoID(l.attribs.href) !== id)) break;
      const channelId = host.attribs.href.split("/")[4];
      if (!channelRE.test(channelId)) break;
      const names = links
        .map(text)
        .filter((t) => t && !publication(t, now) && !/^[\d:]+$/.test(t));
      const publishedAt = selectAll("span", row)
        .map((e) => publication(text(e), now))
        .find(Boolean);
      if (!names.length || !publishedAt) continue;
      videos.set(id, {
        id,
        channelId,
        channelTitle:
          selectAll(channel, row).map(text).find(Boolean) || "YouTube",
        title: names[0].slice(0, 200),
        description: names.slice(1).join("\n").slice(0, 2500),
        publishedAt,
      });
      break;
    }
  }
  return [...videos.values()];
}

export function youtubeSearchVideos(raw, now = Date.now()) {
  const m = raw.match(/var ytInitialData\s*=\s*(\{.+?\});<\/script>/s);
  if (!m) return [];
  let data;
  try {
    data = JSON.parse(m[1]);
  } catch {
    return [];
  }
  const sections =
    data.contents?.twoColumnSearchResultsRenderer?.primaryContents
      ?.sectionListRenderer?.contents || [];
  const videos = new Map();
  for (const sec of sections) {
    for (const item of sec.itemSectionRenderer?.contents || []) {
      const v = item.videoRenderer;
      if (!v || !/^[\w-]{11}$/.test(v.videoId || "") || videos.has(v.videoId))
        continue;
      const ownerRun =
        v.ownerText?.runs?.[0] || v.longBylineText?.runs?.[0] || {};
      const channelId =
        ownerRun.navigationEndpoint?.browseEndpoint?.browseId || "";
      const title = (
        v.title?.runs?.map((r) => r.text).join("") ||
        v.title?.simpleText ||
        ""
      )
        .trim()
        .slice(0, 200);
      const pubRaw = v.publishedTimeText?.simpleText || "";
      const publishedAt = publication(pubRaw, now) || today(now);
      const snippet = (v.detailedMetadataSnippets || [])
        .map((s) => s.snippetText?.runs?.map((r) => r.text).join("") || "")
        .join("\n")
        .slice(0, 2000);
      if (!title) continue;
      videos.set(v.videoId, {
        id: v.videoId,
        channelId: channelRE.test(channelId) ? channelId : "",
        channelTitle: (ownerRun.text || "YouTube").slice(0, 80),
        title,
        description: snippet,
        publishedAt,
      });
    }
  }
  return [...videos.values()];
}

export function parseWatchHtml(raw, id) {
  const descMatch =
    raw.match(/"attributedDescription":\{"content":"((?:\\.|[^"\\])*)"/) ||
    raw.match(/"shortDescription":"((?:\\.|[^"\\])*)"/);
  let description = "";
  if (descMatch) {
    try {
      description = JSON.parse('"' + descMatch[1] + '"').slice(0, 6000);
    } catch {}
  }
  const ogTitle =
    raw.match(/<meta property="og:title" content="([^"]+)"/) ||
    raw.match(/<meta name="title" content="([^"]+)"/) ||
    raw.match(/<title>([^<]+?)(?:\s*-\s*YouTube)?<\/title>/);
  const jsonTitle = raw.match(
    /"videoPrimaryInfoRenderer":\{"title":\{"runs":\[\{"text":"((?:\\.|[^"\\])*)"/,
  );
  let title = "";
  if (jsonTitle) {
    try {
      title = JSON.parse('"' + jsonTitle[1] + '"');
    } catch {}
  }
  if (!title && ogTitle) {
    title = ogTitle[1]
      .replaceAll("&quot;", '"')
      .replaceAll("&#39;", "'")
      .replaceAll("&amp;", "&")
      .trim();
  }
  const authorMatch = raw.match(/"author":"((?:\\.|[^"\\])*)"/);
  let channelTitle = "YouTube";
  if (authorMatch) {
    try {
      channelTitle = JSON.parse('"' + authorMatch[1] + '"');
    } catch {}
  }
  const cidMatch = raw.match(/"channelId":"(UC[\w-]{22})"/);
  const pubMatch =
    raw.match(/"publishDate":"(\d{4}-\d\d-\d\d)/) ||
    raw.match(/"uploadDate":"(\d{4}-\d\d-\d\d)/);
  if (!title && !description) return null;
  return {
    id,
    channelId: cidMatch?.[1] || "",
    channelTitle,
    title: title.slice(0, 200),
    description,
    publishedAt: pubMatch?.[1] || today(),
    full: true,
  };
}

export function feedVideos(xml, channelId) {
  const doc = parseDocument(xml, { xmlMode: true });
  const get = (node, name) =>
    text(getElementsByTagName(name, node, true, 1)[0]);
  const rawCid = get(doc, "yt:channelId");
  if (
    !getElementsByTagName("feed", doc, true, 1).length ||
    (rawCid !== channelId && "UC" + rawCid !== channelId)
  )
    throw Error("채널 피드 확인 실패");
  return getElementsByTagName("entry", doc, true, 15)
    .map((e) => ({
      id: get(e, "yt:videoId"),
      channelId,
      channelTitle: get(e, "name"),
      title: get(e, "title").slice(0, 200),
      description: get(e, "media:description").slice(0, 6000),
      publishedAt: get(e, "published"),
      full: true,
    }))
    .filter((v) => /^[\w-]{11}$/.test(v.id));
}

async function load(url, browser = false) {
  const r = await fetch(url, {
    signal: AbortSignal.timeout(8500),
    redirect: "manual",
    headers: browser
      ? {
          "User-Agent": UA,
          "Accept-Language": "ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7",
          Accept:
            "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        }
      : undefined,
  });
  if (!r.ok) throw Error(String(r.status));
  return r.text();
}
const loadBrowser = (url) => load(url, true);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function fetchVideoDetail(id, read = loadBrowser) {
  if (!/^[\w-]{11}$/.test(id || "")) return null;
  const html = await read("https://www.youtube.com/watch?v=" + id);
  return parseWatchHtml(html, id);
}

async function pool(items, run, n = 3) {
  const jobs = [...items];
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (jobs.length) await run(jobs.shift());
    }),
  );
}

export async function feeds(channels, read = load, limit = 48) {
  const videos = [],
    report = { name: "YouTube RSS", seen: 0, failed: 0, count: 0 };
  const ids = [
    ...new Set(
      channels.filter((s) => typeof s === "string" && channelRE.test(s)),
    ),
  ].slice(0, limit);
  await pool(
    ids,
    async (id) => {
      try {
        const rows = feedVideos(
          await read(
            "https://www.youtube.com/feeds/videos.xml?channel_id=" + id,
          ),
          id,
        );
        videos.push(...rows);
      } catch {
        report.failed++;
      }
    },
    5,
  );
  report.seen = ids.length;
  report.error = ids.length > 0 && report.failed === ids.length;
  return { videos, report };
}

const formRE =
  /https:\/\/(?:forms\.gle\/[a-zA-Z0-9_-]{6,80}|docs\.google\.com\/forms\/d\/(?:e\/)?[\w-]+\/viewform|form\.naver\.com\/response\/[\w-]+|naver\.me\/[\w-]{5,32})\b/g;

export function formData(raw) {
  const doc = parseDocument(
    raw.replace(/<(?:br|\/p|\/div|\/li)\b[^>]*>/gi, "\n$&"),
  );
  for (const el of selectAll("script,style,noscript,textarea,button", doc))
    el.children = [];
  const body = text(selectOne("form", doc) || selectOne("body", doc))
    .split(/Never submit passwords|비밀번호를 제출하지/)[0]
    .replace(/Your answer|내 답변|Required|SubmitClear form/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim()
    .slice(0, 4300);
  if (
    !body ||
    /응답을 받지 않|응답이 마감|no longer accepting|접수가 종료|마감되었습니다|참여 기간이 종료/i.test(
      body,
    )
  )
    return null;
  const item = selectAll('[role="listitem"]', doc).find((el) =>
    /받고 싶은 (?:경품|선물)|경품 선택|원하는 (?:경품|선물|제품)/.test(
      text(el),
    ),
  );
  const prize =
    item &&
    selectAll('[role="radio"],[role="option"],[role="checkbox"]', item)
      .map((e) => e.attribs["data-value"] || text(e))
      .filter(Boolean)
      .join(" / ")
      .slice(0, 180);
  return { body, prize };
}

async function readForm(url) {
  if (url.startsWith("https://forms.gle/")) {
    const r = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(7000),
    });
    const next = r.headers.get("location") || "";
    await r.body?.cancel();
    if (
      !/^https:\/\/docs\.google\.com\/forms\/d\/(?:e\/)?[\w-]+\/viewform(?:[?#]|$)/.test(
        next,
      )
    )
      throw Error("공개 신청서 아님");
    url = next.split(/[?#]/)[0];
  } else if (url.startsWith("https://naver.me/")) {
    const r = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(7000),
    });
    const next = r.headers.get("location") || "";
    await r.body?.cancel();
    if (!/^https:\/\/form\.naver\.com\/response\/[\w-]+/.test(next))
      return { skip: true };
    url = next.split(/[?#]/)[0];
  }
  const parsed = formData(await loadBrowser(url));
  return parsed ? { ...parsed, resolvedUrl: url } : null;
}

export function recent(v, now = Date.now()) {
  const ts = Date.parse(v.publishedAt);
  return (
    ts >= now - 30 * day &&
    ts <= now + day &&
    eventRE.test(v.title + " " + v.description) &&
    !resultRE.test(v.title)
  );
}

const formDateLineRE =
  /(?:마감|기한|(?:참여|응모|진행|신청|이벤트|행사|접수|모집)?\s*(?:기간|일정)|까지|ends?\b|deadline)[^\n]{0,35}\d{1,2}\s*[월.\/-]\s*\d{1,2}/i;

export async function checkVideo(v, read = readForm) {
  const rawForms = [...new Set(v.description.match(formRE) || [])];
  if (rawForms.length) {
    const validForms = [];
    for (const f of rawForms.slice(0, 3)) {
      const data = await read(f);
      if (data?.skip) continue;
      if (!data) continue;
      validForms.push({ url: data.resolvedUrl || f, data });
    }
    if (!validForms.length && rawForms.every((u) => !u.includes("naver.me/")))
      return null;
    if (validForms.length) {
      const { url: formUrl, data } = validForms[0];
      const warnings = v.description
        .split(/[\n!]|[。]|\. /)
        .filter((t) =>
          /구매\s*(?:필수|인증|후)|결제\s*필수|유료\s*회원|제주|배송비|배송료|관세|제세|shipping|residents?|purchase required|only\b|taxes|customs/i.test(
            t,
          ),
        )
        .join("\n");
      // 1. Try extracting deadline directly from the form itself first
      if (eventRE.test(data.body) && ytEvent(v.id, { ...v, description: data.body })) {
        const ev = ytEvent(v.id, {
          ...v,
          description: data.body + (warnings ? "\n영상 설명\n" + warnings : ""),
          prize: data.prize || v.prize,
          form: formUrl,
        });
        if (ev && validForms.length > 1)
          ev.needs.push("복수 신청서 링크 확인");
        return ev;
      }
      // 2. If the form had its own explicit deadline (e.g. expired) or disqualifying condition, do NOT fall back
      if (formDateLineRE.test(data.body)) return null;
      // 3. Open entry/shipping form without a repeated date -> combine authoritative video description + form rules
      if (v.full || !/콘테스트|투표/.test(v.description)) {
        const ev = ytEvent(v.id, {
          ...v,
          description: v.description + "\n신청서 안내\n" + data.body,
          prize: data.prize || v.prize,
          form: formUrl,
        });
        if (ev && validForms.length > 1)
          ev.needs.push("복수 신청서 링크 확인");
        return ev;
      }
      return null;
    }
  }
  return ytEvent(v.id, v);
}

export async function searchVideosNoKey(keyword, limit = 12) {
  const q = (keyword || "구독자 이벤트").trim();
  const page = await loadBrowser(
    "https://www.youtube.com/results?search_query=" +
      encodeURIComponent(q) +
      "&sp=EgQIBBAB",
  );
  const found = youtubeSearchVideos(page).filter((v) => !resultRE.test(v.title));
  if (!found.length) return [];
  const cids = [...new Set(found.map((v) => v.channelId).filter(Boolean))].slice(
    0,
    18,
  );
  const rss = await feeds(cids, load, 18);
  const rssMap = new Map(rss.videos.map((v) => [v.id, v]));
  const enriched = [];
  await pool(
    found.slice(0, limit),
    async (v) => {
      const full =
        rssMap.get(v.id) ||
        (await fetchVideoDetail(v.id).catch(() => null)) ||
        v;
      if (!recent(full)) return;
      const ev = await checkVideo(full).catch(() => null);
      if (ev) enriched.push({ ...ev, via: "유튜브 직접 검색" });
    },
    4,
  );
  return enriched;
}

export async function discover(options = {}) {
  const knownIds = new Set(options.knownIds || []);
  const seedChannels = [
    ...new Set([...SEED_CHANNELS, ...(options.channels || [])]),
  ];
  const ytReport = { name: "유튜브 웹 검색", count: 0, seen: 0, failed: 0 };
  const report = { name: "네이버 동영상 검색", count: 0, seen: 0, failed: 0 };
  const naver = "https://search.naver.com/search.naver?";
  const slot = Math.floor(Date.now() / 21600000); // 6-hour rotation slot
  const rotate = (list, count) => {
    if (list.length <= count) return list;
    const offset = (slot * count) % list.length;
    return list.slice(offset).concat(list.slice(0, offset)).slice(0, count);
  };

  // Core queries across all prize domains + rotated specialized queries (No API Key!)
  const ytQueries = [
    ["구독자 이벤트", "EgQIAxAB"], // This week - catches freshest uploads
    ["유튜브 댓글 이벤트", "EgQIBBAB"],
    ["구독자 이벤트 그래픽카드", "EgQIBBAB"],
    ["구독자 이벤트 의자", "EgQIBBAB"],
    ["구독자 이벤트 기프티콘", "EgQIBBAB"],
    ["구독자 나눔 이벤트", "EgQIBBAB"],
    ...rotate(
      [
        "RTX 구독자 이벤트",
        "조립PC 구독자 이벤트",
        "게이밍 모니터 구독자 이벤트",
        "노트북 구독자 이벤트",
        "게이밍 의자 이벤트",
        "구독자 이벤트 키보드",
        "구독자 이벤트 마우스",
        "구독자 이벤트 헤드셋",
        "데스크셋업 구독자 이벤트",
        "아이패드 구독자 이벤트",
        "에어팟 구독자 이벤트",
        "생활가전 구독자 이벤트",
        "스마트폰 구독자 이벤트",
        "댓글 이벤트 상품권",
        "배민 상품권 이벤트",
        "스타벅스 구독자 이벤트",
        "치킨 구독자 이벤트",
        "올리브영 구독자 이벤트",
        "뷰티 구독자 이벤트",
        "화장품 나눔 이벤트",
        "구독자 선물 박스",
        "AI 구독권 이벤트",
        "만 구독자 이벤트",
        "구독자 감사 이벤트",
        "worldwide tech giveaway",
        "AI subscription giveaway",
      ],
      8,
    ).map((q) => [q, "EgQIBBAB"]),
  ];

  const naverQueries = [
    "구독자 이벤트",
    "유튜브 댓글 이벤트",
    "구독자 이벤트 의자",
    "구독자 이벤트 그래픽카드",
    ...rotate(
      [
        "구독자 이벤트 키보드",
        "구독자 이벤트 마우스",
        "구독자 이벤트 노트북",
        "게이밍 모니터 이벤트",
        "구독자 이벤트 기프티콘",
        "댓글 이벤트 상품권",
        "올리브영 구독자 이벤트",
        "뷰티 구독자 이벤트",
        "구독자 나눔",
        "AI 구독권 이벤트",
        "구독자 감사 이벤트",
        "아이패드 구독자 이벤트",
      ],
      4,
    ),
  ];

  // Stage 1A & 1B: Run YouTube direct web search & paced Naver video search in parallel
  const [ytFound, naverFound] = await Promise.all([
    (async () => {
      const list = [];
      await pool(
        ytQueries,
        async ([q, sp]) => {
          try {
            const page = await loadBrowser(
              "https://www.youtube.com/results?search_query=" +
                encodeURIComponent(q) +
                "&sp=" +
                sp,
            );
            list.push(
              ...youtubeSearchVideos(page).filter(
                (v) => !resultRE.test(v.title),
              ),
            );
          } catch {
            ytReport.failed++;
          }
        },
        4,
      );
      return list;
    })(),
    (async () => {
      const list = [];
      await pool(
        naverQueries,
        async (q) => {
          try {
            await sleep(160);
            const page = await loadBrowser(
              naver + "where=video&query=" + encodeURIComponent(q),
            );
            if (!page.includes("검색옵션") && !page.includes("검색결과"))
              throw Error("검색 실패");
            list.push(...naverVideos(page).filter((v) => recent(v)));
          } catch {
            report.failed++;
          }
        },
        2,
      );
      return list;
    })(),
  ]);

  const ytIds = new Set(ytFound.map((v) => v.id));
  ytReport.seen = new Set(ytFound.map((v) => v.id)).size;
  ytReport.error = ytQueries.length > 0 && ytReport.failed === ytQueries.length;

  const naverMap = new Map(naverFound.map((v) => [v.id, v]));
  report.seen = naverMap.size;
  report.error =
    naverQueries.length > 0 && report.failed === naverQueries.length;

  const indexed = new Map();
  for (const v of [...ytFound, ...naverFound]) {
    if (!indexed.has(v.id)) indexed.set(v.id, v);
  }

  // Balanced multi-category scoring (no hardware-only bias)
  const priority = (v) =>
    Number(
      /구독자\s*(?:이벤트|나눔|선물)|댓글\s*이벤트|giveaway/i.test(v.title),
    ) *
      4 +
    Number(
      /그래픽카드|RTX|의자|키보드|마우스|모니터|노트북|아이패드|에어팟|올리브영|상품권|기프티콘|치킨|스타벅스|배민|구독권|선물/i.test(
        v.title,
      ),
    ) *
      3;

  const rows = [...indexed.values()].sort(
    (a, b) =>
      priority(b) - priority(a) || b.publishedAt.localeCompare(a.publishedAt),
  );

  // Stage 2: Bulk YouTube Official RSS across discovered + seed channels (up to 48 channels)
  const discoveredCids = rows.map((v) => v.channelId).filter(Boolean);
  const allChannelIds = [...new Set([...discoveredCids, ...seedChannels])];
  const channels = [
    ...allChannelIds.slice(0, 32),
    ...rotate(allChannelIds.slice(32), 16),
  ];
  const rss = await feeds(channels, load, 48);
  const items = new Map(
    rss.videos.filter((v) => recent(v)).map((v) => [v.id, v]),
  );

  // Stage 3: Direct YouTube Watch fallback for top missing videos not in latest 15 RSS entries
  const missing = rows.filter(
    (v) =>
      !items.has(v.id) &&
      !knownIds.has("y" + v.id) &&
      eventRE.test(v.title + " " + v.description),
  );
  const watchJobs = [
    ...missing.slice(0, 12),
    ...rotate(missing.slice(12), 6),
  ];
  await pool(
    watchJobs,
    async (v) => {
      try {
        const detail = await fetchVideoDetail(v.id);
        if (detail?.description) {
          const merged = {
            ...v,
            ...detail,
            title: detail.title || v.title,
            channelId: detail.channelId || v.channelId,
            channelTitle:
              detail.channelTitle && detail.channelTitle !== "YouTube"
                ? detail.channelTitle
                : v.channelTitle,
          };
          if (recent(merged)) items.set(v.id, merged);
        }
      } catch {
        ytReport.failed++;
      }
    },
    3,
  );

  // Stage 4: Parse deadlines, Google/Naver Forms, and eligibility (skipping already-known active video IDs)
  const records = [];
  const rssIds = new Set(rss.videos.map((x) => x.id));
  const candidates = [...items.values()]
    .filter((v) => !knownIds.has("y" + v.id))
    .sort(
      (a, b) =>
        priority(b) - priority(a) || b.publishedAt.localeCompare(a.publishedAt),
    )
    .slice(0, 95);

  await pool(
    candidates,
    async (v) => {
      const stats = rssIds.has(v.id)
        ? rss.report
        : ytIds.has(v.id)
          ? ytReport
          : report;
      try {
        const event = await checkVideo(v);
        if (event) {
          records.push({ ...event, via: stats.name });
          stats.count++;
        }
      } catch {
        stats.detailFailed = (stats.detailFailed || 0) + 1;
      }
    },
    4,
  );

  // Track channels that yielded valid giveaway events so future runs prioritize them
  const winningChannels = [
    ...new Set([
      ...records
        .map((r) => items.get(r.id.slice(1))?.channelId)
        .filter((c) => channelRE.test(c || "")),
      ...channels,
    ]),
  ].slice(0, 60);

  return {
    records,
    reports: [ytReport, report, rss.report],
    channels: winningChannels,
  };
}
