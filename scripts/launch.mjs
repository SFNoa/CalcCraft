import { spawn } from 'node:child_process';
import http from 'node:http';
import { createRequire } from 'node:module';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const qrcode = require('qrcode-terminal');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const BASE_PORT = Number(process.env.CALCCRAFT_PORT || 5173);
const NO_OPEN = process.argv.includes('--no-open');
const DRY_PRINT = process.argv.includes('--print-only');
const SMOKE_TEST = process.argv.includes('--smoke-test');

const VIRTUAL_ADAPTER_RE =
  /mihomo|clash|meta|sing-?box|vethernet|wsl|vmware|virtualbox|vbox|hyper-v|tailscale|zerotier|hamachi|loopback|utun|\btun\b|\btap\b|vpn|docker|npcap/i;

const PREFERRED_ADAPTER_RE = /wlan|wi-?fi|wireless|以太网|ethernet|en0|eth0/i;

function isPrivateLanIpv4(ip) {
  if (ip.startsWith('198.18.') || ip.startsWith('198.19.')) return false; // proxy fake-ip / TUN
  if (ip.startsWith('169.254.')) return false; // APIPA link-local
  if (ip.startsWith('127.')) return false;
  if (ip.startsWith('192.168.')) return true;
  if (ip.startsWith('10.')) return true;
  const parts = ip.split('.').map(Number);
  if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
  return false;
}

export function detectLanAddresses() {
  const ifaces = os.networkInterfaces();
  const candidates = [];

  for (const [name, entries] of Object.entries(ifaces)) {
    if (!entries || VIRTUAL_ADAPTER_RE.test(name)) {
      continue;
    }
    for (const entry of entries) {
      if (entry.family !== 'IPv4' || entry.internal) continue;
      if (!isPrivateLanIpv4(entry.address)) continue;

      const score = PREFERRED_ADAPTER_RE.test(name)
        ? 100
        : entry.address.startsWith('192.168.')
          ? 60
          : 40;
      candidates.push({ name, address: entry.address, score });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates;
}

function checkHttpHost(hostname, port) {
  return new Promise((resolve) => {
    const req = http.get(
      { hostname, port, path: '/', timeout: 900 },
      (res) => {
        let body = '';
        res.on('data', (chunk) => {
          if (body.length < 4096) body += chunk.toString();
        });
        res.on('end', () => {
          resolve({
            up: res.statusCode !== undefined && res.statusCode < 500,
            isCalcCraft: /CalcCraft/i.test(body),
          });
        });
      },
    );
    req.on('error', () => resolve({ up: false, isCalcCraft: false }));
    req.on('timeout', () => {
      req.destroy();
      resolve({ up: false, isCalcCraft: false });
    });
  });
}

async function checkLocalhostAnyStack(port) {
  const [v4, v6] = await Promise.all([
    checkHttpHost('127.0.0.1', port),
    checkHttpHost('::1', port),
  ]);
  return {
    up: v4.up || v6.up,
    isCalcCraft: v4.isCalcCraft || v6.isCalcCraft,
  };
}

function canBindAddress(host, port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () => resolve(false));
    server.once('listening', () => {
      server.close(() => resolve(true));
    });
    server.listen(port, host);
  });
}

async function isPortCompletelyFree(port) {
  const probe = await checkLocalhostAnyStack(port);
  if (probe.up) {
    return false;
  }
  return canBindAddress('0.0.0.0', port);
}

async function findFreePort(startPort) {
  for (let p = startPort; p < startPort + 30; p += 1) {
    if (await isPortCompletelyFree(p)) {
      return p;
    }
  }
  return startPort + 30;
}

async function waitForChildReady(port, isChildExited, timeoutMs = 25000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (isChildExited()) {
      return false;
    }
    const res = await checkHttpHost('127.0.0.1', port);
    if (res.up) {
      return true;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

function openBrowser(url) {
  if (NO_OPEN || SMOKE_TEST) return;
  if (process.platform === 'win32') {
    // Native GUI handler: opens default browser without ever spawning an extra cmd console window
    const opener = spawn('explorer.exe', [url], {
      stdio: 'ignore',
      windowsHide: true,
    });
    opener.unref();
  } else if (process.platform === 'darwin') {
    const opener = spawn('open', [url], { detached: true, stdio: 'ignore' });
    opener.unref();
  } else {
    const opener = spawn('xdg-open', [url], { detached: true, stdio: 'ignore' });
    opener.unref();
  }
}

function renderQr(url) {
  return new Promise((resolve) => {
    qrcode.generate(url, { small: true }, (output) => {
      resolve(output);
    });
  });
}

function waitForEnter(promptText) {
  return new Promise((resolve) => {
    if (!process.stdin.isTTY) {
      resolve();
      return;
    }
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    rl.question(promptText, () => {
      rl.close();
      resolve();
    });
  });
}

async function printBanner(port, note) {
  const localUrl = `http://localhost:${port}`;
  const lanList = detectLanAddresses();
  const primaryLan = lanList[0];
  const primaryLanUrl = primaryLan ? `http://${primaryLan.address}:${port}` : null;

  console.log('');
  console.log('==============================================================');
  console.log('  CalcCraft · 高数直觉实验室 & 期末实战演练');
  console.log('==============================================================');
  console.log(`  状态：${note}`);
  console.log('');
  console.log(`  [电脑访问]  ${localUrl}`);

  if (primaryLanUrl) {
    console.log(`  [手机访问]  ${primaryLanUrl}  (网卡: ${primaryLan.name})`);
    for (const extra of lanList.slice(1)) {
      console.log(`  [备用地址]  http://${extra.address}:${port}  (网卡: ${extra.name})`);
    }
    console.log('');
    console.log('  📱 手机和电脑连接同一 Wi-Fi，用手机相机或微信扫描下方二维码即可打开：');
    console.log('');
    const qrText = await renderQr(primaryLanUrl);
    for (const line of qrText.split('\n')) {
      if (line.length > 0) {
        console.log(`  ${line}`);
      }
    }
    console.log('');
    console.log('  提示：若手机打不开，请检查：');
    console.log('  1. 电脑与手机是否在同一 Wi-Fi（校园网部分路由有 AP 隔离，可改连手机热点）');
    console.log('  2. 若弹出 Windows 防火墙提示，请勾选「专用网络」并允许 Node.js 访问');
  } else {
    console.log('  [手机访问]  未检测到可用局域网 Wi-Fi/以太网 IPv4 地址');
  }

  console.log('==============================================================');
  console.log('');
}

async function main() {
  if (DRY_PRINT) {
    await printBanner(BASE_PORT, '本地与局域网服务已启动（关闭此窗口即停止服务）');
    return;
  }

  const lanList = detectLanAddresses();
  const primaryLanIp = lanList[0]?.address ?? null;

  // Check if a LAN-reachable CalcCraft instance is ALREADY running on BASE_PORT..BASE_PORT+3
  if (!SMOKE_TEST) {
    for (let p = BASE_PORT; p <= BASE_PORT + 3; p += 1) {
      const localProbe = await checkLocalhostAnyStack(p);
      if (localProbe.up && localProbe.isCalcCraft) {
        const lanReachable = primaryLanIp
          ? (await checkHttpHost(primaryLanIp, p)).up
          : true;
        if (lanReachable) {
          await printBanner(
            p,
            '局域网服务已在另一个窗口运行，已为你直接打开电脑浏览器（二维码可随时扫描）',
          );
          openBrowser(`http://localhost:${p}`);
          await waitForEnter(
            '  扫完码后按【回车键】或直接关闭此窗口即可（不会关闭后台服务）...',
          );
          return;
        }
      }
    }
  }

  // Pick a genuinely free port (never colliding with a localhost-only dev server on 5173)
  const targetPort = await findFreePort(BASE_PORT);

  if (targetPort !== BASE_PORT) {
    console.log(
      `[CalcCraft] 端口 ${BASE_PORT} 已被本机旧服务占用（未开局域网），自动改用端口 ${targetPort} 开启完整局域网服务...`,
    );
  } else {
    console.log('[CalcCraft] 正在启动本地与局域网服务，请稍候...');
  }

  const viteBin = path.join(PROJECT_ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
  const child = spawn(
    process.execPath,
    [
      viteBin,
      '--host',
      '0.0.0.0',
      '--port',
      String(targetPort),
      '--strictPort',
      '--bypass-lock',
    ],
    {
      cwd: PROJECT_ROOT,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    },
  );

  let childExited = false;
  let exitCode = 0;
  let startupErr = '';
  child.stderr.on('data', (chunk) => {
    const text = chunk.toString();
    startupErr += text;
    process.stderr.write(text);
  });

  child.on('exit', (code) => {
    childExited = true;
    exitCode = code ?? 1;
    if (!SMOKE_TEST && code && code !== 0) {
      console.error(`\n[CalcCraft] Vite 服务异常退出 (exit ${code})`);
      process.exit(code);
    }
  });

  const cleanup = () => {
    if (!child.killed) {
      child.kill('SIGINT');
    }
    process.exit(0);
  };
  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);

  const ready = await waitForChildReady(targetPort, () => childExited, 25000);
  if (!ready || childExited) {
    console.error(
      `[CalcCraft] 启动失败（端口 ${targetPort}，exit ${exitCode}）。${startupErr ? '\n' + startupErr.trim() : ''}`,
    );
    if (!child.killed) child.kill('SIGINT');
    process.exit(1);
  }

  await printBanner(
    targetPort,
    '本地与局域网服务运行中（保持此窗口打开，手机即可随时扫码使用）',
  );

  if (SMOKE_TEST) {
    const lanCheck = primaryLanIp
      ? await checkHttpHost(primaryLanIp, targetPort)
      : { up: true, isCalcCraft: true };
    console.log(
      `[SMOKE_TEST] port=${targetPort} lanReachable=${lanCheck.up} isCalcCraft=${lanCheck.isCalcCraft}`,
    );
    child.kill('SIGINT');
    process.exit(lanCheck.up && lanCheck.isCalcCraft ? 0 : 1);
  }

  openBrowser(`http://localhost:${targetPort}`);
  console.log('  按 Ctrl+C 或直接点击右上角关闭此窗口即可停止服务。');

  // Keep process alive while Vite child runs
  await new Promise(() => {});
}

main().catch((err) => {
  console.error('[CalcCraft] 启动失败:', err);
  process.exit(1);
});
