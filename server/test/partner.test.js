// Reglas del plan Socio: estadísticas solo para socios, demostración con 25 usuarios simulados,
// alta de socio solo para empresas autorizadas y cobro solo en modo de prueba. El socio cuenta como Premium.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { handleBilling } from '../billing.js';
import { sessionInfo } from '../accounts.js';
import { effectivePlan } from '../plans.js';

const FUTURE = new Date(Date.now() + 30 * 86400_000);
const EMPRESA = 'empresa@mx.com';

// Almacén falso en memoria: una sola sesión válida por correo.
function fakeStore(users) {
  const setPlans = [];
  return {
    setPlans,
    async session(hash) { return hash ? { _id: hash, userId: 'u1' } : null; },
    async userById() { return users.u1 || null; },
    async consentedProfiles() { return []; },
    async setPlan(id, plan, until) { setPlans.push({ id, plan, until }); },
  };
}
function call(handler, { method = 'GET', cookie = 'kairos_sid=token', body, search = '', path = '/api/partner/stats' } = {}) {
  const req = Object.assign(Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []), { method, headers: { cookie: cookie || '', host: 'x.test' } });
  return new Promise((ok) => {
    const res = { writeHead(code) { this.code = code; }, end(txt) { ok({ code: this.code, json: txt ? JSON.parse(txt) : null }); } };
    handler(req, res, path, search);
  });
}
const billing = (store, opts) => call((req, res, path, search) => handleBilling(req, res, path, async () => store, new URLSearchParams(search)), opts);

test('estadísticas: sin sesión 401, Premium 403 y socio 200', async () => {
  process.env.PARTNER_EMAILS = EMPRESA;
  const socio = fakeStore({ u1: { _id: 'u1', email: EMPRESA, plan: 'socio', planUntil: FUTURE } });
  const premium = fakeStore({ u1: { _id: 'u1', email: 'otra@mx.com', plan: 'premium', planUntil: FUTURE } });
  assert.equal((await billing(socio, { cookie: '' })).code, 401);
  assert.equal((await billing(premium)).code, 403);
  assert.equal((await billing(socio)).code, 200);
  delete process.env.PARTNER_EMAILS;
});

test('estadísticas: si le quitan la autorización, el socio pierde el acceso', async () => {
  delete process.env.PARTNER_EMAILS;
  const store = fakeStore({ u1: { _id: 'u1', email: EMPRESA, plan: 'socio', planUntil: FUTURE } });
  assert.equal((await billing(store)).code, 403);
});

test('la demostración (?demo=1) devuelve 25 personas simuladas con puntos, y solo a socios', async () => {
  process.env.PARTNER_EMAILS = EMPRESA;
  const socio = fakeStore({ u1: { _id: 'u1', email: EMPRESA, plan: 'socio', planUntil: FUTURE } });
  const premium = fakeStore({ u1: { _id: 'u1', email: 'otra@mx.com', plan: 'premium', planUntil: FUTURE } });
  const r = await billing(socio, { search: 'demo=1' });
  assert.equal(r.code, 200);
  assert.equal(r.json.demo, true);
  assert.equal(r.json.personasVisibles, 25);
  assert.equal(r.json.puntos.length, 25);
  assert.equal((await billing(premium, { search: 'demo=1' })).code, 403);
  const real = await billing(socio);
  assert.equal(real.json.puntos, undefined, 'los datos reales nunca traen coordenadas de personas');
  assert.equal(real.json.demo, undefined);
  delete process.env.PARTNER_EMAILS;
});

test('contratar Socio: solo empresas autorizadas y solo con el cobro de prueba activo', async () => {
  const user = { _id: 'u1', email: EMPRESA, plan: 'free' };
  const body = { plan: 'socio_year' };
  process.env.PARTNER_EMAILS = 'otra@mx.com';
  process.env.BILLING_MODE = 'test';
  assert.equal((await billing(fakeStore({ u1: user }), { method: 'POST', path: '/api/plan/checkout', body })).code, 403, 'correo no autorizado');
  process.env.PARTNER_EMAILS = EMPRESA;
  delete process.env.BILLING_MODE;
  assert.equal((await billing(fakeStore({ u1: user }), { method: 'POST', path: '/api/plan/checkout', body })).code, 503, 'sin cobro de prueba no se activa');
  process.env.BILLING_MODE = 'test';
  const store = fakeStore({ u1: user });
  const ok = await billing(store, { method: 'POST', path: '/api/plan/checkout', body });
  assert.equal(ok.code, 200);
  assert.deepEqual(store.setPlans.map((s) => s.plan), ['socio']);
  assert.ok(store.setPlans[0].until > new Date(Date.now() + 360 * 86400_000), 'la licencia dura un año');
  delete process.env.PARTNER_EMAILS; delete process.env.BILLING_MODE;
});

test('ya no existen los planes anteriores (premium anual, socio mensual)', async () => {
  process.env.BILLING_MODE = 'test';
  for (const plan of ['premium_year', 'socio_month']) {
    const r = await billing(fakeStore({ u1: { _id: 'u1', email: EMPRESA, plan: 'free' } }), { method: 'POST', path: '/api/plan/checkout', body: { plan } });
    assert.equal(r.code, 400, plan);
  }
  delete process.env.BILLING_MODE;
});

test('el socio vigente se reconoce como socio (el servidor lo trata como Premium, no como gratis)', async () => {
  process.env.PARTNER_EMAILS = EMPRESA;
  const store = fakeStore({ u1: { _id: 'u1', email: EMPRESA, plan: 'socio', planUntil: FUTURE } });
  const who = await sessionInfo(async () => store, { headers: { cookie: 'kairos_sid=token' } });
  assert.equal(who.plan, 'socio');
  assert.notEqual(who.plan, 'free', 'sin límite de 20 km: el radio gratuito solo aplica a free');
  assert.equal(effectivePlan({ plan: 'socio', planUntil: new Date(Date.now() - 1000), email: EMPRESA }), 'free', 'vencido vuelve a free');
  delete process.env.PARTNER_EMAILS;
});
