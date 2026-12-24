# Lembra UX/UI review

Review done on 23 December 2026, on a test copy, with its own account and made-up data. It is an expert review: **no broker was interviewed or observed**.

The interface is in Portuguese, so its texts are quoted as they appear, with a translation when needed. File names are the current ones.

- **[use]**: seen while using the system, at 375x812 (simulated phone) or 1280x800.
- **[code]**: concluded from reading the code, without seeing it happen.
- **[backlog]**: already noted in `BACKLOG.md`; here it is only prioritized.

To test volume, I added 122 made-up contacts to the 8 samples. That created 44 tasks in one day. It is a load test, not a proven typical day.

## 1. Summary

1. **The Schedule on the phone does not work as a to-do list.** Two tasks fit on the screen, and the phone number, which is the main action, is only 24 px high.
2. **With volume, the Schedule falls apart.** With 44 tasks, the calendar ended up more than 10,000 px from the top on the phone.
3. **The system says "Cadastro salvo." (contact saved) without saving** when tapping Cadastrar (create) with an empty form. It is a bug and it breaks trust.
4. **Search fails in common cases:** "clinica" does not find "Clínica", and first name plus last surname does not find the person.
5. **Import seems not to react on the phone:** the result appears off screen, and one row with an error blocks all the others.

## 2. What works and should be kept

- "Para fazer hoje" (to do today) as the first screen, with overdue items that do not disappear until done.
- "Falei hoje" (I talked today) in one tap, with the next date and "Desfazer" (undo) in the message.
- A side panel sheet that saves by itself, with its state always visible in the footer ("Tudo salvo.", "Ainda não salvo..."; all saved, not saved yet).
- Clear error messages, next to the field, with focus moved to the wrong field.
- Review before importing, duplicates already unchecked and a warning about ignored columns.
- Deletion with a single confirmation, which shows the name.
- Four-item navigation, at the bottom on the phone and at the top on the computer.
- Contrast of the main texts: blue on white 8.0:1; secondary text 6.4:1; error 6.5:1 (calculated from the theme colors).

## 3. Problems by screen and flow

### Schedule

**UX-01. Each task takes too much space on the phone. Severity: high. [use]**
- **What happens:** each contact shows name, plan, status, delay, one button per phone, the "Último contato" (last contact) field, "Falei hoje" and "Editar" (edit), 250 to 300 px high. The first task only starts at about 260 px. Only two appear in full.
- **Why it gets in the way:** between visits, the broker wants name, reason and phone. They scroll a lot and cannot see the size of the day.
- **What to do:** a card of up to about 130 px, with name, one line for the reason and two buttons: **Ligar** (call) and **Falei hoje**. Remove the date field and the "Editar" button from the task; tapping the name opens the sheet.

**UX-02. The phone number is the smallest target on the screen. Severity: high. [use]**
- **What happens:** phone numbers are 24 px high, with 6 px between them. "Falei hoje" and "Editar" are 31 px.
- **Why it gets in the way:** it is easy to call the wrong number, especially for companies, which stack Decisor (decision maker), RH (HR) and Contato (contact).
- **What to do:** a "Ligar" button of 44 px or more. With one phone, it calls directly. With several, it opens a list with 48 px rows: "Decisor, (21) 90000-0006".

**UX-03. With many tasks there are no groups or limit. Severity: high. [use]**
- **What happens:** with 44 tasks, the phone page went over 10,800 px. Birthdays, overdue items and the day's tasks come in sequence, with no separation.
- **Why it gets in the way:** the broker does not know where to start, and the list looks impossible.
- **What to do:** three groups with counts: **Aniversários** (birthdays), **Atrasados** (overdue), **Para hoje** (for today). Show 10 per group and a "Mostrar mais" (show more) button. At the top, one sentence: "1 aniversário, 41 atrasados, 2 para hoje".

**UX-04. On the phone, the calendar is hidden after the list. Severity: high. [use]**
- **What happens:** with 5 tasks, the month starts 1,640 px from the top; with 44, at 10,308 px. When tapping a day, the screen scrolls up to the list but stops in the wrong place: the title "Para fazer em 31/12/2026" (to do on 31/12/2026) was 237 px above the visible area. I repeated it on three days, with the same result.
- **Why it gets in the way:** seeing the month requires scrolling through everything. After tapping the day, it is not clear which day the list is for.
- **What to do:** on the phone, two tabs at the top: **Hoje** (today) and **Mês** (month). In Mês, the calendar on top and the chosen day's tasks right below, without automatic scrolling.

**UX-05. The reminder interval takes the best spot and changes everything without warning. Severity: high. [use]**
- **What happens:** two selectors sit above the tasks. When changing people from "A cada 2 meses" (every 2 months) to "Todo mês" (every month), the list went from 44 to 85 tasks, with no message or "Desfazer".
- **Why it gets in the way:** it is a rare setting in the most valuable space. One wrong tap reorganizes the whole schedule. "Falar com pessoas" (talk to people) also does not explain that it is the reminder rule.
- **What to do:** move it to a "Lembretes" (reminders) dialog, opened by a settings icon in the Schedule. Text: "Lembrar de falar com pessoas a cada..." (remind me to talk to people every...). A Salvar (save) button and a message with "Desfazer".

**UX-06. The company task does not say who to talk to. Severity: medium. [use]**
- **What happens:** the follow-up task shows "Oficina Dois Irmãos" and three phones, but not "Jorge Alves", the registered contact person.
- **Why it gets in the way:** the broker calls without knowing who to ask for, or opens the sheet first.
- **What to do:** show "Falar com Jorge Alves" (talk to Jorge Alves) below the company name. It requires the schedule to receive this data in follow-up tasks too.

**UX-07. The message covers the next button. Severity: low. [use]**
- **What happens:** after "Falei hoje", the footer message stays for 7 seconds over the next "Falei hoje".
- **Why it gets in the way:** anyone recording several contacts in a row has to wait or scroll.
- **What to do:** a one-line message on the phone, with "Desfazer" next to the text. The smaller card (UX-01) also reduces the overlap.

**UX-08. The recorded contact does not keep what was agreed. Severity: high. [backlog, item 1]**
- **What happens:** "Falei hoje" only stores the date. There is no note and no "call me on the 15th".
- **Why it gets in the way:** the system remembers the person but not the subject. Paper is still needed.
- **What to do:** keep recording in one tap. After it, offer "Anotar" (add a note) in the message, which opens "O que foi combinado" (what was agreed) and "Retornar em" (return on). Both are optional. **Needs a server change.**

### People and Companies

**UX-09. Search does not find what exists. Severity: high. [use]**
- **What happens:** in Companies, "clinica" gives 0 results and "Clínica" gives 1. In People, "beatriz horta" gives 0, although "Beatriz Ficticia Horta" exists. "potencial" (lead) also gives 0.
- **Why it gets in the way:** almost nobody types accents on a phone. The broker concludes that the client is gone and may add them again.
- **What to do:** ignore accents and look for each word separately. When empty, say "Nada encontrado para 'beatriz horta'" (nothing found for...) and offer "Limpar busca" (clear search) and "Cadastrar". **Search is fixed on the server.**

**UX-10. On the phone, the list is a stack of forms. Severity: high. [use]**
- **What happens:** each person takes about 215 px, and each company more than 300 px. The page with 20 people is 4,800 px. Each item has a checkbox, "Editar", a trash icon and a date field.
- **Why it gets in the way:** finding someone by scrolling is slow, and the delete and edit controls compete with the name and phone.
- **What to do:** a 72 to 88 px row: name, plan or status, next contact and a 48 px phone icon. The rest stays in the sheet.

**UX-11. It is not possible to see only overdue contacts, clients or leads. Severity: medium. [use]**
- **What happens:** the list is only alphabetical and has only the search.
- **Why it gets in the way:** "which leads are stalled?" requires going through every page.
- **What to do:** a row of filters: **Todos, Atrasados, Clientes, Potenciais** (all, overdue, clients, leads). One at a time. **Needs a server filter.**

**UX-12. Selection for deletion is always visible. Severity: medium. [use]**
- **What happens:** "Marcar todos desta página" (select all on this page) comes before the first name, and there is a checkbox and a trash icon per row. On the computer, 20 people create 145 Tab key stops.
- **Why it gets in the way:** a rare, destructive action gets daily prominence, and the keyboard becomes tiring.
- **What to do:** a "Selecionar" (select) button that shows the checkboxes. Quick deletion remains: in the sheet and, on the computer, in the row's trash icon.

**UX-13. "Próximo contato" (next contact) appears in the past. Severity: medium. [use]**
- **What happens:** the list and the sheet show in red "Próximo contato: 23/11/2026", a month ago.
- **Why it gets in the way:** the sentence contradicts itself, and only the color shows the delay.
- **What to do:** "Atrasado há 30 dias" (30 days overdue). When up to date: "Próximo contato em 23/02/2027". Use the same text in Schedule, list and sheet.

### Contact sheet and new contact

**UX-14. "Cadastro salvo." with nothing saved. Severity: high. Bug. [use]**
- **What happens:** in Nova pessoa (new person), tapping Cadastrar with everything empty closes the sheet and shows "Cadastro salvo.". Nothing was stored (the list still had a total of zero). It happened in both attempts.
- **Cause [code]:** in `ContactSheet.tsx`, `save()` treats "nothing changed" as success, also for a new contact. Companies use the same code, but I did not test them.
- **Why it gets in the way:** the system states something false about the most important data.
- **What to do:** for a new contact, always send and show the errors in the required fields. Fix it before any redesign.

**UX-15. The new contact form asks for too much and hides a requirement. Severity: high. [use]**
- **What happens:** a person has 6 text fields, the status and 2 dates; a company has 9, plus those. "Já é cliente" (already a client) comes selected and makes "Data de geração do plano" (plan date) required, without an asterisk. I filled in name and phone, tapped Cadastrar and got the error at the end of the form. In quick typing, the default is the opposite: "Cliente em potencial" (lead).
- **Why it gets in the way:** the broker fills in what is marked as required and still gets it wrong.
- **What to do:** start with the status, with no previous choice, or use "Cliente em potencial" in both places. Show name, phone and, for a client, the plan date with an asterisk first. The rest goes in "Mais dados" (more data), collapsed.

**UX-16. The open sheet is a form, not a summary. Severity: medium. [use]**
- **What happens:** the phones at the top do not say whose they are. For a company they are three numbers that look the same; they must be compared with the fields below.
- **Why it gets in the way:** anyone who opens the sheet to call has to decipher the numbers.
- **What to do:** at the top, "Decisor / RH / Contato" rows with a Ligar button. Below, the data in titled groups: **Contato, Plano, Acompanhamento** (contact, plan, follow-up). It keeps saving by itself.

**UX-17. Browser warnings and loss when going back. Severity: medium. [code] and [backlog]**
- **What happens:** closing the sheet with an error uses the browser's default dialog, outside the system's look. The phone's Back button discards the new contact without asking (already in the backlog).
- **Why it gets in the way:** "OK/Cancelar" does not say what happens to the data. Losing what was typed sends the broker back to paper.
- **What to do:** the system's own dialog, with "Continuar editando" (keep editing) and "Descartar" (discard), in both cases.

**UX-18. Weekdays look like numbers in the date picker. Severity: medium. [use]**
- **What happens:** when choosing a date, the header shows "D 2 3 4 5 6 S" (from the Portuguese weekday names 2ª, 3ª...). It looks like a row of days of the month.
- **Why it gets in the way:** it confuses exactly where a number is chosen.
- **What to do:** "D S T Q Q S S", with the component's own weekday format option.

### Import

**UX-19. After sending the spreadsheet, nothing visibly changes on the phone. Severity: high. [use]**
- **What happens:** "Conferir (5)" (review) appeared 846 px from the top, below the 812 px screen and the bottom bar. "Começar" (start), in quick typing, also opens the form below; there, focus brings the screen to it.
- **Why it gets in the way:** it looks like it failed. The broker may send it again and duplicate the list under review.
- **What to do:** Import in steps on the same screen: **1. Escolher, 2. Conferir, 3. Pronto** (choose, review, done). When entering Conferir, the source options disappear.

**UX-20. One row with an error prevents importing the right ones. Severity: high. [use]**
- **What happens:** with 2 errors in 5 rows, "Importar 4" stays disabled until each one is fixed or unchecked. There is no filter for pending items, and the list has 25 per page.
- **Why it gets in the way:** in a spreadsheet with hundreds of rows, the broker looks for errors page by page.
- **What to do:** an "Importar 2 prontos" (import 2 ready) button, whenever there are any. The others stay in the list. Split into tabs: **Prontos, Corrigir, Repetidos** (ready, to fix, duplicates), with counts.

**UX-21. Importing old clients creates huge delays. Severity: high. [use]**
- **What happens:** the spreadsheet had the plan date (10/03/2025), without a last contact. The person came in as "Atrasado desde 10/05/2025" (overdue since) and went to the top of the overdue list. The screen did not warn beforehand.
- **Why it gets in the way:** anyone bringing a whole portfolio may start with a list of delays that are not real.
- **What to do:** in Conferir, warn "38 clientes estão sem último contato" (38 clients have no last contact) and ask once: "Começar a contar de hoje" (start counting from today) or "Usar a data do plano" (use the plan date). **It is a rule change: the owner needs to confirm.**

**UX-22. The first option is the one that does not work. Severity: medium. [use]**
- **What happens:** "Está no papel" (it is on paper) comes first, with the button disabled. In an empty account, the Schedule also promises "Trazer meus clientes (foto ou planilha)" (bring my clients, photo or spreadsheet).
- **Why it gets in the way:** the first contact with the system is a promise that is not kept.
- **What to do:** while photos are off, do not show the card or mention photos. When turned on, it comes back.

**UX-23. The import ends without a next step. Severity: medium. [use]**
- **What happens:** "2 cadastros importados." (2 contacts imported) appears for a few seconds. The remaining rows and "Importar 0" stay on the screen.
- **Why it gets in the way:** the broker does not know whether it is over or where the clients are.
- **What to do:** a "Pronto" step: "2 cadastros importados. 3 ficaram para corrigir." (3 left to fix). Buttons "Ver agenda" (see schedule) and "Corrigir os que faltam" (fix the remaining ones).

### First use

**UX-24. The empty account does not teach the product's cycle. Severity: medium. [use]**
- **What happens:** the highlight is only "Nova pessoa"; there is no "Nova empresa" (new company). The empty calendar and the intervals take up the screen. The empty People screen only says "Nenhuma pessoa cadastrada ainda." (no people yet).
- **Why it gets in the way:** the broker does not see how the system will remind them, and those who serve companies do not find their way.
- **What to do:** hide the calendar and intervals until the first contact. Show one sentence ("Cadastre com quem você fala. O Lembra avisa quando for hora de falar de novo."; add who you talk to, Lembra tells you when it is time to talk again) and three paths: Pessoa, Empresa, Planilha (person, company, spreadsheet).

**UX-25. The samples have no way out. Severity: medium. [use] and [code]**
- **What happens:** once loaded, nothing on the screen says they are samples or offers to remove them. They must be selected and deleted in People and in Companies. Also, they can only be created with an empty account.
- **Why it gets in the way:** fake data mixes with real data, including in the schedule.
- **What to do:** a "Você está vendo exemplos" (you are seeing samples) banner with "Apagar exemplos" (delete samples). **Needs a flag on the server.**

### Finish on all screens

**UX-26. Fields with low contrast. Severity: medium. [use, calculated]**
- **What happens:** the help text inside the search is about 2.5:1, and the field border about 1.7:1. References: 4.5:1 and 3:1. On the phone, the search help is cut off ("telefone ou ope").
- **Why it gets in the way:** in sunlight, the field almost disappears.
- **What to do:** in the theme, border `#7b8794` and help text `#526070`. On the phone, shorten it to "Buscar" (search).

**UX-27. Leftovers of the old name. Severity: low. [use]**
- **What happens:** "Colunas que o CRM não usa" (columns the CRM does not use) and the file `modelo-crm.xlsx`.
- **Why it gets in the way:** the broker knows the product as Lembra.
- **What to do:** change to "Lembra" and `modelo-lembra.xlsx`.

About the brand: the tested copy still showed a heart. The current code already has the ribbon, so this does not count as a problem.

## 4. Proposed flows

A "step" is a tap or a filled field. Scrolling is mentioned separately. "Proposed" is the design goal, not measured yet.

### A. Talk to someone and record it (phone)

| | Today | Proposed |
|---|---|---|
| 1 | Scroll to the task (two per screen) | See four or more tasks per screen |
| 2 | Tap the right phone, 24 px | Tap **Ligar** (44 px); with several, choose whose |
| 3 | Go back and tap "Falei hoje" | Go back and tap **Falei hoje** |
| 4 | No way to add a note | Optional: "Anotar" and return date |
| **Total** | **2 taps**, with a lot of scrolling | **2 taps** (3 with several phones), with little scrolling |

The gain is not fewer taps: it is fewer mistakes and seeing the day.

### B. Add a client who already has a plan

- **Today, 7 steps:** Pessoas, Nova pessoa, name, phone, Cadastrar (error), plan date, Cadastrar.
- **Proposed, 7 steps, no error:** Pessoas, Nova pessoa, "Já é cliente", name, phone, plan date, Cadastrar.
- **Lead:** from 6 to 5 steps, if that is the default (without touching the status).

### C. Find a client and call

- **Today, 3 steps:** Pessoas, search, tap the number (17 px high in the list). Without the right accent, the search fails and the flow stops.
- **Proposed, 3 steps:** Pessoas, search with or without accents, tap the phone icon (48 px).

### D. Import 5 rows, 2 with errors

- **Today, 5 steps and one scroll without warning:** Importar, send spreadsheet, uncheck one error, uncheck another, "Importar 2". Each extra error adds a step.
- **Proposed, 4 steps:** Importar, send spreadsheet, "Importar 2 prontos", "Ver agenda". The number of errors does not change the count.

### E. See a day of the month (phone)

- **Today:** scroll through the whole list, tap the day, scroll to find the title.
- **Proposed, 2 taps:** **Mês** tab, day. The tasks appear below the calendar.

## 5. Designer brief

### Do not change

- Name, yellow ribbon on dark blue, sober look, blue and always light, without green as a brand color.
- Translucent dark blue header, current icons, four navigation items.
- People and Companies separated; editing in a side panel, full screen on the phone; automatic saving; quick deletion; the "Operadora" (insurer) label.
- Type colors: person teal `#0b6478`, company brown `#8a4b08`, birthday purple `#7a2a91`. Always with an icon or text, never color alone.

### Rules for all screens

- Only MUI components (Tabs, List, Chip, Dialog, Drawer, Snackbar, Alert). Adjustments in the theme, not screen by screen.
- Touch targets of 44 px or more on the phone, with 8 px between them. Reading text of 14 px or more.
- **One filled button per block.** In the task, "Ligar" is filled and "Falei hoje" is outlined, because calling comes first. A dangerous action is never filled outside the confirmation.
- The same delay text everywhere: "Atrasado há 30 dias".
- Design with long names, a company with three phones and a contact without a plan. Use only made-up data.
- Mark in the design what depends on the server: note and return, filters, contact person in the task, samples banner.

### Screens, by priority

**1. Daily schedule (phone)** (UX-01 to 08, 13)
- **Shows:** Hoje and Mês tabs; day summary; Aniversários, Atrasados and Para hoje groups; settings icon that opens "Lembretes".
- **Task hierarchy:** name; reason ("Atrasado há 30 dias"); plan or "Falar com Jorge Alves"; Ligar and Falei hoje. On birthdays, "Dei parabéns" (I congratulated them) instead of "Falei hoje".
- **States:** 4 tasks; 44 tasks; all up to date; loading; no connection with the old list visible; task just recorded with "Desfazer" and "Anotar"; phone list open; "Lembretes" dialog; Mês tab with a chosen day.
- **Goal:** four contacts visible at 375x812.

**2. People and Companies (phone and computer)** (UX-09 to 13)
- **Shows:** title, new contact button, search, Todos, Atrasados, Clientes and Potenciais filters, total results and list.
- **Hierarchy on the phone:** name; insurer and plan, or status; next contact; phone icon on the right. Tapping the row opens the sheet.
- **On the computer:** keep the table, with last contact as plain text. Edit by clicking the row; discreet trash icon.
- **States:** empty; search without results; 20 per page with 126 in total; Selecionar mode with 3 selected; loading; error.

**3. Contact sheet and new contact (phone and computer)** (UX-14 to 18)
- **Existing contact:** name, plan, contact status, labeled phones with Ligar, Falei hoje. Then the Contato, Plano and Acompanhamento groups. Delete at the end. Leave room for the note history, without drawing it as ready.
- **New contact:** status, name, phone and, for a client, plan date. "Mais dados" collapsed. Cadastrar fixed at the bottom.
- **States:** new and empty; new with errors; saving; saved; not saved; "Continuar editando / Descartar" dialog; delete confirmation. Design both person and company.

**4. Import (phone and computer)** (UX-19 to 23)
- **Step 1, Escolher:** spreadsheet and typing. Photo only appears when turned on; design both versions.
- **Step 2, Conferir:** count, Prontos, Corrigir and Repetidos tabs, row with the error written out and an "Importar N prontos" button always visible. Include the last contact question (UX-21), marked as "to be confirmed with the owner".
- **Step 3, Pronto:** how many came in, how many are left, "Ver agenda".
- **States:** reading file; rejected file; all correct; 2 with errors in 5; 200 rows; fixing a row; leaving with an unsaved list.

**5. Schedule (computer)** (UX-03, 05, 06)
- **Shows:** the day's list on the left, with the same groups and cards; month on the right, fixed while the list scrolls.
- **Hierarchy:** the list weighs more than the calendar. In each day of the month, up to two names and "+N".
- **States:** 44 tasks; another day chosen, with "Voltar para hoje" (back to today); month without tasks.

**6. First use (phone and computer)** (UX-24, 25)
- **Shows:** a sentence that explains the product; Cadastrar pessoa, Cadastrar empresa, Trazer planilha (add person, add company, bring spreadsheet); "Ver com exemplos" (see with samples) as a discreet option. No calendar or intervals.
- **States:** empty account; schedule with the "Você está vendo exemplos" banner; empty People and Companies with a create button; right after the first contact, with the date of the next reminder.

### Fix now, without waiting for the design

1. UX-14: false "Cadastro salvo.".
2. UX-09: search without accents and by separate words.
3. UX-15: asterisk on the plan date and the same default status in both forms.
4. UX-18, UX-26 and UX-27: weekdays, contrast and old name.

## 6. What was not evaluated

- A real device: open keyboard, sunlight, one hand, a real call and returning to the system. The phone was simulated in the browser.
- Screen reader. By keyboard, I only went through the start of the list and some fields.
- Photo reading (off) and the device's file picker: the test spreadsheet was given to the field by a script.
- Expired session, lockout after password attempts and editing in two tabs.
- Adding a company to the end: I only tested the CNPJ error.
- The lack of connection was simulated in the browser, in the Schedule.
- Whether 44 tasks in one day is common, and whether brokers prefer calling or WhatsApp. These are questions for real brokers.
