// RepoQL ships one TypeScript module. Import that whole module for fast tests, with
// just enough of the host to declare the class. The real host runs the fixture suites.
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const host = `
  export class Connector {}
  export class InvalidImport extends Error {}
  export function utf8Size(value) { return Buffer.byteLength(JSON.stringify(value)); }
  export function markdown() { throw new Error('Use rql connector test for rendering'); }
  export const rqlObject = markdown;
`;

export async function loadConnector(path, names) {
  const url = pathToFileURL(path);
  // Separate module instances when comparing the same source with different test exports.
  url.searchParams.set('exports', names.join(','));
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === 'repoql:connector' && context.parentURL === url.href)
        return { url: 'data:text/javascript,' + encodeURIComponent(host), shortCircuit: true };
      return next(specifier, context);
    },
    load(href, context, next) {
      if (href !== url.href) return next(href, context);
      const code = readFileSync(path, 'utf8') + `\nexport { ${names.join(', ')} };\n`;
      return { format: 'module', source: stripTypeScriptTypes(code), shortCircuit: true };
    },
  });
  try { return await import(url.href); }
  finally { hooks.deregister(); }
}
