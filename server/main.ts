import { startServer } from './server';

const port = Number(process.env.PORT ?? 8787);
const origins = process.env.ORIGINS?.split(',').filter(Boolean);
const server = await startServer({ port, host: process.env.HOST, origins });
console.log(`Pigeon City : multijoueur à l'écoute sur le port ${server.port}`);
