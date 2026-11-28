import * as React from "react";
import { AuthProvider } from "../context/AuthContext";
import { DrillEngagementProvider } from "../context/DrillEngagementContext";
import AuthModal from "./AuthModal";

interface AppProvidersProps {
  children: React.ReactNode;
}

/**
 * Wraps the application root with authentication state, drill engagement state,
 * and the global authentication modal.
 */
export default function AppProviders({ children }: AppProvidersProps) {
  return (
    <AuthProvider>
      <DrillEngagementProvider>
        {children}
        <AuthModal />
      </DrillEngagementProvider>
    </AuthProvider>
  );
}
