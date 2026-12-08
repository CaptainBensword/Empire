'use strict';

require('dotenv').config();

const { REST, Routes } = require('discord.js');
const { definitions } = require('./commands');

const token = process.env.DISCORD_TOKEN;
const clientId = process.env.CLIENT_ID;
const rawGuildIds = process.env.GUILD_IDS || process.env.GUILD_ID || '';
const guildIds = [...new Set(rawGuildIds.split(',').map(value => value.trim()).filter(Boolean))];

if (!token || !clientId) {
  console.error('Set DISCORD_TOKEN and CLIENT_ID before deploying commands.');
  process.exit(1);
}

const rest = new REST({ version: '10' }).setToken(token);
const body = definitions.map(command => command.toJSON());

async function main() {
  if (guildIds.length > 0) {
    for (const guildId of guildIds) {
      await rest.put(Routes.applicationGuildCommands(clientId, guildId), { body });
      console.log('Registered ' + body.length + ' Empire commands in server ' + guildId + '.');
    }
    return;
  }

  await rest.put(Routes.applicationCommands(clientId), { body });
  console.log('Registered ' + body.length + ' global Empire commands.');
}

main().catch(error => {
  console.error('Could not register Empire commands:', error);
  process.exit(1);
});
