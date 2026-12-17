import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import mongoose from 'mongoose';

await import('../src/config/env.js');
const [{ default: app }, { default: User }, { default: Service }, { createAuthToken }] = await Promise.all([
  import('../src/app.js'),
  import('../src/models/User.js'),
  import('../src/models/Service.js'),
  import('../src/utils/authToken.js')
]);

let server;
let baseUrl;
let owner;
let otherUser;
let ownerToken;
let otherToken;
let createdServiceId;
let otherServiceId;
const testUserIds = [];

before(async () => {
  assert.ok(process.env.MONGODB_URI, 'MONGODB_URI must be configured for service integration tests');
  assert.ok(process.env.JWT_SECRET, 'JWT_SECRET must be configured for service integration tests');
  await mongoose.connect(process.env.MONGODB_URI);
  const suffix = randomUUID();
  [owner, otherUser] = await User.create([
    { name: 'Service Test Owner', email: `service-owner-${suffix}@example.test`, passwordHash: 'test-hash' },
    { name: 'Service Test Other', email: `service-other-${suffix}@example.test`, passwordHash: 'test-hash' }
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
  if (mongoose.connection.readyState !== 0) {
    if (testUserIds.length) {
      await Service.deleteMany({ userId: { $in: testUserIds } });
      await User.deleteMany({ _id: { $in: testUserIds } });
    }
    await mongoose.disconnect();
  }
});

function auth(token = ownerToken) {
  return { authorization: `Bearer ${token}` };
}

async function request(path, { token = ownerToken, ...options } = {}) {
  const headers = { ...(options.body ? { 'content-type': 'application/json' } : {}), ...(token ? auth(token) : {}), ...options.headers };
  return fetch(`${baseUrl}${path}`, { ...options, headers });
}

function body(value) {
  return JSON.stringify(value);
}

const validService = {
  name: 'Payments API',
  healthUrl: 'https://example.com/health'
};

test('creates a valid service with defaults and authenticated ownership', async () => {
  const response = await request('/api/services', { method: 'POST', body: body(validService) });
  assert.equal(response.status, 201);
  const { service } = await response.json();
  assert.equal(service.name, validService.name);
  assert.equal(service.healthUrl, validService.healthUrl);
  assert.equal(service.checkInterval, 60);
  assert.equal(service.isActive, true);
  assert.equal(service.userId, owner._id.toString());
  assert.ok(service.createdAt);
  assert.ok(service.updatedAt);
  createdServiceId = service._id;
});

test('rejects missing required fields and a caller supplied userId', async () => {
  const missing = await request('/api/services', { method: 'POST', body: body({ name: 'Incomplete' }) });
  assert.equal(missing.status, 400);
  const forgedOwner = await request('/api/services', {
    method: 'POST',
    body: body({ ...validService, userId: otherUser._id.toString() })
  });
  assert.equal(forgedOwner.status, 400);
});

test('rejects invalid, private, loopback, link-local and metadata URLs', async () => {
  const urls = [
    'not-a-url',
    'ftp://example.com/health',
    'http://127.0.0.1/health',
    'http://192.168.1.10/health',
    'http://[::1]/health',
    'http://[fd00::1]/health',
      'http://[fe80::1]/health',
      'http://[::ffff:7f00:1]/health',
      'http://169.254.169.254/latest/meta-data/',
      'http://metadata.google.internal/computeMetadata/v1/'
  ];
  for (const healthUrl of urls) {
    const response = await request('/api/services', {
      method: 'POST',
      body: body({ name: 'Rejected URL', healthUrl })
    });
    assert.equal(response.status, 400, `Expected URL rejection for ${healthUrl}`);
  }
});

test('lists only the authenticated user services', async () => {
  const response = await request('/api/services');
  assert.equal(response.status, 200);
  const { services } = await response.json();
  assert.ok(services.some((service) => service._id === createdServiceId));
  assert.ok(services.every((service) => service.userId === owner._id.toString()));
});

test('updates an owned service', async () => {
  const response = await request(`/api/services/${createdServiceId}`, {
    method: 'PUT',
    body: body({ name: 'Payments API v2', checkInterval: 90, isActive: false })
  });
  assert.equal(response.status, 200);
  const { service } = await response.json();
  assert.equal(service.name, 'Payments API v2');
  assert.equal(service.checkInterval, 90);
  assert.equal(service.isActive, false);
});

test('returns 404 for another user service on read, update and delete', async () => {
  const createResponse = await request('/api/services', {
    method: 'POST',
    token: otherToken,
    body: body({ ...validService, name: 'Other user service' })
  });
  assert.equal(createResponse.status, 201);
  otherServiceId = (await createResponse.json()).service._id;

  const read = await request(`/api/services/${otherServiceId}`);
  const update = await request(`/api/services/${otherServiceId}`, {
    method: 'PUT',
    body: body({ name: 'Tampered' })
  });
  const remove = await request(`/api/services/${otherServiceId}`, { method: 'DELETE' });
  assert.equal(read.status, 404);
  assert.equal(update.status, 404);
  assert.equal(remove.status, 404);
});

test('deletes an owned service', async () => {
  const response = await request(`/api/services/${createdServiceId}`, { method: 'DELETE' });
  assert.equal(response.status, 204);
  const missing = await request(`/api/services/${createdServiceId}`);
  assert.equal(missing.status, 404);
});

test('rejects unauthenticated requests to every service endpoint', async () => {
  const routes = [
    ['/api/services', 'GET'],
    ['/api/services', 'POST'],
    ['/api/services/0123456789abcdef01234567', 'GET'],
    ['/api/services/0123456789abcdef01234567', 'PUT'],
    ['/api/services/0123456789abcdef01234567', 'DELETE']
  ];
  for (const [path, method] of routes) {
    const response = await request(path, { method, token: null, body: method === 'POST' || method === 'PUT' ? body(validService) : undefined });
    assert.equal(response.status, 401);
  }
});

