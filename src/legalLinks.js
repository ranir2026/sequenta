// The policy pages (privacy/, terms/, cookies/ at the site root, built by vite.config.js) and where
// people write to. Links to them from inside the app open in a new tab so nothing in progress is lost.
export const SUPPORT_EMAIL = "rahul.rani9218@gmail.com";
export const LEGAL_LINKS = [
  { id: "privacy", label: "Privacy", title: "Privacy Policy", href: "/privacy/" },
  { id: "terms", label: "Terms", title: "Terms of Service", href: "/terms/" },
  { id: "cookies", label: "Cookies", title: "Cookie Policy", href: "/cookies/" },
];
export const legalHref = (id) => LEGAL_LINKS.find((link) => link.id === id).href;
