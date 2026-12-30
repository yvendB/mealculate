# The app on AWS

One small server (EC2 `t4g.micro`) runs four containers: Caddy for
HTTPS, the app, PostgreSQL, and one that keeps the foods for the search up to date. [`aws.yaml`](aws.yaml) describes the server,
[`compose.yaml`](compose.yaml) what runs on it.

It uses about $12 a month before tax. On the AWS **Free Plan** that comes out of the
sign-up credit of $100 and nothing is charged. The account closes after 6 months.

## Set it up

1. **Image:** every merge into `main` publishes it. Once, after the first merge, make
   it public: the package `mealculate` on GitHub, Package settings, Change visibility.
2. **Name:** get a free one at <https://www.duckdns.org>.
3. **AWS account:** choose the Free Plan. Turn on MFA for it. AWS picks the region,
   for Germany Stockholm (`eu-north-1`). It is under Project, Additional Info on
   <https://settings.aws.com>.
4. **Server:** in the AWS console, check that this region is chosen. Open
   CloudFormation, Create stack, upload `aws.yaml`. Stack name `mealculate`, enter the
   name from step 2 and an invite code you make up.
5. **Connect them:** when the stack is done, copy `IpAddress` from its Outputs to
   Duck DNS. The page works about 10 minutes later.

## Emails

With emails a new account needs a code from its inbox, and a forgotten password can be
replaced. Without the lines below the app works too, but has neither.

Any provider with SMTP works. For a few hundred emails a day a Gmail account of its own
is enough: turn on 2-Step Verification, then create an app password at
<https://myaccount.google.com/apppasswords>. In the terminal of the server (see "Look
inside" below), `sudo nano /opt/mealculate/.env` and add:

```
SMTP_HOST=smtp.gmail.com
SMTP_USER=the-address@gmail.com
SMTP_PASSWORD=the app password without spaces
```

The server picks them up within 5 minutes. `SMTP_PORT` is 465 unless you set it, and
`MAIL_FROM` is only needed if the user name is not the address to send from. If no
email arrives, `sudo docker compose logs app` says why.

## Sign in with Google

Without the lines below the app works too, but has no Google button.

1. Open <https://console.cloud.google.com/auth/overview>, best with the Gmail account of
   the app, and create a project. It is free and needs no credit card.
2. Click Get started: the name of the app, a support email, Audience **External**, a
   contact email.
3. Clients, Create client: type **Web application**. Under Authorized redirect URIs add
   `https://DOMAIN/api/google/callback` with your own domain, exactly like this. Copy
   the client ID and the client secret.
4. Audience, **Publish app**. The app only asks for the email, so Google does not have
   to review it. The name and the logo only show up at Google after a brand
   verification. That needs the privacy policy from below, a start page that describes the
   app, and proof in the Search Console that the domain is yours. Until then Google shows
   the domain.
5. Add both values to `/opt/mealculate/.env`, like the ones for emails:

```
GOOGLE_CLIENT_ID=...apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=...
```

The button is there within 5 minutes.

## Legal notice and privacy policy

A German app that others can use needs both. They are at `/imprint` and `/privacy` once
the server knows who runs it. Add this to `/opt/mealculate/.env` as above, and never to
this repository, because its history is public forever:

```
OPERATOR_NAME=First Last
OPERATOR_ADDRESS=Street 1, 12345 City, GERMANY
OPERATOR_PHONE=(+49) 123456789
```

The phone number is optional. The email on both pages is the one from "Emails", so set
that up first. From then on everyone is asked once for consent to storing data about
body, food and sport. The texts are in [`api/legal/`](../api/legal). They describe this
server, so change them together with what the app stores or who gets data.

## Good to know

- **Open it to everyone:** delete the `INVITE_CODE` line in `compose.yaml` and merge.
  Turn on emails first, or accounts can be created with made-up addresses. The limits
  in [`api/login_limit.py`](../api/login_limit.py) fit Gmail, which stops at about 500
  emails a day.
- **New versions:** the server looks for a new image and a new `compose.yaml` every 5
  minutes. So a merge into `main` is online shortly after its tests have passed.
- **Foods for the search:** GitHub makes a new list every Wednesday (Actions, Foods), and
  the server loads it within a day. GitHub switches the schedule off after 60 days without
  a commit, and sends an email first. `sudo docker compose logs foods` shows what was loaded.
- **Backups:** AWS copies the disk every night and keeps 7 copies (EC2, Snapshots).
- **Look inside:** EC2, Instances, Connect, Session Manager opens a terminal. Then
  `cd /opt/mealculate`, `sudo docker compose logs` or `cat /var/log/mealculate.log`.
- **Get rid of it:** delete the stack, then the snapshots. Deleting the stack deletes
  the server with all accounts and pantries, so download your data first.
