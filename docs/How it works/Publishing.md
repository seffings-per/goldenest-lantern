---
tags:
  - how-it-works
updated: 2026-12-30
---

# Publishing

When a change is merged into `main`, GitHub publishes the app by itself:

1. It runs the tests and builds the app.
2. It publishes the app to Firebase.
3. It checks that the live app is the new version.

If the tests or the build fail, nothing is published and the live app stays as it was. Each run is listed on the [Actions page](https://github.com/seffings-per/goldenest-lantern/actions). To publish again without a change, open **Publish** there and choose **Run workflow**.

> [!warning] Database rules are separate
> The rules that keep Lanterns private aren't published automatically, because a mistake could lock people out or let strangers in. When a change needs new rules, publish them by hand in Firebase **before** merging.

## The two secrets

They're saved in GitHub under **Settings → Secrets and variables → Actions**. Nobody can read them back there.

| Name | What it's for |
|---|---|
| `VITE_GOOGLE_MAPS_KEY` | Maps and place search |
| `FIREBASE_SERVICE_ACCOUNT` | Lets GitHub publish the website. It can't read trips or change the rules |

If the publishing key ever gets out, delete it in Google Cloud under **Service accounts** and make a new one.
