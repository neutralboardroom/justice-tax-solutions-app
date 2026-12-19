const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  CopyObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand
} = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const store = require('./storage');
const { sanitizeFileName } = require('./documentValidation');

function envTrue(name, env = process.env) {
  return String(env[name] || '').toLowerCase() === 'true';
}

function encryptionKey(env = process.env) {
  const raw = String(env.DOCUMENT_ENCRYPTION_KEY || env.JWT_SECRET || '');
  if (String(env.NODE_ENV || '').toLowerCase() === 'production' && raw.length < 32) {
    throw new Error('DOCUMENT_ENCRYPTION_KEY must contain at least 32 characters in production.');
  }
  return crypto.createHash('sha256').update(raw || 'development-only-document-key').digest();
}

function encryptBuffer(buffer, env = process.env) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(env), iv);
  const ciphertext = Buffer.concat([cipher.update(buffer), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([Buffer.from('JTSENC1'), iv, tag, ciphertext]);
}

function decryptBuffer(payload, env = process.env) {
  const prefix = payload.subarray(0, 7).toString('ascii');
  if (prefix !== 'JTSENC1') throw new Error('Encrypted document header is invalid.');
  const iv = payload.subarray(7, 19);
  const tag = payload.subarray(19, 35);
  const ciphertext = payload.subarray(35);
  const decipher = crypto.createDecipheriv('aes-256-gcm', encryptionKey(env), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

function selectedProvider(env = process.env) {
  const requested = String(env.DOCUMENT_STORAGE_PROVIDER || 'encrypted-local').toLowerCase();
  if (['s3', 's3-private'].includes(requested)) return 's3';
  if (['r2', 'r2-private'].includes(requested)) return 'r2';
  return 'encrypted-local';
}

function s3Configuration(env = process.env) {
  const provider = selectedProvider(env);
  if (!['s3', 'r2'].includes(provider)) return null;
  const bucket = provider === 'r2' ? String(env.R2_BUCKET || '') : String(env.S3_BUCKET || '');
  if (!bucket) throw new Error(`${provider.toUpperCase()} bucket is not configured.`);
  const config = {
    region: provider === 'r2' ? 'auto' : String(env.AWS_REGION || 'us-east-1')
  };
  if (provider === 'r2') {
    if (!env.R2_ACCOUNT_ID || !env.R2_ACCESS_KEY_ID || !env.R2_SECRET_ACCESS_KEY) throw new Error('R2 account and access credentials are incomplete.');
    config.endpoint = String(env.R2_ENDPOINT || `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`);
    config.credentials = { accessKeyId: String(env.R2_ACCESS_KEY_ID), secretAccessKey: String(env.R2_SECRET_ACCESS_KEY) };
  } else if (env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY) {
    config.credentials = { accessKeyId: String(env.AWS_ACCESS_KEY_ID), secretAccessKey: String(env.AWS_SECRET_ACCESS_KEY) };
  }
  return { provider, bucket, client: new S3Client(config) };
}

function safeCaseSegment(caseId = '') {
  return String(caseId || 'unassigned').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100) || 'unassigned';
}

function objectKey(stage, caseId, documentId, originalName) {
  const safeName = sanitizeFileName(originalName || 'document.bin');
  return `${stage}/${safeCaseSegment(caseId)}/${documentId}-${safeName}.enc`;
}

async function streamToBuffer(stream) {
  if (!stream) return Buffer.alloc(0);
  if (Buffer.isBuffer(stream)) return stream;
  const chunks = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}

async function putQuarantinedObject({ caseId, file, validation, uploadMode = 'blocked', env = process.env } = {}) {
  if (!file || !Buffer.isBuffer(file.buffer)) throw new Error('Upload buffer is required.');
  const provider = selectedProvider(env);
  const documentId = store.randomId('doc');
  const encryptedPayload = encryptBuffer(file.buffer, env);
  const key = objectKey('quarantine', caseId, documentId, file.originalname);
  let localPath = '';
  let bucket = '';

  if (provider === 'encrypted-local') {
    const folder = path.join(store.UPLOAD_DIR, 'quarantine', safeCaseSegment(caseId));
    fs.mkdirSync(folder, { recursive: true });
    localPath = path.join(folder, path.basename(key));
    fs.writeFileSync(localPath, encryptedPayload, { mode: 0o600 });
  } else {
    const s3 = s3Configuration(env);
    bucket = s3.bucket;
    await s3.client.send(new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: encryptedPayload,
      ContentType: 'application/octet-stream',
      ServerSideEncryption: provider === 's3' ? (env.S3_KMS_KEY_ID ? 'aws:kms' : 'AES256') : undefined,
      SSEKMSKeyId: provider === 's3' && env.S3_KMS_KEY_ID ? String(env.S3_KMS_KEY_ID) : undefined,
      Metadata: {
        caseid: safeCaseSegment(caseId),
        documentid: documentId,
        sha256: String(validation.sha256 || ''),
        state: 'quarantined'
      }
    }));
  }

  return store.insert('documents', {
    id: documentId,
    case_id: caseId,
    source_type: 'user_upload',
    original_name: file.originalname,
    safe_original_name: sanitizeFileName(file.originalname),
    mime_type: validation.detected_mime_type || file.mimetype,
    claimed_mime_type: validation.claimed_mime_type || file.mimetype,
    size_bytes: file.buffer.length,
    sha256: validation.sha256,
    encrypted: true,
    encryption: 'aes-256-gcm-client-side-v1',
    storage_provider: provider,
    storage_bucket: bucket,
    storage_key: provider === 'encrypted-local' ? '' : key,
    storage_path: localPath,
    storage_stage: 'quarantine',
    document_state: 'quarantined',
    quarantine_status: 'quarantined',
    malware_scan_status: 'pending',
    validation_status: validation.status,
    validation_warnings: validation.warnings || [],
    upload_mode: uploadMode,
    retention_status: 'active',
    public_note: 'Document received and quarantined. It is not available for staff review until required safety checks pass.'
  });
}

async function getEncryptedPayload(document, env = process.env) {
  if (!document) throw new Error('Document record is required.');
  if (document.storage_provider === 'encrypted-local') {
    if (!document.storage_path || !fs.existsSync(document.storage_path)) throw new Error('Encrypted local object is missing.');
    return fs.readFileSync(document.storage_path);
  }
  const s3 = s3Configuration(env);
  if (!s3 || !document.storage_key) throw new Error('Private object storage reference is incomplete.');
  const result = await s3.client.send(new GetObjectCommand({ Bucket: document.storage_bucket || s3.bucket, Key: document.storage_key }));
  return streamToBuffer(result.Body);
}

async function getPlaintextObject(document, { allowQuarantine = false, env = process.env } = {}) {
  if (!document) throw new Error('Document record is required.');
  if (!allowQuarantine && document.source_type === 'user_upload' && String(document.malware_scan_status || '') !== 'clean') {
    throw new Error('Document remains quarantined until malware scanning returns a clean result.');
  }
  const payload = await getEncryptedPayload(document, env);
  return decryptBuffer(payload, env);
}

async function promoteCleanObject(document, env = process.env) {
  if (!document) throw new Error('Document record is required.');
  if (String(document.malware_scan_status || '') !== 'clean') throw new Error('Only malware-clean documents may leave quarantine.');
  if (document.storage_stage === 'clean') return document;
  if (document.storage_provider === 'encrypted-local') {
    const folder = path.join(store.UPLOAD_DIR, 'clean', safeCaseSegment(document.case_id));
    fs.mkdirSync(folder, { recursive: true });
    const destination = path.join(folder, path.basename(document.storage_path || `${document.id}.enc`));
    fs.renameSync(document.storage_path, destination);
    return store.update('documents', document.id, {
      storage_path: destination,
      storage_stage: 'clean',
      quarantine_status: 'released_clean',
      document_state: 'clean'
    });
  }
  const s3 = s3Configuration(env);
  const cleanKey = String(document.storage_key || '').replace(/^quarantine\//, 'clean/');
  await s3.client.send(new CopyObjectCommand({
    Bucket: document.storage_bucket || s3.bucket,
    Key: cleanKey,
    CopySource: `${document.storage_bucket || s3.bucket}/${encodeURIComponent(document.storage_key).replace(/%2F/g, '/')}`,
    MetadataDirective: 'REPLACE',
    Metadata: { caseid: safeCaseSegment(document.case_id), documentid: document.id, sha256: document.sha256 || '', state: 'clean' },
    ServerSideEncryption: document.storage_provider === 's3' ? (env.S3_KMS_KEY_ID ? 'aws:kms' : 'AES256') : undefined,
    SSEKMSKeyId: document.storage_provider === 's3' && env.S3_KMS_KEY_ID ? String(env.S3_KMS_KEY_ID) : undefined
  }));
  await s3.client.send(new DeleteObjectCommand({ Bucket: document.storage_bucket || s3.bucket, Key: document.storage_key }));
  return store.update('documents', document.id, {
    storage_key: cleanKey,
    storage_stage: 'clean',
    quarantine_status: 'released_clean',
    document_state: 'clean'
  });
}

async function rejectObject(document, reason = 'security_rejected', env = process.env) {
  if (!document) return null;
  return store.update('documents', document.id, {
    document_state: 'security_rejected',
    quarantine_status: 'rejected',
    malware_scan_status: String(document.malware_scan_status || '') === 'infected' ? 'infected' : 'rejected',
    security_rejection_reason: String(reason || 'security_rejected').slice(0, 300),
    staff_access_allowed: false
  });
}

async function deleteObject(document, env = process.env) {
  if (!document) return false;
  if (document.storage_provider === 'encrypted-local') {
    if (document.storage_path && fs.existsSync(document.storage_path)) fs.rmSync(document.storage_path, { force: true });
  } else if (document.storage_key) {
    const s3 = s3Configuration(env);
    await s3.client.send(new DeleteObjectCommand({ Bucket: document.storage_bucket || s3.bucket, Key: document.storage_key }));
  }
  store.update('documents', document.id, { deleted_at: new Date().toISOString(), retention_status: 'deleted', document_state: 'deleted' });
  return true;
}

async function verifyObjectExists(document, env = process.env) {
  if (document.storage_provider === 'encrypted-local') return Boolean(document.storage_path && fs.existsSync(document.storage_path));
  const s3 = s3Configuration(env);
  try {
    await s3.client.send(new HeadObjectCommand({ Bucket: document.storage_bucket || s3.bucket, Key: document.storage_key }));
    return true;
  } catch {
    return false;
  }
}

async function signEncryptedDownload(document, { expiresInSeconds = 120, env = process.env } = {}) {
  if (!document || !['s3', 'r2'].includes(document.storage_provider)) return null;
  if (String(document.malware_scan_status || '') !== 'clean') throw new Error('Only malware-clean documents may receive download access.');
  const s3 = s3Configuration(env);
  return getSignedUrl(s3.client, new GetObjectCommand({ Bucket: document.storage_bucket || s3.bucket, Key: document.storage_key }), { expiresIn: Math.min(300, Math.max(30, Number(expiresInSeconds || 120))) });
}

function storageReadiness(env = process.env) {
  const provider = selectedProvider(env);
  const localPersistent = provider === 'encrypted-local'
    && Boolean(env.DATA_DIR && env.UPLOAD_DIR)
    && !String(env.UPLOAD_DIR || '').includes('/app/')
    && envTrue('PERSISTENT_DISK_CONFIRMED', env);
  let configured = localPersistent;
  const blockers = [];
  if (provider === 's3') {
    configured = Boolean(env.S3_BUCKET && env.AWS_REGION && (env.AWS_ACCESS_KEY_ID || env.AWS_WEB_IDENTITY_TOKEN_FILE || env.AWS_CONTAINER_CREDENTIALS_RELATIVE_URI));
    if (!configured) blockers.push('S3 bucket, region, and a secure AWS credential mechanism are required.');
  } else if (provider === 'r2') {
    configured = Boolean(env.R2_BUCKET && env.R2_ACCOUNT_ID && env.R2_ACCESS_KEY_ID && env.R2_SECRET_ACCESS_KEY);
    if (!configured) blockers.push('R2 bucket, account ID, and access credentials are required.');
  } else if (!localPersistent) {
    blockers.push('Encrypted local storage is development-only unless a paid persistent disk is attached and PERSISTENT_DISK_CONFIRMED=true.');
  }
  return {
    provider,
    configured_for_controlled_live_use: configured,
    client_side_encryption: true,
    quarantine_prefix: provider === 'encrypted-local' ? path.join(store.UPLOAD_DIR, 'quarantine') : 'quarantine/',
    clean_prefix: provider === 'encrypted-local' ? path.join(store.UPLOAD_DIR, 'clean') : 'clean/',
    blockers
  };
}

module.exports = {
  selectedProvider,
  storageReadiness,
  encryptBuffer,
  decryptBuffer,
  putQuarantinedObject,
  getPlaintextObject,
  promoteCleanObject,
  rejectObject,
  deleteObject,
  verifyObjectExists,
  signEncryptedDownload
};
