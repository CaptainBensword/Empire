'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');

const dataDirectory = path.resolve(process.env.DATA_DIRECTORY || './data');

async function ensureDataDirectory() {
  await fs.mkdir(dataDirectory, { recursive: true });
}

async function readJson(filename, fallback) {
  await ensureDataDirectory();
  const filePath = path.join(dataDirectory, filename);

  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw);
  } catch (error) {
    if (error.code === 'ENOENT') return fallback;
    throw new Error('Could not read ' + filename + ': ' + error.message);
  }
}

async function writeJson(filename, value) {
  await ensureDataDirectory();
  const filePath = path.join(dataDirectory, filename);
  const temporaryPath = filePath + '.tmp';

  await fs.writeFile(temporaryPath, JSON.stringify(value, null, 2) + '\n', 'utf8');
  await fs.rename(temporaryPath, filePath);
}

module.exports = { readJson, writeJson };
