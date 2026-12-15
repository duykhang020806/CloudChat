#!/usr/bin/env bash
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
[[ $(uname -m) == x86_64 ]] || { echo 'Expected x86_64' >&2; exit 1; }
[[ ! -e /opt/cloudchat-staging && ! -e /etc/systemd/system/cloudchat-staging.service ]] || { echo 'Expected a fresh host' >&2; exit 1; }
apt-get update
apt-get install -y ca-certificates curl git python3 xz-utils unzip
work=$(mktemp -d)
cd "$work"
node_version=24.23.0
archive="node-v${node_version}-linux-x64.tar.xz"
base="https://nodejs.org/dist/v${node_version}"
curl -fsSLO --retry 3 "$base/$archive"
echo "2fc22187ff0f84142061112bb34fa8e1f5161172f0735b8aa98ba45917fa2369  $archive" | sha256sum --check
tar -xJf "$archive" --strip-components=1 -C /usr/local
curl -fsSL --retry 3 https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip -o awscliv2.zip
unzip -q awscliv2.zip
./aws/install
export PATH="/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
cat > /usr/local/libexec-cloudchat-install.sh <<'CLOUDCHAT_INSTALLER'
#!/usr/bin/env bash
set -euo pipefail

app_dir=/opt/cloudchat-staging
unit=/etc/systemd/system/cloudchat-staging.service
launcher=/usr/local/libexec/cloudchat-staging-start.py
if [[ -e "$unit" || -e "$launcher" ]]; then
  echo 'Staging service already exists; inspect it before installing.' >&2
  exit 1
fi

command -v git >/dev/null
command -v npm >/dev/null
command -v node >/dev/null
command -v aws >/dev/null
command -v curl >/dev/null
command -v python3 >/dev/null

if ! id cloudchat >/dev/null 2>&1; then
  useradd --system --no-create-home --shell /usr/sbin/nologin cloudchat
fi
install -d -m 0755 /usr/local/libexec /etc/cloudchat-staging
if [[ -d "$app_dir/repo/.git" ]]; then
  actual=$(runuser -u cloudchat -- git -C "$app_dir/repo" rev-parse HEAD)
  [[ "$actual" == 151f1447cd1aae0841584e3b1cfb8b595c73d22d ]] || { echo 'Unexpected staging revision' >&2; exit 1; }
else
  [[ ! -e "$app_dir" ]] || { echo 'Unexpected staging directory' >&2; exit 1; }
  install -d -o cloudchat -g cloudchat -m 0755 "$app_dir"
  runuser -u cloudchat -- git init "$app_dir/repo"
  runuser -u cloudchat -- git -C "$app_dir/repo" remote add origin https://github.com/duykhang020806/CloudChat.git
  runuser -u cloudchat -- git -C "$app_dir/repo" fetch --depth 1 origin 151f1447cd1aae0841584e3b1cfb8b595c73d22d
  runuser -u cloudchat -- git -C "$app_dir/repo" checkout --detach FETCH_HEAD
fi
install -d -o cloudchat -g cloudchat -m 0700 /var/cache/cloudchat-staging
runuser -u cloudchat -- env HOME=/var/cache/cloudchat-staging npm_config_cache=/var/cache/cloudchat-staging/npm sh -c 'cd /opt/cloudchat-staging/repo/backend && npm ci --omit=dev --no-audit --no-fund'
curl -fsS --retry 3 https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem -o /etc/cloudchat-staging/rds-ca.pem
chmod 0644 /etc/cloudchat-staging/rds-ca.pem

cat > "$launcher" <<'PY'
import json
import os
import subprocess
from urllib.parse import quote

def secret(name):
    result = subprocess.check_output([
        '/usr/local/bin/aws', 'secretsmanager', 'get-secret-value',
        '--region', 'us-east-1', '--secret-id', name,
        '--query', 'SecretString', '--output', 'text'
    ], text=True)
    return json.loads(result)

db = secret('cloudchat/app/database')
config = secret('cloudchat/app/config')
env = os.environ.copy()
for key in ('CORS_ORIGIN', 'GOOGLE_CLIENT_ID', 'JWT_SECRET', 'PUBLIC_BASE_URL', 'S3_UPLOAD_BUCKET'):
    env[key] = config[key]
env.update({
    'NODE_ENV': 'production', 'PORT': os.environ.get('PORT', '5000'), 'AWS_REGION': 'us-east-1',
    'DB_POOL_MAX': '5', 'PG_CA_CERT_PATH': '/etc/cloudchat-staging/rds-ca.pem',
    'DATABASE_URL': 'postgres://{}:{}@{}:{}/{}'.format(
        quote(db['username'], safe=''), quote(db['password'], safe=''),
        db['host'], db['port'], quote(db['dbname'], safe='')),
})
os.execve('/usr/local/bin/node', ['node', 'src/server.js'], env)
PY
chmod 0644 "$launcher"

cat > "$unit" <<'UNIT'
[Unit]
Description=CloudChat staging backend
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=cloudchat
Group=cloudchat
WorkingDirectory=/opt/cloudchat-staging/repo/backend
ExecStart=/usr/bin/python3 /usr/local/libexec/cloudchat-staging-start.py
Restart=on-failure
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable --now cloudchat-staging.service
echo 'CloudChat staging service installed. Check /live and /ready.'

CLOUDCHAT_INSTALLER
bash /usr/local/libexec-cloudchat-install.sh
