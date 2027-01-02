// QA instrumentation only. Normal entry, archive codec, worker and analytics.
import { build } from "vite";
import base from "../vite.config.mjs";
await build({
  ...base,
  configFile: false,
  plugins: [
    {
      name: "orders-observer",
      enforce: "pre",
      transform(code, id) {
        if (id.replaceAll("\\", "/").endsWith("/src/renderer/sim/ui/store.ts"))
          return (
            code + "\nwindow.ordersQA={get,watchGame,finishGame,reopen,loadGame,moveOn,openPage};"
          );
      },
    },
    ...base.plugins,
  ],
  build: { ...base.build, outDir: "trials/normal238" },
});
