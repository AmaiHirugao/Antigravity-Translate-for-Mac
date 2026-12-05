/**
 * Zero-Dependency RFC 6455 CDP WebSocket Client Regression Suite
 * 验证纯原生手搓 WebSocket 客户端握手、掩码帧编解码、JSON-RPC 请求响应与双向通信
 */

const http = require('http');
const crypto = require('crypto');
const assert = require('assert');
const { SimpleWebSocketClient } = require('../core/cdp-client.js');

console.log('🧪 === ゼロ依存 CDP WebSocket クライアント プロトコル・通信リグレッションテストを開始します ===\n');

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

// 搭建一个轻量级本地 mock CDP WebSocket 服务端
const server = http.createServer((req, res) => {
  if (req.url === '/json/version') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ 'Browser': 'Chrome/120.0.0.0' }));
    return;
  }
  res.writeHead(404);
  res.end();
});

server.on('upgrade', (req, socket, head) => {
  const clientKey = req.headers['sec-websocket-key'];
  const acceptVal = crypto
    .createHash('sha1')
    .update(clientKey + WS_GUID)
    .digest('base64');

  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    `Sec-WebSocket-Accept: ${acceptVal}\r\n\r\n`
  );

  socket.on('end', () => socket.end());

  socket.on('data', chunk => {
    // 解码客户端发来的掩码帧 (Client -> Server)
    if (chunk.length < 6) return;
    const isMasked = (chunk[1] & 0x80) !== 0;
    assert.strictEqual(isMasked, true, 'RFC 6455 仕様要件：クライアントが送信するすべてのフレームはマスクされている必要があります');

    let payloadLen = chunk[1] & 0x7f;
    let offset = 2;
    if (payloadLen === 126) {
      payloadLen = chunk.readUInt16BE(offset);
      offset += 2;
    }

    const maskKey = chunk.slice(offset, offset + 4);
    offset += 4;
    const rawPayload = chunk.slice(offset, offset + payloadLen);
    const unmasked = Buffer.alloc(rawPayload.length);
    for (let i = 0; i < rawPayload.length; i++) {
      unmasked[i] = rawPayload[i] ^ maskKey[i % 4];
    }

    const text = unmasked.toString('utf8');
    if (!text) return;

    try {
      const msg = JSON.parse(text);
      if (msg.method === 'Page.enable') {
        // 服务端向客户端回传响应 (Server -> Client 不带掩码)
        sendServerText(socket, JSON.stringify({ id: msg.id, result: { enabled: true } }));
      } else if (msg.method === 'Page.addScriptToEvaluateOnNewDocument') {
        sendServerText(socket, JSON.stringify({ id: msg.id, result: { identifier: 'script-123' } }));
      } else if (msg.method === 'Runtime.evaluate') {
        sendServerText(socket, JSON.stringify({ id: msg.id, result: { result: { type: 'string', value: 'injected' } } }));
      }
    } catch (e) {}
  });
});

function sendServerText(socket, str) {
  const payload = Buffer.from(str, 'utf8');
  const len = payload.length;
  let header;
  if (len <= 125) {
    header = Buffer.from([0x81, len]);
  } else if (len <= 65535) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  }
  socket.write(Buffer.concat([header, payload]));
}

server.listen(0, '127.0.0.1', async () => {
  const port = server.address().port;
  const wsUrl = `ws://127.0.0.1:${port}/devtools/page/test-target`;

  console.log(`Mock CDP Server が 127.0.0.1:${port} で起動しました`);

  try {
    const client = new SimpleWebSocketClient(wsUrl);
    await client.connect();
    assert.strictEqual(client.connected, true, 'クライアントのハンドシェイク成功後の接続状態は true である必要があります');
    console.log('✅ [PASS] RFC 6455 ハンドシェイク認証と接続の確立に成功');

    // 1. 测试 Page.enable
    const res1 = await client.send('Page.enable');
    assert.strictEqual(res1.enabled, true);
    console.log('✅ [PASS] Page.enable JSON-RPC ラウンドトリップ通信の応答に成功');

    // 2. 测试 Page.addScriptToEvaluateOnNewDocument
    const res2 = await client.send('Page.addScriptToEvaluateOnNewDocument', { source: 'console.log("hello")' });
    assert.strictEqual(res2.identifier, 'script-123');
    console.log('✅ [PASS] Page.addScriptToEvaluateOnNewDocument 新規ドキュメントスクリプトの登録に成功');

    // 3. 测试 Runtime.evaluate
    const res3 = await client.send('Runtime.evaluate', { expression: '1 + 1' });
    assert.strictEqual(res3.result.value, 'injected');
    console.log('✅ [PASS] Runtime.evaluate ランタイム即時実行に成功');

    client.close();
    assert.strictEqual(client.connected, false);
    console.log('✅ [PASS] クライアントの接続を安全かつ正常にクローズしました');

    server.close(() => {
      console.log('\n🎉 [CDP クライアントプロトコルテスト] 100% すべて合格！ピュアネイティブ実装プロトコルは確実に動作しています！\n');
      process.exit(0);
    });
  } catch (err) {
    console.error('❌ [CDP クライアントテスト失敗]', err);
    server.close();
    process.exit(1);
  }
});
