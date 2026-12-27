import { createServer } from 'node:http';
import mongoose from 'mongoose';
import { env } from './config/env.js';
import { createApp } from './app.js';
import { attachHub } from './websocket/hub.js';
import { startBus, stopBus } from './services/bus.js';
import { seedAdmin, seedDemoFan } from './controllers/auth.js';
import { ensureDemoMatch, startSimulator, stopSimulator } from './simulator/demoSimulator.js';
import { startCricketData } from './services/cricketData.js';

export async function start({ port = env.port, mongoUri = env.mongoUri, simulate = env.simAutostart } = {}) {
  await mongoose.connect(mongoUri);
  await Promise.all(Object.values(mongoose.models).map((m) => m.init())); // unique indexes must exist first
  await startBus();
  await ensureDemoMatch();
  await seedAdmin();
  await seedDemoFan();
  const cricketData = await startCricketData({ simulatorEnabled: simulate });
  const server = createServer(createApp());
  const hub = attachHub(server);
  await new Promise((resolve) => server.listen(port, resolve));
  if (simulate && !cricketData) startSimulator(); // no API key: retain the demo's always-live behavior

  const stop = async () => {
    await cricketData?.stop();
    await stopSimulator();
    hub.close();
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
    await stopBus();
    await mongoose.disconnect();
  };
  return { server, port: server.address().port, stop };
}
