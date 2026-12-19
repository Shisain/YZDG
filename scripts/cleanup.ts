import { cleanupExpired } from '../lib/cleanup';

cleanupExpired()
  .then((result) => {
    console.log('[cleanup] done', result);
    process.exit(0);
  })
  .catch((error) => {
    console.error('[cleanup] failed', error);
    process.exit(1);
  });