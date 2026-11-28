// Starts the app with a test signing secret and sends it requests signed the
// way Slack signs them. Needs no Slack workspace: the token check is off.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createServer } from 'node:net';

const SECRET = 'test-signing-secret';
process.env.SLACK_BOT_TOKEN = 'xoxb-test';
process.env.SLACK_SIGNING_SECRET = SECRET;

const { createApp } = await import('../app.js');

let app;
let base;

async function freePort() {
  return new Promise((resolve) => {
    const s = createServer().listen(0, () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

before(async () => {
  const port = await freePort();
  app = createApp({ tokenVerificationEnabled: false, botId: 'B0TEST', botUserId: 'U0TEST' });
  await app.start(port);
  base = `http://127.0.0.1:${port}`;
});

after(async () => {
  await app.stop();
});

function post(body, contentType, { secret = SECRET } = {}) {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature =
    'v0=' + createHmac('sha256', secret).update(`v0:${timestamp}:${body}`).digest('hex');
  return fetch(`${base}/slack/events`, {
    method: 'POST',
    headers: {
      'content-type': contentType,
      'x-slack-request-timestamp': timestamp,
      'x-slack-signature': signature,
    },
    body,
  });
}

test('answers URL verification with the challenge', async () => {
  const body = JSON.stringify({ type: 'url_verification', challenge: 'abc123', token: 't' });
  const res = await post(body, 'application/json');
  assert.equal(res.status, 200);
  assert.match(await res.text(), /abc123/);
});

test('acknowledges /ping with pong', async () => {
  const body = new URLSearchParams({
    command: '/ping',
    text: '',
    team_id: 'T1',
    user_id: 'U1',
    channel_id: 'C1',
    response_url: 'https://hooks.slack.com/commands/T1/1/x',
    trigger_id: '1.2.3',
    api_app_id: 'A1',
  }).toString();
  const res = await post(body, 'application/x-www-form-urlencoded');
  assert.equal(res.status, 200);
  assert.match(await res.text(), /pong/);
});

test('rejects a request signed with another secret', async () => {
  const body = JSON.stringify({ type: 'url_verification', challenge: 'abc123' });
  const res = await post(body, 'application/json', { secret: 'wrong' });
  assert.equal(res.status, 401);
});

test('serves the health check', async () => {
  const res = await fetch(`${base}/healthz`);
  assert.equal(res.status, 200);
  assert.equal(await res.text(), 'ok');
});
