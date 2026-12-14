/**
 * Settings, read from the environment (see .env.example). No secret lives in code.
 */
import { readFileSync } from 'node:fs';

export function loadConfig(env = process.env) {
  const need = (k) => {
    if (!env[k]) throw new Error(`Missing ${k}. Copy .env.example to .env and fill it in.`);
    return env[k];
  };
  return {
    zerohash: {
      baseUrl: env.ZH_BASE_URL || 'https://api.cert.zerohash.com',
      apiKey: need('ZH_API_KEY'),
      apiSecret: need('ZH_API_SECRET'),
      passphrase: need('ZH_PASSPHRASE'),
    },
    platformCode: need('ZH_PLATFORM_CODE'),
    floatAccountLabel: env.ZH_FLOAT_ACCOUNT_LABEL || 'float',
    webhooks: {
      publicKey: env.ZH_WEBHOOK_PUBLIC_KEY_PATH ? readFileSync(env.ZH_WEBHOOK_PUBLIC_KEY_PATH, 'utf8') : null,
      hmacSecret: env.ZH_WEBHOOK_HMAC_SECRET || null,
    },
    port: Number(env.PORT || 8080),
  };
}
