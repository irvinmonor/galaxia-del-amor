// Permisos de subida (solo con sesión de admin). Habla igual que Backblaze B2, así el panel no cambia.
//   GET  /api/subir                          → URL para subida simple
//   POST /api/subir?accion=iniciar           → empieza un archivo grande (por partes)
//   GET  /api/subir?accion=parte&fileId=...  → URL para subir una parte
//   POST /api/subir?accion=finalizar         → junta las partes
//   POST /api/subir?accion=cancelar          → descarta las partes
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { pipeline } from "node:stream/promises";
import { esAdmin, rutaSegura, rutaDisco, firmar, idValido, dirPartes, leerMeta, BASE_PUBLICA, TAM_PARTE } from "./_comun.js";

export default async function handler(req, res) {
  try {
    if (!(await esAdmin(req))) return res.status(401).json({ error: "Sesión de admin requerida" });
    const accion = req.query.accion || "simple";

    if (accion === "iniciar") {
      const { fileName, contentType } = req.body || {};
      const n = rutaSegura(fileName);
      if (!n) return res.status(400).json({ error: "Falta fileName" });
      const id = crypto.randomBytes(16).toString("hex");
      fs.mkdirSync(dirPartes(id), { recursive: true });
      fs.writeFileSync(path.join(dirPartes(id), "meta.json"), JSON.stringify({ fileName: n, contentType: contentType || "", t: Date.now() }));
      return res.status(200).json({ fileId: id, base: BASE_PUBLICA, tamParte: TAM_PARTE, tamMinParte: 5 * 1024 * 1024 });
    }
    if (accion === "parte") {
      const id = req.query.fileId;
      if (!idValido(id) || !leerMeta(id)) return res.status(400).json({ error: "Falta fileId" });
      return res.status(200).json({ uploadUrl: "/api/recibir?fileId=" + id, token: firmar("parte:" + id) });
    }
    if (accion === "finalizar") {
      const { fileId, sha1s } = req.body || {};
      const m = idValido(fileId) && leerMeta(fileId);
      if (!m || !Array.isArray(sha1s) || !sha1s.length) return res.status(400).json({ error: "Faltan fileId o sha1s" });
      const destino = rutaDisco(m.fileName);
      fs.mkdirSync(path.dirname(destino), { recursive: true });
      const tmp = destino + ".subiendo";
      const sal = fs.createWriteStream(tmp);
      for (let i = 1; i <= sha1s.length; i++) {
        const p = path.join(dirPartes(fileId), "parte-" + i);
        if (!fs.existsSync(p)) { sal.destroy(); fs.rmSync(tmp, { force: true }); return res.status(400).json({ error: "Falta la parte " + i }); }
        await pipeline(fs.createReadStream(p), sal, { end: false });
      }
      await new Promise((ok, mal) => sal.end((e) => (e ? mal(e) : ok())));
      fs.renameSync(tmp, destino);
      fs.rmSync(dirPartes(fileId), { recursive: true, force: true });
      return res.status(200).json({ ok: true, fileName: m.fileName });
    }
    if (accion === "cancelar") {
      const { fileId } = req.body || {};
      if (idValido(fileId)) fs.rmSync(dirPartes(fileId), { recursive: true, force: true });
      return res.status(200).json({ ok: true });
    }
    // subida simple: la firma vale 2 horas
    res.status(200).json({ uploadUrl: "/api/recibir", token: firmar("simple"), base: BASE_PUBLICA, tamParte: TAM_PARTE });
  } catch (e) {
    console.error("[subir]", e);
    res.status(500).json({ error: "No se pudo preparar la subida" });
  }
}
