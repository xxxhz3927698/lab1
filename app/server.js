'use strict';

const app = require('./src/web/app');
const { services } = require('./src/container');

const PORT = Number(process.env.PORT) || 3000;

if (require.main === module) {
  try {
    services.reservation.expire();
  } catch (error) {
    console.error('启动时处理过期预约失败', error);
  }
  const timer = setInterval(() => {
    try {
      services.reservation.expire();
    } catch (error) {
      console.error('定时处理过期预约失败', error);
    }
  }, 60 * 1000);
  timer.unref?.();
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`二手交易平台已启动：http://localhost:${PORT}`);
    console.log('登录页：http://localhost:' + PORT + '/login.html');
  });
}

module.exports = app;
