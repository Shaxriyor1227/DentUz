// Public contact details. Leave a value empty until it is real: empty channels are not shown on the site.
export const CONTACTS = {
  phone: '', // for example +998901234567
  email: '',
  telegram: '', // username without @
  address: ''
};
export const CONTACT_LINKS = [
  CONTACTS.phone && { id: 'phone', icon: 'call', href: `tel:${CONTACTS.phone}`, text: CONTACTS.phone },
  CONTACTS.telegram && { id: 'telegram', icon: 'send', href: `https://t.me/${CONTACTS.telegram}`, text: `@${CONTACTS.telegram}` },
  CONTACTS.email && { id: 'email', icon: 'mail', href: `mailto:${CONTACTS.email}`, text: CONTACTS.email }
].filter(Boolean);
