import { start } from './server.js';

const app = await start();
console.log(`Krikbuzz Live on :${app.port}`);
for (const sig of ['SIGINT', 'SIGTERM']) process.once(sig, () => app.stop().finally(() => process.exit(0)));
