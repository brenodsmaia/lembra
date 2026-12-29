# Lembra backlog

What is left to do, from highest to lowest priority in each block. When an item is finished, move it to "Done".

## Before opening to other brokers

- [ ] Create the AWS account and put Lembra online, following [docs/deploy-aws.md](docs/deploy-aws.md), including the first restore test there
- [ ] Choose an email service and turn on password recovery and email confirmation, following [docs/deploy-aws.md](docs/deploy-aws.md#email-optional). Then name the service in the privacy policy, with its country and how long it keeps the sending records. In the same change, improve the message shown when there are many new password requests (low priority)
- [ ] LGPD (Brazilian data protection law): fill in every `[PREENCHER: ...]` of the privacy policy (`frontend/src/policy.ts`) and have a lawyer review it
- [ ] Ask the lawyer whether access records must be kept for 6 months (Marco Civil da Internet, art. 15). Lembra does not keep them today
- [ ] Ask the lawyer whether being the client of a health insurer is sensitive data, and whether Lembra needs a contract with each broker
- [ ] Once online, check that the server matches the policy: region, disk encryption and the S3 expiry rule. Delete leftover copies of the data, made for restores and for the change to English
- [ ] Check the name Lembra at INPI (trademark office) and registro.br (domain registry)
- [ ] Review what the browser itself suggests in the contact and import fields, for people who share a computer: check it in real browsers first, then set `autoComplete` starting from `TextInput.tsx` (low priority, small)
- [ ] Test on real phones, Android and iPhone: typing, the Back button, the calendar and choosing a file. Depends on the owner
- [ ] When someone logs out or changes accounts, update the other open tabs right away (low priority, small)
- [ ] Before allowing sign-up without an invite code: review the usage limits per account (contacts and requests), with a clear message when one is reached

## Known problems

- [ ] The automated tests of the screens only cover changing accounts (in one tab or in two), leaving, logging in again, changing the return day and the last note in the contact sheet. Next: the form of that sheet (saving by itself, conflicts, undo), the part most likely to break. First, the fake server has to follow `base` and answer 409 when saving a contact, like the real one
- [ ] Contact sheet, both rare: after "Falei hoje", cancel a load of the same contact still on its way; and save nothing while the question "Fechar sem salvar?" (close without saving) is open. Do it together with the tests of the sheet
- [ ] Make "Desfazer" (undo) after "Falei hoje" follow the same rule as the one after "Adiar" (postpone): keep a return changed on another screen, and say so (small). Do it together with the tests of the sheet
- [ ] Asked by the broker: when someone returns to their own account in a tab, say if their last change was not saved, without naming the client. Only in the memory of the tab, never in the browser's storage, and only for that account (small)
- [ ] The phone's Back button closes the whole sheet or dialog, not just the calendar, option list or suggestions open in it, and does not leave "Selecionar" (select) mode
- [ ] With the contact sheet open, the keyboard cannot reach the buttons of the quick message ("Anotar", "Desfazer"), because the sheet keeps the focus. "Anotar conversa" in the sheet can be reached; "Desfazer" has no other way
- [ ] In "Adiar" (postpone), after an answer that got lost, choosing a different day says "O retorno mudou em outra tela" (the return changed on another screen), although the broker made that change, and "Desfazer" then goes back to the day in between instead of the original one (rare, small)
- [ ] Contact sheet on a phone with the keyboard open: with a long name and three phones, the fixed top leaves about 48 px for the form. Every field can be reached by scrolling, but it is tight. Let the top scroll away on short screens, and check it on real phones (small)
- [ ] Late at night, in time zones behind Brasília (Manaus, Acre), today's schedule may appear empty
- [ ] Before going online: finish the protection against connection overload, in the network in front of the server
- [ ] Quick entry froze once in a phone-size test after discarding a list; the cause is unknown and it did not happen again
- [ ] Names starting with an accent ("Ângela") are listed after the letter Z
- [ ] Signing up with an empty password shows one of two messages at random
- [ ] "Dei parabéns" (I congratulated them) right after the turn of the year, for a 31/12 birthday, counts for the new year
- [ ] Importing a company with two generic phones keeps only one, without warning
- [ ] The cursor jumps to the end when fixing the middle of a phone or CNPJ (company tax ID)
- [ ] A phone stored with a leading zero (only possible from outside the screens) cannot be edited in the contact sheet: it always reports a change made on another screen. Drop the zero on the server too, and in phones already stored

## Next requirements

Proposed by an agent playing the role of a broker. They are hypotheses, to be confirmed with real brokers. Details, acceptance criteria and sources in [docs/requirements.md](docs/requirements.md).

- [ ] **Next story.** Correct a talk note without deleting it (small). It needs a new address on the server and a rule for a note changed on another screen
- [ ] Then: postpone to later on the same day ("depois das 18h", after 6 pm). First find out whether a short text is enough or a time is needed
- [ ] In the "Entrar de novo" (log in again) window, say why it opened when another account logged in on this browser, without saying which one (small). Do it together with "say if their last change was not saved", in "Known problems"
- [ ] Asked by the broker, can wait: the day before a login ends, say so ("Amanhã o Lembra vai pedir sua senha", tomorrow Lembra will ask for your password) (small)
- [ ] Later: write a note while creating a contact; a "Com retorno" (with a return) filter in the lists (small)
- [ ] 2. Coverage period, monthly fee and renewal reminder (medium; insurer and plan already done)
- [ ] 3. Sales stages and pending items (medium)
- [ ] 4. People covered by the plan, age band changes and newborn deadline (medium)
- [ ] 5. Commissions receivable (medium)
- [ ] WhatsApp button with a ready-made message (small)
- [ ] Export my clients to a spreadsheet
- [ ] When the same contact was changed in two places: join both notes instead of choosing one, choose field by field, and leave more room for the form on phones (small)
- [ ] Client source and referral
- [ ] After-sales requests, with protocol number
- [ ] Portability guide
- [ ] More than one contract per client
- [ ] Team: the brokerage owner sees the brokers' portfolios

## Other product items

- [ ] Redesign of the remaining screens: contact form, import and first use (see [docs/ux-review.md](docs/ux-review.md))
- [ ] Decide whether a company can be saved without a CNPJ
- [ ] Turn on photo reading and test it with real, handwritten pages (needs an Anthropic key)
- [ ] Android app: first the website installable on the phone; then, if needed, the app on the Play Store

## Done

- [x] The last note, with its date, at the top of the contact sheet: up to three lines, "Ler tudo" (read all) for the rest, and nothing when there is no note. A failed load says so instead of looking like "no notes", and slow notes do not hold the sheet for more than a second. A test also checks that no record of an expired session is left after simultaneous requests
- [x] A login lasts 7 days counted from logging in, as the privacy policy says, with automated tests. While the "Entrar de novo" (log in again) window is open, the quick messages of the account wait, and they return if the same account logs in. Screen readers get the name of that window, and a "not found" answer about a contact or a note has no body
- [x] When nobody answers, "Adiar" (postpone) in the schedule, or "Mudar retorno" (change return) in the contact sheet, moves or cancels the return day without recording a talk, with "Desfazer" (undo). It also works for who is due only by the reminder interval. A late return now says "Retorno atrasado" (late return)
- [x] The server checks, on every request, that the account shown in the tab is the one logged in; if not, the tab asks to log in again and keeps what was typed. Only an answer to the current login may ask for it
- [x] Quick messages and pending saves belong to the account that started them: they end when another account takes the tab, and stay when the same one logs in again
- [x] First automated tests of the screens (`npm test`), with a fake server
- [x] After "Falei hoje" (I talked today), an optional note of what was agreed and a return date, shown in the schedule on that day, with the history of talks in the contact sheet
- [x] The same contact open in two places: saving keeps the changes of both, and asks which value stays when both changed the same field
- [x] Notes ("Observação") for each person and company
- [x] Password recovery and email confirmation, off until an email service is set up
- [x] Account deletion in "Minha conta", and the privacy policy page (still a draft)
- [x] Ready for the internet: HTTPS, invite code, limits against abuse, daily backups and a restore script
- [x] Daily schedule, calendar, configurable intervals and birthdays
- [x] People and Companies separated, with one account per broker
- [x] Import by spreadsheet and quick typing, with review
- [x] Access over the local network
- [x] The name Lembra, an always-light blue look and quick deletion
- [x] Insurer and plan for each person and company
- [x] Date of birth (year optional) instead of birthday, with the age in the schedule
- [x] Contact sheet in a side panel, which saves by itself when editing
- [x] New logo: yellow ribbon on dark blue
- [x] Search that ignores accents, with words in any order
- [x] Schedule and lists redesigned for phone and computer, with filters and "Ligar para quem?" (who to call)
- [x] Backend and frontend review, with fixes and tests
- [x] The phone's Back button closes only what is on top, and a new contact with changes asks before being discarded
