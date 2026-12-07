/**
 * Processo principale dell'app desktop "Scadenzario Fatture".
 *
 * - Carica la build Vite (cartella dist/) tramite il protocollo locale app://
 *   senza aprire porte di rete e senza server remoto.
 * - Gestisce localmente la chiamata /api/analyze-invoice (prima svolta da server.ts),
 *   usando lo stesso codice di analisi (src/server/analyzeInvoice.ts).
 * - Salva l'archivio fatture in un file JSON nella cartella dati dell'utente
 *   (su macOS: ~/Library/Application Support/Scadenzario Fatture/).
 */
import './pdf-polyfills';
import { app, BrowserWindow, Menu, ipcMain, net, protocol, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import dotenv from 'dotenv';
import { analyzeInvoice } from '../src/server/analyzeInvoice';

const APP_SCHEME = 'app';
const APP_HOST = 'local';
const APP_ORIGIN = `${APP_SCHEME}://${APP_HOST}`;
const DATA_FILE_NAME = 'scadenzario-dati.json';

// Il protocollo app:// si comporta come un'origine sicura standard (fetch, appunti, localStorage)
protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true },
  },
]);

// Una sola istanza alla volta, per evitare scritture concorrenti sul file dati
if (!app.requestSingleInstanceLock()) {
  app.quit();
}

let mainWindow: BrowserWindow | null = null;

function getDistDir(): string {
  // electron-dist/main.cjs -> ../dist
  return path.join(__dirname, '..', 'dist');
}

function getDataDir(): string {
  return app.getPath('userData');
}

function getDataFilePath(): string {
  return path.join(getDataDir(), DATA_FILE_NAME);
}

// ---------------------------------------------------------------------------
// Archivio dati su file
// ---------------------------------------------------------------------------
function readDataFile(): string | null {
  try {
    const file = getDataFilePath();
    if (!fs.existsSync(file)) return null;
    return fs.readFileSync(file, 'utf-8');
  } catch (err) {
    console.error('Errore lettura archivio:', err);
    return null;
  }
}

function writeDataFile(json: string): void {
  try {
    fs.mkdirSync(getDataDir(), { recursive: true });
    const file = getDataFilePath();
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, json, 'utf-8');
    fs.renameSync(tmp, file); // scrittura atomica
  } catch (err) {
    console.error('Errore scrittura archivio:', err);
  }
}

function clearDataFile(): void {
  try {
    const file = getDataFilePath();
    if (fs.existsSync(file)) fs.unlinkSync(file);
  } catch (err) {
    console.error('Errore cancellazione archivio:', err);
  }
}

ipcMain.on('storage:load', (event) => {
  event.returnValue = readDataFile();
});
ipcMain.on('storage:save', (_event, json: unknown) => {
  if (typeof json === 'string') writeDataFile(json);
});
ipcMain.on('storage:clear', () => {
  clearDataFile();
});

// ---------------------------------------------------------------------------
// Protocollo app:// : file statici della build + API locale
// ---------------------------------------------------------------------------
function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

async function handleAppRequest(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const pathname = decodeURIComponent(url.pathname);

  if (pathname === '/api/health') {
    return jsonResponse(200, { status: 'ok', hasGeminiKey: Boolean(process.env.GEMINI_API_KEY) });
  }

  if (pathname === '/api/analyze-invoice') {
    if (request.method !== 'POST') return jsonResponse(405, { error: 'Metodo non consentito' });
    try {
      const body = await request.json();
      const result = await analyzeInvoice(body);
      return jsonResponse(result.status, result.body);
    } catch (err: any) {
      return jsonResponse(500, { error: err?.message || 'Errore interno di analisi' });
    }
  }

  // File statici della build Vite, con protezione contro percorsi fuori da dist/
  const distDir = getDistDir();
  let filePath = path.normalize(path.join(distDir, pathname));
  if (!filePath.startsWith(distDir)) {
    return new Response('Non trovato', { status: 404 });
  }
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(distDir, 'index.html'); // fallback SPA
  }
  return net.fetch(pathToFileURL(filePath).toString());
}

// ---------------------------------------------------------------------------
// Finestra e menu
// ---------------------------------------------------------------------------
function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    title: 'Scadenzario Fatture',
    backgroundColor: '#f1f5f9',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  // I link esterni si aprono nel browser predefinito, non nell'app
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(APP_ORIGIN)) {
      event.preventDefault();
      if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    }
  });

  // Titolo fisso della finestra (il <title> della pagina resta invariato)
  mainWindow.on('page-title-updated', (event) => event.preventDefault());

  mainWindow.loadURL(`${APP_ORIGIN}/index.html`);
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function buildMenu(): void {
  const isMac = process.platform === 'darwin';
  const template: Electron.MenuItemConstructorOptions[] = [
    ...(isMac ? [{ role: 'appMenu' as const }] : []),
    {
      label: 'File',
      submenu: [
        {
          label: 'Mostra cartella dati',
          click: () => {
            fs.mkdirSync(getDataDir(), { recursive: true });
            shell.openPath(getDataDir());
          },
        },
        { type: 'separator' },
        isMac ? { role: 'close' } : { role: 'quit' },
      ],
    },
    { role: 'editMenu' },
    { role: 'viewMenu' },
    { role: 'windowMenu' },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.whenReady().then(() => {
  // Chiave Gemini facoltativa: letta solo da un file .env nella cartella dati
  // dell'utente (mai inclusa nell'app). Senza chiave l'app funziona offline
  // con l'estrattore locale.
  dotenv.config({ path: path.join(getDataDir(), '.env'), quiet: true } as any);

  protocol.handle(APP_SCHEME, handleAppRequest);
  buildMenu();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
