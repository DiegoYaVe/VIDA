// Contacto y redes de la app VIDA Compras (lógica pura, sin BD).
// Se configuran en el panel (Logística → Configuración → "Contacto y redes de
// la app") como claves de VIDA_CONFIG_DELIVERY. Aquí se convierten en enlaces
// listos para abrir desde la app. Lo que no esté configurado no se muestra.

export const CLAVES_CONTACTO = [
  'ContactoWhatsApp', 'ContactoTelefono', 'ContactoCorreo', 'ContactoInstagram',
  'ContactoFacebook', 'ContactoTikTok', 'ContactoWeb', 'AppLinkAndroid', 'AppLinkIOS',
];
export const APP_ANDROID_DEFECTO = 'https://play.google.com/store/apps/details?id=com.vida.cliente';

const limpio = (v) => String(v ?? '').trim();
const digitos = (v) => limpio(v).replace(/\D/g, '');
const esHttps = (v) => /^https:\/\/\S+$/i.test(v);

// "@vida.ve", "vida.ve" o el enlace completo → enlace de la red
function red(valor, base) {
  const v = limpio(valor);
  if (!v) return null;
  if (esHttps(v)) return v;
  if (/^http:\/\//i.test(v)) return v.replace(/^http:/i, 'https:');
  const usuario = v.replace(/^@/, '').replace(/[^\w.\-]/g, '');
  return usuario ? `${base}${usuario}` : null;
}

// WhatsApp venezolano: "0412-1234567" → 584121234567
export function numeroWhatsApp(valor) {
  let d = digitos(valor);
  if (!d) return null;
  if (d.startsWith('0')) d = `58${d.slice(1)}`;
  else if (d.length === 10) d = `58${d}`;
  return d.length >= 11 && d.length <= 15 ? d : null;
}

export function contactoApp(cfg = {}) {
  const wa = numeroWhatsApp(cfg.ContactoWhatsApp);
  const tel = digitos(cfg.ContactoTelefono);
  const correo = limpio(cfg.ContactoCorreo);
  const web = limpio(cfg.ContactoWeb);
  const canales = [
    wa && { id: 'whatsapp', nombre: 'WhatsApp', detalle: limpio(cfg.ContactoWhatsApp), url: `https://wa.me/${wa}` },
    tel.length >= 7 && { id: 'telefono', nombre: 'Llámanos', detalle: limpio(cfg.ContactoTelefono), url: `tel:${tel}` },
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo) && { id: 'correo', nombre: 'Correo', detalle: correo, url: `mailto:${correo}` },
    red(cfg.ContactoInstagram, 'https://instagram.com/') && { id: 'instagram', nombre: 'Instagram', detalle: limpio(cfg.ContactoInstagram), url: red(cfg.ContactoInstagram, 'https://instagram.com/') },
    red(cfg.ContactoFacebook, 'https://facebook.com/') && { id: 'facebook', nombre: 'Facebook', detalle: limpio(cfg.ContactoFacebook), url: red(cfg.ContactoFacebook, 'https://facebook.com/') },
    red(cfg.ContactoTikTok, 'https://tiktok.com/@') && { id: 'tiktok', nombre: 'TikTok', detalle: limpio(cfg.ContactoTikTok), url: red(cfg.ContactoTikTok, 'https://tiktok.com/@') },
    web && { id: 'web', nombre: 'Página web', detalle: web.replace(/^https?:\/\//i, ''), url: esHttps(web) ? web : `https://${web.replace(/^https?:\/\//i, '')}` },
  ].filter(Boolean);
  const android = esHttps(limpio(cfg.AppLinkAndroid)) ? limpio(cfg.AppLinkAndroid) : APP_ANDROID_DEFECTO;
  const ios = esHttps(limpio(cfg.AppLinkIOS)) ? limpio(cfg.AppLinkIOS) : null;
  return { canales, app: { android, ios } };
}
