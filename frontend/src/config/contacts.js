// Public contact details. Leave a value empty until it is real: empty channels are not shown on the site.
export const CONTACTS = {
  phone: '+998934271112',
  email: 'shaxriyorrozmamatov7@gmail.com',
  telegram: 'Rozmamatov_Shaxriyor', // username without @
  address: 'Namangan shahri'
};
export const CONTACT_LINKS = [
  CONTACTS.phone && { id: 'phone', icon: 'call', href: `tel:${CONTACTS.phone}`, text: CONTACTS.phone },
  CONTACTS.telegram && { id: 'telegram', icon: 'send', href: `https://t.me/${CONTACTS.telegram}`, text: `@${CONTACTS.telegram}` },
  CONTACTS.email && { id: 'email', icon: 'mail', href: `mailto:${CONTACTS.email}`, text: CONTACTS.email },
  CONTACTS.address && { id: 'address', icon: 'location_on', href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(CONTACTS.address)}`, text: CONTACTS.address }
].filter(Boolean);
