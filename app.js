// A Slack app built with Bolt in HTTP mode: Slack sends each event, command
// and interaction to /slack/events, so nothing has to run between requests.
import { pathToFileURL } from 'node:url';
import bolt from '@slack/bolt';

const { App } = bolt;

export function createApp({
  // Bolt checks the bot token with Slack when it starts, and exits with
  // invalid_auth if it is wrong. To try a deploy before you have a Slack app,
  // set SLACK_TOKEN_VERIFICATION=off and any SLACK_BOT_ID and
  // SLACK_BOT_USER_ID: Bolt then never calls Slack to look them up.
  tokenVerificationEnabled = process.env.SLACK_TOKEN_VERIFICATION !== 'off',
  botId = process.env.SLACK_BOT_ID,
  botUserId = process.env.SLACK_BOT_USER_ID,
} = {}) {
  const app = new App({
    token: process.env.SLACK_BOT_TOKEN,
    botId,
    botUserId,
    // Bolt rejects any request whose signature doesn't match this secret,
    // and answers Slack's URL verification for you.
    signingSecret: process.env.SLACK_SIGNING_SECRET,
    tokenVerificationEnabled,
    customRoutes: [
      {
        // A cheap health path, so health checks don't hit /slack/events.
        path: '/healthz',
        method: ['GET'],
        handler: (req, res) => {
          res.writeHead(200);
          res.end('ok');
        },
      },
    ],
  });

  // Slash commands must be acknowledged within 3,000 ms. Call ack() first,
  // then do slow work and send the result with respond() or say().
  app.command('/ping', async ({ ack }) => {
    await ack('pong');
  });

  // Events need a 2xx within three seconds; Bolt sends it before this runs.
  // Slack retries slow events, so keep listeners safe to run twice.
  app.event('app_mention', async ({ event, say }) => {
    await say(`Hi <@${event.user}>`);
  });

  return app;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const name of ['SLACK_BOT_TOKEN', 'SLACK_SIGNING_SECRET']) {
    if (!process.env[name]) {
      console.error(`Set ${name}: it is on your Slack app's settings pages.`);
      process.exit(1);
    }
  }
  const app = createApp();
  await app.start(Number(process.env.PORT ?? 3000));
  app.logger.info('Bolt app is running');
}
