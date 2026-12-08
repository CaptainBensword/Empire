'use strict';

const crypto = require('node:crypto');
const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { readJson, writeJson } = require('./storage');

const REVIEW_ROLES = ['Owner', 'Co Owner', 'Admin', 'Elite Staff', 'Staff', 'Sr Moderator', 'Moderator'];
const DEPARTMENTS = [
  { name: 'Moderation', value: 'Moderation' },
  { name: 'Development', value: 'Development' },
  { name: 'Events', value: 'Events' },
  { name: 'Creative', value: 'Creative' },
  { name: 'Community', value: 'Community' }
];
const APPLICATION_STATUSES = [
  { name: 'Pending', value: 'Pending' },
  { name: 'Reviewing', value: 'Reviewing' },
  { name: 'Accepted', value: 'Accepted' },
  { name: 'Declined', value: 'Declined' }
];

const definitions = [
  new SlashCommandBuilder()
    .setName('apply')
    .setDescription('Apply to help with Talon')
    .addSubcommand(sub => sub.setName('submit').setDescription('Submit a staff application')
      .addStringOption(option => option.setName('department').setDescription('Where would you like to help?').setRequired(true).addChoices(...DEPARTMENTS))
      .addStringOption(option => option.setName('motivation').setDescription('Why would you like to join the team?').setRequired(true).setMaxLength(1200))
      .addStringOption(option => option.setName('experience').setDescription('Relevant experience or skills (optional)').setMaxLength(600)))
    .addSubcommand(sub => sub.setName('status').setDescription('Check your latest application')),

  new SlashCommandBuilder()
    .setName('application')
    .setDescription('Review Talon staff applications')
    .addSubcommand(sub => sub.setName('list').setDescription('List applications')
      .addStringOption(option => option.setName('status').setDescription('Filter by status').addChoices(...APPLICATION_STATUSES)))
    .addSubcommand(sub => sub.setName('view').setDescription('View an application')
      .addStringOption(option => option.setName('id').setDescription('Application ID').setRequired(true).setMaxLength(12)))
    .addSubcommand(sub => sub.setName('review').setDescription('Update an application decision')
      .addStringOption(option => option.setName('id').setDescription('Application ID').setRequired(true).setMaxLength(12))
      .addStringOption(option => option.setName('status').setDescription('New status').setRequired(true).addChoices(...APPLICATION_STATUSES))
      .addStringOption(option => option.setName('note').setDescription('Optional response shown to the applicant').setMaxLength(600)))
];

function makeEmbed(title, description) {
  return new EmbedBuilder().setColor(0x82B9E8).setTitle(title).setDescription(description)
    .setFooter({ text: 'EMPIRE  •  Talon applications' }).setTimestamp();
}

function isReviewer(member) {
  if (!member) return false;
  if (member.id === member.guild.ownerId) return true;
  return REVIEW_ROLES.some(name => {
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

async function handleApply(interaction) {
  const filename = 'applications-' + interaction.guild.id + '.json';
  const applications = await readJson(filename, []);
  const sub = interaction.options.getSubcommand();

  if (sub === 'submit') {
    const pending = applications.find(item =>
      item.userId === interaction.user.id && ['Pending', 'Reviewing'].includes(item.status)
    );
    if (pending) {
      return interaction.reply({
        content: 'You already have an application awaiting review: ' + pending.id + '.',
        ephemeral: true
      });
    }

    const id = 'A-' + crypto.randomBytes(3).toString('hex').toUpperCase();
    const item = {
      id,
      userId: interaction.user.id,
      department: interaction.options.getString('department', true),
      motivation: interaction.options.getString('motivation', true).trim(),
      experience: interaction.options.getString('experience') || '',
      status: 'Pending',
      submittedAt: new Date().toISOString(),
      reviewedBy: null,
      reviewNote: null
    };
    applications.push(item);
    await writeJson(filename, applications);
    await audit(interaction.client, 'Staff application ' + id + ' submitted for ' + item.department + '.');
    return interaction.reply({
      embeds: [makeEmbed('Application received · ' + id, 'Your application for **' + item.department +
        '** has been sent to the Talon team. You can check its status with /apply status.')],
      ephemeral: true
    });
  }

  const own = applications.filter(item => item.userId === interaction.user.id)
    .sort((a, b) => Date.parse(b.submittedAt) - Date.parse(a.submittedAt))[0];
  if (!own) return interaction.reply({ content: 'You do not have an application in this server yet.', ephemeral: true });
  return interaction.reply({
    embeds: [makeEmbed('Your application · ' + own.id, '**Department:** ' + own.department +
      '\n**Status:** ' + own.status + (own.reviewNote ? '\n**Team response:** ' + own.reviewNote : ''))],
    ephemeral: true
  });
}

async function handleApplication(interaction) {
  const actor = await getActor(interaction);
  if (!isReviewer(actor)) {
    return interaction.reply({ content: 'The application queue is available to Talon staff only.', ephemeral: true });
  }

  const sub = interaction.options.getSubcommand();
  const filename = 'applications-' + interaction.guild.id + '.json';
  const applications = await readJson(filename, []);

  if (sub === 'list') {
    const status = interaction.options.getString('status');
    const filtered = applications.filter(item => !status || item.status === status).slice(-15).reverse();
    const description = filtered.length
      ? filtered.map(item => '**' + item.id + ' · ' + item.department + ' · ' + item.status + '**\n<@' + item.userId + '>').join('\n\n')
      : 'No applications match that filter.';
    return interaction.reply({ embeds: [makeEmbed('Talon applications · ' + filtered.length, description)], ephemeral: true });
  }

  const id = interaction.options.getString('id', true).toUpperCase();
  const item = applications.find(entry => entry.id === id);
  if (!item) return interaction.reply({ content: 'I could not find application ' + id + '.', ephemeral: true });

  if (sub === 'view') {
    return interaction.reply({
      embeds: [makeEmbed('Application · ' + item.id, [
        '**Applicant:** <@' + item.userId + '>',
        '**Department:** ' + item.department,
        '**Status:** ' + item.status,
        '',
        '**Why they applied**',
        item.motivation,
        item.experience ? '\n**Experience and skills**\n' + item.experience : '',
        item.reviewNote ? '\n**Review note**\n' + item.reviewNote : ''
      ].filter(Boolean).join('\n'))],
      ephemeral: true
    });
  }

  if (sub === 'review') {
    const status = interaction.options.getString('status', true);
    const note = interaction.options.getString('note') || '';
    item.status = status;
    item.reviewedBy = interaction.user.id;
    item.reviewedAt = new Date().toISOString();
    item.reviewNote = note;
    await writeJson(filename, applications);
    await audit(interaction.client, 'Application ' + id + ' marked ' + status + ' by ' + interaction.user.tag + '.');
    return interaction.reply({
      embeds: [makeEmbed('Application updated · ' + id, '**Status:** ' + status + (note ? '\n\n' + note : ''))],
      ephemeral: true
    });
  }

  return interaction.reply({ content: 'Unknown application action.', ephemeral: true });
}

async function handleCommand(interaction) {
  if (interaction.commandName === 'apply') return handleApply(interaction);
  if (interaction.commandName === 'application') return handleApplication(interaction);
  return null;
}

module.exports = { definitions, handleCommand };
