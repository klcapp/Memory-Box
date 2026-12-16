export { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";

// Start Google sign-in. Call this from an event handler or effect at the moment
// you want to navigate, e.g. `onClick={() => startLogin()}`.
//
// The server route /api/oauth/login mints the one-time CSRF nonce, sets the
// __Host-oauth_state cookie and redirects to Google, so the nonce and `state`
// can never drift apart on the client. Do NOT call this during render: it
// navigates immediately.
export const startLogin = () => {
  window.location.href = "/api/oauth/login";
};
