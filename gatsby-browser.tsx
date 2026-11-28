import * as React from "react";
import type { GatsbyBrowser } from "gatsby";
import "./src/styles/global.css";
import AppProviders from "./src/components/AppProviders";

/**
 * Wraps the Gatsby root element with shared application context providers.
 */
export const wrapRootElement: GatsbyBrowser["wrapRootElement"] = ({ element }) => {
  return <AppProviders>{element}</AppProviders>;
};
