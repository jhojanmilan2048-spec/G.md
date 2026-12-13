// Servidor de juguete para probar el mayordomo: /salud responde ok.
import http from 'node:http';
const puerto = Number(process.argv[2] || 18901);
http.createServer((req, res) => { res.writeHead(200); res.end('{"ok":true}'); }).listen(puerto, '127.0.0.1');
