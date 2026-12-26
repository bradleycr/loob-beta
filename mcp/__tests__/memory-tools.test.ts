import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import http from 'node:http';
import path from 'node:path';
import readline from 'node:readline';

type RpcResponse = { jsonrpc: string; id?: number; result?: any; error?: any };

describe('Loob MCP memory tools', () => {
  let server: http.Server;
  let child: ChildProcessWithoutNullStreams;
  let baseUrl = '';
  const calls: Array<{ url?: string; headers: http.IncomingHttpHeaders; body: any }> = [];
  const pending = new Map<number, (value: RpcResponse) => void>();
  let nextId = 1;

  const waitForResponse = (id: number) =>
    new Promise<RpcResponse>((resolve, reject) => {
      pending.set(id, resolve);
      setTimeout(() => {
        if (pending.delete(id)) reject(new Error(`MCP response timeout for id ${id}`));
      }, 15000);
    });

  async function callTool(name: string, args: Record<string, unknown>) {
    const id = nextId++;
    const response = waitForResponse(id);
    child.stdin.write(
      JSON.stringify({
        jsonrpc: '2.0',
        id,
        method: 'tools/call',
        params: { name, arguments: args },
      }) + '\n',
    );
    const rpc = await response;
    expect(rpc.error).toBeUndefined();
    return rpc.result;
  }

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      let raw = '';
      req.on('data', (chunk) => (raw += chunk));
      req.on('end', () => {
        let body: any = {};
        try {
          body = raw ? JSON.parse(raw) : {};
        } catch {
          body = {};
        }
        calls.push({ url: req.url, headers: req.headers, body });
        res.writeHead(200, { 'content-type': 'application/json' });
        if (req.url === '/api/memories/query') {
          res.end(JSON.stringify({ memories: [{ id: 'm1', content: 'Remembered', score: 1 }] }));
        } else {
          res.end(JSON.stringify({ saved: 1, duplicates: 0, ids: ['m2'], duplicateIds: [] }));
        }
      });
    });

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('No test server address');
    baseUrl = `http://127.0.0.1:${address.port}`;

    const root = process.cwd();
    child = spawn(
      process.execPath,
      [
        path.join(root, 'node_modules', 'ts-node', 'dist', 'bin.js'),
        '--project',
        'mcp/tsconfig.json',
        'mcp/loobrary-server.ts',
      ],
      {
        cwd: root,
        env: {
          ...process.env,
          LOOB_API_URL: baseUrl,
          LOOB_INGEST_KEY: 'test-mcp-key',
          LOOB_USER_ID: 'user-a',
        },
        stdio: ['pipe', 'pipe', 'pipe'],
      },
    );

    const rl = readline.createInterface({ input: child.stdout });
    rl.on('line', (line) => {
      try {
        const message = JSON.parse(line) as RpcResponse;
        if (typeof message.id === 'number') {
          const resolve = pending.get(message.id);
          if (resolve) {
            pending.delete(message.id);
            resolve(message);
          }
        }
      } catch {
        // ignore non-JSON stdout noise
      }
    });

    const initId = nextId++;
    const init = waitForResponse(initId);
    child.stdin.write(
      JSON.stringify({
        jsonrpc: '2.0',
        id: initId,
        method: 'initialize',
        params: {
          protocolVersion: '2024-11-05',
          capabilities: {},
          clientInfo: { name: 'jest', version: '0.1' },
        },
      }) + '\n',
    );
    await init;
    // Starting ts-node for the MCP server can take more than Jest's default 5 s
    // hook budget on a busy machine (other suites compiling in parallel), which
    // showed up as a flaky "Exceeded timeout of 5000 ms for a hook" in full runs.
    // The handshake itself already has its own 15 s per-request timeout.
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized', params: {} }) + '\n');
  }, 30000);

  afterAll(async () => {
    if (child && !child.killed) child.kill('SIGTERM');
    if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  beforeEach(() => {
    calls.length = 0;
  });

  it('loob_recall_memory sends the configured ingest key', async () => {
    const result = await callTool('loob_recall_memory', { userId: 'user-a', query: 'drill' });
    expect(result.isError).toBeFalsy();
    expect(JSON.parse(result.content[0].text)).toEqual({
      memories: [{ id: 'm1', content: 'Remembered', score: 1 }],
    });
    expect(calls[0].url).toBe('/api/memories/query');
    expect(calls[0].headers['x-loob-ingest-key']).toBe('test-mcp-key');
    expect(calls[0].body).toEqual({ userId: 'user-a', query: 'drill' });
  });

  it('loob_remember sends the configured ingest key', async () => {
    const result = await callTool('loob_remember', { userId: 'user-a', content: 'hello' });
    expect(result.isError).toBeFalsy();
    expect(calls[0].url).toBe('/api/memories/ingest');
    expect(calls[0].headers['x-loob-ingest-key']).toBe('test-mcp-key');
    expect(calls[0].body).toEqual({
      userId: 'user-a',
      source: 'mcp',
      memories: [{ content: 'hello' }],
    });
  });
});
