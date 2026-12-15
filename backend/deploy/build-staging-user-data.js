// Generate EC2 user data for a fresh Ubuntu 24.04 x86_64 staging host.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const installer = fs.readFileSync(path.join(__dirname, 'install-staging.sh'), 'utf8').replace(/\r\n/g, '\n');
if (installer.includes('\nCLOUDCHAT_INSTALLER\n')) throw new Error('Heredoc delimiter collision');
const preamble = `#!/usr/bin/env bash
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
[[ $(uname -m) == x86_64 ]] || { echo 'Expected x86_64' >&2; exit 1; }
[[ ! -e /opt/cloudchat-staging && ! -e /etc/systemd/system/cloudchat-staging.service ]] || { echo 'Expected a fresh host' >&2; exit 1; }
apt-get update
apt-get install -y ca-certificates curl git python3 xz-utils unzip
work=$(mktemp -d)
cd "$work"
node_version=24.23.0
archive="node-v\${node_version}-linux-x64.tar.xz"
base="https://nodejs.org/dist/v\${node_version}"
curl -fsSLO --retry 3 "$base/$archive"
echo "2fc22187ff0f84142061112bb34fa8e1f5161172f0735b8aa98ba45917fa2369  $archive" | sha256sum --check
tar -xJf "$archive" --strip-components=1 -C /usr/local
curl -fsSL --retry 3 https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip -o awscliv2.zip
unzip -q awscliv2.zip
./aws/install
export PATH="/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
cat > /usr/local/libexec-cloudchat-install.sh <<'CLOUDCHAT_INSTALLER'
`;
const output = preamble + installer + `\nCLOUDCHAT_INSTALLER
bash /usr/local/libexec-cloudchat-install.sh
`;
if (Buffer.byteLength(output) > 16384) throw new Error('EC2 user data exceeds 16 KiB');
const target = path.join(__dirname, 'staging-user-data.sh');
fs.writeFileSync(target, output);
process.stdout.write(`${target} (${Buffer.byteLength(output)} bytes)\n`);
