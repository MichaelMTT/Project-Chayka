import { job } from "./transport238.mts";
self.onmessage = async ({ data }) => {
  try {
    self.postMessage(await job(data));
  } catch (e) {
    self.postMessage({ error: String(e) });
  }
};
