const { test, before, after } = require('node:test');
const assert = require('node:assert');
const http = require('http');
const { connectTestDB, closeTestDB } = require('./testHelper');
const { app } = require('../server');

let testServer;
let baseUrl;

before(async () => {
  await connectTestDB();
  testServer = http.createServer(app);
  await new Promise((resolve) => {
    testServer.listen(0, '127.0.0.1', () => {
      const port = testServer.address().port;
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

after(async () => {
  if (testServer) {
    await new Promise((resolve) => testServer.close(resolve));
  }
  await closeTestDB();
});

test('Monitoring Suite: GET /health endpoint', async (t) => {
  await t.test('Returns 200 OK and database connected status via real HTTP request', async () => {
    const res = await fetch(`${baseUrl}/health`);
    assert.strictEqual(res.status, 200, 'HTTP status should be 200');
    assert.strictEqual(res.headers.get('content-type')?.includes('application/json'), true, 'Should return JSON');

    const data = await res.json();
    assert.strictEqual(data.status, 'ok');
    assert.strictEqual(data.database, 'connected');
    assert.ok(data.timestamp, 'Timestamp should be present in response');
    assert.ok(!isNaN(Date.parse(data.timestamp)), 'Timestamp should be a valid ISO date string');
  });

  await t.test('Returns basic running message on GET / via real HTTP request', async () => {
    const res = await fetch(`${baseUrl}/`);
    assert.strictEqual(res.status, 200);
    const text = await res.text();
    assert.strictEqual(text, 'Multiplayer Quiz API is running...');
  });
});
