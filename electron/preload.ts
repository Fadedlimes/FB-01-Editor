import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('fb01Api', {
  openSyxFiles: async () => ipcRenderer.invoke('syx:openFiles'),
  openSyxFolder: async () => ipcRenderer.invoke('syx:openFolder'),
  saveSyxFile: async (defaultFilename: string, bytes: Uint8Array) => ipcRenderer.invoke('syx:saveFile', defaultFilename, Array.from(bytes)),
  sendBankPaced: async (payload: { portName: string; bytes: number[]; delayMs?: number }) => ipcRenderer.invoke('midi:sendBankPaced', payload),
  onBankProgress: (cb: (p: { current: number; total: number; done: boolean }) => void) => {
    const handler = (_e: any, p: any) => cb(p);
    ipcRenderer.on('midi:bankProgress', handler);
    return () => ipcRenderer.removeListener('midi:bankProgress', handler);
  },
});
