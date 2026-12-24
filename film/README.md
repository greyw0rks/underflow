# UNDERFLOW Compact

A 75-second Cinetic Studio product walkthrough. The master is UNDERFLOW-Compact.mp4 at the project root. The picture uses native 1280 × 720 interface captures, a 60 fps animation timeline and Rec.709 H.264. The original stereo score is synthesized at 48 kHz.

## Rebuild

From the Underflow root on Linux x64 with Node 22, run

```sh
npm install --prefix .local --no-audit --no-fund --ignore-scripts @napi-rs/canvas@1.2.1 @ffmpeg-installer/linux-x64@4.1.0
node film/score.cjs
NODE_PATH="$PWD/.local/node_modules" node film/direct.cjs --proof
NODE_PATH="$PWD/.local/node_modules" node film/direct.cjs
```

The proof covers seconds 52–57. The full command replaces the MP4. Edit the cuts and cues arrays in direct.cjs to change pacing. score.cjs generates all music and interaction effects at 96 BPM. No external recording or extracted soundtrack is needed. Render on a system with Liberation Sans installed.

## Picture sources and edit

The twelve k*.png files came from the running /demo/compact page, with the development controls and footer hidden. Public view k0 shows BSC testnet stream 3, verified against the Goldsky feed. [Receipt, block 149953144, transfer log 14](https://testnet.bscscan.com/tx/0xae204243a18fe7a77caada728ce91f2da42b9dc1f747f1920da153febfaff3e8). The receipt does not reveal a plaintext value.

The remaining captures use the local example. They follow Employee, Reveal earnings, Withdraw 250, Open Insights, Auditor, Finance, Grant 042, Auditor, Finance, Revoke 042, Auditor. These roles do not sign or transact. Neither payment number is a claim about the public receipt.

The supplied concept film informed the order and palette. The new opening masks seven figures, then hands the dots into the public transfer. A long static grant sequence in the first cut was replaced by two isolated ledger rows. The edit reconstructs counter timing and the expiry display and animates row enlargements, captions and pointer accents. The ending holds the app wordmark. The public evidence and simulated permissions remain separately labeled.

