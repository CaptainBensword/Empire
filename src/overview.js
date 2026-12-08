'use strict';

const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { readJson } = require('./storage');

const STAFF_ROLES = ['Owner', 'Co Owner', 'Admin', 'Elite Staff', 'Staff', 'Sr Moderator', 'Moderator', 'Helper', 'Developer', 'Event Team'];

const definitions = [
  new SlashCommandBuilder()
    .setName('overview')
    .setDescription('View the Talon staff operations dashboard')
];

function hasStaffRole(member) {
  if (!member) return false;
  if (member.id === member.guild.ownerId) return true;
  return STAFF_ROLES.some(name => {
    const role = member.guild.roles.cache.find(item => item.name.toLowerCase() === name.toLowerCase());
    return role && member.roles.cache.has(role.id);
  });
}

async function getMember(interaction) {
  return interaction.guild.members.fetch(interaction.user.id).catch(() => null);
}

async function handleCommand(interaction, client) {
  const actor = await getMember(interaction);
  if (!hasStaffRole(actor)) {
    return interaction.reply({ content: 'The Empire overview is available to Talon staff only.', ephemeral: true });
  }

  await interaction.deferReply({ ephemeral: true });

  const guildId = interaction.guild.id;
  const [
    tasks,
    cases,
    applications,
    suggestions,
    leaveRequests,
    events,
    meetings,
    projects,
    onboarding
  ] = await Promise.all([
    readJson('tasks-' + guildId + '.json', []),
    readJson('cases-' + guildId + '.json', []),
    readJson('applications-' + guildId + '.json', []),
    readJson('suggestions-' + guildId + '.json', []),
    readJson('leave-' + guildId + '.json', []),
    readJson('events-' + guildId + '.json', []),
    readJson('meetings-' + guildId + '.json', []),
    readJson('projects-' + guildId + '.json', []),
    readJson('onboarding-' + guildId + '.json', [])
  ]);

  const now = Date.now();
  const openTasks = tasks.filter(item => ['Open', 'In Progress', 'Blocked'].includes(item.status)).length;
  const openCases = cases.filter(item => ['Open', 'Under Review'].includes(item.status)).length;
  const pendingApplications = applications.filter(item => ['Pending', 'Reviewing'].includes(item.status)).length;
  const pendingSuggestions = suggestions.filter(item => ['Pending', 'Considering'].includes(item.status)).length;
  const pendingLeave = leaveRequests.filter(item => item.status === 'Pending').length;
  const upcomingEvents = events.filter(item => !item.cancelled && Date.parse(item.startsAt) >= now).length;
  const upcomingMeetings = meetings.filter(item => !item.cancelled && Date.parse(item.startsAt) >= now).length;
  const incompleteOnboarding = onboarding.filter(item => !item.completedAt).length;

  const settings = await readJson('settings.json', {});
  let connectionLabel = 'Not configured';
  if (settings.mainGuildId && settings.staffGuildId) {
    const partnerId = guildId === settings.mainGuildId ? settings.staffGuildId :
      guildId === settings.staffGuildId ? settings.mainGuildId : null;
    if (partnerId) {
      const partner = await client.guilds.fetch(partnerId).catch(() => null);
      connectionLabel = partner ? 'Connected to ' + partner.name : 'Partner server unavailable';
    }
  }

  const embed = new EmbedBuilder()
    .setColor(0x82B9E8)
    .setTitle('Empire command center')
    .setDescription('**Server:** ' + interaction.guild.name + '\n**Connection:** ' + connectionLabel)
    .addFields(
      { name: 'Work', value: '**' + openTasks + '** open tasks\n**' + projects.length + '** tracked projects', inline: true },
      { name: 'Moderation', value: '**' + openCases + '** active cases', inline: true },
      { name: 'Staff', value: '**' + pendingApplications + '** applications\n**' + pendingLeave + '** leave requests\n**' + incompleteOnboarding + '** onboarding checklists', inline: true },
      { name: 'Community', value: '**' + pendingSuggestions + '** suggestions awaiting decision', inline: true },
      { name: 'Schedule', value: '**' + upcomingEvents + '** upcoming events\n**' + upcomingMeetings + '** upcoming meetings', inline: true }
    )
    .setFooter({ text: 'EMPIRE  •  Build Your Empire' })
    .setTimestamp();

  return interaction.editReply({ embeds: [embed] });
}

module.exports = { definitions, handleCommand };
