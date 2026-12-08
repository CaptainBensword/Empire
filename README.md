# Empire

**Empire** is Talon's staff management and community operations bot.

> Build Your Empire.

Empire connects the public Talon community with the private staff headquarters. It provides staff tools, project tracking, rank checks and synchronization, tasks, meetings, moderation cases, suggestions, staff applications, events, official broadcasts, a handbook, leave requests, staff recognition, and onboarding checklists.

## Commands

| Command | What it does |
| --- | --- |
| `/help` | Lists available commands |
| `/status` | Checks Empire's connection |
| `/staff` | Shows the Talon staff rank structure |
| `/rank view` | Shows a member's rank in the current server |
| `/rank configure` | Connects Main Talon and Talon Staff; server owner only |
| `/rank audit` | Compares a member's rank across both servers |
| `/rank sync-preview` | Previews a rank change without changing roles |
| `/rank sync-confirm` | Applies the Main Talon rank in Talon Staff; Owner, Co Owner, or Admin only |
| `/rank auto-sync` | Enables or disables automatic rank mirroring; Owner, Co Owner, or Admin only |
| `/directory` | Lists staff, optionally filtered by department |
| `/projects list` | Lists tracked projects |
| `/projects add` | Adds a project (Manage Server) |
| `/projects update` | Changes a project's status (Manage Server) |
| `/projects remove` | Removes a project (Manage Server) |
| `/task create` | Creates a task assigned to a staff member |
| `/task list` | Lists tasks, optionally filtered by status |
| `/task view` | Shows task details |
| `/task update` | Updates task status; creator, assignee, or lead only |
| `/task assign` | Reassigns a task to a staff member; creator, assignee, or lead only |
| `/meeting create` | Records a future staff meeting |
| `/meeting list` | Lists upcoming meetings |
| `/meeting cancel` | Cancels a meeting; creator or lead only |
| `/case create` | Opens a private moderation case |
| `/case list` | Lists private moderation cases |
| `/case view` | Shows a private case and recent updates |
| `/case assign` | Assigns a case to a moderator |
| `/case update` | Updates a case status and adds a note |
| `/case member` | Finds cases connected to a member |
| `/suggest submit` | Lets any member submit a community idea |
| `/suggest list` | Lets staff browse the suggestion queue |
| `/suggest view` | Lets staff inspect a suggestion |
| `/suggest review` | Lets staff record a decision and optional response |
| `/apply submit` | Lets members apply to help with Talon |
| `/apply status` | Lets applicants check their latest application |
| `/application list` | Lets staff browse applications |
| `/application view` | Lets staff read an application |
| `/application review` | Lets staff record an application decision |
| `/event list` | Lists upcoming public Talon events |
| `/event create` | Publishes an event announcement to a selected channel |
| `/event cancel` | Cancels an event and updates its announcement |
| `/broadcast configure` | Connects announcement channels in Main Talon and Talon Staff |
| `/broadcast send` | Publishes one announcement to both servers; Owner, Co Owner, or Admin only |
| `/handbook list` | Lists staff handbook sections |
| `/handbook view` | Reads a handbook section |
| `/handbook set` | Creates or updates a handbook section; leads only |
| `/handbook remove` | Removes a handbook section; leads only |
| `/leave request` | Submits a staff leave request |
| `/leave status` | Checks your latest leave request |
| `/leave list` | Lists leave requests; leads only |
| `/leave review` | Approves or declines a request; leads only |
| `/leave cancel` | Cancels a pending request |
| `/kudos give` | Recognizes a staff contribution |
| `/kudos recent` | Shows recent staff recognition |
| `/kudos member` | Shows recognition for a staff member |
| `/onboard start` | Starts a checklist for a new staff member; leads only |
| `/onboard view` | Views onboarding progress |
| `/onboard complete` | Marks one of your onboarding steps complete |
| `/onboard reset` | Resets a checklist; leads only |
| `/overview` | Shows open work, moderation, staffing, community, and schedule counts |
| `/report` | Sends a private report to the configured moderation channel |
| `/announce` | Posts an official announcement (Manage Server) |
| `/setup-check` | Checks Empire's configuration |

## Requirements

- Node.js 20 or newer
- A Discord application and bot
- A hosting environment that supports a persistent Node.js process and writable storage

## Run locally

1. Download or clone this repository.
2. Install dependencies with `npm install`.
3. Copy `.env.example` to `.env`.
4. Add your bot token to `DISCORD_TOKEN` and keep it secret.
5. Keep `CLIENT_ID` set to the Discord application's Application ID.
6. Optionally set `GUILD_IDS` to comma-separated server IDs for fast test registration.
7. Register commands with `npm run commands:deploy`.
8. Start Empire with `npm start`.

When `GUILD_IDS` is set, commands are registered in each listed server and update quickly. Leave it blank to register commands globally.

## Register commands through GitHub Actions

A manual workflow is included at **Actions → Register Empire slash commands → Run workflow**. Add one repository Actions secret under **Settings → Secrets and variables → Actions**:

- `DISCORD_TOKEN`: your bot token (keep it secret)

The workflow registers Empire's commands globally, so they are available in both Talon servers where the app is installed. No server IDs are needed. Global command updates may take a little time to appear. This workflow does not start the bot process; Empire still needs to be running on a Node.js host to respond to commands.

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `DISCORD_TOKEN` | Yes | Secret bot token |
| `CLIENT_ID` | Yes | Discord Application ID |
| `GUILD_IDS` | No | Comma-separated server IDs for fast test registration |
| `GUILD_ID` | No | Legacy single-server ID for test registration |
| `REPORT_CHANNEL_ID` | No | Channel where `/report` submissions are delivered |
| `AUDIT_LOG_CHANNEL_ID` | No | Optional channel for task, rank-sync, application, event, and staff-admin audit messages |
| `DATA_DIRECTORY` | No | Persistent directory for project data; defaults to `./data` |

## Rank sync setup

1. Add the same eight staff role names to both servers: Owner, Co Owner, Admin, Elite Staff, Staff, Sr Moderator, Moderator, and Helper.
2. Give Empire **Manage Roles** in Talon Staff so it can assign the mirrored staff roles. It only needs to read the roles in Main Talon.
3. Move Empire's bot role above the eight staff roles in Talon Staff.
4. A server owner runs `/rank configure` once, supplying the Main Talon server ID and Talon Staff server ID.
5. In Talon Staff, use `/rank sync-preview` to inspect a proposed change, then `/rank sync-confirm` to apply it.
6. After testing manual sync, a Talon lead can run `/rank auto-sync enabled:true` to mirror later rank changes automatically. It is off by default.

Rank synchronization matches role names case-insensitively, uses this order from highest to lowest: Owner, Co Owner, Admin, Elite Staff, Staff, Sr Moderator, Moderator, Helper. It changes only those eight named staff rank roles in Talon Staff and leaves department or unrelated roles alone. It will not remove existing staff ranks when Main Talon has no rank assigned.

## Cross-server broadcast setup

1. Run `/rank configure` from the owner account of either linked server.
2. Run `/broadcast configure` and provide the announcement channel IDs from Main Talon and Talon Staff.
3. Give Empire Send Messages and Embed Links in both channels.
4. Owner, Co Owner, or Admin can use `/broadcast send` to publish to both.

## Staff directory setup

The staff directory fetches server members. Enable **Server Members Intent** under the bot's privileged gateway intents in the Discord Developer Portal, then restart Empire. Empire does not need Message Content Intent.

## Bot permissions

Invite Empire with the `bot` and `applications.commands` scopes. Grant only the permissions its features need:

- View Channels
- Send Messages
- Embed Links
- Read Message History
- Manage Roles in Talon Staff (for rank synchronization)

The bot does not need Administrator permission. Its role must be above the staff roles it needs to manage.

## Data and persistence

Each server's project, task, meeting, case, suggestion, application, event, handbook, leave, kudos, and onboarding data is stored in separate JSON files inside `DATA_DIRECTORY`. The hosting service must provide persistent storage or those records may reset when the bot is redeployed.

## Security and privacy

- Never commit `.env`.
- Never paste your bot token into chat, an issue, or a public repository.
- Store secrets in your hosting provider's environment-variable or secrets settings.
- Keep case-management, report, and audit-log channels private to the appropriate staff.
- Leave requests only ask for dates and an optional general note. Do not include private medical or sensitive personal details.
- Application review responses are visible to the applicant.

## Validation

Run `npm run check` to check JavaScript syntax. A GitHub Actions workflow also runs this check on pushes and pull requests.
