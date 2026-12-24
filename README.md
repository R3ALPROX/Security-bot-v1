# Security Bot

A Discord security bot with join verification, audit-log monitoring, containment, incident logging, a live dashboard, and verified structural backups.

## Requirements

- Node.js 20 or newer
- A Discord application and bot token
- A host that can keep a Node.js process running

## Discord application setup

1. Create a Discord application and add a bot.
2. In **Bot → Privileged Gateway Intents**, enable:
   - **Server Members Intent**
   - **Message Content Intent**
3. Invite the bot using the OAuth2 scopes `bot` and `applications.commands`.
4. Grant only the permissions required by the enabled features:
   - View Channels, Send Messages, Embed Links, Read Message History
   - View Audit Log
   - Manage Roles and Manage Channels
   - Moderate Members, Ban Members, or Kick Members only if you intend to use those containment actions
5. Keep the bot's highest role above the roles it must manage. Do not give the bot Administrator unless you have a separate, deliberate reason.

## Configure and run

1. Copy `.env.example` to `.env`.
2. Set `DISCORD_TOKEN` in `.env`.
3. Optionally set `BACKUP_HMAC_KEY` to a long random secret. Keep it private and stable; changing it makes backups signed with the old key fail verification.
4. Optionally set `OPENAI_API_KEY` for advisory external verification or `INCIDENT_WEBHOOK_URL` for incident forwarding.
5. Install and start:

```sh
npm install
npm start
```

Never commit `.env` or share bot tokens and API keys.

## First use

- Run `/start` in each server where you want protection enabled. The user running it needs **Manage Server**.
- The bot creates its security log, canary, and dashboard channels, captures a baseline, and registers its slash commands.
- Use `/backup list`, `/backup manual`, `/backup promote`, and `/backup restore` to manage structural backups.

## Recovery limits

Backup recovery is structural: it can recreate missing roles and channels and restore available permission overwrites where Discord permissions allow. It cannot restore messages, member role assignments, integrations, webhooks, or deleted forum posts and threads. Review permissions after any recovery.

External AI verification is advisory only. It cannot perform, approve, or authorize moderation actions.

## Validation

Run `npm test` for the automated test suite. GitHub Actions also checks JavaScript syntax and runs the tests on pushes and pull requests to `main`.
