export interface GlossaryEntry {
  term: string;
  plain: string;
  detail: string;
}

export const PLAIN_WORDS_GLOSSARY: Record<string, GlossaryEntry> = {
  reach: {
    term: 'Reach',
    plain: 'How many people saw your post or update.',
    detail: 'Reach counts unique people shown your post, flyer, or WhatsApp status during the week.',
  },
  engagement: {
    term: 'Engagement',
    plain: 'People who tapped, liked, replied, or clicked.',
    detail: 'Engagement shows active interest beyond just scrolling past, such as clicks, shares, or comments.',
  },
  enquiries: {
    term: 'Enquiries',
    plain: 'Messages, calls, or DMs asking about what you sell.',
    detail: 'Track every WhatsApp message, phone call, or Instagram DM triggered by a post or offer.',
  },
  conversion: {
    term: 'Conversion',
    plain: 'Visitors or messages that turned into an actual sale.',
    detail: 'Measured as sales divided by clicks or enquiries so you know which offers bring paying customers.',
  },
  segment: {
    term: 'Customer Group (Segment)',
    plain: 'A group of customers with a shared shopping habit.',
    detail: 'Built first from visit counts, last visit date, and spend rules before giving the group an everyday name.',
  },
  margin: {
    term: 'Profit per item (Margin)',
    plain: 'What is left from the price after subtracting what it costs you to make or buy.',
    detail: 'Offer Lab checks (Selling price - Discount - Item cost) so discounts do not accidentally lose money.',
  },
};
