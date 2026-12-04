// TANIT-GESS pour Windows : l'application TANIT-GESS dans une fenêtre, connectée au serveur Netlify.
const { app, BrowserWindow, shell, ipcMain, Menu, dialog } = require("electron");
const path = require("path");
const fs = require("fs");
const os = require("os");

const PAGES = path.join(__dirname, "pages");
let fenetre = null;

if (!app.requestSingleInstanceLock()) app.quit();
app.on("second-instance", () => { if (fenetre) { if (fenetre.isMinimized()) fenetre.restore(); fenetre.focus(); } });

function liensExternes(win) {
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^(https?|mailto|tel|geo):/i.test(url)) shell.openExternal(url).catch(() => {});
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    if (!url.startsWith("file:")) { e.preventDefault(); shell.openExternal(url).catch(() => {}); }
  });
}

function creerFenetre() {
  fenetre = new BrowserWindow({
    width: 1100, height: 820, minWidth: 380, minHeight: 560,
    title: "TANIT-GESS", backgroundColor: "#EEF3F9",
    icon: path.join(__dirname, "pages", "icone-512.png"),
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false },
  });
  liensExternes(fenetre);
  fenetre.loadFile(path.join(PAGES, "index.html"));
}

// Impression : document dans une fenêtre d'aperçu, avec « Imprimer » et « Enregistrer en PDF ».
ipcMain.on("imprimer", async (_e, html, titre) => {
  const nom = titre.replace(/[^\w\- ]+/g, "_").slice(0, 80) || "TANIT-GESS";
  const fichier = path.join(os.tmpdir(), "tanit-gess-" + Date.now() + ".html");
  fs.writeFileSync(fichier, html.replace("<head>", '<head><base href="' + "file:///" + PAGES.replace(/\\/g, "/") + '/"><title>' + nom + "</title>"), "utf8");
  const apercu = new BrowserWindow({ width: 900, height: 1000, title: nom, parent: fenetre, autoHideMenuBar: false });
  liensExternes(apercu);
  apercu.setMenu(Menu.buildFromTemplate([
    { label: "🖨 Imprimer", click: () => apercu.webContents.print({ printBackground: true }) },
    { label: "📄 Enregistrer en PDF", click: async () => {
        const r = await dialog.showSaveDialog(apercu, { defaultPath: path.join(app.getPath("documents"), nom + ".pdf"),
          filters: [{ name: "PDF", extensions: ["pdf"] }] });
        if (r.canceled || !r.filePath) return;
        const pdf = await apercu.webContents.printToPDF({ pageSize: "A4", printBackground: true });
        fs.writeFileSync(r.filePath, pdf);
        shell.openPath(r.filePath);
      } },
    { label: "Fermer", click: () => apercu.close() },
  ]));
  apercu.on("closed", () => fs.rm(fichier, () => {}));
  await apercu.loadFile(fichier);
});

app.whenReady().then(() => {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: "TANIT-GESS", submenu: [
      { label: "Actualiser", accelerator: "F5", click: () => fenetre && fenetre.webContents.executeJavaScript("app.actualiser && app.actualiser()") },
      { label: "Recharger l'application", accelerator: "Ctrl+R", role: "reload" },
      { type: "separator" },
      { label: "Zoom +", role: "zoomIn" }, { label: "Zoom −", role: "zoomOut" }, { label: "Taille normale", role: "resetZoom" },
      { type: "separator" },
      { label: "Quitter", role: "quit" },
    ] },
  ]));
  creerFenetre();
});
app.on("window-all-closed", () => app.quit());
