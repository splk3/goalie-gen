import * as React from "react";
import { Link } from "gatsby";
import Modal from "./Modal";

export default function TermsPopup() {
  const [isOpen, setIsOpen] = React.useState<boolean>(false);
  const triggerRef = React.useRef<HTMLButtonElement>(null);

  const openTerms = () => setIsOpen(true);
  const closeTerms = () => setIsOpen(false);

  // Handle Escape key to close modal
  React.useEffect(() => {
    if (!isOpen) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeTerms();
      }
    };
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("keydown", handleEscape);
    };
  }, [isOpen]);

  return (
    <>
      <button
        ref={triggerRef}
        onClick={openTerms}
        className="inline-flex items-center justify-center rounded-md border border-white/40 bg-transparent px-3 py-1.5 text-sm font-medium text-white/90 transition-colors hover:bg-white/10 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80 focus-visible:ring-offset-2 focus-visible:ring-offset-usa-blue dark:border-gray-500 dark:text-gray-300 dark:hover:bg-gray-700 dark:hover:text-white dark:focus-visible:ring-offset-gray-800"
      >
        Terms of Use
      </button>

      <Modal
        isOpen={isOpen}
        labelledBy="terms-heading"
        className="max-w-3xl w-full"
        triggerRef={triggerRef}
      >
        {/* Non-scrolling header */}
        <div className="px-8 pt-8 pb-4 flex-shrink-0">
          <h2
            id="terms-heading"
            className="text-3xl font-bold text-usa-blue dark:text-blue-400 mb-2"
          >
            Terms of Use
          </h2>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Effective Date: November 27, 2026
          </p>
        </div>

        {/* Scrollable content — the close button below is always visible */}
        <div className="px-8 pr-4 overflow-y-auto flex-1 min-h-0 space-y-6 text-gray-700 dark:text-gray-300">
          {/* Acceptance of Terms */}
          <section>
            <h3 className="text-xl font-semibold text-usa-blue dark:text-blue-400 mb-3">
              1. Acceptance of Terms
            </h3>
            <p className="mb-2">
              By accessing and using Goalie Gen (the &quot;Site&quot;), you acknowledge that you
              have read, understood, and agree to be bound by these Terms of Use. Your use of the
              Site constitutes your acceptance of these terms. If you do not agree to these terms,
              please do not use the Site.
            </p>
          </section>

          {/* Informational Purpose */}
          <section>
            <h3 className="text-xl font-semibold text-usa-blue dark:text-blue-400 mb-3">
              2. Informational Purpose
            </h3>
            <p className="mb-2">
              The Site provides informational content, tools, and resources related to youth ice
              hockey goaltending development. All content, plans, drills, and materials are provided
              for educational and informational purposes only.
            </p>
          </section>

          {/* User Responsibility */}
          <section>
            <h3 className="text-xl font-semibold text-usa-blue dark:text-blue-400 mb-3">
              3. User Responsibility
            </h3>
            <p className="mb-2">
              <strong className="text-usa-red dark:text-red-400">
                YOU ARE SOLELY RESPONSIBLE FOR YOUR USE OF THE SITE AND ALL INFORMATION, PLANS, AND
                RESOURCES OBTAINED FROM IT.
              </strong>
            </p>
            <p className="mb-2">You acknowledge and agree that:</p>
            <ul className="list-disc pl-6 space-y-2">
              <li>
                You must review all resources, plans, drills, and materials for accuracy,
                appropriateness, and safety before implementation.
              </li>
              <li>
                You are responsible for verifying that any training plans or drills are appropriate
                for the skill level, age, and physical condition of participants.
              </li>
              <li>
                You should consult with qualified hockey coaches, trainers, and medical
                professionals before implementing any training programs.
              </li>
              <li>You assume all risks associated with the use of information from this Site.</li>
              <li>
                The Site operators are not responsible for any injuries, damages, or losses that may
                result from your use or misuse of the information provided.
              </li>
            </ul>
          </section>

          {/* No Professional Advice */}
          <section>
            <h3 className="text-xl font-semibold text-usa-blue dark:text-blue-400 mb-3">
              4. No Professional Advice
            </h3>
            <p className="mb-2">
              The content on this Site does not constitute professional coaching, medical, or legal
              advice. The Site is not a substitute for professional consultation with qualified
              coaches, trainers, or medical professionals. Always seek the advice of qualified
              professionals regarding athletic training, injury prevention, and player development.
            </p>
          </section>

          {/* As-Is and As-Available */}
          <section>
            <h3 className="text-xl font-semibold text-usa-blue dark:text-blue-400 mb-3">
              5. &quot;As-Is&quot; and &quot;As-Available&quot; Basis
            </h3>
            <p className="mb-2">
              The Site and all content, materials, and tools are provided on an &quot;AS-IS&quot;
              and &quot;AS-AVAILABLE&quot; basis without warranties of any kind, either express or
              implied. We do not warrant that:
            </p>
            <ul className="list-disc pl-6 space-y-2">
              <li>The Site will be uninterrupted, secure, or error-free</li>
              <li>The information provided will be accurate, complete, or current</li>
              <li>Any defects or errors will be corrected</li>
              <li>The Site or its content will meet your specific requirements</li>
            </ul>
          </section>

          {/* Limitation of Liability */}
          <section>
            <h3 className="text-xl font-semibold text-usa-blue dark:text-blue-400 mb-3">
              6. Limitation of Liability
            </h3>
            <p className="mb-2">
              TO THE FULLEST EXTENT PERMITTED BY LAW, THE SITE OPERATORS SHALL NOT BE LIABLE FOR ANY
              INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES, OR ANY LOSS OF
              PROFITS OR REVENUES, WHETHER INCURRED DIRECTLY OR INDIRECTLY, OR ANY LOSS OF DATA,
              USE, GOODWILL, OR OTHER INTANGIBLE LOSSES RESULTING FROM YOUR USE OF THE SITE OR ANY
              CONTENT OBTAINED FROM THE SITE.
            </p>
          </section>

          {/* User Conduct */}
          <section>
            <h3 className="text-xl font-semibold text-usa-blue dark:text-blue-400 mb-3">
              7. User Conduct
            </h3>
            <p className="mb-2">
              You agree to use the Site only for lawful purposes and in a manner that does not
              infringe the rights of, restrict, or inhibit anyone else&apos;s use and enjoyment of
              the Site. You may not use the Site in any way that could damage, disable, overburden,
              or impair the Site or interfere with any other party&apos;s use of the Site.
            </p>
          </section>

          {/* Intellectual Property */}
          <section>
            <h3 className="text-xl font-semibold text-usa-blue dark:text-blue-400 mb-3">
              8. Intellectual Property
            </h3>
            <p className="mb-2">
              All content on this Site, including but not limited to text, graphics, logos, images,
              and software, is the property of Patrick Boyle, Katie Jablynski, and James Kujawski
              and of their respective content suppliers. This content is protected by copyright and
              other intellectual property laws. The content is provided for your personal,
              non-commercial use only.
            </p>
          </section>

          {/* Privacy Policy */}
          <section>
            <h3 className="text-xl font-semibold text-usa-blue dark:text-blue-400 mb-3">
              9. Privacy Policy
            </h3>
            <p className="mb-3">Your use of the Site is also governed by our privacy practices:</p>
            <div className="space-y-4">
              <div className="bg-gray-100 dark:bg-gray-700 p-4 rounded-lg">
                <h4 className="font-semibold mb-2">Anonymous Site Analytics</h4>
                <p className="mb-2">
                  Site usage is tracked for analytics and diagnostic purposes to help improve the
                  Site. Information such as team names and plan settings may be collected, but no
                  individual player or goalie names, contact details, or other direct personal
                  identifiers are recorded in site analytics.
                </p>
                <p className="mb-2">We use this anonymous information solely to:</p>
                <ul className="list-disc pl-6 space-y-1">
                  <li>Improve site functionality and user experience</li>
                  <li>Understand how users interact with our tools and resources</li>
                  <li>Identify and fix technical issues</li>
                  <li>Generate aggregate statistics about site usage</li>
                </ul>
              </div>

              <div className="bg-gray-100 dark:bg-gray-700 p-4 rounded-lg">
                <h4 className="font-semibold mb-2">Optional User Accounts (Powered by Supabase)</h4>
                <p className="mb-2">
                  Goalie Gen offers optional user accounts powered by Supabase so you can save
                  favorite drills, rate drills, and maintain a profile. All plan generators and
                  drill pages remain usable without creating an account.
                </p>
                <ul className="list-disc pl-6 space-y-1.5">
                  <li>
                    <strong>Account Information:</strong> If you choose to create an account, we
                    store your email address, optional display name, selected role(s), optional club
                    or team name, saved favorite drills, and drill ratings.
                  </li>
                  <li>
                    <strong>Minimum Age (13+):</strong> User accounts are intended for individuals
                    who are at least 13 years old. Parents or coaches may create and manage an
                    account on behalf of younger goalies.
                  </li>
                  <li>
                    <strong>Profile Privacy &amp; Aggregate Metrics:</strong> Your profile
                    information and saved favorites are private to your account. Aggregate drill
                    ratings and favorite counts displayed on drill pages show no personal
                    attribution.
                  </li>
                  <li>
                    <strong>Permanent Account Deletion:</strong> You can permanently delete your
                    account and all associated profile, favorites, and ratings data at any time from{" "}
                    <Link
                      to="/profile"
                      onClick={closeTerms}
                      className="text-usa-blue dark:text-blue-400 underline hover:no-underline"
                    >
                      /profile
                    </Link>
                    .
                  </li>
                </ul>
                <p className="mt-2">
                  We do not sell, rent, or share your information with third parties for marketing
                  purposes.
                </p>
              </div>
            </div>
          </section>

          {/* Changes to Terms */}
          <section>
            <h3 className="text-xl font-semibold text-usa-blue dark:text-blue-400 mb-3">
              10. Changes to Terms
            </h3>
            <p className="mb-2">
              We reserve the right to modify these Terms of Use at any time. Any changes will be
              effective immediately upon posting to the Site. Your continued use of the Site after
              any such changes constitutes your acceptance of the new Terms of Use.
            </p>
          </section>

          {/* Contact Information */}
          <section>
            <h3 className="text-xl font-semibold text-usa-blue dark:text-blue-400 mb-3">
              11. Contact Information
            </h3>
            <p className="mb-2">
              If you have any questions about these Terms of Use, please contact us through the
              GitHub repository at{" "}
              <a
                href="https://github.com/splk3/goalie-gen"
                target="_blank"
                rel="noopener noreferrer"
                className="text-usa-blue dark:text-blue-400 hover:underline"
              >
                https://github.com/splk3/goalie-gen
              </a>
              .
            </p>
          </section>
        </div>

        {/* Non-scrolling footer — always visible */}
        <div className="px-8 py-6 flex justify-end flex-shrink-0">
          <button
            onClick={closeTerms}
            className="bg-usa-blue hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-700 text-white font-bold py-3 px-8 rounded-lg transition-colors"
          >
            Close
          </button>
        </div>
      </Modal>
    </>
  );
}
