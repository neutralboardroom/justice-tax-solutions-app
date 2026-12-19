'use strict';

const { PROFESSIONAL_CATEGORIES } = require('./taxProfessionalCategories');

const VERSION = '0.1.147';
const USER_PLATFORM_PRICE_CENTS = 0;
const INDIVIDUAL_MONTHLY_CENTS = 1500;
const INDIVIDUAL_ANNUAL_CENTS = 15000;

const FIRM_DISCOUNT_TIERS = Object.freeze([
  { minSeats: 2, maxSeats: 4, discountPercent: 10 },
  { minSeats: 5, maxSeats: 9, discountPercent: 15 },
  { minSeats: 10, maxSeats: 24, discountPercent: 20 },
  { minSeats: 25, maxSeats: null, discountPercent: 25 }
]);

function seatDiscountPercent(seats = 1) {
  const count = Math.max(1, Math.floor(Number(seats) || 1));
  const tier = FIRM_DISCOUNT_TIERS.find((row) => count >= row.minSeats && (row.maxSeats === null || count <= row.maxSeats));
  return tier ? tier.discountPercent : 0;
}

function membershipQuote({ seats = 1, interval = 'monthly' } = {}) {
  const seatCount = Math.max(1, Math.floor(Number(seats) || 1));
  const normalizedInterval = String(interval || 'monthly').toLowerCase() === 'annual' ? 'annual' : 'monthly';
  const basePerSeatCents = normalizedInterval === 'annual' ? INDIVIDUAL_ANNUAL_CENTS : INDIVIDUAL_MONTHLY_CENTS;
  const discountPercent = seatCount === 1 ? 0 : seatDiscountPercent(seatCount);
  const subtotalCents = basePerSeatCents * seatCount;
  const discountCents = Math.round(subtotalCents * discountPercent / 100);
  const totalCents = subtotalCents - discountCents;
  return {
    seats: seatCount,
    interval: normalizedInterval,
    base_per_seat_cents: basePerSeatCents,
    discount_percent: discountPercent,
    subtotal_cents: subtotalCents,
    discount_cents: discountCents,
    total_cents: totalCents,
    effective_per_seat_cents: Math.round(totalCents / seatCount)
  };
}

function enabledByEither(env, currentKey, legacyKey) {
  return env[currentKey] === 'true' || env[legacyKey] === 'true';
}

function checkoutReadiness(env = process.env) {
  const blockers = [];
  if (!env.STRIPE_SECRET_KEY) blockers.push('STRIPE_SECRET_KEY is not configured.');
  if (!env.STRIPE_WEBHOOK_SECRET) blockers.push('STRIPE_WEBHOOK_SECRET is not configured.');
  if (env.PRODUCTION_PAYMENT_CONFIGURED !== 'true') blockers.push('PRODUCTION_PAYMENT_CONFIGURED is not true.');
  if (!enabledByEither(env, 'PROFESSIONAL_MEMBERSHIP_CHECKOUT_ENABLED', 'ATTORNEY_MEMBERSHIP_CHECKOUT_ENABLED')) blockers.push('PROFESSIONAL_MEMBERSHIP_CHECKOUT_ENABLED is not true.');
  if (!enabledByEither(env, 'OWNER_APPROVED_PROFESSIONAL_MEMBERSHIP_PRICING', 'OWNER_APPROVED_ATTORNEY_MEMBERSHIP_PRICING')) blockers.push('OWNER_APPROVED_PROFESSIONAL_MEMBERSHIP_PRICING is not true.');
  return { enabled: blockers.length === 0, blockers };
}

function professionalPlan(readiness) {
  return {
    individual: {
      monthly_cents: INDIVIDUAL_MONTHLY_CENTS,
      monthly_label: '$15/month',
      annual_cents: INDIVIDUAL_ANNUAL_CENTS,
      annual_label: '$150/year'
    },
    organizations: {
      basis: 'per seat',
      monthly_base_per_seat_cents: INDIVIDUAL_MONTHLY_CENTS,
      annual_base_per_seat_cents: INDIVIDUAL_ANNUAL_CENTS,
      discounts: FIRM_DISCOUNT_TIERS.map((row) => ({ ...row }))
    },
    supported_claimable_categories: PROFESSIONAL_CATEGORIES.filter((item) => item.claimable).map((item) => ({ key: item.key, label: item.label, profile_types: item.profile_types })),
    checkout_enabled: readiness.enabled,
    checkout_blockers: readiness.blockers,
    no_guarantee: 'Membership does not guarantee profile views, inquiries, clients, ranking, revenue, or tax, legal, accounting, or financial outcomes.',
    claim_boundary: 'Profile claims, corrections, and credential review remain separate from payment. Paying does not verify a credential or make a profile publishable.'
  };
}

function publicPricingModel(env = process.env) {
  const readiness = checkoutReadiness(env);
  const professionals = professionalPlan(readiness);
  return {
    version: VERSION,
    model: 'FREE_FOR_PUBLIC_USERS_TAX_PROFESSIONAL_AND_ORGANIZATION_MEMBERSHIPS_PAY',
    public_users: {
      platform_price_cents: USER_PLATFORM_PRICE_CENTS,
      price_label: '$0',
      promise: 'Justice Tax Solutions public guidance, supported self-service and AI-assisted tools when enabled, organizers, and public professional discovery are free to users.',
      checkout_allowed: false,
      boundary: 'Government charges and separately retained third-party professional fees are outside the platform price.'
    },
    professionals,
    attorneys: professionals,
    taxpayer_case_checkout: {
      enabled: false,
      reason: 'The current platform model does not charge public users for case, organizer, review-routing, or self-service access.'
    }
  };
}

module.exports = {
  VERSION,
  USER_PLATFORM_PRICE_CENTS,
  INDIVIDUAL_MONTHLY_CENTS,
  INDIVIDUAL_ANNUAL_CENTS,
  FIRM_DISCOUNT_TIERS,
  seatDiscountPercent,
  membershipQuote,
  checkoutReadiness,
  publicPricingModel
};
