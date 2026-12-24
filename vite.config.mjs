import tailwind from '@tailwindcss/vite'
// Fonts stay separate files because the page's security policy blocks inline ones.
export default {base:'./',plugins:[tailwind()],build:{rollupOptions:{input:["index.html","match.html","franchise.html"]},assetsInlineLimit:(file)=>/\.woff2?$/.test(file)?false:undefined}}
