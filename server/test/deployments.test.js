import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import mongoose from 'mongoose';

await import('../src/config/env.js');
const [
  { default: app },
  { default: User },
  { default: Service },
  { default: Deployment },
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
  import('../src/models/Deployment.js'),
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
let ownerService;
let secondOwnerService;
let foreignService;
let server;
let baseUrl;
const testUserIds = [];
const publicResolver = async () => [{ address: '93.184.216.34', family: 4 }];

before(async () => {
  assert.ok(process.env.MONGODB_URI, 'MONGODB_URI must be configured for deployment tests');
  assert.ok(process.env.JWT_SECRET, 'JWT_SECRET must be configured for deployment tests');
  await mongoose.connect(process.env.MONGODB_URI);
  const suffix = randomUUID();
  [owner, otherUser] = await User.create([
    { name: 'Deployment Test Owner', email: `deployment-owner-${suffix}@example.test`, passwordHash: 'test-hash' },
    { name: 'Deployment Test Other', email: `deployment-other-${suffix}@example.test`, passwordHash: 'test-hash' }
  ]);
  testUserIds.push(owner._id, otherUser._id);
  [ownerService, secondOwnerService, foreignService] = await Service.create([
    { name: 'Deployment API', healthUrl: 'https://example.com/health', userId: owner._id },
    { name: 'Other Owner Service', healthUrl: 'https://example.com/health', userId: owner._id },
    { name: 'Foreign Service', healthUrl: 'https://example.com/health', userId: otherUser._id }
  ]);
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
    await Deployment.deleteMany({ serviceId: { $in: serviceIds } });
    await Incident.deleteMany({ serviceId: { $in: serviceIds } });
    await ServiceHealthState.deleteMany({ serviceId: { $in: serviceIds } });
    await HealthCheck.deleteMany({ serviceId: { $in: serviceIds } });
    await HealthCheckLock.deleteMany({ serviceId: { $in: serviceIds } });
    await Service.deleteMany({ _id: { $in: serviceIds } });
    await User.deleteMany({ _id: { $in: testUserIds } });
  }
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
});

function json(value) {
  return JSON.stringify(value);
}

function auth(token = ownerToken) {
  return { authorization: `Bearer ${token}` };
}

async function postDeployment(input, token = ownerToken) {
  return fetch(`${baseUrl}/api/deployments`, {
    method: 'POST',
    headers: { ...auth(token), 'content-type': 'application/json' },
    body: json(input)
  });
}

const validDeployment = (serviceId, override = {}) => ({
  serviceId: serviceId.toString(),
  version: 'v2.4.1',
  environment: 'production',
  status: 'SUCCESS',
  commitHash: '4f7c2a1',
  ...override
});

test('creates a deployment for an owned service', async () => {
  const response = await postDeployment(validDeployment(ownerService._id));
  assert.equal(response.status, 201);
  const { deployment } = await response.json();
  assert.equal(deployment.serviceId, ownerService._id.toString());
  assert.equal(deployment.userId, owner._id.toString());
  assert.equal(deployment.version, 'v2.4.1');
  assert.equal(deployment.environment, 'production');
  assert.equal(deployment.status, 'SUCCESS');
  assert.equal(deployment.commitHash, '4f7c2a1');
  assert.ok(deployment.deployedAt);
  assert.ok(deployment.createdAt);
  assert.ok(deployment.updatedAt);
});

test('rejects invalid deployment input', async () => {
  const missing = await postDeployment({ serviceId: ownerService._id.toString(), environment: 'production' });
  const invalidEnums = await postDeployment(validDeployment(ownerService._id, {
    environment: 'prod',
    status: 'RUNNING'
  }));
  const invalidDate = await postDeployment(validDeployment(ownerService._id, { deployedAt: 'yesterday' }));
  const forgedOwner = await postDeployment({
    ...validDeployment(ownerService._id),
    userId: otherUser._id.toString()
  });
  assert.equal(missing.status, 400);
  assert.equal(invalidEnums.status, 400);
  assert.equal(invalidDate.status, 400);
  assert.equal(forgedOwner.status, 400);
});

test('lists a user deployments with service filtering', async () => {
  await postDeployment(validDeployment(ownerService._id, { version: 'v-list-a' }));
  await postDeployment(validDeployment(secondOwnerService._id, { version: 'v-list-b' }));
  const response = await fetch(`${baseUrl}/api/deployments?serviceId=${ownerService._id}`, {
    headers: auth()
  });
  assert.equal(response.status, 200);
  const { deployments } = await response.json();
  assert.ok(deployments.length >= 2);
  assert.ok(deployments.every(({ serviceId, userId }) =>
    serviceId === ownerService._id.toString() && userId === owner._id.toString()
  ));

  const serviceDeploymentsResponse = await fetch(
    `${baseUrl}/api/services/${ownerService._id}/deployments?status=SUCCESS`,
    { headers: auth() }
  );
  assert.equal(serviceDeploymentsResponse.status, 200);
  const serviceDeployments = (await serviceDeploymentsResponse.json()).deployments;
  assert.ok(serviceDeployments.length >= 2);
  assert.ok(serviceDeployments.every(({ serviceId }) => serviceId === ownerService._id.toString()));

  const detailResponse = await fetch(`${baseUrl}/api/deployments/${deployments[0]._id}`, {
    headers: auth()
  });
  assert.equal(detailResponse.status, 200);
});

test('prevents creating deployments for another user service', async () => {
  const response = await postDeployment(validDeployment(foreignService._id));
  assert.equal(response.status, 404);
});

test('rejects cross-user deployment and service access', async () => {
  const foreignDeploymentResponse = await postDeployment(validDeployment(foreignService._id), otherToken);
  assert.equal(foreignDeploymentResponse.status, 201);
  const foreignDeployment = (await foreignDeploymentResponse.json()).deployment;

  const foreignItem = await fetch(`${baseUrl}/api/deployments/${foreignDeployment._id}`, {
    headers: auth()
  });
  const foreignServiceList = await fetch(`${baseUrl}/api/services/${foreignService._id}/deployments`, {
    headers: auth()
  });
  const unauthenticatedList = await fetch(`${baseUrl}/api/deployments`);
  assert.equal(foreignItem.status, 404);
  assert.equal(foreignServiceList.status, 404);
  assert.equal(unauthenticatedList.status, 401);
});

test('incident correlation includes recent same-service deployments only', async () => {
  const correlationService = await Service.create({
    name: 'Correlation target',
    healthUrl: 'https://example.com/health',
    userId: owner._id
  });
  const now = Date.now();
  const recentResponse = await postDeployment(validDeployment(correlationService._id, {
    version: 'v-correlation-recent',
    environment: 'staging',
    status: 'FAILED',
    commitHash: 'abcdef1',
    deployedAt: new Date(now - 10 * 60 * 1000).toISOString()
  }));
  assert.equal(recentResponse.status, 201);
  const recent = (await recentResponse.json()).deployment;

  const oldResponse = await postDeployment(validDeployment(correlationService._id, {
    version: 'v-correlation-old',
    deployedAt: new Date(now - 31 * 60 * 1000).toISOString()
  }));
  assert.equal(oldResponse.status, 201);

  const otherServiceDeployment = await postDeployment(validDeployment(secondOwnerService._id, {
    version: 'v-correlation-other-service',
    deployedAt: new Date(now - 2 * 60 * 1000).toISOString()
  }));
  assert.equal(otherServiceDeployment.status, 201);

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const result = await runHealthCheck(correlationService, {
    resolveAddresses: publicResolver,
    sendRequest: async () => ({ statusCode: 503 })
    });
    assert.equal(result.skipped, false);
  }
  const incident = await Incident.findOne({ serviceId: correlationService._id, status: 'OPEN' });
  assert.ok(incident);

  const response = await fetch(`${baseUrl}/api/incidents/${incident._id}`, { headers: auth() });
  assert.equal(response.status, 200);
  const body = await response.json();
  const correlations = body.incident.possibleCorrelations;
  assert.equal(correlations.type, 'TEMPORAL_ASSOCIATION');
  assert.equal(correlations.causeConfirmed, false);
  assert.match(correlations.note, /does not prove cause/i);
  assert.equal(correlations.deployments.length, 1);
  assert.equal(correlations.deployments[0].id, recent._id);
  assert.equal(correlations.deployments[0].version, 'v-correlation-recent');
  assert.equal(correlations.deployments[0].environment, 'staging');
  assert.equal(correlations.deployments[0].status, 'FAILED');
  assert.equal(correlations.deployments[0].commitHash, 'abcdef1');
  assert.ok(correlations.deployments[0].deployedAt);
});
