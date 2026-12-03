# Slack app with Bolt in HTTP mode that scales to zero

A Slack app built with [Bolt for JavaScript](https://docs.slack.dev/tools/bolt-js/)
in **HTTP mode**: Slack sends each event, slash command and interaction to
the app's Request URL, so nothing has to run between requests. The app can
scale to zero, as long as the first request after an idle period is
answered within Slack's 3 seconds.

- **`/ping`** is acknowledged with `pong`, and an `@mention` gets a reply.
- **Bolt checks Slack's request signature** with your signing secret
  before any listener runs, and answers Slack's URL verification for you.
- **`/healthz`** is a cheap health path, so health checks don't reach
  `/slack/events`.
- **`npm test`** signs requests with a test signing secret and needs no
  Slack workspace.

It runs anywhere that runs Node.js 22 or later. On
[Gregale](https://gregale.dev) it pauses about a second after each request
and isn't billed while paused or parked, so a small team's app fits the Free
plan.

## HTTP mode or Socket Mode

Socket Mode keeps a WebSocket open to Slack, so the app runs all the time.
HTTP mode is what lets it scale to zero. The deadlines to plan around:

| Request from Slack | Deadline | If you miss it |
|---|---|---|
| Events API event | `2xx` within three seconds | Retried up to three times |
| Slash command | Acknowledged within 3,000 ms | The user sees `operation_timeout` |

Call `ack()` first, then do slow work, such as a database query or an LLM
call, and send the result with `respond()` or `say()`. On Gregale the
instance keeps running while the listener works after the acknowledgement.
A retried event can repeat one you already handled, so keep listeners safe
to run twice.

## Run it locally

```sh
npm install
npm test
SLACK_BOT_TOKEN=xoxb-… SLACK_SIGNING_SECRET=… npm start
```

Slack can't reach `localhost`, so test with `npm test`, or deploy and use
the public URL.

## Configuration

| Variable | What it is |
|---|---|
| `SLACK_BOT_TOKEN` | The **Bot User OAuth Token** (`xoxb-…`) from **OAuth & Permissions**. Bolt checks it with Slack at startup and exits with `invalid_auth` if it is wrong. |
| `SLACK_SIGNING_SECRET` | The **Signing Secret** from **Basic Information**. |
| `PORT` | The port to listen on. Defaults to `3000`. |
| `SLACK_TOKEN_VERIFICATION`, `SLACK_BOT_ID`, `SLACK_BOT_USER_ID` | Only for trying a deploy before you have a Slack app: with `SLACK_TOKEN_VERIFICATION=off` and any bot ID and user ID, Bolt never calls Slack, so a placeholder token works. |

## Deploy to Gregale

```sh
printf 'SLACK_BOT_TOKEN=xoxb-…\nSLACK_SIGNING_SECRET=…\n' > ../slack.secrets
gregale deploy --name my-slack-app --secrets-file ../slack.secrets
```

Gregale installs dependencies from the lockfile, starts the app with
`npm start` and checks `/healthz`. `access: public` in `gregale.yaml`
matters: Slack can't send a Gregale API key, and without it an app on Hobby
and above asks every caller for one before the request reaches your code.

## Connect Slack

In your Slack app's settings, set the Request URL to
`https://my-slack-app.gregale.app/slack/events` under **Event
Subscriptions** (subscribe to `app_mention`), under **Slash Commands** for a
`/ping` command, and under **Interactivity & Shortcuts**. Install the app in
your workspace and run `/ping`.

## What we measured

We deployed this repository on Gregale on 2026-11-28 at 256 MB, the Free
plan's size, and sent it requests signed with a test signing secret. For
the test only, Bolt's token check was off (`SLACK_TOKEN_VERIFICATION=off`),
because the token was not a real one.

- **Answers:** URL verification returned the challenge, `/ping` was
  acknowledged with `pong`, and a request signed with another secret got
  `401`.
- **Waking from a parked snapshot**, after 11 minutes idle: the instance was
  running 117 ms into the wake, and the first byte of the URL verification
  answer left at 180 ms, far inside Slack's 3 seconds.
- **Booting without a snapshot**, as after a configuration change: first
  byte at 1.3 seconds, still inside the 3 seconds.

The walkthrough, with how AWS Lambda, Render and Heroku handle Slack's
3-second deadline, is
[Run a Slack Bolt app in HTTP mode on a host that scales to zero](https://gregale.dev/articles/slack-bolt-http-mode-scale-to-zero).

## Other examples

- [discord-bot-interactions](https://github.com/gregale-dev/discord-bot-interactions):
  a Discord slash-command bot on an Interactions Endpoint URL.
- [telegram-bot-webhook](https://github.com/gregale-dev/telegram-bot-webhook):
  a Telegram bot on webhooks, in Python with FastAPI.
- [whatsapp-cloud-api-webhook](https://github.com/gregale-dev/whatsapp-cloud-api-webhook):
  a WhatsApp bot on Meta's Cloud API, in Python with FastAPI.

## Using a coding agent

`AGENTS.md` tells Codex, Cursor, Claude Code and other agents how to deploy
and check this app with the `gregale` CLI. See also
[Use Gregale from coding agents](https://gregale.dev/docs/agents).

## License

MIT
