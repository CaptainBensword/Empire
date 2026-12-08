'use strict';

const crypto = require('node:crypto');
const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { readJson, writeJson } = require('./storage');

const STAFF_RANKS = ['Owner', 'Co Owner', 'Admin', 'Elite Staff', 'Staff', 'Sr Moderator', 'Moderator', 'Helper'];
const STAFF_ROLES = [...STAFF_RANKS, 'Developer', 'Event Team'];
const CASE_MANAGER_ROLES = ['Owner', 'Co Owner', 'Admin', 'Elite Staff', 'Sr Moderator', 'Moderator'];
const CASE_STATUSES = [
  { name: 'Open', value: 'Open' },
  { name: 'Under review', value: 'Under Review' },
  { name: 'Resolved', value: 'Resolved' },
  { name: 'Dismissed', value: 'Dismissed' }
];
const CASE_CATEGORIES = [
  { name: 'Member report', value: 'Member report' },
  { name: 'Rule reminder', value: 'Rule reminder' },
  { name: 'Appeal', value: 'Appeal' },
  { name: 'Other', value: 'Other' }
];

const definitions = [
  new SlashCommandBuilder()
    .setName('case')
    .setDescription('Manage private moderation cases')
    .addSubcommand(sub => sub.setName('create').setDescription('Open a moderation case')
      .addUserOption(option => option.setName('member').setDescription('Member involved').setRequired(true))
      .addStringOption(option => option.setName('category').setDescription('Case category').setRequired(true).addChoices(...CASE_CATEGORIES))
      .addStringOption(option => option.setName('summary').setDescription('Short case summary').setRequired(true).setMaxLength(100))
      .addStringOption(option => option.setName('details').setDescription('Private case notes').setRequired(true).setMaxLength(1000)))
    .addSubcommand(sub => sub.setName('list').setDescription('List moderation cases')
      .addStringOption(option => option.setName('status').setDescription('Filter by status').addChoices(...CASE_STATUSES)))
    .addSubcommand(sub => sub.setName('view').setDescription('View a private case')
      .addStringOption(option => option.setName('id').setDescription('Case ID').setRequired(true).setMaxLength(12)))
    .addSubcommand(sub => sub.setName('assign').setDescription('Assign a case to a moderator')
      .addStringOption(option => option.setName('id').setDescription('Case ID').setRequired(true).setMaxLength(12))
      .addUserOption(option => option.setName('moderator').setDescription('Moderator responsible').setRequired(true)))
    .addSubcommand(sub => sub.setName('update').setDescription('Update case status and add a note')
      .addStringOption(option => option.setName('id').setDescription('Case ID').setRequired(true).setMaxLength(12))
      .addStringOption(option => option.setName('status').setDescription('New case status').setRequired(true).addChoices(...CASE_STATUSES))
      .addStringOption(option => option.setName('note').setDescription('Optional update note').setMaxLength(500)))
    .addSubcommand(sub => sub.setName('member').setDescription('Find cases for a member')
      .addUserOption(option => option.setName('user').setDescription('Member to look up').setRequired(true)))
];

function makeEmbed(title, description) {
  return new EmbedBuilder().setColor(0x82B9E8).setTitle(title).setDescription(description)
    .setFooter({ text: 'EMPIRE  •  Private staff case' }).setTimestamp();
}

function hasRole(member, names) {
  if (!member) return false;
  if (member.id === member.guild.ownerId) return true;
  return names.some(name => {
    const role = member.guild.roles.cache.find(item => item.name.toLowerCase() === name.toLowerCase());
    return role && member.roles.cache.has(role.id);
  });
}

async function actorFor(interaction) {
  return interaction.guild.members.fetch(interaction.user.id).catch(() => null);
}

async function audit(client, message) {
  const channelId = process.env.AUDIT_LOG_CHANNEL_ID;
  if (!channelId) return;
  const channel = await client.channels.fetch(channelId).catch(() => null);
  if (channel && channel.isTextBased() && channel.send) {
    await channel.send({ content: message, allowedMentions: { parse: [] } }).catch(() => {});
  }
}

async function handleCommand(interaction) {
  const actor = await actorFor(interaction);
  if (!hasRole(actor, CASE_ACCESS_ROLES)) {
    return interaction.reply({ content: 'Moderation cases are available to Talon staff only.', ephemeral: true });
  }

  const sub = interaction.options.getSubcommand();
  const filename = 'cases-' + interaction.guild.id + '.json';
  const cases = await readJson(filename, []);

  if (sub === 'create') {
    const target = interaction.options.getUser('member', true);
    const targetMember = await interaction.guild.members.fetch(target.id).catch(() => null);
    if (!targetMember) {
      return interaction.reply({ content: 'That member is not in this server.', ephemeral: true });
    }

    const id = 'C-' + crypto.randomBytes(3).toString('hex').toUpperCase();
    const item = {
      id,
      memberId: target.id,
      category: interaction.options.getString('category', true),
      summary: interaction.options.getString('summary', true).trim(),
      details: interaction.options.getString('details', true).trim(),
      status: 'Open',
      assignedTo: null,
      createdBy: interaction.user.id,
      createdAt: new Date().toISOString(),
      updates: []
    };
    cases.push(item);
    await writeJson(filename, cases);
    await audit(interaction.client, 'Case ' + id + ' opened for ' + target.tag + ' by ' + interaction.user.tag + '.');
    return interaction.reply({
      embeds: [makeEmbed('Case opened · ' + id, '**Member:** <@' + target.id + '>\n**Category:** ' + item.category +
        '\n**Status:** Open\n**Summary:** ' + item.summary + '\n\n' + item.details)],
      ephemeral: true
    });
  }

  if (sub === 'list') {
    const status = interaction.options.getString('status');
    const filtered = cases.filter(item => !status || item.status === status).slice(-20).reverse();
    const description = filtered.length
      ? filtered.map(item => '**' + item.id + ' · ' + item.summary + '**\n' + item.status + ' · <@' + item.memberId + '>' +
        (item.assignedTo ? ' · Assigned to <@' + item.assignedTo + '>' : ' · Unassigned')).join('\n\n')
      : 'No cases match that filter.';
    return interaction.reply({ embeds: [makeEmbed('Moderation cases · ' + filtered.length, description)], ephemeral: true });
  }

  if (sub === 'member') {
    const user = interaction.options.getUser('user', true);
    const filtered = cases.filter(item => item.memberId === user.id).slice(-15).reverse();
    const description = filtered.length
      ? filtered.map(item => '**' + item.id + ' · ' + item.summary + '**\n' + item.status + ' · ' + item.category).join('\n\n')
      : 'No cases found for that member.';
    return interaction.reply({ embeds: [makeEmbed('Cases for ' + user.username, description)], ephemeral: true });
  }

  const id = interaction.options.getString('id', true).toUpperCase();
  const item = cases.find(entry => entry.id === id);
  if (!item) return interaction.reply({ content: 'I could not find case ' + id + '.', ephemeral: true });

  if (sub === 'view') {
    const history = item.updates.slice(-3).map(update =>
      '\n• ' + update.status + ' — ' + update.note + ' (<@' + update.by + '>)'
    ).join('');
    return interaction.reply({
      embeds: [makeEmbed('Case · ' + item.id, [
        '**Member:** <@' + item.memberId + '>',
        '**Category:** ' + item.category,
        '**Status:** ' + item.status,
        '**Assigned to:** ' + (item.assignedTo ? '<@' + item.assignedTo + '>' : 'Unassigned'),
        '**Opened by:** <@' + item.createdBy + '>',
        '**Summary:** ' + item.summary,
        '',
        item.details,
        history ? '\n**Recent updates**' + history : ''
      ].join('\n'))],
      ephemeral: true
    });
  }

  if (sub === 'assign') {
    if (!hasRole(actor, CASE_MANAGER_ROLES)) {
      return interaction.reply({ content: 'Only moderators and Talon leads can assign cases.', ephemeral: true });
    }
    const moderator = interaction.options.getUser('moderator', true);
    const moderatorMember = await interaction.guild.members.fetch(moderator.id).catch(() => null);
    if (!hasRole(moderatorMember, CASE_MANAGER_ROLES)) {
      return interaction.reply({ content: 'Cases can only be assigned to a moderator or Talon lead in this server.', ephemeral: true });
    }
    item.assignedTo = moderator.id;
    item.updatedAt = new Date().toISOString();
    await writeJson(filename, cases);
    await audit(interaction.client, 'Case ' + id + ' assigned to ' + moderator.tag + ' by ' + interaction.user.tag + '.');
    return interaction.reply({ content: 'Case ' + id + ' assigned to ' + moderator.toString() + '.', ephemeral: true });
  }

  if (sub === 'update') {
    const canEdit = hasRole(actor, ['Owner', 'Co Owner', 'Admin', 'Elite Staff']) ||
      item.createdBy === interaction.user.id || item.assignedTo === interaction.user.id;
    if (!canEdit) {
      return interaction.reply({ content: 'Only the case creator, assigned moderator, or a Talon lead can update this case.', ephemeral: true });
    }

    const status = interaction.options.getString('status', true);
    const note = interaction.options.getString('note') || 'No note added.';
    item.status = status;
    item.updatedAt = new Date().toISOString();
    item.updates.push({ status, note, by: interaction.user.id, at: item.updatedAt });
    await writeJson(filename, cases);
    await audit(interaction.client, 'Case ' + id + ' changed to ' + status + ' by ' + interaction.user.tag + '.');
    return interaction.reply({ content: 'Case ' + id + ' is now **' + status + '**.', ephemeral: true });
  }

  return interaction.reply({ content: 'Unknown case action.', ephemeral: true });
}

module.exports = { definitions, handleCommand };
