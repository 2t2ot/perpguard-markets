#!/bin/bash
cd /home/hatch/workspace/hackathons/solana-perpguard/pyth-keeper
LOG=evening-crank.log
echo "=== crank start $(date -u +%FT%TZ) ===" >> $LOG
sleep 240   # let daemon batch 1 finish
WARM=1796747461   # 2026-12-08 16:31:01 UTC = 18:31 EET
while [ $(date +%s) -lt $WARM ]; do
  echo "--- periodic prints $(date -u +%FT%TZ) ---" >> $LOG
  python3 perpguard_pyth_keeper.py daemon 60 3 >> $LOG 2>&1
  # sleep until next round or warm-up, whichever sooner
  NOW=$(date +%s); REM=$((WARM - NOW))
  if [ $REM -gt 420 ]; then sleep 360; elif [ $REM -gt 0 ]; then sleep $REM; fi
done
echo "=== warm-up daemon 20 8 $(date -u +%FT%TZ) ===" >> $LOG
python3 perpguard_pyth_keeper.py daemon 20 8 >> $LOG 2>&1
echo "=== resolve $(date -u +%FT%TZ) ===" >> $LOG
python3 perpguard_pyth_keeper.py resolve GGwecNLEJcBdM1zktwfPo9FzkXPdRgJNQ5TguMpFLEcE >> $LOG 2>&1
sleep 5
echo "=== claim $(date -u +%FT%TZ) ===" >> $LOG
python3 evening_claim.py >> $LOG 2>&1
echo "=== crank done $(date -u +%FT%TZ) ===" >> $LOG
