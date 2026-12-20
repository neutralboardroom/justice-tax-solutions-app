const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const directory = require('../assets/professional-directory.json');
const links = require('../assets/professional-firm-links.json');
const receipt = require('../PROFILE_GROWTH_RECEIPT.json');
const expected = ["stephen-j-talkowsky", "zsia-rosmarin", "david-j-poillucci", "james-a-bartek", "thomas-girone", "marcus-dyer", "kimberlee-s-p-murphy", "edward-g-o-connell", "marina-gentile", "ted-nappi", "tyler-collins", "daniel-mayo", "brian-t-lovett", "lynn-m-mucenski-keck", "rebecca-stidham", "jonathan-weinberg", "paul-helderman", "michael-oates", "hal-r-terr", "alfred-j-la-rosa", "bee-tan", "matthew-walsh", "israel-tannenbaum", "donna-nevolo", "daniel-krolikowski"];
assert.strictEqual(directory.version, '0.1.149');
assert.strictEqual(directory.profiles.length, 852);
assert.strictEqual(directory.profiles.filter(p => p.profile_type === 'individual').length, 729);
assert.strictEqual(directory.profiles.filter(p => p.profile_type !== 'individual').length, 123);
assert.strictEqual(links.links.length, 709);
assert(directory.profiles.some(p => p.slug === 'withum' && p.profile_type === 'firm'));
const names = new Set(), slugs = new Set();
for (const p of directory.profiles) { const n=String(p.name).toLowerCase().replace(/[^a-z0-9]/g,''); assert(!names.has(n), `duplicate normalized name: ${p.name}`); names.add(n); assert(!slugs.has(p.slug), `duplicate slug: ${p.slug}`); slugs.add(p.slug); }
for (const slug of expected) { const p=directory.profiles.find(x=>x.slug===slug); assert(p && p.profile_type==='individual' && p.build_added_version==='0.1.149'); assert.strictEqual(p.claim_status,'unclaimed'); assert.strictEqual(p.automatic_publication,false); assert(fs.existsSync(path.join(root,'public','professionals',`${slug}.html`))); assert(fs.existsSync(path.join(root,'public','es','profesionales',`${slug}.html`))); }
assert.strictEqual(links.links.filter(x=>x.build_added_version==='0.1.149').length,25);
assert.strictEqual(receipt.acceptedNewIndividuals,25); assert.strictEqual(receipt.targetStatus,'MET'); assert.strictEqual(receipt.floorStatus,'MET'); assert.strictEqual(receipt.result,'PASS');
for (const p of directory.profiles.filter(x=>x.profile_type==='individual')) { for(const rel of [`public/professionals/${p.slug}.html`,`public/es/profesionales/${p.slug}.html`]) { const h=fs.readFileSync(path.join(root,rel),'utf8'); assert(h.includes('rel="canonical"')); assert(h.includes('hreflang="en"')); assert(h.includes('hreflang="es"')); assert(h.includes(p.source_url.replace(/&/g,'&amp;'))); assert(/unclaimed|no ha sido reclamado/.test(h)); } }
const source=fs.readFileSync(path.join(root,'src','professionalDirectory.js'),'utf8'); assert(source.includes("profile.profile_type === 'individual'"));
console.log('V30 individual-first profile growth and canonical page checks passed');
