import { parseDocument } from "htmlparser2";
import { selectAll, selectOne } from "css-select";
import { textContent } from "domutils";
import { secure, today, videoID } from "./rules.js";
const hosts = new Set([
  "www.wevity.com",
  "www.all-con.co.kr",
  "giveawaybase.com",
  "www.contestkorea.com",
  "gleam.io",
  "www.korea.kr",
  "www.instagram.com",
  "instagram.com",
  "m.blog.naver.com",
  "blog.naver.com",
  "www.youtube.com",
  "youtube.com",
  "youtu.be",
  "m.youtube.com",
  "www.gift-car.kr",
  "share.beautifulstore.org",
]);
export function noticeLink(s) {
  if (!secure(s)) return "";
  const url = new URL(s);
  if (
    !hosts.has(url.hostname) ||
    url.port ||
    url.pathname === "/" ||
    url.href.length > 1000
  )
    return "";
  if (url.hostname === "blog.naver.com") url.hostname = "m.blog.naver.com";
  url.hash = "";
  return url.href;
}
export function aliases(input) {
  return [
    ...new Set(
      String(input)
        .normalize("NFKC")
        .split(/[\n,]/)
        .map((x) => x.trim().replace(/^@/, ""))
        .filter((x) => /^[\p{L}\p{N}_. -]{2,40}$/u.test(x)),
    ),
  ].slice(0, 12);
}
export function matchWinner(raw, names) {
  const text = raw
    .normalize("NFKC")
    .replace(/[\u200b-\u200d]/g, "")
    .replace(/\s+/g, " ");
  const header =
    /당첨자\s*(?:명단|리스트|안내|발표|공개|결과|[：:])|당첨\s*(?:명단|결과|발표)|당첨을?\s*축하|축하드립니다|winners?\s*(?:are|list|announcement|[：:])|congratulations (?:to|@)|当選者(?:発表|一覧)|中奖名单/gi;
  const blocks = [...text.matchAll(header)];
  for (const h of blocks) {
    const tail = text.slice(h.index, h.index + 350);
    if (
      /^(?:당첨자?\s*발표|winner announcement)\s*[:：]?\s*(?:예정|추후|개별|\d{1,4}[.-]?\s*(?:월|년|\.|\/|\d))/i.test(
        tail,
      )
    )
      continue;
    for (const n of names) {
      const pattern = new RegExp(
        "(?:^|[^\\p{L}\\p{N}_.-])@?" +
          n.replace(/[.]/g, "\\.") +
          "(?![\\p{L}\\p{N}_-]|\\.[\\p{L}\\p{N}])",
        "iu",
      );
      const hay = /축하/.test(h[0])
        ? text.slice(Math.max(0, h.index - 55), h.index + 70)
        : tail;
      if (pattern.test(hay))
        return { outcome: "당첨 후보", evidence: h[0] + " · " + n + " 일치" };
    }
  }
  return {
    outcome: blocks.length ? "일치 미확인" : "발표 미확인",
    evidence: "",
  };
}
export function defaultLink(x) {
  const yt = x.body.match(
    /https:\/\/(?:youtu\.be\/|(?:www\.)?youtube\.com\/watch\?v=)[\w-]{11}/,
  )?.[0];
  return (
    noticeLink(x.notice) ||
    noticeLink(yt) ||
    noticeLink(x.url) ||
    noticeLink(x.ref)
  );
}
async function announced(url, key) {
  const id = videoID(url);
  if (id && key) {
    const google = async (path, query) => {
      const r = await fetch(
        "https://www.googleapis.com/youtube/v3/" +
          path +
          "?" +
          new URLSearchParams({ part: "snippet", ...query }),
        {
          headers: { "X-Goog-Api-Key": key },
          signal: AbortSignal.timeout(8000),
          redirect: "error",
        },
      );
      if (!r.ok) throw Error();
      return (await r.json()).items;
    };
    const video = (await google("videos", { id }))[0]?.snippet;
    if (!video) throw Error();
    const comments = await google("commentThreads", {
      videoId: id,
      maxResults: 100,
      order: "relevance",
      textFormat: "plainText",
    }).catch(() => []);
    return [
      video.description,
      ...comments
        .map((x) => x.snippet.topLevelComment.snippet)
        .filter((c) => c.authorChannelId?.value === video.channelId)
        .map((c) => c.textDisplay),
    ];
  }
  const res = await fetch(url, {
    signal: AbortSignal.timeout(8000),
    redirect: "error",
    headers: { Accept: "text/html" },
  });
  if (!res.ok || !res.headers.get("content-type")?.includes("text/html"))
    throw Error();
  const reader = res.body.getReader(),
    decoder = new TextDecoder();
  let html = "",
    size = 0;
  for (;;) {
    const part = await reader.read();
    if (part.done) break;
    if ((size += part.value.length) > 2000000) {
      await reader.cancel();
      break;
    }
    html += decoder.decode(part.value, { stream: true });
  }
  const doc = parseDocument(html);
  const main = selectOne(
    "#viewContents,#contest_body,.media_view_cont,.campaign-description,.entry-content,.se-main-container,#postViewArea,article,main",
    doc,
  );
  let text = "";
  if (main) {
    for (const n of selectAll(
      "script,style,nav,footer,aside,.comments,#comments,.comment-list,form",
      main,
    ))
      n.children = [];
    text = textContent(main);
  } else
    text =
      selectOne('meta[property="og:description"]', doc)?.attribs.content || "";
  if (
    text.trim().length < 15 ||
    /sign in to continue|enable javascript|log in to instagram/i.test(text)
  )
    throw Error();
  return [text];
}
export async function runChecks(db, key, uid = "", max = 12) {
  const rows = await db
    .prepare(
      "SELECT e.owner,e.id,v.data,p.aliases,c.url,c.checked FROM entries e JOIN events v ON v.id=e.id JOIN profiles p ON p.owner=e.owner LEFT JOIN checks c ON e.owner=c.owner AND e.id=c.id WHERE e.status='응모 완료' AND p.aliases!='' AND COALESCE(c.outcome,'')!='당첨 후보' AND (?='' OR e.owner=?) ORDER BY COALESCE(c.checked,0)",
    )
    .bind(uid, uid)
    .all();
  const jobs = rows.results
    .map((r) => ({ ...r, event: JSON.parse(r.data) }))
    .filter(
      (r) =>
        (r.event.announce || r.event.end) <= today() &&
        (!r.checked || Date.now() - r.checked > (uid ? 60000 : 3600000)),
    )
    .slice(0, max);
  const summary = { checked: 0, matches: 0, unavailable: 0 };
  await Promise.all(
    [1, 2, 3].map(async () => {
      while (jobs.length) {
        const r = jobs.shift(),
          url = noticeLink(r.url) || defaultLink(r.event);
        let result = { outcome: "원문 확인 필요", evidence: "" };
        try {
          if (url) {
            const parts = await announced(url, key);
            const checks = parts.map((t) => matchWinner(t, aliases(r.aliases)));
            result =
              checks.find((x) => x.outcome === "당첨 후보") ||
              checks.find((x) => x.outcome === "일치 미확인") ||
              checks[0];
          }
        } catch {}
        if (result.outcome === "당첨 후보") summary.matches++;
        if (result.outcome === "원문 확인 필요") summary.unavailable++;
        await db
          .prepare(
            "INSERT INTO checks(owner,id,checked,outcome,evidence) SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM profiles WHERE owner=? AND aliases=?) ON CONFLICT(owner,id) DO UPDATE SET checked=excluded.checked,outcome=excluded.outcome,evidence=excluded.evidence WHERE url=?",
          )
          .bind(
            r.owner,
            r.id,
            Date.now(),
            result.outcome,
            result.evidence,
            r.owner,
            r.aliases,
            r.url || "",
          )
          .run();
        summary.checked++;
      }
    }),
  );
  return summary;
}
