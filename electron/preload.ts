/**
 * Preload dell'app desktop: espone al renderer solo le funzioni
 * di lettura/scrittura dell'archivio locale (nessun accesso diretto a Node).
 */
import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('scadenzarioDesktop', {
  loadInvoices: (): string | null => ipcRenderer.sendSync('storage:load'),
  saveInvoices: (json: string): void => ipcRenderer.send('storage:save', json),
  clearInvoices: (): void => ipcRenderer.send('storage:clear'),
});
