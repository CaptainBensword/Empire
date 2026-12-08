'use strict';

require('dotenv').config();

const { Client, GatewayIntentBits, Events } = require('discord.js');
const { handleCommand } = require('./commands');
const { syncStaffRankFromMain } = require('./operations');

if (!process.env.DISCORD_TOKEN) {
  console.error('Missing DISCORD_TOKEN. Add it to your hosting environment or local .env file.');
  process.exit(1);
}

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers]
});

client.once(Events.ClientReady, readyClient => {
  console.log('Empire is online as ' + readyClient.user.tag);
  console.log('Connected to ' + readyClient.guilds.cache.size + ' server(s).');
});

client.on(Events.GuildMemberUpdate, async (oldMember, newMember) => {
  try {
    await syncStaffRankFromMain(client, oldMember, newMember);
  } catch (error) {
    console.error('Automatic rank sync failed:', error);
  }
});

client.on(Events.InteractionCreate, async interaction => {
  if (!interaction.isChatInputCommand()) return;

  try {
    await handleCommand(interaction, client);
  } catch (error) {
    console.error('Command /' + interaction.commandName + ' failed:', error);

    const response = {
      content: 'Empire ran into a problem while handling that command. The error has been logged.',
      ephemeral: true
    };

    if (interaction.replied || interaction.deferred) {
      await interaction.followUp(response).catch(() => {});
    } else {
      await interaction.reply(response).catch(() => {});
    }
  }
});

client.on(Events.Error, error => {
  console.error('Discord client error:', error);
});

process.on('SIGINT', () => {
  console.log('Shutting down Empire...');
  client.destroy();
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('Shutting down Empire...');
  client.destroy();
  process.exit(0);
});

client.login(process.env.DISCORD_TOKEN).catch(error => {
  console.error('Empire could not log in. Check the bot token and network connection.');
  console.error(error.message);
  process.exit(1);
});
