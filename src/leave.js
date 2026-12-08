'use strict';

const crypto = require('node:crypto');
const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { readJson, writeJson } = require('./storage');

const STAFF_ROLES = ['Owner', 'Co Owner', 'Admin', 'Elite Staff', 'Staff', 'Sr Moderator', 'Moderator', 'Helper', 'Developer', 'Event Team'];
const LEAD_ROLES = ['Owner', 'Co Owner', 'Admin', 'Elite Staff'];
const REQUEST_STATUSES = [
  { name: 'Pending', value: 'Pending' },
  { name: 'Approved', value: 'Approved' },
  { name: 'Declined', value: 'Declined' },
  { name: 'Cancelled', value: 'Cancelled' }
];

const definitions = [
  new SlashCommandBuilder()
    .setName('leave')
    .setDescription('Request and manage staff leave')
    .addSubcommand(sub => sub.setName('request').setDescription('Submit a leave request')
      .addStringOption(option => option.setName('start_date').setDescription('First day away, YYYY-MM-DD').setRequired(true))
      .addStringOption(option => option.setName('end_date').setDescription('Last day away, YYYY-MM-DD').setRequired(true))
      .addStringOption(option => option.setName('note').setDescription('Optional general note; do not include private medical details').setMaxLength(300)))
    .addSubcommand(sub => sub.setName('status').setDescription('Check your latest leave request'))
    .addSubcommand(sub => sub.setName('list').setDescription('Review pending staff leave requests')
      .addStringOption(option => option.setName('status').setDescription('Filter requests by status').addChoices(...REQUEST_STATUSES)))
    .addSubcommand(sub => sub.setName('review').setDescription('Approve or decline a leave request')
      .addStringOption(option => option.setName('id').setDescription('Leave request ID').setRequired(true).setMaxLength(12))
      .addStringOption(option => option.setName('decision').setDescription('Decision').setRequired(true)
        .addChoices(
          { name: 'Approve', value: 'Approved' },
          { name: 'Decline', value: 'Declined' }
        ))
      .addStringOption(option => option.setName('response').setDescription('Optional response to the staff member').setMaxLength(300)))
    .addSubcommand(sub => sub.setName('cancel').setDescription('Cancel your pending leave request')
      .addStringOption(option => option.setName('id').setDescription('Leave request ID').setRequired(true).setMaxLength(12)))
];

function makeEmbed(title, description) {
  return new EmbedBuilder().setColor(0x82B9E8).setTitle(title).setDescription(description)
    .setFooter({ text: 'EMPIRE  •  Staff leave' }).setTimestamp();
}

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function hasRole(member, names) {
  if (!member) return false;
  if (member.id === member.guild.ownerId) return true;
  return names.some(name => {
    const role = member.guild.roles.cache.find(item => item.name.toLowerCase() === name.toLowerCase());
    return role && member.roles.cache.has(role.id);
  });
}

async function getActor(interaction) {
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
  const sub = interaction.options.getSubcommand();
  const filename = 'leave-' + interaction.guild.id + '.json';
  const requests = await readJson(filename, []);

  if (sub === 'request') {
    const actor = await getActor(interaction);
    if (!hasRole(actor, STAFF_ROLES)) {
      return interaction.reply({ content: 'Leave requests are available to Talon staff only.', ephemeral: true });
    }

    const startDate = interaction.options.getString('start_date', true);
    const endDate = interaction.options.getString('end_date', true);
    const note = interaction.options.getString('note') || '';

    if (!isValidDate(startDate) || !isValidDate(endDate) || endDate < startDate) {
      return interaction.reply({ content: 'Enter valid dates in YYYY-MM-DD format, with the end date on or after the start date.', ephemeral: true });
    }
    const today = new Date().toISOString().slice(0, 10);
    if (endDate < today) {
      return interaction.reply({ content: 'The leave period must include today or a future date.', ephemeral: true });
    }

    const existing = requests.find(item => item.userId === interaction.user.id && item.status === 'Pending');
    if (existing) {
      return interaction.reply({ content: 'You already have a pending leave request: ' + existing.id + '.', ephemeral: true });
    }

    const id = 'L-' + crypto.randomBytes(3).toString('hex').toUpperCase();
    requests.push({
      id,
      userId: interaction.user.id,
      startDate,
      endDate,
      note,
      status: 'Pending',
      submittedAt: new Date().toISOString(),
      reviewedBy: null,
      response: null
    });
    await writeJson(filename, requests);
    await audit(interaction.client, 'Leave request ' + id + ' submitted by ' + interaction.user.tag + '.');
    return interaction.reply({
      embeds: [makeEmbed('Leave request submitted · ' + id, '**Dates:** ' + startDate + ' to ' + endDate +
        '\n**Status:** Pending' + (note ? '\n**Note:** ' + note : '') + '\n\nA Talon lead will review your request.')],
      ephemeral: true
    });
  }

  if (sub === 'status') {
    const own = requests.filter(item => item.userId === interaction.user.id)
      .sort((a, b) => Date.parse(b.submittedAt) - Date.parse(a.submittedAt))[0];
    if (!own) return interaction.reply({ content: 'You do not have a leave request in this server.', ephemeral: true });
    return interaction.reply({
      embeds: [makeEmbed('Your leave request · ' + own.id, '**Dates:** ' + own.startDate + ' to ' + own.endDate +
        '\n**Status:** ' + own.status + (own.response ? '\n**Response:** ' + own.response : ''))],
      ephemeral: true
    });
  }

  const actor = await getActor(interaction);
  if (!hasRole(actor, LEAD_ROLES)) {
    return interaction.reply({ content: 'Only Owner, Co Owner, or Admin can review leave requests.', ephemeral: true });
  }

  if (sub === 'list') {
    const status = interaction.options.getString('status') || 'Pending';
    const filtered = requests.filter(item => item.status === status).slice(-20).reverse();
    const description = filtered.length
      ? filtered.map(item => '**' + item.id + ' · ' + item.status + '**\n<@' + item.userId + '> · ' +
        item.startDate + ' to ' + item.endDate).join('\n\n')
      : 'No leave requests match that filter.';
    return interaction.reply({ embeds: [makeEmbed('Staff leave requests · ' + filtered.length, description)], ephemeral: true });
  }

  const id = interaction.options.getString('id', true).toUpperCase();
  const item = requests.find(entry => entry.id === id);
  if (!item) return interaction.reply({ content: 'I could not find leave request ' + id + '.', ephemeral: true });

  if (sub === 'review') {
    if (item.status !== 'Pending') {
      return interaction.reply({ content: 'That request is already ' + item.status.toLowerCase() + '.', ephemeral: true });
    }
    item.status = interaction.options.getString('decision', true);
    item.response = interaction.options.getString('response') || '';
    item.reviewedBy = interaction.user.id;
    item.reviewedAt = new Date().toISOString();
    await writeJson(filename, requests);
    await audit(interaction.client, 'Leave request ' + id + ' marked ' + item.status + ' by ' + interaction.user.tag + '.');
    return interaction.reply({
      embeds: [makeEmbed('Leave request updated · ' + id, '**Staff member:** <@' + item.userId + '>\n**Decision:** ' +
        item.status + (item.response ? '\n**Response:** ' + item.response : ''))],
      ephemeral: true
    });
  }

  if (sub === 'cancel') {
    if (item.userId !== interaction.user.id && !hasRole(actor, LEAD_ROLES)) {
      return interaction.reply({ content: 'You can only cancel your own leave request.', ephemeral: true });
    }
    if (item.status !== 'Pending') {
      return interaction.reply({ content: 'Only pending leave requests can be cancelled.', ephemeral: true });
    }
    item.status = 'Cancelled';
    item.cancelledAt = new Date().toISOString();
    await writeJson(filename, requests);
    await audit(interaction.client, 'Leave request ' + id + ' cancelled by ' + interaction.user.tag + '.');
    return interaction.reply({ content: 'Leave request ' + id + ' has been cancelled.', ephemeral: true });
  }

  return interaction.reply({ content: 'Unknown leave action.', ephemeral: true });
}

module.exports = { definitions, handleCommand };
