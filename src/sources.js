import { parseDocument } from "htmlparser2";
import { selectAll, selectOne } from "css-select";
import { textContent } from "domutils";
import { extraSources, parseExtra, ytEvent } from "./extra.js";
import { analyze, active, secure, validDate, videoID } from "./rules.js";
const get = (el, q) => selectOne(q, el);
const all = (el, q) => selectAll(q, el);
const txt = (el) => (el ? textContent(el).replace(/\s+/g, " ").trim() : "");
const link = (el) => secure(el?.attribs?.href);
function detail(html, selector) {
  const root = parseDocument(
    html.replace(/<(?:br|\/p|\/li|\/div)\b[^>]*>/gi, (m) => m + "\n"),
  );
  const el = get(root, selector);
  if (!el) throw Error("본문 없음");
  for (let e of all(el, "script,style,noscript")) e.children = [];
  return [
    root,
    textContent(el)
      .replace(/[^\S\n]+/g, " ")
      .replace(/\s*\n\s*/g, "\n")
      .trim(),
  ];
}
async function read(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw Error(String(r.status));
  return r.text();
}
const we = "https://www.wevity.com/";
const ac = "https://www.all-con.co.kr";
const gb = "https://giveawaybase.com/";
function date2(s) {
  return "20" + s.trim().replaceAll(".", "-");
}
export function allRows(raw) {
  return JSON.parse(raw).rows.flatMap((row) => {
    const a = get(parseDocument(row.cl_title), "a");
    const [start, end] = row.cl_date.split("~").map(date2);
    if (!/^\/view\/event\/\d+/.test(a?.attribs.href) || !active({ start, end }))
      return [];
    return [
      {
        id: "a" + row.cl_srl,
        source: "올콘",
        title: txt(a),
        host: row.cl_host,
        start,
        end,
        ref: ac + a.attribs.href,
      },
    ];
  });
}
export function weRows(raw) {
  return all(parseDocument(raw), 'a[href*="gbn=view"][href*="ix="]')
    .filter((a) => txt(a) && a.attribs.href.startsWith("?c=event"))
    .map((a) => ({
      id: "w" + a.attribs.href.split("ix=")[1],
      title: txt(a),
      source: "위비티",
      ref: we + a.attribs.href,
    }));
}
export function gbRows(raw) {
  return all(
    parseDocument(raw),
    "article.category-worldwide-2:not(.category-ended-giveaways)",
  ).flatMap((el) => {
    const a = get(el, ".gb-card-title a"),
      ref = link(a),
      title = txt(a);
    if (
      !ref.startsWith(gb) ||
      !title ||
      !/(pc\b|xbox|tech|smart|playstation|phone|airpods|headset|earbud|chatgpt|claude|gemini|subscription|\bAI\b|midjourney|perplexity|mouse|keyboard|laptop|monitor|amazon|gift card|gaming|cash|paypal|galaxy|redmi|ssd|kindle|controller|camera|ipad|macbook|gpu)/i.test(
        title,
      )
    )
      return [];
    return [
      {
        id: "g" + el.attribs.id,
        source: "GiveawayBase",
        title,
        world: true,
        ref,
      },
    ];
  });
}
export function parseDetail(x, raw) {
  if (extraSources.some(([n]) => n === x.source)) return parseExtra(x, raw);
  if (x.world) {
    const [root, body] = detail(raw, ".entry-content");
    if (get(root, "body.gb-ended-post")) return null;
    const match = body.match(
      /GIVEAWAY END\s*:?\s*([a-z]+ \d{1,2})(?:st|nd|rd|th)?,?\s*(20\d\d)/i,
    );
    const open =
      body.split(/OPEN TO\s*:/i)[1]?.split(/GIVEAWAY PRIZE/i)[0] || "";
    if (
      !match ||
      !/^.{0,15}(?:worldwide|international|global)/i.test(open.trim()) ||
      /south korea|republic of korea|excluding korea/i.test(open)
    )
      return null;
    const d = Date.parse(match[1] + " " + match[2] + " UTC");
    if (!Number.isFinite(d)) return null;
    const end = new Date(d).toISOString().slice(0, 10);
    const summary =
      body.slice(0, 240) +
      "\n" +
      body.slice(body.search(/STEP 1|GIVEAWAY END/i)).split(/Good luck/i)[0];
    return analyze({
      ...x,
      body: summary,
      end,
      url: x.ref,
      host: "Worldwide",
      zoneUnknown: true,
    });
  }
  if (x.source === "위비티") {
    const [root, body] = detail(raw, "#viewContents");
    const attr = (n) =>
      get(root, 'input[name="' + n + '"]')?.attribs.value?.trim();
    const [start, end] = attr("during")?.match(/\d{4}-\d\d-\d\d/g) || [];
    const li = (n) =>
      all(root, "li").find((e) => txt(get(e, "span.tit")) === n);
    const web = li("홈페이지"),
      awards = li("당첨자발표일");
    const announce = txt(awards).match(/\d{4}-\d\d-\d\d/)?.[0];
    return analyze({
      ...x,
      title: attr("name") || x.title,
      host: attr("agent"),
      body,
      start,
      end,
      announce,
      notice: awards && link(get(awards, "a")),
      url: (web && link(get(web, "a"))) || x.ref,
    });
  }
  const [root, body] = detail(raw, "#contest_body");
  const prize = all(root, "tr").find((e) => txt(get(e, "th")) === "시상내역");
  return analyze({
    ...x,
    prize: prize ? txt(get(prize, "td")) : "",
    body,
    url: link(get(root, 'a[title*="접수처"]')) || x.ref,
  });
}
export async function yt(key, keyword) {
  const queries = [
    "구독자 이벤트 댓글",
    "worldwide giveaway",
    "AI 구독권 이벤트",
    "ChatGPT Plus subscription giveaway",
    "プレゼント企画",
    "全球抽獎",
    "sorteo internacional",
    "sorteio mundial",
  ];
  const q =
    keyword || queries[Math.floor(Date.now() / 43200000) % queries.length];
  const call = async (path, params) => {
    const res = await fetch(
      "https://www.googleapis.com/youtube/v3/" +
        path +
        "?" +
        new URLSearchParams({ ...params, part: "snippet", maxResults: 25 }),
      {
        headers: { "X-Goog-Api-Key": key },
        redirect: "error",
        signal: AbortSignal.timeout(12000),
      },
    );
    if (!res.ok) throw Error("YouTube");
    return res.json();
  };
  const result = await call("search", {
    q,
    type: "video",
    order: "date",
    publishedAfter: new Date(Date.now() - 21 * 86400000).toISOString(),
  });
  if (!result.items.length) return [];
  const items = await call("videos", {
    id: result.items.map((x) => x.id.videoId).join(","),
  });
  return items.items
    .map(({ id, snippet }) => ytEvent(id, snippet))
    .filter(Boolean);
}
export async function scan(key, limit = 11, knownIds = new Set()) {
  const records = [],
    reports = [];
  const sources = [
    ...extraSources,
    ["위비티", we + "?c=event", weRows],
    ["올콘", ac + "/page/ajax.event_list.php", allRows],
    ["GiveawayBase", gb + "category/worldwide-2/", gbRows],
  ];
  await Promise.all(
    sources.map(async ([name, url, parser]) => {
      let report = { name, count: 0, failed: 0, seen: 0, skipped: 0 };
      reports.push(report);
      try {
        // Only the scheduled collector traverses additional listing pages.
        const pages = {
          위비티: ["&s=1&gp=2", "&s=1&gp=3", "&s=1&sp=contents&sw=유튜브"].map(
            (s) => url + s,
          ),
          올콘: [url + "?page=2", url + "?page=3"],
          콘테스트코리아: [url + "&pg=2", url + "&pg=3", url + "&pg=4"],
          GiveawayBase: [gb + "category/software-2/", url + "page/2/"],
        };
        const more = [];
        for (const page of (limit > 28
          ? pages[name]
          : name === "GiveawayBase"
            ? pages[name].slice(0, 1)
            : []) || []) {
          try {
            more.push(...parser(await read(page)));
          } catch {
            report.failed++;
          }
        }
        const rows = [
          ...new Map(
            [...parser(await read(url)), ...more].map((x) => [x.id, x]),
          ).values(),
        ];
        if (!rows.length && name !== "정책브리핑") throw Error();
        const freshRows = rows.filter((x) => {
          if (knownIds.has(x.id)) {
            report.skipped++;
            return false;
          }
          return true;
        });
        const jobs = freshRows
          .sort(
            (a, b) =>
              Number(/유튜브|구독자|YouTube|구독권/i.test(b.title)) -
              Number(/유튜브|구독자|YouTube|구독권/i.test(a.title)),
          )
          .slice(0, limit);
        report.seen = jobs.length + report.skipped;
        await Promise.all(
          [1, 2].map(async () => {
            while (jobs.length) {
              const x = jobs.shift();
              try {
                const event = parseDetail(x, x.body ? "" : await read(x.ref));
                if (event) {
                  report.count++;
                  records.push(event);
                }
              } catch {
                report.failed++;
              }
            }
          }),
        );
      } catch {
        report.error = true;
      }
    }),
  );
  if (key) {
    try {
      const list = await yt(key);
      records.push(...list);
      reports.push({ name: "YouTube", count: list.length });
    } catch {
      reports.push({ name: "YouTube", error: true });
    }
  }
  return { records, reports, time: Date.now() };
}
export function unique(list) {
  const links = new Map(),
    rows = [];
  for (const x of list) {
    const u = new URL(x.url);
    let key = u.hostname.replace(/^www\./, "") + u.pathname.replace(/\/$/, "");
    if (
      u.pathname === "/" ||
      (u.searchParams.size && !/instagram\.com/.test(u.hostname))
    )
      key = x.url;
    const video =
      videoID(x.url) ||
      videoID(x.body?.match(/https:\/\/youtu\.be\/[\w-]{11}/)?.[0]);
    const subject = x.title
      ?.replace(/^\[[^\]]+\]\s*/, "")
      .replace(/[\s!.,·]/g, "")
      .toLowerCase();
    const titlekey =
      subject?.length > 7 && !x.world && x.end
        ? "name:" + subject + ":" + x.end
        : "";
    const keys = [
      key,
      titlekey,
      video ? "yt:" + video : "",
      x.form,
      x.url.includes("forms.gle/") ? x.url : "",
    ].filter(Boolean);
    let found = keys.map((k) => links.get(k)).find(Boolean);
    if (!found) {
      found = {
        ...x,
        sources: [x.source],
        video: video ? "https://www.youtube.com/watch?v=" + video : "",
      };
      rows.push(found);
    } else {
      if (!found.sources.includes(x.source)) found.sources.push(x.source);
      if (!found.video && video)
        found.video = "https://www.youtube.com/watch?v=" + video;
      if (!found.form) found.form = x.form;
      if (x.needs?.some((t) => t.includes("영상 링크가 다름"))) {
        found.needs = [...new Set([...(found.needs || []), ...x.needs])];
      }
      if (!found.video && x.video) found.video = x.video;
      if (!found.announce) found.announce = x.announce;
    }
    for (let k of keys) links.set(k, found);
  }
  return rows;
}
