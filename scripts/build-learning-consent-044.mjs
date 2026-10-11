import fs from 'node:fs/promises';

const source = (await fs.readFile(new URL('../docs/consent-package-044/CONSENT_FINAL.md', import.meta.url), 'utf8')).replace(/\r\n/g, '\n');
const text = source.split('## Naskah yang ditampilkan\n')[1].split('\n## Checkbox persetujuan')[0].trim()
  .replace('Persetujuan Penggunaan Encephalon', 'Persetujuan Penggunaan Encephalon dan Thalamus')
  .replace('layanan Encephalon dalam ekosistem', 'layanan Encephalon dan Thalamus dalam ekosistem')
  .replace('akses layanan Encephalon yang memerlukan persetujuan', 'akses layanan Encephalon dan Thalamus yang memerlukan persetujuan');
const affirmations = [...source.matchAll(/^- \*\*(C[1-4]) — ([^*]+):\*\* (.+)$/gm)].map(([, id, title, label]) => ({id, title, label}));
if (affirmations.length !== 4 || !text.includes('### 5. Pilihan persetujuan')) throw Error('Incomplete canonical consent');
const payment = source.split('## Teks ringkas sebelum pembayaran\n')[1].split('\nTautan pendamping:')[0].trim().replace(/^> /, '');
const document = {version:'learning-general-consent-v1.0.0',date:'2026-10-11',title:'Persetujuan Penggunaan Encephalon dan Thalamus',scope:['encephalon','thalamus'],text,affirmations,payment};
await fs.writeFile(new URL('../public/assets/learning-consent-v1.json', import.meta.url), JSON.stringify(document, null, 2)+'\n');
console.log('Canonical shared consent built from approved source and Founder scope correction');
