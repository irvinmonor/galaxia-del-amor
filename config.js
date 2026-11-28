/* ============================================================
   🔑 CONEXIÓN A SUPABASE — pega aquí tus claves
   (Supabase → Project Settings → API)
   ============================================================ */
window.GALAXIA_SUPABASE = {
  url: "https://cucohhqkbjssjidafjwy.supabase.co",
  anonKey: "sb_publishable_wR0GEFnB-T6HtFfUaREqJw_mcy0f-ZA"
};

/* Los archivos (fotos, películas, música) ya no están en Backblaze sino en el servidor propio:
   cualquier dirección vieja guardada en la configuración se cambia al leerla. */
window.galaxiaArreglar = function (d) {
  try { return JSON.parse(JSON.stringify(d).split("https://f005.backblazeb2.com/file/jenifferbragg/").join("https://www.jenifferbragg.com/archivos/")); } catch (e) { return d; }
};
