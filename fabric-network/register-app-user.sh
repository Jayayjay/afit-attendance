#!/bin/bash
# Creates the appUser identity in the local wallet so the backend can sign transactions.
# Run once after ./network.sh up, before starting the backend.
set -e

WALLET_DIR="${WALLET_DIR:-./wallet}"
MSP_DIR="crypto-config/peerOrganizations/studentsorg.afit.edu/users/User1@studentsorg.afit.edu/msp"
IDENTITY="appUser"

mkdir -p "$WALLET_DIR"

# Grab the first private key in the keystore
KEYFILE=$(ls "$MSP_DIR/keystore/" | head -1)
if [ -z "$KEYFILE" ]; then
  echo "ERROR: No private key found in $MSP_DIR/keystore/" >&2
  exit 1
fi

CERTFILE="$MSP_DIR/signcerts/User1@studentsorg.afit.edu-cert.pem"

cat > "$WALLET_DIR/${IDENTITY}.json" <<EOF
{
  "credentials": {
    "certificate": $(python3 -c "import json, sys; print(json.dumps(open('$CERTFILE').read()))"),
    "privateKey": $(python3 -c "import json, sys; print(json.dumps(open('$MSP_DIR/keystore/$KEYFILE').read()))")
  },
  "mspId": "StudentsOrgMSP",
  "type": "X.509",
  "version": 1
}
EOF

echo "Wallet identity '${IDENTITY}' written to ${WALLET_DIR}/${IDENTITY}.json"
