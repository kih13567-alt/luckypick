import { createServer } from "node:http";
import { local } from "./db.js";
import "./build.js";
const { default: app } = await import("../dist/server/index.js");
const DB = local("dev.sqlite");
createServer(async (req, res) => {
  const data = [];
  for await (const part of req) data.push(part);
  const r = await app.fetch(
    new Request("http://localhost" + req.url, {
      method: req.method,
      headers: { ...req.headers, "oai-authenticated-user-id": "test" },
      body: data.length ? Buffer.concat(data) : undefined,
    }),
    { DB },
  );
  res.writeHead(r.status, Object.fromEntries(r.headers));
  res.end(Buffer.from(await r.arrayBuffer()));
}).listen(
  Number(process.argv[process.argv.indexOf("--port") + 1]) ||
    Number(process.env.PORT) ||
    3000,
  process.argv.includes("--host")
    ? process.argv[process.argv.indexOf("--host") + 1]
    : "0.0.0.0",
);
