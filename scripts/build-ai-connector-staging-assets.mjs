import fs from 'node:fs/promises';
const files = [
  'ai-connector.html', 'ai-connector-info.html', 'ai-connector-support.html',
  'ai-connector-privacy.html', 'ai-connector-terms.html',
  'assets/ai-connector.js', 'assets/ai-connector.css', 'assets/ai-connector-login.js',
  'assets/ai-connector-admin.js', 'assets/ai-connector-admin.css',
  'assets/ai-connector-device.js', 'assets/ai-connector-finance-contract.js',
  'assets/ai-connector-documents.css', 'assets/logos/arbor-vitae-founder-20260917-640.webp'
];
const types = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', webp: 'image/webp' };
const assets = {};
for (const file of files) {
  const bytes = await fs.readFile('public/' + file);
  assets['/' + file] = { body: bytes.toString('base64'), type: types[file.split('.').pop()] };
}
await fs.mkdir('qa-local', { recursive: true });
await fs.writeFile('qa-local/connector-staging-assets.generated.js', 'export default ' + JSON.stringify(assets) + ';\n');
console.log(`Bundled ${files.length} connector staging assets; no static-asset upload session required.`);
