import { scan } from "../src/sources.js";
import { discover } from "../src/discover.js";

const knownIds = new Set(
  (process.env.LUCKYPICK_KNOWN_IDS || "").split(",").filter(Boolean),
);
const channels = (process.env.LUCKYPICK_CHANNELS || "")
  .split(",")
  .filter(Boolean);

const [data, videos] = await Promise.all([
  scan(null, 48, knownIds),
  discover({ knownIds, channels }),
]);
console.log(
  JSON.stringify({
    time: Date.now(),
    agent: process.env.LUCKYPICK_AGENT || "collector",
    records: [...videos.records, ...data.records],
    reports: [...data.reports, ...videos.reports],
    channels: videos.channels,
  }),
);
