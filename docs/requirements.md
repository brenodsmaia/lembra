# New requirements: the broker's view

> **These are hypotheses, not field research.** They simulate a broker's view; nobody was interviewed. Validate with real brokers before building. Rules without a source are marked "to be confirmed with a specialist".

**Central idea:** today the CRM says *who* to talk to. It does not say *why* to talk or *what was agreed*. The items below feed the same schedule.

## 1. The 5 most valuable, in order

### 1st. Notes and next return (small effort)
**Problem:** the client says "call me on the 15th, after I talk to my partner". The system only stores the date of the last contact and reminds in 2 or 3 months. The sale goes cold, or the broker goes back to paper.
**The system would:** when tapping "Falei hoje" (I talked today), open an optional "what was agreed" field and a "return on" date. Without a new date, the usual interval applies.
**Done when:**
- A return set for the 15th appears in the schedule of the 15th, with the note visible.
- The contact shows its notes with dates, newest first.
- "Falei hoje" can be recorded without writing anything.

**Fields:** return date; history (date, text).

### 2nd. Contract data and renewal reminder (medium effort)
**Problem:** the company receives the adjusted bill and calls angry, or has already closed with another broker.
**The system would:** store the contract and create a "Renewal" task before its anniversary (suggestion: 90 days, adjustable). For MEI (individual microentrepreneur) and sole proprietors, it would also remind the broker to gather the CNPJ documents.
**Done when:**
- A contract started on 10 June creates the task on 12 March (90 days before), every year.
- Completing the renewal does not change the last contact or repeat the task in the same year.
- An old contact, without this data, keeps working.

**Fields:** insurer; plan; type (individual, association, corporate, sole proprietor/MEI); coverage start; number of people covered; monthly fee; last adjustment (%).
**Caution:** the current plan date ("data de geração do plano") may not be the coverage start. Do not calculate the renewal from it without the broker checking.

### 3rd. Sales stages and pending items (medium effort)
**Problem:** the proposal is stuck because a document is missing and nobody notices.
**The system would:** have five stages: New, Quote sent, Proposal at the insurer, Active, Lost. Each sale would have a checklist of pending items and the date of the next action, using the return from item 1.
**Done when:**
- The list filters by stage and shows how many days each sale has been stalled.
- "Active" turns the lead into a client and asks for the coverage start.
- "Lost" asks for the reason and removes it from the schedule, unless there is a return date.

**Fields:** stage; date of the change; quoted amount; pending items (text, done); reason for the loss.

### 4th. People covered by the plan and dates that cannot be missed (medium effort)
**Problem:** a client's baby is born and the family only says so after 30 days. Or the policyholder moves to another age band and is shocked by the bill.
**The system would:** keep an optional list of the policyholder and dependents, with a warning before the age band change and a countdown for including a newborn.
**Done when:**
- Someone who turns 59 in May generates a warning before May, saying that the increase, if provided for, applies in the month after the birthday.
- A reported birth creates an urgent task with the 30-day deadline.
- The system warns about the change but does not calculate the new price: the percentage is in the contract.

**Fields:** per person covered: name, full date of birth (today there is only day and month), relationship, inclusion and exit dates. No health data.

### 5th. Commissions receivable (medium effort)
**Problem:** the broker closes several sales, receives a single deposit and does not know whether one is missing.
**The system would:** when the plan becomes active, the broker enters the expected installments; later they mark "received" and see what is late.
**Done when:**
- The screen shows expected, received and late amounts for the month.
- An installment that is due and not marked appears as late.
- An amount different from the expected one, and a chargeback, can be recorded.

**Fields:** contract; who pays; installment; expected amount and date; received amount and date; chargeback.
**Caution:** we found no general rule on commissions or chargebacks. The conditions must come from the agreement with each insurer or brokerage (to be confirmed with a specialist); that is why the broker types everything.

## 2. Rest of the backlog

| Requirement | Why it matters | Priority |
|---|---|---|
| Password recovery, HTTPS and backup | Without them it cannot be used with real clients | **Required before publishing** |
| Privacy policy and account deletion (LGPD, the Brazilian data protection law) | There is personal data, and photos go to an external service | **Required before publishing** |
| WhatsApp button with a ready-made message | Opens the conversation from the task; the broker reviews and sends. Small effort | High |
| Export my clients (spreadsheet) | Gives the confidence to leave paper behind | High |
| Source and referral ("who referred them") | Shows where sales come from and who to thank | Medium |
| After-sales requests (inclusion, exclusion, duplicate bill), with protocol number | Avoids forgotten requests between client, HR and insurer | Medium |
| Portability guide | Changing plans without a new waiting period, with deadlines to meet | Medium |
| More than one contract per client (e.g. health and dental) | Makes opportunities in the portfolio visible | Medium |
| Team: the brokerage owner sees the brokers' portfolios | Needed for small brokerages | Depends on question 1 |

## 3. What NOT to do now

- **Health declarations, medical reports, ICD codes or "health notes".** Health data is sensitive under the LGPD. Send it through the insurer's channel. In the notes, warn: "do not write health information".
- **Storing copies of documents.** Marking "received" is enough; storing copies increases the risk.
- **A quoting tool with price tables.** Prices vary by insurer, region and age band, and change all the time.
- **Calculating the adjustment or saying it is abusive.** It depends on the contract; it is technical or legal advice.
- **Automatic bulk messages on WhatsApp.** They bring cost and the risk of annoying the client.

## 4. Industry rules used (consulted on 23 December 2026)

ANS is the Brazilian health insurance regulator, and an RN is one of its regulations.

| Rule | Source |
|---|---|
| Group plans: adjustment on the contract anniversary, with no increase in less than 12 months (except, among others, age band). Contracts with fewer than 30 people are pooled and receive a single percentage from the insurer; people are counted in the anniversary month. | [RN 565/2022, arts. 24, 25 and 37 to 41](https://bvsms.saude.gov.br/bvs/saudelegis/ans/2022/res0565_30_12_2022.html) |
| Individual or family (contracted after 1999 or adapted): the yearly adjustment depends on ANS authorization and applies from the anniversary month. | [RN 565/2022, arts. 3 and 9](https://bvsms.saude.gov.br/bvs/saudelegis/ans/2022/res0565_30_12_2022.html) |
| Age band: 10 bands (0-18, 19-23, 24-28, 29-33, 34-38, 39-43, 44-48, 49-53, 54-58, 59+), with the increase in the month after the birthday. Contracts from before 2004 follow other rules. | [RN 563/2022](https://bvsms.saude.gov.br/bvs/saudelegis/ans/2022/res0563_30_12_2022.html); [ANS](https://www.gov.br/ans/pt-br/assuntos/consumidor/reajuste-variacao-de-mensalidade/reajuste-por-mudanca-de-faixa-etaria) |
| Sole proprietor (e.g. MEI): 6 months of registration to contract; yearly proof on the anniversary; termination by the insurer with 60 days' notice, with exceptions. | [RN 557/2022, arts. 9, 10 and 14](https://bvsms.saude.gov.br/bvs/saudelegis/ans/2022/res0557_30_12_2022.html); [ANS](https://www.gov.br/ans/pt-br/assuntos/contratacao-e-troca-de-plano/dicas-de-como-escolher-um-plano-de-saude-1/formas-de-contratacao-de-planos-de-saude-1/planos-coletivos-empresariais-contratados-por-empresario-individual) |
| Maximum waiting period: 24 h for urgency and emergency, 300 days for full-term birth, 180 days for other cases. A newborn or adopted child enrolled within 30 days has no waiting period (plan with obstetrics). | [Law 9.656/1998, art. 12](https://www.planalto.gov.br/ccivil_03/leis/l9656.htm) |
| Corporate with 30 or more people: no waiting period for those who join within 30 days. Association: requires a link with a professional association or similar; there are entry windows without a waiting period at contracting and on the anniversary. | [RN 557/2022, arts. 6, 7, 16 and 17](https://bvsms.saude.gov.br/bvs/saudelegis/ans/2022/res0557_30_12_2022.html) |
| Portability: in general 2 years in the plan (3 if temporary partial coverage was served); 1 year for later ones, or 2 if there is new coverage. When the link is lost, 60 days to request it. | [RN 438/2018, arts. 3 and 8](https://bvsms.saude.gov.br/bvs/saudelegis/ans/2018/res0438_05_12_2018.html); [ANS](https://www.gov.br/ans/pt-br/assuntos/contratacao-e-troca-de-plano/formas-de-ingressar-num-plano-sem-carencias-ou-cobertura-parcial-temporaria/portabilidade-de-carencias) |
| Exclusion in corporate plans: the policyholder asks the company, which has 30 days to notify the insurer. | [RN 561/2022, art. 7](https://bvsms.saude.gov.br/bvs/saudelegis/ans/2022/res0561_30_12_2022.html) |
| LGPD: health data is sensitive; collect only what is necessary; extra care with children's data; rights of the data subject; security. | [Law 13.709/2018, arts. 5, 6, 11, 14, 18 and 46](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm) |

**To be confirmed with a specialist:**
- Whether ANS changed the pooling of small contracts: a revision is under discussion and we found no new published rule. The 30-person limit should be easy to change. Also check later amendments to the RNs above, which were consulted in the originally published version and by automated reading.
- Whether there is a period without waiting time to include a newly married spouse (we found no general ANS rule).
- Whether selling health plans requires registration with Susep, the insurance regulator (the sources consulted do not settle it).
- LGPD: roles of the broker and of the CRM, legal basis for dependents' data, retention time and sending photos abroad.

## 5. Questions for the owner

1. Is the first audience the broker who works alone or the brokerage with a team? (A team changes access and screens.)
2. What hurts most today: losing a sale midway, losing a client at renewal or not knowing the commission? (It defines the order of items 2, 3 and 5.)
3. Is the initial portfolio more about companies/MEI or people and families? (Companies favor item 2; families, item 4.)
4. Is the plan date ("data de geração do plano") that brokers write down the signature or the coverage start? (It defines whether current contacts can be reused in item 2.)
5. Does the commission come directly from the insurer or through a brokerage or platform? (It defines the size of item 5.)
