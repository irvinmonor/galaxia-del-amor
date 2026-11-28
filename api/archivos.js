// GET /api/archivos?carpeta=videos|fotos|fondos… — lista pública de lo guardado en el dedicado
import fs from "node:fs";
import path from "node:path";
import { DATOS, BASE_PUBLICA, tipoDe, dirPartes } from "./_comun.js";

const limpio = (n, carpeta) => n.replace(carpeta + "/", "").replace(/^\d+-/, "").replace(/\.[^.]+$/, "").replace(/-/g, " ");

export default async function handler(req, res) {
  try {
    const carpeta = String(req.query.carpeta || "videos").replace(/[^a-z]/g, "") || "videos";
    const dir = path.join(DATOS, carpeta);
    let nombres = [];
    try { nombres = fs.readdirSync(dir); } catch {}
    const archivos = nombres
      .filter((n) => !n.startsWith(".") && !n.endsWith(".subiendo"))
      .map((n) => { try { const st = fs.statSync(path.join(dir, n)); return st.isFile() ? { n, st } : null; } catch { return null; } })
      .filter(Boolean)
      .sort((x, y) => y.st.mtimeMs - x.st.mtimeMs)
      .map(({ n, st }) => {
        const fileName = carpeta + "/" + n;
        return {
          nombre: limpio(n, carpeta),
          url: BASE_PUBLICA + fileName.split("/").map(encodeURIComponent).join("/"),
          tipo: tipoDe(n), tam: st.size, subido: Math.round(st.mtimeMs), fileName, fileId: fileName
        };
      });
    const incompletos = [];
    if (req.query.incompletos === "1") {
      let ids = [];
      try { ids = fs.readdirSync(path.join(DATOS, ".partes")); } catch {}
      for (const id of ids) {
        try {
          const m = JSON.parse(fs.readFileSync(path.join(dirPartes(id), "meta.json"), "utf8"));
          if (String(m.fileName).indexOf(carpeta + "/") !== 0) continue;
          incompletos.push({ nombre: limpio(m.fileName, carpeta), url: "", tipo: m.contentType || "", tam: 0,
            fileName: m.fileName, fileId: id, incompleto: true });
        } catch {}
      }
    }
    res.setHeader("Cache-Control", "no-store");
    res.status(200).json({ archivos, videos: archivos, incompletos });
  } catch (e) {
    console.error("[archivos]", e);
    res.status(500).json({ error: "No se pudo leer la lista" });
  }
}
