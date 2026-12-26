# My App

A private, offline app with two areas:

- **School**: today view, weekly schedule (typed in or read from a photo), reminders, to-do list, and a motivational quote that changes every 10 minutes
- **Personal**: travel itineraries with packing lists, outfit ideas, and saved prompts

Everything you enter stays on your own device. This repository holds only the app's code, never your data.

## Open it on a computer or phone

1. In this repository, go to **Settings > Pages**.
2. Under **Branch**, choose `main` and `/docs`, then **Save**. After a minute or two the app is live at <https://greendubblin.github.io/Project-Personal-app/>.
3. Open that address and install it: **Install app** in Edge or Chrome, or **Share > Add to Home Screen** in Safari on iPhone.

After the first visit it works with no internet. Devices do not sync by themselves: use **Backup and install** to save a backup on one and load it on the other.

## Change it

```
npm install
npm run build      # writes docs/ and the single-file "My App.html"
npm test           # date, reminder and timetable logic
npm run test:app   # drives the built app in Chrome, offline
```

Source is in `src/`. Always run the build before committing, because GitHub Pages serves `docs/`.

Photo reading uses [Tesseract.js](https://github.com/naptha/tesseract.js) (Apache-2.0). Fonts: Bricolage Grotesque and Instrument Sans (OFL).
