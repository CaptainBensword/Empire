'use strict';

const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const { readJson, writeJson } = require('./storage');

const LEAD_ROLES = ['Owner', 'Co Owner', 'Admin'];

const definitions = [
  new SlashCommandBuilder()
    .setName('broadcast')
    .setDescription('Publish official announcements to both Talon servers')
    .addSubcommand(sub => sub.setName('configure').setDescription('Set the announcement channel in each server')
      .addStringOption(option => option.setName('main_channel_id').setDescription('Announcement channel ID in Main Talon').setRequired(true))
      .addStringOption(option => option.setName('staff_channel_id').setDescription('Announcement channel ID in Talon Staff').setRequired(true)))
    .addSubcommand(sub => sub.setName('send').setDescription('Publish an announcement to both servers')
      .addStringOption(option => option.setName('title').setDescription('Announcement title').setRequired(true).setMaxLength(100))
      .addStringOption(option => option.setName('message').setDescription('Announcement message').setRequired(true).setMaxLength(1800)))
];

function makeEmbed(title, message, author) {
  return new EmbedBuilder().setColor(0x82B9E8).setTitle(title).setDescription(message)
    .addFields({ name: 'Posted by', value: author })
    .setFooter({ text: 'EMPIRE  •  Official Talon announcement' })
    .setTimestamp();
}

function isLead(member) {
  if (!member) return false;
  if (member.id === member.guild.ownerId) return true;
  return LEAD_ROLES.some(name => {
    const role = member.guild.roles.cache.find(item => item.name.toLowerCase() === name.toLowerCase());
    return role && member.roles.cache.has(role.id);
  });
}

async function getActor(interaction) {
  return interaction.guild.members.fetch(interaction.user.id).catch(() => null);
}

async function handleCommand(interaction, client) {
  const sub = interaction.options.getSubcommand();
  const settings = await readJson('settings.json', {});

  if (sub === 'configure') {
    if (interaction.guild.ownerId !== interaction.user.id) {
      return interaction.reply({ content: 'Only a server owner can configure the cross-server announcement channels.', ephemeral: true });
    }
    if (!settings.mainGuildId || !settings.staffGuildId) {
      return interaction.reply({ content: 'Connect Main Talon and Talon Staff first with /rank configure.', ephemeral: true });
    }
    if (![settings.mainGuildId, settings.staffGuildId].includes(interaction.guild.id)) {
      return interaction.reply({ content: 'Run this setup from the owner account of either connected Talon server.', ephemeral: true });
    }

    const mainChannelId = interaction.options.getString('main_channel_id', true).trim();
    const staffChannelId = interaction.options.getString('staff_channel_id', true).trim();
    const mainChannel = await client.channels.fetch(mainChannelId).catch(() => null);
    const staffChannel = await client.channels.fetch(staffChannelId).catch(() => null);

    if (!mainChannel || !mainChannel.isTextBased() || typeof mainChannel.send !== 'function' || mainChannel.guildId !== settings.mainGuildId) {
      return interaction.reply({ content: 'The Main Talon channel ID is invalid or belongs to the wrong server.', ephemeral: true });
    }
    if (!staffChannel || !staffChannel.isTextBased() || typeof staffChannel.send !== 'function' || staffChannel.guildId !== settings.staffGuildId) {
      return interaction.reply({ content: 'The Talon Staff channel ID is invalid or belongs to the wrong server.', ephemeral: true });
    }

    await writeJson('settings.json', {
      ...settings,
      mainAnnouncementChannelId: mainChannelId,
      staffAnnouncementChannelId: staffChannelId
    });
    return interaction.reply({
      embeds: [makeEmbed('Broadcast channels saved', 'Main Talon: <#' + mainChannelId + '>\nTalon Staff: <#' + staffChannelId + '>', interaction.user.username)],
      ephemeral: true
    });
  }

  const actor = await getActor(interaction);
  if (!isLead(actor)) {
    return interaction.reply({ content: 'Only Owner, Co Owner, or Admin can send official cross-server announcements.', ephemeral: true });
  }
  if (!settings.mainAnnouncementChannelId || !settings.staffAnnouncementChannelId) {
    return interaction.reply({ content: 'Broadcast channels are not configured yet. A server owner must run /broadcast configure.', ephemeral: true });
  }

  const mainChannel = await client.channels.fetch(settings.mainAnnouncementChannelId).catch(() => null);
  const staffChannel = await client.channels.fetch(settings.staffAnnouncementChannelId).catch(() => null);
  const channels = [mainChannel, staffChannel];
  if (channels.some(channel => !channel || !channel.isTextBased() || typeof channel.send !== 'function')) {
    return interaction.reply({ content: 'One of the configured announcement channels is unavailable. Run /broadcast configure again.', ephemeral: true });
  }

  const title = interaction.options.getString('title', true).trim();
  const message = interaction.options.getString('message', true).trim();
  const announcement = makeEmbed(title, message, interaction.user.username);

  const permissionErrors = [];
  for (const channel of channels) {
    const guild = await client.guilds.fetch(channel.guildId).catch(() => null);
    const botMember = guild ? guild.members.me : null;
    const permissions = botMember ? channel.permissionsFor(botMember) : null;
    if (!permissions || !permissions.has(PermissionFlagsBits.SendMessages) || !permissions.has(PermissionFlagsBits.EmbedLinks)) {
      permissionErrors.push(channel.name || channel.id);
    }
  }

  if (permissionErrors.length) {
    return interaction.reply({
      content: 'Empire needs Send Messages and Embed Links in: ' + permissionErrors.join(', ') + '. No announcement was sent.',
      ephemeral: true
    });
  }

  const posted = [];
  for (const channel of channels) {
    try {
      await channel.send({ embeds: [announcement], allowedMentions: { parse: [] } });
      posted.push(channel.name || channel.id);
    } catch (error) {
      const partial = posted.length ? ' It was already posted to: ' + posted.join(', ') + '.' : ' Nothing was posted.';
      return interaction.reply({
        content: 'Empire could not post to ' + (channel.name || channel.id) + '. Check its permissions.' + partial,
        ephemeral: true
      });
    }
  }

  const auditId = process.env.AUDIT_LOG_CHANNEL_ID;
  if (auditId) {
    const auditChannel = await client.channels.fetch(auditId).catch(() => null);
    if (auditChannel && auditChannel.isTextBased() && auditChannel.send) {
      await auditChannel.send({
        content: 'Cross-server announcement "' + title + '" posted by ' + interaction.user.tag + '.',
        allowedMentions: { parse: [] }
      }).catch(() => {});
    }
  }

  return interaction.reply({
    embeds: [makeEmbed('Announcement published', 'Your announcement was posted in both Main Talon and Talon Staff.', interaction.user.username)],
    ephemeral: true
  });
}

module.exports = { definitions, handleCommand };
