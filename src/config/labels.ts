export const CONDITION_LABELS = { NEW: "New", LIKE_NEW: "Like new", GOOD: "Good", FAIR: "Fair", FOR_PARTS: "For parts" } as const;
export const CONDITION_HINTS = { NEW: "Unused, in original packaging", LIKE_NEW: "Used briefly, no visible wear", GOOD: "Works well, light wear", FAIR: "Works, clear signs of use", FOR_PARTS: "Broken or incomplete" } as const;
export const REASON_LABELS = { PROHIBITED_ITEM: "Prohibited or illegal item", COUNTERFEIT: "Counterfeit or stolen", FRAUD: "Scam or fraud", OFFENSIVE: "Offensive or abusive", SPAM: "Spam or duplicate", WRONG_INFO: "Wrong category, price or details", OTHER: "Something else" } as const;
export const COMPLAINT_LABELS = { ORDER: "An order", PAYMENT: "A payment or refund", SELLER_CONDUCT: "How a member behaved", ILLEGAL_CONTENT: "Illegal content", PRIVACY: "My personal data", INTELLECTUAL_PROPERTY: "Copyright or trademark", ACCOUNT: "My account", OTHER: "Something else" } as const;
export const METHOD_LABELS = { DIRECT: "Pay the seller directly", ONLINE: "Pay online" } as const;
export const FULFILMENT_LABELS = { MEETUP: "Meet in person", DELIVERY: "Delivery" } as const;
export const ROLE_LABELS = { BUYER: "Buyer", SELLER: "Seller", MODERATOR: "Moderator", ADMIN: "Administrator" } as const;
export const PROVIDER_LABELS = { RAZORPAY: "Razorpay", CASHFREE: "Cashfree" } as const;
export const toOptions = (labels: Record<string, string>) => Object.entries(labels).map(([value, label]) => ({ value, label }));
