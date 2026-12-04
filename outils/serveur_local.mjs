// Serveur local pour tester TANIT-GESS sans compte Netlify :
//   node outils/serveur_local.mjs  (port 8899, clé TANIT_CLE facultative)
// Il reproduit Netlify : fichiers de public/ + fonction /api avec un stockage Blobs local.
import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BlobsServer } from "@netlify/blobs/server";
import { setEnvironmentContext } from "@netlify/blobs";

const ici = path.dirname(fileURLToPath(import.meta.url));
const racine = path.join(ici, "..");
const PORT = Number(process.env.PORT || 8899);
// sans TANIT_CLE : la première clé reçue devient la clé du serveur

const jeton = "jeton-local";
const blobs = new BlobsServer({ directory: process.env.BLOBS_DIR || path.join(racine, ".blobs-local"), token: jeton, port: 0 });
const { port } = await blobs.start();
setEnvironmentContext({ siteID: "local", token: jeton, edgeURL: `http://localhost:${port}`, uncachedEdgeURL: `http://localhost:${port}` });
const api = (await import(path.join(racine, "netlify/functions/api.mjs"))).default;

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".png": "image/png",
  ".json": "application/json", ".webmanifest": "application/manifest+json", ".apk": "application/vnd.android.package-archive", ".svg": "image/svg+xml" };

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
    const morceaux = [];
    for await (const m of req) morceaux.push(m);
    const corps = Buffer.concat(morceaux);
    const r = await api(new Request(url, { method: req.method, headers: req.headers,
      body: ["GET", "HEAD", "OPTIONS"].includes(req.method) ? undefined : corps }));
    res.writeHead(r.status, Object.fromEntries(r.headers));
    res.end(Buffer.from(await r.arrayBuffer()));
    return;
  }
  let f = path.join(racine, "public", decodeURIComponent(url.pathname));
  if (url.pathname.endsWith("/")) f = path.join(f, "index.html");
  try {
    const data = await readFile(f);
    res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" });
    res.end(data);
  } catch {
    res.writeHead(404); res.end("introuvable");
  }
}).listen(PORT, () => console.log(`TANIT-GESS local : http://localhost:${PORT}  (clé : ${process.env.TANIT_CLE || "première clé reçue"})`));
