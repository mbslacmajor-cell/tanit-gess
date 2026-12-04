// Pont entre la page et Windows : impression / PDF native.
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("TanitNatif", {
  imprimer: (html, titre) => ipcRenderer.send("imprimer", String(html || ""), String(titre || "TANIT-GESS")),
});
