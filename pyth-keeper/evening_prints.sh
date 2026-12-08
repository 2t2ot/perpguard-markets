#!/bin/bash
cd /home/hatch/workspace/hackathons/solana-perpguard/pyth-keeper
END=1796756100   # 2026-12-08 18:55 UTC = 20:55 EET
while [ $(date +%s) -lt $END ]; do
  echo "--- post-resolution prints $(date -u +%FT%TZ) ---" >> evening-crank.log
  python3 perpguard_pyth_keeper.py daemon 120 4 >> evening-crank.log 2>&1
  sleep 480
done
echo "=== prints loop done $(date -u +%FT%TZ) ===" >> evening-crank.log
