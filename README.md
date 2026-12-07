# Hobby Skills

A small personal app for logging the moves and skills you learn in dance or martial arts: notes, videos, categories, and learning paths. Everything is stored on your own device (in the browser). There is no account and no server.

## Run it on your computer

```
npm install
npm run dev
```

Then open the address it prints. To run the checks: `npm test`.

## Put it online (GitHub Pages)

1. On GitHub, create a new repository named exactly `HobbySkillsOrganizer`.
2. Push the `main` branch to it.
3. In the repository, go to Settings, then Pages, and set Source to **GitHub Actions**.
4. Every push to `main` now builds and publishes the app. The address will be `https://<your-username>.github.io/HobbySkillsOrganizer/`.

## Install on your iPhone

1. Open the address above in **Safari**.
2. Tap Share, then **Add to Home Screen**.
3. Open the app from the new Home Screen icon. It works offline.

Add your moves (especially videos) in the installed app. The installed app and Safari keep separate data on iOS, so use the installed app for everything.

## Back up your data

Open Settings and use the backup buttons, and do it regularly. The app reminds you after 30 days. A full backup that includes videos saves the parts one by one, so it may produce several files.

## Important: never change the web address

Your data is tied to the web address. If the repository name or your GitHub username changes, the app will open empty and your data stays behind at the old address. Keep the name `HobbySkillsOrganizer` and your username as they are. If you must move, make a backup first and restore it at the new address.
