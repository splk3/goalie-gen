import * as React from "react";
import { withPrefix, useStaticQuery, graphql } from "gatsby";

interface SeoProps {
  title?: string;
  description?: string;
  noIndex?: boolean;
}

/**
 * Seo component that handles metadata for a page
 * This component should be used as a child of the Head export in a page component
 * @param {Object} props - Component props
 * @param {string} props.title - Page title (default: "Goalie Gen")
 * @param {string} props.description - Page description
 * @param {boolean} [props.noIndex] - Whether to instruct search engines not to index this page
 */
export default function Seo({
  title = "Goalie Gen - Development Plans",
  description = "Generate customized goaltending development plans for youth ice hockey teams and clubs",
  noIndex = false,
}: SeoProps) {
  // Get site URL from gatsby-config.ts siteMetadata
  const data = useStaticQuery(graphql`
    query {
      site {
        siteMetadata {
          siteUrl
        }
      }
    }
  `);

  // For social media, we need absolute URLs including the site URL
  const siteUrl = data.site.siteMetadata.siteUrl;
  const imagePathWithPrefix = withPrefix("/images/logos/share-preview.png");
  const socialImageUrl = new URL(imagePathWithPrefix, siteUrl).toString();

  return (
    <>
      <html lang="en" />
      <title>{title}</title>
      <meta name="description" content={description} />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      {noIndex && <meta name="robots" content="noindex, nofollow" />}

      {/* Open Graph / Social Media */}
      <meta property="og:type" content="website" />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      <meta property="og:image" content={socialImageUrl} />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta property="og:image:alt" content="Goalie Gen" />

      {/* Twitter */}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={title} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={socialImageUrl} />
      <meta name="twitter:image:alt" content="Goalie Gen" />

      {/* Theme color */}
      <meta name="theme-color" content="#00205B" />
    </>
  );
}
