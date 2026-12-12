/**
 * Give every product without a barcode a made-up 12-digit UPC-A, with the
 * last 4 digits unique across the catalog (shoppers tell similar items apart
 * by those last 4). Idempotent: products that already have a barcode are
 * skipped. Plain REST fetch because node-appwrite breaks on Node 26.
 *
 *   node scripts/addProductBarcodes.js          # dry run
 *   node scripts/addProductBarcodes.js --yes    # write
 */
const fs = require('fs');
const env = Object.fromEntries(
  fs.readFileSync('.env', 'utf8').split('\n')
    .filter((l) => l.includes('=') && !l.startsWith('#'))
    .map((l) => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^['"]|['"]$/g, '')]; })
);
const H = { 'X-Appwrite-Project': env.APPWRITE_PROJECT_ID, 'X-Appwrite-Key': env.APPWRITE_API_KEY, 'Content-Type': 'application/json' };
const URL = `${env.APPWRITE_ENDPOINT}/databases/${env.APPWRITE_DATABASE_ID}/collections/${env.APPWRITE_PRODUCTS_COLLECTION_ID}/documents`;

const checkDigit = (d11) => {
  const odd = [0, 2, 4, 6, 8, 10].reduce((s, i) => s + +d11[i], 0);
  const even = [1, 3, 5, 7, 9].reduce((s, i) => s + +d11[i], 0);
  return (10 - ((odd * 3 + even) % 10)) % 10;
};
const rand = (n) => String(Math.floor(Math.random() * 10 ** n)).padStart(n, '0');

(async () => {
  const q = (v) => `queries[0]=${encodeURIComponent(JSON.stringify({ method: 'limit', values: [v] }))}`;
  const docs = (await (await fetch(`${URL}?${q(500)}`, { headers: H })).json()).documents;
  const taken = new Set(docs.filter((p) => p.barcode).map((p) => p.barcode.slice(-4)));
  const todo = docs.filter((p) => !p.barcode);
  const write = process.argv.includes('--yes');
  for (const p of todo) {
    let code;
    do { const d11 = rand(11); code = d11 + checkDigit(d11); } while (taken.has(code.slice(-4)));
    taken.add(code.slice(-4));
    if (write) {
      const r = await fetch(`${URL}/${p.$id}`, { method: 'PATCH', headers: H, body: JSON.stringify({ data: { barcode: code } }) });
      if (!r.ok) console.log('FAILED', p.name, (await r.json()).message);
    }
    console.log(write ? 'set' : 'would set', code, p.name);
  }
  console.log(`${todo.length} of ${docs.length} products ${write ? 'updated' : 'need a barcode (dry run)'}`);
})();
