// The Geotorget login for the download tools. The username is kept in
// ~/.config/mittpunkten/geotorget-user, outside the project, once it has worked.
// The password is asked for every time and never written down.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import readline from 'node:readline';

const FILE = path.join(process.env.XDG_CONFIG_HOME || path.join(homedir(), '.config'), 'mittpunkten', 'geotorget-user');
const stored = () => { try { return readFileSync(FILE, 'utf8').trim(); } catch { return ''; } };

function ask(question, hidden) {
  return new Promise((ok) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) rl._writeToOutput = (text) => { if (text.includes(question)) process.stdout.write(question); };      // do not echo the password
    rl.question(question, (answer) => { rl.close(); if (hidden) process.stdout.write('\n'); ok(answer); });
  });
}

// Asks, and tries the login on the first bytes of a photo file. Returns "username:password", or ends the program if it is refused.
export async function logIn(href) {
  const kept = stored(), user = process.env.KP_LM_USER || kept || (await ask('Geotorget username: ')).trim();
  if (user === kept) console.log(`Geotorget username: ${user} (stored)`);
  const login = `${user}:${process.env.KP_LM_PASS || await ask('Password: ', true)}`;
  const { status } = await fetch(href, { headers: { Authorization: `Basic ${Buffer.from(login).toString('base64')}`, Range: 'bytes=0-15' } });
  if (status === 401 || status === 403) {
    console.error(`The login was refused (${status}). Is the password right, and the access to the products in Geotorget active?${user === kept ? `\nTo use another username, delete ${FILE}` : ''}`);
    process.exit(1);
  }
  if (user !== kept && !process.env.KP_LM_USER) { mkdirSync(path.dirname(FILE), { recursive: true }); writeFileSync(FILE, `${user}\n`, { mode: 0o600 }); }
  return login;
}
