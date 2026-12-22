/*
  App.jsx: page layout.
    Header -> Hero -> Lab (3 tabs: Hide / Reveal / Analyze) -> How it works -> Footer

  All three panels stay mounted (only hidden), so switching tabs does not
  lose what you typed or uploaded.
*/
import { useState } from "react";
import { motion } from "motion/react";
import { Toaster } from "sonner";
import { Binary, EyeOff, Radar, ScanText } from "lucide-react";
import Hero from "./components/Hero";
import HidePanel from "./components/HidePanel";
import RevealPanel from "./components/RevealPanel";
import AnalyzePanel from "./components/AnalyzePanel";
import HowItWorks from "./components/HowItWorks";

const TABS = [
  { id: "hide", label: "Hide", icon: EyeOff, blurb: "Embed a message" },
  { id: "reveal", label: "Reveal", icon: ScanText, blurb: "Extract a message" },
  { id: "analyze", label: "Analyze", icon: Radar, blurb: "Detect hidden data" },
];

export default function App() {
  const [tab, setTab] = useState("hide");
  const [handoff, setHandoff] = useState(null); // file sent from Analyze -> Reveal

  function openInReveal(file) {
    setHandoff({ file }); // a new object every time, so Reveal always reacts
    setTab("reveal");
    document.getElementById("lab")?.scrollIntoView({ behavior: "smooth" });
  }

  return (
    <div className="min-h-screen">
      <Toaster
        theme="dark"
        position="bottom-right"
        toastOptions={{
          style: {
            background: "#13161a",
            border: "1px solid #343a43",
            color: "#eef0f2",
            fontFamily: "var(--font-mono)",
            fontSize: "12px",
            borderRadius: "6px",
          },
        }}
      />

      {/* ---- Header ------------------------------------------------------- */}
      <header className="sticky top-0 z-40 border-b border-line bg-ink-950/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <a href="#" className="flex items-center gap-2.5">
            <span className="grid size-7 place-items-center rounded border border-line-strong">
              <Binary className="size-4 text-acid" />
            </span>
            <span className="font-mono text-sm font-semibold tracking-[0.2em] text-paper">
              STEGO<span className="text-acid">/</span>LAB
            </span>
          </a>
          <nav className="flex items-center gap-1 sm:gap-6">
            <a href="#lab" className="label px-2 py-1 transition hover:!text-paper">Lab</a>
            <a href="#method" className="label px-2 py-1 transition hover:!text-paper">Method</a>
            <span className="label hidden items-center gap-2 md:flex">
              <span className="size-1.5 animate-blink rounded-full bg-acid" /> in-memory · nothing stored
            </span>
          </nav>
        </div>
      </header>

      <main>
        <Hero />

        {/* ---- The lab: tabs + panels ------------------------------------- */}
        <section id="lab" className="scroll-mt-16 border-t border-line bg-ink-950/70">
          <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:py-20">
            <div className="mb-10 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <div className="label mb-4 flex items-center gap-3">
                  <span className="h-px w-8 bg-acid" /> Workbench
                </div>
                <h2 className="font-display text-4xl text-paper sm:text-5xl">
                  The <span className="italic">lab.</span>
                </h2>
              </div>

              {/* Tabs */}
              <div role="tablist" className="grid grid-cols-3 gap-1 rounded-lg border border-line bg-ink-900 p-1 sm:w-auto">
                {TABS.map((t, i) => (
                  <button
                    key={t.id}
                    role="tab"
                    aria-selected={tab === t.id}
                    onClick={() => setTab(t.id)}
                    className={`relative rounded-md px-3 py-2.5 text-left transition sm:min-w-[150px] sm:px-4
                      ${tab === t.id ? "text-ink-950" : "text-mute hover:text-paper"}`}
                  >
                    {tab === t.id && (
                      <motion.span
                        layoutId="main-tab"
                        className="absolute inset-0 rounded-md bg-acid"
                        transition={{ type: "spring", stiffness: 400, damping: 34 }}
                      />
                    )}
                    <span className="relative flex items-center gap-2 font-mono text-xs font-semibold tracking-wider uppercase">
                      <span className="opacity-60">0{i + 1}</span>
                      <t.icon className="hidden size-3.5 sm:block" />
                      {t.label}
                    </span>
                    <span className={`relative mt-0.5 hidden text-[11px] sm:block ${tab === t.id ? "text-ink-950/70" : "text-mute"}`}>
                      {t.blurb}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
              <div hidden={tab !== "hide"}>
                <HidePanel active={tab === "hide"} />
              </div>
              <div hidden={tab !== "reveal"}>
                <RevealPanel active={tab === "reveal"} incoming={handoff} />
              </div>
              <div hidden={tab !== "analyze"}>
                <AnalyzePanel active={tab === "analyze"} onOpenInReveal={openInReveal} />
              </div>
            </motion.div>
          </div>
        </section>

        <HowItWorks />
      </main>

      {/* ---- Footer ------------------------------------------------------- */}
      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-8 font-mono text-xs text-mute sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>
            Built by <span className="text-paper">Zain Bhatti</span>
          </span>
          <span>React · Flask · LSB steganography · PBKDF2 + Fernet</span>
        </div>
      </footer>
    </div>
  );
}
