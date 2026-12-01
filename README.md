# Sønderjysk Ordbog

Sønderjysk–dansk ordbog med oversætter. Søsterside til [MojnBot](https://folmerfestersen.github.io/MojnBot/).

**Side:** https://sønderjyskordbog.dk

- **Ordbog:** søg på synnejysk elle rigsdansk, bla i A–Å, dagens oe.
- **Æwersæt:** rigsdansk → synnejysk (regelbaseret, i browseren), og synnejysk → rigsdansk oe for oe.
- **MojnBot:** hvert opslag har en knap, der åbner MojnBot med spørgsmålet stillet (`?q=Hvad betyder kåe?`).
- **Ret elle foreslå:** sender et forslag til MojnBots Cloudflare-worker (`/feedback`, gemmes i KV).

## Data

Ordbogen har ingen egne data. Den henter `data/ordbog.json` og `js/oversaetter.js` direkte fra MojnBot-repo'et, så et oe kun skal rettes ét sted:

- `oversaet`: rigsdansk → synnejysk
- `gloser`: synnejysk oe → forklaring

Ret oe i [MojnBot/data/ordbog.json](https://github.com/folmerfestersen/MojnBot/blob/main/data/ordbog.json), så opdateres begge sider.

Design inspireret af Den Danske Ordbog på ordnet.dk. Bygget mæ snaps i æ kaffe.

## Admin-dashboard

`admin/` er et dashboard til Mikkel og Tobias på sønderjyskordbog.dk/admin: besøgstal, mest opslåede ord, forslag fra brugerne, redigering af ord og kilder og en log over ændringer.

- Data ligger i en Supabase-database (gratis plan). Opsætningen er i `supabase/opsaetning.sql`.
- Login sker med mail og adgangskode. Kun mails i tabellen `admins` kan se og rette noget; det styres af databasen (Row Level Security), ikke af siden.
- Ordbogen sender forslag og tæller besøg/opslag direkte til databasen med den offentlige nøgle, som kun giver lov til netop det.
- En GitHub Action i MojnBot-repoet henter ordbogen fra databasen hvert 15. minut og skriver `data/ordbog.json`, som både ordbogen og MojnBot læser.
- `admin/vendor/` indeholder supabase-js (MIT-licens), så dashboardet ikke afhænger af et CDN.
