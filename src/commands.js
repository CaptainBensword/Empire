'use strict';

const {
  SlashCommandBuilder,
  EmbedBuilder,
  PermissionFlagsBits,
  ChannelType
} = require('discord.js');

const { readJson, writeJson } = require('./storage');
const { definitions: operationDefinitions, handleCommand: handleOperationCommand } = require('./operations');

const STAFF_RANKS = [
  'Owner',
  'Co Owner',
  'Admin',
  'Elite Staff',
  'Staff',
  'Sr Moderator',
  'Moderator',
  'Helper'
];

const projectStatuses = [
  { name: 'Proposed', value: 'Proposed' },
  { name: 'Planned', value: 'Planned' },
  { name: 'In progress', value: 'In Progress' },
  { name: 'Paused', value: 'Paused' },
  { name: 'Complete', value: 'Complete' }
];

const definitions = [
  new SlashCommandBuilder()
    .setName('help')
    .setDescription('See what Empire can do'),

  new SlashCommandBuilder()
    .setName('status')
    .setDescription('Check Empire and this server'),

  new SlashCommandBuilder()
    .setName('staff')
    .setDescription('View Talon’s staff rank structure'),

  new SlashCommandBuilder()
    .setName('projects')
    .setDescription('View and manage Talon projects')
    .addSubcommand(subcommand =>
      subcommand.setName('list').setDescription('List tracked projects'))
    .addSubcommand(subcommand =>
      subcommand
        .setName('add')
        .setDescription('Add a project')
        .addStringOption(option =>
          option.setName('name').setDescription('Project name').setRequired(true).setMaxLength(60))
        .addStringOption(option =>
          option.setName('description').setDescription('What is the project?').setRequired(true).setMaxLength(500))
        .addStringOption(option =>
          option.setName('status').setDescription('Current project status').setRequired(true)
            .addChoices(...projectStatuses)))
    .addSubcommand(subcommand =>
      subcommand
        .setName('update')
        .setDescription('Change a project’s status')
        .addStringOption(option =>
          option.setName('name').setDescription('Project name').setRequired(true).setMaxLength(60))
        .addStringOption(option =>
          option.setName('status').setDescription('New project status').setRequired(true)
            .addChoices(...projectStatuses)))
    .addSubcommand(subcommand =>
      subcommand
        .setName('remove')
        .setDescription('Remove a project from the list')
        .addStringOption(option =>
          option.setName('name').setDescription('Project name').setRequired(true).setMaxLength(60))),

  new SlashCommandBuilder()
    .setName('report')
    .setDescription('Send a private report to the moderation team')
    .addStringOption(option =>
      option.setName('details').setDescription('Explain what needs staff attention').setRequired(true).setMaxLength(1500)),

  new SlashCommandBuilder()
    .setName('announce')
    .setDescription('Post an official Talon announcement')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption(option =>
      option.setName('channel').setDescription('Where the announcement should go')
        .addChannelTypes(ChannelType.GuildText).setRequired(true))
    .addStringOption(option =>
      option.setName('message').setDescription('Announcement text').setRequired(true).setMaxLength(1900)),

  new SlashCommandBuilder()
    .setName('setup-check')
    .setDescription('Check Empire’s configuration')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  ...operationDefinitions
];

function makeEmbed(title, description) {
  return new EmbedBuilder()
    .setColor(0x82B9E8)
    .setTitle(title)
    .setDescription(description)
    .setFooter({ text: 'EMPIRE  •  Build Your Empire' })
    .setTimestamp();
}

async function handleCommand(interaction, client) {
  const commandName = interaction.commandName;
  const guild = interaction.guild;

  if (!guild) {
    return interaction.reply({
      content: 'Empire’s commands are currently available inside its connected servers.',
      ephemeral: true
    });
  }

  if (['rank', 'directory', 'task', 'meeting', 'case', 'suggest', 'apply', 'application', 'event', 'broadcast', 'handbook', 'leave', 'kudos', 'onboard', 'overview'].includes(commandName)) {
    return handleOperationCommand(interaction, client);
  }

  if (commandName === 'help') {
    const lines = [
      '**/status** — Check Empire’s connection',
      '**/staff** — View the Talon staff rank structure',
      '**/projects list** — View tracked projects',
      '**/projects add** — Add a project (Manage Server)',
      '**/projects update** — Change a project status (Manage Server)',
      '**/projects remove** — Remove a project (Manage Server)',
      '**/report** — Send a private report to moderators',
      '**/announce** — Publish an official announcement (Manage Server)',
      '**/setup-check** — Check the bot configuration (Manage Server)',
      '**/rank view** — View a member’s rank',
      '**/rank audit** — Compare ranks between both Talon servers',
      '**/rank configure** — Connect the two servers (server owner)',
      '**/rank sync-preview** — Preview a rank sync',
      '**/rank sync-confirm** — Apply a rank sync (Owner / Co Owner / Admin)',
      '**/rank auto-sync** — Enable or disable automatic rank mirroring (Owner / Co Owner / Admin)',
      '**/directory** — Browse the staff directory',
      '**/task** — Create, assign, and track staff tasks',
      '**/meeting** — Record and manage staff meetings',
      '**/case** — Open and manage private moderation cases',
      '**/suggest submit** — Send a community idea to the Talon team',
      '**/suggest list** — Review the suggestion queue (staff)',
      '**/suggest review** — Record a staff decision (staff)',
      '**/apply submit** — Apply to join Talon',
      '**/apply status** — Check your application status',
      '**/application list** — Browse applications (staff)',
      '**/application view** — Read an application (staff)',
      '**/application review** — Record an application decision (staff)',
      '**/event list** — View upcoming Talon events',
      '**/event create** — Publish an event announcement',
      '**/event cancel** — Cancel an event',
      '**/broadcast configure** — Set announcement channels in both servers',
      '**/broadcast send** — Publish an official announcement to both servers',
      '**/handbook list/view** — Read handbook sections',
      '**/handbook set/remove** — Edit handbook sections (leads)',
      '**/leave request** — Submit a staff leave request',
      '**/leave status** — Check your latest leave request',
      '**/leave list** — Review pending requests (leads)',
      '**/leave review** — Approve or decline a request (leads)',
      '**/leave cancel** — Cancel a pending request',
      '**/kudos give** — Recognize a staff contribution',
      '**/kudos recent** — See recent staff recognition',
      '**/kudos member** — See recognition for a teammate',
      '**/onboard start** — Start a new staff checklist (leads)',
      '**/onboard view** — View onboarding progress',
      '**/onboard complete** — Complete an onboarding step',
      '**/onboard reset** — Reset a checklist (leads)',
      '**/overview** — View the staff operations dashboard'
    ];
    return interaction.reply({
      embeds: [makeEmbed('Empire command guide', lines.join('\n'))],
      ephemeral: true
    });
  }

  if (commandName === 'status') {
    const lines = [
      '**Server:** ' + guild.name,
      '**Servers connected:** ' + client.guilds.cache.size,
      '**Gateway latency:** ' + Math.round(client.ws.ping) + ' ms',
      '**Status:** Operational'
    ];
    return interaction.reply({
      embeds: [makeEmbed('Empire is online', lines.join('\n'))],
      ephemeral: true
    });
  }

  if (commandName === 'staff') {
    const lines = STAFF_RANKS.map((rank, index) => {
      const role = guild.roles.cache.find(item => item.name.toLowerCase() === rank.toLowerCase());
      return role
        ? '**' + (index + 1) + '.** <@&' + role.id + '>'
        : '**' + (index + 1) + '.** ' + rank + ' — role not found';
    });

    return interaction.reply({
      embeds: [makeEmbed('Talon staff structure', lines.join('\n'))],
      ephemeral: true
    });
  }

  if (commandName === 'projects') {
    const subcommand = interaction.options.getSubcommand();
    const projectFile = 'projects-' + guild.id + '.json';
    const projects = await readJson(projectFile, []);

    if (subcommand === 'list') {
      if (projects.length === 0) {
        return interaction.reply({
          embeds: [makeEmbed('Project board', 'No projects have been added yet. A server manager can add one with /projects add.')],
          ephemeral: true
        });
      }

      const description = projects.slice(0, 10).map(project =>
        '**' + project.name + '** · ' + project.status + '\n' + project.description
      ).join('\n\n');

      return interaction.reply({
        embeds: [makeEmbed('Talon projects · ' + projects.length, description)],
        ephemeral: true
      });
    }

    if (!interaction.memberPermissions || !interaction.memberPermissions.has(PermissionFlagsBits.ManageGuild)) {
      return interaction.reply({
        content: 'You need the **Manage Server** permission to change the project board.',
        ephemeral: true
      });
    }

    if (subcommand === 'add') {
      const name = interaction.options.getString('name', true).trim();
      const description = interaction.options.getString('description', true).trim();
      const status = interaction.options.getString('status', true);

      if (projects.some(project => project.name.toLowerCase() === name.toLowerCase())) {
        return interaction.reply({ content: 'A project with that name already exists.', ephemeral: true });
      }

      const now = new Date().toISOString();
      projects.push({ name, description, status, createdAt: now, updatedAt: now });
      await writeJson(projectFile, projects);

      return interaction.reply({
        embeds: [makeEmbed('Project added', '**' + name + '** has been added with status **' + status + '**.')],
        ephemeral: true
      });
    }

    const name = interaction.options.getString('name', true).trim();
    const index = projects.findIndex(project => project.name.toLowerCase() === name.toLowerCase());

    if (index === -1) {
      return interaction.reply({ content: 'I couldn’t find a project named **' + name + '**.', ephemeral: true });
    }

    if (subcommand === 'update') {
      const status = interaction.options.getString('status', true);
      projects[index].status = status;
      projects[index].updatedAt = new Date().toISOString();
      await writeJson(projectFile, projects);

      return interaction.reply({
        embeds: [makeEmbed('Project updated', '**' + projects[index].name + '** is now **' + status + '**.')],
        ephemeral: true
      });
    }

    if (subcommand === 'remove') {
      const removed = projects.splice(index, 1)[0];
      await writeJson(projectFile, projects);
      return interaction.reply({
        embeds: [makeEmbed('Project removed', '**' + removed.name + '** has been removed from the project board.')],
        ephemeral: true
      });
    }
  }

  if (commandName === 'report') {
    const reportChannelId = process.env.REPORT_CHANNEL_ID;
    if (!reportChannelId) {
      return interaction.reply({
        content: 'The report channel has not been configured yet. Ask a server manager to set REPORT_CHANNEL_ID in the hosting environment.',
        ephemeral: true
      });
    }

    const reportChannel = await client.channels.fetch(reportChannelId).catch(() => null);
    if (!reportChannel || !reportChannel.isTextBased() || !reportChannel.send) {
      return interaction.reply({
        content: 'Empire cannot access the configured report channel. Ask a server manager to check its ID and permissions.',
        ephemeral: true
      });
    }

    const embed = makeEmbed('New staff report', interaction.options.getString('details', true))
      .addFields(
        { name: 'Submitted by', value: interaction.user.tag + ' (' + interaction.user.id + ')' },
        { name: 'Server', value: guild.name }
      );

    await reportChannel.send({ embeds: [embed], allowedMentions: { parse: [] } });
    return interaction.reply({
      content: 'Your report has been sent privately to the moderation team.',
      ephemeral: true
    });
  }

  if (commandName === 'announce') {
    const channel = interaction.options.getChannel('channel', true);
    const message = interaction.options.getString('message', true);
    const botMember = guild.members.me;
    const botPermissions = botMember ? channel.permissionsFor(botMember) : null;

    if (!botPermissions || !botPermissions.has(PermissionFlagsBits.SendMessages)) {
      return interaction.reply({
        content: 'I do not have permission to send messages in that channel.',
        ephemeral: true
      });
    }

    const embed = makeEmbed('Talon announcement', message)
      .addFields({ name: 'Posted by', value: interaction.user.toString() });

    await channel.send({ embeds: [embed], allowedMentions: { parse: [] } });
    return interaction.reply({
      content: 'Announcement posted in <#' + channel.id + '>.',
      ephemeral: true
    });
  }

  if (commandName === 'setup-check') {
    const reportChannelId = process.env.REPORT_CHANNEL_ID;
    let reportStatus = 'Not configured';

    if (reportChannelId) {
      const channel = await client.channels.fetch(reportChannelId).catch(() => null);
      reportStatus = channel && channel.isTextBased()
        ? 'Configured: <#' + reportChannelId + '>'
        : 'Channel unavailable — check its ID and bot permissions';
    }

    const lines = [
      '**Bot:** Connected',
      '**Report channel:** ' + reportStatus,
      '**Project storage:** ' + (process.env.DATA_DIRECTORY || './data'),
      '**Command registration:** Loaded'
    ];

    return interaction.reply({
      embeds: [makeEmbed('Empire setup check', lines.join('\n'))],
      ephemeral: true
    });
  }

  return interaction.reply({
    content: 'That command is not available yet. Try /help.',
    ephemeral: true
  });
}

module.exports = { definitions, handleCommand };
