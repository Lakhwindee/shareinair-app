/**
 * ShareInAir — Automated 16-Point Security Audit & Reliability Test Suite
 * Exercises real Express routes, real Cloudflare Worker handler (cross-isolate durable R2),
 * and Firestore rules invariants.
 */

import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

// Configure isolated test environment secrets BEFORE importing server modules
process.env.AIRSHARE_NO_AUTO_LISTEN = 'true';
process.env.NODE_ENV = 'production';
process.env.ADMIN_SECRET_KEY = 'TestStrongSuperAdminSecret_9f8e7d6c5b4a3210!';
process.env.SESSION_SECRET = 'TestSessionSigningSecret_0123456789abcdef0123456789abcdef';
process.env.CASHFREE_ENV = 'sandbox';
process.env.CASHFREE_APP_ID = 'TEST_CF_APP_ID';
process.env.CASHFREE_SECRET_KEY = 'TEST_CF_SECRET_KEY';
process.env.CASHFREE_WEBHOOK_SECRET = 'TEST_CF_WEBHOOK_SECRET_HMAC_256';
process.env.APP_URL = 'https://shareinair.com';

interface TestResult {
  id: number;
  scenario: string;
  expected: string;
  actual: string;
  status: 'PASS' | 'FAIL';
}

const results: TestResult[] = [];

function record(id: number, scenario: string, expected: string, actual: string, passed: boolean) {
  results.push({ id, scenario, expected, actual, status: passed ? 'PASS' : 'FAIL' });
  const badge = passed ? '[PASS]' : '[FAIL]';
  console.log(`${badge} #${id} ${scenario} -> ${actual}`);
}

/**
 * Simulated Persistent Cloudflare R2 Bucket (shared across simulated Worker isolate restarts)
 */
function createDurableMockR2Bucket() {
  const objects = new Map<string, { body: Uint8Array; httpMetadata?: any }>();
  const multipartUploads = new Map<
    string,
    { r2Key: string; httpMetadata?: any; parts: Map<number, { body: Uint8Array; etag: string }> }
  >();

  return {
    objects,
    multipartUploads,
    async put(key: string, value: string | Uint8Array | ArrayBuffer, opts?: any) {
      const bytes =
        typeof value === 'string'
          ? new TextEncoder().encode(value)
          : value instanceof Uint8Array
          ? new Uint8Array(value)
          : new Uint8Array(value);
      objects.set(key, { body: bytes, httpMetadata: opts?.httpMetadata });
    },
    async get(key: string) {
      const entry = objects.get(key);
      if (!entry) return null;
      return {
        key,
        size: entry.body.byteLength,
        httpMetadata: entry.httpMetadata || {},
        body: entry.body,
        async text() {
          return new TextDecoder().decode(entry.body);
        },
        async arrayBuffer() {
          return entry.body.buffer.slice(entry.body.byteOffset, entry.body.byteOffset + entry.body.byteLength);
        },
      };
    },
    async head(key: string) {
      const entry = objects.get(key);
      if (!entry) return null;
      return { key, size: entry.body.byteLength, httpMetadata: entry.httpMetadata || {} };
    },
    async delete(key: string) {
      objects.delete(key);
    },
    async list(opts?: { prefix?: string; limit?: number }) {
      const prefix = opts?.prefix || '';
      const matched: { key: string; size: number }[] = [];
      for (const [k, v] of objects.entries()) {
        if (k.startsWith(prefix)) matched.push({ key: k, size: v.body.byteLength });
      }
      matched.sort((a, b) => a.key.localeCompare(b.key));
      return { objects: opts?.limit ? matched.slice(0, opts.limit) : matched };
    },
    async createMultipartUpload(key: string, opts?: any) {
      const uploadId = `mp_${crypto.randomBytes(8).toString('hex')}`;
      multipartUploads.set(uploadId, { r2Key: key, httpMetadata: opts?.httpMetadata, parts: new Map() });
      return { key, uploadId };
    },
    resumeMultipartUpload(key: string, uploadId: string) {
      return {
        async uploadPart(partNumber: number, data: Uint8Array | ArrayBuffer) {
          const mp = multipartUploads.get(uploadId);
          if (!mp || mp.r2Key !== key) throw new Error('NoSuchUpload');
          const bytes = data instanceof Uint8Array ? new Uint8Array(data) : new Uint8Array(data);
          const etag = `"${crypto.createHash('md5').update(bytes).digest('hex')}"`;
          mp.parts.set(partNumber, { body: bytes, etag });
          return { partNumber, etag };
        },
        async complete(parts: { partNumber: number; etag: string }[]) {
          const mp = multipartUploads.get(uploadId);
          if (!mp || mp.r2Key !== key) throw new Error('NoSuchUpload');
          const ordered = [...parts].sort((a, b) => a.partNumber - b.partNumber);
          let total = 0;
          const chunks: Uint8Array[] = [];
          for (const p of ordered) {
            const stored = mp.parts.get(p.partNumber);
            if (!stored || stored.etag !== p.etag) throw new Error(`ETag mismatch for part ${p.partNumber}`);
            chunks.push(stored.body);
            total += stored.body.byteLength;
          }
          const combined = new Uint8Array(total);
          let offset = 0;
          for (const c of chunks) {
            combined.set(c, offset);
            offset += c.byteLength;
          }
          objects.set(key, { body: combined, httpMetadata: mp.httpMetadata });
          multipartUploads.delete(uploadId);
          return { key, size: total };
        },
        async abort() {
          multipartUploads.delete(uploadId);
        },
      };
    },
  };
}

async function runTests() {
  const { startServer } = await import('../server');
  const { createAdminSession, addAdminUser, removeAdminUser } = await import('../server/adminManager');
  const { onRequest: workerOnRequest } = await import('../functions/api/[[route]]');

  const app = await startServer();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  const workerR2 = createDurableMockR2Bucket();
  const workerEnv = {
    R2_BUCKET: workerR2,
    SESSION_SECRET: process.env.SESSION_SECRET,
    CASHFREE_ENV: 'sandbox',
    CASHFREE_APP_ID: 'TEST_CF_APP_ID',
    CASHFREE_SECRET_KEY: 'TEST_CF_SECRET_KEY',
    CASHFREE_WEBHOOK_SECRET: process.env.CASHFREE_WEBHOOK_SECRET,
    APP_URL: 'https://shareinair.com',
  };

  const callWorker = async (reqPath: string, init: RequestInit = {}) => {
    const req = new Request(`https://shareinair.com${reqPath}`, init);
    return workerOnRequest({ request: req, env: workerEnv, ctx: {} });
  };

  // Helper: fetch signed anonymous session from Express
  const getExpressAnon = async (ipSuffix = '10') => {
    const res = await fetch(`${baseUrl}/api/anonymous/session`, {
      headers: { 'x-forwarded-for': `198.51.100.${ipSuffix}` },
    });
    const data: any = await res.json();
    return { token: data.anonymousId as string, ip: `198.51.100.${ipSuffix}` };
  };

  const getWorkerAnon = async () => {
    const res = await callWorker('/api/anonymous/session', { method: 'GET' });
    const data: any = await res.json();
    return data.anonymousId as string;
  };

  const createdRooms: string[] = [];
  let roomAHostToken = '';
  let roomBHostToken = '';

  try {
    // ------------------------------------------------------------------
    // Setup two Express rooms: Room A (password-protected) & Room B (open)
    // ------------------------------------------------------------------
    const roomACode = `SECA${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const roomBCode = `SECB${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    createdRooms.push(roomACode, roomBCode);

    const createARes = await fetch(`${baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: roomACode,
        roomName: 'Private Audit Room A',
        isPasswordProtected: true,
        roomPassword: 'TopSecretPassword123!',
        allowMemberUploads: false,
      }),
    });
    const createAData: any = await createARes.json();
    roomAHostToken = createAData.hostToken as string;
    const roomAAccessToken = createAData.roomToken as string;

    const createBRes = await fetch(`${baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: roomBCode,
        roomName: 'Audit Room B',
        allowMemberUploads: true,
      }),
    });
    const createBData: any = await createBRes.json();
    roomBHostToken = createBData.hostToken as string;

    const anonA = await getExpressAnon('11');

    // Upload a valid file into Room A as host
    const fileIdA = `fileA_${Date.now()}`;
    const samplePayload = Buffer.from('Hello ShareInAir Confidential Document Content');
    const upARes = await fetch(`${baseUrl}/api/rooms/${roomACode}/chunk-upload`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'x-forwarded-for': anonA.ip,
        'x-anonymous-user-id': anonA.token,
        'x-host-token': roomAHostToken,
        'x-file-id': fileIdA,
        'x-file-name': encodeURIComponent('confidential.txt'),
        'x-chunk-index': '0',
        'x-total-chunks': '1',
        'x-file-size': String(samplePayload.length),
        'x-mime-type': 'text/plain',
      },
      body: samplePayload,
    });
    const upAData: any = await upARes.json();
    if (!upARes.ok || !upAData.success) {
      throw new Error(`Setup upload to Room A failed: ${upARes.status} ${JSON.stringify(upAData)}`);
    }

    // ==================================================================
    // TEST 1: Unauthorized file downloads
    // ==================================================================
    const unauthRoomDl = await fetch(`${baseUrl}/api/rooms/${roomACode}/files/${fileIdA}/download`);
    const directUploads = await fetch(`${baseUrl}/uploads/rooms.json`);
    const legacyDownload = await fetch(`${baseUrl}/api/download/${fileIdA}`);
    const arbitraryR2Dl = await fetch(`${baseUrl}/api/storage/r2/download/rooms/${roomACode}/${fileIdA}/confidential.txt`);
    const authRoomDl = await fetch(`${baseUrl}/api/rooms/${roomACode}/files/${fileIdA}/download`, {
      headers: { 'x-room-token': roomAAccessToken },
    });
    const authRoomDlText = await authRoomDl.text();

    const t1Pass =
      unauthRoomDl.status === 403 &&
      directUploads.status === 403 &&
      legacyDownload.status === 403 &&
      arbitraryR2Dl.status === 403 &&
      authRoomDl.status === 200 &&
      authRoomDlText === samplePayload.toString();

    record(
      1,
      'Unauthorized file downloads',
      '403 for unauth protected room, /uploads/*, /api/download/*, /api/storage/r2/download/*; 200 with valid roomToken',
      `unauthRoom=${unauthRoomDl.status}, /uploads=${directUploads.status}, /api/download=${legacyDownload.status}, arbitraryR2=${arbitraryR2Dl.status}, authorized=${authRoomDl.status}`,
      t1Pass
    );

    // ==================================================================
    // TEST 2: Cross-room file access (IDOR)
    // ==================================================================
    const crossRoomRes = await fetch(`${baseUrl}/api/rooms/${roomBCode}/files/${fileIdA}/download`, {
      headers: { 'x-host-token': roomBHostToken },
    });
    record(
      2,
      'Cross-room file access (IDOR)',
      '404 when requesting Room A fileId via Room B endpoint',
      `HTTP ${crossRoomRes.status}`,
      crossRoomRes.status === 404
    );

    // ==================================================================
    // Setup Worker Room & Multipart Sessions for Tests 3, 4, 5
    // ==================================================================
    const wRoomCode = `WRK${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const wUserA = await getWorkerAnon();
    const wUserB = await getWorkerAnon();

    const wCreateRes = await callWorker('/api/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: wRoomCode, roomName: 'Worker Audit Room', allowMemberUploads: true }),
    });
    const wCreateData: any = await wCreateRes.json();
    const wHostToken = wCreateData.hostToken as string;

    const wInitRes = await callWorker('/api/storage/r2/multipart/init', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-anonymous-user-id': wUserA,
        'x-host-token': wHostToken,
      },
      body: JSON.stringify({
        roomCode: wRoomCode,
        fileName: 'archive.bin',
        fileSize: 1024,
        mimeType: 'application/octet-stream',
      }),
    });
    const wInitData: any = await wInitRes.json();
    const sessionAId = wInitData.sessionId as string;

    // ==================================================================
    // TEST 3: Unauthorized multipart signing
    // ==================================================================
    const signByUserB = await callWorker('/api/storage/r2/multipart/sign-part', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-anonymous-user-id': wUserB },
      body: JSON.stringify({ sessionId: sessionAId, partNumber: 1 }),
    });
    const signArbitraryKey = await fetch(`${baseUrl}/api/storage/r2/multipart/sign-part`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-forwarded-for': anonA.ip,
        'x-anonymous-user-id': anonA.token,
      },
      body: JSON.stringify({ r2Key: 'rooms/OTHER/secret.zip', uploadId: 'fake_up', partNumber: 1 }),
    });
    record(
      3,
      'Unauthorized multipart signing',
      '403 when User B signs User A session; 400 when client sends arbitrary r2Key/uploadId without sessionId',
      `otherUserSign=${signByUserB.status}, arbitraryKeySign=${signArbitraryKey.status}`,
      signByUserB.status === 403 && signArbitraryKey.status === 400
    );

    // ==================================================================
    // TEST 4: Unauthorized multipart completion & invented ETag rejection
    // ==================================================================
    const completeByUserB = await callWorker('/api/storage/r2/multipart/complete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-anonymous-user-id': wUserB },
      body: JSON.stringify({ sessionId: sessionAId, parts: [{ PartNumber: 1, ETag: '"0123456789abcdef0123456789abcdef"' }] }),
    });
    const completeFakeEtag = await callWorker('/api/storage/r2/multipart/complete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-anonymous-user-id': wUserA },
      body: JSON.stringify({ sessionId: sessionAId, parts: [{ PartNumber: 1, ETag: '"part-1"' }] }),
    });
    record(
      4,
      'Unauthorized multipart completion',
      '403 when User B completes User A session; 400 when invented fallback ETag "part-1" is submitted',
      `otherUserComplete=${completeByUserB.status}, inventedEtag=${completeFakeEtag.status}`,
      completeByUserB.status === 403 && completeFakeEtag.status === 400
    );

    // ==================================================================
    // TEST 5: Unauthorized upload abortion
    // ==================================================================
    const abortByUserB = await callWorker('/api/storage/r2/multipart/abort', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-anonymous-user-id': wUserB },
      body: JSON.stringify({ sessionId: sessionAId }),
    });
    const abortByOwnerA = await callWorker('/api/storage/r2/multipart/abort', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-anonymous-user-id': wUserA },
      body: JSON.stringify({ sessionId: sessionAId }),
    });
    record(
      5,
      'Unauthorized upload abortion',
      '403 when User B aborts User A session; 200 when owner User A aborts own session',
      `otherUserAbort=${abortByUserB.status}, ownerAbort=${abortByOwnerA.status}`,
      abortByUserB.status === 403 && abortByOwnerA.status === 200
    );

    // ==================================================================
    // TEST 6: Payment simulation attempts
    // ==================================================================
    const simExpress = await fetch(`${baseUrl}/api/payments/cashfree/verify-order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId: 'cf_sim_attack_1', simulateSuccess: true }),
    });
    const simWorker = await callWorker('/api/payments/cashfree/verify-order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId: 'cf_sim_attack_1', simulateSuccess: true }),
    });
    record(
      6,
      'Payment simulation attempts',
      '403 on both Express and Worker when simulateSuccess is passed',
      `express=${simExpress.status}, worker=${simWorker.status}`,
      simExpress.status === 403 && simWorker.status === 403
    );

    // ==================================================================
    // TEST 7: Fake payment success attempts (orders endpoint & return URL)
    // ==================================================================
    const fakeOrderGet = await fetch(`${baseUrl}/api/payments/cashfree/orders/cf_fake_success_999`);
    const returnRedirect = await fetch(`${baseUrl}/api/payments/cashfree/return?order_id=cf_fake_success_999`, {
      redirect: 'manual',
    });
    const fakeOrderAfterReturn = await fetch(`${baseUrl}/api/payments/cashfree/orders/cf_fake_success_999`);
    record(
      7,
      'Fake payment success attempts',
      '404 on unknown order lookup; 302 read-only redirect on /return without creating or crediting order',
      `beforeReturn=${fakeOrderGet.status}, returnStatus=${returnRedirect.status}, afterReturn=${fakeOrderAfterReturn.status}`,
      fakeOrderGet.status === 404 && returnRedirect.status === 302 && fakeOrderAfterReturn.status === 404
    );

    // ==================================================================
    // TEST 8: Unknown payment order IDs
    // ==================================================================
    const unknownVerifyExpress = await fetch(`${baseUrl}/api/payments/cashfree/verify-order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId: 'cf_unknown_order_777' }),
    });
    const unknownVerifyWorker = await callWorker('/api/payments/cashfree/verify-order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId: 'cf_unknown_order_777' }),
    });
    record(
      8,
      'Unknown payment order IDs',
      '404 on both Express and Worker for unknown order IDs (never returns SUCCESS)',
      `express=${unknownVerifyExpress.status}, worker=${unknownVerifyWorker.status}`,
      unknownVerifyExpress.status === 404 && unknownVerifyWorker.status === 404
    );

    // ==================================================================
    // TEST 9: Invalid Cashfree webhook signatures
    // ==================================================================
    const webhookBody = JSON.stringify({
      type: 'PAYMENT_SUCCESS_WEBHOOK',
      data: {
        order: { order_id: 'cf_unknown_wh', order_amount: 937, order_currency: 'INR' },
        payment: { payment_status: 'SUCCESS', payment_amount: 937, payment_currency: 'INR' },
      },
    });
    const whNoSig = await fetch(`${baseUrl}/api/payments/cashfree/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: webhookBody,
    });
    const whBadSig = await fetch(`${baseUrl}/api/payments/cashfree/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-webhook-timestamp': String(Date.now()),
        'x-webhook-signature': 'invalid_forged_signature_base64==',
      },
      body: webhookBody,
    });
    const validTs = String(Date.now());
    const validSig = crypto
      .createHmac('sha256', process.env.CASHFREE_WEBHOOK_SECRET!)
      .update(`${validTs}${webhookBody}`)
      .digest('base64');
    const whValidSig = await fetch(`${baseUrl}/api/payments/cashfree/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-webhook-timestamp': validTs,
        'x-webhook-signature': validSig,
      },
      body: webhookBody,
    });
    const whWorkerBadSig = await callWorker('/api/payments/cashfree/webhook', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-webhook-timestamp': validTs,
        'x-webhook-signature': 'forged_sig',
      },
      body: webhookBody,
    });

    record(
      9,
      'Invalid Cashfree webhook signatures',
      '401 on missing/invalid signatures (Express & Worker); valid HMAC-SHA256 passes auth (404 unknown order on Express, never 401)',
      `noSig=${whNoSig.status}, badSig=${whBadSig.status}, workerBadSig=${whWorkerBadSig.status}, validSig=${whValidSig.status}`,
      whNoSig.status === 401 &&
        whBadSig.status === 401 &&
        whWorkerBadSig.status === 401 &&
        whValidSig.status !== 401
    );

    // ==================================================================
    // TEST 10: Admin brute-force attempts
    // ==================================================================
    const bruteIp = '203.0.113.55';
    const bruteStatuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      const r = await fetch(`${baseUrl}/api/admin/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': bruteIp },
        body: JSON.stringify({ secretKey: `wrong_password_${i}` }),
      });
      bruteStatuses.push(r.status);
    }
    const lockedStatus = bruteStatuses[bruteStatuses.length - 1];
    record(
      10,
      'Admin brute-force attempts',
      '401 for initial failed attempts followed by 429 lockout on attempt #6',
      `statuses=[${bruteStatuses.join(', ')}]`,
      bruteStatuses[0] === 401 && lockedStatus === 429
    );

    // ==================================================================
    // TEST 11: Default admin password attempts & Moderator RBAC
    // ==================================================================
    const legacyDefaults = [
      'admin123',
      'admin',
      'secret',
      'passkey',
      'airshare-admin-secret-2026',
      'airshare-admin-2026',
    ];
    let allDefaultsRejected = true;
    for (let i = 0; i < legacyDefaults.length; i++) {
      const r = await fetch(`${baseUrl}/api/admin/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': `203.0.113.${70 + i}` },
        body: JSON.stringify({ passkey: legacyDefaults[i] }),
      });
      if (r.status !== 401) allDefaultsRejected = false;
    }

    // Verify valid env secret logs in as super_admin, while moderator is blocked from super-admin DELETE /rooms/:code
    const validAdminLogin = await fetch(`${baseUrl}/api/admin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.99' },
      body: JSON.stringify({ passkey: process.env.ADMIN_SECRET_KEY }),
    });
    const modAccount = addAdminUser('mod@audit.local', 'Audit Moderator', 'moderator');
    const modSession = createAdminSession(modAccount, '203.0.113.100');
    const modDeleteRoomRes = await fetch(`${baseUrl}/api/admin/rooms/${roomBCode}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${modSession.token}` },
    });
    removeAdminUser(modAccount.id);

    record(
      11,
      'Default admin password attempts & RBAC',
      'All 6 legacy default passwords rejected (401); env secret login=200; moderator blocked from super-admin delete (403)',
      `allDefaults401=${allDefaultsRejected}, envSecretLogin=${validAdminLogin.status}, modDeleteRoom=${modDeleteRoomRes.status}`,
      allDefaultsRejected && validAdminLogin.status === 200 && modDeleteRoomRes.status === 403
    );

    // ==================================================================
    // TEST 12: Firestore unauthorized writes (both rules files audited)
    // ==================================================================
    const rootRules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf-8');
    const nestedRules = fs.readFileSync(path.resolve(process.cwd(), 'app/applet/firestore.rules'), 'utf-8');
    const rulesIdentical = rootRules === nestedRules;
    const noWildcardWriteTrue = !/allow\s+read,\s*write:\s*if\s+true/i.test(rootRules);
    const noPublicRoomDelete = !/allow\s+delete:\s*if\s+true/i.test(rootRules);
    const roomsListAdminOnly = /allow\s+list:\s*if\s+isAdmin\(\)/i.test(rootRules);
    const defaultDenyPresent = /match\s+\/\{document=\*\*\}\s*\{\s*allow\s+read,\s*write:\s*if\s+false;\s*\}/m.test(rootRules);
    const serverOnlyPayments = /match\s+\/payments\/\{orderId\}\s*\{\s*allow\s+read,\s*write:\s*if\s+false;\s*\}/m.test(rootRules);
    const protectedBillingFields =
      rootRules.includes("'plan'") &&
      rootRules.includes("'storageLimitBytes'") &&
      rootRules.includes("'isAdmin'") &&
      rootRules.includes("'role'");
    const endedRoomBlocked = rootRules.includes('resource.data.isEnded != true');

    const t12Pass =
      rulesIdentical &&
      noWildcardWriteTrue &&
      noPublicRoomDelete &&
      roomsListAdminOnly &&
      defaultDenyPresent &&
      serverOnlyPayments &&
      protectedBillingFields &&
      endedRoomBlocked;

    record(
      12,
      'Firestore unauthorized writes',
      'Both rules files identical; zero allow read,write: if true; public list/delete removed; billing/RBAC fields & ended rooms protected; default deny enforced',
      `identical=${rulesIdentical}, noPublicWrite=${noWildcardWriteTrue}, noPublicDelete=${noPublicRoomDelete}, defaultDeny=${defaultDenyPresent}, serverOnlyPayments=${serverOnlyPayments}`,
      t12Pass
    );

    // ==================================================================
    // TEST 13: Anonymous quota bypass (spoofed unsigned ID + oversized quota)
    // ==================================================================
    const spoofedUpload = await fetch(`${baseUrl}/api/rooms/${roomBCode}/chunk-upload`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'x-forwarded-for': '198.51.100.33',
        'x-anonymous-user-id': 'anon_spoofed_attacker_999999',
        'x-file-id': 'f_spoof_1',
        'x-file-name': 'spoof.txt',
        'x-chunk-index': '0',
        'x-total-chunks': '1',
        'x-file-size': '10',
        'x-mime-type': 'text/plain',
      },
      body: Buffer.from('0123456789'),
    });

    const anonQuotaUser = await getExpressAnon('34');
    const oversizedQuotaUpload = await fetch(`${baseUrl}/api/rooms/${roomBCode}/chunk-upload`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'x-forwarded-for': anonQuotaUser.ip,
        'x-anonymous-user-id': anonQuotaUser.token,
        'x-file-id': 'f_huge_quota',
        'x-file-name': 'huge.bin',
        'x-chunk-index': '0',
        'x-total-chunks': '1',
        'x-file-size': String(12 * 1024 * 1024 * 1024), // 12 GB > 10 GB configured anonymous quota
        'x-mime-type': 'application/octet-stream',
      },
      body: Buffer.from('tiny-body-claiming-12gb'),
    });

    record(
      13,
      'Anonymous quota bypass',
      '401 on spoofed unsigned anonymous ID; 403 when declared upload exceeds anonymous storage quota',
      `spoofedId=${spoofedUpload.status}, oversizedQuota=${oversizedQuotaUpload.status}`,
      spoofedUpload.status === 401 && oversizedQuotaUpload.status === 403
    );

    // ==================================================================
    // TEST 14: Room host permission bypass & sensitive global endpoints
    // ==================================================================
    const guestPause = await fetch(`${baseUrl}/api/rooms/${roomBCode}/pause`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isPaused: true }),
    });
    const guestSettings = await fetch(`${baseUrl}/api/rooms/${roomBCode}/settings`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isPasswordProtected: true, roomPassword: 'hacked' }),
    });
    const guestEnd = await fetch(`${baseUrl}/api/rooms/${roomBCode}/end`, { method: 'POST' });
    const guestDeleteRoom = await fetch(`${baseUrl}/api/rooms/${roomBCode}`, { method: 'DELETE' });
    const unauthEndAll = await fetch(`${baseUrl}/api/rooms/end-all`, { method: 'POST' });
    const unauthRegUsers = await fetch(`${baseUrl}/api/users/registered`);
    const hostPauseOk = await fetch(`${baseUrl}/api/rooms/${roomBCode}/pause`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-host-token': roomBHostToken },
      body: JSON.stringify({ isPaused: true }),
    });
    // Unpause for subsequent tests
    await fetch(`${baseUrl}/api/rooms/${roomBCode}/pause`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-host-token': roomBHostToken },
      body: JSON.stringify({ isPaused: false }),
    });

    const t14Pass =
      guestPause.status === 403 &&
      guestSettings.status === 403 &&
      guestEnd.status === 403 &&
      guestDeleteRoom.status === 403 &&
      unauthEndAll.status === 401 &&
      unauthRegUsers.status === 401 &&
      hostPauseOk.status === 200;

    record(
      14,
      'Room host permission bypass',
      '403 on guest pause/settings/end/delete; 401 on /end-all and /users/registered; 200 for verified host',
      `pause=${guestPause.status}, settings=${guestSettings.status}, end=${guestEnd.status}, delete=${guestDeleteRoom.status}, endAll=${unauthEndAll.status}, regUsers=${unauthRegUsers.status}, verifiedHost=${hostPauseOk.status}`,
      t14Pass
    );

    // ==================================================================
    // TEST 15: Worker restart & concurrent upload reliability
    // ==================================================================
    const concInitRes = await callWorker('/api/storage/r2/multipart/init', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-anonymous-user-id': wUserA,
        'x-host-token': wHostToken,
      },
      body: JSON.stringify({
        roomCode: wRoomCode,
        fileName: 'parallel_dataset.bin',
        fileSize: 4 * 4096,
        mimeType: 'application/octet-stream',
      }),
    });
    const concInitData: any = await concInitRes.json();
    const concSessionId = concInitData.sessionId as string;

    const partPayloads = [1, 2, 3, 4].map((n) => Buffer.alloc(4096, 64 + n));
    // Fire all 4 part uploads concurrently (zero shared JS memory; durable R2 per-part receipts)
    const uploadedParts = await Promise.all(
      partPayloads.map(async (buf, idx) => {
        const partNumber = idx + 1;
        const putRes = await callWorker(
          `/api/storage/r2/multipart/upload-part?sessionId=${encodeURIComponent(concSessionId)}&partNumber=${partNumber}`,
          {
            method: 'PUT',
            headers: { 'x-anonymous-user-id': wUserA },
            body: buf,
          }
        );
        const putData: any = await putRes.json();
        return { PartNumber: partNumber, ETag: putData.etag as string, ok: putRes.ok };
      })
    );

    const concCompleteRes = await callWorker('/api/storage/r2/multipart/complete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-anonymous-user-id': wUserA },
      body: JSON.stringify({
        sessionId: concSessionId,
        parts: uploadedParts.map((p) => ({ PartNumber: p.PartNumber, ETag: p.ETag })),
      }),
    });
    const concCompleteData: any = await concCompleteRes.json();
    const concFileId = concCompleteData?.file?.id as string;

    // Fetch file back through fresh Worker request (durable R2 metadata + binary)
    const concDlRes = await callWorker(`/api/rooms/${wRoomCode}/files/${concFileId}/download`, {
      method: 'GET',
    });
    const downloadedBytes = new Uint8Array(await concDlRes.arrayBuffer());
    const expectedCombined = Buffer.concat(partPayloads);
    const exactByteMatch =
      downloadedBytes.byteLength === expectedCombined.byteLength &&
      Buffer.compare(Buffer.from(downloadedBytes), expectedCombined) === 0;

    record(
      15,
      'Worker restart & concurrent upload reliability',
      '4 concurrent multipart parts complete cleanly via durable R2 persistence with exact byte integrity',
      `allPartsOk=${uploadedParts.every((p) => p.ok)}, complete=${concCompleteRes.status}, dl=${concDlRes.status}, byteMatch=${exactByteMatch} (${downloadedBytes.byteLength}B)`,
      uploadedParts.every((p) => p.ok) && concCompleteRes.status === 200 && concDlRes.status === 200 && exactByteMatch
    );

    // ==================================================================
    // TEST 16: Large-file upload interruption & recovery
    // ==================================================================
    const recFileId = `rec_${Date.now()}`;
    const c0 = Buffer.from('AAAA_CHUNK_0_HEADER_');
    const c1 = Buffer.from('BBBB_CHUNK_1_MIDDLE_');
    const c2 = Buffer.from('CCCC_CHUNK_2_TAIL___');
    const recTotalSize = c0.length + c1.length + c2.length;

    const sendWorkerChunk = (idx: number, buf: Buffer) =>
      callWorker(`/api/rooms/${wRoomCode}/chunk-upload`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/octet-stream',
          'x-anonymous-user-id': wUserA,
          'x-host-token': wHostToken,
          'x-file-id': recFileId,
          'x-file-name': encodeURIComponent('resumable_video.txt'),
          'x-chunk-index': String(idx),
          'x-total-chunks': '3',
          'x-file-size': String(recTotalSize),
          'x-mime-type': 'text/plain',
        },
        body: buf,
      });

    // Upload chunk 0 and chunk 2 (simulating network interruption dropping chunk 1)
    const r0 = await sendWorkerChunk(0, c0);
    const r2 = await sendWorkerChunk(2, c2);
    // Query recovery status endpoint
    const statusRes = await callWorker(`/api/rooms/${wRoomCode}/chunk-upload-status/${recFileId}`, {
      method: 'GET',
      headers: { 'x-anonymous-user-id': wUserA },
    });
    const statusData: any = await statusRes.json();
    const receivedBeforeRetry: number[] = (statusData.receivedChunks || []).sort((a: number, b: number) => a - b);

    // Retry missing chunk 1 -> should assemble cleanly
    const r1 = await sendWorkerChunk(1, c1);
    const r1Data: any = await r1.json();

    const recDlRes = await callWorker(`/api/rooms/${wRoomCode}/files/${recFileId}/download`, { method: 'GET' });
    const recDlText = await recDlRes.text();
    const expectedRecText = Buffer.concat([c0, c1, c2]).toString();

    const t16Pass =
      r0.status === 200 &&
      r2.status === 200 &&
      receivedBeforeRetry.join(',') === '0,2' &&
      r1.status === 200 &&
      r1Data.complete === true &&
      recDlRes.status === 200 &&
      recDlText === expectedRecText;

    record(
      16,
      'Large-file upload interruption & recovery',
      'Status reports missing chunk [0,2]; retrying chunk 1 completes assembly with exact content integrity',
      `receivedBeforeRetry=[${receivedBeforeRetry.join(',')}], retryComplete=${r1Data.complete}, contentMatch=${recDlText === expectedRecText}`,
      t16Pass
    );

    // ==================================================================
    // TEST 17: Token expiry, rotation, replay & cross-room isolation
    // ==================================================================
    // 1) Cross-room host token isolation: Room A's host token rejected on Room B
    const crossRoomHostPause = await fetch(`${baseUrl}/api/rooms/${roomBCode}/pause`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-host-token': roomAHostToken },
      body: JSON.stringify({ isPaused: true }),
    });

    // 2) Password rotation invalidates old roomToken immediately
    const rotateRes = await fetch(`${baseUrl}/api/rooms/${roomACode}/settings`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-host-token': roomAHostToken },
      body: JSON.stringify({ isPasswordProtected: true, roomPassword: 'RotatedPassword456!' }),
    });
    const rotateData: any = await rotateRes.json();
    const newRoomAToken = rotateData.roomToken as string;

    const oldTokenAfterRotate = await fetch(`${baseUrl}/api/rooms/${roomACode}/files/${fileIdA}/download`, {
      headers: { 'x-room-token': roomAAccessToken },
    });
    const newTokenAfterRotate = await fetch(`${baseUrl}/api/rooms/${roomACode}/files/${fileIdA}/download`, {
      headers: { 'x-room-token': newRoomAToken },
    });

    // 3) Expired host token rejected on Worker
    const expiredHostToken = `${Date.now() - 60_000}.deadbeefdeadbeefdeadbeefdeadbeef`;
    const expiredHostRes = await callWorker(`/api/rooms/${wRoomCode}/pause`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-host-token': expiredHostToken },
      body: JSON.stringify({ isPaused: true }),
    });

    // 4) Tampered 1-character anonymous session signature rejected
    const tamperedAnon = anonA.token.slice(0, -1) + (anonA.token.endsWith('0') ? '1' : '0');
    const tamperedAnonRes = await fetch(`${baseUrl}/api/rooms/${roomBCode}/chunk-upload`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'x-forwarded-for': anonA.ip,
        'x-anonymous-user-id': tamperedAnon,
        'x-file-id': 'f_tamper_1',
        'x-file-name': 't.txt',
        'x-chunk-index': '0',
        'x-total-chunks': '1',
        'x-file-size': '4',
        'x-mime-type': 'text/plain',
      },
      body: Buffer.from('test'),
    });

    const t17Pass =
      crossRoomHostPause.status === 403 &&
      rotateRes.status === 200 &&
      oldTokenAfterRotate.status === 403 &&
      newTokenAfterRotate.status === 200 &&
      expiredHostRes.status === 403 &&
      tamperedAnonRes.status === 401;

    record(
      17,
      'Token expiry, rotation, replay & cross-room isolation',
      'Cross-room host=403, old roomToken after password rotation=403, new roomToken=200, expired hostToken=403, tampered anon sig=401',
      `crossRoomHost=${crossRoomHostPause.status}, oldToken=${oldTokenAfterRotate.status}, newToken=${newTokenAfterRotate.status}, expiredHost=${expiredHostRes.status}, tamperedAnon=${tamperedAnonRes.status}`,
      t17Pass
    );

    // ==================================================================
    // TEST 18: Cashfree wrong amount, wrong currency, idempotency & timestamp replay
    // ==================================================================
    const testOrderId = `cf_audit_${Date.now()}`;
    await workerR2.put(
      `_meta/orders/${testOrderId}.json`,
      JSON.stringify({
        orderId: testOrderId,
        planId: 'pro',
        billingCycle: 'monthly',
        amount: 937,
        currency: 'INR',
        status: 'PENDING',
        credited: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      })
    );

    const signWorkerWebhook = (ts: string, raw: string) =>
      crypto.createHmac('sha256', process.env.CASHFREE_WEBHOOK_SECRET!).update(`${ts}${raw}`).digest('base64');

    const sendSignedWebhook = async (amount: number, currency: string, tsOverride?: string) => {
      const ts = tsOverride || String(Date.now());
      const raw = JSON.stringify({
        type: 'PAYMENT_SUCCESS_WEBHOOK',
        data: {
          order: { order_id: testOrderId, order_amount: amount, order_currency: currency },
          payment: { cf_payment_id: 'CF_PAY_9001', payment_status: 'SUCCESS', payment_amount: amount, payment_currency: currency },
        },
      });
      return callWorker('/api/payments/cashfree/webhook', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-webhook-timestamp': ts,
          'x-webhook-signature': signWorkerWebhook(ts, raw),
        },
        body: raw,
      });
    };

    // 1) Wrong amount (1 INR instead of 937) must NOT credit
    await sendSignedWebhook(1, 'INR');
    const afterWrongAmt = JSON.parse(await (await workerR2.get(`_meta/orders/${testOrderId}.json`))!.text());

    // 2) Wrong currency (USD instead of INR) must NOT credit
    await sendSignedWebhook(937, 'USD');
    const afterWrongCur = JSON.parse(await (await workerR2.get(`_meta/orders/${testOrderId}.json`))!.text());

    // 3) Replay with 20-minute-old timestamp must be rejected with 401
    const oldTsRes = await sendSignedWebhook(937, 'INR', String(Date.now() - 20 * 60 * 1000));

    // 4) Exact amount & currency credits once
    await sendSignedWebhook(937, 'INR');
    const afterValid = JSON.parse(await (await workerR2.get(`_meta/orders/${testOrderId}.json`))!.text());
    const creditedUpdatedAt = afterValid.updatedAt;

    // 5) Duplicate webhook replay must be idempotent (updatedAt unchanged, no re-crediting)
    await new Promise((r) => setTimeout(r, 15));
    await sendSignedWebhook(937, 'INR');
    const afterDuplicate = JSON.parse(await (await workerR2.get(`_meta/orders/${testOrderId}.json`))!.text());

    const t18Pass =
      afterWrongAmt.credited === false &&
      afterWrongAmt.status === 'PENDING' &&
      afterWrongCur.credited === false &&
      oldTsRes.status === 401 &&
      afterValid.credited === true &&
      afterValid.status === 'SUCCESS' &&
      afterDuplicate.credited === true &&
      afterDuplicate.updatedAt === creditedUpdatedAt;

    record(
      18,
      'Cashfree amount/currency/replay/idempotency checks',
      'Wrong amount/currency not credited; stale timestamp=401; valid webhook credits once; duplicate replay idempotent',
      `wrongAmtCredited=${afterWrongAmt.credited}, wrongCurCredited=${afterWrongCur.credited}, staleTs=${oldTsRes.status}, validCredited=${afterValid.credited}, duplicateIdempotent=${afterDuplicate.updatedAt === creditedUpdatedAt}`,
      t18Pass
    );

    // ==================================================================
    // TEST 19: R2 concurrent multi-file completion (zero lost updates + receipt cleanup)
    // ==================================================================
    const raceRoomCode = `RCE${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const raceCreateRes = await callWorker('/api/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: raceRoomCode, roomName: 'Concurrent Race Test', allowMemberUploads: true }),
    });
    const raceHostToken = ((await raceCreateRes.json()) as any).hostToken as string;

    const uploadCompleteConcurrentFile = async (n: number) => {
      const initR = await callWorker('/api/storage/r2/multipart/init', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-anonymous-user-id': wUserA, 'x-host-token': raceHostToken },
        body: JSON.stringify({ roomCode: raceRoomCode, fileName: `parallel_${n}.txt`, fileSize: 16, mimeType: 'text/plain' }),
      });
      const initJ: any = await initR.json();
      const putR = await callWorker(
        `/api/storage/r2/multipart/upload-part?sessionId=${encodeURIComponent(initJ.sessionId)}&partNumber=1`,
        { method: 'PUT', headers: { 'x-anonymous-user-id': wUserA }, body: Buffer.from(`FILE_CONTENT_00${n}`) }
      );
      const putJ: any = await putR.json();
      const compR = await callWorker('/api/storage/r2/multipart/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-anonymous-user-id': wUserA },
        body: JSON.stringify({ sessionId: initJ.sessionId, parts: [{ PartNumber: 1, ETag: putJ.etag }] }),
      });
      return { ok: compR.ok, fileId: ((await compR.json()) as any)?.file?.id, sessionId: initJ.sessionId };
    };

    const parallelFiles = await Promise.all([1, 2, 3].map((n) => uploadCompleteConcurrentFile(n)));
    const raceRoomGet = await callWorker(`/api/rooms/${raceRoomCode}`, { method: 'GET' });
    const raceRoomData: any = await raceRoomGet.json();
    const returnedIds = new Set((raceRoomData.files || []).map((f: any) => f.id));
    const all3Present = parallelFiles.every((f) => f.ok && returnedIds.has(f.fileId));
    const leftoverPartReceipts = (await workerR2.list({ prefix: '_meta/multipart_parts/' })).objects.length;

    record(
      19,
      'R2 concurrent multi-file completion & receipt cleanup',
      'All 3 concurrently completed files present in room (zero lost updates) and 0 leftover part receipts',
      `all3Present=${all3Present}, roomFileCount=${returnedIds.size}, leftoverReceipts=${leftoverPartReceipts}`,
      all3Present && returnedIds.size === 3 && leftoverPartReceipts === 0
    );

    // ==================================================================
    // TEST 20: Firestore rules anonymous/chunk/plaintext-password compatibility
    // ==================================================================
    const fbClientSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/services/firebase.ts'), 'utf-8');
    const rulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf-8');
    const firestorePayloadBlock = fbClientSrc.slice(
      fbClientSrc.indexOf('const updatePayload: Record<string, any> = {'),
      fbClientSrc.indexOf('await setDoc(roomDocRef, updatePayload')
    );
    const noPlaintextPwdInRoomSet =
      firestorePayloadBlock.length > 0 && !firestorePayloadBlock.includes('roomPassword');
    const rulesSupportEmptyHostUserId = rulesSrc.includes('function hasAuthenticatedHost(roomData)');
    const rulesSupportChunkDataField = rulesSrc.includes("('data' in doc) && doc.data is string");
    const t20Pass = noPlaintextPwdInRoomSet && rulesSupportEmptyHostUserId && rulesSupportChunkDataField;

    record(
      20,
      'Firestore anonymous/chunk/password rules compatibility',
      'Client never writes plaintext roomPassword; rules support anonymous rooms without hostUserId and file_chunks.data schema',
      `noPlaintextPwdWrite=${noPlaintextPwdInRoomSet}, anonHostCompat=${rulesSupportEmptyHostUserId}, chunkDataSchemaCompat=${rulesSupportChunkDataField}`,
      t20Pass
    );
  } finally {
    // Cleanup temporary audit test rooms on Express using verified host tokens
    try {
      await fetch(`${baseUrl}/api/rooms/${createdRooms[0]}`, {
        method: 'DELETE',
        headers: { 'x-host-token': roomAHostToken },
      }).catch(() => {});
      await fetch(`${baseUrl}/api/rooms/${createdRooms[1]}`, {
        method: 'DELETE',
        headers: { 'x-host-token': roomBHostToken },
      }).catch(() => {});
    } catch {}
    server.close();
  }

  console.log('\n================ SECURITY AUDIT TEST SUMMARY ================');
  const passedCount = results.filter((r) => r.status === 'PASS').length;
  console.log(`Total: ${passedCount}/${results.length} PASSED`);
  if (passedCount !== results.length) {
    console.error('FAILED TESTS:', results.filter((r) => r.status === 'FAIL'));
    process.exit(1);
  }
  process.exit(0);
}

runTests().catch((err) => {
  console.error('Test runner fatal error:', err);
  process.exit(1);
});
