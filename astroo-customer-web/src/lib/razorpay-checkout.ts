'use client';

import { api } from './api-client';

const RAZORPAY_CHECKOUT_SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';

let scriptPromise: Promise<void> | null = null;

/**
 * Dynamically load Razorpay Standard Web Checkout script from Razorpay CDN.
 * Never bundles or self-hosts checkout.js.
 */
export function loadRazorpayCheckoutScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Razorpay Checkout can only open in a browser.'));
  }
  if (typeof (window as any).Razorpay === 'function') {
    return Promise.resolve();
  }
  if (scriptPromise) {
    return scriptPromise;
  }

  scriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${RAZORPAY_CHECKOUT_SCRIPT_URL}"]`
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => {
          scriptPromise = null;
          reject(new Error('Failed to load Razorpay Checkout script.'));
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = RAZORPAY_CHECKOUT_SCRIPT_URL;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error('Unable to load Razorpay Checkout. Check your network or CSP settings.'));
    };
    document.body.appendChild(script);
  });

  return scriptPromise;
}

export interface CreateCheckoutOrderInput {
  purpose?: 'WALLET_RECHARGE' | 'ORDER' | 'CONSULTATION' | 'SUBSCRIPTION';
  order_id?: string;
  product_id?: string;
  service_id?: string;
  quantity?: number;
  pack_amount?: number;
  amount?: number;
  currency?: string;
  customer_name?: string;
  customer_email?: string;
  customer_phone?: string;
}

export interface RazorpayVerifyResponse {
  verified: boolean;
  order_id: string;
  payment_id: string;
  internal_order_id?: string | null;
  already_paid?: boolean;
  status: string;
  wallet_balance?: number | null;
}

export interface OpenRazorpayCheckoutOptions {
  orderInput: CreateCheckoutOrderInput;
  description: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  notes?: Record<string, string>;
  brandColor?: string;
}

export type RazorpayCheckoutOutcome =
  | { status: 'paid'; verification: RazorpayVerifyResponse; orderId: string }
  | { status: 'dismissed'; orderId: string };

/**
 * Execute the full Razorpay Standard Web Checkout flow:
 * 1. Create order on backend (POST /api/create-order)
 * 2. Load checkout.js & open Razorpay modal using returned key_id/order_id/amount/currency
 * 3. Verify payment signature server-side (POST /api/verify-payment) inside handler
 */
export async function openRazorpayCheckout(
  options: OpenRazorpayCheckoutOptions
): Promise<RazorpayCheckoutOutcome> {
  // Step 1: Create server-side order BEFORE opening modal
  const order = await api.post('/api/create-order', options.orderInput);
  if (!order?.order_id || !order?.key_id || !order?.amount) {
    throw new Error('Could not initialize payment order. Please try again.');
  }

  // Step 2: Ensure checkout.js is loaded from Razorpay CDN
  await loadRazorpayCheckoutScript();
  const RazorpayCtor = (window as any).Razorpay;
  if (typeof RazorpayCtor !== 'function') {
    throw new Error('Razorpay Checkout failed to initialize in the browser.');
  }

  // Step 3: Open modal & verify signature strictly on backend
  return new Promise<RazorpayCheckoutOutcome>((resolve, reject) => {
    let settled = false;

    const rzp = new RazorpayCtor({
      key: order.key_id,
      amount: order.amount,
      currency: order.currency || 'INR',
      name: 'Astrotime Global',
      description: options.description,
      order_id: order.order_id,
      prefill: {
        name: options.prefill?.name || options.orderInput.customer_name || '',
        email: options.prefill?.email || options.orderInput.customer_email || '',
        contact: options.prefill?.contact || options.orderInput.customer_phone || '',
      },
      notes: {
        ...(options.notes || {}),
        order_id: order.internal_order_id || order.order_id,
      },
      theme: {
        color: options.brandColor || '#F7C93E',
      },
      handler: async (resp: {
        razorpay_payment_id: string;
        razorpay_order_id: string;
        razorpay_signature: string;
      }) => {
        if (settled) return;
        settled = true;
        try {
          const verification: RazorpayVerifyResponse = await api.post('/api/verify-payment', {
            razorpay_payment_id: resp.razorpay_payment_id,
            razorpay_order_id: resp.razorpay_order_id,
            razorpay_signature: resp.razorpay_signature,
          });
          if (!verification?.verified) {
            reject(new Error('Payment signature verification failed.'));
            return;
          }
          resolve({
            status: 'paid',
            verification,
            orderId: order.order_id,
          });
        } catch (err: any) {
          reject(new Error(err?.message || 'Payment verification failed.'));
        }
      },
      modal: {
        ondismiss: () => {
          if (settled) return;
          settled = true;
          resolve({ status: 'dismissed', orderId: order.order_id });
        },
      },
    });

    rzp.on('payment.failed', (failureResp: any) => {
      if (settled) return;
      settled = true;
      const errDesc =
        failureResp?.error?.description ||
        failureResp?.error?.reason ||
        'Payment failed at bank/gateway. Please try again.';
      reject(new Error(errDesc));
    });

    rzp.open();
  });
}
