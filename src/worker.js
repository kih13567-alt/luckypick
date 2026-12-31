import {
  feeds,
  checkVideo,
  recent,
  discover,
  searchVideosNoKey,
  fetchVideoDetail,
} from "./discover.js";
import { domains, ytEvent } from "./extra.js";
import { aliases, noticeLink, runChecks, defaultLink } from "./winners.js";
import {
  shipping,
  videoID,
  validDate,
  today,
  active,
  wonAmount,
  analyze,
  secure,
  normalizeKind,
} from "./rules.js";
import { scan, unique, yt } from "./sources.js";
import collector from "../dist/collector.txt";
import checksum from "../dist/checksum.txt";
import update from "../dist/update.txt";
import initial from "./initial.json";
import html from "./index.html";
import css from "./style.css";
import client from "../dist/client.txt";
import license from "../dist/license.txt";

const STALE_MS = 14 * 3600000;
const YT_VIAS = [
  "유튜브 웹 검색",
  "유튜브 직접 검색",
  "네이버 동영상 검색",
  "YouTube RSS",
];

const json = (v, status = 200) =>
  Response.json(v, { status, headers: { "cache-control": "no-store" } });

function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || !b || a.length !== b.length)
    return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const upsert = (db, x) =>
  db
    .prepare(
      "INSERT INTO events VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data,ends=excluded.ends,checked=excluded.checked WHERE excluded.checked>=events.checked",
    )
    .bind(x.id, JSON.stringify(x), x.end, x.checked);

export async function save(db, { records, reports, time, agent, channels }) {
  const jobs = records.map((x) => upsert(db, x));
  jobs.push(
    db
      .prepare("INSERT OR REPLACE INTO scans VALUES(1,?)")
      .bind(
        JSON.stringify({
          reports,
          time,
          agent: agent || "collector",
          channels: (channels || []).slice(0, 60),
        }),
      ),
  );
  while (jobs.length) await db.batch(jobs.splice(0, 75));
}

export async function catalog(db, uid) {
  const data = await db
    .prepare(
      "SELECT data, saved,status,note,updated,checks.checked AS lastCheck,checks.url AS noticeUrl,checks.outcome AS outcome,checks.evidence AS evidence FROM events LEFT JOIN entries ON entries.id=events.id AND entries.owner=? LEFT JOIN checks ON checks.owner=entries.owner AND checks.id=entries.id WHERE (ends>=? OR status!='') AND (json_extract(events.data,'$.scope') IS NULL OR json_extract(events.data,'$.scope')=?) ORDER BY updated DESC,events.checked DESC",
    )
    .bind(uid, today(), uid)
    .all();
  return unique(
    data.results
      .map(({ data, ...p }) => ({ ...JSON.parse(data), ...p }))
      .filter((x) => x.status || active(x)),
  ).map((x) => ({
    ...x,
    kind: normalizeKind(x),
    value: wonAmount(x.prize || x.title),
    shipping: shipping(x),
    publicLink: x.noticeUrl || defaultLink(x),
  }));
}

async function knownActiveIds(db) {
  const rows = await db
    .prepare(
      "SELECT id FROM events WHERE ends>=? AND json_extract(data,'$.scope') IS NULL",
    )
    .bind(today())
    .all();
  return rows.results.map((r) => r.id);
}

const assets = {
  "/collector.mjs": [collector, "text/javascript"],
  "/collector.sha256": [checksum, "text/plain"],
  "/UPDATE.md": [update, "text/plain"],
  "/": [html, "text/html"],
  "/app.js": [client, "text/javascript"],
  "/style.css": [css, "text/css"],
  "/licenses": [license, "text/plain"],
};

export default {
  async fetch(req, env) {
    const path = new URL(req.url).pathname;
    if (Object.hasOwn(assets, path)) {
      const [content, type] = assets[path];
      return new Response(content, {
        headers: {
          "Content-Type": type + "; charset=utf-8",
          "Referrer-Policy": "no-referrer",
          "Content-Security-Policy":
            "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; object-src 'none'; form-action 'none'",
        },
      });
    }
    const uid =
      req.headers.get("oai-authenticated-user-id") ||
      env.STANDALONE_OWNER ||
      "";
    const db = env.DB;
    if (
      !uid &&
      ![
        "/api/sync",
        "/api/report",
        "/api/import",
        "/api/public",
        "/api/known",
      ].includes(path)
    )
      return json({ error: "로그인이 필요합니다." }, 401);
    if (
      req.method === "POST" &&
      req.headers.get("content-type") !== "application/json"
    )
      return json({}, 415);
    try {
      if (path === "/api/import" || path === "/api/sync") {
        if (req.method !== "POST")
          return json({ error: "갱신 권한이 없습니다." }, 403);
        const bearer = (req.headers.get("authorization") || "").replace(
          /^Bearer\s+/i,
          "",
        );
        const tokenAuthorized =
          !!env.LUCKYPICK_SYNC_TOKEN &&
          safeEqual(bearer, env.LUCKYPICK_SYNC_TOKEN);
        if (!tokenAuthorized) {
          const nonce = req.headers.get("X-Luckypick-Write");
          if (
            !nonce ||
            !(await db
              .prepare(
                "DELETE FROM writer_challenge WHERE id=1 AND nonce=? AND issued>? RETURNING id",
              )
              .bind(nonce, Date.now() - 300000)
              .first())
          )
            return json({ error: "갱신 권한이 없습니다." }, 403);
        }
      }
      let stored = await db
        .prepare("SELECT report FROM scans WHERE id=1")
        .first();
      if (!stored)
        await save(db, {
          ...initial,
          records: initial.records.filter((x) => active(x)),
        });
      const report = stored
        ? JSON.parse(stored.report)
        : { time: initial.time, reports: initial.reports, agent: "initial" };

      if (path === "/api/known") {
        return json({
          ids: await knownActiveIds(db),
          channels: report.channels || [],
          time: report.time,
        });
      }

      if (path === "/api/report") {
        await db
          .prepare(
            "INSERT INTO writer_challenge VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET nonce=excluded.nonce,issued=excluded.issued WHERE issued<?",
          )
          .bind(crypto.randomUUID(), Date.now(), Date.now() - 180000)
          .run();
        const items = await catalog(db, "");
        const failedSources = (report.reports || [])
          .filter((r) => r.error)
          .map((r) => r.name);
        return json({
          ...report,
          lastAgent: report.agent || "collector",
          stale: !report.time || Date.now() - report.time > STALE_MS,
          failedSources,
          youtubeCount: items.filter((x) => x.channel === "YouTube").length,
          total: items.length,
        });
      }

      if (path === "/api/public")
        return json({ ...report, records: await catalog(db, ""), guest: true });

      if (path === "/api/import" && req.method === "POST") {
        const batch = await req.json();
        const allowed = domains;
        const records = [];
        const time = Date.now();
        for (const row of (batch.records || []).slice(0, 320)) {
          const {
            source,
            id,
            url,
            ref,
            host,
            title,
            body,
            prize,
            start,
            end,
            announce,
            form,
            stop,
          } = row;
          if (source === "YouTube") {
            const video = videoID(url);
            if (
              !video ||
              id !== "y" + video ||
              ref !== url ||
              typeof body !== "string" ||
              typeof title !== "string" ||
              !YT_VIAS.includes(row.via) ||
              (form &&
                !/^https:\/\/(?:forms\.gle\/[\w-]+|docs\.google\.com\/forms\/d\/(?:e\/)?[\w-]+\/viewform|form\.naver\.com\/response\/[\w-]+)$/.test(
                  form,
                ))
            )
              continue;
            const snippet = {
              title,
              description: body,
              channelTitle: host,
              form,
              prize,
              publishedAt: row.publishedAt,
            };
            if (!recent(snippet, time)) continue;
            const event = ytEvent(video, snippet);
            if (event) records.push({ ...event, via: row.via });
            continue;
          }
          if (
            !Object.hasOwn(allowed, source) ||
            !secure(ref).startsWith(allowed[source]) ||
            !secure(url) ||
            !/^(?:[awcp]\d+|gpost-\d+|l\w{5})$/.test(id)
          )
            continue;
          const world = ["GiveawayBase", "Gleam"].includes(source);
          if (
            world &&
            (url !== ref ||
              (source === "GiveawayBase" &&
                !/worldwide|international|global/i.test(body)))
          )
            continue;
          const x = analyze(
            {
              source,
              id,
              url,
              ref,
              host,
              title,
              body,
              prize,
              start,
              end,
              announce: validDate(announce) ? announce : undefined,
              notice: noticeLink(row.notice),
              form: secure(form),
              world,
              zoneUnknown: world && !stop,
              stop,
            },
            time,
          );
          if (x) records.push(x);
        }
        const reports = Object.keys(allowed).map((name) => {
          const r = (batch.reports || []).find((a) => a.name === name);
          return {
            name,
            count: records.filter((x) => x.source === name).length,
            seen: Number(r?.seen) || 0,
            skipped: Number(r?.skipped) || 0,
            failed: Number(r?.failed) || 0,
            error: !r || !!r.error,
          };
        });
        if (Array.isArray(batch.channels)) {
          for (const name of [
            "유튜브 웹 검색",
            "네이버 동영상 검색",
            "YouTube RSS",
          ]) {
            const input = (batch.reports || []).find((r) => r.name === name);
            if (!input) continue;
            const rep = {
              name,
              seen: Number(input.seen) || 0,
              failed: Number(input.failed) || 0,
              detailFailed: Number(input.detailFailed) || 0,
              error: !!input.error,
            };
            if (
              name === "YouTube RSS" &&
              rep.error &&
              batch.channels.length
            ) {
              const result = await feeds(batch.channels.slice(0, 12));
              if (!result.report.error) {
                Object.assign(rep, result.report);
                const seen = new Set(records.map((x) => x.id));
                for (const v of result.videos
                  .filter((x) => recent(x) && !seen.has("y" + x.id))
                  .slice(0, 15)) {
                  try {
                    const event = await checkVideo(v);
                    if (event) records.push({ ...event, via: name });
                  } catch {
                    rep.detailFailed++;
                  }
                }
              }
            }
            rep.count = records.filter((x) => x.via === name).length;
            reports.push(rep);
          }
        }
        if (env.YOUTUBE_API_KEY) {
          try {
            const videos = await yt(env.YOUTUBE_API_KEY);
            records.push(...videos);
            reports.push({ name: "YouTube", count: videos.length });
          } catch {
            reports.push({ name: "YouTube", error: true });
          }
        }
        const winners = await runChecks(db, env.YOUTUBE_API_KEY);
        const incremental = !!batch.incremental;
        if (!records.length && !incremental)
          return json({ error: "수집 결과 없음", winners }, 422);
        const agent =
          typeof batch.agent === "string"
            ? batch.agent.slice(0, 32)
            : "collector";
        await save(db, {
          records,
          reports,
          time,
          agent,
          channels: batch.channels || report.channels,
        });
        return json({
          reports,
          time,
          agent,
          count: records.length,
          winners,
        });
      }

      if (path === "/api/sync" && req.method === "POST") {
        if (stored && Date.now() - report.time < 180000)
          return json({ ...report, cached: true });
        const known = new Set(await knownActiveIds(db));
        const next = await scan(env.YOUTUBE_API_KEY, 9, known);
        const winners = await runChecks(db, env.YOUTUBE_API_KEY, "", 3);
        await save(db, { ...next, agent: "sync", channels: report.channels });
        return json({
          reports: next.reports,
          time: next.time,
          count: next.records.length,
          winners,
        });
      }

      if (path === "/api/refresh" && req.method === "POST") {
        if (stored && Date.now() - report.time < 120000)
          return json({ ...report, cached: true });
        const known = new Set(await knownActiveIds(db));
        const [siteData, ytData] = await Promise.all([
          scan(env.YOUTUBE_API_KEY, 16, known),
          discover({ knownIds: known, channels: report.channels || [] }),
        ]);
        const mergedRecords = [...ytData.records, ...siteData.records];
        const mergedReports = [...siteData.reports, ...ytData.reports];
        const now = Date.now();
        await save(db, {
          records: mergedRecords,
          reports: mergedReports,
          time: now,
          agent: "web-refresh",
          channels: ytData.channels,
        });
        return json({
          cached: false,
          time: now,
          added: mergedRecords.length,
          reports: mergedReports,
        });
      }

      if (path === "/api/events")
        return json({
          records: await catalog(db, uid),
          ...report,
          youtube: true,
          hasApiKey: !!env.YOUTUBE_API_KEY,
          aliases:
            (
              await db
                .prepare("SELECT aliases FROM profiles WHERE owner=?")
                .bind(uid)
                .first()
            )?.aliases || "",
        });

      if (path === "/api/backup" && req.method === "GET") {
        const entries = (
          await db
            .prepare(
              "SELECT id,saved,status,note,updated FROM entries WHERE owner=?",
            )
            .bind(uid)
            .all()
        ).results;
        const checks = (
          await db
            .prepare(
              "SELECT id,url,checked,outcome,evidence FROM checks WHERE owner=?",
            )
            .bind(uid)
            .all()
        ).results;
        const customEvents = (
          await db
            .prepare(
              "SELECT id,data,ends,checked FROM events WHERE json_extract(data,'$.scope')=?",
            )
            .bind(uid)
            .all()
        ).results.map((r) => JSON.parse(r.data));
        const prof = await db
          .prepare("SELECT aliases FROM profiles WHERE owner=?")
          .bind(uid)
          .first();
        return json({
          version: 4,
          exportedAt: Date.now(),
          aliases: prof?.aliases || "",
          entries,
          checks,
          customEvents,
        });
      }

      if (path === "/api/restore" && req.method === "POST") {
        const payload = await req.json();
        const jobs = [];
        if (typeof payload.aliases === "string") {
          const names = aliases(payload.aliases).join(", ");
          jobs.push(
            db
              .prepare("INSERT OR REPLACE INTO profiles VALUES(?,?)")
              .bind(uid, names),
          );
        }
        for (const ev of (payload.customEvents || []).slice(0, 200)) {
          if (ev && typeof ev.id === "string" && validDate(ev.end)) {
            const baseId = ev.id.split(".")[0];
            const scoped = {
              ...ev,
              id: baseId + "." + uid,
              scope: uid,
              checked: Number(ev.checked) || Date.now(),
            };
            jobs.push(upsert(db, scoped));
          }
        }
        for (const e of (payload.entries || []).slice(0, 500)) {
          if (
            e &&
            typeof e.id === "string" &&
            ["", "응모 완료", "당첨", "수령 완료", "미당첨"].includes(
              e.status || "",
            )
          ) {
            const targetId = e.id.includes(".")
              ? e.id.split(".")[0] + "." + uid
              : e.id;
            jobs.push(
              db
                .prepare("INSERT OR REPLACE INTO entries VALUES(?,?,?,?,?,?)")
                .bind(
                  uid,
                  targetId,
                  +!!e.saved,
                  e.status || "",
                  String(e.note || "").slice(0, 1800),
                  Number(e.updated) || Date.now(),
                ),
            );
          }
        }
        for (const c of (payload.checks || []).slice(0, 500)) {
          if (c && typeof c.id === "string") {
            const targetId = c.id.includes(".")
              ? c.id.split(".")[0] + "." + uid
              : c.id;
            jobs.push(
              db
                .prepare(
                  "INSERT OR REPLACE INTO checks(owner,id,url,checked,outcome,evidence) VALUES(?,?,?,?,?,?)",
                )
                .bind(
                  uid,
                  targetId,
                  noticeLink(c.url || ""),
                  Number(c.checked) || 0,
                  String(c.outcome || "").slice(0, 40),
                  String(c.evidence || "").slice(0, 200),
                ),
            );
          }
        }
        while (jobs.length) await db.batch(jobs.splice(0, 75));
        return json({ ok: true, restored: (payload.entries || []).length });
      }

      if (req.method === "POST" && path === "/api/profile") {
        const input = await req.json();
        const list = aliases(input.names || "");
        if (input.names && input.names.trim() && !list.length)
          return json({ error: "닉네임을 2~40자로 입력해 주세요." }, 400);
        const names = list.join(", ");
        if (
          (
            await db
              .prepare("SELECT aliases FROM profiles WHERE owner=?")
              .bind(uid)
              .first()
          )?.aliases === names
        )
          return json({ names });
        await db.batch([
          db
            .prepare("INSERT OR REPLACE INTO profiles VALUES(?,?)")
            .bind(uid, names),
          db
            .prepare(
              "UPDATE checks SET outcome='',checked=0,evidence='' WHERE owner=? AND ? IS NOT NULL",
            )
            .bind(uid, names),
        ]);
        return json({ names });
      }

      if (req.method === "POST" && path === "/api/notice") {
        const { id, url } = await req.json();
        if (url && !noticeLink(url))
          return json({ error: "지원되는 공개 공지 주소를 입력하세요." }, 400);
        const row = await db
          .prepare(
            "SELECT id FROM entries WHERE owner=? AND id=? AND status='응모 완료'",
          )
          .bind(uid, id)
          .first();
        if (!row) return json({ error: "응모 기록이 없습니다." }, 404);
        await db
          .prepare("INSERT OR REPLACE INTO checks(owner,id,url) VALUES(?,?,?)")
          .bind(uid, id, noticeLink(url))
          .run();
        return json({ ok: true });
      }

      if (req.method === "POST" && path === "/api/check")
        return json(await runChecks(db, env.YOUTUBE_API_KEY, uid));

      if (req.method === "POST" && path === "/api/videos") {
        const { q, key } = await req.json();
        const apiKey = env.YOUTUBE_API_KEY || (typeof key === "string" ? key.trim() : "");
        if (
          typeof q !== "string" ||
          !q.trim() ||
          q.length > 100 ||
          (apiKey && apiKey.length > 150)
        )
          return json({ error: "검색어를 확인하세요." }, 400);
        try {
          const found = apiKey
            ? await yt(apiKey, q.trim())
            : await searchVideosNoKey(q.trim(), 12);
          const videos = found.map((x) => ({
            ...x,
            id: x.id + "." + uid,
            scope: uid,
          }));
          if (videos.length) await db.batch(videos.map((x) => upsert(db, x)));
          return json({
            ids: videos.map((x) => x.id.split(".")[0]),
            mode: apiKey ? "api" : "nokey",
          });
        } catch {
          return json(
            {
              error:
                "유튜브 검색에 실패했습니다. 잠시 후 다시 시도해 주세요.",
            },
            502,
          );
        }
      }

      if (req.method === "POST" && path === "/api/video") {
        const { url, title = "", description = "" } = await req.json();
        const id = videoID(url);
        if (
          !id ||
          typeof title !== "string" ||
          title.length > 200 ||
          typeof description !== "string" ||
          description.length > 6000
        )
          return json({ error: "영상 주소를 확인하세요." }, 400);
        let x = null;
        if (title.trim() && description.trim()) {
          x = ytEvent(id, {
            title: title.trim(),
            description,
            publishedAt: today(),
          });
        } else {
          const detail = await fetchVideoDetail(id).catch(() => null);
          if (detail) {
            const merged = {
              ...detail,
              title: title.trim() || detail.title,
              description: description.trim() || detail.description,
            };
            x = await checkVideo(merged).catch(() => ytEvent(id, merged));
          }
        }
        if (!x)
          return json(
            {
              error:
                "진행 중인 무료 이벤트인지 확인할 수 없습니다. 원문의 행사명과 마감일을 확인하거나 직접 붙여 넣어 주세요.",
            },
            400,
          );
        x.scope = uid;
        x.id += "." + uid;
        await upsert(db, x).run();
        return json({ id: x.id });
      }

      if (path === "/api/state" && req.method === "POST") {
        const { id, saved, status, note } = await req.json();
        if (
          !["", "응모 완료", "당첨", "수령 완료", "미당첨"].includes(status) ||
          typeof note !== "string" ||
          note.length > 1800 ||
          typeof id !== "string"
        )
          return json({}, 400);
        const row = await db
          .prepare("SELECT data FROM events WHERE id=?")
          .bind(id)
          .first();
        if (
          !row ||
          (JSON.parse(row.data).scope && JSON.parse(row.data).scope !== uid)
        )
          return json({}, 404);
        const old = await db
          .prepare("SELECT status FROM entries WHERE owner=? AND id=?")
          .bind(uid, id)
          .first();
        if (status && !old?.status && !active(JSON.parse(row.data)))
          return json({ error: "이미 마감된 이벤트입니다." }, 409);
        await db
          .prepare("INSERT OR REPLACE INTO entries VALUES(?,?,?,?,?,?)")
          .bind(uid, id, +!!saved, status, note, Date.now())
          .run();
        if (!status && old?.status)
          await db
            .prepare("DELETE FROM checks WHERE owner=? AND id=?")
            .bind(uid, id)
            .run();
        return json({ ok: true });
      }
      return json({}, 404);
    } catch (e) {
      console.error(e.message);
      return json(
        { error: "저장소 연결에 실패했습니다. 잠시 후 다시 시도하세요." },
        500,
      );
    }
  },
};
