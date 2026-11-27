# Sønderjysk Ordbog

Sønderjysk–dansk ordbog med oversætter. Søsterside til [MojnBot](https://folmerfestersen.github.io/MojnBot/).

**Side:** https://folmerfestersen.github.io/sonderjysk-ordbog/

- **Ordbog:** søg på synnejysk elle rigsdansk, bla i A–Å, dagens oe.
- **Øwersæt:** rigsdansk → synnejysk (regelbaseret, i browseren), og synnejysk → rigsdansk oe for oe.
- **MojnBot:** hvert opslag har en knap, der åbner MojnBot med spørgsmålet stillet (`?q=Hvad betyder kåe?`).
- **Ret elle foreslå:** sender et forslag til MojnBots Cloudflare-worker (`/feedback`, gemmes i KV).

## Data

Ordbogen har ingen egne data. Den henter `data/ordbog.json` og `js/oversaetter.js` direkte fra MojnBot-repo'et, så et oe kun skal rettes ét sted:

- `oversaet`: rigsdansk → synnejysk
- `gloser`: synnejysk oe → forklaring

Ret oe i [MojnBot/data/ordbog.json](https://github.com/folmerfestersen/MojnBot/blob/main/data/ordbog.json), så opdateres begge sider.

Design inspireret af Den Danske Ordbog på ordnet.dk. Bygget mæ snaps i æ kaffe.
