import Stripe from "stripe";

let stripeClient = null;

// Stripe is optional: without STRIPE_SECRET_KEY the payment module runs in
// clearly-labelled mock mode instead of crashing server boot.
export function isStripeConfigured() {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

export function getStripe() {
  if (!isStripeConfigured()) return null;
  if (!stripeClient) {
    stripeClient = new Stripe(process.env.STRIPE_SECRET_KEY);
  }
  return stripeClient;
}
