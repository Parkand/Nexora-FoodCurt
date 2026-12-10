const net = require('node:net');
const ip = process.argv[2];
if (!net.isIPv4(ip) || ip === '0.0.0.0' || ip.startsWith('127.')) throw new Error('Expected a non-loopback IPv4 address');
const peers = new Set();
const relay = net.createServer(client => {
  const app = net.connect(3000, '127.0.0.1');
  peers.add(client);
  client.on('error', () => app.destroy());
  app.on('error', () => client.destroy());
  client.on('close', () => { peers.delete(client); app.destroy(); });
  app.on('close', () => client.destroy());
  client.pipe(app);
  app.pipe(client);
});
relay.on('error', err => { console.error(err.message); process.exitCode = 1; });
process.on('SIGINT', () => {
  for (const peer of peers) peer.destroy();
  relay.close();
});
relay.listen(3010, ip, () => console.log(`Ready: http://${ip}:3010/login\nPress Ctrl+C to stop.`));
