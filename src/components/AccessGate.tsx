'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import {
  ALLOWED_GOOGLE_DOMAIN,
  IS_DEV_MODE,
  createDevOverrideUser,
  getGoogleClientId,
  loadGoogleGsiScript,
  validateVitCredential,
  type AuthUser,
} from '@/lib/auth';

export type AccessGateMode = 'phone-notice' | 'signin-gate' | 'signin-modal' | 'reauth-modal';

interface AccessGateProps {
  mode: AccessGateMode;
  onDismissPhoneNotice: () => void;
  onAuthenticated: (user: AuthUser) => void;
  onChooseExplore: () => void;
  onCloseModal?: () => void;
}

/** Crisp manga-ink desktop widescreen monitor icon with subtle mobile badge */
function DesktopExperienceIcon() {
  return (
    <div className="relative inline-flex items-center justify-center w-24 h-20 select-none">
      {/* Offset riso shadow block */}
      <div
        aria-hidden="true"
        className="absolute inset-x-2 top-2 bottom-4 bg-[#edb8c4] border-2 border-[#2c221d] translate-x-1.5 translate-y-1.5"
      />
      <svg
        viewBox="0 0 96 80"
        className="relative w-24 h-20 text-[#2c221d]"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        {/* Widescreen monitor bezel */}
        <rect x="8" y="8" width="76" height="50" rx="2" fill="#fbf1dc" stroke="#2c221d" strokeWidth="3.2" />
        {/* Inner viewport with subtle halftone corner accent */}
        <rect x="14" y="14" width="64" height="36" fill="#2c221d" />
        {/* Stylized 3D horizon / manga vanishing lines inside screen */}
        <path d="M14 42 L46 28 L78 42" stroke="#edb8c4" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M26 50 L46 31 L66 50" stroke="#f4b459" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="46" cy="24" r="3.5" fill="#fbf1dc" />
        {/* Monitor stand */}
        <path d="M40 58 L38 69 H54 L52 58" fill="#fbf1dc" stroke="#2c221d" strokeWidth="3" strokeLinejoin="round" />
        <line x1="28" y1="69" x2="64" y2="69" stroke="#2c221d" strokeWidth="3.5" strokeLinecap="round" />
        {/* Small vermilion aspect badge */}
        <rect x="64" y="42" width="24" height="16" fill="#c93828" stroke="#2c221d" strokeWidth="2.4" />
        <text
          x="76"
          y="53"
          textAnchor="middle"
          fill="#fbf1dc"
          fontSize="8.5"
          fontWeight="700"
          fontFamily="monospace"
        >
          16:9
        </text>
      </svg>
    </div>
  );
}

export default function AccessGate({
  mode,
  onDismissPhoneNotice,
  onAuthenticated,
  onChooseExplore,
  onCloseModal,
}: AccessGateProps) {
  const googleBtnHostRef = useRef<HTMLDivElement | null>(null);
  const [gsiReady, setGsiReady] = useState(false);
  const [gsiLoading, setGsiLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const clientId = getGoogleClientId();
  const isSignInView = mode !== 'phone-notice';
  const isModal = mode === 'signin-modal' || mode === 'reauth-modal';

  const handleCredentialResponse = useCallback(
    (response: { credential?: string }) => {
      if (!response || !response.credential) {
        setAuthError('Google sign-in did not return a credential. Please try again.');
        return;
      }

      const validation = validateVitCredential(response.credential);
      if (!validation.ok) {
        try {
          window.google?.accounts?.id?.disableAutoSelect();
        } catch {
          // ignore
        }
        setAuthError(validation.message);
        return;
      }

      setAuthError(null);
      onAuthenticated(validation.user);
    },
    [onAuthenticated]
  );

  useEffect(() => {
    if (!isSignInView) return;
    if (!clientId) {
      setGsiReady(false);
      setGsiLoading(false);
      return;
    }

    let cancelled = false;
    setGsiLoading(true);
    setAuthError(null);

    loadGoogleGsiScript()
      .then((googleId) => {
        if (cancelled) return;
        googleId.initialize({
          client_id: clientId,
          callback: handleCredentialResponse,
          hd: ALLOWED_GOOGLE_DOMAIN,
          auto_select: false,
          cancel_on_tap_outside: true,
          ux_mode: 'popup',
        });

        const host = googleBtnHostRef.current;
        if (host) {
          host.innerHTML = '';
          const targetWidth = Math.min(340, Math.max(240, host.clientWidth || 320));
          googleId.renderButton(host, {
            type: 'standard',
            theme: 'filled_black',
            size: 'large',
            text: mode === 'reauth-modal' ? 'continue_with' : 'signin_with',
            shape: 'rectangular',
            logo_alignment: 'left',
            width: targetWidth,
          });
        }
        setGsiReady(true);
      })
      .catch((err) => {
        if (cancelled) return;
        setAuthError(
          err instanceof Error
            ? err.message
            : 'Could not initialize Google Sign-In. Please reload or check your connection.'
        );
      })
      .finally(() => {
        if (!cancelled) setGsiLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [clientId, handleCredentialResponse, isSignInView, mode]);

  return (
    <div
      data-gate-overlay="true"
      role="dialog"
      aria-modal="true"
      aria-label={
        mode === 'phone-notice'
          ? 'Desktop experience recommendation'
          : 'Anime Realm Tech Team Sign In'
      }
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto ${
        isModal
          ? 'bg-[#12090b]/78 backdrop-blur-[5px]'
          : 'bg-[#fbf1dc]/92 backdrop-blur-[6px]'
      }`}
    >
      {/* Subtle riso paper halftone backdrop */}
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none pattern-halftone-ink opacity-45"
      />

      {/* PHASE 1: SLEEK DESKTOP RECOMMENDATION (PHONE / NARROW VIEWPORT) */}
      {mode === 'phone-notice' && (
        <div className="relative w-full max-w-[460px] castle-stacked-shell castle-wing-intro">
          <div className="relative bg-[#fbf1dc] text-[#2c221d] border-[3px] border-[#2c221d] overflow-hidden">
            {/* Dark ink masthead */}
            <div className="relative bg-[#211613] text-[#fbf1dc] px-5 py-3.5 border-b-[3px] border-[#2c221d] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="castle-hanko w-7 h-7 text-sm">画</span>
                <span className="font-mono-tech text-[10px] font-bold uppercase tracking-[0.18em] text-[#f4b459]">
                  VIEWPORT ADVISORY
                </span>
              </div>
              <span className="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[#edb8c4]">
                ANIME REALM
              </span>
            </div>

            <div className="px-6 py-7 text-center pattern-washi-lines">
              <div className="mb-4 flex justify-center">
                <DesktopExperienceIcon />
              </div>

              <div className="inline-block px-2.5 py-0.5 mb-3 bg-[#edb8c4] text-[#2c221d] border-2 border-[#2c221d] font-mono-tech text-[10px] font-bold uppercase tracking-[0.16em]">
                WIDER SCREEN RECOMMENDED
              </div>

              <h1 className="font-display text-2xl sm:text-3xl uppercase leading-[1.05] text-[#2c221d] mb-3">
                BEST EXPERIENCED ON DESKTOP
              </h1>

              <p className="font-mono-tech text-xs leading-relaxed text-[#4f3b31] max-w-sm mx-auto mb-6">
                Sakura Street &amp; the Infinity Castle are built as a full-bleed 3D WebGL world.
                For the sharpest visuals, smoother controls, and easier typing, switch to a laptop
                or wider screen.
              </p>

              <button
                type="button"
                onClick={onDismissPhoneNotice}
                className="w-full px-5 py-3 bg-[#211613] hover:bg-[#c93828] text-[#fbf1dc] border-[2.5px] border-[#2c221d] shadow-[4px_4px_0px_#c93828] font-display text-sm uppercase tracking-wider transition-colors active:translate-y-0.5 cursor-pointer inline-flex items-center justify-center gap-2"
              >
                CONTINUE ANYWAY
                <ArrowRight className="w-4 h-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PHASE 2 / MODAL: STRICT @vitstudent.ac.in GOOGLE SIGN-IN & EXPLORE MODE GATE */}
      {isSignInView && (
        <div className="relative w-full max-w-[520px] castle-stacked-shell castle-wing-A">
          <div className="relative bg-[#fbf1dc] text-[#2c221d] border-[3px] border-[#2c221d] overflow-hidden">
            {/* Poster Masthead with Viewfinder Brackets */}
            <div className="relative bg-[#180c0d] text-[#fbf1dc] px-5 py-5 sm:px-7 sm:py-6 border-b-[3px] border-[#2c221d] overflow-hidden">
              <div className="pattern-halftone-gold absolute inset-0 opacity-55 pointer-events-none" />
              <span aria-hidden="true" className="absolute top-2.5 left-2.5 w-3 h-3 border-t-2 border-l-2 border-[#f4b459]" />
              <span aria-hidden="true" className="absolute top-2.5 right-2.5 w-3 h-3 border-t-2 border-r-2 border-[#f4b459]" />
              <span aria-hidden="true" className="absolute bottom-2.5 left-2.5 w-3 h-3 border-b-2 border-l-2 border-[#f4b459]" />
              <span aria-hidden="true" className="absolute bottom-2.5 right-2.5 w-3 h-3 border-b-2 border-r-2 border-[#f4b459]" />

              <div className="relative z-10 flex items-start justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-2 px-2.5 py-0.5 bg-[#c93828] text-[#fff8eb] border-2 border-[#fbf1dc] font-mono-tech text-[10px] font-bold uppercase tracking-[0.16em] mb-2.5">
                    <span>
                      {mode === 'reauth-modal'
                        ? '[ SESSION REFRESH ]'
                        : '[ RECRUITMENT ACCESS ]'}
                    </span>
                  </div>
                  <h1 className="font-display text-2xl sm:text-3xl uppercase leading-[1.04] text-[#fff7e6]">
                    ANIME REALM
                    <span className="block text-[#f4b459]">TECH TEAM PORTAL</span>
                  </h1>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="castle-hanko w-10 h-10 text-lg">門</span>
                  {isModal && onCloseModal && (
                    <button
                      type="button"
                      onClick={onCloseModal}
                      aria-label="Close sign-in dialog"
                      className="w-9 h-9 bg-[#fbf1dc] hover:bg-[#edb8c4] text-[#211613] border-2 border-[#211613] font-mono-tech text-base font-bold flex items-center justify-center cursor-pointer"
                    >
                      ×
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Body */}
            <div className="px-5 py-5 sm:px-7 sm:py-6 pattern-washi-lines">
              <p className="font-mono-tech text-xs sm:text-[13px] leading-relaxed text-[#3a2a23] mb-4">
                {mode === 'reauth-modal'
                  ? 'Your Google sign-in token expired. Sign back in with your VIT account to sync your saved answers to the sheet—none of your local progress was lost.'
                  : 'Sign in with your VIT student Google account to unlock the recruitment questionnaire and automatically save your progress across sessions.'}
              </p>

              {/* Required Domain Chip */}
              <div className="mb-4 px-3 py-2 bg-[#fff9ec] border-2 border-[#2c221d] flex flex-wrap items-center justify-between gap-2 font-mono-tech text-[11px]">
                <span className="text-[#694d40] uppercase tracking-[0.12em] font-bold">
                  REQUIRED DOMAIN
                </span>
                <span className="px-2 py-0.5 bg-[#211613] text-[#f4b459] font-bold">
                  @{ALLOWED_GOOGLE_DOMAIN}
                </span>
              </div>

              {/* Google Identity Services Button Mount */}
              <div className="mb-3 flex flex-col items-center justify-center min-h-[52px] px-3 py-3 bg-[#fffaf0] border-2 border-dashed border-[#2c221d]/45">
                {clientId ? (
                  <>
                    <div ref={googleBtnHostRef} className="w-full flex justify-center" />
                    {gsiLoading && !gsiReady && (
                      <span className="font-mono-tech text-[11px] uppercase tracking-[0.14em] text-[#694d40]">
                        LOADING GOOGLE SIGN-IN...
                      </span>
                    )}
                  </>
                ) : (
                  <div className="text-center font-mono-tech text-[11px] leading-relaxed text-[#8e2d20]">
                    <p className="font-bold uppercase tracking-[0.12em] mb-1">
                      GOOGLE CLIENT ID NOT CONFIGURED
                    </p>
                    <p className="text-[#5a3d31]">
                      Set <code className="px-1 bg-[#f1e1c2]">NEXT_PUBLIC_GOOGLE_CLIENT_ID</code> in{' '}
                      <code className="px-1 bg-[#f1e1c2]">.env.local</code> (see{' '}
                      <code className="px-1 bg-[#f1e1c2]">DEPLOYMENT.md</code>).
                    </p>
                  </div>
                )}
              </div>

              {authError && (
                <div
                  role="alert"
                  className="mb-4 px-3.5 py-2.5 bg-[#c93828] text-[#fff8eb] border-2 border-[#211613] shadow-[3px_3px_0px_#211613] font-mono-tech text-xs leading-relaxed"
                >
                  {authError}
                </div>
              )}

              {/* DEV-ONLY OVERRIDE: Unlocks full questionnaire locally without .env or Sheets linking */}
              {IS_DEV_MODE && (
                <div className="mb-4 p-3 bg-[#fff3d6] border-2 border-[#c93828] shadow-[3px_3px_0px_#211613]">
                  <div className="flex items-center justify-between gap-2 mb-2 font-mono-tech text-[10px] font-bold uppercase tracking-[0.14em] text-[#8e2d20]">
                    <span>[ DEV SERVER ONLY ]</span>
                    <span>NO .ENV · NO SHEETS</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onAuthenticated(createDevOverrideUser())}
                    className="w-full px-4 py-2.5 bg-[#c93828] hover:bg-[#e0462e] text-[#fff8eb] border-2 border-[#211613] shadow-[3px_3px_0px_#211613] font-mono-tech text-xs font-bold uppercase tracking-[0.14em] transition-colors active:translate-y-0.5 cursor-pointer inline-flex items-center justify-center gap-2"
                  >
                    DEV OVERRIDE: OPEN FULL QUESTIONNAIRE
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
                  </button>
                </div>
              )}

              {/* Explore Mode Divider & Secondary Action */}
              {mode !== 'reauth-modal' && (
                <div className="mt-5 pt-4 border-t-2 border-dashed border-[#2c221d]/25">
                  <div className="flex items-center justify-between gap-2 mb-2.5 font-mono-tech text-[10px] uppercase tracking-[0.16em] text-[#6c4f41]">
                    <span>JUST LOOKING AROUND?</span>
                    <span className="text-[#c93828] font-bold">NO APPLICATION SAVED</span>
                  </div>

                  {mode === 'signin-modal' && onCloseModal ? (
                    <button
                      type="button"
                      onClick={onCloseModal}
                      className="w-full px-4 py-2.5 bg-[#fff9ec] hover:bg-[#edb8c4]/45 text-[#2c221d] border-2 border-[#2c221d] shadow-[3px_3px_0px_#2c221d] font-mono-tech text-xs font-bold uppercase tracking-[0.14em] transition-colors cursor-pointer"
                    >
                      RETURN TO EXPLORE MODE
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onChooseExplore}
                      className="w-full px-4 py-2.5 bg-[#fff9ec] hover:bg-[#edb8c4]/55 text-[#2c221d] border-2 border-[#2c221d] shadow-[3px_3px_0px_#2c221d] font-mono-tech text-xs font-bold uppercase tracking-[0.14em] transition-colors active:translate-y-0.5 cursor-pointer inline-flex items-center justify-center gap-2"
                    >
                      EXPLORE SITE WITHOUT SIGNING IN
                      <ArrowRight className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
                    </button>
                  )}

                  <p className="mt-2 font-mono-tech text-[10.5px] leading-relaxed text-[#6c5244] text-center">
                    Explore mode lets you tour Sakura Street &amp; the 3D Infinity Castle with the
                    questionnaire removed. You can sign in anytime to apply.
                  </p>
                </div>
              )}

              <div className="mt-4 pt-3 border-t border-[#2c221d]/15 flex items-center justify-center gap-3 font-mono-tech text-[10px] uppercase tracking-[0.12em] text-[#6c5244]">
                <a href="/privacy" className="underline underline-offset-2 hover:text-[#c93828]">
                  Privacy Policy
                </a>
                <span aria-hidden="true">·</span>
                <a href="/tos" className="underline underline-offset-2 hover:text-[#c93828]">
                  Terms of Service
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
