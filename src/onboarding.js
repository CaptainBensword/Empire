'use strict';

const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { readJson, writeJson } = require('./storage');

const STAFF_ROLES = ['Owner', 'Co Owner', 'Admin', 'Elite Staff', 'Staff', 'Sr Moderator', 'Moderator', 'Helper', 'Developer', 'Event Team'];
const LEAD_ROLES = ['Owner', 'Co Owner', 'Admin', 'Elite Staff'];
const CHECKLIST = [
  { id: 'welcome', label: 'Read the staff welcome and handbook' },
  { id: 'roles', label: 'Understand your staff rank and permissions' },
  { id: 'conduct', label: 'Review staff conduct and escalation procedures' },
  { id: 'tools', label: 'Learn the Empire staff commands' },
  { id: 'projects', label: 'Review current Talon projects and responsibilities' },
  { id: 'introductions', label: 'Introduce yourself in the staff server' }
];

const definitions = [
  new SlashCommandBuilder()
    .setName('onboard')
    .setDescription('Manage Talon staff onboarding checklists')
    .addSubcommand(sub => sub.setName('start').setDescription('Start a checklist for a staff member')
      .addUserOption(option => option.setName('member').setDescription('New staff member').setRequired(true)))
    .addSubcommand(sub => sub.setName('view').setDescription('View an onboarding checklist')
      .addUserOption(option => option.setName('member').setDescription('Staff member; defaults to you')))
    .addSubcommand(sub => sub.setName('complete').setDescription('Mark one of your onboarding steps complete')
      .addStringOption(option => option.setName('item').setDescription('Step to complete').setRequired(true)
        .addChoices(...CHECKLIST.map(item => ({ name: item.label, value: item.id })))))
    .addSubcommand(sub => sub.setName('reset').setDescription('Reset a staff member’s onboarding checklist')
      .addUserOption(option => option.setName('member').setDescription('Staff member').setRequired(true)))
];

function makeEmbed(title, description) {
  return new EmbedBuilder().setColor(0x82B9E8).setTitle(title).setDescription(description)
    .setFooter({ text: 'EMPIRE  •  Talon onboarding' }).setTimestamp();
}

function hasRole(member, names) {
  if (!member) return false;
  if (member.id === member.guild.ownerId) return true;
  return names.some(name => {
    const role = member.guild.roles.cache.find(item => item.name.toLowerCase() === name.toLowerCase());
    return role && member.roles.cache.has(role.id);
  });
}

async function getMember(interaction, id) {
  return interaction.guild.members.fetch(id).catch(() => null);
}

async function handleCommand(interaction) {
  const sub = interaction.options.getSubcommand();
  const filename = 'onboarding-' + interaction.guild.id + '.json';
  const records = await readJson(filename, []);

  if (sub === 'start' || sub === 'reset') {
    const actor = await getMember(interaction, interaction.user.id);
    if (!hasRole(actor, LEAD_ROLES)) {
      return interaction.reply({ content: 'Only Owner, Co Owner, Admin, or Elite Staff can manage onboarding checklists.', ephemeral: true });
    }

    const target = interaction.options.getUser('member', true);
    const targetMember = await getMember(interaction, target.id);
    if (!hasRole(targetMember, STAFF_ROLES)) {
      return interaction.reply({ content: 'That member needs a Talon staff or department role before onboarding can start.', ephemeral: true });
    }

    const existingIndex = records.findIndex(item => item.userId === target.id);
    if (sub === 'start' && existingIndex !== -1 && !records[existingIndex].completedAt) {
      return interaction.reply({ content: 'That staff member already has an active onboarding checklist.', ephemeral: true });
    }

    const record = {
      userId: target.id,
      items: CHECKLIST.map(item => ({ id: item.id, label: item.label, completedAt: null })),
      startedBy: interaction.user.id,
      startedAt: new Date().toISOString(),
      completedAt: null
    };

    if (existingIndex === -1) records.push(record);
    else records[existingIndex] = record;

    await writeJson(filename, records);
    return interaction.reply({
      embeds: [makeEmbed('Onboarding started', 'A new checklist has been created for <@' + target.id + '>. They can use /onboard view and /onboard complete.')],
      ephemeral: true
    });
  }

  if (sub === 'view') {
    const target = interaction.options.getUser('member') || interaction.user;
    if (target.id !== interaction.user.id) {
      const actor = await getMember(interaction, interaction.user.id);
      if (!hasRole(actor, LEAD_ROLES)) {
        return interaction.reply({ content: 'Only Talon leads can view another staff member’s onboarding checklist.', ephemeral: true });
      }
    }

    const record = records.find(item => item.userId === target.id);
    if (!record) return interaction.reply({ content: 'No onboarding checklist was found for that member.', ephemeral: true });

    const completed = record.items.filter(item => item.completedAt).length;
    const lines = record.items.map(item => (item.completedAt ? '✅ ' : '⬜ ') + item.label);
    const status = record.completedAt ? 'Completed' : completed + ' of ' + record.items.length + ' steps complete';
    return interaction.reply({
      embeds: [makeEmbed('Onboarding · ' + target.username, '**Progress:** ' + status + '\n\n' + lines.join('\n'))],
      ephemeral: true
    });
  }

  const actor = await getMember(interaction, interaction.user.id);
  if (!hasRole(actor, STAFF_ROLES)) {
    return interaction.reply({ content: 'Onboarding checklists are available to Talon staff only.', ephemeral: true });
  }

  const record = records.find(item => item.userId === interaction.user.id);
  if (!record) return interaction.reply({ content: 'You do not have an onboarding checklist yet. Ask a Talon lead to start one.', ephemeral: true });

  const itemId = interaction.options.getString('item', true);
  const item = record.items.find(entry => entry.id === itemId);
  if (!item) return interaction.reply({ content: 'I could not find that onboarding step.', ephemeral: true });
  if (item.completedAt) return interaction.reply({ content: 'That step is already marked complete.', ephemeral: true });

  item.completedAt = new Date().toISOString();
  if (record.items.every(entry => entry.completedAt)) record.completedAt = new Date().toISOString();
  await writeJson(filename, records);

  const completed = record.items.filter(entry => entry.completedAt).length;
  return interaction.reply({
    embeds: [makeEmbed('Onboarding updated', '**' + item.label + '** marked complete.\n\nProgress: ' + completed + ' of ' + record.items.length)],
    ephemeral: true
  });
}

module.exports = { definitions, handleCommand };
