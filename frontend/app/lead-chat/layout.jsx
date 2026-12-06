// Private conversation pages: never indexed, never send a Referer.
export const metadata = {
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default function LeadChatLayout({ children }) {
  return children;
}
