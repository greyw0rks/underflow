"use client";
import { useRef, useState, useEffect } from "react";
import { draftKey, seal, unseal } from "@/lib/draftVault";
import { nextEscrow } from "@/lib/deployments";
import { WalletNotice } from "@/lib/wallet";

export function useDraft<T>(
  account: string | undefined,
  kind: string,
  snapshot: () => T,
  restore: (v: T) => void,
) {
  const context =
    "underflow:97:" + nextEscrow + ":" + kind + ":" + account?.toLowerCase();
  const current = useRef<
    | {
        context: string;
        secret: Awaited<ReturnType<typeof draftKey>>;
        raw: string;
      }
    | undefined
  >(undefined);
  const pass = useRef<HTMLInputElement>(null);
  const [message, say] = useState(""),
    [busy, wait] = useState(false);
  useEffect(() => {
    current.current = undefined;
    say("");
    return () => {
      current.current = undefined;
    };
  }, [context]);
  function changed(raw: string | null) {
    if (localStorage.getItem(context) !== raw)
      throw Error("Draft changed in another tab. Restore the latest copy.");
  }
  async function checkpoint(value: T) {
    const state = current.current;
    if (!state || state.context !== context) return;
    try {
      const prior = state.raw,
        raw = await seal(context, state.secret, value);
      const write = () => {
        changed(prior);
        localStorage.setItem(context, raw);
        state.raw = raw;
      };
      if (navigator.locks) await navigator.locks.request(context, write);
      else write();
      say("Encrypted progress saved on this device.");
    } catch {
      say("Save failed. Check other tabs and keep your receipt.");
      throw new WalletNotice(
        "Draft changed or unavailable. Check wallet history before retrying.",
      );
    }
  }
  async function action(task: string, file?: File) {
    if (busy || !account) return;
    wait(true);
    const password = pass.current?.value || "";
    if (pass.current) pass.current.value = "";
    try {
      const prior = localStorage.getItem(context);
      if (task === "save") {
        const data = snapshot();
        if (
          prior &&
          !confirm(
            "Replace the saved draft? Back up any earlier receipts first.",
          )
        )
          return;
        const secret = await draftKey(password),
          raw = await seal(context, secret, data);
        changed(prior);
        localStorage.setItem(context, raw);
        current.current = { context, secret, raw };
        say(
          "Saved. Save edits again before leaving. Payment progress updates automatically.",
        );
      } else if (task === "restore") {
        if (file && file.size > 250000) throw Error("Backup too large.");
        const raw = file ? await file.text() : prior;
        if (!raw) throw Error("No saved draft for this wallet and workflow.");
        const result = await unseal(context, password, raw).catch(() => {
          throw Error(
            "Cannot unlock. Check passphrase, wallet, workflow and backup.",
          );
        });
        if (
          !confirm(
            "Replace the open plan" +
              (file ? " and saved copy" : "") +
              "? Check wallet history for later payments before signing.",
          )
        )
          return;
        changed(prior);
        restore(result.value);
        if (file) localStorage.setItem(context, raw);
        current.current = { context, secret: result.secret, raw };
        say(
          "Restored. Check all receipts and amounts before continuing. No payments sent.",
        );
      } else if (task === "backup" && prior) {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(
          new Blob([prior], { type: "application/octet-stream" }),
        );
        a.download = "underflow-" + kind + ".ufdraft";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 10000);
        say("Downloaded the last saved copy.");
      } else if (task === "delete" && prior) {
        if (
          confirm(
            "Delete the encrypted copy on this device? This cannot be undone. The current plan remains open.",
          )
        ) {
          localStorage.removeItem(context);
          current.current = undefined;
          say("Local copy deleted.");
        }
      } else throw Error("Save a draft first.");
    } catch (e) {
      say((e as Error).message || "Draft unavailable.");
    } finally {
      wait(false);
    }
  }
  const box = (
    <details className="uf-draft">
      <summary>Encrypted draft & recovery</summary>
      <p>
        One saved plan per wallet and workflow on this browser. Use a unique
        passphrase of 12+ characters. Lost passphrases cannot be recovered.
        Never enter a wallet password or seed phrase.
      </p>
      <fieldset disabled={busy}>
        <label>
          Draft passphrase
          <input ref={pass} type="password" autoComplete="new-password" />
        </label>
        <button
          type="button"
          className="btn"
          onClick={() => void action("save")}
        >
          Save encrypted draft
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => void action("restore")}
        >
          Restore draft
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => void action("backup")}
        >
          Download saved backup
        </button>
        <label>
          Import encrypted backup
          <input
            type="file"
            accept=".ufdraft"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void action("restore", f);
            }}
          />
        </label>
        <button
          type="button"
          className="btn"
          onClick={() => void action("delete")}
        >
          Delete saved copy
        </button>
      </fieldset>
    </details>
  );
  return {
    box: (
      <>
        {box}
        <p role="status">{busy ? "Updating draft…" : message}</p>
      </>
    ),
    busy,
    detach: () => {
      current.current = undefined;
      say(
        "Saved copies stay on this device. Save a new plan to enable checkpoints.",
      );
    },
    checkpoint,
  };
}
