export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  if (process.env.ENABLE_CRON !== 'true') return;

  const cron = (await import('node-cron')).default;
  const { cleanupExpired } = await import('./lib/cleanup');

  cron.schedule('0 3 * * *', async () => {
    try {
      const result = await cleanupExpired();
      console.log('[cron] cleanup done', result);
    } catch (error) {
      console.error('[cron] cleanup failed', error);
    }
  });
}