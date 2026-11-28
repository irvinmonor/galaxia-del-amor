// jenifferbragg.com en el dedicado: sirve los archivos del repo y las 3 funciones api/*.js
// imitando lo que hacía Vercel (cleanUrls, sin barra final, mismas cabeceras de caché).
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const RAIZ = process.env.RAIZ || "/app/sitio";
const PUERTO = +(process.env.PORT || 3000);
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".ico": "image/x-icon",
  ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".webp": "image/webp", ".mp3": "audio/mpeg", ".mp4": "video/mp4",
  ".txt": "text/plain; charset=utf-8", ".webmanifest": "application/manifest+json", ".woff2": "font/woff2" };
const SIN_CACHE = new Set(["/", "/index.html", "/admin", "/config.js", "/galaxia"]);
const PRIVADO = /^\/(\.|api\/|servidor\/|srv\/|node_modules|package|vercel\.json|README|setup-supabase)/i;
const funciones = {};
async function funcion(nombre) {
  if (!/^[a-z]+$/.test(nombre)) return null;
  if (funciones[nombre]) return funciones[nombre];
  const f = path.join(RAIZ, "api", nombre + ".js");
  if (!fs.existsSync(f)) return null;
  return (funciones[nombre] = await import(pathToFileURL(f).href));
}
function cuerpo(req) {
  return new Promise((ok) => {
    const partes = []; let n = 0;
    req.on("data", (d) => { n += d.length; if (n <= 1e6) partes.push(d); });
    req.on("end", () => {
      const t = Buffer.concat(partes).toString("utf8");
      if (/json/i.test(req.headers["content-type"] || "")) { try { return ok(JSON.parse(t || "{}")); } catch { return ok({}); } }
      ok(t);
    });
    req.on("error", () => ok({}));
  });
}
function envolver(res) {
  res.status = (c) => { res.statusCode = c; return res; };
  res.json = (o) => { if (!res.getHeader("Content-Type")) res.setHeader("Content-Type", "application/json; charset=utf-8"); res.end(JSON.stringify(o)); return res; };
  res.send = (o) => (typeof o === "object" && !Buffer.isBuffer(o) ? res.json(o) : (res.end(o), res));
  return res;
}
function archivo(ruta) {
  const limpia = path.normalize(decodeURIComponent(ruta)).replace(/^([\/])+/, "");
  if (limpia.startsWith("..")) return null;
  const base = path.join(RAIZ, limpia);
  for (const c of [base, base + ".html", path.join(base, "index.html")]) {
    try { if (fs.statSync(c).isFile()) return c; } catch {}
  }
  return null;
}
http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, "http://x");
    let p = u.pathname;
    if (p.startsWith("/api/")) {
      const mod = await funcion(p.slice(5).replace(/\/$/, ""));
      const fn = mod && mod.default;
      if (!fn) { res.writeHead(404, { "Content-Type": "application/json" }); return res.end('{"error":"no existe"}'); }
      req.query = Object.fromEntries(u.searchParams);
      req.body = req.method === "GET" || req.method === "HEAD" || mod.crudo ? undefined : await cuerpo(req);
      return await fn(req, envolver(res));
    }
    if (p.length > 1 && p.endsWith("/")) { res.writeHead(308, { Location: p.replace(/\/+$/, "") + u.search }); return res.end(); }
    if (/\.html$/.test(p)) { const s = p.replace(/(\/index)?\.html$/, "") || "/"; res.writeHead(308, { Location: s + u.search }); return res.end(); }
    if (PRIVADO.test(p)) { res.writeHead(404, { "Content-Type": "text/plain" }); return res.end("404"); }
    let f = null;
    if (p.startsWith("/archivos/")) { const d = path.normalize(decodeURIComponent(p.slice(10))); if (!d.startsWith("..") && !/(^|[\\/])\./.test(d)) { const c = path.join(process.env.DATOS || "/datos", d); try { if (fs.statSync(c).isFile()) f = c; } catch {} } }
    else f = archivo(p);
    if (!f) { res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" }); return res.end("<h1>404</h1>"); }
    const st = fs.statSync(f);
    const cab = { "Content-Type": TIPOS[path.extname(f).toLowerCase()] || "application/octet-stream", "Content-Length": st.size,
      "Cache-Control": SIN_CACHE.has(p) || f.endsWith(".html") ? "public, max-age=0, must-revalidate" : "public, max-age=3600",
      "Last-Modified": st.mtime.toUTCString(), "X-Content-Type-Options": "nosniff" };
    if (req.headers["if-modified-since"] && new Date(req.headers["if-modified-since"]) >= new Date(st.mtime.toUTCString())) { res.writeHead(304, cab); return res.end(); }
    res.writeHead(200, cab);
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(f).pipe(res);
  } catch (e) {
    console.error("[error]", req.method, req.url, e && e.message);
    if (!res.headersSent) { res.writeHead(500, { "Content-Type": "application/json" }); res.end('{"error":"interno"}'); } else res.end();
  }
}).listen(PUERTO, () => console.log("jenifferbragg escuchando en", PUERTO));
