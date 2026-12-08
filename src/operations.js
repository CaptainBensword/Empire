'use strict';

const crypto = require('node:crypto');
const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const { readJson, writeJson } = require('./storage');
const { definitions: caseDefinitions, handleCommand: handleCaseCommand } = require('./cases');
const { definitions: suggestionDefinitions, handleCommand: handleSuggestionCommand } = require('./suggestions');
const { definitions: applicationDefinitions, handleCommand: handleApplicationCommand } = require('./applications');
const { definitions: eventDefinitions, handleCommand: handleEventCommand } = require('./events');
const { definitions: broadcastDefinitions, handleCommand: handleBroadcastCommand } = require('./broadcast');
const { definitions: handbookDefinitions, handleCommand: handleHandbookCommand } = require('./handbook');
const { definitions: leaveDefinitions, handleCommand: handleLeaveCommand } = require('./leave');
const { definitions: kudosDefinitions, handleCommand: handleKudosCommand } = require('./kudos');
const { definitions: onboardingDefinitions, handleCommand: handleOnboardingCommand } = require('./onboarding');
const { definitions: overviewDefinitions, handleCommand: handleOverviewCommand } = require('./overview');

const STAFF_RANKS = ['Owner', 'Co Owner', 'Admin', 'Elite Staff', 'Staff', 'Sr Moderator', 'Moderator', 'Helper'];
const STAFF_ACCESS_ROLES = [...STAFF_RANKS, 'Developer', 'Event Team'];
const LEAD_ROLES = ['Owner', 'Co Owner', 'Admin'];
const TASK_STATUSES = [
  { name: 'Open', value: 'Open' },
  { name: 'In progress', value: 'In Progress' },
  { name: 'Blocked', value: 'Blocked' },
  { name: 'Complete', value: 'Complete' }
];

const definitions = [
  new SlashCommandBuilder()
    .setName('rank')
    .setDescription('View and manage Talon staff ranks')
    .addSubcommand(sub => sub.setName('view').setDescription('View a member’s rank in this server')
      .addUserOption(option => option.setName('member').setDescription('Member to inspect').setRequired(true)))
    .addSubcommand(sub => sub.setName('audit').setDescription('Compare a member’s rank between Talon servers')
      .addUserOption(option => option.setName('member').setDescription('Member to audit').setRequired(true)))
    .addSubcommand(sub => sub.setName('configure').setDescription('Connect Main Talon and Talon Staff')
      .addStringOption(option => option.setName('main_server_id').setDescription('Main Talon server ID').setRequired(true))
      .addStringOption(option => option.setName('staff_server_id').setDescription('Talon Staff server ID').setRequired(true)))
    .addSubcommand(sub => sub.setName('sync-preview').setDescription('Preview a rank sync from Main Talon to Talon Staff')
      .addUserOption(option => option.setName('member').setDescription('Member to preview').setRequired(true)))
    .addSubcommand(sub => sub.setName('sync-confirm').setDescription('Apply the rank sync shown by sync-preview')
      .addUserOption(option => option.setName('member').setDescription('Member to synchronize').setRequired(true)))
    .addSubcommand(sub => sub.setName('auto-sync').setDescription('Enable or disable automatic Main Talon rank syncing')
      .addBooleanOption(option => option.setName('enabled').setDescription('Turn automatic rank sync on or off').setRequired(true))),

  new SlashCommandBuilder()
    .setName('directory')
    .setDescription('Browse Talon staff')
    .addStringOption(option => option.setName('department').setDescription('Filter by department')
      .addChoices(
        { name: 'All staff', value: 'all' },
        { name: 'Moderation', value: 'moderation' },
        { name: 'Development', value: 'development' },
        { name: 'Events', value: 'events' }
      )),

  new SlashCommandBuilder()
    .setName('task')
    .setDescription('Manage staff tasks')
    .addSubcommand(sub => sub.setName('create').setDescription('Create a staff task')
      .addStringOption(option => option.setName('title').setDescription('Short task title').setRequired(true).setMaxLength(80))
      .addStringOption(option => option.setName('details').setDescription('Task details').setRequired(true).setMaxLength(800))
      .addUserOption(option => option.setName('assignee').setDescription('Staff member responsible').setRequired(true))
      .addStringOption(option => option.setName('due').setDescription('Optional due date, YYYY-MM-DD')))
    .addSubcommand(sub => sub.setName('list').setDescription('List staff tasks')
      .addStringOption(option => option.setName('status').setDescription('Filter by status').addChoices(...TASK_STATUSES)))
    .addSubcommand(sub => sub.setName('view').setDescription('View a task')
      .addStringOption(option => option.setName('id').setDescription('Task ID').setRequired(true).setMaxLength(12)))
    .addSubcommand(sub => sub.setName('update').setDescription('Change a task status')
      .addStringOption(option => option.setName('id').setDescription('Task ID').setRequired(true).setMaxLength(12))
      .addStringOption(option => option.setName('status').setDescription('New status').setRequired(true).addChoices(...TASK_STATUSES)))
    .addSubcommand(sub => sub.setName('assign').setDescription('Assign a task to a staff member')
      .addStringOption(option => option.setName('id').setDescription('Task ID').setRequired(true).setMaxLength(12))
      .addUserOption(option => option.setName('member').setDescription('New assignee').setRequired(true))),

  new SlashCommandBuilder()
    .setName('meeting')
    .setDescription('Keep track of Talon staff meetings')
    .addSubcommand(sub => sub.setName('create').setDescription('Record a planned staff meeting')
      .addStringOption(option => option.setName('title').setDescription('Meeting title').setRequired(true).setMaxLength(80))
      .addStringOption(option => option.setName('starts_at').setDescription('ISO date/time with timezone, e.g. 2027-01-15T18:00:00-07:00').setRequired(true))
      .addStringOption(option => option.setName('notes').setDescription('Agenda or details').setMaxLength(800)))
    .addSubcommand(sub => sub.setName('list').setDescription('List upcoming staff meetings'))
    .addSubcommand(sub => sub.setName('cancel').setDescription('Cancel a planned staff meeting')
      .addStringOption(option => option.setName('id').setDescription('Meeting ID').setRequired(true).setMaxLength(12))),
  ...caseDefinitions,
  ...suggestionDefinitions,
  ...applicationDefinitions,
  ...eventDefinitions,
  ...broadcastDefinitions,
  ...handbookDefinitions,
  ...leaveDefinitions,
  ...kudosDefinitions,
  ...onboardingDefinitions,
  ...overviewDefinitions
];

function makeEmbed(title, description) {
  return new EmbedBuilder().setColor(0x82B9E8).setTitle(title).setDescription(description)
    .setFooter({ text: 'EMPIRE  •  Build Your Empire' }).setTimestamp();
}

function roleByName(guild, name) {
  return guild.roles.cache.find(role => role.name.toLowerCase() === name.toLowerCase()) || null;
}

function getMemberRanks(member) {
  return STAFF_RANKS.filter(name => {
    const role = roleByName(member.guild, name);
    return role && member.roles.cache.has(role.id);
  });
}

function hasAnyRole(member, names) {
  return names.some(name => {
    const role = roleByName(member.guild, name);
    return role && member.roles.cache.has(role.id);
  });
}

function canUseStaffTools(member) {
  return Boolean(member && (member.id === member.guild.ownerId || hasAnyRole(member, STAFF_ACCESS_ROLES)));
}

function canManageRanks(member) {
  return Boolean(member && (member.id === member.guild.ownerId || hasAnyRole(member, LEAD_ROLES)));
}

async function getActor(interaction) {
  return interaction.guild.members.fetch(interaction.user.id).catch(() => null);
}

function isoWithTimezone(value) {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value);
}

async function getConfiguredGuilds(client) {
  const settings = await readJson('settings.json', {});
  if (!settings.mainGuildId || !settings.staffGuildId) {
    return { error: 'Empire has not been configured yet. A server owner must run /rank configure once.' };
  }

  const mainGuild = await client.guilds.fetch(settings.mainGuildId).catch(() => null);
  const staffGuild = await client.guilds.fetch(settings.staffGuildId).catch(() => null);
  if (!mainGuild || !staffGuild) {
    return { error: 'Empire cannot find both configured Talon servers. Check that it is installed in both.' };
  }

  await Promise.all([mainGuild.roles.fetch(), staffGuild.roles.fetch()]);
  return { mainGuild, staffGuild, settings };
}

async function fetchMember(guild, userId) {
  return guild.members.fetch(userId).catch(() => null);
}

function primaryRank(member) {
  if (!member) return null;
  for (const name of STAFF_RANKS) {
    const role = roleByName(member.guild, name);
    if (role && member.roles.cache.has(role.id)) return name;
  }
  return null;
}

async function rankPreview(client, userId) {
  const setup = await getConfiguredGuilds(client);
  if (setup.error) return { error: setup.error };

  const sourceMember = await fetchMember(setup.mainGuild, userId);
  const targetMember = await fetchMember(setup.staffGuild, userId);
  if (!sourceMember) return { error: 'That member is not in Main Talon.' };
  if (!targetMember) return { error: 'That member is not in Talon Staff.' };

  const sourceRank = primaryRank(sourceMember);
  const targetRank = primaryRank(targetMember);
  const desiredRole = sourceRank ? roleByName(setup.staffGuild, sourceRank) : null;
  if (sourceRank && !desiredRole) return { error: 'Talon Staff is missing the matching role: ' + sourceRank + '.' };

  const botMember = setup.staffGuild.members.me;
  if (!botMember || !botMember.permissions.has(PermissionFlagsBits.ManageRoles)) {
    return { error: 'Empire needs Manage Roles in Talon Staff before it can synchronize ranks.' };
  }
  if (sourceRank && botMember.roles.highest.position <= desiredRole.position) {
    return { error: 'Move Empire’s bot role above the ' + sourceRank + ' role in Talon Staff.' };
  }

  const currentManagedRoles = getMemberRanks(targetMember);
  return {
    setup, sourceMember, targetMember, sourceRank, targetRank, desiredRole, currentManagedRoles,
    changes: ['Rank: ' + (targetRank || 'none') + ' → ' + (sourceRank || 'none')]
  };
}

async function writeAuditLog(client, message) {
  const channelId = process.env.AUDIT_LOG_CHANNEL_ID;
  if (!channelId) return;
  const channel = await client.channels.fetch(channelId).catch(() => null);
  if (channel && channel.isTextBased() && channel.send) {
    await channel.send({ content: message, allowedMentions: { parse: [] } }).catch(() => {});
  }
}

async function handleRank(interaction, client) {
  const sub = interaction.options.getSubcommand();
  const memberUser = interaction.options.getUser('member');

  if (sub === 'configure') {
    if (interaction.guild.ownerId !== interaction.user.id) {
      return interaction.reply({ content: 'Only the server owner can configure Empire’s connected Talon servers.', ephemeral: true });
    }
    const mainGuildId = interaction.options.getString('main_server_id', true).trim();
    const staffGuildId = interaction.options.getString('staff_server_id', true).trim();
    if (!/^\d{17,20}$/.test(mainGuildId) || !/^\d{17,20}$/.test(staffGuildId) || mainGuildId === staffGuildId) {
      return interaction.reply({ content: 'Those server IDs do not look valid. Copy each ID directly from Discord.', ephemeral: true });
    }

    const mainGuild = await client.guilds.fetch(mainGuildId).catch(() => null);
    const staffGuild = await client.guilds.fetch(staffGuildId).catch(() => null);
    if (!mainGuild || !staffGuild) {
      return interaction.reply({ content: 'Empire must be installed in both servers before they can be connected.', ephemeral: true });
    }
    if (![mainGuildId, staffGuildId].includes(interaction.guild.id)) {
      return interaction.reply({ content: 'Run this setup from the owner account of either connected Talon server.', ephemeral: true });
    }

    const existingSettings = await readJson('settings.json', {});
    await writeJson('settings.json', { ...existingSettings, mainGuildId, staffGuildId });
    return interaction.reply({
      embeds: [makeEmbed('Talon servers connected', 'Main Talon and Talon Staff have been saved. Main Talon is now the source of truth for staff ranks.')],
      ephemeral: true
    });
  }

  if (sub === 'auto-sync') {
    const actor = await getActor(interaction);
    if (!canManageRanks(actor)) {
      return interaction.reply({ content: 'Only Owner, Co Owner, or Admin can change automatic rank syncing.', ephemeral: true });
    }
    const settings = await readJson('settings.json', {});
    if (!settings.mainGuildId || !settings.staffGuildId) {
      return interaction.reply({ content: 'Connect Main Talon and Talon Staff first with /rank configure.', ephemeral: true });
    }
    if (![settings.mainGuildId, settings.staffGuildId].includes(interaction.guild.id)) {
      return interaction.reply({ content: 'Run this command inside one of the connected Talon servers.', ephemeral: true });
    }
    settings.autoRankSyncEnabled = interaction.options.getBoolean('enabled', true);
    await writeJson('settings.json', settings);
    return interaction.reply({
      embeds: [makeEmbed(
        'Automatic rank sync ' + (settings.autoRankSyncEnabled ? 'enabled' : 'disabled'),
        settings.autoRankSyncEnabled
          ? 'Changes to the eight staff rank roles in Main Talon will be mirrored in Talon Staff. Other roles are not touched.'
          : 'Empire will no longer mirror rank changes automatically. Manual preview and confirmation commands remain available.'
      )],
      ephemeral: true
    });
  }

  if (sub === 'view') {
    const member = await interaction.guild.members.fetch(memberUser.id).catch(() => null);
    if (!member) return interaction.reply({ content: 'I could not find that member in this server.', ephemeral: true });
    const ranks = getMemberRanks(member);
    return interaction.reply({
      embeds: [makeEmbed('Rank profile · ' + member.user.username, ranks.length ? ranks.map((rank, i) => (i + 1) + '. ' + rank).join('\n') : 'No Talon staff rank found in this server.')],
      ephemeral: true
    });
  }

  const actor = await getActor(interaction);
  if (!canUseStaffTools(actor)) {
    return interaction.reply({ content: 'This command is available to Talon staff only.', ephemeral: true });
  }

  if (sub === 'audit') {
    const setup = await getConfiguredGuilds(client);
    if (setup.error) return interaction.reply({ content: setup.error, ephemeral: true });
    const mainMember = await fetchMember(setup.mainGuild, memberUser.id);
    const staffMember = await fetchMember(setup.staffGuild, memberUser.id);
    if (!mainMember || !staffMember) {
      return interaction.reply({ content: 'That member must be in both Talon servers to audit their ranks.', ephemeral: true });
    }

    const mainRank = primaryRank(mainMember);
    const staffRank = primaryRank(staffMember);
    return interaction.reply({
      embeds: [makeEmbed('Rank audit · ' + memberUser.username, [
        '**Main Talon:** ' + (mainRank || 'No staff rank'),
        '**Talon Staff:** ' + (staffRank || 'No staff rank'),
        '',
        '**Result:** ' + (mainRank === staffRank ? 'Ranks match.' : 'Rank mismatch detected.')
      ].join('\n'))],
      ephemeral: true
    });
  }

  if (sub === 'sync-preview') {
    const settings = await readJson('settings.json', {});
    if (interaction.guild.id !== settings.staffGuildId) {
      return interaction.reply({ content: 'Run rank sync previews inside Talon Staff.', ephemeral: true });
    }
    if (!canManageRanks(actor)) {
      return interaction.reply({ content: 'Only Owner, Co Owner, or Admin can preview rank synchronization.', ephemeral: true });
    }

    const preview = await rankPreview(client, memberUser.id);
    if (preview.error) return interaction.reply({ content: preview.error, ephemeral: true });
    const current = preview.currentManagedRoles.length ? preview.currentManagedRoles.join(', ') : 'none';
    return interaction.reply({
      embeds: [makeEmbed('Rank sync preview · ' + memberUser.username, [
        '**Source — Main Talon:** ' + (preview.sourceRank || 'No staff rank'),
        '**Current — Talon Staff:** ' + current,
        '',
        ...preview.changes,
        '',
        'No roles have been changed. Run /rank sync-confirm only after reviewing this preview.'
      ].join('\n'))],
      ephemeral: true
    });
  }

  if (sub === 'sync-confirm') {
    const settings = await readJson('settings.json', {});
    if (interaction.guild.id !== settings.staffGuildId) {
      return interaction.reply({ content: 'Run rank synchronization inside Talon Staff.', ephemeral: true });
    }
    if (!canManageRanks(actor)) {
      return interaction.reply({ content: 'Only Owner, Co Owner, or Admin can apply rank synchronization.', ephemeral: true });
    }

    const preview = await rankPreview(client, memberUser.id);
    if (preview.error) return interaction.reply({ content: preview.error, ephemeral: true });

    const botMember = preview.setup.staffGuild.members.me;
    if (!preview.sourceRank || !preview.desiredRole) {
      return interaction.reply({ content: 'No staff rank is assigned in Main Talon. Nothing was changed.', ephemeral: true });
    }

    const managedIds = STAFF_RANKS.map(name => roleByName(preview.setup.staffGuild, name)).filter(Boolean).map(role => role.id);
    const toRemove = preview.targetMember.roles.cache.filter(role =>
      managedIds.includes(role.id) && role.id !== preview.desiredRole.id);

    for (const role of toRemove.values()) {
      if (botMember.roles.highest.position <= role.position) {
        return interaction.reply({ content: 'Move Empire’s bot role above ' + role.name + ' before syncing.', ephemeral: true });
      }
    }

    try {
      if (toRemove.size) {
        await preview.targetMember.roles.remove([...toRemove.keys()], 'Empire rank sync from Main Talon');
      }
      if (preview.desiredRole && !preview.targetMember.roles.cache.has(preview.desiredRole.id)) {
        await preview.targetMember.roles.add(preview.desiredRole, 'Empire rank sync from Main Talon');
      }
    } catch (error) {
      return interaction.reply({ content: 'Discord rejected the role update. Check Empire’s Manage Roles permission and role position.', ephemeral: true });
    }

    await writeAuditLog(client, 'Rank synchronized for ' + memberUser.tag + ' (' + memberUser.id + ') by ' + interaction.user.tag + '. New rank: ' + (preview.sourceRank || 'none') + '.');
    return interaction.reply({
      embeds: [makeEmbed('Rank synchronized', memberUser.username + ' now has the Main Talon rank in Talon Staff: **' + (preview.sourceRank || 'No staff rank') + '**.')],
      ephemeral: true
    });
  }

  return interaction.reply({ content: 'Unknown rank action.', ephemeral: true });
}

async function handleDirectory(interaction) {
  const actor = await getActor(interaction);
  if (!canUseStaffTools(actor)) {
    return interaction.reply({ content: 'The staff directory is available to Talon staff only.', ephemeral: true });
  }

  await interaction.deferReply({ ephemeral: true });
  const department = interaction.options.getString('department') || 'all';
  let members;
  try {
    members = await interaction.guild.members.fetch();
  } catch (error) {
    return interaction.editReply('I could not load staff members. Enable the Server Members Intent in the Discord Developer Portal, then restart Empire.');
  }

  const rows = [];
  for (const member of members.values()) {
    const ranks = getMemberRanks(member);
    const roleNames = member.roles.cache.map(role => role.name.toLowerCase());
    const isDeveloper = roleNames.includes('developer');
    const isEvent = roleNames.includes('event team');
    const isModerator = ranks.length > 0;

    if (department === 'moderation' && !isModerator) continue;
    if (department === 'development' && !isDeveloper) continue;
    if (department === 'events' && !isEvent) continue;
    if (ranks.length || isDeveloper || isEvent) {
      rows.push('<@' + member.id + '> — ' + (ranks[0] || 'Team member') +
        (isDeveloper ? ' · Developer' : '') + (isEvent ? ' · Event Team' : ''));
    }
  }

  const description = rows.length ? rows.slice(0, 35).join('\n') : 'No matching staff members found.';
  return interaction.editReply({ embeds: [makeEmbed('Talon staff directory · ' + rows.length, description)] });
}

async function handleTasks(interaction) {
  const actor = await getActor(interaction);
  if (!canUseStaffTools(actor)) {
    return interaction.reply({ content: 'Task management is available to Talon staff only.', ephemeral: true });
  }

  const sub = interaction.options.getSubcommand();
  const filename = 'tasks-' + interaction.guild.id + '.json';
  const tasks = await readJson(filename, []);

  if (sub === 'create') {
    const title = interaction.options.getString('title', true).trim();
    const details = interaction.options.getString('details', true).trim();
    const assignee = interaction.options.getUser('assignee', true);
    const assigneeMember = await interaction.guild.members.fetch(assignee.id).catch(() => null);
    if (!canUseStaffTools(assigneeMember)) {
      return interaction.reply({ content: 'Tasks can only be assigned to members with a Talon staff or department role.', ephemeral: true });
    }
    const due = interaction.options.getString('due');
    if (due && (!/^\d{4}-\d{2}-\d{2}$/.test(due) || Number.isNaN(Date.parse(due + 'T00:00:00Z')) || new Date(due + 'T00:00:00Z').toISOString().slice(0, 10) !== due)) {
      return interaction.reply({ content: 'Use YYYY-MM-DD for the due date, or leave it blank.', ephemeral: true });
    }

    const id = 'T-' + crypto.randomBytes(3).toString('hex').toUpperCase();
    tasks.push({
      id, title, details, assigneeId: assignee.id, createdBy: interaction.user.id,
      createdAt: new Date().toISOString(), due: due || null, status: 'Open'
    });
    await writeJson(filename, tasks);
    await writeAuditLog(interaction.client, 'Task ' + id + ' created by ' + interaction.user.tag + ' and assigned to ' + assignee.tag + '.');
    return interaction.reply({
      embeds: [makeEmbed('Task created · ' + id, '**' + title + '**\nAssigned to: ' + assignee.toString() +
        '\nStatus: Open' + (due ? '\nDue: ' + due : '') + '\n\n' + details)],
      ephemeral: true
    });
  }

  if (sub === 'list') {
    const status = interaction.options.getString('status');
    const filtered = tasks.filter(task => !status || task.status === status);
    const description = filtered.length
      ? filtered.slice(0, 20).map(task => '**' + task.id + ' · ' + task.title + '**\n' + task.status +
        ' · <@' + task.assigneeId + '>' + (task.due ? ' · Due ' + task.due : '')).join('\n\n')
      : 'No tasks match that filter.';
    return interaction.reply({ embeds: [makeEmbed('Talon tasks · ' + filtered.length, description)], ephemeral: true });
  }

  const id = interaction.options.getString('id', true).toUpperCase();
  const index = tasks.findIndex(task => task.id === id);
  if (index === -1) return interaction.reply({ content: 'I could not find task ' + id + '.', ephemeral: true });

  if (sub === 'view') {
    const task = tasks[index];
    return interaction.reply({
      embeds: [makeEmbed('Task · ' + task.id, [
        '**' + task.title + '**', task.details, '**Status:** ' + task.status,
        '**Assigned to:** <@' + task.assigneeId + '>', '**Created by:** <@' + task.createdBy + '>',
        '**Due:** ' + (task.due || 'Not set')
      ].join('\n'))],
      ephemeral: true
    });
  }

  if (sub === 'update' || sub === 'assign') {
    const task = tasks[index];
    const mayEdit = canManageRanks(actor) || task.createdBy === interaction.user.id || task.assigneeId === interaction.user.id;
    if (!mayEdit) {
      return interaction.reply({ content: 'Only the task creator, assignee, or a Talon lead can change this task.', ephemeral: true });
    }
  }

  if (sub === 'update') {
    tasks[index].status = interaction.options.getString('status', true);
    tasks[index].updatedAt = new Date().toISOString();
    await writeJson(filename, tasks);
    await writeAuditLog(interaction.client, 'Task ' + id + ' updated to ' + tasks[index].status + ' by ' + interaction.user.tag + '.');
    return interaction.reply({ content: 'Task ' + id + ' is now **' + tasks[index].status + '**.', ephemeral: true });
  }

  if (sub === 'assign') {
    const assignee = interaction.options.getUser('member', true);
    const assigneeMember = await interaction.guild.members.fetch(assignee.id).catch(() => null);
    if (!canUseStaffTools(assigneeMember)) {
      return interaction.reply({ content: 'Tasks can only be assigned to members with a Talon staff or department role.', ephemeral: true });
    }
    tasks[index].assigneeId = assignee.id;
    tasks[index].updatedAt = new Date().toISOString();
    await writeJson(filename, tasks);
    await writeAuditLog(interaction.client, 'Task ' + id + ' reassigned to ' + assignee.tag + ' by ' + interaction.user.tag + '.');
    return interaction.reply({ content: 'Task ' + id + ' is now assigned to ' + assignee.toString() + '.', ephemeral: true });
  }

  return interaction.reply({ content: 'Unknown task action.', ephemeral: true });
}

async function handleMeetings(interaction) {
  const actor = await getActor(interaction);
  if (!canUseStaffTools(actor)) {
    return interaction.reply({ content: 'Meeting management is available to Talon staff only.', ephemeral: true });
  }

  const sub = interaction.options.getSubcommand();
  const filename = 'meetings-' + interaction.guild.id + '.json';
  const meetings = await readJson(filename, []);

  if (sub === 'create') {
    const title = interaction.options.getString('title', true).trim();
    const startsAt = interaction.options.getString('starts_at', true).trim();
    const notes = interaction.options.getString('notes') || '';
    const parsedStart = Date.parse(startsAt);
    const normalizedStart = Number.isNaN(parsedStart) ? null : new Date(parsedStart).toISOString();
    if (!isoWithTimezone(startsAt) || !normalizedStart || parsedStart <= Date.now()) {
      return interaction.reply({
        content: 'Provide a future ISO date/time including a timezone, e.g. 2027-01-15T18:00:00-07:00.',
        ephemeral: true
      });
    }

    const id = 'M-' + crypto.randomBytes(3).toString('hex').toUpperCase();
    meetings.push({
      id, title, startsAt: new Date(startsAt).toISOString(), notes,
      createdBy: interaction.user.id, createdAt: new Date().toISOString(), cancelled: false
    });
    await writeJson(filename, meetings);
    const unix = Math.floor(Date.parse(startsAt) / 1000);
    return interaction.reply({
      embeds: [makeEmbed('Meeting recorded · ' + id, '**' + title + '**\n<t:' + unix + ':F>\n<t:' + unix + ':R>' + (notes ? '\n\n' + notes : ''))],
      ephemeral: true
    });
  }

  if (sub === 'list') {
    const upcoming = meetings.filter(meeting => !meeting.cancelled && Date.parse(meeting.startsAt) >= Date.now())
      .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt)).slice(0, 15);
    const description = upcoming.length
      ? upcoming.map(meeting => {
        const unix = Math.floor(Date.parse(meeting.startsAt) / 1000);
        return '**' + meeting.id + ' · ' + meeting.title + '**\n<t:' + unix + ':F> · <t:' + unix + ':R>';
      }).join('\n\n')
      : 'No upcoming meetings have been recorded.';
    return interaction.reply({ embeds: [makeEmbed('Upcoming Talon meetings', description)], ephemeral: true });
  }

  if (sub === 'cancel') {
    const id = interaction.options.getString('id', true).toUpperCase();
    const meeting = meetings.find(item => item.id === id);
    if (!meeting) return interaction.reply({ content: 'I could not find meeting ' + id + '.', ephemeral: true });
    if (meeting.createdBy !== interaction.user.id && !canManageRanks(actor)) {
      return interaction.reply({ content: 'Only the meeting creator or a Talon lead can cancel this meeting.', ephemeral: true });
    }
    meeting.cancelled = true;
    meeting.cancelledAt = new Date().toISOString();
    await writeJson(filename, meetings);
    return interaction.reply({ content: 'Meeting ' + id + ' has been cancelled.', ephemeral: true });
  }

  return interaction.reply({ content: 'Unknown meeting action.', ephemeral: true });
}

async function handleCommand(interaction, client) {
  if (interaction.commandName === 'rank') return handleRank(interaction, client);
  if (interaction.commandName === 'directory') return handleDirectory(interaction);
  if (interaction.commandName === 'task') return handleTasks(interaction);
  if (interaction.commandName === 'meeting') return handleMeetings(interaction);
  if (interaction.commandName === 'case') return handleCaseCommand(interaction);
  if (interaction.commandName === 'suggest') return handleSuggestionCommand(interaction);
  if (['apply', 'application'].includes(interaction.commandName)) return handleApplicationCommand(interaction);
  if (interaction.commandName === 'event') return handleEventCommand(interaction);
  if (interaction.commandName === 'broadcast') return handleBroadcastCommand(interaction, client);
  if (interaction.commandName === 'handbook') return handleHandbookCommand(interaction);
  if (interaction.commandName === 'leave') return handleLeaveCommand(interaction);
  if (interaction.commandName === 'kudos') return handleKudosCommand(interaction);
  if (interaction.commandName === 'onboard') return handleOnboardingCommand(interaction);
  if (interaction.commandName === 'overview') return handleOverviewCommand(interaction, client);
  return null;
}



const rankSyncQueues = new Map();

async function performAutomaticRankSync(client, sourceGuildId, userId) {
  const settings = await readJson('settings.json', {});
  if (!settings.autoRankSyncEnabled || sourceGuildId !== settings.mainGuildId) return;

  const preview = await rankPreview(client, userId);
  if (preview.error) {
    await writeAuditLog(client, 'Automatic rank sync could not run for ' + userId + ': ' + preview.error);
    return;
  }

  if (!preview.sourceRank || !preview.desiredRole) {
    await writeAuditLog(client, 'Automatic rank sync skipped for ' + userId + ': no staff rank was assigned in Main Talon.');
    return;
  }

  const botMember = preview.setup.staffGuild.members.me;
  const managedIds = STAFF_RANKS
    .map(name => roleByName(preview.setup.staffGuild, name))
    .filter(Boolean)
    .map(role => role.id);
  const toRemove = preview.targetMember.roles.cache.filter(role =>
    managedIds.includes(role.id) && role.id !== preview.desiredRole.id);

  try {
    for (const role of toRemove.values()) {
      if (botMember.roles.highest.position <= role.position) {
        await writeAuditLog(client, 'Automatic rank sync blocked for ' + userId + ': Empire cannot manage the ' + role.name + ' role.');
        return;
      }
    }
    if (toRemove.size) {
      await preview.targetMember.roles.remove([...toRemove.keys()], 'Empire automatic rank sync from Main Talon');
    }
    if (!preview.targetMember.roles.cache.has(preview.desiredRole.id)) {
      await preview.targetMember.roles.add(preview.desiredRole, 'Empire automatic rank sync from Main Talon');
    }
    await writeAuditLog(client, 'Automatically synchronized ' + userId + ' to ' + preview.sourceRank + ' in Talon Staff.');
  } catch (error) {
    await writeAuditLog(client, 'Automatic rank sync failed for ' + userId + ': Discord rejected a role update.');
  }
}

async function syncStaffRankFromMain(client, oldMember, newMember) {
  if (!newMember || !newMember.guild) return;
  const settings = await readJson('settings.json', {});
  if (!settings.autoRankSyncEnabled || newMember.guild.id !== settings.mainGuildId) return;

  const oldRank = primaryRank(oldMember);
  const newRank = primaryRank(newMember);
  if (oldRank === newRank) return;

  const userId = newMember.id;
  const previous = rankSyncQueues.get(userId) || Promise.resolve();
  const next = previous.catch(() => {}).then(() =>
    performAutomaticRankSync(client, newMember.guild.id, userId)
  );
  rankSyncQueues.set(userId, next);

  try {
    await next;
  } finally {
    if (rankSyncQueues.get(userId) === next) rankSyncQueues.delete(userId);
  }
}

module.exports = { definitions, handleCommand, syncStaffRankFromMain };
