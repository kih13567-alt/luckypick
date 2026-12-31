import { parseDocument } from "htmlparser2";
import { selectAll, selectOne } from "css-select";
import { textContent } from "domutils";
import { active, analyze, today, secure, videoID } from "./rules.js";
const ck = "https://www.contestkorea.com/boad/bd_event/";
const gl = "https://gleam.io/giveaways";
const kr = "https://www.korea.kr/etc/byulbyulList.do";
function flat(e) {
  return e ? textContent(e).replace(/\s+/g, " ").trim() : "";
}
function one(e, q) {
  return flat(selectOne(q, e));
}
function content(e) {
  if (!e) return "";
  for (const n of selectAll("style,script,noscript,iframe", e)) n.children = [];
  return textContent(e)
    .replace(/[^\S\n]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
}
function eventRows(raw) {
  return selectAll(".media_list .txt_area a", parseDocument(raw)).flatMap(
    (e) => {
      const id = e.attribs.href?.match(/[?&]seq=(\d+)/)?.[1];
      const [start, end] = one(e, ".date").match(/20\d\d-\d\d-\d\d/g) || [];
      const title = one(e, ".txt");
      if (!id || !title || !active({ start, end })) return [];
      return [
        {
          source: "콘테스트코리아",
          id: "c" + id,
          title,
          start,
          end,
          host: title.match(/^\[([^\]]+)/)?.[1] || "콘테스트코리아",
          ref: ck + "egoread.php?bd=11&seq=" + id,
        },
      ];
    },
  );
}
function gleamRows(raw) {
  return selectAll(".preview-tile__root", parseDocument(raw)).flatMap((e) => {
    const id = selectOne("a", e)?.attribs.href?.match(
      /^\/giveaways\/(\w{5})$/,
    )?.[1];
    const title = one(e, ".preview-tile__title");
    if (
      !id ||
      !title ||
      !/chatgpt|claude|gemini|subscription|\bAI\b|midjourney|perplexity|phone|macbook|glasses|tech|smart|gear|pc\b|gpu|gaming|nintendo|playstation|gift|ps5|rtx|xbox|headset|keyboard|laptop|monitor|amazon|cash|paypal|mouse|controller|ssd|galaxy|ipad|earbuds|graphics|camera|tablet|global|worldwide|hyperx|lenovo/i.test(
        title,
      )
    )
      return [];
    return [
      { source: "Gleam", id: "l" + id, title, world: true, ref: gl + "/" + id },
    ];
  });
}
function policyRows(raw) {
  return selectAll(".list_type.event li a", parseDocument(raw)).flatMap((e) => {
    const title = one(e, "strong");
    if (!/이벤트|설문|퀴즈|댓글|추첨|경품|상품권/.test(title)) return [];
    const [start, end] =
      one(e, ".source")
        .replaceAll(".", "-")
        .match(/20\d\d-\d\d-\d\d/g) || [];
    const url = secure(new URL(e.attribs.href || "", kr));
    if (!active({ start, end }) || !url) return [];
    const id = [...url].reduce((n, c) => (n * 31 + c.codePointAt(0)) >>> 0, 0);
    return [
      {
        source: "정책브리핑",
        id: "p" + id,
        title,
        host: title.match(/^\[([^\]]+)/)?.[1] || "정책브리핑",
        start,
        end,
        body: title + " · 참여 방법과 경품은 기관 공고 확인",
        ref: kr,
        url,
      },
    ];
  });
}
export const extraSources = [
  ["콘테스트코리아", ck + "egolist.php?bd=11", eventRows],
  ["Gleam", gl, gleamRows],
  ["정책브리핑", kr, policyRows],
];
export const domains = {
  위비티: "https://www.wevity.com/?c=event",
  올콘: "https://www.all-con.co.kr/view/event/",
  GiveawayBase: "https://giveawaybase.com/",
  Gleam: gl + "/",
  콘테스트코리아: ck + "egoread.php?bd=11&seq=",
  정책브리핑: kr,
};
export function parseExtra(x, raw) {
  if (x.source === "정책브리핑") return analyze(x);
  const doc = parseDocument(
    raw.replace(/<(?:br|\/p|\/li|\/div)\b[^>]*>/gi, (m) => m + "\n"),
  );
  if (x.source === "콘테스트코리아") {
    const body = content(selectOne(".media_view_cont", doc));
    if (!body) throw Error("본문 누락");
    const go = selectAll("a.btn-orange-bg", doc).find((a) =>
      flat(a).includes("참여하기"),
    );
    const url = secure(go?.attribs.href) || x.ref;
    const form = selectAll(".media_view_cont a", doc)
      .map((e) => secure(e.attribs.href))
      .find((h) =>
        /^https:\/\/(forms\.gle|form\.naver\.com|docs\.google\.com\/forms)\//.test(
          h,
        ),
      );
    return analyze({ ...x, body, url, form });
  }
  const endText = selectAll(".campaign-bullet__text", doc)
    .map(flat)
    .find((t) => t.startsWith("Ends "));
  const m = endText?.match(
    /Ends \w+, (\w+ \d+, \d{4}) at (\d{1,2}:\d\d)(AM|PM) UTC/i,
  );
  if (!m) return null;
  const stop = Date.parse(m[1] + " " + m[2] + " " + m[3] + " UTC");
  if (!Number.isFinite(stop)) return null;
  const prize = one(doc, ".campaign-prizes__prize"),
    host = one(doc, ".campaign-sponsor__name");
  const body =
    content(selectOne(".campaign-description", doc)) +
    "\n" +
    endText +
    "\n" +
    prize;
  if (
    /teilnahmeberechtigt|wohn[sS]itz|nur für|nur in|U\.S\. only|50 (?:united )?states|continental us|contiguous (?:us|united states)|must reside in (?!korea)|eligibl[eity]+.{0,50}(?:states|canada|uk only)|shipping within (?!korea)/i.test(
      body,
    )
  )
    return null;
  return analyze({
    ...x,
    body,
    url: x.ref,
    host: host || "Gleam",
    end: today(stop),
    stop,
    prize,
  });
}
export function ytEvent(id, s) {
  if (
    !/^[\w-]{11}$/.test(id) ||
    /당첨자?\s*(?:공개|발표)|이벤트\s*(?:결과|종료|마감)|결과\s*발표|giveaway (?:closed|ended)|winner[s ]*announcement/i.test(
      s.title,
    )
  )
    return null;
  const body = s.description || "",
    world = !/[가-힣]/.test(s.title + body);
  if (
    !/이벤트|경품|추첨|나눔|증정|구독자\s*선물|선물\s*(?:박스|세트|드림|드려요)|giveaway|抽選|プレゼント|抽獎|sorteo|sorteio/i.test(
      s.title + " " + body,
    )
  )
    return null;
  const rawLines = body
    .replace(
      /(?:당첨자?\s*발표|발표일|결과\s*발표|winners? announced)/gi,
      "\n발표",
    )
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const headerOnlyRE =
    /^(?:[^\p{L}\p{N}]*)?(?:이벤트\s*)?(?:참여\s*|응모\s*|진행\s*|신청\s*|접수\s*|모집\s*)?(?:기간|일정|기한|마감(?:일)?)\s*[:：]?$/iu;
  const mergedLines = [];
  for (let i = 0; i < rawLines.length; i++) {
    const cur = rawLines[i],
      next = rawLines[i + 1];
    if (
      !/\d/.test(cur) &&
      headerOnlyRE.test(cur) &&
      next &&
      /\d/.test(next) &&
      !/발표|투표|할인|판매|특가|예약/.test(next)
    ) {
      mergedLines.push(cur + " " + next);
      i++;
    } else {
      mergedLines.push(cur);
    }
  }
  const line = mergedLines.find(
    (l) =>
      !/투표|할인|판매|특가|예약|발표/.test(l) &&
      /(?:마감|기한|(?:참여|응모|진행|신청|이벤트|행사|접수|모집)\s*(?:기간|일정)|(?:^|[^\p{L}\p{N}])(?:기간|일정)\s*[:：]|까지\s*(?:진행|참여|응모|신청|접수|댓글)|[~〜～\-]\s*(?:20\d\d|\d\d)?\s*[년.\/-]?\s*\d{1,2}\s*[월.\/-]\s*\d{1,2}(?:일)?\s*(?:\([^)]+\))?\s*까지|ends?\b|deadline|締切|截止|hasta|até)/iu.test(
        l,
      ) &&
      /\d/.test(l),
  );
  if (!line) return null;
  const dates = [
    ...line.matchAll(
      /(?<!\d)(?:(20\d\d|\d\d)\s*년\s*|(20\d\d|\d\d)\s*([.\/-])\s*(?=(?:0?[1-9]|1[0-2])\s*\3\s*(?:0?[1-9]|[12]\d|3[01])(?!\d)))?(0?[1-9]|1[0-2])\s*[월.\/-]\s*(0?[1-9]|[12]\d|3[01])(?!\d)(?:일)?/g,
    ),
  ];
  const normYear = (raw) =>
    !raw ? 0 : raw.length === 2 ? 2000 + Number(raw) : Number(raw);
  const first = dates[0],
    last = dates.at(-1);
  let end,
    start,
    inferred = false;
  if (last) {
    const tail = line.slice(last.index + last[0].length);
    if (
      dates.length > 2 ||
      /[~〜～]|부터/.test(tail) ||
      (dates.length === 1 &&
        !/마감|까지|[~〜～]|기한|ends?\b|deadline|締切|截止|hasta|até/i.test(
          line,
        ))
    )
      return null;
    let y = normYear(first[1] || first[2]);
    if (!y) {
      const ts = Date.parse(s.publishedAt);
      if (
        !Number.isFinite(ts) ||
        ts < Date.now() - 35 * 86400000 ||
        ts > Date.now() + 86400000
      )
        return null;
      const [year, month] = today(ts).split("-").map(Number);
      const delta = Number(first[4]) - month;
      y = year + (delta < -6 ? 1 : delta > 6 ? -1 : 0);
      inferred = true;
    }
    const date = (year, d) =>
      year + "-" + d[4].padStart(2, "0") + "-" + d[5].padStart(2, "0");
    if (dates.length > 1) start = date(y, first);
    const lastY = normYear(last[1] || last[2]);
    end = date(lastY || y + (+last[4] < +first[4] ? 1 : 0), last);
    if (
      inferred &&
      (Date.parse(end) - Date.parse(s.publishedAt) > 90 * 86400000 ||
        (start &&
          Math.abs(Date.parse(start) - Date.parse(s.publishedAt)) >
            45 * 86400000))
    )
      return null;
  } else {
    const english = line.match(
      /\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* \d{1,2},? 20\d\d/i,
    );
    if (!english) return null;
    const when = Date.parse(english[0] + " UTC");
    if (!Number.isFinite(when)) return null;
    end = today(when);
  }
  const url = "https://www.youtube.com/watch?v=" + id;
  const event = analyze({
    id: "y" + id,
    source: "YouTube",
    world,
    title: s.title,
    ref: url,
    url,
    host: s.channelTitle || "YouTube",
    form: secure(s.form),
    prize: s.prize,
    publishedAt: s.publishedAt,
    start,
    end,
    body,
    zoneUnknown: world,
  });
  if (event) {
    event.needs.push("영상 공지");
    if (inferred) event.needs.push("게시일 기준 연도 추정");
    const linked =
      body.match(
        /https:\/\/(?:youtu\.be\/|(?:www\.)?youtube\.com\/(?:watch\?v=|shorts\/))[\w-]{11}/g,
      ) || [];
    if (event.form && linked.length && !linked.some((u) => videoID(u) === id))
      event.needs.unshift("신청서의 영상 링크가 다름 · 댓글 작성 대상 확인");
    if (/회원\s*(?:아이디|ID)|멤버십\s*인증/i.test(body))
      event.needs.push("회원 자격");
  }
  return event;
}
