declare module "*&inline" {
  const url: string;
  export default url;
}
interface ImportMeta {
  glob<T>(
    pattern: string,
    options: { query: string; import: string; eager: true },
  ): Record<string, T>;
}
