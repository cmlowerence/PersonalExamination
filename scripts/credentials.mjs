
import { randomBytes } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { hashPassword } from '../lib/auth.js';

const rl = createInterface({
    input: stdin,
    output: stdout
});

try {
    const username = (await rl.question(
        'Enter admin username: '
    )).trim();

    const password = await rl.question(
        'Enter admin password: '
    );

    if (!username || username.length > 200) {
        throw new Error('Invalid username.');
    }

    if (password.length < 12 || password.length > 512) {
        throw new Error(
            'Password must contain 12–512 characters.'
        );
    }

    const passwordHash = hashPassword(password);
    const sessionSecret = randomBytes(32).toString('hex');

    console.log('\n--- Vercel Environment Variables ---\n');

    console.log(`ADMIN_USERNAME=${username}`);
    console.log(`ADMIN_PASSWORD_HASH=${passwordHash}`);
    console.log(`SESSION_SECRET=${sessionSecret}`);

    console.log('\nKeep these values secure.');
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
} finally {
    rl.close();
}
