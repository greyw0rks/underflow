"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import {
  formatUnits,
  getAddress,
  parseUnits,
  parseAbi,
  parseEventLogs,
  zeroAddress,
  type Hex,
} from "viem";
import { UnderflowLogo } from "@/components/brand/UnderflowLogo";
import LiveNav from "@/components/app/LiveNav";
import { DataMode } from "@/components/app/DataMode";
import { session, confidential, WalletNotice, notice } from "@/lib/wallet";
import {
  vaultAddress as address,
  vaultAbi as abi,
  milestoneDigest,
} from "../../../../sdk/vault";
import { api } from "../../../../sdk/index";
import "../live.css";
import "../team/team.css";

const token = "0xbD875FBC6048461f703691793049Da082CeF9e78";
const assetAbi = parseAbi([
  "function setOperator(address,uint48)",
  "function isOperator(address,address) view returns(bool)",
]);
const explorer = "https://testnet.bscscan.com/";
const service = api;
type Award = Awaited<ReturnType<ReturnType<typeof service>["milestone"]>>;
export default function Milestones() {
  useEffect(() => {
    const id = new URLSearchParams(location.search).get("id");
    if (id && /^[1-9]\d{0,75}$/.test(id)) choose(id);
  }, []);
  const [terms, describe] = useState(""),
    [recipient, to] = useState(""),
    [list, signers] = useState(""),
    [count, threshold] = useState("2"),
    [amount, sum] = useState(""),
    [deadline, until] = useState("");
  const [id, choose] = useState(""),
    [row, set] = useState<Award>(),
    [message, say] = useState(""),
    [hash, receipt] = useState<Hex>(),
    [busy, wait] = useState(false),
    [privateData, reveal] = useState("");
  useEffect(() => {
    if (!privateData) return;
    const clear = () => reveal("");
    const timer = setTimeout(clear, 30000);
    document.addEventListener("visibilitychange", clear);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", clear);
    };
  }, [privateData]);
  const digest = terms.trim() ? milestoneDigest(terms) : undefined;
  async function run(action: string) {
    wait(true);
    reveal("");
    say("Checking BSC testnet…");
    try {
      if (action === "lookup") {
        set(undefined);
        set(await api(location.origin).milestone(id));
        say("");
        return;
      }
      const { wallet, client, account } = await session();
      const base = { address, abi };
      const check = async () => {
        if (
          document.hidden ||
          (await client.getChainId()) !== 97 ||
          (await wallet.getAddresses())[0] !== account
        )
          throw new WalletNotice("Wallet or view changed.");
      };
      if (
        (await client.readContract({ ...base, functionName: "asset" })) !==
        token
      )
        throw new WalletNotice("Token mismatch.");
      const block = await client.getBlock();
      let tx: Hex;
      if (action === "authorize" || action === "revoke") {
        const yes = action === "authorize";
        if (
          !confirm(
            yes
              ? "Grant the separate milestone vault unlimited token operator access for ten minutes?"
              : "Revoke milestone vault access?",
          )
        )
          return;
        await check();
        tx = await wallet.writeContract({
          address: token,
          abi: assetAbi,
          functionName: "setOperator",
          args: [address, yes ? Number(block.timestamp) + 600 : 0],
          account,
        });
      } else if (action === "fund") {
        if (
          !digest ||
          !/^\d{1,14}(\.\d{1,6})?$/.test(amount) ||
          parseUnits(amount, 6) <= 0n ||
          parseUnits(amount, 6) >= 2n ** 64n
        )
          throw new WalletNotice("Check terms and amount.");
        const payee = getAddress(recipient.trim()),
          reviewers = list.split(",").map((s) => getAddress(s.trim()));
        const ends = Date.parse(deadline) / 1000;
        const parties = [
          account,
          payee,
          ...reviewers,
          address,
          token,
          zeroAddress,
        ];
        if (
          new Set(parties).size !== parties.length ||
          reviewers.length > 8 ||
          !Number.isInteger(+count) ||
          +count < 2 ||
          +count > reviewers.length ||
          !Number.isSafeInteger(ends) ||
          ends <= Number(block.timestamp) ||
          ends > Number(block.timestamp) + 315360000
        )
          throw new WalletNotice(
            "Check distinct wallets, quorum and future deadline.",
          );
        if (
          !(await client.readContract({
            address: token,
            abi: assetAbi,
            functionName: "isOperator",
            args: [account, address],
          }))
        )
          throw new WalletNotice("Authorize the milestone vault first.");
        if (
          !confirm(
            "Lock " +
              amount +
              " cUSDCMock for " +
              payee +
              " with " +
              count +
              " votes from " +
              reviewers.join(", ") +
              " before " +
              new Date(ends * 1000).toISOString() +
              "? Final approval cannot be undone. Check funded amount separately.",
          )
        )
          return;
        const fhe = await confidential({ client, wallet, account });
        const proof = await fhe.encryptValue({
          contractAddress: address,
          userAddress: account,
          value: { type: "uint64", value: parseUnits(amount, 6) },
        });
        await check();
        tx = await wallet.writeContract({
          ...base,
          account,
          functionName: "fund",
          args: [
            payee,
            digest,
            BigInt(ends),
            reviewers,
            +count,
            proof.encryptedValue,
            proof.inputProof,
          ],
        });
      } else {
        if (!row || row.id !== id || getAddress(row.vault) !== address)
          throw new WalletNotice("Look up the award first.");
        const current = await client.readContract({
          ...base,
          functionName: "awards",
          args: [BigInt(id)],
        });
        if (
          current[5] !== row.terms ||
          current[0] !== getAddress(row.sponsor) ||
          current[1] !== getAddress(row.recipient)
        )
          throw new WalletNotice("Award changed. Refresh.");
        if (action === "reveal") {
          if (current[0] !== account && current[1] !== account)
            throw new WalletNotice(
              "Only the sponsor or recipient can reveal totals.",
            );
          const fhe = await confidential({ client, wallet, account });
          const transportKeyPair = await fhe.generateTransportKeyPair();
          const signedPermit = await fhe.signDecryptionPermit({
            contractAddresses: [address],
            signer: wallet,
            signerAddress: account,
            transportKeyPair,
            startTimestamp: Number(block.timestamp) - 30,
            durationSeconds: 86400,
          });
          const values = [];
          for (const encryptedValue of [current[6], current[7]]) {
            const result = await fhe.decryptValue({
              encryptedValue,
              contractAddress: address,
              transportKeyPair,
              signedPermit,
            });
            values.push(formatUnits(BigInt(result.value), 6));
          }
          await check();
          reveal(
            "Funded " +
              values[0] +
              " · Paid or refunded " +
              values[1] +
              " cUSDCMock",
          );
          say("");
          return;
        }
        if (action === "claim") {
          if (
            !confirm(
              "Claim the remaining award or expired refund for the eligible wallet?",
            )
          )
            return;
          await check();
          tx = await wallet.writeContract({
            ...base,
            account,
            functionName: "claim",
            args: [BigInt(id)],
          });
        } else {
          const yes = action === "approve";
          if (yes && digest !== row.terms)
            throw new WalletNotice(
              "Enter the exact agreed terms before voting.",
            );
          if (
            !confirm(
              (yes
                ? "Approve milestone "
                : "Remove your approval for milestone ") +
                id +
                "? Reaching quorum permanently locks the recipient.",
            )
          )
            return;
          await check();
          tx = await wallet.writeContract({
            ...base,
            account,
            functionName: "vote",
            args: [BigInt(id), row.terms, yes],
          });
        }
      }
      receipt(tx);
      say("Waiting for confirmation…");
      const mined = await client.waitForTransactionReceipt({
        hash: tx,
        timeout: 90000,
      });
      if (mined.status !== "success")
        throw new WalletNotice("Transaction reverted.");
      const opened = parseEventLogs({
        abi,
        eventName: "Funded",
        logs: mined.logs,
      }).find((l) => getAddress(l.address) === address);
      if (opened) {
        choose(String(opened.args.id));
        sum("");
        set(undefined);
        say(
          "Award #" +
            opened.args.id +
            " created. Look it up to verify funding and revoke the operator.",
        );
      } else {
        set(undefined);
        say("Confirmed. Refresh the award to verify its current state.");
      }
    } catch (e) {
      say(notice(e));
    } finally {
      wait(false);
      say((m) => (m === "Checking BSC testnet…" ? "" : m));
    }
  }
  const button = (action: string, title: string) => (
    <button type="button" onClick={() => void run(action)}>
      {title}
    </button>
  );
  return (
    <div className="lv">
      <header className="lv-top">
        <Link href="/">
          <UnderflowLogo variant="dark" size="sm" />
        </Link>
        <LiveNav />
      </header>
      <main className="tm">
        <DataMode />
        <div className="lv-heading">
          <h1>
            Milestone vault<span>.</span>
          </h1>
        </div>
        <fieldset disabled={busy} className="tm-card govern">
          <p>
            <Link href="/app/streams/new?preset=grants">Linear grants</Link> ·{" "}
            <Link href="/app/team">Manage team grants</Link>
          </p>
          <h2>Independent onchain approvals</h2>
          <p>
            Experimental · chain 97 ·{" "}
            <a href={explorer + "address/" + address}>Separate escrow ↗</a>. Use
            test wallets only. Team permissions and spending limits do not
            apply. Each milestone is a separate deposit.
          </p>
          <label>
            Agreed terms · exact text
            <textarea
              rows={2}
              value={terms}
              onChange={(e) => describe(e.target.value)}
              maxLength={2000}
            />
          </label>
          <p>
            Share the exact text privately with reviewers. Only its digest is
            submitted. Include a unique random reference to reduce guessing.
            Wallets, deadlines and votes are public.
          </p>
          {digest && <p>{digest}</p>}
          <details>
            <summary>Fund a milestone</summary>
            <p>
              Choose 2–8 independent reviewer addresses, distinct from both
              parties. Quorum is final. Without quorum by the deadline, only the
              sponsor can reclaim the deposit. A lost wallet can prevent
              settlement.
            </p>
            <label>
              Recipient
              <input value={recipient} onChange={(e) => to(e.target.value)} />
            </label>
            <label>
              Amount · cUSDCMock
              <input
                type="password"
                autoComplete="off"
                value={amount}
                onChange={(e) => sum(e.target.value)}
              />
            </label>
            <label>
              Reviewer addresses · comma separated
              <textarea
                value={list}
                onChange={(e) => signers(e.target.value)}
              />
            </label>
            <label>
              Required votes
              <input
                type="number"
                min="2"
                max="8"
                value={count}
                onChange={(e) => threshold(e.target.value)}
              />
            </label>
            <label>
              Deadline · local time
              <input
                type="datetime-local"
                value={deadline}
                onChange={(e) => until(e.target.value)}
              />
            </label>
            {button("authorize", "Authorize for 10 minutes")}
            {button("fund", "Fund milestone")}
          </details>
          {button("revoke", "Revoke vault operator")}
          <h3>Review or settle</h3>
          <label>
            Award ID
            <input
              value={id}
              onChange={(e) => {
                choose(e.target.value);
                set(undefined);
                reveal("");
              }}
            />
          </label>
          {button("lookup", "Look up award")}
          {row && (
            <>
              <p>
                {row.state} · {row.approvals}/{row.quorum} votes ·{" "}
                {new Date(row.deadline * 1000).toLocaleString()}
              </p>
              <p>
                Sponsor {row.sponsor} · Recipient {row.recipient}
              </p>
              <p>
                {row.terms === digest
                  ? "Terms match."
                  : "Enter the matching terms to approve."}
              </p>
              {row.state === "pending" ? (
                <>
                  {row.terms === digest &&
                    button("approve", "Approve milestone")}
                  {button("retract", "Retract my vote")}
                </>
              ) : (
                button(
                  "claim",
                  row.state === "approved" ? "Claim award" : "Claim refund",
                )
              )}
              {button("reveal", "Reveal totals")}
              <p>{privateData}</p>
            </>
          )}
          <p role="status">{message}</p>
          {hash && <a href={explorer + "tx/" + hash}>View transaction ↗</a>}
        </fieldset>
      </main>
    </div>
  );
}
