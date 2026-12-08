'use strict';

const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { readJson, writeJson } = require('./storage');

const STAFF_ROLES = ['Owner', 'Co Owner', 'Admin', 'Elite Staff', 'Staff', 'Sr Moderator', 'Moderator', 'Helper', 'Developer', 'Event Team'];
const EDIT_ROLES = ['Owner', 'Co Owner', 'Admin', 'Elite Staff'];

const definitions = [
  new SlashCommandBuilder()
    .setName('handbook')
    .setDescription('Read and maintain the Talon staff handbook')
    .addSubcommand(sub => sub.setName('list').setDescription('List handbook sections'))
    .addSubcommand(sub => sub.setName('view').setDescription('Read a handbook section')
      .addStringOption(option => option.setName('section').setDescription('Section title').setRequired(true).setMaxLength(60)))
    .addSubcommand(sub => sub.setName('set').setDescription('Create or update a handbook section')
      .addStringOption(option => option.setName('section').setDescription('Section title').setRequired(true).setMaxLength(60))
      .addStringOption(option => option.setName('content').setDescription('Section content').setRequired(true).setMaxLength(1800)))
    .addSubcommand(sub => sub.setName('remove').setDescription('Remove a handbook section')
      .addStringOption(option => option.setName('section').setDescription('Section title').setRequired(true).setMaxLength(60)))
];

function makeEmbed(title, description) {
  return new EmbedBuilder().setColor(0x82B9E8).setTitle(title).setDescription(description)
    .setFooter({ text: 'EMPIRE  •  Talon staff handbook' }).setTimestamp();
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
  const actor = await getActor(interaction);
  if (!hasRole(actor, STAFF_ROLES)) {
    return interaction.reply({ content: 'The staff handbook is available to Talon staff only.', ephemeral: true });
  }

  const sub = interaction.options.getSubcommand();
  const filename = 'handbook-' + interaction.guild.id + '.json';
  const sections = await readJson(filename, []);

  if (sub === 'list') {
    const description = sections.length
      ? sections.map(section => '• **' + section.title + '**').join('\n')
      : 'The handbook is empty. An Elite Staff member or Talon lead can add the first section.';
    return interaction.reply({ embeds: [makeEmbed('Staff handbook', description)], ephemeral: true });
  }

  const title = interaction.options.getString('section', true).trim();
  const key = title.toLowerCase();
  const index = sections.findIndex(section => section.title.toLowerCase() === key);

  if (sub === 'view') {
    if (index === -1) return interaction.reply({ content: 'I could not find a handbook section named "' + title + '".', ephemeral: true });
    return interaction.reply({ embeds: [makeEmbed(sections[index].title, sections[index].content)], ephemeral: true });
  }

  if (!hasRole(actor, EDIT_ROLES)) {
    return interaction.reply({ content: 'Only Owner, Co Owner, Admin, or Elite Staff can edit handbook sections.', ephemeral: true });
  }

  if (sub === 'set') {
    const content = interaction.options.getString('content', true).trim();
    const section = {
      title,
      content,
      updatedBy: interaction.user.id,
      updatedAt: new Date().toISOString()
    };
    if (index === -1) sections.push(section);
    else sections[index] = section;
    await writeJson(filename, sections);
    await audit(interaction.client, 'Handbook section "' + title + '" updated by ' + interaction.user.tag + '.');
    return interaction.reply({ content: 'Handbook section **' + title + '** has been saved.', ephemeral: true });
  }

  if (sub === 'remove') {
    if (index === -1) return interaction.reply({ content: 'I could not find a handbook section named "' + title + '".', ephemeral: true });
    sections.splice(index, 1);
    await writeJson(filename, sections);
    await audit(interaction.client, 'Handbook section "' + title + '" removed by ' + interaction.user.tag + '.');
    return interaction.reply({ content: 'Handbook section **' + title + '** has been removed.', ephemeral: true });
  }

  return interaction.reply({ content: 'Unknown handbook action.', ephemeral: true });
}

module.exports = { definitions, handleCommand };
