// frontend/tests/esm-extension-loader.mjs
// Minimal ESM resolve hook that appends ".js" to relative, extension-less
// specifiers. The frontend is built with Vite, which resolves such imports,
// but Node's native ESM resolver does not — this lets us unit-test the modules
// directly under `node --test` without changing source files.
export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith('.') && !/\.[a-z0-9]+$/i.test(specifier.split('/').pop())) {
    try {
      return await nextResolve(specifier + '.js', context);
    } catch {
      /* fall back to default resolution */
    }
  }
  return nextResolve(specifier, context);
}
