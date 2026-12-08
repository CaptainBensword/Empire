'use strict';

const crypto = require('node:crypto');
const { SlashCommandBuilder, EmbedBuilder, ChannelType, PermissionFlagsBits } = require('discord.js');
const { readJson, writeJson } = require('./storage');

const STAFF_ROLES = ['Owner', 'Co Owner', 'Admin', 'Elite Staff', 'Staff', 'Sr Moderator', 'Moderator', 'Helper', 'Developer', 'Event Team'];
const EVENT_PUBLISH_ROLES = ['Owner', 'Co Owner', 'Admin', 'Elite Staff', 'Event Team'];
const LEAD_ROLES = ['Owner', 'Co Owner', 'Admin'];

const definitions = [
  new SlashCommandBuilder()
    .setName('event')
    .setDescription('Plan and announce Talon community events')
    .addSubcommand(sub => sub.setName('create').setDescription('Publish a new event announcement')
      .addStringOption(option => option.setName('title').setDescription('Event title').setRequired(true).setMaxLength(80))
      .addStringOption(option => option.setName('starts_at').setDescription('ISO date/time with timezone, e.g. 2027-01-15T18:00:00-07:00').setRequired(true))
      .addChannelOption(option => option.setName('channel').setDescription('Channel where the event should be announced').addChannelTypes(ChannelType.GuildText).setRequired(true))
      .addStringOption(option => option.setName('details').setDescription('Event details').setMaxLength(900)))
    .addSubcommand(sub => sub.setName('list').setDescription('List upcoming Talon events'))
    .addSubcommand(sub => sub.setName('cancel').setDescription('Cancel an event')
      .addStringOption(option => option.setName('id').setDescription('Event ID').setRequired(true).setMaxLength(12)))
];

function makeEmbed(title, description, color) {
  return new EmbedBuilder().setColor(color || 0x82B9E8).setTitle(title).setDescription(description)
    .setFooter({ text: 'EMPIRE  •  Talon events' }).setTimestamp();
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

function validFutureDate(value) {
  const pattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/;
  const parsed = Date.parse(value);
  return pattern.test(value) && !Number.isNaN(parsed) && parsed > Date.now();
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
  const actor = await getActor(interaction);
  const filename = 'events-' + interaction.guild.id + '.json';
  const events = await readJson(filename, []);

  if (sub === 'list') {
    const upcoming = events.filter(item => !item.cancelled && Date.parse(item.startsAt) >= Date.now())
      .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt)).slice(0, 15);
    const description = upcoming.length
      ? upcoming.map(item => {
        const unix = Math.floor(Date.parse(item.startsAt) / 1000);
        return '**' + item.id + ' · ' + item.title + '**\n<t:' + unix + ':F> · <t:' + unix + ':R> · <#' + item.channelId + '>';
      }).join('\n\n')
      : 'No upcoming events have been recorded.';
    return interaction.reply({ embeds: [makeEmbed('Upcoming Talon events', description)], ephemeral: true });
  }

  if (!hasRole(actor, STAFF_ROLES)) {
    return interaction.reply({ content: 'Event planning is available to Talon staff only.', ephemeral: true });
  }

  if (sub === 'create') {
    if (!hasRole(actor, EVENT_PUBLISH_ROLES)) {
      return interaction.reply({ content: 'Only Talon leads, Elite Staff, or the Event Team can publish events.', ephemeral: true });
    }

    const title = interaction.options.getString('title', true).trim();
    const startsAt = interaction.options.getString('starts_at', true).trim();
    const channel = interaction.options.getChannel('channel', true);
    const details = interaction.options.getString('details') || '';

    if (!validFutureDate(startsAt)) {
      return interaction.reply({
        content: 'Provide a future ISO date/time including a timezone, e.g. 2027-01-15T18:00:00-07:00.',
        ephemeral: true
      });
    }

    const botMember = interaction.guild.members.me;
    const permissions = botMember ? channel.permissionsFor(botMember) : null;
    if (!permissions || !permissions.has(PermissionFlagsBits.SendMessages) || !permissions.has(PermissionFlagsBits.EmbedLinks)) {
      return interaction.reply({ content: 'Empire needs Send Messages and Embed Links in that channel.', ephemeral: true });
    }

    const id = 'E-' + crypto.randomBytes(3).toString('hex').toUpperCase();
    const unix = Math.floor(Date.parse(startsAt) / 1000);
    const announcement = makeEmbed('Talon event · ' + title, [
      '**When:** <t:' + unix + ':F> · <t:' + unix + ':R>',
      details,
      '**Event ID:** ' + id,
      '**Organized by:** ' + interaction.user.username
    ].filter(Boolean).join('\n\n'));

    const message = await channel.send({ embeds: [announcement], allowedMentions: { parse: [] } });
    events.push({
      id,
      title,
      startsAt: new Date(startsAt).toISOString(),
      details,
      channelId: channel.id,
      messageId: message.id,
      createdBy: interaction.user.id,
      createdAt: new Date().toISOString(),
      cancelled: false
    });
    await writeJson(filename, events);
    await audit(interaction.client, 'Event ' + id + ' published by ' + interaction.user.tag + ' in ' + interaction.guild.name + '.');

    return interaction.reply({
      embeds: [makeEmbed('Event published · ' + id, '**' + title + '** has been announced in <#' + channel.id + '>.')],
      ephemeral: true
    });
  }

  if (sub === 'cancel') {
    const id = interaction.options.getString('id', true).toUpperCase();
    const item = events.find(entry => entry.id === id);
    if (!item) return interaction.reply({ content: 'I could not find event ' + id + '.', ephemeral: true });
    if (item.createdBy !== interaction.user.id && !hasRole(actor, LEAD_ROLES) && !hasRole(actor, ['Event Team'])) {
      return interaction.reply({ content: 'Only the event organizer, Event Team, or a Talon lead can cancel this event.', ephemeral: true });
    }
    if (item.cancelled) return interaction.reply({ content: 'That event is already cancelled.', ephemeral: true });

    item.cancelled = true;
    item.cancelledAt = new Date().toISOString();
    await writeJson(filename, events);

    const channel = await interaction.client.channels.fetch(item.channelId).catch(() => null);
    if (channel && channel.isTextBased() && channel.messages && item.messageId) {
      const message = await channel.messages.fetch(item.messageId).catch(() => null);
      if (message) {
        await message.edit({
          embeds: [makeEmbed('Event cancelled · ' + item.title, 'This event has been cancelled by the Talon team. Event ID: ' + item.id, 0x8794A3)],
          allowedMentions: { parse: [] }
        }).catch(() => {});
      }
    }

    await audit(interaction.client, 'Event ' + id + ' cancelled by ' + interaction.user.tag + '.');
    return interaction.reply({ content: 'Event ' + id + ' has been cancelled.', ephemeral: true });
  }

  return interaction.reply({ content: 'Unknown event action.', ephemeral: true });
}

module.exports = { definitions, handleCommand };
