import { existsSync } from "node:fs";
import { defineConfig } from "vite";

const styles = {
  "Full body": ["full.json", "Standing.png", "Rest.png"],
  Rig: ["miori.png", "pose.json"],
  Layered: ["layered.json", "pet-atlas.png"],
  Chibi: [],
  Portrait: ["miori.png"],
};
const available = Object.keys(styles).filter(style =>
  styles[style].every(file => existsSync("public/" + file))
);
export default defineConfig({
  define: {
    __MIORI_STYLES__: JSON.stringify(available),
    __MIORI_NIGHT__: JSON.stringify(existsSync("public/night.png")),
  },
});
