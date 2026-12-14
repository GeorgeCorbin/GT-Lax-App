# Georgia Tech Lacrosse Team App

- Shop needs to be moved to (tabs) when ready to publish

# GT-Lax-App

Georgia Tech Lacrosse Team Mobile Application built with React Native and Expo.

## Features

- **News & Articles**: Latest team news with automatic RSS feed integration
- **Schedule**: Game schedules with opponent information and locations  
- **Roster**: Player profiles with bios and statistics
- **Shop**: Team merchandise store
- **Push Notifications**: Automatic notifications for new articles and manual notifications
- **Admin Panel**: Administrative controls for team management
- **Privacy-conscious product analytics**: Usage reporting for the website's ROOT-only Mobile App analytics dashboard

## Privacy-conscious product analytics

Release builds batch privacy-minimised analytics events to the team website (`POST /api/v1/analytics`). The reports show app-version adoption, active installs, screens, content, links, refreshes, app foreground time, notification opens and mobile API errors.

The analytics client:

- uses a random, pseudonymous install ID stored locally, not an account, advertising, hardware-device or push identifier
- does not send names, email addresses, precise locations, article titles or full URLs
- stores only stable screen names, public slugs/ids and link host names
- queues events offline, sends at most 50 per batch, and drops malformed or oversized batches rather than affecting app use
- is disabled in development builds so local testing does not pollute production reports

Analytics require the website's `MOBILE_API_KEY` and should ship in a new native build containing `expo-device`; an OTA-only JavaScript update would not report device model or type on already-installed native binaries.

## Push notifications

Push notifications are owned by the team website, not by the app. The website decides when to send (new articles, final scores, game reminders and manual announcements), applies quiet hours and per-device frequency caps, and delivers through Apple's APNs and Google's FCM directly. The app only registers itself and renders what it receives.

The app:

- registers its **native** push token (APNs on iOS, FCM on Android) with the website on every launch and whenever the token rotates — Expo Push Service is not used
- keeps a random install ID locally and reuses it across launches so reinstalls and token rotations don't create duplicate registrations
- reports which APNs environment the build belongs to (development builds use the Apple sandbox; TestFlight/App Store builds use production) so the website sends each device to the right host
- sends a small diagnostic snapshot (device model, OS version, memory/storage/battery, screen size, language, time zone, app version, notification permission status) used for troubleshooting in the ROOT-only admin area; it is not advertising or tracking data
- routes notification taps to the article or game they came from, including cold starts

Users choose which topics they receive under **More > Notifications**: Articles, Final scores, Game reminders and Announcements. System-level permission is still controlled in iOS/Android Settings, and the app never re-prompts after a denial. Android additionally exposes the four topics as system notification channels.

The website's admin area (Admin > Mobile App > Notifications, ROOT only) controls the automation switches, frequency caps and quiet hours, and sends manual or test notifications. Nothing is automated until an admin turns it on; the rollout order is Articles first, then scores and reminders.

The legacy Firebase Cloud Functions and Firestore token list are retired by this change: the app no longer writes tokens to Firestore, and the functions must not be re-enabled once the native release ships (they bypass the website's frequency caps).

## Development Setup

1. Install dependencies:
```bash
npm install
```

2. Start the development server:
```bash
npm start
```

3. For Firebase Functions development:
```bash
cd firebase/functions
npm install
npm run build
firebase deploy --only functions
```

## Tech Stack

- **Frontend**: React Native, Expo
- **Backend**: Team website API (PostgreSQL); residual Firebase Hosting being phased out
- **Notifications**: Native APNs/FCM via the team website (`expo-notifications` client only)
- **State Management**: React Context
- **Styling**: React Native StyleSheet
- **Data Sources**: RSS feeds, Firebase Firestore
