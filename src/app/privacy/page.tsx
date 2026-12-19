import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, ArrowRight } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Privacy Policy — Anime Realm Tech Team Recruitment',
  description:
    'How Anime Realm Tech Team Recruitment collects, uses, stores, and protects Google account and application data.',
};

export default function PrivacyPolicyPage() {
  return (
    <main className="min-h-screen bg-[#fbf1dc] text-[#2c221d] px-4 py-10 sm:px-6 sm:py-14">
      <div className="max-w-3xl mx-auto castle-stacked-shell castle-wing-A">
        <article className="bg-[#fffaf0] border-[3px] border-[#2c221d] overflow-hidden">
          <header className="bg-[#180c0d] text-[#fbf1dc] px-6 py-6 sm:px-8 border-b-[3px] border-[#2c221d]">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
              <span className="px-2.5 py-0.5 bg-[#c93828] text-[#fff8eb] border-2 border-[#fbf1dc] font-mono-tech text-[10px] font-bold uppercase tracking-[0.16em]">
                PRIVACY POLICY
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
              <h2 className="font-display text-lg uppercase text-[#211613]">1. Overview</h2>
              <p>
                This Privacy Policy explains how the <strong>Anime Realm Technical Team</strong>{' '}
                (&ldquo;Anime Realm&rdquo;, &ldquo;we&rdquo;, &ldquo;our&rdquo;) collects, uses, and
                protects information submitted through the Anime Realm Tech Team Recruitment portal
                at <strong>https://join-anime-realm.pages.dev</strong>.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-lg uppercase text-[#211613]">
                2. Google User Data We Access
              </h2>
              <p>
                When you sign in using <strong>Google Sign-In</strong>, we request only basic
                identity scopes (<code>openid</code>, <code>email</code>, and <code>profile</code>)
                to receive:
              </p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong>Verified VIT Student Email Address</strong> (restricted strictly to{' '}
                  <code>@vitstudent.ac.in</code> accounts) to verify applicant eligibility and
                  prevent duplicate or impersonated submissions.
                </li>
                <li>
                  <strong>Display Name</strong> (and basic profile metadata) to pre-fill your
                  application header and display your signed-in state.
                </li>
              </ul>
              <p>
                We do <strong>not</strong> request access to your Google Drive, Gmail, Contacts,
                Calendar, or any other Google Workspace data.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-lg uppercase text-[#211613]">
                3. Application &amp; Form Data We Collect
              </h2>
              <p>
                If you choose to apply (rather than using Explore Mode), we collect the information
                you voluntarily enter into the recruitment questionnaire:
              </p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  Personal details: full name, university registration number, year and branch,
                  contact email, phone number, and optional GitHub, LinkedIn, or portfolio links.
                </li>
                <li>
                  Technical background and responses to problem-solving and collaboration prompts.
                </li>
                <li>
                  Basic submission integrity metadata (such as timestamps and whether subjective
                  answers were typed or pasted) to help reviewers evaluate applications fairly.
                </li>
              </ul>
              <p>
                Visitors using <strong>Explore Mode</strong> without signing in do not transmit any
                personal or application data to our servers.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-lg uppercase text-[#211613]">
                4. How We Use &amp; Store Your Data
              </h2>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong>Recruitment Evaluation:</strong> Your responses are used solely to review
                  your application for the Anime Realm Technical Team and contact shortlisted
                  candidates.
                </li>
                <li>
                  <strong>Draft Saving:</strong> In-progress answers are saved locally in your
                  browser&apos;s <code>localStorage</code> and synced to a private Google Sheet
                  owned by the Anime Realm Technical Team via Google Apps Script so you can resume
                  across sessions.
                </li>
                <li>
                  <strong>No Selling or Third-Party Sharing:</strong> We never sell, rent, or share
                  your personal data or Google user data with third-party advertisers, data brokers,
                  or external organizations. Access to the recruitment Google Sheet is restricted
                  exclusively to core Anime Realm Technical Team reviewers.
                </li>
                <li>
                  <strong>Google API Limited Use:</strong> Our use of information received from
                  Google APIs adheres to the Google API Services User Data Policy, including the
                  Limited Use requirements.
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-lg uppercase text-[#211613]">
                5. Data Retention &amp; Deletion
              </h2>
              <p>
                Application records are retained only for the duration of the current recruitment
                cycle and subsequent onboarding. You may update your submitted answers through the
                portal while recruitment is open, or request complete deletion of your application
                record at any time by contacting the Anime Realm Technical Team at{' '}
                <strong>abhinavsriram7063@gmail.com</strong> from your{' '}
                <code>@vitstudent.ac.in</code> email address.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-lg uppercase text-[#211613]">6. Security</h2>
              <p>
                Every sync and submission request verifies your cryptographic Google ID token
                server-side before reading or writing your row in the private Google Sheet, and all
                traffic is encrypted over HTTPS.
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
              href="/tos"
              className="text-[#211613] underline underline-offset-4 hover:text-[#c93828] inline-flex items-center gap-1.5"
            >
              TERMS OF SERVICE
              <ArrowRight className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
            </Link>
          </footer>
        </article>
      </div>
    </main>
  );
}
