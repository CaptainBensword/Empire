'use strict';

const crypto = require('node:crypto');
const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { readJson, writeJson } = require('./storage');

const STAFF_ROLES = ['Owner', 'Co Owner', 'Admin', 'Elite Staff', 'Staff', 'Sr Moderator', 'Moderator', 'Helper', 'Developer', 'Event Team'];
const SUGGESTION_STATUSES = [
  { name: 'Pending', value: 'Pending' },
  { name: 'Considering', value: 'Considering' },
  { name: 'Accepted', value: 'Accepted' },
  { name: 'Declined', value: 'Declined' },
  { name: 'Implemented', value: 'Implemented' }
];

const definitions = [
  new SlashCommandBuilder()
    .setName('suggest')
    .setDescription('Submit and review Talon community suggestions')
    .addSubcommand(sub => sub.setName('submit').setDescription('Send an idea to the Talon team')
      .addStringOption(option => option.setName('idea').setDescription('What would you like to suggest?').setRequired(true).setMaxLength(1200)))
    .addSubcommand(sub => sub.setName('list').setDescription('View community suggestions')
      .addStringOption(option => option.setName('status').setDescription('Filter suggestions by status').addChoices(...SUGGESTION_STATUSES)))
    .addSubcommand(sub => sub.setName('view').setDescription('View a suggestion')
      .addStringOption(option => option.setName('id').setDescription('Suggestion ID').setRequired(true).setMaxLength(12)))
    .addSubcommand(sub => sub.setName('review').setDescription('Update a suggestion decision')
      .addStringOption(option => option.setName('id').setDescription('Suggestion ID').setRequired(true).setMaxLength(12))
      .addStringOption(option => option.setName('status').setDescription('New status').setRequired(true).addChoices(...SUGGESTION_STATUSES))
      .addStringOption(option => option.setName('response').setDescription('Optional staff response').setMaxLength(600)))
];

function makeEmbed(title, description) {
  return new EmbedBuilder().setColor(0x82B9E8).setTitle(title).setDescription(description)
    .setFooter({ text: 'EMPIRE  •  Talon suggestions' }).setTimestamp();
}

function isStaff(member) {
  if (!member) return false;
  if (member.id === member.guild.ownerId) return true;
  return STAFF_ROLES.some(name => {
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
  const filename = 'suggestions-' + interaction.guild.id + '.json';
  const suggestions = await readJson(filename, []);

  if (sub === 'submit') {
    const idea = interaction.options.getString('idea', true).trim();
    const pendingFromUser = suggestions.filter(item => item.submittedBy === interaction.user.id && item.status === 'Pending').length;
    if (pendingFromUser >= 3) {
      return interaction.reply({ content: 'You already have three pending suggestions. Wait for the team to review one before submitting another.', ephemeral: true });
    }
    const id = 'S-' + crypto.randomBytes(3).toString('hex').toUpperCase();
    suggestions.push({
      id,
      idea,
      status: 'Pending',
      submittedBy: interaction.user.id,
      createdAt: new Date().toISOString(),
      reviewedBy: null,
      response: null
    });
    await writeJson(filename, suggestions);
    await audit(interaction.client, 'Suggestion ' + id + ' submitted in ' + interaction.guild.name + '.');
    return interaction.reply({
      embeds: [makeEmbed('Suggestion received · ' + id, 'Your idea has been sent to the Talon team. Its current status is **Pending**.')],
      ephemeral: true
    });
  }

  const actor = await getActor(interaction);
  if (!isStaff(actor)) {
    return interaction.reply({ content: 'Only Talon staff can view or review the suggestion queue.', ephemeral: true });
  }

  if (sub === 'list') {
    const status = interaction.options.getString('status');
    const filtered = suggestions.filter(item => !status || item.status === status).slice(-12).reverse();
    const description = filtered.length
      ? filtered.map(item => '**' + item.id + ' · ' + item.status + '**\n' + item.idea.slice(0, 140) +
        '\nSubmitted by <@' + item.submittedBy + '>').join('\n\n')
      : 'No suggestions match that filter.';
    return interaction.reply({ embeds: [makeEmbed('Community suggestions · ' + filtered.length, description)], ephemeral: true });
  }

  const id = interaction.options.getString('id', true).toUpperCase();
  const item = suggestions.find(entry => entry.id === id);
  if (!item) return interaction.reply({ content: 'I could not find suggestion ' + id + '.', ephemeral: true });

  if (sub === 'view') {
    return interaction.reply({
      embeds: [makeEmbed('Suggestion · ' + item.id, [
        item.idea,
        '**Status:** ' + item.status,
        '**Submitted by:** <@' + item.submittedBy + '>',
        item.response ? '**Staff response:** ' + item.response : ''
      ].filter(Boolean).join('\n\n'))],
      ephemeral: true
    });
  }

  if (sub === 'review') {
    const status = interaction.options.getString('status', true);
    const response = interaction.options.getString('response') || '';
    item.status = status;
    item.response = response;
    item.reviewedBy = interaction.user.id;
    item.reviewedAt = new Date().toISOString();
    await writeJson(filename, suggestions);
    await audit(interaction.client, 'Suggestion ' + id + ' marked ' + status + ' by ' + interaction.user.tag + '.');
    return interaction.reply({
      embeds: [makeEmbed('Suggestion updated · ' + id, '**Status:** ' + status + (response ? '\n\n' + response : ''))],
      ephemeral: true
    });
  }

  return interaction.reply({ content: 'Unknown suggestion action.', ephemeral: true });
}

module.exports = { definitions, handleCommand };
