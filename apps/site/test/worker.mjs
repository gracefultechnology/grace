import fs from 'node:fs';
import {onTestFinished} from 'vitest';
import {Miniflare, convertV4MiniflareOptions} from 'miniflare';

const site = new URL('../', import.meta.url);
export const wrangler = JSON.parse(fs.readFileSync(new URL('wrangler.jsonc', site), 'utf8').replace(/^\s*\/\/.*$/gm, ''));
const entry = new URL(wrangler.main, site);
const modules = [entry, ...fs.readdirSync(new URL('./', entry)).filter(file => file.endsWith('.js')).sort().map(file => new URL(file, entry))]
  .filter((url, i) => i === 0 || url.href !== entry.href)
  .map(url => ({type:'ESModule', path:url.pathname}));

export function startWorker(bindings, {log, ...options} = {}) {
  const worker = new Miniflare(convertV4MiniflareOptions({log, workers:[{
    modules, compatibilityDate:wrangler.compatibility_date, d1Databases:['DB'], bindings, ...options,
  }]}));
  onTestFinished(() => worker.dispose());
  return worker;
}

export async function applyMigrations(db) {
  const migrations = new URL(`${wrangler.d1_databases[0].migrations_dir}/`, site);
  for (const file of fs.readdirSync(migrations).filter(file => file.endsWith('.sql')).sort()) {
    const sql = fs.readFileSync(new URL(file, migrations), 'utf8');
    await db.exec(sql.replace(/--[^\n]*/g, '').replace(/\n/g, ' ').replace(/;/g, ';\n'));
  }
}
