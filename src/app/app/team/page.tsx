"use client";
import { Reports } from "./Reports";
import { Access } from "./Access";
import { Controls } from "./Controls";
import { DataMode } from "@/components/app/DataMode";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Users,
  ArrowUpRight,
  ShieldCheck,
  KeyRound,
  RefreshCw,
} from "lucide-react";
import { getAddress, type Address } from "viem";
import { UnderflowLogo } from "@/components/brand/UnderflowLogo";
import LiveNav, { WalletChoice } from "@/components/app/LiveNav";
import {
  injected,
  session,
  notice,
  disconnected,
  endTeamSession,
  WalletNotice,
} from "@/lib/wallet";
import { shortAddress } from "@/lib/format";
import "../live.css";
import "./team.css";

type Role = "owner" | "admin" | "editor" | "viewer";
type Organization = { id: string; name: string; role: Role };
type Person = { wallet: Address; role: Role };
type Listing = {
  orgs: Organization[];
  invites: (Organization & { inviter: Address; expires: string })[];
};
type Team = Organization & {
  domain?: { domain: string; expires: string };
  emailStatus: "off" | "pending" | "enabled";
  mailReady: boolean;
  contacts: { label: string; wallet: Address }[];
  notifications: {
    seq: string;
    action: string;
    subject: string | null;
    actor: Address;
    created: string;
    unread: boolean;
  }[];
  members: Person[];
  invites: (Person & { expires: string })[];
  streams: { stream: string; sender: Address }[];
  events: {
    actor: Address;
    action: string;
    subject: string | null;
    created: string;
  }[];
};
class SignedOut extends WalletNotice {}
async function post<T>(
  action: string,
  fields: Record<string, unknown> = {},
): Promise<T> {
  const response = await fetch("/api/team", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...fields, action }),
    cache: "no-store",
  });
  const data = await response.json();
  if (response.status === 401) throw new SignedOut(data.error);
  if (!response.ok) throw new WalletNotice(data.error);
  return data;
}
const descriptions = {
  owner: "Manage all members, rename the team and transfer ownership.",
  admin: "Manage editors, viewers and stream links.",
  editor: "Link streams you sent and remove your own links.",
  viewer: "View members and linked streams.",
};
const stamp = (date: string) => new Date(date).toLocaleString();
export default function TeamPage() {
  const [account, setAccount] = useState<Address>(),
    [list, setList] = useState<Listing>(),
    [team, setTeam] = useState<Team>();
  const [message, say] = useState(""),
    [busy, wait] = useState(false);
  const [panel, setPanel] = useState("Members");
  const [label, setLabel] = useState(""),
    [target, setTarget] = useState(""),
    [role, setRole] = useState<Role>("viewer"),
    [stream, setStream] = useState("");
  const generation = useRef(0),
    working = useRef(false);
  const owner = team?.role === "owner",
    admin = owner || team?.role === "admin";
  const roles: Role[] = owner
    ? ["viewer", "editor", "admin"]
    : ["viewer", "editor"];
  const reset = () => {
    generation.current++;
    setList(undefined);
    setTeam(undefined);
    setTarget("");
    setLabel("");
    setRole("viewer");
    setStream("");
    setPanel("Members");
  };
  async function load(address: Address, id?: string) {
    const current = generation.current;
    const listing = await post<Listing>("list", { wallet: address });
    const selected =
      listing.orgs.find((org) => org.id === id) || listing.orgs[0];
    const content = selected
      ? await post<Team>("read", { wallet: address, org: selected.id })
      : undefined;
    if (generation.current !== current) return;
    setList(listing);
    setTeam(content);
    if (content?.role !== "owner")
      setRole((r) => (r === "admin" ? "viewer" : r));
    if (content?.role !== "owner" && content?.role !== "admin")
      setPanel((t) =>
        ["History", "Reports", "Access"].includes(t) ||
        (t === "Approvals" && content?.role === "viewer")
          ? "Members"
          : t,
      );
    else if (content.role !== "owner")
      setPanel((t) => (t === "Access" ? "Members" : t));
  }
  async function run(action: string, fields: Record<string, string> = {}) {
    if (working.current) return;
    working.current = true;
    wait(true);
    say("");
    const previous = generation.current;
    try {
      if (action === "logout") {
        await endTeamSession();
        reset();
        say("Signed out of Teams.");
        return;
      }
      if (action === "disconnect") {
        await endTeamSession();
        reset();
        setAccount(undefined);
        disconnected(true, true);
        return;
      }
      if (action === "connect" || action === "sign") {
        const s = await session();
        if (action === "connect") {
          disconnected(false);
          setAccount(s.account);
          return;
        }
        if (account !== s.account)
          throw new SignedOut("Wallet changed. Reconnect.");
        const { message } = await post<{ message: string }>("challenge", {
          wallet: s.account,
        });
        say("Approve the sign-in message in your wallet.");
        const signature = await s.wallet.signMessage({
          account: s.account,
          message,
        });
        if (
          (await s.wallet.getAddresses())[0] !== s.account ||
          (await s.client.getChainId()) !== 97 ||
          generation.current !== previous
        )
          throw new SignedOut("Wallet changed. Sign in again.");
        await post("verify", { signature });
        if (previous !== generation.current) {
          await endTeamSession();
          return;
        }
        say("");
        await load(s.account);
        return;
      }
      if (!account) return;
      const selected = fields.org ?? team?.id;
      if (action === "refresh" || action === "select") {
        if (action === "select") {
          setPanel("Members");
          setTarget("");
          setStream("");
          setRole("viewer");
          setTeam(undefined);
        }
        await load(account, selected);
        return;
      }
      const result = await post<{ id: string }>(action, {
        ...fields,
        org: selected,
        wallet: account,
      });
      if (generation.current !== previous) return;
      setLabel("");
      setTarget("");
      setStream("");
      setRole("viewer");
      if (["create", "accept", "leave", "transfer"].includes(action))
        setPanel("Members");
      await load(account, action === "decline" ? team?.id : result.id);
      say(
        action === "invite"
          ? "Invitation ready. The invited wallet can accept it on this page."
          : "Team updated.",
      );
    } catch (e) {
      if (e instanceof SignedOut || action === "refresh" || action === "select")
        reset();
      say(notice(e));
    } finally {
      working.current = false;
      wait(false);
    }
  }
  useEffect(() => {
    const p = injected();
    let alive = true;
    const changed = () => {
      reset();
      setAccount(undefined);
      say("Reconnect to use Teams.");
    };
    p?.on?.("accountsChanged", changed);
    p?.on?.("chainChanged", changed);
    p?.on?.("disconnect", changed);
    if (p && !disconnected())
      void Promise.all([
        p.request({ method: "eth_accounts" }),
        p.request({ method: "eth_chainId" }),
      ])
        .then(async ([a, c]) => {
          if (!alive || !a[0] || Number(c) !== 97) return;
          const address = getAddress(a[0]);
          setAccount(address);
          await load(address);
        })
        .catch((e) => {
          if (alive && !(e instanceof SignedOut)) say(notice(e));
        });
    return () => {
      alive = false;
      generation.current++;
      p?.removeListener?.("accountsChanged", changed);
      p?.removeListener?.("chainChanged", changed);
      p?.removeListener?.("disconnect", changed);
    };
  }, []);
  useEffect(() => {
    if (!list) return;
    const check = () => {
      if (!document.hidden) void run("refresh");
    };
    const timer = setInterval(check, 60000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [list, account, team?.id]);
  const confirmAction = (action: string, text: string, wallet?: string) => {
    if (confirm(text)) void run(action, wallet ? { target: wallet } : {});
  };
  const nameForm = (
    <form
      className="tm-form"
      onSubmit={(e) => {
        e.preventDefault();
        void run("create", { name: label });
      }}
    >
      <label>
        Team name
        <input
          required
          minLength={2}
          maxLength={60}
          placeholder="Studio operations"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
      </label>
      <button className="tm-primary">Create team</button>
    </form>
  );
  return (
    <div className="app-root lv">
      <a className="tm-skip" href="#team-content">
        Skip to team workspace
      </a>
      <div className="app-backdrop-grid" />
      <header className="lv-top">
        <Link href="/">
          <UnderflowLogo variant="dark" size="sm" />
        </Link>
        <LiveNav />
        <WalletChoice connected={!!account} busy={busy}>
          <button
            disabled={busy}
            onClick={() => void run(account ? "disconnect" : "connect")}
          >
            {account ? shortAddress(account) : "Connect wallet"}
          </button>
        </WalletChoice>
      </header>
      <main className="tm" id="team-content" tabIndex={-1}>
        <DataMode />
        <div className="lv-row lv-heading">
          <div>
            <div className="lv-kicker">
              <i /> BSC TESTNET · TEAM ACCESS
            </div>
            <h1>
              Team<span>.</span>
            </h1>
          </div>
          {list && (
            <div className="tm-actions">
              <button disabled={busy} onClick={() => void run("refresh")}>
                <RefreshCw size={15} />
                Refresh
              </button>
              <button disabled={busy} onClick={() => void run("logout")}>
                Sign out
              </button>
            </div>
          )}
        </div>
        <p className="tm-message" role="status">
          {message || (busy ? "Checking access…" : "")}
        </p>
        <fieldset disabled={busy}>
          {!list ? (
            <section className="tm-intro">
              <div>
                <KeyRound size={28} />
                <h2>Sign in with your wallet</h2>
                <p>
                  Use a wallet signature to open your teams and invitations.
                  Deployed smart wallets must support ERC-1271 on BSC testnet
                  and expose the contract address to this app. Your session
                  lasts eight hours. Signing in does not move funds or authorize
                  spending.
                </p>
                {account ? (
                  <button
                    className="tm-primary"
                    onClick={() => void run("sign")}
                  >
                    Sign in to Teams <ArrowUpRight size={17} />
                  </button>
                ) : (
                  <WalletChoice connected={false} busy={busy}>
                    <button onClick={() => void run("connect")}>
                      Connect wallet
                    </button>
                  </WalletChoice>
                )}
              </div>
              <div>
                <ShieldCheck size={28} />
                <h2>Who can see amounts?</h2>
                <p>
                  Team members can see shared stream IDs and wallet addresses.
                  Amounts stay encrypted. Only participants and authorized
                  readers can reveal them.
                </p>
                <Link href="/app/insights">Review payment permissions ↗</Link>
              </div>
            </section>
          ) : (
            <>
              {list.invites.map((i) => (
                <section key={i.id} className="tm-row tm-invite">
                  <div>
                    <strong>
                      {i.name} · {i.role}
                    </strong>
                    <p>
                      Invited by {i.inviter} · Expires {stamp(i.expires)}
                    </p>
                  </div>
                  <div className="tm-actions">
                    <button onClick={() => void run("decline", { org: i.id })}>
                      Decline
                    </button>
                    <button
                      className="tm-primary"
                      onClick={() => void run("accept", { org: i.id })}
                    >
                      Join team
                    </button>
                  </div>
                </section>
              ))}
              <div className="tm-layout">
                <aside>
                  <h2>
                    <Users size={18} /> Your teams
                  </h2>
                  {list.orgs.map((o) => (
                    <button
                      key={o.id}
                      className="tm-org"
                      aria-pressed={o.id === team?.id}
                      onClick={() => void run("select", { org: o.id })}
                    >
                      {o.name}
                      <small>{o.role}</small>
                    </button>
                  ))}
                  {list.orgs.length ? (
                    <details>
                      <summary>Create a team</summary>
                      {nameForm}
                    </details>
                  ) : (
                    nameForm
                  )}
                </aside>
                {team ? (
                  <section className="tm-card">
                    <h2>{team.name}</h2>
                    {team.domain &&
                      Date.parse(team.domain.expires) > Date.now() && (
                        <p className="tm-domain">
                          <ShieldCheck size={16} /> Domain verified ·{" "}
                          {team.domain.domain} · until{" "}
                          {stamp(team.domain.expires)}
                        </p>
                      )}
                    <p>
                      <b>{team.role}</b> · {descriptions[team.role]}
                    </p>
                    <div className="tm-actions">
                      <Link href="/app/streams/new?preset=payroll">
                        Personal payroll ↗
                      </Link>
                      <Link href="/app/streams/new?preset=vesting">
                        Personal vesting ↗
                      </Link>
                    </div>
                    <div
                      className="tm-actions tm-tabs"
                      role="group"
                      aria-label="Team sections"
                    >
                      {[
                        "Members",
                        ...(team.role !== "viewer" ? ["Approvals"] : []),
                        "Streams",
                        "Contacts",
                        "Notifications",
                        ...(admin ? ["Reports", "History"] : []),
                        ...(owner ? ["Access"] : []),
                      ].map((t) => (
                        <button
                          key={t}
                          aria-pressed={t === panel}
                          onClick={() => setPanel(t)}
                        >
                          {t}
                          {t === "Notifications" &&
                          team.notifications.some((n) => n.unread)
                            ? " (" +
                              team.notifications.filter((n) => n.unread)
                                .length +
                              ")"
                            : ""}
                        </button>
                      ))}
                    </div>
                    {panel === "Reports" && admin && account && (
                      <Reports
                        key={team.id + account + team.role}
                        org={team.id}
                        wallet={account}
                        post={post}
                      />
                    )}
                    {panel === "Access" && owner && account && (
                      <Access
                        key={team.id + account}
                        call={(action, fields) =>
                          post(action, {
                            org: team.id,
                            wallet: account,
                            ...fields,
                          })
                        }
                        refresh={() => load(account, team.id)}
                      />
                    )}
                    {panel === "Approvals" &&
                      account &&
                      team.role !== "viewer" && (
                        <Controls
                          key={team.id + account + team.role}
                          account={account}
                          org={team.id}
                          role={team.role}
                          post={post}
                        />
                      )}
                    {panel === "Members" && (
                      <>
                        {admin && (
                          <form
                            className="tm-form"
                            onSubmit={(e) => {
                              e.preventDefault();
                              void run("invite", { target, role });
                            }}
                          >
                            <label>
                              Wallet address
                              <input
                                placeholder="0x…"
                                required
                                value={target}
                                onChange={(e) =>
                                  setTarget(e.target.value.trim())
                                }
                              />
                            </label>
                            <label>
                              Access
                              <select
                                value={role}
                                onChange={(e) =>
                                  setRole(e.target.value as Role)
                                }
                              >
                                {roles.map((r) => (
                                  <option key={r}>{r}</option>
                                ))}
                              </select>
                            </label>
                            <button className="tm-primary">
                              Invite wallet
                            </button>
                          </form>
                        )}
                        {admin && (
                          <p>
                            Invitations appear here for the selected wallet and
                            expire after seven days. No email is sent.
                          </p>
                        )}
                        {team.members.map((m) => (
                          <div className="tm-row" key={m.wallet}>
                            <div>
                              <strong>
                                {m.wallet === account ? "You · " : ""}
                                {m.role}
                              </strong>
                              <p>{m.wallet}</p>
                            </div>
                            {admin &&
                              m.wallet !== account &&
                              m.role !== "owner" &&
                              (owner || m.role !== "admin") && (
                                <div className="tm-actions">
                                  <select
                                    aria-label={"Role for " + m.wallet}
                                    value={m.role}
                                    onChange={(e) => {
                                      if (
                                        confirm(
                                          "Change " +
                                            m.wallet +
                                            " to " +
                                            e.target.value +
                                            "?",
                                        )
                                      )
                                        void run("role", {
                                          target: m.wallet,
                                          role: e.target.value,
                                        });
                                    }}
                                  >
                                    {roles.map((r) => (
                                      <option key={r}>{r}</option>
                                    ))}
                                  </select>
                                  <button
                                    onClick={() =>
                                      confirmAction(
                                        "remove",
                                        "Remove " +
                                          m.wallet +
                                          " from this team?",
                                        m.wallet,
                                      )
                                    }
                                  >
                                    Remove
                                  </button>
                                  {owner && (
                                    <button
                                      onClick={() =>
                                        confirmAction(
                                          "transfer",
                                          "Transfer ownership to " +
                                            m.wallet +
                                            "? You will become an admin.",
                                          m.wallet,
                                        )
                                      }
                                    >
                                      Transfer ownership
                                    </button>
                                  )}
                                </div>
                              )}
                          </div>
                        ))}
                        {team.invites.map((i) => (
                          <div className="tm-row" key={i.wallet}>
                            <div>
                              <strong>Pending · {i.role}</strong>
                              <p>
                                {i.wallet} · {stamp(i.expires)}
                              </p>
                            </div>
                            {(owner || i.role !== "admin") && (
                              <button
                                onClick={() =>
                                  void run("withdraw", { target: i.wallet })
                                }
                              >
                                Withdraw invitation
                              </button>
                            )}
                          </div>
                        ))}
                        {owner ? (
                          <button
                            onClick={() => {
                              const name = prompt("Team name", team.name);
                              if (name) void run("rename", { name });
                            }}
                          >
                            Rename team
                          </button>
                        ) : (
                          <button
                            onClick={() =>
                              confirmAction("leave", "Leave " + team.name + "?")
                            }
                          >
                            Leave team
                          </button>
                        )}
                      </>
                    )}
                    {panel === "Contacts" && (
                      <div key={team.id}>
                        <p>
                          Shared with this team. Use test aliases only. Check
                          each address independently before funding.
                        </p>
                        {team.role !== "viewer" && (
                          <form
                            className="tm-form"
                            onSubmit={(e) => {
                              e.preventDefault();
                              const form = e.currentTarget;
                              const data = new FormData(form);
                              void run("contact", {
                                label: String(data.get("alias")),
                                target: String(data.get("address")).trim(),
                              });
                            }}
                          >
                            <label>
                              Contact label
                              <input
                                name="alias"
                                minLength={2}
                                maxLength={60}
                                required
                              />
                            </label>
                            <label>
                              Contact wallet
                              <input name="address" required />
                            </label>
                            <button className="tm-primary">Save contact</button>
                          </form>
                        )}
                        <p>
                          Save an existing address again to change its label.
                        </p>
                        {team.contacts.map((c) => (
                          <div key={c.wallet} className="tm-row">
                            <div>
                              <strong>{c.label}</strong>
                              <p>{c.wallet}</p>
                            </div>
                            {team.role !== "viewer" && (
                              <button
                                onClick={() =>
                                  confirmAction(
                                    "forget",
                                    "Remove " +
                                      c.label +
                                      " from team contacts?",
                                    c.wallet,
                                  )
                                }
                              >
                                Remove contact
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                    {panel === "Notifications" && (
                      <>
                        <h3>Email notifications</h3>
                        {team.emailStatus === "enabled" ? (
                          <p>
                            Email enabled for this team. Updates are limited to
                            one per 15 minutes.
                          </p>
                        ) : !team.mailReady ? (
                          <p>
                            Email is not configured. Your in-app notifications
                            are available below.
                          </p>
                        ) : (
                          <>
                            <p>
                              Opt in to generic team updates via Resend. Your
                              address is stored privately for this membership.
                              Turn emails off here anytime.
                            </p>
                            {team.emailStatus === "pending" && (
                              <form
                                className="tm-form"
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  void run("verifyEmail", {
                                    code: String(
                                      new FormData(e.currentTarget).get("code"),
                                    ).trim(),
                                  });
                                }}
                              >
                                <label>
                                  Verification code · expires in 10 minutes
                                  <input
                                    required
                                    name="code"
                                    autoComplete="one-time-code"
                                  />
                                </label>
                                <button>Verify and subscribe</button>
                              </form>
                            )}
                            <form
                              className="tm-form"
                              key={team.id + team.emailStatus}
                              onSubmit={(e) => {
                                e.preventDefault();
                                void run("subscribe", {
                                  email: String(
                                    new FormData(e.currentTarget).get("email"),
                                  ).trim(),
                                });
                              }}
                            >
                              <label>
                                Notification email
                                <input
                                  required
                                  type="email"
                                  name="email"
                                  maxLength={254}
                                />
                              </label>
                              <button>Send verification code</button>
                            </form>
                          </>
                        )}
                        {team.emailStatus !== "off" && (
                          <button onClick={() => void run("unsubscribe")}>
                            {team.emailStatus === "enabled"
                              ? "Turn email off"
                              : "Cancel verification"}
                          </button>
                        )}
                        <h3>Team activity</h3>
                        <p>
                          Latest 50 updates from teammates. Refreshes every
                          minute while this page is visible.
                        </p>
                        {team.notifications.some((n) => n.unread) && (
                          <button
                            onClick={() =>
                              void run("seen", {
                                seq: team.notifications[0].seq,
                              })
                            }
                          >
                            Mark all as read
                          </button>
                        )}
                        {!team.notifications.length && (
                          <p>No notifications yet.</p>
                        )}
                        {team.notifications.map((n) => (
                          <div className="tm-row" key={n.seq}>
                            <div>
                              <strong>
                                {n.unread ? "New · " : ""}
                                {
                                  (
                                    {
                                      link: "Stream shared",
                                      unlink: "Stream removed",
                                      rename: "Team renamed",
                                      contact: "Contact saved",
                                      forget: "Contact removed",
                                      transfer: "Ownership transferred",
                                      role: "Your access changed",
                                    } as Record<string, string>
                                  )[n.action]
                                }
                              </strong>
                              <p>
                                {n.action === "link" ? (
                                  <Link href={"/app/streams/" + n.subject}>
                                    Stream #{n.subject}
                                  </Link>
                                ) : (
                                  n.subject
                                )}{" "}
                                · {stamp(n.created)}
                              </p>
                              <p>By {n.actor}</p>
                            </div>
                          </div>
                        ))}
                      </>
                    )}
                    {panel === "Streams" && (
                      <>
                        <p>
                          Share a public stream reference. Signing and
                          decryption permissions stay with the original wallets.
                        </p>
                        {team.role !== "viewer" && (
                          <form
                            className="tm-form"
                            onSubmit={(e) => {
                              e.preventDefault();
                              void run("link", { stream });
                            }}
                          >
                            <label>
                              Your outgoing stream ID
                              <input
                                required
                                inputMode="numeric"
                                pattern="[1-9][0-9]*"
                                value={stream}
                                onChange={(e) => setStream(e.target.value)}
                              />
                            </label>
                            <button className="tm-primary">Link stream</button>
                          </form>
                        )}
                        {!team.streams.length && <p>No linked streams yet.</p>}
                        {team.streams.map((s) => (
                          <div className="tm-row" key={s.stream}>
                            <Link href={"/app/streams/" + s.stream}>
                              Stream #{s.stream} ↗
                            </Link>
                            <span>{shortAddress(s.sender)}</span>
                            {(admin || account === s.sender) && (
                              <button
                                onClick={() =>
                                  void run("unlink", { stream: s.stream })
                                }
                              >
                                Unlink
                              </button>
                            )}
                          </div>
                        ))}
                      </>
                    )}
                    {panel === "History" && admin && (
                      <>
                        <p>Last 30 team changes</p>
                        {team.events.map((e) => (
                          <div
                            className="tm-row"
                            key={e.created + e.actor + e.action}
                          >
                            <div>
                              <strong>
                                {e.action} · {shortAddress(e.actor)}
                              </strong>
                              <p>{e.subject}</p>
                            </div>
                            <small>{stamp(e.created)}</small>
                          </div>
                        ))}
                      </>
                    )}
                  </section>
                ) : (
                  <section className="tm-card">
                    <h2>Start a team</h2>
                    <p>
                      Create a workspace or accept an invitation. Use test
                      identities only. The team directory stores names, wallet
                      addresses, roles and membership changes.
                    </p>
                  </section>
                )}
              </div>
            </>
          )}
        </fieldset>
      </main>
    </div>
  );
}
