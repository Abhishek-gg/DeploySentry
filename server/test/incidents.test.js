import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import mongoose from 'mongoose';

await import('../src/config/env.js');
const [
  { default: app },
  { default: User },
  { default: Service },
  { default: Incident },
  { default: ServiceHealthState },
  { default: HealthCheck },
  { default: HealthCheckLock },
  { runHealthCheck },
  { createAuthToken }
] = await Promise.all([
  import('../src/app.js'),
  import('../src/models/User.js'),
  import('../src/models/Service.js'),
  import('../src/models/Incident.js'),
  import('../src/models/ServiceHealthState.js'),
  import('../src/models/HealthCheck.js'),
  import('../src/models/HealthCheckLock.js'),
  import('../src/services/healthCheckExecutor.js'),
  import('../src/utils/authToken.js')
]);

let owner;
let otherUser;
let ownerToken;
let otherToken;
let server;
let baseUrl;
const testUserIds = [];
const publicResolver = async () => [{ address: '93.184.216.34', family: 4 }];

before(async () => {
  assert.ok(process.env.MONGODB_URI, 'MONGODB_URI must be configured for incident tests');
  assert.ok(process.env.JWT_SECRET, 'JWT_SECRET must be configured for incident tests');
  await mongoose.connect(process.env.MONGODB_URI);
  const suffix = randomUUID();
  [owner, otherUser] = await User.create([
    { name: 'Incident Test Owner', email: `incident-owner-${suffix}@example.test`, passwordHash: 'test-hash' },
    { name: 'Incident Test Other', email: `incident-other-${suffix}@example.test`, passwordHash: 'test-hash' }
  ]);
  testUserIds.push(owner._id, otherUser._id);
  ownerToken = createAuthToken(owner._id);
  otherToken = createAuthToken(otherUser._id);
  server = app.listen(0);
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  if (testUserIds.length && mongoose.connection.readyState !== 0) {
    const serviceIds = await Service.find({ userId: { $in: testUserIds } }).distinct('_id');
    await Incident.deleteMany({ serviceId: { $in: serviceIds } });
    await ServiceHealthState.deleteMany({ serviceId: { $in: serviceIds } });
    await HealthCheck.deleteMany({ serviceId: { $in: serviceIds } });
    await HealthCheckLock.deleteMany({ serviceId: { $in: serviceIds } });
    await Service.deleteMany({ _id: { $in: serviceIds } });
    await User.deleteMany({ _id: { $in: testUserIds } });
  }
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
});

async function makeService(user = owner) {
  return Service.create({
    name: `Incident target ${randomUUID().slice(0, 8)}`,
    healthUrl: 'https://example.com/health',
    userId: user._id
  });
}

async function check(service, status) {
  return runHealthCheck(service, {
    resolveAddresses: publicResolver,
    sendRequest: async () => ({ statusCode: status === 'UP' ? 200 : 503 })
  });
}

async function incidentsFor(service) {
  return Incident.find({ serviceId: service._id }).sort({ startedAt: 1 });
}

async function openWithThreeFailures(service) {
  await check(service, 'DOWN');
  await check(service, 'DOWN');
  await check(service, 'DOWN');
  return Incident.findOne({ serviceId: service._id, status: 'OPEN' });
}

function bearer(token) {
  return { authorization: `Bearer ${token}` };
}

test('one failure does not open an incident', async () => {
  const service = await makeService();
  await check(service, 'DOWN');
  assert.equal(await Incident.countDocuments({ serviceId: service._id }), 0);
});

test('two failures do not open an incident', async () => {
  const service = await makeService();
  await check(service, 'DOWN');
  await check(service, 'DOWN');
  assert.equal(await Incident.countDocuments({ serviceId: service._id }), 0);
});

test('third consecutive failure opens an incident', async () => {
  const service = await makeService();
  const incident = await openWithThreeFailures(service);
  assert.equal(incident.status, 'OPEN');
  assert.equal(incident.failureCount, 3);
  assert.equal(incident.recoveryCount, 0);
  assert.equal(incident.severity, 'HIGH');
});

test('success before the threshold resets consecutive failures', async () => {
  const service = await makeService();
  await check(service, 'DOWN');
  await check(service, 'DOWN');
  await check(service, 'UP');
  await check(service, 'DOWN');
  await check(service, 'DOWN');
  assert.equal(await Incident.countDocuments({ serviceId: service._id }), 0);
  await check(service, 'DOWN');
  const incident = await Incident.findOne({ serviceId: service._id, status: 'OPEN' });
  assert.equal(incident.failureCount, 3);
});

test('additional failures do not duplicate an open incident', async () => {
  const service = await makeService();
  const incident = await openWithThreeFailures(service);
  await check(service, 'DOWN');
  await check(service, 'DOWN');
  assert.equal(await Incident.countDocuments({ serviceId: service._id, status: 'OPEN' }), 1);
  const updated = await Incident.findById(incident._id);
  assert.equal(updated.failureCount, 5);
});

test('first recovery success leaves an incident open', async () => {
  const service = await makeService();
  const incident = await openWithThreeFailures(service);
  await check(service, 'UP');
  const updated = await Incident.findById(incident._id);
  assert.equal(updated.status, 'OPEN');
  assert.equal(updated.recoveryCount, 1);
  assert.equal(updated.resolvedAt, null);
});

test('second consecutive recovery success resolves an incident', async () => {
  const service = await makeService();
  const incident = await openWithThreeFailures(service);
  await check(service, 'UP');
  await check(service, 'UP');
  const updated = await Incident.findById(incident._id);
  assert.equal(updated.status, 'RESOLVED');
  assert.equal(updated.recoveryCount, 2);
  assert.ok(updated.resolvedAt instanceof Date);
});

test('failure during recovery resets recovery count', async () => {
  const service = await makeService();
  const incident = await openWithThreeFailures(service);
  await check(service, 'UP');
  await check(service, 'DOWN');
  let updated = await Incident.findById(incident._id);
  assert.equal(updated.status, 'OPEN');
  assert.equal(updated.recoveryCount, 0);
  await check(service, 'UP');
  updated = await Incident.findById(incident._id);
  assert.equal(updated.recoveryCount, 1);
  assert.equal(updated.status, 'OPEN');
  await check(service, 'UP');
  updated = await Incident.findById(incident._id);
  assert.equal(updated.status, 'RESOLVED');
});

test('a new outage after resolution creates a separate incident', async () => {
  const service = await makeService();
  const first = await openWithThreeFailures(service);
  await check(service, 'UP');
  await check(service, 'UP');
  await check(service, 'DOWN');
  await check(service, 'DOWN');
  const incidents = await incidentsFor(service);
  assert.equal(incidents.length, 1);
  await check(service, 'DOWN');
  const all = await incidentsFor(service);
  assert.equal(all.length, 2);
  assert.notEqual(all[0]._id.toString(), all[1]._id.toString());
  assert.equal(all[0].status, 'RESOLVED');
  assert.equal(all[1].status, 'OPEN');
  assert.equal(all[0]._id.toString(), first._id.toString());
});

test('concurrent check processing cannot create duplicate incidents', async () => {
  const service = await makeService();
  await check(service, 'DOWN');
  await check(service, 'DOWN');
  const results = await Promise.all([
    check(service, 'DOWN'),
    check(service, 'DOWN'),
    check(service, 'DOWN')
  ]);
  assert.ok(results.some(({ skipped }) => skipped));
  assert.equal(await Incident.countDocuments({ serviceId: service._id, status: 'OPEN' }), 1);
});

test('incident endpoints enforce authentication and ownership', async () => {
  const ownService = await makeService(owner);
  const foreignService = await makeService(otherUser);
  const ownIncident = await openWithThreeFailures(ownService);
  const foreignIncident = await openWithThreeFailures(foreignService);

  const unauthenticatedList = await fetch(`${baseUrl}/api/incidents`);
  const unauthenticatedItem = await fetch(`${baseUrl}/api/incidents/${ownIncident._id}`);
  const unauthenticatedService = await fetch(`${baseUrl}/api/services/${ownService._id}/incidents`);
  assert.equal(unauthenticatedList.status, 401);
  assert.equal(unauthenticatedItem.status, 401);
  assert.equal(unauthenticatedService.status, 401);

  const foreignItem = await fetch(`${baseUrl}/api/incidents/${foreignIncident._id}`, {
    headers: bearer(ownerToken)
  });
  const foreignServiceIncidents = await fetch(`${baseUrl}/api/services/${foreignService._id}/incidents`, {
    headers: bearer(ownerToken)
  });
  assert.equal(foreignItem.status, 404);
  assert.equal(foreignServiceIncidents.status, 404);

  const filtered = await fetch(
    `${baseUrl}/api/incidents?status=OPEN&serviceId=${ownService._id}`,
    { headers: bearer(ownerToken) }
  );
  assert.equal(filtered.status, 200);
  const { incidents } = await filtered.json();
  assert.equal(incidents.length, 1);
  assert.equal(incidents[0]._id, ownIncident._id.toString());

  const ownedItem = await fetch(`${baseUrl}/api/incidents/${ownIncident._id}`, {
    headers: bearer(ownerToken)
  });
  assert.equal(ownedItem.status, 200);
});
