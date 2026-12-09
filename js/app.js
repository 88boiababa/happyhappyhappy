import { loadSprites } from "./race-draw.js";
import { startApp } from "./ui.js";

const mount = document.getElementById("app");
startApp(mount);
loadSprites().catch((err) => {
  console.error(err);
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}
