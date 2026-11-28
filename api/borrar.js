// POST /api/borrar — borra un archivo (solo admin). Body: { fileName, fileId }
import fs from "node:fs";
import { esAdmin, rutaSegura, rutaDisco, idValido, dirPartes } from "./_comun.js";

export default async function handler(req, res) {
  try {
    if (req.method !== "POST") return res.status(405).json({ error: "Usa POST" });
    if (!(await esAdmin(req))) return res.status(401).json({ error: "Sesión de admin requerida" });
    const { fileName, fileId } = req.body || {};
    if (!fileName) return res.status(400).json({ error: "Faltan fileName y fileId" });
    // subida grande a medias: se cancela
    if (idValido(fileId)) { fs.rmSync(dirPartes(fileId), { recursive: true, force: true }); return res.status(200).json({ ok: true, cancelado: true }); }
    const n = rutaSegura(fileName);
    if (!n) return res.status(400).json({ error: "Nombre no válido" });
    try { fs.unlinkSync(rutaDisco(n)); } catch (e) { if (e.code === "ENOENT") return res.status(200).json({ ok: true, yaNoEstaba: true }); throw e; }
    res.status(200).json({ ok: true });
  } catch (e) {
    console.error("[borrar]", e);
    res.status(500).json({ error: "No se pudo borrar" });
  }
}
