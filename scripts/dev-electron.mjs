import { spawn } from 'node:child_process';

const isWin = process.platform === 'win32';
const shell = isWin;

const vite = spawn('npx', ['vite'], { stdio: 'inherit', shell, env: process.env });

async function waitForUrl(url, timeoutMs = 60000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok || res.status < 500) return true;
    } catch {
      // not ready yet
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('Vite dev server did not become ready in time');
}

let electron = null;
let shuttingDown = false;
function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  try { if (electron && !electron.killed) electron.kill(); } catch {}
  try { if (vite && !vite.killed) vite.kill(); } catch {}
  process.exit(code);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

waitForUrl('http://localhost:5173')
  .then(() => {
    electron = spawn('npx', ['electron', '.'], {
      stdio: 'inherit',
      shell,
      env: { ...process.env, VITE_DEV_SERVER_URL: 'http://localhost:5173' },
    });
    electron.on('exit', (code) => shutdown(code ?? 0));
    electron.on('error', (err) => {
      console.error(err);
      shutdown(1);
    });
  })
  .catch((err) => {
    console.error(err);
    shutdown(1);
  });

vite.on('exit', (code) => {
  if (!shuttingDown && code !== 0 && code !== null) {
    console.error(`Vite exited with code ${code}`);
    shutdown(code);
  }
});
vite.on('error', (err) => {
  console.error(err);
  shutdown(1);
});
