// Cambia el plan de una cuenta directamente en MongoDB (útil para probar el plan Socio sin pasar por el cobro de prueba).
// Uso:   npm run plan -- socio@kairos.com socio [días]      (plan: free | premium | socio; días por defecto: 366)
// Lee MONGODB_URI (y MONGODB_DB) del archivo .env. Si la cuenta no existe, agrega --crear para que el script la cree con una contraseña
// aleatoria (se imprime una sola vez; cámbiala de inmediato si la cuenta no es solo de prueba):  npm run plan -- socio@kairos.com socio --crear
// Para que «socio» valga, el correo también debe estar en PARTNER_EMAILS del servidor.
import dns from 'node:dns';
import { randomBytes, randomUUID } from 'node:crypto';
import { MongoClient } from 'mongodb';
import { _test } from '../server/accounts.js';

const args = process.argv.slice(2), crear = args.includes('--crear');
const [email, plan, daysArg] = args.filter((a) => !a.startsWith('--'));
const PLANS = ['free', 'premium', 'socio'];
if (!email || !PLANS.includes(plan)) {
  console.error('Uso: npm run plan -- correo@ejemplo.com <free|premium|socio> [días]');
  process.exit(1);
}
const days = daysArg === undefined ? 366 : Number(daysArg);
if (!Number.isFinite(days) || days < 1 || days > 3660) { console.error('Los días deben ser un número entre 1 y 3660.'); process.exit(1); }
if (!process.env.MONGODB_URI) { console.error('Falta MONGODB_URI. Ejecuta con:  npm run plan -- ...  (lee el archivo .env)'); process.exit(1); }

// Algunas redes no resuelven la dirección «mongodb+srv» (querySrv ECONNREFUSED): se reintenta con el DNS público de Google y Cloudflare.
const open = async () => {
  const c = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 8000, appName: 'kairos-script' });
  await c.connect();
  return c;
};
let client;
try {
  try { client = await open(); }
  catch (e) {
    if (!/querySrv|ECONNREFUSED|ENOTFOUND|ETIMEOUT/.test(String(e.message))) throw e;
    console.log('El DNS de tu red no resolvió el clúster; reintentando con DNS público…');
    dns.setServers(['8.8.8.8', '1.1.1.1']);
    client = await open();
  }
  const users = client.db(process.env.MONGODB_DB || 'kairos').collection('users');
  const key = email.trim().toLowerCase();
  let user = await users.findOne({ email: key }), password = null;
  if (!user && crear) {
    password = randomBytes(9).toString('base64url');   // 12 caracteres; el servidor exige mínimo 8
    await users.insertOne({ _id: randomUUID(), email: key, hash: await _test.hashPassword(password), createdAt: new Date() });
    user = await users.findOne({ email: key });
    console.log(`Cuenta creada: ${key}
Contraseña: ${password}`);
  }
  if (!user) { console.error(`No existe una cuenta con ${key}. Créala en la app o vuelve a ejecutar con --crear.`); process.exitCode = 1; }
  else {
    const planUntil = plan === 'free' ? null : new Date(Date.now() + days * 86400_000);
    await users.updateOne({ _id: user._id }, { $set: { plan, planUntil } });
    console.log(`${key}: ${user.plan || 'free'} -> ${plan}${planUntil ? ` (vigente hasta ${planUntil.toLocaleDateString('es-MX')})` : ''}`);
    if (plan === 'socio') console.log('Recuerda: el correo debe estar en PARTNER_EMAILS del servidor, o el plan Socio no se reconoce.');
  }
} catch (e) {
  console.error('No se pudo completar:', e.message);
  process.exitCode = 1;
} finally {
  if (client) await client.close();
}
