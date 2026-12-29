# Lembra

A CRM for health insurance brokers in Brazil: people and company records, a daily task list, and a calendar with follow-up and birthday reminders. Each broker has an account and sees only their own contacts.

The code, database and documentation are in English, except the already applied migrations (V1 to V5) and `crm.html`, the original prototype. The interface is in Brazilian Portuguese on purpose, because that is what its users speak: screens, messages, page addresses (such as `/pessoas` and `/conta`), the privacy policy, sample data and the spreadsheet template.

## Run it

With Docker Desktop open, in this folder:

    docker compose up -d --build

Open http://localhost:8080 and create your account. To stop: `docker compose down`. Your data is kept (`down -v` **deletes everything**).

If you already use a version from before the code was in English, read [Upgrading from the Portuguese version](#upgrading-from-the-portuguese-version) first.

### On the local network

Phones and computers on the same Wi-Fi or router can open `http://THIS-COMPUTER-IP:8080` (find the IP with `ipconfig`, under "IPv4 Address"). This computer must be on, with Docker open and the network marked as Private in Windows.

The connection is HTTP, without encryption, and anyone on the network can create an account. Use it only on a network you trust and do not open the port on the router. To accept only this computer again, put `BIND_ADDRESS=127.0.0.1` in the `.env` file and run `docker compose up -d`.

### Settings

All optional, in a `.env` file in this folder (it does not go to Git). Run `docker compose up -d` after changing it.

| Setting | What it does |
|---|---|
| `BIND_ADDRESS` | `127.0.0.1` accepts only this computer |
| `INVITE_CODE` | New accounts need this code. Empty: anyone who opens the page can create one |
| `DB_PASSWORD` | Database password. Set it before the first start |
| `ANTHROPIC_API_KEY` | Turns on photo reading |
| `PHOTOS_PER_DAY` | Photos per broker each day (40) |
| `PHOTOS_PER_DAY_TOTAL` | Photos of all brokers together each day (200) |
| `SMTP_HOST` | Mail server. Turns on password recovery and email confirmation |
| `SMTP_PORT` | 587 (default) or 465. The connection must be encrypted |
| `SMTP_USER`, `SMTP_PASSWORD` | Login of the mail server |
| `MAIL_FROM` | Address that sends the emails. Required with `SMTP_HOST` |
| `SITE_URL` | Start of the links in the emails (`http://localhost:8080`). On the internet it comes from `DOMAIN` |

Only a confirmed email can recover the password, so a mistyped address never gives a stranger access. What to do for someone who never confirmed is in [docs/deploy-aws.md](docs/deploy-aws.md#email-optional).

## Develop

    docker compose up -d db                    # PostgreSQL only
    cd backend  && mvn spring-boot:run         # API at http://localhost:8080
    cd frontend && npm install && npm run dev  # screens at http://localhost:5173

Tests: `cd backend && mvn test` (uses Docker to create a temporary PostgreSQL) and `cd frontend && npm test` (screen tests with a fake server, no backend needed).

## Where things are

| Part | Technology | Folder |
|---|---|---|
| Screens | React, TypeScript, Material UI | `frontend/src` |
| Rules and API | Java 21 (the container runs it on 25), Spring Boot | `backend/src/main/java/br/com/lembra` |
| Tables | PostgreSQL, Flyway | `backend/src/main/resources/db/migration` |

It is a single backend, split into modules (one package each):

- `auth`: accounts (including their deletion), login, security and the emails with links. A request to `/api/**` may say in the `X-Broker` header which account the screen is showing; if it is not the logged-in one, the answer is 401 (logging in and out and password recovery ignore it). A login lasts 7 days counted from logging in, even when in use
- `contacts`: what people and companies share (`Contact`, its status, list filters and base repository), including "Falei hoje" and the talk notes (`Conversations`)
- `people` and `companies`: one module, one class and one table for each
- `reminders`: how many months between reminders
- `schedule`: merges people and companies into the tasks of the day and month
- `imports`: brings clients from a photo, a spreadsheet or quick typing, with a review before saving
- `samples`: made-up contacts for an empty account
- `common`: generic code only: errors, paging, text helpers, validation and date rules (`CalendarRules`)

Migrations `V1` to `V5` are in Portuguese. Flyway does not allow changing a migration that was already applied, so they stay as they are, and `V6` renames everything to English.

### Add a new field (e.g. city, for people)

1. New migration `V10__add_city.sql` (use the next free number): `alter table person add column city varchar(80);`. Never edit a migration that was already used.
2. Add the field to `Person`, `PersonData` and `PersonResponse` (inside `PersonController`). Include it in `Person.merge` too, so that saving a contact open in two places keeps both changes.
3. Add a line to `frontend/src/contacts.ts`. The list of suggested insurers is also in that file.

## Import clients

The **Importar** (import) screen accepts a spreadsheet (.xlsx or .csv up to 10 MB, .xls up to 2 MB, 2000 rows at most), quick typing and photos of paper notes. Everything goes through a review, which points out fields with errors and duplicate contacts (same phone or CNPJ, the Brazilian company tax ID).

Photo reading uses Anthropic's Claude API and is **off** by default. To turn it on, create a key at https://platform.claude.com and put it in the `.env` file in this folder (it does not go to Git):

    ANTHROPIC_API_KEY=your-key
    PHOTOS_PER_DAY=40

Then run `docker compose up -d` again. Each photo is charged to the key's account; `PHOTOS_PER_DAY` limits use per broker and `PHOTOS_PER_DAY_TOTAL` limits all brokers together. The CRM does not store the photo, but it is sent to Anthropic with clients' personal data. The default model (Claude Opus 5.6) requires Anthropic to retain the data for 30 days. The privacy policy says both: before turning photos on, fill in its gap about sending data abroad, and correct the 30 days if you change `AI_MODEL`.

## Schedule rules

- Next contact = the agreed return date, if there is one; otherwise last contact + interval. Overdue ones stay in today's list until done.
- "Falei hoje" sets the last contact to today and ends the agreed return, unless a new one is given. Editing the form never changes the return.
- The return can also be moved to another day, or cancelled, without a talk: only the return changes, and the last contact and the notes stay. Without a return, the next contact goes back to last contact + interval, so it may already be overdue. This can be undone, and nothing is saved if the return was changed on another screen.
- A return can be from today up to 2 years ahead. Each contact keeps up to 500 talk notes; their text is sent only when a single day of the schedule is asked, never for the month.
- When no date is given, the last contact is the plan date (client) or today (lead).
- The date of birth can be just day and month, for when the year is unknown. With the year, the schedule shows the age.
- "Dei parabéns" (I congratulated them) counts for the year and does not change the last contact.

## Privacy and account deletion

**Minha conta** (`/conta`) lets a broker delete the account and every contact in it, after typing the password. It is immediate and cannot be undone. Backups keep the data for about six weeks more; after restoring one, [delete those accounts again](docs/deploy-aws.md#deleting-accounts-again-after-a-restore).

With a mail server set, the same screen shows whether the email is confirmed and sends another link. The links open `/nova-senha` and `/confirmar-email`; the secret goes after `#`, so it never reaches a server log, and the page takes it out of the address at once.

The privacy policy is at `/privacidade`, open to anyone, and its text is in `frontend/src/policy.ts`. **It is a draft.** What only the owner can answer is marked `[PREENCHER: ...]` ("fill in"), and the page shows a draft notice until none is left. It describes the AWS installation, so update it whenever the data stored, the services used or the backup rules change.

## Upgrading from the Portuguese version

The database service, the settings and the tables were renamed. Your records are kept, but follow these steps instead of only running `up`. They work whether or not you already have the new code.

1. With the old version still running, make a backup outside this folder (it contains client data):

        docker exec crm-corretor-banco-1 pg_dump -U crm -Fc -f //tmp/lembra.dump crm
        docker cp crm-corretor-banco-1:/tmp/lembra.dump ../lembra-backup.dump

2. Stop everything, including the old database container. Do **not** use `-v`, which deletes the data:

        docker compose down --remove-orphans

3. Check that no old database container is left. This must list no containers, because **two PostgreSQL servers must never open the same data at once**:

        docker ps -a --filter name=crm-corretor-banco

4. Get the new code and run `docker compose up -d --build`. The tables are renamed on the first start, and everyone has to log in again once. If Docker Compose ever offers to recreate the volume, answer no: that deletes the data.

In the `.env` file, prefer the new names. Docker Compose still accepts the first four old ones; the last three only matter when running the backend without Docker, where the old names are ignored.

| Old name | New name |
|---|---|
| `ACESSO` | `BIND_ADDRESS` |
| `COOKIE_SEGURO` | `SECURE_COOKIE` |
| `DB_SENHA` | `DB_PASSWORD` |
| `FOTOS_POR_DIA` | `PHOTOS_PER_DAY` |
| `DB_USUARIO` | `DB_USER` |
| `PORTA` | `PORT` |
| `MODELO_IA` | `AI_MODEL` |

The old version does not work with the renamed tables. To go back, keep the new version stopped, check out the old code and restore the backup into an empty database:

        docker compose up -d banco
        docker cp ../lembra-backup.dump crm-corretor-banco-1:/tmp/lembra.dump
        docker exec crm-corretor-banco-1 dropdb -U crm crm
        docker exec crm-corretor-banco-1 createdb -U crm crm
        docker exec crm-corretor-banco-1 pg_restore -U crm -d crm //tmp/lembra.dump
        docker compose up -d

## On the internet

[docs/deploy-aws.md](docs/deploy-aws.md) explains, step by step, how to put Lembra on a small AWS server, with HTTPS, an invite code for new accounts, daily backups and a tested restore. It uses `compose.prod.yaml` and the files in `deploy/`. Never open the local version (`compose.yaml`) to the internet.

Until these are done, use only made-up clients online:

- Password recovery and email confirmation: ready, but off until you [set up an email service](docs/deploy-aws.md#email-optional).
- LGPD (the Brazilian data protection law): fill in the gaps of the privacy policy and have a lawyer review it.
