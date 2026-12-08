'use strict';

const crypto = require('node:crypto');
const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { readJson, writeJson } = require('./storage');

const STAFF_ROLES = ['Owner', 'Co Owner', 'Admin', 'Elite Staff', 'Staff', 'Sr Moderator', 'Moderator', 'Helper', 'Developer', 'Event Team'];

const CATEGORIES = [
  { name: 'Helping members', value: 'Helping members' },
  { name: 'Teamwork', value: 'Teamwork' },
  { name: 'Development', value: 'Development' },
  { name: 'Events', value: 'Events' },
  { name: 'Creative work', value: 'Creative work' },
  { name: 'Going above and beyond', value: 'Going above and beyond' }
];

const definitions = [
  new SlashCommandBuilder()
    .setName('kudos')
    .setDescription('Recognize a Talon staff contribution')
    .addSubcommand(sub => sub.setName('give').setDescription('Give a teammate a shout-out')
      .addUserOption(option => option.setName('member').setDescription('Staff member to recognize').setRequired(true))
      .addStringOption(option => option.setName('category').setDescription('What are you recognizing?').setRequired(true).addChoices(...CATEGORIES))
      .addStringOption(option => option.setName('message').setDescription('What did they do?').setRequired(true).setMaxLength(300)))
    .addSubcommand(sub => sub.setName('recent').setDescription('See recent staff recognition'))
    .addSubcommand(sub => sub.setName('member').setDescription('See recognition for a staff member')
      .addUserOption(option => option.setName('user').setDescription('Staff member').setRequired(true)))
];

function makeEmbed(title, description) {
  return new EmbedBuilder().setColor(0x82B9E8).setTitle(title).setDescription(description)
    .setFooter({ text: 'EMPIRE  •  Talon recognition' }).setTimestamp();
}

function hasStaffRole(member) {
  if (!member) return false;
  if (member.id === member.guild.ownerId) return true;
  return STAFF_ROLES.some(name => {
    const role = member.guild.roles.cache.find(item => item.name.toLowerCase() === name.toLowerCase());
    return role && member.roles.cache.has(role.id);
  });
}

async function getMember(interaction, userId) {
  return interaction.guild.members.fetch(userId).catch(() => null);
}

async function handleCommand(interaction) {
  const actor = await getMember(interaction, interaction.user.id);
  if (!hasStaffRole(actor)) {
    return interaction.reply({ content: 'Staff recognition is available to Talon staff only.', ephemeral: true });
  }

  const sub = interaction.options.getSubcommand();
  const filename = 'kudos-' + interaction.guild.id + '.json';
  const entries = await readJson(filename, []);

  if (sub === 'give') {
    const recipient = interaction.options.getUser('member', true);
    const recipientMember = await getMember(interaction, recipient.id);
    if (!hasStaffRole(recipientMember)) {
      return interaction.reply({ content: 'Kudos can only be given to someone with a Talon staff or department role.', ephemeral: true });
    }
    if (recipient.id === interaction.user.id) {
      return interaction.reply({ content: 'You cannot give kudos to yourself. Recognize a teammate instead.', ephemeral: true });
    }

    const today = new Date().toISOString().slice(0, 10);
    const alreadyGiven = entries.some(entry =>
      entry.from === interaction.user.id && entry.to === recipient.id && entry.date === today
    );
    if (alreadyGiven) {
      return interaction.reply({ content: 'You have already recognized this teammate today. You can recognize them again another day.', ephemeral: true });
    }

    const id = 'K-' + crypto.randomBytes(3).toString('hex').toUpperCase();
    const entry = {
      id,
      from: interaction.user.id,
      to: recipient.id,
      category: interaction.options.getString('category', true),
      message: interaction.options.getString('message', true).trim(),
      date: today,
      createdAt: new Date().toISOString()
    };
    entries.push(entry);
    await writeJson(filename, entries);

    return interaction.reply({
      embeds: [makeEmbed('Kudos sent · ' + id, '<@' + recipient.id + '> was recognized for **' + entry.category + '**.\n\n' + entry.message)],
      ephemeral: true
    });
  }

  if (sub === 'recent') {
    const recent = entries.slice(-10).reverse();
    const description = recent.length
      ? recent.map(entry => '**' + entry.category + '** · <@' + entry.to + '>\n' + entry.message + '\nFrom <@' + entry.from + '> · ' + entry.date).join('\n\n')
      : 'No staff recognition has been recorded yet.';
    return interaction.reply({ embeds: [makeEmbed('Recent staff recognition', description)], ephemeral: true });
  }

  const user = interaction.options.getUser('user', true);
  const history = entries.filter(entry => entry.to === user.id).slice(-10).reverse();
  const description = history.length
    ? history.map(entry => '**' + entry.category + '** · ' + entry.date + '\n' + entry.message + '\nFrom <@' + entry.from + '>').join('\n\n')
    : 'No recognition has been recorded for this staff member yet.';
  return interaction.reply({ embeds: [makeEmbed('Staff recognition · ' + user.username, description)], ephemeral: true });
}

module.exports = { definitions, handleCommand };
