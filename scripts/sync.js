import { readFile, writeFile } from "node:fs/promises";
import { scan, unique } from "../src/sources.js";
import { discover } from "../src/discover.js";
import { active, normalizeKind } from "../src/rules.js";

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const opt = (name, def = "") => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};

const baseUrl = (opt("--url") || process.env.LUCKYPICK_URL || "").replace(
  /\/$/,
  "",
);
const token = process.env.LUCKYPICK_SYNC_TOKEN || "";
const nonce = process.env.LUCKYPICK_WRITE_NONCE || "";
const agent =
  opt("--agent") ||
  process.env.LUCKYPICK_AGENT ||
  (process.env.GITHUB_ACTIONS ? "github-actions" : "antigravity");
const outFile = opt("--out", baseUrl ? "" : "src/initial.json");
const ifStale = flag("--if-stale");
const fullScan = flag("--full");

async function main() {
  let knownIds = new Set();
  let channels = [];
  let prevRecords = [];

  if (baseUrl) {
    const repRes = await fetch(baseUrl + "/api/report", {
      signal: AbortSignal.timeout(10000),
    });
    if (repRes.ok) {
      const rep = await repRes.json();
      if (ifStale && !rep.stale && !(rep.failedSources || []).length) {
        console.log(
          JSON.stringify({
            ok: true,
            skipped: "fresh",
            lastAgent: rep.lastAgent,
            total: rep.total,
            youtube: rep.youtubeCount,
          }),
        );
        return;
      }
    }
    if (!fullScan) {
      const knownRes = await fetch(baseUrl + "/api/known", {
        signal: AbortSignal.timeout(10000),
      }).catch(() => null);
      if (knownRes?.ok) {
        const k = await knownRes.json();
        knownIds = new Set(k.ids || []);
        channels = k.channels || [];
      }
    }
  } else if (outFile) {
    try {
      const prev = JSON.parse(await readFile(outFile, "utf8"));
      prevRecords = (prev.records || [])
        .filter((x) => active(x))
        .map((x) => ({ ...x, kind: normalizeKind(x) }));
      channels = prev.channels || [];
      if (
        ifStale &&
        prev.time &&
        Date.now() - prev.time < 12 * 3600000 &&
        !(prev.reports || []).some((r) => r.error)
      ) {
        console.log(
          JSON.stringify({
            ok: true,
            skipped: "fresh",
            lastAgent: prev.agent || "local",
            total: prevRecords.length,
          }),
        );
        return;
      }
      if (!fullScan) knownIds = new Set(prevRecords.map((x) => x.id));
    } catch {}
  }

  const [siteData, ytData] = await Promise.all([
    scan(null, 48, knownIds),
    discover({ knownIds, channels }),
  ]);

  const time = Date.now();
  const freshRecords = [...ytData.records, ...siteData.records];
  const reports = [...siteData.reports, ...ytData.reports];
  const failed = reports.filter((r) => r.error).map((r) => r.name);

  if (outFile) {
    const merged = unique([...freshRecords, ...prevRecords]).filter((x) =>
      active(x),
    );
    await writeFile(
      outFile,
      JSON.stringify(
        {
          records: merged,
          reports,
          channels: ytData.channels,
          agent,
          time,
        },
        null,
        1,
      ),
    );
  }

  let winners = { matches: 0 };
  if (baseUrl && (token || nonce)) {
    const headers = { "Content-Type": "application/json" };
    if (token) headers.Authorization = "Bearer " + token;
    if (nonce) headers["X-Luckypick-Write"] = nonce;
    const res = await fetch(baseUrl + "/api/import", {
      method: "POST",
      headers,
      body: JSON.stringify({
        agent,
        incremental: knownIds.size > 0,
        records: freshRecords,
        reports,
        channels: ytData.channels,
      }),
      signal: AbortSignal.timeout(20000),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw Error(body.error || "HTTP " + res.status);
    winners = body.winners || winners;
  }

  // Emit ONLY a compact 1-line JSON summary (~35 tokens) so AI agent contexts stay tiny!
  console.log(
    JSON.stringify({
      ok: true,
      agent,
      added: freshRecords.length,
      youtubeAdded: ytData.records.length,
      knownSkipped: knownIds.size,
      matches: winners.matches || 0,
      failed,
    }),
  );
}

main().catch((e) => {
  console.error(JSON.stringify({ ok: false, agent, error: e.message }));
  process.exitCode = 1;
});
