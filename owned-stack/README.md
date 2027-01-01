# Owned stack

Two small services most creators rent, rebuilt as code you can read in one sitting. No dependencies to install, no tracking, and both are **off until you switch them on**.

| Folder | Replaces | What it does |
|---|---|---|
| [`links/`](links/) | a link-in-bio page | One JSON file in, one static HTML page out: no scripts, no cookies. Links can appear and disappear on set dates. Optional click counter that stores a day, a link and a number, nothing about people |
| [`newsletter/`](newsletter/) | the core of an email platform | Sign-up form with confirmation, welcome sequence, emails to everybody after an explicit approval, one-click unsubscribe, export and full erasure |

```bash
node test.mjs                                     # 22 checks on real SQL, no network
node links/build.mjs links/links.example.json out # the page → out/index.html
node newsletter/local.mjs                         # the whole mailing list on your computer → http://localhost:8790
```

Needs Node 22.5 or later. Nothing to `npm install`.

## Link page

Edit `links.example.json`, build, upload `index.html` anywhere. The build refuses repeated ids, links that are not `https`, and accent colours on which white text would be hard to read. Dated links are decided when you build, so rebuild on those days (a daily job is enough).

To count clicks, deploy `links/counter/` and set `"counter"` to its address. It only redirects to the links in your file, so nobody can use it as an open redirect, and it skips link previews and prefetches. If the database is down, people still reach the page.

## Newsletter

It starts in **outbox mode**: emails are written to a table instead of being sent, so you can read the whole sequence before anybody receives it.

What it takes care of, each with a test:

- **Consent.** Nobody gets anything but the confirmation until they press the button. Opening the link is not enough, because email scanners open every link. The time of the confirmation is stored.
- **Never twice.** An email is reserved before it is sent, so two rounds at once cannot repeat it. When the outcome is unknown, it is marked `unsure` and left for you to look at.
- **Never lost for the wrong reason.** A plan, limit or settings problem stops the round and keeps the queue. Only a dead address stops a person.
- **Leaving is one click**, in the email and in the button Gmail and Yahoo show (RFC 8058).
- **The form reveals nothing**: same answer whether or not an address is on the list, one confirmation a day at most, and the name field cannot carry a web address.
- **Writing to everybody** needs a draft and then an approval. An approved text cannot change.

### Switching it on (Cloudflare Workers + D1)

1. Copy `config.example.js` to `config.js` and write your texts.
2. Create the database, put its id in `wrangler.toml`, run `schema.sql` on it.
3. Set two secrets of at least 32 random characters: `SECRET` signs the links, `ADMIN_KEY` opens `/admin/…`.
4. Deploy, sign up with your own address, read the `outbox` table.
5. Only then choose how emails leave (`send.js`) and set `MODE = "live"`.

### Honest limits

- **Sending is the part you cannot own.** On Cloudflare's free plan, Email Sending reaches only your own verified addresses; writing to subscribers needs the Workers Paid plan (3,000 emails a month included, then $0.35 per 1,000, [read on 1 January 2027](https://developers.cloudflare.com/email-service/platform/pricing/)). Cloudflare describes it as a service for transactional email, so check that your newsletter is allowed, or plug another provider into `send.js`.
- No visual editor, no open tracking, no segments.
- A free plan of an email platform is usually the better choice for your first few hundred subscribers. This is here so that leaving is possible.
- You are responsible for your privacy notice and for the rules of the countries you write to.
