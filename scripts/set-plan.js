// Cambia el plan de una cuenta directamente en MongoDB (útil para probar el plan Socio sin pasar por el cobro de prueba).
// Uso:   npm run plan -- socio@kairos.com socio [días]      (plan: free | premium | socio; días por defecto: 366)
// Lee MONGODB_URI (y MONGODB_DB) del archivo .env. No crea cuentas: la cuenta debe existir (créala primero en la app).
// Para que «socio» valga, el correo también debe estar en PARTNER_EMAILS del servidor.
import { MongoClient } from 'mongodb';

const [email, plan, daysArg] = process.argv.slice(2);
const PLANS = ['free', 'premium', 'socio'];
if (!email || !PLANS.includes(plan)) {
  console.error('Uso: npm run plan -- correo@ejemplo.com <free|premium|socio> [días]');
  process.exit(1);
}
const days = daysArg === undefined ? 366 : Number(daysArg);
if (!Number.isFinite(days) || days < 1 || days > 3660) { console.error('Los días deben ser un número entre 1 y 3660.'); process.exit(1); }
if (!process.env.MONGODB_URI) { console.error('Falta MONGODB_URI. Ejecuta con:  npm run plan -- ...  (lee el archivo .env)'); process.exit(1); }

const client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 8000, appName: 'kairos-script' });
try {
  await client.connect();
  const users = client.db(process.env.MONGODB_DB || 'kairos').collection('users');
  const key = email.trim().toLowerCase();
  const user = await users.findOne({ email: key });
  if (!user) { console.error(`No existe una cuenta con ${key}. Créala primero en la app y vuelve a ejecutar.`); process.exitCode = 1; }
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
  await client.close();
}
