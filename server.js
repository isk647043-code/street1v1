const { WebSocketServer } = require('ws');
const rooms = new Map();
const wss = new WebSocketServer({ port: process.env.PORT || 8080 });
const send = (ws, o) => { try { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); } catch (e) {} };

wss.on('connection', ws => {
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch (e) { return; }
    if (m.t === 'host') {
      const code = String(m.code || '').replace(/\D/g, '').slice(0, 6) || String(Math.floor(100000 + Math.random() * 900000));
      rooms.set(code, { host: ws, guest: null });
      ws.room = code; ws.side = 'host';
      send(ws, { t: 'hosted', code });
    } else if (m.t === 'join') {
      const code = String(m.code || '').replace(/\D/g, '').slice(0, 6);
      const r = rooms.get(code);
      if (!r) return send(ws, { t: 'err', msg: '房间不存在' });
      if (r.guest) return send(ws, { t: 'err', msg: '房间已满' });
      r.guest = ws; ws.peer = r.host; r.host.peer = ws; ws.side = 'guest';
      ws.room = code;
      send(r.host, { t: 'guestIn' }); send(ws, { t: 'joined' });
    } else if (ws.peer) send(ws.peer, m);
  });
  ws.on('close', () => {
    const r = rooms.get(ws.room);
    if (!r) return;
    if (ws.side === 'host') {
      if (r.guest) { r.guest.peer = null; send(r.guest, { t: 'err', msg: '房主已离开' }); }
      rooms.delete(ws.room);
    } else { r.guest = null; if (r.host) r.host.peer = null; }
  });
  ws.on('error', () => {});
});

setInterval(() => wss.clients.forEach(ws => {
  if (!ws.isAlive) return ws.terminate();
  ws.isAlive = false; try { ws.ping(); } catch (e) {}
}), 25000);

console.log('relay on ' + (process.env.PORT || 8080));
