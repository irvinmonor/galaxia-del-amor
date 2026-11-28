// Lo que comparten las funciones: dónde se guardan los archivos, quién es admin y las firmas de subida.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

export const DATOS = process.env.DATOS || "/datos";
export const BASE_PUBLICA = process.env.BASE_PUBLICA || "https://www.jenifferbragg.com/archivos/";
const SECRETO = process.env.FIRMA_SECRETO || "";
const SUPA_URL = "https://cucohhqkbjssjidafjwy.supabase.co";
const SUPA_KEY = "sb_publishable_wR0GEFnB-T6HtFfUaREqJw_mcy0f-ZA";
export const TAM_PARTE = 50 * 1024 * 1024;

const TIPOS = { mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime", mkv: "video/x-matroska", m4v: "video/mp4",
  webp: "image/webp", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", avif: "image/avif",
  mp3: "audio/mpeg", m4a: "audio/mp4", ogg: "audio/ogg", wav: "audio/wav", vtt: "text/vtt", srt: "text/plain" };
export const tipoDe = (n) => TIPOS[String(n).split(".").pop().toLowerCase()] || "application/octet-stream";

// Ruta válida: carpeta/nombre, sin subir de nivel ni archivos ocultos.
export function rutaSegura(nombre) {
  let n = String(nombre || "");
  try { n = decodeURIComponent(n); } catch {}
  if (!/^[a-z]{2,20}\/[^/\\\0]{1,200}$/.test(n) || n.includes("..") || /\/\./.test(n)) return null;
  return n;
}
export const rutaDisco = (n) => path.join(DATOS, n);

const cacheAdmin = new Map();
export async function esAdmin(req) {
  const tok = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!tok || tok.length > 4000) return false;
  const c = cacheAdmin.get(tok);
  if (c && Date.now() - c < 60000) return true;
  try {
    const r = await fetch(SUPA_URL + "/auth/v1/user", { headers: { apikey: SUPA_KEY, Authorization: "Bearer " + tok } });
    if (r.ok) { cacheAdmin.set(tok, Date.now()); if (cacheAdmin.size > 200) cacheAdmin.clear(); }
    return r.ok;
  } catch { return false; }
}

// Firma corta para que solo quien pidió permiso (admin) pueda mandar el archivo.
export function firmar(dato, minutos = 120) {
  const exp = Date.now() + minutos * 60000;
  const h = crypto.createHmac("sha256", SECRETO).update(dato + "|" + exp).digest("hex").slice(0, 40);
  return exp + "." + h;
}
export function firmaValida(dato, firma) {
  if (!SECRETO) return false;
  const [exp, h] = String(firma || "").split(".");
  if (!exp || !h || +exp < Date.now()) return false;
  const bien = crypto.createHmac("sha256", SECRETO).update(dato + "|" + exp).digest("hex").slice(0, 40);
  return h.length === bien.length && crypto.timingSafeEqual(Buffer.from(h), Buffer.from(bien));
}

export const dirPartes = (id) => path.join(DATOS, ".partes", id);
export const idValido = (id) => /^[a-f0-9]{32}$/.test(String(id || ""));

export function leerMeta(id) {
  try { return JSON.parse(fs.readFileSync(path.join(dirPartes(id), "meta.json"), "utf8")); } catch { return null; }
}
