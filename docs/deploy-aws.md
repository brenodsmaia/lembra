# Put Lembra online on AWS

One small server in São Paulo runs everything: the site with HTTPS, the app and the database. A copy of the database goes to a private storage area (S3) every day. Set aside about two hours for the first time.

**Before you start**

- Only you can do these steps: they create an account in your name, with your card, and passwords that nobody else should see. Do not paste passwords, codes or the `.env` file in chats, emails or GitHub (this repository is public).
- **Use only made-up clients online for now.** Real client data needs a finished privacy policy first (LGPD, the Brazilian data protection law): today's is a draft, with gaps to fill in and a legal review to do. See [BACKLOG.md](../BACKLOG.md).
- **There is no password recovery until you set up [email](#email-optional).** Until then, whoever forgets the password loses access to the account, so keep it in a password manager.
- AWS changes its screens often. If a name here is different, look for the closest one.

## What it costs

Estimates in US dollars per month, before taxes, for the region São Paulo. Prices checked on AWS's public price list on 2026-12-24.

| Item | Until 2027-12-31 | From 2028 |
|---|---|---|
| Server `t4g.small` (2 GB of memory), 0.0268 per hour | 0 ([free trial](https://aws.amazon.com/ec2/faqs/), 750 hours a month) | 20 |
| 20 GB `gp3` disk | 3 | 3 |
| Public address (IPv4), 0.005 per hour | 4 | 4 |
| Backups in S3, email alerts | less than 1 | less than 1 |
| **Total** | **about 7** | **about 27** |

`t4g` servers have an ARM processor, made by AWS. Lembra was tested on ARM, under emulation, on 2026-12-24.

**The credits.** Whoever never had an AWS account gets 100 dollars, and up to 100 more for [completing activities](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/free-tier-plans-activities.html) (20 each). At about 7 a month, the first 100 would pay for a year. But AWS's own [FAQ](https://aws.amazon.com/free/free-tier-faqs/) says in one place that credits last 6 months and in another that they last 12. Look up the real date in step 1: **after it, the 7 dollars a month go to your card.**

**The domain** is separate, and a free address is enough to start (step 5).

## 1. Account and spending alert

1. Two choices when creating the account make a difference:
   - **Sign-up: choose "Sign up for AWS (advanced)".** The other one, "new", [puts accounts from Brazil in Ohio](https://docs.aws.amazon.com/accounts/latest/reference/project-regions.html), in the United States, and does not let you choose São Paulo. See the [comparison](https://docs.aws.amazon.com/accounts/latest/reference/sign-up-for-aws.html).
   - **Plan: choose "Paid".** It also gets the credits, and only charges what goes beyond them. The *free plan* never charges, but [does not include trials](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/free-tier.html) such as the one for this server. The server would then use up the credits, at about 27 dollars a month, and [the account closes](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/free-tier-plans.html) when they run out or after 6 months, taking the site down.
2. Turn on two-step login (MFA): account name at the top right → **Security credentials** → **Assign MFA device**.
3. **Billing and Cost Management** → **Credits**: write down the balance and the **expiration date**, and put a reminder in your calendar for two weeks before it.
4. **Billing and Cost Management** → **Budgets** → **Create budget** → **Use a template** → **Monthly cost budget**. Put 10 dollars and your email. This only warns; it does not block spending.
5. At the top right, choose the region **South America (São Paulo) sa-east-1**. Check it before each step below.

## 2. Storage for the backups

**S3** → **Create bucket**:

- Name: something unique, such as `lembra-backup-` plus random letters. Write it down.
- **Block all public access**: keep it on.
- **Bucket Versioning**: enable, so an overwritten backup can be recovered.
- Encryption: keep the default (SSE-S3).

Then open the bucket → **Management** → **Create lifecycle rule**, applied to all objects: expire current versions after **35** days and permanently delete noncurrent versions after **7** days.

## 3. Permissions for the server

The server gets a role instead of keys, so there is no AWS password stored in it. It can add and read backups, but not delete them.

1. **IAM** → **Policies** → **Create policy** → **JSON**. Paste this with your bucket name in both places, and name it `lembra-server`:

   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       { "Effect": "Allow", "Action": "s3:ListBucket", "Resource": "arn:aws:s3:::YOUR-BUCKET" },
       { "Effect": "Allow", "Action": ["s3:PutObject", "s3:GetObject"], "Resource": "arn:aws:s3:::YOUR-BUCKET/database/*" },
       { "Effect": "Allow", "Action": "cloudwatch:PutMetricData", "Resource": "*",
         "Condition": { "StringEquals": { "cloudwatch:namespace": "Lembra" } } }
     ]
   }
   ```

2. **IAM** → **Roles** → **Create role** → **AWS service** → **EC2**. Select `lembra-server` and `AmazonSSMManagedInstanceCore` (it lets you open a terminal through the AWS site). Name the role `lembra-server`.

## 4. The server

**EC2** → **Launch instance**:

| Field | Value |
|---|---|
| Name | `lembra` |
| System image | Ubuntu Server 24.04 LTS, **64-bit (Arm)** |
| Instance type | `t4g.small`. Any other type is charged from the first hour |
| Key pair | Proceed without a key pair |
| Security group | New, with only **HTTPS from anywhere** and **HTTP from anywhere**. **Remove SSH (port 22).** |
| Storage | 20 GB `gp3`; in the advanced view, **Encrypted: yes** |
| Advanced → IAM instance profile | `lembra-server` |
| Advanced → Metadata version | V2 only (token required) |
| Advanced → Metadata response hop limit | **1** |
| Advanced → Credit specification | **Standard**: slows down under heavy use. The other option, Unlimited, charges extra even during the free trial |

A hop limit of 1 keeps the containers from using the server's permissions: if someone broke into the app, they still could not reach the backups. AWS suggests 2 for containers, but here only the server itself runs the backup.

Then **EC2** → **Elastic IPs** → **Allocate**, and **Associate** it with the instance. Without this the address changes whenever the server stops.

The free trial covers 750 hours a month, enough for **one** server running all the time. A second `t4g.small` is charged.

**Two days later**, open **Billing and Cost Management** → **Bills** and look for `t4g.small`: it must cost 0. If it does not, stop the server and check the plan and the type before going on.

## 5. Address of the site

HTTPS needs a name; the server's number alone is not enough. Choose one:

**Free, to start: DuckDNS.** Log in at https://www.duckdns.org, create a name such as `lembra-abc` and put the Elastic IP in the **current ip** field. Leave the IPv6 field empty. The address will be `lembra-abc.duckdns.org`. It is a small free service, without guarantees: if it goes down, so does your address. Good for testing, not for brokers who depend on the site.

**Your own domain.** Buy one (for example at https://registro.br) or use one you already have. In its DNS settings, create a record of type **A**, such as `crm`, pointing to the Elastic IP. At registro.br, look for the DNS zone option; you may have to turn on the advanced mode first.

In both cases, do not create a record of type **AAAA** (IPv6): the limits against abuse rely on seeing the real address of each visitor. Wait until `nslookup YOUR-ADDRESS` on your computer shows the Elastic IP, which can take from minutes to a few hours. Continue only after that, or the HTTPS certificate cannot be created.

**To change the address later**, point the new one to the Elastic IP, wait for `nslookup`, change `DOMAIN` in `.env` and run `docker compose up -d`. Everyone has to log in again, and the old address stops working.

## 6. Install

In **EC2** → select the instance → **Connect** → **Session Manager** → **Connect**. If the button is disabled, wait five minutes and check the role from step 3. A terminal opens in the browser.

    sudo -i
    tmux    # keeps the work going if the terminal closes; to return, run: sudo -i, then tmux attach

    # 4 GB of extra memory on disk: building the app needs more than the server has
    fallocate -l 4G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
    echo '/swapfile none swap sw 0 0' >> /etc/fstab

    apt-get update && apt-get -y upgrade
    apt-get -y install docker.io docker-compose-v2 docker-buildx git
    snap install aws-cli --classic

    git clone https://github.com/brenodsmaia/lembra.git /opt/lembra
    cd /opt/lembra
    cp deploy/env.example .env && chmod 600 .env
    openssl rand -hex 24     # run twice: one for DB_PASSWORD, one for INVITE_CODE
    nano .env                # fill in DOMAIN, DB_PASSWORD, INVITE_CODE and BACKUP_BUCKET

In nano, Ctrl+O and Enter save, Ctrl+X closes. Do not put quotes around the values. The terminal closes after 20 minutes without typing, even while something runs; `tmux` keeps it going. Then:

    docker compose up -d --build     # this server is slow at first: it can take half an hour or more
    docker compose ps                # the three lines must show "healthy"; if one is still "starting", wait a minute

Open `https://your-domain`. Create your account with the invite code. To invite someone else, send them `https://your-domain/#convite=CODE`, which opens the sign-up form with the code filled in. If the page does not open, see [When something goes wrong](#when-something-goes-wrong).

## 7. Daily backup and its alarm

    cd /opt/lembra
    sh deploy/backup.sh              # must end with "Copied to s3://..."
    echo '15 6 * * * root sh /opt/lembra/deploy/backup.sh 2>&1 | logger -t lembra-backup' > /etc/cron.d/lembra-backup

It runs at 3:15 in the morning, Brasília time (the server clock is in UTC). The last 7 stay on the server and 35 days stay in S3, both encrypted by AWS. Login sessions and the links sent by email are left out.

**The alarm** emails you when a day goes by without a backup, whatever the reason, including the server being off:

1. **CloudWatch** → **All alarms** → **Create alarm** → **Select metric** → **Lembra** → **Metrics with no dimensions** → `BackupDone`. It appears a few minutes after the first backup.
2. Statistic **Sum**, period **6 hours**, condition **Lower than 1**.
3. **Additional configuration**: datapoints to alarm **5 out of 5** (30 hours), missing data treatment: **Treat missing data as bad (breaching threshold)**. The email may take up to two days.
4. **Create new topic**, with your email. Then **confirm the subscription in the email you receive**, or no alert will arrive.

## 8. Test the restore

A backup only counts after it has been restored once. Do it now and then once a month. This uses a temporary database and the site keeps running. `FILE.dump` is the last name in the list shown by `aws s3 ls`:

    cd /opt/lembra
    aws s3 ls s3://YOUR-BUCKET/database/
    aws s3 cp s3://YOUR-BUCKET/database/FILE.dump /root/test.dump
    sh deploy/restore.sh test /root/test.dump
    rm /root/test.dump

Check that the numbers make sense. They add up the clients of every account, so they only match the site while there is a single account.

To bring a backup back for real, use `replace` instead of `test`. The site stops for about a minute and may take a few more seconds to answer after the script says "Done". The previous data stays in a database with the name shown at the end. First [delete again the accounts that came back](#deleting-accounts-again-after-a-restore). Once all is well, delete it with `docker compose exec db dropdb -U postgres THAT-NAME`.

**If the server is lost**, repeat steps 4 to 6 (pointing the site's address to the new Elastic IP), then copy the latest backup from S3 and use `restore.sh replace`.

## Email (optional)

Turns on password recovery and email confirmation. You need an email service that accepts SMTP, with your domain verified in it (it asks for some DNS records). Turn **click tracking off** there: it would record the secret links. AWS blocks port 25, so use 587 or 465; the connection must be encrypted.

Fill in `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` and `MAIL_FROM` in `/opt/lembra/.env` (remove the `#`), run `docker compose up -d` there, and test with your own account: confirm the email, then use "Esqueci minha senha". If nothing arrives, look for "Could not send an email" in `docker compose logs app`. If the app does not start, the same log names the setting that is missing.

**Someone forgot the password and never confirmed the email.** The site sends them nothing, on purpose. First make sure of who is asking, for example by calling a number you already had: whoever reads that mailbox will get into the account. Then, in `/opt/lembra` as root, confirm the email for them (in lowercase) and tell them to use "Esqueci minha senha". It must answer `UPDATE 1`:

    docker compose exec db psql -U postgres -d lembra -c "update broker set email_confirmed_at = now() where email = 'ana@example.com'"

**The email of an account is wrong.** After the same check, change it. This also cancels the links already sent and logs the account out everywhere:

    docker compose exec db psql -U postgres -d lembra -1 \
      -c "delete from account_token where broker_id = (select id from broker where email = 'wrong@example.com')" \
      -c "delete from spring_session where principal_name = (select id::text from broker where email = 'wrong@example.com')" \
      -c "update broker set email = 'right@example.com', email_confirmed_at = null where email = 'wrong@example.com'"

They log in with the new address and confirm it in "Minha conta". If they also forgot the password, run the first command with the new address.

## Update

    sudo -i
    cd /opt/lembra
    sh deploy/backup.sh
    docker tag lembra-prod-app lembra-prod-app:previous
    git pull --ff-only
    docker compose pull --ignore-buildable
    docker compose build --pull && docker compose up -d
    docker compose restart proxy     # otherwise changes in deploy/Caddyfile are ignored
    docker image prune -f

The site is down for about a minute at the end. Ubuntu installs its security fixes by itself, but some only work after a restart: run `reboot` once a month. The site comes back by itself. Do this update at least monthly too, even without new features, because it also brings security fixes for the database and the proxy.

### Go back to the previous version

    sudo -i
    cd /opt/lembra
    docker tag lembra-prod-app:previous lembra-prod-app
    docker compose up -d --no-build

If the update changed the database (it added a file to `backend/src/main/resources/db/migration`), also run `restore.sh replace` with the backup made just before the update: `ls -lt /var/backups/lembra` shows them, newest first. Whatever was saved after that backup is lost.

## Deleting accounts again after a restore

`restore.sh replace` also brings back the accounts deleted after that backup. Delete them again: their owners asked for it, and the privacy policy promises it. Do this before deleting the previous data, because the accounts to delete are the ones missing from it.

**Skip these commands, because they would list accounts that must stay, if:**

- the server was lost and this is a new one: its previous database was empty;
- you restored to recover accounts that had disappeared: they are missing from the previous data too;
- you restored more than once: the previous data then comes from another backup, not from the site as it was.

**Stop without deleting anything** if the list has more than the few accounts you expect. Replace `THAT-NAME` (the database shown at the end of the restore) and `ID`:

    sudo -i
    cd /opt/lembra
    accounts() { docker compose exec -T db psql -U postgres -qAt -d "$1" -c 'select id, email from broker'; }
    accounts THAT-NAME > /root/before.txt && accounts lembra | grep -vxFf /root/before.txt     # lists id|email; nothing = none to delete
    docker compose exec db psql -U postgres -d lembra -c 'delete from broker where id = ID'     # once for each; its contacts go too
    rm /root/before.txt

In the cases to skip, no list can be trusted. Only the accounts deleted since that backup come back, normally one day's worth: delete each one when its owner tells you.

## Changing the secrets

Run these, and the ones in the next section, after `sudo -i` and `cd /opt/lembra`.

- `INVITE_CODE`: edit `.env` and run `docker compose up -d`. Existing accounts are not affected.
- `DB_PASSWORD`: run `docker compose exec db psql -U postgres -c '\password lembra'`, type the new password, put the same one in `.env` and run `docker compose up -d`.

## When something goes wrong

| Symptom | What to do |
|---|---|
| The page does not open | `docker compose ps`, then `docker compose logs --tail 50 proxy`. The usual causes are the domain not pointing to the Elastic IP, or ports 80 and 443 closed in the security group. |
| "O Lembra está fora do ar" | `docker compose logs --tail 50 app` |
| "required variable ... is missing" | A line is empty in `.env` |
| Backup email | `journalctl -t lembra-backup --since '2 days ago'`, then `sh deploy/backup.sh` to see the error |
| Disk full | `df -h`, then `docker builder prune -f` |

**Never** run `docker compose down -v` on the server: `-v` deletes the database. Never use `docker compose -f compose.yaml` there either, because that is the setup for a home network, without HTTPS.

## Before the free trial ends

The trial of the `t4g.small` ends on **2027-12-31**. From then on the server costs about 20 dollars a month more, without asking. Before that, check whether AWS extended it (it has done so before) or move to something cheaper: the backup and `restore.sh replace` take the data to any server with Docker.

## Turning everything off

To stop paying: terminate the instance, **release the Elastic IP** (it is charged even when unused), empty and delete the bucket, and check **Billing** the following month.
