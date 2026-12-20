'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const directoryModule = require('../src/professionalDirectory');

const root = path.join(__dirname, '..');
const directory = JSON.parse(fs.readFileSync(path.join(root, 'assets', 'professional-directory.json'), 'utf8'));
assert(directory.profiles.length >= 101, `expected at least 64 tax-focused public profiles, found ${directory.profiles.length}`);
assert.strictEqual(new Set(directory.profiles.map((p) => p.slug)).size, directory.profiles.length, 'profile slugs must be unique');
assert.strictEqual(new Set(directory.profiles.map((p) => p.name.toLowerCase())).size, directory.profiles.length, 'profile names must be unique');
assert(directory.profiles.some((p) => p.profile_type === 'firm'), 'directory must contain firm profiles');
assert(directory.profiles.some((p) => p.profile_type === 'individual'), 'directory must contain individual profiles');
assert(directory.profiles.some((p) => /enrolled agent/i.test(p.title || '')), 'directory should include a non-attorney tax professional');
for (const profile of directory.profiles) {
  assert(/^[a-z0-9-]+$/.test(profile.slug), `invalid profile slug ${profile.slug}`);
  assert(/^https:\/\//.test(profile.source_url), `${profile.slug} must use an https official source`);
  assert(/^(?:2026-07-(21|22|24|25|26|27)|2026-08-0(2|3|5|6))$/.test(profile.source_review_date || ''), `${profile.slug} must preserve an approved current public-source review date`);
  assert.strictEqual(profile.claim_status, 'unclaimed', `${profile.slug} must start as unclaimed`);
  assert((profile.focus_areas || []).length > 0, `${profile.slug} needs tax focus areas`);
  assert(require('../src/taxProfessionalCategories').isSupportedCategory(profile.professional_category), `${profile.slug} needs a supported professional category`);
  assert(profile.credential_label, `${profile.slug} needs a neutral credential or professional-type label`);
  assert(/tax|irs|audit|appeal|litigation|collection|return|enrolled agent/i.test([profile.title, profile.summary, ...(profile.focus_areas || [])].join(' ')), `${profile.slug} must remain tax-focused`);
  assert(!profile.email && !profile.phone, `${profile.slug} must not copy direct contact data into the seed`);
  assert(!/best|top-rated|leading expert|guarantee/i.test([profile.title, profile.summary].join(' ')), `${profile.slug} must remain neutral and unranked`);
}
assert.match(directory.directory_notice, /(?:unclaimed profiles|most are unclaimed)/i);
assert.match(directory.directory_notice, /not independently verified/i);
assert.doesNotThrow(() => directoryModule.sanitizeDraft({ name: 'Updated Name', focus_areas: 'IRS audits, Tax litigation', source_url: 'https://example.com/profile' }));
assert.throws(() => directoryModule.sanitizeDraft({ source_url: 'http://example.com' }), /https/i);

const port = 23100 + Math.floor(Math.random() * 300);
const runtimeRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jts-prof-directory-'));
const base = `http://127.0.0.1:${port}`;
const env = { ...process.env, PORT: String(port), NODE_ENV: 'test', PUBLIC_BASE_URL: base, DEFAULT_PUBLIC_BASE_URL: base, JWT_SECRET: 'professional-directory-test-secret-long-enough', ADMIN_TOKEN: 'professional-directory-admin-token', DATA_DIR: path.join(runtimeRoot, 'data'), UPLOAD_DIR: path.join(runtimeRoot, 'uploads'), PRIVILEGED_MFA_REQUIRED: 'false' };
const child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: ['ignore','pipe','pipe'] });
let output = '';
child.stdout.on('data', (chunk) => { output += chunk.toString(); });
child.stderr.on('data', (chunk) => { output += chunk.toString(); });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitForServer() { for (let i=0;i<100;i+=1) { try { const r=await fetch(`${base}/health`); if (r.ok) return; } catch {} await wait(100); } throw new Error(output); }
async function jsonFetch(url, options={}) { const response=await fetch(url, options); const text=await response.text(); let body={}; try { body=text?JSON.parse(text):{}; } catch { body={raw:text}; } return {response,body,text}; }

(async()=>{
  try {
    await waitForServer();
    const list = await jsonFetch(`${base}/api/professional-directory`);
    assert.strictEqual(list.response.status, 200, list.text);
    assert(list.body.profiles.length >= 64);
    assert((list.body.facets.states || []).some((item) => item.code === 'NY' && item.count > 0));
    assert((list.body.facets.services || []).some((item) => item.key === 'tax-litigation' && item.count > 0));
    assert((list.body.facets.categories || []).some((item) => item.key === 'cpa' && item.count > 0));
    assert((list.body.facets.regions || []).some((item) => item.key === 'nyc-metro' && item.count > 0));
    assert(list.body.profiles.every((p) => Array.isArray(p.service_categories)));
    assert(list.body.profiles.every((p) => /^(?:2026-07-(21|22|24|25|26|27)|2026-08-0(2|3|5|6))$/.test(p.source_review_date || '')));
    assert(list.body.profiles.every((p) => p.claim_status === 'unclaimed'));
    const filtered = await jsonFetch(`${base}/api/professional-directory?q=criminal%20tax&type=individual`);
    assert.strictEqual(filtered.response.status, 200);
    assert(filtered.body.profiles.length > 0);
    assert(filtered.body.profiles.every((p) => p.profile_type === 'individual'));
    const serviceFiltered = await jsonFetch(`${base}/api/professional-directory?service=tax-litigation&state=DC`);
    assert.strictEqual(serviceFiltered.response.status, 200);
    assert(serviceFiltered.body.profiles.length > 0);
    assert(serviceFiltered.body.profiles.every((p) => (p.service_categories || []).includes('tax-litigation')));
    assert(serviceFiltered.body.profiles.every((p) => (p.state_codes || []).includes('DC')));
    const categoryRegionFiltered = await jsonFetch(`${base}/api/professional-directory?category=cpa&region=nyc-metro`);
    assert.strictEqual(categoryRegionFiltered.response.status, 200);
    assert(categoryRegionFiltered.body.profiles.length >= 5);
    assert(categoryRegionFiltered.body.profiles.every((p) => p.professional_category === 'cpa'));
    assert(categoryRegionFiltered.body.profiles.every((p) => (p.listed_regions || []).includes('nyc-metro')));
    const roth = await jsonFetch(`${base}/api/professional-directory/lance-e-rothenberg`);
    assert.strictEqual(roth.response.status, 200);
    assert.strictEqual(roth.body.profile.name, 'Lance E. Rothenberg');
    assert.strictEqual(roth.body.profile.claim_status, 'unclaimed');
        const profile = await jsonFetch(`${base}/api/professional-directory/frank-agostino`);
    assert.strictEqual(profile.response.status, 200);
    assert.strictEqual(profile.body.profile.name, 'Frank Agostino');
    assert.strictEqual(profile.body.profile.claim_status, 'unclaimed');
    const correctionTooShort = await jsonFetch(`${base}/api/professional-directory/frank-agostino/correction-request`, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({request_type:'correction',explanation:'Too short',accuracy_acknowledgment:'yes'}) });
    assert.strictEqual(correctionTooShort.response.status, 400);
    const correction = await jsonFetch(`${base}/api/professional-directory/frank-agostino/correction-request`, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({request_type:'outdated-source',relationship:'Member of the public',source_url:'https://kostelanetz.com/our-people/frank-agostino',explanation:'The source review date should be checked against the current public professional page.',contact_email:'reviewer@example.test',accuracy_acknowledgment:'yes'}) });
    assert.strictEqual(correction.response.status, 200, correction.text);
    assert.match(correction.body.request.id, /^ppcorr_/);
    assert.strictEqual(correction.body.request.status, 'new');
    const operations = await jsonFetch(`${base}/api/staff/professional-profile-operations`, { headers:{'x-admin-token':env.ADMIN_TOKEN} });
    assert.strictEqual(operations.response.status, 200, operations.text);
    assert(operations.body.corrections.some((item) => item.id === correction.body.request.id));
    const sourceReviewByToken = await jsonFetch(`${base}/api/admin/professional-directory/frank-agostino/source-review`, { method:'POST', headers:{'Content-Type':'application/json','x-admin-token':env.ADMIN_TOKEN}, body:JSON.stringify({status:'current',source_url:'https://kostelanetz.com/our-people/frank-agostino'}) });
    assert.notStrictEqual(sourceReviewByToken.response.status, 200, 'admin token alone must not record a source review without an authenticated owner session');
    const credentialByToken = await jsonFetch(`${base}/api/admin/professional-directory/frank-agostino/credential-review`, { method:'POST', headers:{'Content-Type':'application/json','x-admin-token':env.ADMIN_TOKEN}, body:JSON.stringify({status:'confirmed',source_url:'https://example.gov/credential'}) });
    assert.notStrictEqual(credentialByToken.response.status, 200, 'admin token alone must not publish a credential review without an authenticated owner session');

    const missing = await jsonFetch(`${base}/api/professional-directory/not-real`);
    assert.strictEqual(missing.response.status, 404);

    const protectedPage = await fetch(`${base}/professional-profile-dashboard.html`, { redirect: 'manual' });
    assert.strictEqual(protectedPage.status, 302);
    assert.match(protectedPage.headers.get('location') || '', /signin\.html/);

    const unauthClaim = await jsonFetch(`${base}/api/professional-directory/frank-agostino/claim-request`, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({relationship:'profile-subject',accuracy_acknowledgment:'yes'}) });
    assert.strictEqual(unauthClaim.response.status, 401);

    const signup = await jsonFetch(`${base}/api/signup`, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({name:'Profile Claimant',email:'claimant@example.test',password:'StrongPass123!'}) });
    assert.strictEqual(signup.response.status, 200, signup.text);
    const cookie = String(signup.response.headers.get('set-cookie') || '').split(';')[0];
    const claim = await jsonFetch(`${base}/api/professional-directory/frank-agostino/claim-request`, { method:'POST', headers:{'Content-Type':'application/json','Cookie':cookie}, body:JSON.stringify({relationship:'profile-subject',website:'https://kostelanetz.com/our-people/frank-agostino',explanation:'Synthetic test claim.',accuracy_acknowledgment:'yes'}) });
    assert.strictEqual(claim.response.status, 200, claim.text);
    assert.strictEqual(claim.body.claim.status, 'pending');

    const stillUnclaimed = await jsonFetch(`${base}/api/professional-directory/frank-agostino`);
    assert.strictEqual(stillUnclaimed.body.profile.claim_status, 'unclaimed', 'claim request must not change public profile automatically');

    const draft = await jsonFetch(`${base}/api/professional-directory/frank-agostino/draft`, { method:'POST', headers:{'Content-Type':'application/json','Cookie':cookie}, body:JSON.stringify({title:'Counsel',summary:'Synthetic proposed update for testing only.',focus_areas:'Tax controversy, IRS disputes',source_url:'https://kostelanetz.com/our-people/frank-agostino',secondary_source_url:'https://kostelanetz.com/'}) });
    assert.strictEqual(draft.response.status, 200, draft.text);
    assert.strictEqual(draft.body.draft.status, 'submitted');

    const mine = await jsonFetch(`${base}/api/professional-profile/me`, { headers:{'Cookie':cookie} });
    assert.strictEqual(mine.response.status, 200);
    assert.strictEqual(mine.body.claims.length, 1);
    assert.strictEqual(mine.body.drafts.length, 1);

    const publishByToken = await jsonFetch(`${base}/api/admin/professional-directory/frank-agostino/publish`, { method:'POST', headers:{'Content-Type':'application/json','x-admin-token':env.ADMIN_TOKEN}, body:JSON.stringify({owner_approval:true}) });
    assert.notStrictEqual(publishByToken.response.status, 200, 'admin token alone must not bypass checks and step-up safeguards');
    const finalProfile = await jsonFetch(`${base}/api/professional-directory/frank-agostino`);
    assert.strictEqual(finalProfile.body.profile.claim_status, 'unclaimed');

    console.log(`Justice Tax Solutions professional directory passed with ${directory.profiles.length} official-source tax profiles, claim controls, protected account tools, and fail-closed publication.`);
  } finally {
    child.kill('SIGTERM');
    await Promise.race([new Promise((resolve)=>child.once('exit',resolve)), wait(1500)]);
    try { fs.rmSync(runtimeRoot,{recursive:true,force:true}); } catch {}
  }
})().catch((error)=>{ console.error(error.stack||error); console.error(output); child.kill('SIGKILL'); process.exit(1); });
