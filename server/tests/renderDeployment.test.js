const fs = require('fs');
const path = require('path');
const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

const app = require('../app');
const clientIndexPath = path.resolve(__dirname, '..', '..', 'client', 'dist', 'index.html');

test(
  'serves the client build for root and frontend routes',
  { skip: !fs.existsSync(clientIndexPath) },
  async () => {
    const rootResponse = await request(app)
      .get('/')
      .set('Accept', 'text/html')
      .expect(200)
      .expect('Content-Type', /html/);
    const routeResponse = await request(app)
      .get('/passport/verify')
      .set('Accept', 'text/html')
      .expect(200)
      .expect('Content-Type', /html/);

    assert.match(rootResponse.text, /<div id="root"/);
    assert.match(routeResponse.text, /<div id="root"/);
  }
);

test('keeps unknown API routes as JSON 404 responses', async () => {
  const response = await request(app)
    .get('/api/not-a-route')
    .set('Accept', 'text/html')
    .expect(404)
    .expect('Content-Type', /json/);

  assert.equal(response.body.success, false);
});
