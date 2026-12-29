import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from './server.mjs';

test('private snapshots, opt-in public daily results and deletion', async (t) => {
  const app = createApp(':memory:');
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => {
    server.close();
    app.locals.db.close();
  });
  const base = 'http://127.0.0.1:' + server.address().port + '/api/';
  const request = (path, method = 'GET', token = '', body) =>
    fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify(body),
    });
  const p = {
    credits: 0,
    highScore: 500,
    totalRuns: 2,
    dailyBestScore: 400,
    dailyBestDate: new Date().toISOString().slice(0, 10),
    contracts: [],
    unlockedShips: [],
  };
  assert.equal((await request('pilot', 'POST', '', {})).status, 400);
  const { key, pilot } = await (await request('pilot', 'POST', '', p)).json();
  assert.equal((await request('pilot', 'GET', 'x'.repeat(32))).status, 401);
  assert.deepEqual(await (await request('pilot', 'GET', key)).json(), p);
  const list = async () => (await request('daily')).json();
  assert.deepEqual(await list(), []);
  assert.equal((await request('pilot/share', 'POST', key, {})).status, 200);
  assert.deepEqual(await list(), [{ pilot, best: 400 }]);
  assert.equal((await request('pilot', 'DELETE', key, {})).status, 204);
  assert.equal((await request('pilot', 'GET', key)).status, 401);
  assert.deepEqual(await list(), []);
  const old = await (await request('pilot', 'POST', '', { ...p, dailyBestDate: 'old' })).json();
  assert.equal((await request('pilot/share', 'POST', old.key, {})).status, 409);
});
