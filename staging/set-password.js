// Usage: npm run staging:password
// Saves a salted hash of the password to staging/password.json. Commit that file.
import { pbkdf2Sync, randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';

let hidden = false;
const output = new Writable({
  write(chunk, _encoding, done) {
    if (!hidden) process.stdout.write(chunk);
    done();
  },
});
const input = createInterface({ input: process.stdin, output, terminal: true });

input.question('New staging password (12+ characters): ', (password) => {
  input.close();
  console.log();
  if (password.length < 12) {
    console.error('Too short: the hash is public, so a short password can be guessed.');
    process.exit(1);
  }
  const salt = randomBytes(16);
  const iterations = 600000;
  const hash = pbkdf2Sync(password, salt, iterations, 32, 'sha256').toString('hex');
  writeFileSync(
    new URL('./password.json', import.meta.url),
    `${JSON.stringify({ salt: salt.toString('hex'), iterations, hash }, null, 2)}\n`,
  );
  console.log('Saved staging/password.json');
});
hidden = true;
