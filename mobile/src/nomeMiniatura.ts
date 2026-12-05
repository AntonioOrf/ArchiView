export function nomeMiniatura(uri: string): string {
  const percorso = uri.replace(/^file:\/\//, '').replace(/^.*?\/(files|cache)\//, '');
  return `${percorso.replace(/[^A-Za-z0-9.-]/g, '_')}.jpg`;
}
