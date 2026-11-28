/**
 * Implement Gatsby's SSR (Server Side Rendering) APIs in this file.
 *
 * See: https://www.gatsbyjs.com/docs/reference/config-files/gatsby-ssr/
 */

import * as React from "react";
import type { GatsbySSR } from "gatsby";
import AppProviders from "./src/components/AppProviders";

/**
 * Add Google Analytics to every page
 */
export const onRenderBody: GatsbySSR["onRenderBody"] = ({
  setHeadComponents,
  setPreBodyComponents,
}) => {
  setHeadComponents([
    <script key="gtag-js" async src="https://www.googletagmanager.com/gtag/js?id=G-SBH602WP1Z" />,
    <script
      key="gtag-config"
      dangerouslySetInnerHTML={{
        __html: `
          window.dataLayer = window.dataLayer || [];
          function gtag(){dataLayer.push(arguments);}
          gtag('js', new Date());
          gtag('config', 'G-SBH602WP1Z');
        `,
      }}
    />,
  ]);

  // Inline script to apply saved dark mode preference before React hydration,
  // preventing a flash of light content for returning dark-mode users.
  setPreBodyComponents([
    <script
      key="theme-init"
      dangerouslySetInnerHTML={{
        __html: `
          (function() {
            try {
              if (localStorage.getItem('theme') === 'dark') {
                document.documentElement.classList.add('dark');
              }
            } catch (e) {}
          })();
        `,
      }}
    />,
  ]);
};

/**
 * Wraps the Gatsby root element with shared application context providers during SSR.
 */
export const wrapRootElement: GatsbySSR["wrapRootElement"] = ({ element }) => {
  return <AppProviders>{element}</AppProviders>;
};
