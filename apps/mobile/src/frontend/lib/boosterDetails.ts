/** Explicit reviewed public business destinations; parsing never guesses a linked account. */
export type BoosterPublicDetails = { website_url: string | null; contact_email: string | null; contact_phone: string | null; public_profile_id: string | null };
export type BoosterDetailsField = keyof BoosterPublicDetails;
export type BoosterDetailsErrors = Partial<Record<BoosterDetailsField, string>>;
export const BOOSTER_DETAILS_FIELDS: readonly BoosterDetailsField[] = ['website_url', 'contact_email', 'contact_phone', 'public_profile_id'];
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const domain = (host: string) => host.split('.').every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label));
// Business destinations require a DNS hostname; direct IPs and known local/reserved namespaces are not public links.
const publicWebsiteHost = (host: string) => domain(host) && host.includes('.') && !/^[0-9.]+$/.test(host)
 && !/(^|\.)(localhost|local|internal|home|lan|corp|test|invalid|example|onion)$|\.home\.arpa$/i.test(host);
const messages: Record<BoosterDetailsField, string> = {
 website_url: 'Add a safe HTTPS business website of 2048 characters or fewer.',
 contact_email: 'Add a public business email of 254 characters or fewer.',
 contact_phone: 'Add a public business phone with 7–15 digits and 40 characters or fewer.',
 public_profile_id: 'Use the exact reviewed Ala profile ID, or leave the account link blank.',
};
/** @purpose Normalize explicit optional business fields; malformed fields remain null with field-specific errors. */
export function normalizeBoosterDetails(raw: unknown): { details: BoosterPublicDetails; errors: BoosterDetailsErrors } {
 const row = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
 const details: BoosterPublicDetails = { website_url: null, contact_email: null, contact_phone: null, public_profile_id: null }, errors: BoosterDetailsErrors = {};
 for (const field of BOOSTER_DETAILS_FIELDS) {
  const input = row[field];
  if (input == null) continue;
  if (typeof input !== 'string' || /[\u0000-\u001f\u007f]/.test(input)) { errors[field] = messages[field]; continue; }
  const value = input.trim(); if (!value) continue;
  let normalized = value, valid = false;
  if (field === 'website_url') {
   try {
    const url = new URL(value);
    normalized = url.toString();
    valid = url.protocol === 'https:' && !url.username && !url.password && publicWebsiteHost(url.hostname)
     && normalized.length <= 2048 && !/^https:\/\/[^/?#]*@/i.test(value)
     && !/[\s\\<>\"]/.test(value) && !/%0[ad]/i.test(value);
   } catch { valid = false; }
  } else if (field === 'contact_email') {
   normalized = value.toLowerCase(); const [local, host] = normalized.split('@');
   valid = normalized.length <= 254 && /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,63}$/.test(normalized)
    && local.length <= 64 && !local.startsWith('.') && !local.endsWith('.') && !local.includes('..') && !/%0[ad]/i.test(local) && domain(host);
  } else if (field === 'contact_phone') {
   const digits = value.replace(/[^0-9]/g, '').length;
   valid = value.length <= 40 && /^\+?[0-9(). -]+$/.test(value) && digits >= 7 && digits <= 15;
  } else { normalized = value.toLowerCase(); valid = uuid.test(value); }
  if (valid) details[field] = normalized; else errors[field] = messages[field];
 }
 return { details, errors };
}
/** @purpose Refuse an invalid admin draft without silently erasing a reviewed public link. */
export function validateBoosterDetails(raw: unknown): BoosterPublicDetails {
 const { details, errors } = normalizeBoosterDetails(raw);
 for (const field of BOOSTER_DETAILS_FIELDS) if (errors[field]) throw new Error(errors[field]);
 return details;
}
/** @purpose Public display fails closed per field, preserving valid explicit destinations and old nullable rows. */
export function parseBoosterDetails(raw: unknown): BoosterPublicDetails { return normalizeBoosterDetails(raw).details; }
