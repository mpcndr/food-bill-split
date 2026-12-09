/**
 * Reads server/.env (Node 22 built-in, no package). Import this first: other modules read process.env when they load.
 * A missing file is fine: everything has a default, and sign-in providers without keys are simply hidden.
 */
try {
  process.loadEnvFile('.env');
} catch {
  // no .env
}

export {};
