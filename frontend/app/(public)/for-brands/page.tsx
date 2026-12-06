'use client';

import { useState } from 'react';
import Image from 'next/image';
import { Logo } from '@/components/brand/logo';
import { Button } from '@/components/ui/button';
import {
  ShieldCheck,
  BookOpen,
  CheckCircle2,
  Receipt,
  Megaphone,
  MapPin,
  BadgeCheck,
  Scroll,
  ChevronDown,
  CalendarCheck,
} from 'lucide-react';
import Link from 'next/link';

import underline from '@/assets/images/icons/underline.png';
import star2 from '@/assets/images/icons/star2.png';
import guideline1 from '@/assets/images/icons/guideline1.png';
import jobapp1 from '@/assets/images/icons/jobapp1.png';
import certificate1 from '@/assets/images/icons/certificate1.png';
import badge5 from '@/assets/images/icons/badge5.png';
import marketing1 from '@/assets/images/icons/marketing1.png';
import ipAddress1 from '@/assets/images/icons/ipAddress1.png';

// ── SafeImage (same pattern as homepage) ──────────────────────────────────────
function SafeImage({ src, alt = '', fill = false, className = '', ...rest }: any) {
  const isEmpty = !src || String(src).trim() === '';
  if (isEmpty) {
    return (
      <div
        className={`relative ${fill ? 'w-full h-full' : 'w-full h-full'} ${className} bg-muted`}
      >
        <span className="sr-only">{alt || 'Image placeholder'}</span>
      </div>
    );
  }
  return <Image src={src} alt={alt} fill={fill} className={className} {...rest} />;
}

// ── FAQ Accordion item ─────────────────────────────────────────────────────────
function FaqItem({ question, answer }: { question: string; answer: string }) {
  const [open, setOpen] = useState(false);
  return (
    // Was a clickable <div>: not reachable by keyboard, not announced as
    // expandable. A real button with aria-expanded fixes both.
    <div className="border-b border-border py-5">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
      >
        <span className="text-sm font-medium text-foreground">{question}</span>
        <ChevronDown
          size={18}
          aria-hidden="true"
          className={`text-primary transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && <p className="mt-3 text-sm text-muted-foreground leading-relaxed">{answer}</p>}
    </div>
  );
}

// ── Main Page ──────────────────────────────────────────────────────────────────
export default function ForBrandsPage() {
  return (
    <main className="w-full overflow-x-hidden">
      {/* ═══════════════════════════ HERO ═══════════════════════════ */}
      <section className="relative w-full h-[80vh] min-h-[500px] overflow-hidden">
        <SafeImage
          src="https://res.cloudinary.com/dbsdj2f2l/image/upload/f_auto,q_auto/homepage-1_m1qic6"
          alt=""
          fill
          className="object-cover"
        />
        <div className="absolute inset-0 bg-black/65" />

        <div className="absolute inset-0 flex flex-col items-center justify-start text-center text-white px-4 pt-24 z-20">
          <h1 className="text-5xl md:text-6xl font-black leading-tight tracking-tight">
            ACTIVATE YOUR <span className="bg-primary text-primary-foreground px-2 rounded-sm">FANDOM.</span>
            <br />
            LICENSE CREATIVITY ON
            <br />
            YOUR TERMS.
          </h1>

          <p className="mt-6 text-sm text-inverse-muted max-w-2xl leading-relaxed">
            MOD Fan Official helps brands turn fan creativity into officially licensed merchandise
            through structured campaigns, clear guidelines, and brand-led approval. Fans already
            create art inspired by your IP.
            <br />
            MOD gives you a safe, controlled way to engage it, without losing ownership, control, or
            credibility.
          </p>
          <p className="mt-3 text-sm text-inverse-muted max-w-2xl leading-relaxed">
            MOD is more than a marketplace. It is structured licensing infrastructure designed to
            help you activate fan creativity with intelligence and control. Nothing goes live
            without your approval.
          </p>

          <div className="mt-8 flex items-center gap-4">
            <span className="text-white font-bold tracking-widest text-sm">LAUNCH A CAMPAIGN</span>
            <Link href="/contact/sales">
              <Button className="bg-primary hover:bg-primary-hover rounded-full px-6 text-sm flex items-center gap-2">
                <CalendarCheck size={15} /> Book a Demo
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* ═══════════════════════ PROBLEM BRANDS FACE ════════════════════════ */}
      <section className="bg-background py-24 px-6 text-center">
        <div className="max-w-3xl mx-auto">
          <h2 className="text-4xl md:text-5xl font-black tracking-tight">
            THE PROBLEM <span className="text-primary">BRANDS</span> FACE
          </h2>
          <p className="mt-5 text-sm text-muted-foreground">
            Fan art doesn't stop because a brand ignores it.
          </p>

          {/* Pills */}
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            {[
              'It shows up on social media.',
              'It appears on marketplaces.',
              'It spreads without context, credit, or permission.',
            ].map((text, i) => (
              <div
                key={i}
                className="flex items-center gap-2 bg-muted rounded-full px-5 py-2 text-sm font-semibold text-foreground"
              >
                <CheckCircle2 size={15} className="text-primary shrink-0" />
                {text}
              </div>
            ))}
          </div>

          <p className="mt-8 text-sm text-muted-foreground leading-relaxed">
            Most brands don't have the time or internal resources to review thousands of
            submissions.
            <br />
            Enforcement alone creates friction with the community.
            <br />
            And leaving things unaddressed creates risk.
          </p>

          <p className="mt-6 text-lg font-medium">
            The result is a{' '}
            <span className="relative inline-block text-primary">
              lose-lose situation,
              <img loading="lazy" decoding="async" src={underline.src} alt="" className="absolute left-0 -bottom-2 w-full" />
            </span>{' '}
            for brands and for fans.
          </p>
        </div>
      </section>

      {/* ══════════════════════ THE MOD APPROACH ════════════════════════ */}
      <section className="bg-background py-6 px-6">
        <div className="max-w-5xl mx-auto">
          <div className="flex flex-col md:flex-row rounded-3xl overflow-hidden shadow-lg bg-muted">
            {/* Left text */}
            <div className="flex-1 p-10">
              <div className="flex items-center gap-3 mb-5">
                <span className="w-10 h-10 rounded-full bg-background flex items-center justify-center mb-4">
                  <img loading="lazy" decoding="async" src={star2.src} alt="" aria-hidden="true" className="w-6 h-6" />
                </span>
                <h3 className="text-2xl font-bold">The MOD Approach</h3>
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed">
                MOD was built to solve this problem with structure, not shortcuts.
                <br />
                Instead of fighting fan creativity,{' '}
                <strong>MOD gives brands a way to guide it.</strong>
              </p>
              <p className="mt-4 text-sm text-muted-foreground leading-relaxed">
                <strong>You define what's allowed.</strong>
                <br />
                Artists submit work within those boundaries.
                <br />
                Nothing moves forward without review.
                <br />
                Only approved designs become licensed merchandise.
              </p>
              <p className="mt-4 text-sm text-muted-foreground leading-relaxed">
                This <strong>keeps your IP protected</strong> while opening the door to real
                engagement and new revenue.
              </p>
            </div>
            {/* Right image */}
            <div className="relative w-full md:w-[380px] h-[300px] md:h-auto rounded-b-3xl md:rounded-r-3xl overflow-hidden">
              <SafeImage
                src="https://res.cloudinary.com/dbsdj2f2l/image/upload/f_auto,q_auto/c07eda66dd1babdc83870735c03fdb85545b64f9_rmfoiz"
                alt="The MOD Approach"
                fill
                className="object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* ══════════════════════ HOW MOD WORKS ════════════════════════ */}
      <section className="bg-background py-24 px-6">
        <div className="max-w-3xl mx-auto">
          <h2 className="text-4xl md:text-5xl font-black tracking-tight text-center leading-tight">
            HOW MOD WORKS
            <br />
            FOR <span className="text-primary">BRANDS</span> & IP HOLDERS
          </h2>

          <div className="mt-14 space-y-10">
            {[
              {
                icon: <img loading="lazy" decoding="async" src={guideline1.src} alt="" aria-hidden="true" className="w-5 h-5 object-contain" />,
                title: 'Set Your Brand Guidelines',
                body: "You decide what's acceptable, what's off-limits, and what fits your brand. These guidelines shape every submission.",
              },
              {
                icon: <img loading="lazy" decoding="async" src={jobapp1.src} alt="" aria-hidden="true" className="w-5 h-5 object-contain" />,
                title: 'Review Submissions',
                body: "Artists submit work tied to your campaign. Submissions are screened using MOD's AI-powered review system, which automatically evaluates designs against your brand guidelines, flags potential issues, and shortlists relevant work before it reaches your dashboard.\n\nYou can rely on intelligent automation while retaining full human approval authority at any time and at your discretion.",
              },
              {
                icon: <img loading="lazy" decoding="async" src={badge5.src} alt="" aria-hidden="true" className="w-5 h-5 object-contain" />,
                title: 'License Approved Art',
                body: 'You choose what moves forward. Approved designs are licensed under terms you control, including usage and royalties.',
              },
              {
                icon: <img loading="lazy" decoding="async" src={certificate1.src} alt="" aria-hidden="true" className="w-5 h-5 object-contain" />,
                title: 'Generate Licensed Revenue',
                body: 'Approved artwork becomes official merchandise. Sales are tracked, royalties are distributed, and everything stays transparent. At every step, control stays with you.',
              },
            ].map(({ icon, title, body }, i) => (
              <div key={i} className="flex gap-5">
                {/* Icon column with connecting line */}
                <div className="flex flex-col items-center">
                  <div className="w-10 h-10 rounded-full bg-primary-subtle flex items-center justify-center shrink-0">
                    {icon}
                  </div>
                  {i < 3 && <div className="w-px flex-1 bg-primary/20 mt-2" />}
                </div>
                {/* Text */}
                <div className="pb-6">
                  <h4 className="font-bold text-base">{title}</h4>
                  <p className="mt-1 text-sm text-muted-foreground leading-relaxed whitespace-pre-line">
                    {body}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ══════════════════════ WHY BRANDS CHOOSE MOD ════════════════════════ */}
      <section className="bg-background px-6">
        <div className="max-w-4xl mx-auto">
          <h2 className="text-4xl md:text-5xl font-black tracking-tight text-center mb-10">
            WHY <span className="text-primary">BRANDS</span> CHOOSE MOD
          </h2>

          <div className="flex flex-col md:flex-row rounded-3xl overflow-hidden shadow-lg">
            {/* Left — dark */}
            <div className="flex-1 bg-inverse text-white p-10 space-y-7">
              {[
                {
                  title: 'IP Protection',
                  body: 'Every submission goes through structured review powered by AI-assisted screening and brand guideline checks. You maintain full approval control while benefiting from automation that helps manage submissions at scale.',
                },
                {
                  title: 'New Revenue Streams',
                  body: 'Licensed fan merchandise creates incremental revenue without building a new internal program from scratch.',
                },
                {
                  title: 'Fan Engagement That Scales',
                  body: 'Campaign-based submissions give fans a clear place to participate, without overwhelming your team.',
                },
              ].map(({ title, body }, i) => (
                <div key={i}>
                  <div className="flex items-center gap-2 mb-1">
                    <BadgeCheck size={18} className="text-primary shrink-0" />
                    <h4 className="font-bold text-sm">{title}</h4>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed pl-6">{body}</p>
                </div>
              ))}
            </div>

            {/* Right — purple gradient with logo */}
            <div className="w-full md:w-[280px] bg-primary flex items-center justify-center p-10">
              <Logo tone="light" className="h-16 w-auto" />
            </div>
          </div>

          <p className="mt-8 text-center text-sm font-semibold text-foreground">
            MOD turns unmanaged fan activity into something
            <br />
            structured, reviewable, and brand-safe.
          </p>
        </div>
      </section>

      {/* ══════════════════════ TYPICAL CAMPAIGN ════════════════════════ */}
      <section className="bg-background py-16 px-6">
        <div className="max-w-5xl mx-auto text-center">
          <h2 className="text-4xl md:text-5xl font-black tracking-tight">
            A TYPICAL <span className="text-primary">CAMPAIGN</span> ON MOD
          </h2>

          {/* 4 steps with arrows */}
          <div className="mt-12 flex flex-col md:flex-row items-center justify-center gap-3">
            {[
              {
                icon: <img loading="lazy" decoding="async" src={marketing1.src} alt="" aria-hidden="true" className="w-8 h-8 object-contain" />,
                text: 'A brand launches a fan art campaign with clear guidelines.',
              },
              {
                icon: <img loading="lazy" decoding="async" src={ipAddress1.src} alt="" aria-hidden="true" className="w-8 h-8 object-contain" />,
                text: 'Artists submit designs inspired by the IP.',
              },
              {
                icon: <img loading="lazy" decoding="async" src={badge5.src} alt="" aria-hidden="true" className="w-8 h-8 object-contain" />,
                text: 'Submissions are reviewed and approved by the brand.',
              },
              {
                icon: <img loading="lazy" decoding="async" src={certificate1.src} alt="" aria-hidden="true" className="w-8 h-8 object-contain" />,
                text: 'Selected artwork becomes officially licensed merchandise.',
              },
            ].map(({ icon, text }, i) => (
              <div key={i} className="flex items-center gap-3">
                <div className="bg-muted rounded-2xl p-6 w-[175px] text-center flex flex-col items-center gap-3 shadow-sm">
                  {icon}
                  <p className="text-xs text-muted-foreground leading-relaxed">{text}</p>
                </div>
                {i < 3 && (
                  <span className="text-muted-foreground text-xl font-bold hidden md:block">→</span>
                )}
              </div>
            ))}
          </div>

          {/* Checkmarks */}
          <div className="mt-8 flex flex-wrap justify-center gap-6">
            {['Fans feel recognized.', 'Artists earn royalties.', 'Brands stay in control.'].map(
              (t, i) => (
                <div key={i} className="flex items-center gap-2 text-sm text-foreground font-medium">
                  <CheckCircle2 size={15} className="text-primary" /> {t}
                </div>
              )
            )}
          </div>

          <p className="mt-6 text-xl font-bold">No chaos. No gray areas.</p>
        </div>
      </section>

      {/* ══════════════════════ READY CTA ════════════════════════ */}
      <section className="bg-background py-10 px-6">
        <div className="max-w-4xl mx-auto">
          <div className="relative rounded-3xl overflow-hidden bg-black text-white text-center py-16 px-8">
            {/* purple glow */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="w-72 h-40 bg-primary blur-[80px] opacity-60 rounded-full" />
            </div>

            <div className="relative z-10">
              <h2 className="text-4xl md:text-5xl font-black leading-tight">
                READY TO LAUNCH
                <br />A CAMPAIGN?
              </h2>
              <p className="mt-5 text-sm text-inverse-muted max-w-xl mx-auto">
                If your fandom is already creating around your IP, the opportunity already exists.
                MOD helps you activate it safely, legally, and on your terms.
              </p>
              <p className="mt-5 font-bold tracking-widest text-sm">LAUNCH A CAMPAIGN</p>
              <Link href="/contact/sales">
                <Button className="mt-4 bg-primary hover:bg-primary-hover rounded-full px-8 flex items-center gap-2 mx-auto">
                  <CalendarCheck size={15} /> Book a Demo
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ══════════════════════ FAQ ════════════════════════ */}
      <section className="bg-background py-20 px-6">
        <div className="max-w-3xl mx-auto">
          <h2 className="text-4xl md:text-5xl font-black tracking-tight mb-10">
            FREQUENTLY ASKED QUESTIONS
          </h2>

          {[
            {
              question: 'How does MOD protect our intellectual property?',
              answer:
                "Every submission is screened against your brand guidelines using MOD's AI-powered review system. Nothing moves forward without your explicit approval, ensuring full IP control at every step.",
            },
            {
              question: 'What licensing options are available?',
              answer:
                'MOD supports flexible licensing structures. You define usage rights, royalty terms, and territory scope for each approved design before it goes to production.',
            },
            {
              question: 'How are royalties tracked and distributed?',
              answer:
                'Sales data is tracked transparently through the platform. Royalties are calculated automatically and distributed to artists on a defined schedule, with full visibility for your team.',
            },
            {
              question: 'Can MOD integrate with our existing systems?',
              answer:
                'MOD offers API access and integrations with common brand management and e-commerce platforms. Contact our team to discuss your specific technical requirements.',
            },
          ].map((faq, i) => (
            <FaqItem key={i} question={faq.question} answer={faq.answer} />
          ))}
        </div>
      </section>
    </main>
  );
}
