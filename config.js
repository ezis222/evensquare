// EvenSquare configuration — set once by whoever hosts the app (see README → "Owner setup").
// All three values are public by design (they ship to every browser); the API key is locked to the site's address.
window.EVENSQUARE_CONFIG = {
  // Google Cloud project "evensquare" (console.cloud.google.com/home/dashboard?project=evensquare)
  googleClientId: '26918786480-mk8im2ng14hcc9j3ia8h80uf7a6ldtkf.apps.googleusercontent.com', // OAuth client "EvenSquare web"
  googleApiKey: 'AIzaSyBp-J0zzBY5AoTCRuI1kriLq5OhHoZ1PSM', // "EvenSquare Picker (browser)": Picker + Drive API; websites ezis222.github.io/* (Picker sends the bare origin) + localhost:8080
  googleAppId: '26918786480', // project NUMBER (not the ID)
  // Sign-in helper (Cloudflare Worker "evensquare-auth", worker/worker.js): keeps devices signed in. Remove to fall back to 1-hour sign-in.
  tokenServer: 'https://evensquare-auth.ezis222.workers.dev',
};
