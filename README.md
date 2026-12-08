# Empire

**Empire** is Talon's staff management and community operations bot.

> Build Your Empire.

Empire brings staff utilities, project tracking, announcements, and moderation support into one place. It uses Discord slash commands and keeps credentials out of the source code.

## Current commands

| Command | What it does |
| --- | --- |
| `/help` | Lists available commands |
| `/status` | Checks Empire's connection |
| `/staff` | Shows Talon's staff rank structure and matches existing server roles |
| `/projects list` | Lists tracked projects |
| `/projects add` | Adds a project (Manage Server) |
| `/projects update` | Changes a project's status (Manage Server) |
| `/projects remove` | Removes a project (Manage Server) |
| `/report` | Sends a private report to the configured moderation channel |
| `/announce` | Posts an official announcement (Manage Server) |
| `/setup-check` | Checks the bot's configuration (Manage Server) |

## Requirements

- Node.js 20 or newer
- A Discord application and bot
- A hosting environment that supports a persistent Node.js process and writable storage

## Run locally

1. Download or clone this repository.
2. Install dependencies with `npm install`.
3. Copy `.env.example` to `.env`.
4. Add your bot token to `DISCORD_TOKEN` and keep it secret.
5. Keep `CLIENT_ID` set to your Discord application's Application ID.
6. Optionally set `GUILD_ID` to your Talon Staff server ID while testing.
7. Register slash commands with `npm run commands:deploy`.
8. Start Empire with `npm start`.

When `GUILD_ID` is set, commands are registered only in that server and usually become available quickly. Remove `GUILD_ID` when you are ready to register commands globally.

## Register commands through GitHub Actions\n\nA manual workflow is included at **Actions → Register Empire slash commands → Run workflow**. Add one repository Actions secret under **Settings → Secrets and variables → Actions**:\n\n- `DISCORD_TOKEN`: your bot token (keep it secret)\n\nThe workflow registers Empire's commands globally, so they are available in both Talon servers where the app is installed. No server IDs are needed. Global command updates may take a little time to appear. The workflow does not start the bot process; Empire still needs to be running on a Node.js host to respond to commands.\n\n## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `DISCORD_TOKEN` | Yes | Secret bot token |
| `CLIENT_ID` | Yes | Discord Application ID |
| `GUILD_IDS` | No | Optional comma-separated server IDs for fast test registration |\n| `GUILD_ID` | No | Optional legacy single-server ID for test registration |
| `REPORT_CHANNEL_ID` | No | Channel where `/report` submissions are delivered |\n| `AUDIT_LOG_CHANNEL_ID` | No | Optional channel for task and rank-sync audit messages |
| `DATA_DIRECTORY` | No | Persistent directory for project data; defaults to `./data` |

## Bot permissions

Invite Empire with the `bot` and `applications.commands` scopes. Grant only the permissions it needs:

- View Channels
- Send Messages
- Embed Links
- Read Message History

The bot does not need Administrator permission.

## Important security notes

- Never commit `.env`.
- Never paste your bot token into chat, an issue, or a public repository.
- Store secrets in your hosting provider's environment-variable or secrets settings.
- Each server's project list is stored separately in `data/projects-SERVER_ID.json`. Use a host with persistent storage or the lists may reset when the instance is rebuilt.


## Staff operations commands

| Command | What it does |
| --- | --- |
| `/rank view` | Shows a member's staff rank in the current server |
| `/rank configure` | Connects Main Talon and Talon Staff; server owner only |
| `/rank audit` | Compares the member's rank across both servers |
| `/rank sync-preview` | Previews a rank change without changing roles |
| `/rank sync-confirm` | Applies the Main Talon rank in Talon Staff; Owner, Co Owner, or Admin only |
| `/directory` | Lists staff, optionally filtered by department |
| `/task create` | Creates a task assigned to a staff member |
| `/task list` | Lists tasks, optionally filtered by status |
| `/task view` | Shows task details |
| `/task update` | Updates task status; creator, assignee, or lead only |
| `/task assign` | Reassigns a task to a staff member; creator, assignee, or lead only |
| `/meeting create` | Records a future staff meeting |
| `/meeting list` | Lists upcoming meetings |
| `/meeting cancel` | Cancels a meeting; creator or lead only |

### Rank sync setup

1. Add the exact same eight staff role names to both servers: Owner, Co Owner, Admin, Elite Staff, Staff, Sr Moderator, Moderator, and Helper.
2. Give Empire **Manage Roles** in both servers.
3. Move Empire's bot role above the eight staff roles in Talon Staff.
4. A server owner runs `/rank configure` once, supplying the Main Talon server ID and Talon Staff server ID.
5. Use `/rank sync-preview` in Talon Staff to inspect a proposed change, then `/rank sync-confirm` to apply it.

Rank synchronization only changes the eight named staff rank roles. It does not replace other member roles. It uses the highest matching rank in the defined order, from Owner down to Helper. It will not remove existing staff ranks when Main Talon has no rank assigned.

### Staff directory setup

The staff directory fetches server members. Enable **Server Members Intent** under the bot's privileged gateway intents in the Discord Developer Portal, then restart Empire. The bot does not need Message Content Intent.

### Environment variables

- `AUDIT_LOG_CHANNEL_ID`: optional channel for important task and rank-sync audit messages.

## Development notes

The bot currently requests only the non-privileged Guilds intent. It does not require Message Content or Server Members privileged intents.

Empire is an early release. Staff-role mapping, scheduled meetings, richer moderation workflows, and external service integrations can be added as the server's setup is confirmed.
