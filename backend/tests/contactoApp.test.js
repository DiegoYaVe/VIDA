import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contactoApp, numeroWhatsApp, APP_ANDROID_DEFECTO } from '../src/domain/contactoApp.mjs';

test('número de WhatsApp venezolano a formato internacional', () => {
  assert.equal(numeroWhatsApp('0412-1234567'), '584121234567');
  assert.equal(numeroWhatsApp('+58 412 1234567'), '584121234567');
  assert.equal(numeroWhatsApp('4121234567'), '584121234567');
  assert.equal(numeroWhatsApp('123'), null);
  assert.equal(numeroWhatsApp(''), null);
});

test('redes: usuario con o sin @, o enlace completo', () => {
  const r = contactoApp({ ContactoInstagram: '@vida.ve', ContactoFacebook: 'https://facebook.com/vida', ContactoTikTok: 'vidave', ContactoWeb: 'comercializadoravida.com' });
  const url = (id) => r.canales.find((c) => c.id === id)?.url;
  assert.equal(url('instagram'), 'https://instagram.com/vida.ve');
  assert.equal(url('facebook'), 'https://facebook.com/vida');
  assert.equal(url('tiktok'), 'https://tiktok.com/@vidave');
  assert.equal(url('web'), 'https://comercializadoravida.com');
});

test('solo se muestra lo configurado y el enlace de la app tiene respaldo', () => {
  const vacio = contactoApp({});
  assert.deepEqual(vacio.canales, []);
  assert.equal(vacio.app.android, APP_ANDROID_DEFECTO);
  assert.equal(vacio.app.ios, null);
  const r = contactoApp({ ContactoWhatsApp: '0414-5550000', ContactoCorreo: 'no es correo', ContactoTelefono: '0291-6410000', AppLinkIOS: 'https://apps.apple.com/app/id1' });
  assert.deepEqual(r.canales.map((c) => c.id), ['whatsapp', 'telefono']);
  assert.equal(r.canales[1].url, 'tel:02916410000');
  assert.equal(r.app.ios, 'https://apps.apple.com/app/id1');
});
