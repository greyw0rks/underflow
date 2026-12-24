"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect } from "react";
import {
  ArrowDown,
  ArrowUpRight,
  CheckCircle2,
  LockKeyhole,
  ShieldCheck,
} from "lucide-react";
import { LandingHeader } from "./LandingHeader";
import { PrivacyExperiment } from "./PrivacyExperiment";
import {
  LandingFooter,
  PrivacyTransparency,
} from "./LandingSections";

const FlowSculpture = dynamic(() => import("@/components/three/FlowSculpture"), {
  ssr: false,
});

export function LandingPage() {
  useEffect(() => {
    const elements = Array.from(document.querySelectorAll<HTMLElement>(".reveal"));
    if (!("IntersectionObserver" in window)) {
      elements.forEach((element) => element.classList.add("is-visible"));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
    );
    elements.forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, []);

  return (
    <div className="landing-root">
      <div className="landing-ambient" aria-hidden="true" />
      <LandingHeader />

      <main>
        <section className="hero" id="product">
          <div className="hero-top-glow" aria-hidden="true" />
          <div className="container hero-grid">
            <div className="hero-copy">
              <div className="hero-badge hero-intro" style={{ animationDelay: "80ms" }}>
                <span className="dot dot-lime dot-pulse" />
                Live on BNB Smart Chain testnet
                <span className="hero-badge-separator" />
                Zama FHE
              </div>

              <h1 className="hero-title">
                <span className="hero-line">
                  <span style={{ animationDelay: "180ms" }}>Money moves.</span>
                </span>
                <span className="hero-line">
                  <span style={{ animationDelay: "270ms" }}>Numbers stay</span>
                </span>
                <span className="hero-line">
                  <span className="hero-accent" style={{ animationDelay: "360ms" }}>
                    private.
                  </span>
                </span>
              </h1>

              <p className="hero-sub hero-intro" style={{ animationDelay: "500ms" }}>
                Stream confidential payments to anyone, anywhere. Give finance teams
                the visibility they need while keeping financial amounts private
                onchain.
              </p>

              <div className="hero-actions hero-intro" style={{ animationDelay: "610ms" }}>
                <Link href="/app/streams/new" className="btn btn-primary btn-lg">
                  Start streaming
                  <ArrowUpRight size={18} />
                </Link>
                <Link href="/demo/compact" className="btn btn-secondary btn-lg">
                  Try the interactive demo
                  <ArrowDown size={17} />
                </Link>
              </div>

              <div className="hero-proof hero-intro" style={{ animationDelay: "720ms" }}>
                <div className="hero-proof-item">
                  <ShieldCheck size={16} />
                  <span>Powered by Zama FHE and Goldsky</span>
                </div>
                <div className="hero-proof-item">
                  <CheckCircle2 size={16} />
                  <span>No wallet required to explore</span>
                </div>
              </div>
            </div>

            <div className="hero-art" aria-label="Animated UNDERFLOW flow sculpture">
              <div className="hero-art-orbit" aria-hidden="true" />
              <FlowSculpture className="hero-flow" />

              <div className="flow-endpoint flow-endpoint-left hero-intro" style={{ animationDelay: "900ms" }}>
                <span className="flow-endpoint-icon">
                  <span className="dot dot-lime" />
                </span>
                <div>
                  <span className="micro-label">Sender</span>
                  <strong>Acme Studio</strong>
                </div>
              </div>

              <div className="flow-endpoint flow-endpoint-right hero-intro" style={{ animationDelay: "1040ms" }}>
                <span className="flow-endpoint-icon flow-endpoint-icon-white">
                  <span className="dot dot-white" />
                </span>
                <div>
                  <span className="micro-label">Recipient</span>
                  <strong className="mono">0x7A3F…91C2</strong>
                </div>
              </div>

              <div className="flow-amount-chip hero-intro" style={{ animationDelay: "1180ms" }}>
                <LockKeyhole size={15} />
                <span>Confidential amount</span>
                <strong className="mono">••••••••</strong>
              </div>

              <div className="hero-art-caption hero-intro" style={{ animationDelay: "1280ms" }}>
                <span>ERC-7984</span>
                <i />
                <span>ERC-721</span>
                <i />
                <span>BSC TESTNET</span>
              </div>
            </div>
          </div>

          <div className="container hero-bottom-cue">
            <span>Money moves. Numbers stay private.</span>
            <span className="hero-bottom-line" />
            <span className="mono">18 DEC 2026 — 15 JAN 2027</span>
          </div>
        </section>

        <PrivacyExperiment />
        <PrivacyTransparency />
      </main>

      <LandingFooter />
    </div>
  );
}
