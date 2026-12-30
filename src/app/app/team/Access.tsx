"use client";
import { useEffect, useState } from "react";
import { notice } from "@/lib/wallet";
import type { Draft } from "@/lib/teamPlan";
type Data = {
  domain?: {
    domain: string;
    expires: string;
    proof: string;
    verified?: string;
  };
  keys: {
    id: string;
    label: string;
    expires: string;
    scope: string;
    last_used?: string;
  }[];
  inbox: { id: string; label: string; draft: Draft; expires: string }[];
};
const stamp = (time: string) => new Date(time).toLocaleString();
export function Access({
  call,
  refresh,
}: {
  call: <T>(action: string, fields?: Record<string, unknown>) => Promise<T>;
  refresh: () => Promise<void>;
}) {
  const [data, set] = useState<Data>(),
    [secret, show] = useState(""),
    [busy, wait] = useState(false),
    [message, say] = useState("");
  useEffect(() => {
    const clear = () => {
      if (document.hidden) {
        show("");
        set(undefined);
      }
    };
    const t = setTimeout(() => show(""), 60000);
    document.addEventListener("visibilitychange", clear);
    return () => {
      clearTimeout(t);
      document.removeEventListener("visibilitychange", clear);
    };
  }, [secret]);
  async function run(action = "access", fields: Record<string, unknown> = {}) {
    wait(true);
    say("");
    show("");
    try {
      if (action !== "access") {
        const response = await call<{ secret?: string }>(action, fields);
        if (response.secret && !document.hidden) show(response.secret);
        if (action.endsWith("Domain")) await refresh();
        say(
          action === "importDraft"
            ? "Sent to Approvals for independent review."
            : action === "issueKey"
              ? "Key issued. Save it before leaving this page."
              : "Updated.",
        );
      }
      const next = await call<Data>("access");
      if (!document.hidden) set(next);
    } catch (e) {
      say(notice(e));
    } finally {
      wait(false);
    }
  }
  return (
    <fieldset disabled={busy} className="govern">
      <h2>Organization access</h2>
      <p>
        Only the owner can verify a domain, manage developer keys and submit
        integration drafts. Transferring ownership clears verification and
        revokes the keys.
      </p>
      <button onClick={() => void run()}>
        {data ? "Refresh access" : "Load organization access"}
      </button>
      {data && (
        <>
          <h3>Domain verification</h3>
          <p>
            A DNS record proves control of the displayed domain for 30 days. It
            does not establish legal identity.
          </p>
          {data.domain && (
            <article className="execution">
              <strong>{data.domain.domain}</strong>
              {data.domain.verified ? (
                <p>Domain verified until {stamp(data.domain.expires)}</p>
              ) : (
                <>
                  <p>
                    Publish a TXT record with your DNS provider by{" "}
                    {stamp(data.domain.expires)}.
                  </p>
                  <p>
                    Host <code>_underflow.{data.domain.domain}</code>
                  </p>
                  <p>
                    Value <code>{data.domain.proof}</code>
                  </p>
                  <button onClick={() => void run("checkDomain")}>
                    Check DNS
                  </button>
                </>
              )}
              <button
                onClick={() => {
                  if (confirm("Remove the domain and its badge?"))
                    void run("removeDomain");
                }}
              >
                Remove domain
              </button>
            </article>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (
                !data.domain ||
                confirm(
                  "Replace this record and remove any existing badge until verified again?",
                )
              )
                void run(
                  "startDomain",
                  Object.fromEntries(new FormData(e.currentTarget)),
                );
            }}
          >
            <label>
              Organization domain
              <input
                required
                name="domain"
                maxLength={240}
                placeholder="example.org"
              />
            </label>
            <button>Generate TXT record</button>
          </form>
          <h3>Developer keys</h3>
          <p>
            Use a server-side bearer key at <code>/api/v1/team</code>. Every key
            can read status summaries. Proposal keys can also send payment
            drafts to this inbox. No key can approve or release payments. Keys
            expire in 30 days.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void run(
                "issueKey",
                Object.fromEntries(new FormData(e.currentTarget)),
              );
            }}
          >
            <label>
              Integration name
              <input
                name="label"
                maxLength={48}
                required
                placeholder="Payroll service"
              />
            </label>
            <label>
              Permission
              <select name="scope">
                <option value="read">Read status</option>
                <option value="propose">Read status and send drafts</option>
              </select>
            </label>
            <button>Create API key</button>
          </form>
          {secret && (
            <article className="execution">
              <strong>Shown once for 60 seconds</strong>
              <p>
                Store in your server’s secret manager. Switching tabs hides this
                key.
              </p>
              <code>{secret}</code>
              <br />
              <button onClick={() => show("")}>Hide key</button>
            </article>
          )}
          {data.keys.map((k) => (
            <article className="execution" key={k.id}>
              <strong>
                {k.label} · {k.scope} · {k.id.slice(0, 8)}
              </strong>
              <p>
                Expires {stamp(k.expires)} ·{" "}
                {k.last_used ? "Last used " + stamp(k.last_used) : "Unused"}
              </p>
              <button
                onClick={() => {
                  if (
                    confirm(
                      "Revoke this key and discard its unsubmitted drafts?",
                    )
                  )
                    void run("revokeKey", { id: k.id });
                }}
              >
                Revoke key
              </button>
            </article>
          ))}
          <h3>Draft inbox · {data.inbox.length}</h3>
          <p>
            Check all recipients and amounts before submitting as the requester.
            Separate reviewers must approve the request.
          </p>
          {data.inbox.map((d) => (
            <article className="execution" key={d.id}>
              <strong>
                {d.label} · {d.draft.program}
              </strong>
              <p>
                Expires {stamp(d.expires)} ·{" "}
                {d.draft.start
                  ? stamp(new Date(d.draft.start * 1000).toISOString())
                  : "Start on activation"}{" "}
                ·{" "}
                {d.draft.program === "batch"
                  ? "60 seconds"
                  : d.draft.periods + " × " + d.draft.days + " days"}
              </p>
              <p>Recipient and cUSDCMock per period</p>
              {d.draft.csv.split("\n").map((line) => (
                <p key={line}>{line}</p>
              ))}
              <button
                onClick={() => {
                  if (
                    confirm(
                      "Submit these exact allocations as a team request for review?",
                    )
                  )
                    void run("importDraft", { id: d.id });
                }}
              >
                Submit for review
              </button>
              <button
                onClick={() => {
                  if (confirm("Discard this draft?"))
                    void run("discardDraft", { id: d.id });
                }}
              >
                Discard draft
              </button>
            </article>
          ))}
        </>
      )}
      <p role="status">{busy ? "Working…" : message}</p>
    </fieldset>
  );
}
