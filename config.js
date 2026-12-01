// EvenSquare configuration — set once by whoever hosts the app (see README → "Owner setup").
// All three values are public by design (they ship to every browser); the API key is locked to the site's address.
window.EVENSQUARE_CONFIG = {
  googleClientId: '', // OAuth client ID (Web), e.g. '1234567890-abc.apps.googleusercontent.com'
  googleApiKey: '',   // Browser API key, restricted to the Google Picker API + this site's URLs
  googleAppId: '',    // Google Cloud project NUMBER (not the ID), e.g. '1234567890'
};
