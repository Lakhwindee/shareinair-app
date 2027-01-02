/**
 * Real Cashfree Payment Gateway Server Routes (Hardened Production Implementation)
 *
 * Security controls enforced:
 * - Zero hardcoded production credentials (exclusively uses process.env secrets)
 * - Zero simulateSuccess or client-side payment bypasses
 * - Unknown orders strictly return 404 (never fabricated as SUCCESS)
 * - Every order verification queries Cashfree API directly and validates order_id,
 *   order_status === 'PAID', order_amount, order_currency, and payment_status === 'SUCCESS'
 * - Every webhook strictly requires valid x-webhook-signature + x-webhook-timestamp
 *   verified with HMAC-SHA256 + timingSafeEqual (rejects missing/invalid signatures with 401)
 * - Payment return URLs are strictly read-only redirects (never credit subscriptions directly)
 * - Strict idempotency guarantees no duplicate credits or double activations
 * - Canonical server-side pricing validation (clients cannot tamper with plan prices)
 * - Strict separation between sandbox and production via CASHFREE_ENV (clients cannot override)
 */

import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  getRegisteredUsersList,
  updateRegisteredUser,
  logAuditEvent,
} from './adminManager.ts';
import { createRateLimiter, timingSafeEqualStr } from './securityUtils.ts';

export const cashfreeRouter = express.Router();
export function createCashfreeRouter() {
  return cashfreeRouter;
}

// -------------------------------------------------------------
// STORAGE: Persistent JSON store for verified payment orders
// -------------------------------------------------------------
const ORDERS_DB_PATH = path.join(process.cwd(), 'uploads', 'cashfree_orders.json');

export interface CashfreeOrderRecord {
  orderId: string;
  cfOrderId?: string;
  paymentSessionId?: string;
  userId: string;
  customerEmail: string;
  customerName: string;
  customerPhone: string;
  planId: string;
  billingCycle: 'monthly' | 'yearly';
  amount: number;
  currency: string;
  status: 'CREATED' | 'PENDING' | 'SUCCESS' | 'FAILED' | 'CANCELLED';
  environment: 'sandbox' | 'production';
  cfPaymentId?: string;
  paymentMethod?: string;
  paymentMessage?: string;
  bankReference?: string;
  notes?: Record<string, string>;
  createdAt: number;
  updatedAt: number;
  paidAt?: number;
  isCredited: boolean;
  webhookProcessed?: boolean;
  verifiedBy?: 'api' | 'webhook';
}

const ordersStore = new Map<string, CashfreeOrderRecord>();

function loadOrdersFromDisk(): void {
  try {
    if (fs.existsSync(ORDERS_DB_PATH)) {
      const raw = fs.readFileSync(ORDERS_DB_PATH, 'utf-8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && item.orderId) {
            ordersStore.set(item.orderId, item);
          }
        }
      }
    }
  } catch (err) {
    console.warn('[Cashfree] Failed to load orders DB from disk');
  }
}

function saveOrdersToDisk(): void {
  try {
    const dir = path.dirname(ORDERS_DB_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const tmpPath = `${ORDERS_DB_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(Array.from(ordersStore.values()), null, 2), 'utf-8');
    fs.renameSync(tmpPath, ORDERS_DB_PATH);
  } catch (err) {
    console.warn('[Cashfree] Failed to persist orders DB to disk');
  }
}

loadOrdersFromDisk();

// -------------------------------------------------------------
// CANONICAL SERVER-SIDE PRICING TABLE (INR)
// -------------------------------------------------------------
const PLAN_PRICING: Record<string, { monthly: number; yearly: number; storageGb: number; label: string }> = {
  pro: { monthly: 937, yearly: 8989, storageGb: 2048, label: 'ShareInAir Pro' },
  business: { monthly: 2812, yearly: 28114, storageGb: 10240, label: 'ShareInAir Business' },
  agency: { monthly: 7499, yearly: 78739, storageGb: 51200, label: 'ShareInAir Agency' },
  enterprise: { monthly: 18749, yearly: 191239, storageGb: 204800, label: 'ShareInAir Enterprise' },
};

const SUPPORTED_CURRENCIES = new Set(['INR']);

// -------------------------------------------------------------
// RATE LIMITERS FOR PAYMENT ENDPOINTS
// -------------------------------------------------------------
const createOrderLimiter = createRateLimiter({
  name: 'cashfree_create_order',
  windowMs: 15 * 60 * 1000,
  maxRequests: 25,
  message: 'Too many checkout attempts. Please wait a few minutes before retrying.',
});

const verifyOrderLimiter = createRateLimiter({
  name: 'cashfree_verify_order',
  windowMs: 5 * 60 * 1000,
  maxRequests: 60,
  message: 'Too many payment verification requests. Please wait a moment.',
});

// -------------------------------------------------------------
// ENVIRONMENT CONFIGURATION (STRICT ENV-ONLY — NO HARDCODED SECRETS)
// -------------------------------------------------------------
function getCashfreeConfig() {
  const rawEnv = (process.env.CASHFREE_ENV || (process.env.NODE_ENV === 'production' ? 'production' : 'sandbox')).toLowerCase();
  const env: 'sandbox' | 'production' = rawEnv === 'production' ? 'production' : 'sandbox';

  const appId = (
    (env === 'sandbox' ? process.env.CASHFREE_SANDBOX_APP_ID : undefined) ||
    process.env.CASHFREE_APP_ID ||
    process.env.CASHFREE_CLIENT_ID ||
    ''
  ).trim();

  const secretKey = (
    (env === 'sandbox' ? process.env.CASHFREE_SANDBOX_SECRET_KEY : undefined) ||
    process.env.CASHFREE_SECRET_KEY ||
    process.env.CASHFREE_CLIENT_SECRET ||
    ''
  ).trim();

  const webhookSecret = (
    process.env.CASHFREE_WEBHOOK_SECRET ||
    secretKey ||
    ''
  ).trim();

  const apiVersion = (process.env.CASHFREE_API_VERSION || '2023-08-01').trim();
  const baseUrl =
    env === 'production'
      ? 'https://api.cashfree.com/pg'
      : 'https://sandbox.cashfree.com/pg';

  return {
    appId,
    secretKey,
    webhookSecret,
    env,
    apiVersion,
    baseUrl,
    hasCredentials: Boolean(appId && secretKey),
  };
}

/**
 * Helper to fetch with timeout from official Cashfree REST API
 */
async function callCashfreeApi(endpoint: string, method: 'GET' | 'POST', body?: any) {
  const config = getCashfreeConfig();
  if (!config.hasCredentials) {
    throw new Error('CASHFREE_NOT_CONFIGURED');
  }

  const url = `${config.baseUrl}${endpoint}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'x-api-version': config.apiVersion,
        'x-client-id': config.appId,
        'x-client-secret': config.secretKey,
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    const data = await response.json().catch(() => ({}));
    return {
      ok: response.ok,
      status: response.status,
      data,
    };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Verify Cashfree Webhook Signature (HMAC-SHA256 base64 of timestamp + rawBody)
 * Strictly rejects missing signature, missing timestamp, stale timestamps (>10m),
 * missing secret, or mismatched HMAC digest.
 */
export function verifyCashfreeWebhookSignature(
  timestamp: string | undefined,
  rawBody: string,
  signature: string | undefined,
  webhookSecret?: string
): { valid: boolean; reason?: string } {
  const secret = (webhookSecret ?? getCashfreeConfig().webhookSecret).trim();
  if (!secret) {
    return { valid: false, reason: 'Webhook secret is not configured on the server.' };
  }
  if (!timestamp || typeof timestamp !== 'string' || !timestamp.trim()) {
    return { valid: false, reason: 'Missing x-webhook-timestamp header.' };
  }
  if (!signature || typeof signature !== 'string' || !signature.trim()) {
    return { valid: false, reason: 'Missing x-webhook-signature header.' };
  }

  // Reject replay attacks older than 10 minutes (if timestamp is numeric epoch ms or sec)
  const numericTs = Number(timestamp.trim());
  if (Number.isFinite(numericTs) && numericTs > 0) {
    const tsMs = numericTs > 1e12 ? numericTs : numericTs * 1000;
    const skewMs = Math.abs(Date.now() - tsMs);
    if (skewMs > 10 * 60 * 1000) {
      return { valid: false, reason: 'Webhook timestamp outside acceptable replay window.' };
    }
  }

  try {
    const payloadToSign = `${timestamp.trim()}${rawBody}`;
    const expectedSignature = crypto
      .createHmac('sha256', secret)
      .update(payloadToSign)
      .digest('base64');

    if (!timingSafeEqualStr(signature.trim(), expectedSignature)) {
      return { valid: false, reason: 'Invalid webhook signature.' };
    }
    return { valid: true };
  } catch {
    return { valid: false, reason: 'Signature verification failed.' };
  }
}

/**
 * Idempotent Credit Activation: Activates user's plan/storage once verified by Cashfree API or signed webhook.
 * Guarantees duplicate webhooks or repeated verification calls NEVER credit twice.
 */
function creditOrderIdempotently(
  order: CashfreeOrderRecord,
  verifiedBy: 'api' | 'webhook',
  paymentDetails?: {
    cfPaymentId?: string;
    paymentMethod?: string;
    paymentMessage?: string;
    bankReference?: string;
  }
): { creditedNow: boolean; order: CashfreeOrderRecord } {
  const now = Date.now();
  const alreadyCredited = Boolean(order.isCredited);

  if (paymentDetails?.cfPaymentId) order.cfPaymentId = paymentDetails.cfPaymentId;
  if (paymentDetails?.paymentMethod) order.paymentMethod = paymentDetails.paymentMethod;
  if (paymentDetails?.paymentMessage) order.paymentMessage = paymentDetails.paymentMessage;
  if (paymentDetails?.bankReference) order.bankReference = paymentDetails.bankReference;

  order.status = 'SUCCESS';
  order.paidAt = order.paidAt || now;
  order.updatedAt = now;
  order.verifiedBy = order.verifiedBy || verifiedBy;

  if (alreadyCredited) {
    saveOrdersToDisk();
    return { creditedNow: false, order };
  }

  order.isCredited = true;

  // Upgrade registered user's plan & storage in adminManager
  const planSpec = PLAN_PRICING[order.planId];
  const storageLimitGb = planSpec ? planSpec.storageGb : undefined;

  if (order.userId && order.userId !== 'guest' && planSpec) {
    try {
      const existingUsers = getRegisteredUsersList();
      const target = existingUsers.find(
        (u) => u.uid === order.userId || (order.customerEmail && u.email === order.customerEmail)
      );
      if (target) {
        updateRegisteredUser(target.uid, {
          plan: order.planId as any,
          storageLimitBytes: (storageLimitGb || 100) * 1024 * 1024 * 1024,
        });
      }
    } catch {
      console.warn('[Cashfree] Failed to update user subscription record');
    }
  }

  logAuditEvent({
    actor: 'payment-gateway@shareinair.com',
    action: 'PAYMENT_VERIFIED_CREDITED',
    targetType: 'system',
    targetId: order.orderId,
    details: `Verified (${verifiedBy}) Cashfree payment ${order.currency} ${order.amount} for plan ${order.planId} (CF Payment: ${order.cfPaymentId || 'n/a'})`,
    severity: 'info',
  });

  ordersStore.set(order.orderId, order);
  saveOrdersToDisk();
  return { creditedNow: true, order };
}

/**
 * Helper to validate verified Cashfree order payload against our stored order
 */
function validateVerifiedOrderConsistency(
  stored: CashfreeOrderRecord,
  cfOrderData: any
): { ok: boolean; reason?: string } {
  if (!cfOrderData || typeof cfOrderData !== 'object') {
    return { ok: false, reason: 'Empty order verification response from Cashfree.' };
  }
  if (cfOrderData.order_id && String(cfOrderData.order_id) !== stored.orderId) {
    return { ok: false, reason: 'Cashfree order ID mismatch.' };
  }
  const cfCurrency = String(cfOrderData.order_currency || '').toUpperCase();
  if (cfCurrency && cfCurrency !== stored.currency.toUpperCase()) {
    return { ok: false, reason: `Currency mismatch: expected ${stored.currency}, got ${cfCurrency}.` };
  }
  const cfAmount = Number(cfOrderData.order_amount);
  if (!Number.isFinite(cfAmount) || Math.abs(cfAmount - stored.amount) > 0.01) {
    return { ok: false, reason: `Amount mismatch: expected ${stored.amount}, got ${cfOrderData.order_amount}.` };
  }
  return { ok: true };
}

/**
 * Sanitize order record before sending to client (omit sensitive internal fields)
 */
function toPublicOrderView(order: CashfreeOrderRecord) {
  return {
    orderId: order.orderId,
    planId: order.planId,
    billingCycle: order.billingCycle,
    amount: order.amount,
    currency: order.currency,
    status: order.status,
    environment: order.environment,
    cfPaymentId: order.cfPaymentId,
    paymentMethod: order.paymentMethod,
    paidAt: order.paidAt,
    createdAt: order.createdAt,
    isCredited: order.isCredited,
  };
}

// -------------------------------------------------------------
// 1. GET /config - Returns non-secret Cashfree gateway config
// -------------------------------------------------------------
cashfreeRouter.get('/config', (_req, res) => {
  const config = getCashfreeConfig();
  return res.json({
    success: true,
    hasCredentials: config.hasCredentials,
    environment: config.env,
    apiVersion: config.apiVersion,
  });
});

// -------------------------------------------------------------
// 2. POST /create-order - Create real Cashfree order with server-validated pricing
// -------------------------------------------------------------
cashfreeRouter.post('/create-order', createOrderLimiter, async (req, res) => {
  try {
    const config = getCashfreeConfig();
    if (!config.hasCredentials) {
      return res.status(503).json({
        success: false,
        code: 'PAYMENT_GATEWAY_UNCONFIGURED',
        error: 'Cashfree payment gateway is not configured. Please set CASHFREE_APP_ID and CASHFREE_SECRET_KEY in server environment secrets.',
      });
    }

    const {
      amount,
      currency = 'INR',
      planId = 'pro',
      billingCycle = 'monthly',
      userId,
      customerName,
      customerEmail,
      customerPhone,
      notes,
    } = req.body || {};

    const cleanCurrency = String(currency || 'INR').trim().toUpperCase();
    if (!SUPPORTED_CURRENCIES.has(cleanCurrency)) {
      return res.status(400).json({
        success: false,
        error: `Unsupported currency "${cleanCurrency}". Only INR is accepted.`,
      });
    }

    const cleanPlanId = String(planId || '').trim().toLowerCase();
    const rawCycle = String(billingCycle || 'monthly').toLowerCase();
    const cleanCycle: 'monthly' | 'yearly' = rawCycle === 'yearly' || rawCycle === 'annual' ? 'yearly' : 'monthly';

    // Determine authoritative server-side price
    let authoritativeAmount: number;
    if (PLAN_PRICING[cleanPlanId]) {
      authoritativeAmount = PLAN_PRICING[cleanPlanId][cleanCycle];
    } else if (cleanPlanId.startsWith('ad_') || cleanPlanId === 'campaign' || cleanPlanId === 'custom_campaign') {
      // Custom ad takeover flight: enforce strict sensible bounds (₹499 – ₹500,000)
      const parsed = Number(amount);
      if (!Number.isFinite(parsed) || parsed < 499 || parsed > 500000) {
        return res.status(400).json({
          success: false,
          error: 'Invalid campaign order amount. Must be between ₹499 and ₹500,000.',
        });
      }
      authoritativeAmount = Math.round(parsed * 100) / 100;
    } else {
      return res.status(400).json({
        success: false,
        error: `Unknown plan "${cleanPlanId}".`,
      });
    }

    const cleanEmail = String(customerEmail || '').trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({
        success: false,
        error: 'A valid customer email address is required.',
      });
    }

    const rawPhone = String(customerPhone || '9876543210').replace(/[^0-9]/g, '');
    const cleanPhone = rawPhone.length >= 10 ? rawPhone.slice(-10) : '9876543210';
    const cleanName = String(customerName || 'Customer').trim().slice(0, 80) || 'Customer';
    const cleanUserId = String(userId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'guest';

    // Generate cryptographically unpredictable order ID
    const orderId = `cf_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;

    const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
    const host = req.headers['x-forwarded-host'] || req.get('host') || 'shareinair.com';
    const origin = (process.env.APP_URL || `${proto}://${host}`).replace(/\/$/, '');

    const returnUrl = `${origin}/api/payments/cashfree/return?order_id={order_id}`;
    const notifyUrl = `${origin}/api/payments/cashfree/webhook`;

    const customerId = (cleanUserId === 'guest' ? `cust_${crypto.randomBytes(6).toString('hex')}` : cleanUserId).slice(0, 48);

    const sanitizedNotes: Record<string, string> = {};
    if (notes && typeof notes === 'object') {
      for (const [k, v] of Object.entries(notes).slice(0, 5)) {
        sanitizedNotes[String(k).slice(0, 40)] = String(v ?? '').slice(0, 120);
      }
    }

    const payload = {
      order_id: orderId,
      order_amount: authoritativeAmount,
      order_currency: cleanCurrency,
      customer_details: {
        customer_id: customerId,
        customer_name: cleanName,
        customer_email: cleanEmail,
        customer_phone: cleanPhone,
      },
      order_meta: {
        return_url: returnUrl,
        notify_url: notifyUrl,
      },
      order_note: `ShareInAir ${cleanPlanId.toUpperCase()} (${cleanCycle})`,
      order_tags: {
        planId: cleanPlanId,
        billingCycle: cleanCycle,
        userId: cleanUserId,
        ...sanitizedNotes,
      },
    };

    const cfRes = await callCashfreeApi('/orders', 'POST', payload);

    if (!cfRes.ok || !cfRes.data?.payment_session_id) {
      console.error(`[Cashfree] Order creation rejected (HTTP ${cfRes.status})`);
      return res.status(cfRes.status >= 400 && cfRes.status < 500 ? cfRes.status : 502).json({
        success: false,
        error: cfRes.data?.message || 'Cashfree rejected the order creation request.',
        code: cfRes.data?.code || 'CASHFREE_ORDER_FAILED',
      });
    }

    const now = Date.now();
    const record: CashfreeOrderRecord = {
      orderId,
      cfOrderId: String(cfRes.data.cf_order_id || ''),
      paymentSessionId: cfRes.data.payment_session_id,
      userId: cleanUserId,
      customerEmail: cleanEmail,
      customerName: cleanName,
      customerPhone: cleanPhone,
      planId: cleanPlanId,
      billingCycle: cleanCycle,
      amount: authoritativeAmount,
      currency: cleanCurrency,
      status: 'CREATED',
      environment: config.env,
      notes: sanitizedNotes,
      createdAt: now,
      updatedAt: now,
      isCredited: false,
    };

    ordersStore.set(orderId, record);
    saveOrdersToDisk();

    return res.json({
      success: true,
      orderId,
      cfOrderId: record.cfOrderId,
      paymentSessionId: record.paymentSessionId,
      orderAmount: authoritativeAmount,
      orderCurrency: cleanCurrency,
      environment: config.env,
    });
  } catch (err: any) {
    console.error('[Cashfree] create-order error:', err?.message || 'Unknown error');
    return res.status(500).json({
      success: false,
      error: 'Unable to initialize payment order. Please try again later.',
    });
  }
});

// -------------------------------------------------------------
// 3. POST /verify-order - Strict server-side verification directly with Cashfree API
//    NEVER accepts simulateSuccess, NEVER fabricates unknown orders as SUCCESS
// -------------------------------------------------------------
cashfreeRouter.post('/verify-order', verifyOrderLimiter, async (req, res) => {
  try {
    const body = req.body || {};

    // Explicitly reject any attempt to use legacy payment simulation flags
    if (body.simulateSuccess === true || body.simulate === true || body.bypass === true) {
      return res.status(403).json({
        success: false,
        isPaid: false,
        error: 'Payment simulation and bypass parameters are strictly prohibited.',
      });
    }

    const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
    if (!orderId || !/^[A-Za-z0-9_-]{6,80}$/.test(orderId)) {
      return res.status(400).json({
        success: false,
        isPaid: false,
        error: 'A valid orderId is required.',
      });
    }

    // Never trust or create unknown order IDs
    const order = ordersStore.get(orderId);
    if (!order) {
      return res.status(404).json({
        success: false,
        isPaid: false,
        status: 'FAILED',
        error: 'Payment order not found.',
      });
    }

    // Already verified and credited idempotently
    if (order.status === 'SUCCESS' && order.isCredited) {
      return res.json({
        success: true,
        isPaid: true,
        alreadyProcessed: true,
        status: 'SUCCESS',
        orderId: order.orderId,
        cfPaymentId: order.cfPaymentId,
        paymentMethod: order.paymentMethod,
        order: toPublicOrderView(order),
      });
    }

    const config = getCashfreeConfig();
    if (!config.hasCredentials) {
      return res.status(503).json({
        success: false,
        isPaid: false,
        error: 'Cashfree payment gateway credentials are not configured on the server.',
      });
    }

    // Query authoritative Cashfree order status + payments list directly from Cashfree API
    const [orderCheck, paymentsCheck] = await Promise.all([
      callCashfreeApi(`/orders/${encodeURIComponent(orderId)}`, 'GET'),
      callCashfreeApi(`/orders/${encodeURIComponent(orderId)}/payments`, 'GET'),
    ]);

    if (!orderCheck.ok) {
      return res.status(502).json({
        success: false,
        isPaid: false,
        status: order.status,
        error: 'Unable to verify order status with Cashfree.',
      });
    }

    const cfOrderData = orderCheck.data || {};
    const consistency = validateVerifiedOrderConsistency(order, cfOrderData);
    if (!consistency.ok) {
      logAuditEvent({
        actor: 'payment-security@shareinair.com',
        action: 'PAYMENT_TAMPER_DETECTED',
        targetType: 'system',
        targetId: orderId,
        details: `Order verification rejected: ${consistency.reason}`,
        severity: 'critical',
      });
      return res.status(400).json({
        success: false,
        isPaid: false,
        status: 'FAILED',
        error: 'Payment amount, currency, or order details did not match.',
      });
    }

    const cfOrderStatus = String(cfOrderData.order_status || '').toUpperCase();
    const paymentsList = Array.isArray(paymentsCheck.data) ? paymentsCheck.data : [];

    const successfulPayment = paymentsList.find(
      (p: any) =>
        String(p?.payment_status || '').toUpperCase() === 'SUCCESS' &&
        Math.abs(Number(p?.payment_amount ?? cfOrderData.order_amount) - order.amount) <= 0.01 &&
        String(p?.payment_currency || order.currency).toUpperCase() === order.currency.toUpperCase()
    );

    if (cfOrderStatus === 'PAID' && successfulPayment) {
      const paymentMethodStr =
        successfulPayment.payment_group ||
        (successfulPayment.payment_method ? Object.keys(successfulPayment.payment_method)[0] : 'Cashfree PG');

      const result = creditOrderIdempotently(order, 'api', {
        cfPaymentId: String(successfulPayment.cf_payment_id || ''),
        paymentMethod: String(paymentMethodStr).toUpperCase(),
        paymentMessage: String(successfulPayment.payment_message || 'Transaction verified with Cashfree'),
        bankReference: String(successfulPayment.bank_reference || ''),
      });

      return res.json({
        success: true,
        isPaid: true,
        alreadyProcessed: !result.creditedNow,
        status: 'SUCCESS',
        orderId: order.orderId,
        cfPaymentId: order.cfPaymentId,
        paymentMethod: order.paymentMethod,
        order: toPublicOrderView(result.order),
      });
    }

    // Update non-paid states cleanly
    const failedPayment = paymentsList.find((p: any) =>
      ['FAILED', 'USER_DROPPED', 'CANCELLED'].includes(String(p?.payment_status || '').toUpperCase())
    );

    if (cfOrderStatus === 'EXPIRED' || cfOrderStatus === 'TERMINATED') {
      order.status = 'CANCELLED';
    } else if (failedPayment) {
      order.status = 'FAILED';
      order.paymentMessage = String(failedPayment.payment_message || 'Payment failed');
    } else {
      order.status = 'PENDING';
    }
    order.updatedAt = Date.now();
    ordersStore.set(orderId, order);
    saveOrdersToDisk();

    return res.json({
      success: false,
      isPaid: false,
      status: order.status,
      orderId: order.orderId,
      error:
        order.status === 'PENDING'
          ? 'Payment has not been completed yet.'
          : order.paymentMessage || 'Payment was not successful.',
      order: toPublicOrderView(order),
    });
  } catch (err: any) {
    console.error('[Cashfree] verify-order error:', err?.message || 'Unknown error');
    return res.status(500).json({
      success: false,
      isPaid: false,
      error: 'Unable to verify payment status right now.',
    });
  }
});

// -------------------------------------------------------------
// 4. GET /orders/:orderId - Strict lookup (404 for unknown orders!)
// -------------------------------------------------------------
cashfreeRouter.get('/orders/:orderId', verifyOrderLimiter, (req, res) => {
  const orderId = String(req.params.orderId || '').trim();
  if (!orderId || !/^[A-Za-z0-9_-]{6,80}$/.test(orderId)) {
    return res.status(400).json({ success: false, error: 'Invalid order ID format.' });
  }

  const order = ordersStore.get(orderId);
  if (!order) {
    return res.status(404).json({
      success: false,
      error: 'Order not found.',
    });
  }

  return res.json({
    success: true,
    order: toPublicOrderView(order),
  });
});

// -------------------------------------------------------------
// 5. POST /webhook - Strictly signature-verified Cashfree Webhook Handler
// -------------------------------------------------------------
cashfreeRouter.post('/webhook', async (req, res) => {
  try {
    const signature = req.headers['x-webhook-signature'] as string | undefined;
    const timestamp = req.headers['x-webhook-timestamp'] as string | undefined;
    // Prefer exact rawBody preserved by Express verify hook; fall back to JSON serialization only if unavailable
    const rawBody =
      typeof (req as any).rawBody === 'string'
        ? (req as any).rawBody
        : typeof req.body === 'string'
        ? req.body
        : JSON.stringify(req.body || {});

    const sigCheck = verifyCashfreeWebhookSignature(timestamp, rawBody, signature);
    if (!sigCheck.valid) {
      logAuditEvent({
        actor: 'payment-security@shareinair.com',
        action: 'WEBHOOK_SIGNATURE_REJECTED',
        targetType: 'system',
        targetId: 'cashfree_webhook',
        details: `Rejected Cashfree webhook: ${sigCheck.reason}`,
        severity: 'warning',
      });
      return res.status(401).json({
        success: false,
        error: sigCheck.reason || 'Invalid or missing webhook signature.',
      });
    }

    const event = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const eventType = String(event.type || '').toUpperCase();
    const orderData = event.data?.order || {};
    const paymentData = event.data?.payment || {};
    const orderId = String(orderData.order_id || '').trim();

    if (!orderId) {
      return res.status(400).json({ success: false, error: 'Missing order_id in webhook payload.' });
    }

    const order = ordersStore.get(orderId);
    if (!order) {
      // Do NOT create fake orders from webhooks; acknowledge unknown order safely
      return res.status(404).json({ success: false, error: 'Referenced order does not exist.' });
    }

    // Validate amount & currency match stored order
    const consistency = validateVerifiedOrderConsistency(order, orderData);
    if (!consistency.ok) {
      return res.status(400).json({ success: false, error: 'Webhook order details mismatch.' });
    }

    if (
      eventType === 'PAYMENT_SUCCESS_WEBHOOK' &&
      String(paymentData.payment_status || '').toUpperCase() === 'SUCCESS'
    ) {
      const paymentMethodStr =
        paymentData.payment_group ||
        (paymentData.payment_method ? Object.keys(paymentData.payment_method)[0] : 'Cashfree PG');

      order.webhookProcessed = true;
      creditOrderIdempotently(order, 'webhook', {
        cfPaymentId: String(paymentData.cf_payment_id || ''),
        paymentMethod: String(paymentMethodStr).toUpperCase(),
        paymentMessage: String(paymentData.payment_message || 'Verified via signed Cashfree webhook'),
        bankReference: String(paymentData.bank_reference || ''),
      });
    } else if (
      eventType === 'PAYMENT_FAILED_WEBHOOK' ||
      eventType === 'PAYMENT_USER_DROPPED_WEBHOOK'
    ) {
      if (!order.isCredited) {
        order.status = eventType === 'PAYMENT_USER_DROPPED_WEBHOOK' ? 'CANCELLED' : 'FAILED';
        order.paymentMessage = String(paymentData.payment_message || 'Payment failed');
        order.updatedAt = Date.now();
        ordersStore.set(orderId, order);
        saveOrdersToDisk();
      }
    }

    return res.json({ success: true, received: true });
  } catch (err: any) {
    console.error('[Cashfree] Webhook handler error:', err?.message || 'Unknown error');
    return res.status(500).json({ success: false, error: 'Webhook processing error.' });
  }
});

// -------------------------------------------------------------
// 6. GET /return - Read-only redirect back to frontend (NEVER activates subscription directly!)
// -------------------------------------------------------------
cashfreeRouter.get('/return', (req, res) => {
  const rawOrderId = String(req.query.order_id || '').trim();
  const safeOrderId = /^[A-Za-z0-9_-]{6,80}$/.test(rawOrderId) ? rawOrderId : '';
  const redirectTarget = safeOrderId
    ? `/?payment_return=1&order_id=${encodeURIComponent(safeOrderId)}`
    : `/?payment_return=1`;

  // Strictly read-only redirect: frontend must call POST /verify-order which checks Cashfree API
  return res.redirect(302, redirectTarget);
});
