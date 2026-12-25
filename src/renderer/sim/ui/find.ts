const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

/** Whether a name contains what was typed, whatever the accents and capitals */
export const matches = (s: string, q: string) => plain(s).includes(plain(q));
