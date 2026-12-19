import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, ArrowRight } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Terms of Service — Anime Realm Tech Team Recruitment',
  description: 'Terms of use for the Anime Realm Tech Team Recruitment portal.',
};

export default function TermsOfServicePage() {
  return (
    <main className="min-h-screen bg-[#fbf1dc] text-[#2c221d] px-4 py-10 sm:px-6 sm:py-14">
      <div className="max-w-3xl mx-auto castle-stacked-shell castle-wing-B">
        <article className="bg-[#fffaf0] border-[3px] border-[#2c221d] overflow-hidden">
          <header className="bg-[#180c0d] text-[#fbf1dc] px-6 py-6 sm:px-8 border-b-[3px] border-[#2c221d]">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
              <span className="px-2.5 py-0.5 bg-[#f4b459] text-[#211613] border-2 border-[#fbf1dc] font-mono-tech text-[10px] font-bold uppercase tracking-[0.16em]">
                TERMS OF SERVICE
              </span>
              <span className="font-mono-tech text-[11px] text-[#edb8c4]">
                LAST UPDATED: DECEMBER 2026
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-4xl uppercase tracking-tight text-[#fff7e6]">
              ANIME REALM TECH TEAM RECRUITMENT
            </h1>
          </header>

          <div className="px-6 py-6 sm:px-8 sm:py-8 space-y-6 font-mono-tech text-xs sm:text-[13px] leading-relaxed text-[#2c221d]">
            <section className="space-y-2">
              <h2 className="font-display text-lg uppercase text-[#211613]">1. Purpose</h2>
              <p>
                This website (<strong>https://join-anime-realm.pages.dev</strong>) is the official
                recruitment portal for the <strong>Anime Realm Technical Team</strong>. By accessing
                or submitting an application through this site, you agree to these Terms of Service
                and our{' '}
                <Link href="/privacy" className="underline font-bold hover:text-[#c93828]">
                  Privacy Policy
                </Link>
                .
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-lg uppercase text-[#211613]">2. Eligibility</h2>
              <p>
                Submitting a recruitment application requires signing in with a valid, verified{' '}
                <code>@vitstudent.ac.in</code> Google account. Anyone may tour the 3D experience in
                Explore Mode without signing in, though Explore Mode does not submit or save
                applications.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-lg uppercase text-[#211613]">
                3. Original &amp; Accurate Submissions
              </h2>
              <p>
                Applicants agree to provide accurate identity details and write subjective responses
                in their own words. Submitting false information, impersonating another student, or
                attempting to abuse or disrupt the recruitment backend may result in
                disqualification.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-lg uppercase text-[#211613]">
                4. No Guarantee of Selection
              </h2>
              <p>
                Submitting an application enters your dossier for review by the Anime Realm
                Technical Team and does not guarantee selection or membership.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-lg uppercase text-[#211613]">5. Contact</h2>
              <p>
                Questions regarding recruitment or these terms may be sent to{' '}
                <strong>abhinavsriram7063@gmail.com</strong>.
              </p>
            </section>
          </div>

          <footer className="px-6 py-4 sm:px-8 bg-[#f2e2c4] border-t-[2.5px] border-[#2c221d] flex flex-wrap items-center justify-between gap-3 font-mono-tech text-xs font-bold uppercase tracking-[0.12em]">
            <Link
              href="/"
              className="px-4 py-2 bg-[#211613] hover:bg-[#c93828] text-[#fbf1dc] border-2 border-[#211613] transition-colors inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
              BACK TO PORTAL
            </Link>
            <Link
              href="/privacy"
              className="text-[#211613] underline underline-offset-4 hover:text-[#c93828] inline-flex items-center gap-1.5"
            >
              PRIVACY POLICY
              <ArrowRight className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
            </Link>
          </footer>
        </article>
      </div>
    </main>
  );
}
