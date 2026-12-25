export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  if (process.env.ENABLE_CRON !== 'true') return;

  // 定时任务初始化失败（例如缺少云数据库环境变量）不应阻止 Web 服务启动；
  // 每次任务执行内部也有独立的 try/catch。
  try {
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
  } catch (error) {
    console.error('[cron] 定时清理初始化失败，Web 服务继续运行：', error);
  }
}
