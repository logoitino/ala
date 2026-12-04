/** Business links are explicit public data, normalized without accepting executable or injected destinations. */
import { normalizeBoosterDetails, parseBoosterDetails, validateBoosterDetails } from '../boosterDetails';
const profile = '11111111-1111-4111-8111-111111111111';
it('normalizes reviewed optional business destinations and explicit profile IDs', () => {
 expect(validateBoosterDetails({ website_url: ' https://EXAMPLE.com/store ', contact_email: ' Hello@Example.com ', contact_phone: ' +1 (808) 555-1234 ', public_profile_id: profile }))
  .toEqual({ website_url: 'https://example.com/store', contact_email: 'hello@example.com', contact_phone: '+1 (808) 555-1234', public_profile_id: profile });
 expect(validateBoosterDetails({ website_url: ' ', contact_email: null })).toEqual({ website_url: null, contact_email: null, contact_phone: null, public_profile_id: null });
});
it.each(['javascript:alert(1)', 'data:text/html,hi', 'http://example.com', 'https://name:password@example.com', 'https://@example.com', 'https://example.com/\r\ninjection', 'https://example.com/%0aheader', 'https://example.com\\@other.test', 'https://example.com/' + 'x'.repeat(2048)])('refuses unsafe or oversized website %s', website_url => {
 expect(normalizeBoosterDetails({ website_url }).errors.website_url).toBeTruthy(); expect(() => validateBoosterDetails({ website_url })).toThrow(/HTTPS|website/);
});
it.each(['hello@example.com\r\nBcc:other@example.com', 'hello%0aBcc@example.com', 'hello+tag@example.com?subject=x', 'a'.repeat(65) + '@example.com', '.hello@example.com', 'hello@-example.com'])('refuses malformed business email %s', contact_email => {
 expect(normalizeBoosterDetails({ contact_email }).errors.contact_email).toBeTruthy();
});
it.each(['+1 808 555 1234\n', 'tel:+18085551234', '123', '1'.repeat(16), '++18085551234', '1'.repeat(41)])('refuses unsafe or unbounded phone %s', contact_phone => {
 expect(normalizeBoosterDetails({ contact_phone }).errors.contact_phone).toBeTruthy();
});
it('public parsing nulls only invalid fields without guessing identity from names or auth IDs', () => {
 expect(parseBoosterDetails({ website_url: 'javascript:bad', contact_email: 'hello@example.com', public_profile_id: 'not-a-profile', sponsor_user_id: profile, business_name: 'Same Name' }))
  .toEqual({ website_url: null, contact_email: 'hello@example.com', contact_phone: null, public_profile_id: null });
});
it.each(['https://localhost','https://127.0.0.1','https://10.0.0.1','https://192.168.1.2','https://169.254.1.2','https://[::1]','https://[2001:db8::1]','https://store.local','https://store.internal','https://store.test','https://store.invalid','https://store.example','https://0x7f.0.0.1','https://127.1','https://8.8.8.8'])('refuses local, reserved or direct IP business websites %s', website_url => {
 expect(normalizeBoosterDetails({website_url}).errors.website_url).toBeTruthy();
});
