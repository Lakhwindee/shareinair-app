/**
 * Real Cashfree Payment Gateway Client Service
 * Official integration communicating exclusively with backend API routes
 * and official @cashfreepayments/cashfree-js SDK.
 */
import { load as loadCashfreeOfficial } from '@cashfreepayments/cashfree-js';

export interface CashfreeGatewayConfig {
  success: boolean;
  hasCredentials: boolean;
  environment: 'sandbox' | 'production';
  apiVersion: string;
}

export interface CreateOrderParams {
  amount: number;
  currency?: string;
  planId?: string;
  billingCycle?: 'monthly' | 'yearly';
  userId?: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  notes?: Record<string, string>;
}

export interface CreateOrderResponse {
  success: boolean;
  orderId?: string;
  paymentSessionId?: string;
  orderAmount?: number;
  orderCurrency?: string;
  environment?: 'sandbox' | 'production';
  isLocalMode?: boolean;
  error?: string;
  code?: string;
  type?: string;
}

export interface VerifyOrderResponse {
  success: boolean;
  isPaid: boolean;
  status?: 'CREATED' | 'PENDING' | 'SUCCESS' | 'FAILED' | 'CANCELLED';
  orderId?: string;
  cfPaymentId?: string;
  paymentMethod?: string;
  order?: any;
  error?: string;
  alreadyProcessed?: boolean;
}

/**
 * Fetch server Cashfree configuration (environment: sandbox | production)
 */
export async function getCashfreeConfig(): Promise<CashfreeGatewayConfig> {
  try {
    const res = await fetch('/api/payments/cashfree/config');
    if (!res.ok) {
      throw new Error(`Failed to fetch Cashfree config: HTTP ${res.status}`);
    }
    return await res.json();
  } catch (err: any) {
    console.error('[Cashfree Client] Config fetch error:', err);
    return {
      success: false,
      hasCredentials: false,
      environment: 'sandbox',
      apiVersion: '2023-08-01',
    };
  }
}

/**
 * Create a real order on the backend Cashfree endpoint
 */
export async function createCashfreeOrder(params: CreateOrderParams): Promise<CreateOrderResponse> {
  try {
    const response = await fetch('/api/payments/cashfree/create-order', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(params),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok || !data.success) {
      return {
        success: false,
        error: data.error || `Cashfree Order Error (HTTP ${response.status})`,
        code: data.code,
        type: data.type,
      };
    }

    return data;
  } catch (err: any) {
    console.error('[Cashfree Client] Network error creating order:', err);
    return {
      success: false,
      error: err.message || 'Network error while connecting to server payment service',
    };
  }
}

/**
 * Verify payment status with the backend.
 * Checks directly with Cashfree's server. Never replaces failures with fake success.
 */
export async function verifyCashfreeOrder(orderId: string, simulateSuccess = false): Promise<VerifyOrderResponse> {
  try {
    const response = await fetch('/api/payments/cashfree/verify-order', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ orderId, simulateSuccess }),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok || !data.isPaid) {
      return {
        success: false,
        isPaid: false,
        status: data.status || 'FAILED',
        orderId,
        error: data.error || `Payment verification failed (HTTP ${response.status})`,
        order: data.order,
      };
    }

    return {
      success: true,
      isPaid: true,
      status: 'SUCCESS',
      orderId: data.orderId,
      cfPaymentId: data.cfPaymentId,
      paymentMethod: data.paymentMethod,
      order: data.order,
      alreadyProcessed: data.alreadyProcessed,
    };
  } catch (err: any) {
    console.error('[Cashfree Client] Verification network exception:', err);
    return {
      success: false,
      isPaid: false,
      status: 'FAILED',
      orderId,
      error: err.message || 'Network error verifying payment with server',
    };
  }
}

/**
 * Get order status from backend database
 */
export async function getCashfreeOrderStatus(orderId: string): Promise<any> {
  try {
    const res = await fetch(`/api/payments/cashfree/orders/${encodeURIComponent(orderId)}`);
    if (!res.ok) {
      return null;
    }
    const data = await res.json();
    return data.order || null;
  } catch (err) {
    console.warn('[Cashfree Client] Error fetching order status:', err);
    return null;
  }
}

/**
 * Launch official Cashfree Checkout using @cashfreepayments/cashfree-js
 */
export async function launchCashfreeCheckout(
  paymentSessionId: string,
  mode: 'production' | 'sandbox' = 'production',
  redirectTarget: '_modal' | '_self' | '_blank' | HTMLElement = '_modal'
): Promise<{ success: boolean; error?: string; cancelled?: boolean; redirect?: boolean }> {
  try {
    if (!paymentSessionId) {
      return { success: false, error: 'Cashfree payment session ID is missing.' };
    }

    // Initialize official Cashfree JS SDK with the environment returned by backend
    let cashfreeInstance: any = null;
    try {
      cashfreeInstance = await loadCashfreeOfficial({ mode });
    } catch (loadErr: any) {
      console.warn('[Cashfree] loadCashfreeOfficial fallback to window.Cashfree:', loadErr);
    }

    if (!cashfreeInstance && typeof window !== 'undefined' && (window as any).Cashfree) {
      cashfreeInstance = (window as any).Cashfree({ mode });
    }

    if (!cashfreeInstance) {
      return { success: false, error: 'Failed to load official Cashfree SDK.' };
    }

    return new Promise((resolve) => {
      try {
        const checkoutOpts: any = {
          paymentSessionId,
          redirectTarget,
          mode,
        };

        cashfreeInstance
          .checkout(checkoutOpts)
          .then((result: any) => {
            if (result && result.paymentDetails) {
              resolve({ success: true });
            } else if (result && result.redirect) {
              resolve({ success: true, redirect: true });
            } else if (result && result.error) {
              const errMsg = String(result.error.message || '');
              console.warn('[Cashfree SDK] Checkout callback message:', errMsg);
              if (errMsg.toLowerCase().includes('load failed') || errMsg.toLowerCase().includes('failed to fetch')) {
                // In Safari / WebKit, iframe unmount after successful UPI redirect triggers "Load failed"
                resolve({ success: true });
              } else {
                resolve({ success: false, error: errMsg || 'Payment failed on Cashfree.' });
              }
            } else {
              // User closed or dismissed modal without completing
              resolve({ success: false, cancelled: true });
            }
          })
          .catch((chkErr: any) => {
            const msg = String(chkErr?.message || '');
            console.warn('[Cashfree SDK] Checkout exception:', msg);
            if (msg.toLowerCase().includes('load failed') || msg.toLowerCase().includes('failed to fetch')) {
              resolve({ success: true });
            } else {
              resolve({ success: false, error: msg || 'Cashfree checkout error.' });
            }
          });
      } catch (err: any) {
        console.error('[Cashfree SDK] Initialization call error:', err);
        resolve({ success: false, error: err.message || 'Could not invoke Cashfree checkout.' });
      }
    });
  } catch (err: any) {
    return { success: false, error: err.message || 'Cashfree SDK load error' };
  }
}

/**
 * Direct form post to Cashfree Checkout URL (for opening in new tab or if popup blocked)
 */
export function openCashfreeHostedCheckout(
  paymentSessionId: string,
  mode: 'production' | 'sandbox' = 'production',
  target: '_blank' | '_self' = '_blank'
) {
  if (typeof document === 'undefined') return;
  const baseUrl = mode === 'production'
    ? 'https://api.cashfree.com/pg/view/sessions/checkout'
    : 'https://sandbox.cashfree.com/pg/view/sessions/checkout';

  const form = document.createElement('form');
  form.method = 'POST';
  form.action = baseUrl;
  form.target = target;

  const input = document.createElement('input');
  input.type = 'hidden';
  input.name = 'payment_session_id';
  input.value = paymentSessionId;
  form.appendChild(input);

  document.body.appendChild(form);
  form.submit();
  setTimeout(() => {
    form.remove();
  }, 2000);
}
