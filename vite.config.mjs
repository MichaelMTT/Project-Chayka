import tailwind from "@tailwindcss/vite";
// Fonts stay separate files because the page's security policy blocks inline ones.
export default {
  base: "./",
  plugins: [tailwind()],
  publicDir: false,
  build: {
    outDir: "dist/franchise",
    emptyOutDir: true,
    rollupOptions: { input: ["franchise.html"] },
    assetsInlineLimit: (file) => (/\.woff2?$/.test(file) ? false : undefined),
  },
};
