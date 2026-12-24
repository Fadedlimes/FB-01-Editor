import { app, BrowserWindow, session, dialog, ipcMain } from 'electron';
import * as path from 'node:path';
import * as fs from 'node:fs';
import { Output } from '@julusian/midi';

let mainWindow: BrowserWindow | null = null;

function createWindow() {
  const iconPath = path.join(__dirname, '../build/icon.png');
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    ...(fs.existsSync(iconPath) ? { icon: iconPath } : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });
  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) mainWindow.loadURL(devUrl);
  else mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
}

app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    if (permission === 'midi' || permission === 'midiSysex') callback(true);
    else callback(false);
  });
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => {
    return permission === 'midi' || permission === 'midiSysex';
  });

  ipcMain.handle('syx:openFiles', async () => {
    const r: any = mainWindow
      ? await dialog.showOpenDialog(mainWindow, { filters: [{ name: 'SysEx', extensions: ['syx'] }], properties: ['openFile', 'multiSelections'] })
      : await dialog.showOpenDialog({ filters: [{ name: 'SysEx', extensions: ['syx'] }], properties: ['openFile', 'multiSelections'] });
    if (r.canceled || !r.filePaths?.length) return null;
    return r.filePaths.map((p: string) => ({ path: p, filename: path.basename(p), bytes: Array.from(new Uint8Array(fs.readFileSync(p))) }));
  });
  ipcMain.handle('syx:openFolder', async () => {
    const r: any = mainWindow
      ? await dialog.showOpenDialog(mainWindow, { properties: ['openDirectory'] })
      : await dialog.showOpenDialog({ properties: ['openDirectory'] });
    if (r.canceled || !r.filePaths?.length) return null;
    const dir = r.filePaths[0];
    const files = fs.readdirSync(dir).filter((f) => f.toLowerCase().endsWith('.syx'));
    return files.map((f) => {
      const full = path.join(dir, f);
      return { path: full, filename: f, bytes: Array.from(new Uint8Array(fs.readFileSync(full))) };
    });
  });
  ipcMain.handle('syx:saveFile', async (_e, defaultFilename: string, bytes: number[]) => {
    const r: any = mainWindow
      ? await dialog.showSaveDialog(mainWindow, { defaultPath: defaultFilename, filters: [{ name: 'SysEx', extensions: ['syx'] }] })
      : await dialog.showSaveDialog({ defaultPath: defaultFilename, filters: [{ name: 'SysEx', extensions: ['syx'] }] });
    if (r.canceled || !r.filePath) return null;
    fs.writeFileSync(r.filePath, new Uint8Array(bytes));
    return r.filePath;
  });

  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  ipcMain.handle('midi:sendBankPaced', async (event, payload: { portName: string; bytes: number[]; delayMs?: number }) => {
    const delayMs = payload.delayMs ?? 120;
    const bytes = new Uint8Array(payload.bytes);
    // split into 49 packets
    const packets: Buffer[] = [];
    packets.push(Buffer.from(bytes.slice(0, 74)));
    for (let i = 0; i < 47; i++) packets.push(Buffer.from(bytes.slice(74 + i * 131, 74 + (i + 1) * 131)));
    packets.push(Buffer.from(bytes.slice(74 + 47 * 131)));
    const total = packets.length;
    // fuzzy find port
    const out = new Output();
    let portIndex = -1;
    for (let i = 0; i < out.getPortCount(); i++) {
      const name = out.getPortName(i);
      const base = name.replace(/\s+\d+:\d+$/, '');
      const req = payload.portName;
      if (name === req || base === req || name.includes(req) || req.includes(base)) { portIndex = i; break; }
    }
    if (portIndex < 0) throw new Error('MIDI output port not found: ' + payload.portName);
    out.openPort(portIndex);
    try {
      for (let i = 0; i < packets.length; i++) {
        out.sendMessage(packets[i]);
        event.sender.send('midi:bankProgress', { current: i + 1, total, done: i === packets.length - 1 });
        if (i < packets.length - 1) await sleep(delayMs);
      }
    } finally {
      try { out.closePort(); } catch {}
    }
    return { ok: true };
  });

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });

  if (process.env.FB01_SMOKE_TEST === '1') {
    mainWindow!.webContents.on('did-finish-load', async () => {
      await new Promise((r) => setTimeout(r, 1500));
      const js = `
        (() => {
          const out = {};
          const t = window.__transport;
          const gl = window.__getLog;
          if (t) { t.sendSysEx(new Uint8Array([0xF0,0x43,0x75,0x00,0x18,0x4C,0x08,0x0D,0xF7])); t.sendNoteOn(60,100); }
          const logs = gl ? gl() : [];
          out.logCount = logs.length;
          out.logEntries = logs.map(e => e.dir + ' ' + e.desc + ' ' + e.hex).slice(-5);
          out.hasTX = logs.some(e => e.dir === 'TX');
          out.hasF04375 = logs.some(e => (e.hex||'').toLowerCase().includes('f0 43 75'));
          out.scrollWidth = document.documentElement.scrollWidth;
          out.innerWidth = window.innerWidth;
          // wave card
          const waveCard = Array.from(document.querySelectorAll('.card')).find(c => c.querySelector('canvas'));
          if (waveCard) { const r = waveCard.getBoundingClientRect(); out.waveCardRect = { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) }; }
          const waveCanvas = waveCard ? waveCard.querySelector('canvas') : null;
          if (waveCanvas) { const r = waveCanvas.getBoundingClientRect(); out.waveCanvasRect = { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) }; }
          const svgs = Array.from(document.querySelectorAll('svg'));
          const kb = svgs.find(s => s.getAttribute('viewBox') === '0 0 750 68');
          out.kbWidth = kb ? Math.round(kb.getBoundingClientRect().width) : 0;
          out.kbWhiteKeys = kb ? kb.querySelectorAll('rect[fill="#f1f5f9"], rect[fill="#22d3ee"]').length : 0;
          out.kbBlackKeys = kb ? kb.querySelectorAll('rect[fill="#0f172a"], rect[fill="#a78bfa"]').length : 0;
          const algoSvg = Array.from(document.querySelectorAll('svg')).find(s => s.getAttribute('viewBox') === '0 0 380 202' && (s.textContent||'').includes('OUT'));
          if (algoSvg) {
            out.algoRects = Array.from(algoSvg.querySelectorAll('rect')).map(r => ({x:+r.getAttribute('x'),y:+r.getAttribute('y'),w:+r.getAttribute('width'),h:+r.getAttribute('height')}));
            out.algoTexts = Array.from(algoSvg.querySelectorAll('text')).map(t => t.textContent);
          }
          return JSON.stringify(out);
        })();
      `;





































      let res;
      try { res = await mainWindow!.webContents.executeJavaScript(js); }
      catch (e) { console.log('SMOKE_EXEC_ERROR=' + String(e)); res = '{}'; }
      console.log('SMOKE_RESULT=' + res);
      let parsed: any = {};
      try { parsed = JSON.parse(res); } catch {}
      console.log('SMOKE_PARSED=' + JSON.stringify(parsed));
      console.log('SMOKE_LOGTEXT=' + (parsed.drawerText || parsed.logText || ''));
      let pass = true;
      if (parsed.scrollWidth > parsed.innerWidth) pass = false;
      if ((parsed.kbWidth || 0) < 500) pass = false;
      console.log('SMOKE_PASS=' + pass);
      app.exit(pass ? 0 : 1);

    });
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
