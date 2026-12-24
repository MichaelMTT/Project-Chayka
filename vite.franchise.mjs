import base from "./vite.config.mjs";
// Built on its own so the companion's files and style order stay exactly as they were.
export default {
  ...base,
  publicDir: false,
  build: {
    ...base.build,
    outDir: "dist/franchise",
    emptyOutDir: true,
    rollupOptions: { input: ["franchise.html"] },
  },
};
