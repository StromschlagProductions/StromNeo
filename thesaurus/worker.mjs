import { Thesaurus } from './lookup.mjs';

let ready;
async function load() {
  const response = await fetch(new URL('./openthesaurus-de.txt.gz', import.meta.url));
  if (!response.ok) throw Error('OpenThesaurus');
  const bytes = new Uint8Array(await response.arrayBuffer());
  const text = bytes[0] === 31 && bytes[1] === 139
    ? await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text()
    : new TextDecoder().decode(bytes);
  return new Thesaurus(text);
}
self.onmessage = async ({ data: { id, word } }) => {
  try {
    ready ??= load();
    self.postMessage({ id, answer: (await ready).find(word) });
  } catch {
    ready = null;
    self.postMessage({ id });
  }
};
