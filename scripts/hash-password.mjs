#!/usr/bin/env node
import crypto from "node:crypto";
import readline from "node:readline";

const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1, keylen: 64 };

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto
    .scryptSync(password, salt, SCRYPT_PARAMS.keylen, {
      N: SCRYPT_PARAMS.N,
      r: SCRYPT_PARAMS.r,
      p: SCRYPT_PARAMS.p,
    })
    .toString("hex");
  return `${salt}:${hash}`;
}

function generateSecret() {
  return crypto.randomBytes(32).toString("hex");
}

function printEnv(password) {
  if (!password || password.length < 8) {
    console.error("Error: Password must be at least 8 characters.");
    process.exit(1);
  }
  const passwordHash = hashPassword(password);
  const sessionSecret = generateSecret();
  console.log("\nAdd these to .env.local (local dev) and Vercel Environment Variables:\n");
  console.log(`APP_PASSWORD_HASH="${passwordHash}"`);
  console.log(`SESSION_SECRET="${sessionSecret}"\n`);
}

const argPassword = process.argv[2];
if (argPassword) {
  printEnv(argPassword);
} else {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  rl.question("Enter password to hash (min 8 chars): ", (answer) => {
    rl.close();
    printEnv(answer);
  });
}
