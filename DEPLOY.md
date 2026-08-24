# Putting IEM Ecosystem online with Render

This is the plain-language, click-by-click version. It takes about 20 minutes.

## What you are about to do

You will copy the code to a GitHub repository, connect that repository to Render,
set a few values (your admin login), and press deploy. Render gives you a public
link you can share. You can redeploy any time you change something, and your data
(submissions, imports) stays on a small persistent disk.

## Cost

The app stores its data in a single database file, so it needs a persistent disk.
On Render that means a Starter instance, which is about 7 USD per month. A free
instance also works for a quick trial, but it sleeps when idle and it resets its
data on every redeploy, so it is only for testing, not for a live service.

## Step 1: Put the code on GitHub (no terminal needed)

1. Make a free account at github.com if you do not have one.
2. Install "GitHub Desktop" (desktop.github.com) and sign in.
3. In GitHub Desktop: File > New Repository. Name it "iem-ecosystem", pick a local
   folder, and create it.
4. Open that new folder on your computer and copy in everything from this project
   (all the files and folders you see next to this DEPLOY.md).
5. Back in GitHub Desktop you will see the files listed. Type a short summary like
   "first version" and click "Commit to main", then click "Publish repository".
   You can leave it private.

## Step 2: Create the service on Render

1. Make a free account at render.com and connect your GitHub when it asks.
2. Click New, then Blueprint.
3. Choose your "iem-ecosystem" repository. Render reads the render.yaml file in it
   and shows one web service with a disk. Click Apply.

## Step 3: Set your admin login

Render will ask for the values marked as needed (these are the `sync: false` ones):

- ADMIN_EMAIL: the email you will use to sign in to the admin area.
- ADMIN_PASSWORD: a strong password. This is what protects moderation, so make it good.
- ADMIN_NOTIFY_EMAIL: where source-failure alerts go (can be the same email).

Leave the scraper keys (EVENTBRITE_TOKEN, SCRAPING_API_KEY, ANTHROPIC_API_KEY)
blank for now. You can add them later to switch the live scraper on. SESSION_SECRET
is generated for you automatically.

## Step 4: Deploy

Click Create / Apply and wait for the build to finish (a few minutes). Render shows
a green "Live" state and a link like https://iem-ecosystem.onrender.com.

## Step 5: Load your data

1. Open your link and add /admin to it, for example
   https://iem-ecosystem.onrender.com/admin
2. Sign in with the ADMIN_EMAIL and ADMIN_PASSWORD you set.
3. Go to CSV import and upload this week's file. Check the preview, then confirm.
   (The seed data, including Fable's demo listings, is already loaded.)

## Step 6: Share it

- Students and professors: send them the plain link (the one without /admin).
- Moderators only: give the admin email and password to the few people who will
  review submissions.

## Making changes later

Edit the code, commit in GitHub Desktop, and click "Push origin". Render notices
the change and redeploys automatically. Your data on the disk is kept. Nothing is
locked once it is online.
