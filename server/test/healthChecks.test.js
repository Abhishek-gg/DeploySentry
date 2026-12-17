import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import mongoose from 'mongoose';

await import('../src/config/env.js');
const [
  { default: app },
  { default: User },
  { default: Service },
  { default: HealthCheck },
  { default: HealthCheckLock },
  { default: Incident },
  { default: ServiceHealthState },
  { runHealthCheck },
  { createAuthToken }
] = await Promise.all([
  import('../src/app.js'),
  import('../src/models/User.js'),
  import('../src/models/Service.js'),
  import('../src/models/HealthCheck.js'),
  import('../src/models/HealthCheckLock.js'),
  import('../src/models/Incident.js'),
  import('../src/models/ServiceHealthState.js'),
  import('../src/services/healthCheckExecutor.js'),
  import('../src/utils/authToken.js')
]);

const testUserIds = [];
let owner;
let otherUser;
let ownerService;
let otherService;
let ownerToken;
let otherToken;
let server;
let baseUrl;

before(async () => {
  assert.ok(process.env.MONGODB_URI, 'MONGODB_URI must be configured for health-check tests');
  assert.ok(process.env.JWT_SECRET, 'JWT_SECRET must be configured for health-check tests');
  await mongoose.connect(process.env.MONGODB_URI);
  const suffix = randomUUID();
  [owner, otherUser] = await User.create([
    { name: 'Health Check Owner', email: `check-owner-${suffix}@example.test`, passwordHash: 'test-hash' },
    { name: 'Health Check Other', email: `check-other-${suffix}@example.test`, passwordHash: 'test-hash' }
  ]);
  testUserIds.push(owner._id, otherUser._id);
  [ownerService, otherService] = await Service.create([
    { name: 'Manual owner service', healthUrl: 'http://localhost:8000/health', userId: owner._id },
    { name: 'Manual other service', healthUrl: 'http://localhost:8000/health', userId: otherUser._id }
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
    await Incident.deleteMany({ serviceId: { $in: serviceIds } });
    await ServiceHealthState.deleteMany({ serviceId: { $in: serviceIds } });
    await HealthCheck.deleteMany({ serviceId: { $in: serviceIds } });
    await HealthCheckLock.deleteMany({ serviceId: { $in: serviceIds } });
    await Service.deleteMany({ userId: { $in: testUserIds } });
    await User.deleteMany({ _id: { $in: testUserIds } });
  }
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
});

function serviceWithUrl(url) {
  return { ...ownerService.toObject(), healthUrl: url };
}

const publicResolver = async () => [{ address: '93.184.216.34', family: 4 }];
const healthyResponse = async () => ({ statusCode: 204 });

test('records a successful health check', async () => {
  const selectedAddress = { address: '93.184.216.34', family: 4 };
  let receivedAddress;
  const result = await runHealthCheck(serviceWithUrl('https://example.com/health'), {
    resolveAddresses: async () => [selectedAddress],
    sendRequest: async (_url, address) => {
      receivedAddress = address;
      return { statusCode: 204 };
    }
  });
  assert.equal(result.skipped, false);
  assert.equal(result.healthCheck.status, 'UP');
  assert.equal(result.healthCheck.statusCode, 204);
  assert.ok(result.healthCheck.responseTime >= 0);
  assert.deepEqual(receivedAddress, selectedAddress);
});

test('records unsuccessful HTTP responses as DOWN', async () => {
  const result = await runHealthCheck(serviceWithUrl('https://example.com/health'), {
    resolveAddresses: publicResolver,
    sendRequest: async () => ({ statusCode: 503 })
  });
  assert.equal(result.healthCheck.status, 'DOWN');
  assert.equal(result.healthCheck.statusCode, 503);
  assert.match(result.healthCheck.errorMessage, /503/);
});

test('records a request timeout as DOWN', async () => {
  const result = await runHealthCheck(serviceWithUrl('https://example.com/health'), {
    timeoutMs: 25,
    resolveAddresses: publicResolver,
    sendRequest: (_url, _address, { signal }) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => {
        const error = new Error('aborted');
        error.code = 'ETIMEDOUT';
        reject(error);
      }, { once: true });
    })
  });
  assert.equal(result.healthCheck.status, 'DOWN');
  assert.equal(result.healthCheck.errorMessage, 'Health check timed out');
});

test('records connection errors as DOWN', async () => {
  const result = await runHealthCheck(serviceWithUrl('https://example.com/health'), {
    resolveAddresses: publicResolver,
    sendRequest: async () => {
      const error = new Error('connection refused');
      error.code = 'ECONNREFUSED';
      throw error;
    }
  });
  assert.equal(result.healthCheck.status, 'DOWN');
  assert.equal(result.healthCheck.errorMessage, 'Connection failed (ECONNREFUSED)');
});

test('blocks DNS answers containing private or reserved addresses', async () => {
  let requestCalled = false;
  const result = await runHealthCheck(serviceWithUrl('https://example.com/health'), {
    resolveAddresses: async () => [
      { address: '93.184.216.34', family: 4 },
      { address: '10.0.0.7', family: 4 }
    ],
    sendRequest: async () => { requestCalled = true; return { statusCode: 200 }; }
  });
  assert.equal(result.healthCheck.status, 'DOWN');
  assert.equal(result.healthCheck.errorMessage, 'Destination resolves to a non-public address');
  assert.equal(requestCalled, false);
});

test('blocks localhost before DNS lookup', async () => {
  let resolverCalled = false;
  const result = await runHealthCheck(serviceWithUrl('http://localhost:8000/health'), {
    resolveAddresses: async () => { resolverCalled = true; return publicResolver(); },
    sendRequest: healthyResponse
  });
  assert.equal(result.healthCheck.status, 'DOWN');
  assert.equal(result.healthCheck.errorMessage, 'Destination URL is not allowed');
  assert.equal(resolverCalled, false);
});

test('treats redirects as failures and does not follow them', async () => {
  let requestCount = 0;
  const result = await runHealthCheck(serviceWithUrl('https://example.com/health'), {
    resolveAddresses: publicResolver,
    sendRequest: async () => { requestCount += 1; return { statusCode: 302 }; }
  });
  assert.equal(result.healthCheck.status, 'DOWN');
  assert.equal(result.healthCheck.statusCode, 302);
  assert.equal(result.healthCheck.errorMessage, 'Redirect responses are not followed');
  assert.equal(requestCount, 1);
});

test('persists health-check history for its service', async () => {
  const result = await runHealthCheck(serviceWithUrl('https://example.com/health'), {
    resolveAddresses: publicResolver,
    sendRequest: healthyResponse
  });
  const stored = await HealthCheck.findById(result.healthCheck._id);
  assert.ok(stored);
  assert.equal(stored.serviceId.toString(), ownerService._id.toString());
  assert.ok(stored.checkedAt instanceof Date);
});

test('manual checks are authenticated and enforce service ownership', async () => {
  const own = await fetch(`${baseUrl}/api/services/${ownerService._id}/check`, {
    method: 'POST',
    headers: { authorization: `Bearer ${ownerToken}` }
  });
  assert.equal(own.status, 200);
  assert.equal((await own.json()).healthCheck.status, 'DOWN');

  const history = await fetch(`${baseUrl}/api/services/${ownerService._id}/checks`, {
    headers: { authorization: `Bearer ${ownerToken}` }
  });
  assert.equal(history.status, 200);
  assert.ok((await history.json()).healthChecks.length >= 1);

  const foreignHistory = await fetch(`${baseUrl}/api/services/${otherService._id}/checks`, {
    headers: { authorization: `Bearer ${ownerToken}` }
  });
  assert.equal(foreignHistory.status, 404);

  const foreign = await fetch(`${baseUrl}/api/services/${otherService._id}/check`, {
    method: 'POST',
    headers: { authorization: `Bearer ${ownerToken}` }
  });
  assert.equal(foreign.status, 404);

  const unauthenticated = await fetch(`${baseUrl}/api/services/${ownerService._id}/check`, { method: 'POST' });
  assert.equal(unauthenticated.status, 401);
});

test('prevents duplicate concurrent checks for one service', async () => {
  let requestStarted;
  const started = new Promise((resolve) => { requestStarted = resolve; });
  let releaseRequest;
  const blockedRequester = async () => {
    requestStarted();
    await new Promise((resolve) => { releaseRequest = resolve; });
    return { statusCode: 200 };
  };

  const first = runHealthCheck(serviceWithUrl('https://example.com/health'), {
    resolveAddresses: publicResolver,
    sendRequest: blockedRequester
  });
  await started;
  const second = await runHealthCheck(serviceWithUrl('https://example.com/health'), {
    resolveAddresses: publicResolver,
    sendRequest: healthyResponse
  });
  assert.equal(second.skipped, true);
  releaseRequest();
  const firstResult = await first;
  assert.equal(firstResult.skipped, false);
});

