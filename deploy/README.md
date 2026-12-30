# The app on AWS

One small server (EC2 `t4g.micro`) runs three containers: Caddy for
HTTPS, the app, and PostgreSQL. [`aws.yaml`](aws.yaml) describes the server,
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

## Good to know

- **New versions:** the server looks for a new image and a new `compose.yaml` every 5
  minutes. So a merge into `main` is online shortly after its tests have passed.
- **Backups:** AWS copies the disk every night and keeps 7 copies (EC2, Snapshots).
- **Look inside:** EC2, Instances, Connect, Session Manager opens a terminal. Then
  `cd /opt/mealculate`, `sudo docker compose logs` or `cat /var/log/mealculate.log`.
- **Get rid of it:** delete the stack, then the snapshots. Deleting the stack deletes
  the server with all accounts and pantries, so download your data first.
