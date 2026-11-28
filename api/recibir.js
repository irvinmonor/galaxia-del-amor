// POST /api/recibir — recibe el archivo (o una parte) y lo guarda en disco. Lo llama el panel con la firma de /api/subir.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { firmaValida, rutaSegura, rutaDisco, idValido, dirPartes, leerMeta } from "./_comun.js";

export const crudo = true;
const TOPE_SIMPLE = 6 * 1024 * 1024 * 1024;   // 6 GB
const TOPE_PARTE = 120 * 1024 * 1024;

function guardar(req, destino, tope, shaEsperado) {
  return new Promise((ok, mal) => {
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    const tmp = destino + "." + crypto.randomBytes(4).toString("hex") + ".subiendo";
    const sal = fs.createWriteStream(tmp);
    const h = crypto.createHash("sha1");
    let n = 0, roto = false;
    const fallar = (e) => { if (roto) return; roto = true; sal.destroy(); fs.rm(tmp, { force: true }, () => {}); mal(e); };
    req.on("data", (d) => {
      n += d.length;
      if (n > tope) { req.destroy(); return fallar(Object.assign(new Error("muy grande"), { code: 413 })); }
      h.update(d);
    });
    req.on("error", fallar);
    req.on("aborted", () => fallar(new Error("subida cortada")));
    req.pipe(sal);
    sal.on("error", fallar);
    sal.on("finish", () => {
      if (roto) return;
      const sha = h.digest("hex");
      if (shaEsperado && /^[a-f0-9]{40}$/.test(shaEsperado) && sha !== shaEsperado) {
        fs.rm(tmp, { force: true }, () => {});
        return mal(Object.assign(new Error("el archivo llegó dañado (sha1 distinto)"), { code: 400 }));
      }
      fs.renameSync(tmp, destino);
      ok(n);
    });
  });
}

export default async function handler(req, res) {
  try {
    if (req.method !== "POST") return res.status(405).json({ error: "Usa POST" });
    const firma = req.headers.authorization || "";
    const sha = String(req.headers["x-bz-content-sha1"] || "").toLowerCase();
    const id = req.query.fileId;
    if (id) {
      if (!idValido(id) || !leerMeta(id) || !firmaValida("parte:" + id, firma)) { req.resume(); return res.status(401).json({ error: "Firma no válida" }); }
      const num = parseInt(req.headers["x-bz-part-number"], 10);
      if (!(num >= 1 && num <= 10000)) { req.resume(); return res.status(400).json({ error: "Número de parte" }); }
      await guardar(req, path.join(dirPartes(id), "parte-" + num), TOPE_PARTE, sha);
      return res.status(200).json({ ok: true, partNumber: num });
    }
    if (!firmaValida("simple", firma)) { req.resume(); return res.status(401).json({ error: "Firma no válida" }); }
    const n = rutaSegura(req.headers["x-bz-file-name"]);
    if (!n) { req.resume(); return res.status(400).json({ error: "Nombre no válido" }); }
    const tam = await guardar(req, rutaDisco(n), TOPE_SIMPLE, sha);
    res.status(200).json({ ok: true, fileName: n, contentLength: tam });
  } catch (e) {
    console.error("[recibir]", e && e.message);
    if (!res.headersSent) res.status(e && e.code === 413 ? 413 : e && e.code === 400 ? 400 : 500).json({ error: String((e && e.message) || "error") });
  }
}
