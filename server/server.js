const app = require('./app');
const { env, validateRequiredEnv } = require('./config/env');
const { connectDB } = require('./config/db');

async function startServer() {
  validateRequiredEnv();
  await connectDB();
  console.log('Connected to MongoDB');

  app.listen(env.PORT, () => {
    console.log(`OfferTrust API server running on port ${env.PORT} (${env.NODE_ENV})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err.message);
  process.exit(1);
});
