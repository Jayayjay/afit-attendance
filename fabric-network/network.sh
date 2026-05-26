#!/bin/bash
set -e

FABRIC_BIN="${FABRIC_BIN:-./bin}"
CHANNEL_NAME="attendance-channel"
CC_NAME="attendance"
CC_VERSION="1.0"
CC_SEQUENCE="1"
CC_PATH="../chaincode/attendance"
DELAY=3
MAX_RETRY=5

export PATH="${FABRIC_BIN}:$PATH"
export FABRIC_CFG_PATH="$PWD"

# ─── helpers ────────────────────────────────────────────────────────────────

log()  { echo -e "\e[36m[AFIT]\e[0m $*"; }
die()  { echo -e "\e[31m[ERROR]\e[0m $*" >&2; exit 1; }

wait_for_container() {
  local svc=$1
  local n=0
  until docker ps --format '{{.Names}}' | grep -q "^${svc}$"; do
    n=$((n+1))
    [ $n -ge $MAX_RETRY ] && die "Container ${svc} did not start"
    sleep $DELAY
  done
}

setStudentsOrgGlobals() {
  export CORE_PEER_TLS_ENABLED=true
  export CORE_PEER_LOCALMSPID=StudentsOrgMSP
  export CORE_PEER_TLS_ROOTCERT_FILE=$PWD/crypto-config/peerOrganizations/studentsorg.afit.edu/peers/peer0.studentsorg.afit.edu/tls/ca.crt
  export CORE_PEER_MSPCONFIGPATH=$PWD/crypto-config/peerOrganizations/studentsorg.afit.edu/users/Admin@studentsorg.afit.edu/msp
  export CORE_PEER_ADDRESS=localhost:7051
}

setAdminOrgGlobals() {
  export CORE_PEER_TLS_ENABLED=true
  export CORE_PEER_LOCALMSPID=AdminOrgMSP
  export CORE_PEER_TLS_ROOTCERT_FILE=$PWD/crypto-config/peerOrganizations/adminorg.afit.edu/peers/peer0.adminorg.afit.edu/tls/ca.crt
  export CORE_PEER_MSPCONFIGPATH=$PWD/crypto-config/peerOrganizations/adminorg.afit.edu/users/Admin@adminorg.afit.edu/msp
  export CORE_PEER_ADDRESS=localhost:9051
}

ORDERER_CA=$PWD/crypto-config/ordererOrganizations/afit.edu/orderers/orderer.afit.edu/msp/tlscacerts/tlsca.afit.edu-cert.pem
ORDERER_TLS_DIR=$PWD/crypto-config/ordererOrganizations/afit.edu/orderers/orderer.afit.edu/tls
ORDERER_ADDR=localhost:7050
ORDERER_ADMIN_ADDR=localhost:7053
ORDERER_HOSTNAME=orderer.afit.edu

# ─── commands ───────────────────────────────────────────────────────────────

generateCrypto() {
  log "Generating crypto material..."
  [ -d crypto-config ] && rm -rf crypto-config
  cryptogen generate --config=./crypto-config.yaml || die "cryptogen failed"
  log "Crypto material generated."
}

generateArtifacts() {
  log "Generating channel genesis block..."
  mkdir -p channel-artifacts

  configtxgen -profile AfitChannel \
    -outputBlock ./channel-artifacts/${CHANNEL_NAME}.block \
    -channelID $CHANNEL_NAME || die "channel genesis block failed"

  log "Channel artifacts generated."
}

startNetwork() {
  log "Starting Docker containers..."
  docker compose -f docker-compose.yaml up -d
  wait_for_container orderer.afit.edu
  wait_for_container peer0.studentsorg.afit.edu
  wait_for_container peer0.adminorg.afit.edu
  sleep 8
  log "Containers running."
}

createChannel() {
  log "Joining orderer to channel ${CHANNEL_NAME}..."
  local n=0
  until osnadmin channel join \
    --channelID $CHANNEL_NAME \
    --config-block ./channel-artifacts/${CHANNEL_NAME}.block \
    -o $ORDERER_ADMIN_ADDR \
    --ca-file $ORDERER_CA \
    --client-cert $ORDERER_TLS_DIR/server.crt \
    --client-key $ORDERER_TLS_DIR/server.key; do
    n=$((n+1))
    [ $n -ge 10 ] && die "osnadmin channel join failed"
    log "osnadmin retry $n/10..."
    sleep 3
  done

  sleep $DELAY

  log "Joining StudentsOrg peer..."
  setStudentsOrgGlobals
  peer channel join -b ./channel-artifacts/${CHANNEL_NAME}.block || die "join (StudentsOrg) failed"

  log "Joining AdminOrg peer..."
  setAdminOrgGlobals
  peer channel join -b ./channel-artifacts/${CHANNEL_NAME}.block || die "join (AdminOrg) failed"

  log "Channel ${CHANNEL_NAME} ready."
}

packageChaincode() {
  log "Packaging chaincode..."
  cd $CC_PATH && go mod tidy && cd - > /dev/null
  peer lifecycle chaincode package ${CC_NAME}.tar.gz \
    --path $CC_PATH \
    --lang golang \
    --label ${CC_NAME}_${CC_VERSION} || die "package failed"
  log "Chaincode packaged: ${CC_NAME}.tar.gz"
}

installChaincode() {
  log "Installing chaincode on StudentsOrg peer..."
  setStudentsOrgGlobals
  peer lifecycle chaincode install ${CC_NAME}.tar.gz || die "install (StudentsOrg) failed"

  log "Installing chaincode on AdminOrg peer..."
  setAdminOrgGlobals
  peer lifecycle chaincode install ${CC_NAME}.tar.gz || die "install (AdminOrg) failed"
}

approveChaincode() {
  log "Querying installed chaincode package ID..."
  setStudentsOrgGlobals
  PACKAGE_ID=$(peer lifecycle chaincode queryinstalled 2>&1 \
    | grep "Package ID:" \
    | sed 's/Package ID: //;s/, Label:.*//')
  [ -z "$PACKAGE_ID" ] && die "Could not determine package ID"
  log "Package ID: $PACKAGE_ID"

  log "Approving for StudentsOrg..."
  setStudentsOrgGlobals
  peer lifecycle chaincode approveformyorg \
    -o $ORDERER_ADDR --ordererTLSHostnameOverride $ORDERER_HOSTNAME --tls --cafile $ORDERER_CA \
    --channelID $CHANNEL_NAME \
    --name $CC_NAME \
    --version $CC_VERSION \
    --package-id $PACKAGE_ID \
    --sequence $CC_SEQUENCE || die "approve (StudentsOrg) failed"

  log "Approving for AdminOrg..."
  setAdminOrgGlobals
  peer lifecycle chaincode approveformyorg \
    -o $ORDERER_ADDR --ordererTLSHostnameOverride $ORDERER_HOSTNAME --tls --cafile $ORDERER_CA \
    --channelID $CHANNEL_NAME \
    --name $CC_NAME \
    --version $CC_VERSION \
    --package-id $PACKAGE_ID \
    --sequence $CC_SEQUENCE || die "approve (AdminOrg) failed"
}

commitChaincode() {
  log "Committing chaincode to channel..."
  setStudentsOrgGlobals

  STUDENTS_PEER_TLS=$PWD/crypto-config/peerOrganizations/studentsorg.afit.edu/peers/peer0.studentsorg.afit.edu/tls/ca.crt
  ADMIN_PEER_TLS=$PWD/crypto-config/peerOrganizations/adminorg.afit.edu/peers/peer0.adminorg.afit.edu/tls/ca.crt

  peer lifecycle chaincode commit \
    -o $ORDERER_ADDR --ordererTLSHostnameOverride $ORDERER_HOSTNAME --tls --cafile $ORDERER_CA \
    --channelID $CHANNEL_NAME \
    --name $CC_NAME \
    --version $CC_VERSION \
    --sequence $CC_SEQUENCE \
    --peerAddresses localhost:7051 --tlsRootCertFiles $STUDENTS_PEER_TLS \
    --peerAddresses localhost:9051 --tlsRootCertFiles $ADMIN_PEER_TLS || die "commit failed"

  log "Chaincode committed."
}

smokeTest() {
  log "Running smoke test — invoking OpenSession..."
  setStudentsOrgGlobals
  STUDENTS_PEER_TLS=$PWD/crypto-config/peerOrganizations/studentsorg.afit.edu/peers/peer0.studentsorg.afit.edu/tls/ca.crt
  ADMIN_PEER_TLS=$PWD/crypto-config/peerOrganizations/adminorg.afit.edu/peers/peer0.adminorg.afit.edu/tls/ca.crt

  peer chaincode invoke \
    -o $ORDERER_ADDR --ordererTLSHostnameOverride $ORDERER_HOSTNAME --tls --cafile $ORDERER_CA \
    -C $CHANNEL_NAME -n $CC_NAME \
    --peerAddresses localhost:7051 --tlsRootCertFiles $STUDENTS_PEER_TLS \
    --peerAddresses localhost:9051 --tlsRootCertFiles $ADMIN_PEER_TLS \
    -c '{"function":"OpenSession","Args":["SESSION_SMOKE","CSC101","LEC001","9.0579","7.4951","100"]}' \
    --waitForEvent || die "smoke test failed"

  sleep 2
  log "Querying session..."
  peer chaincode query \
    -C $CHANNEL_NAME -n $CC_NAME \
    -c '{"function":"GetSessionAttendance","Args":["SESSION_SMOKE"]}' \
    && log "Smoke test passed."
}

stopNetwork() {
  log "Stopping network..."
  docker compose -f docker-compose.yaml down --volumes --remove-orphans
  rm -rf crypto-config channel-artifacts *.tar.gz
  log "Network stopped and cleaned."
}

# ─── entrypoint ─────────────────────────────────────────────────────────────

case "$1" in
  up)
    generateCrypto
    generateArtifacts
    startNetwork
    createChannel
    packageChaincode
    installChaincode
    approveChaincode
    commitChaincode
    log "Network is UP. Channel: ${CHANNEL_NAME}  Chaincode: ${CC_NAME}"
    ;;
  down)
    stopNetwork
    ;;
  smoke)
    smokeTest
    ;;
  restart)
    stopNetwork
    $0 up
    ;;
  *)
    echo "Usage: $0 {up|down|smoke|restart}"
    exit 1
    ;;
esac
