import * as React from "react";
import { useStaticQuery, graphql, navigate } from "gatsby";
import Logo from "./Logo";
import Modal from "./Modal";
import { trackEvent } from "../utils/analytics";
import { useAuth } from "../context/AuthContext";
import { useDrillEngagement } from "../context/DrillEngagementContext";
import {
  DEFAULT_FILTER_STATE,
  SPACE_AVAILABLE_VALUES,
  useDrillFilters,
  type FilterCategory,
  type FilterState,
} from "../hooks/useDrillFilters";

interface DrillNode {
  slug: string;
  name: string;
  tags: {
    team_drill?: string;
    age_level?: string[];
    fundamental_skill?: string[];
    skating_skill?: string[];
    equipment?: string[];
    space_required?: string[];
  };
}

const POPUP_FILTER_DEFAULTS: FilterState = {
  ...DEFAULT_FILTER_STATE,
  team_drill: ["no"],
  equipment: ["none"],
};

const POPUP_FILTER_CATEGORIES: FilterCategory[] = [
  "age_level",
  "fundamental_skill",
  "skating_skill",
  "space_required",
];

interface INeedADrillButtonProps {
  className?: string;
}

export default function INeedADrillButton({ className }: INeedADrillButtonProps = {}) {
  const data = useStaticQuery(graphql`
    query AllDrillsForButton {
      allDrill {
        nodes {
          slug
          name
          tags {
            team_drill
            age_level
            fundamental_skill
            skating_skill
            equipment
            space_required
          }
        }
      }
    }
  `);

  const drills: DrillNode[] = data.allDrill.nodes;
  const { isConfigured, isAuthenticated, user } = useAuth();
  const { favoriteSlugs } = useDrillEngagement();

  const [showModal, setShowModal] = React.useState<boolean>(false);
  const [openDropdown, setOpenDropdown] = React.useState<string | null>(null);
  const [favoritesOnly, setFavoritesOnly] = React.useState<boolean>(false);
  const dropdownRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const prevUserRef = React.useRef(user);

  React.useEffect(() => {
    if (!isAuthenticated || (prevUserRef.current && !user)) {
      setFavoritesOnly(false);
    }
    prevUserRef.current = user;
  }, [user, isAuthenticated]);

  // Use the shared drill filtering hook
  const {
    selectedFilters,
    tagCategories,
    filteredDrills,
    toggleFilter,
    setSelectedFilters,
    removeFilter,
    resetFilters,
    formatTagName,
    formatTagValue,
    activeFilters,
  } = useDrillFilters(drills, POPUP_FILTER_DEFAULTS, {
    defaultFilters: POPUP_FILTER_DEFAULTS,
    spaceMatching: "capacity",
  });
  const visibleActiveFilters = activeFilters.filter(
    ({ category, value }) => category !== "equipment" || value !== "none"
  );

  const availableDrills = React.useMemo(
    () =>
      favoritesOnly && isAuthenticated
        ? filteredDrills.filter((drill) => favoriteSlugs.has(drill.slug))
        : filteredDrills,
    [favoritesOnly, filteredDrills, favoriteSlugs, isAuthenticated]
  );

  // Close dropdown when clicking outside
  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setOpenDropdown(null);
      }
    };

    if (openDropdown) {
      document.addEventListener("mousedown", handleClickOutside);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [openDropdown]);

  const getDrill = () => {
    if (availableDrills.length === 0) {
      alert("No drills match the selected filters. Please adjust your filters and try again.");
      return;
    }

    // Select a random drill from available drills
    const randomIndex = Math.floor(Math.random() * availableDrills.length);
    const selectedDrill = availableDrills[randomIndex];

    // Extract filter values for analytics
    const ageGroup = selectedFilters.age_level?.[0] || "";
    const skillLevel = selectedFilters.skill_level?.[0] || "";

    // Track event (reusing download_drill event type for consistency)
    trackEvent("download_drill", {
      drill_name: selectedDrill.name,
      drill_slug: selectedDrill.slug,
      age_group: ageGroup,
      skill_level: skillLevel,
      source_page: "i_need_a_drill",
    });

    // Navigate to the drill page
    navigate(`/drills/${selectedDrill.slug}`);
  };

  const handleResetFilters = React.useCallback(() => {
    resetFilters();
    setFavoritesOnly(false);
  }, [resetFilters]);

  const handleClose = React.useCallback(() => {
    setShowModal(false);
    setOpenDropdown(null);
    handleResetFilters();
  }, [handleResetFilters]);

  // Close modal when Escape key is pressed
  React.useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && showModal) {
        handleClose();
      }
    };

    if (showModal) {
      document.addEventListener("keydown", handleEscape);
      return () => document.removeEventListener("keydown", handleEscape);
    }
  }, [showModal, handleClose]);

  return (
    <>
      <button
        type="button"
        ref={triggerRef}
        onClick={() => setShowModal(true)}
        className={[
          "inline-flex items-center justify-center rounded-md bg-white dark:bg-gray-800",
          "hover:bg-gray-100 dark:hover:bg-gray-700 px-6 py-3 text-lg font-semibold",
          "text-usa-blue dark:text-blue-400 transition-colors",
          className ?? "",
        ].join(" ")}
      >
        I Need a Drill!
      </button>

      <Modal
        isOpen={showModal}
        labelledBy="drill-modal-title"
        className="max-w-2xl w-full"
        triggerRef={triggerRef}
      >
        {/* Scrollable content */}
        <div className="p-8 overflow-y-auto flex-1 min-h-0">
          <div className="flex items-center gap-4 mb-6">
            <Logo variant="alt" format="png" width={80} height={80} className="dark-mode-aware" />
            <h2
              id="drill-modal-title"
              className="text-2xl font-bold text-usa-blue dark:text-blue-400"
            >
              Find a Drill
            </h2>
          </div>

          <div className="mb-6 space-y-2 text-gray-700 dark:text-gray-300">
            <p className="font-semibold">
              Use the filters below to find a drill for your goalie - FAST!
            </p>
            <p>Drills require only 10-15 minutes of practice time.</p>
            <p>The only equipment needed is a net and pucks.</p>
            <p className="text-sm italic">
              Tip: If you don&apos;t have a net available, use a side wall!
            </p>
          </div>

          <div ref={dropdownRef}>
            {/* Drill Type radio buttons */}
            <fieldset className="mb-6">
              <legend className="font-semibold text-gray-900 dark:text-gray-100 mb-2">
                Drill Type
              </legend>
              <div className="grid md:grid-cols-2 gap-3">
                {[
                  { value: "no", label: "Drill for Goalies Only" },
                  { value: "yes", label: "Drill for Whole Team" },
                ].map(({ value, label }) => {
                  const isSelected = selectedFilters.team_drill.includes(value);

                  return (
                    <label
                      key={value}
                      className={[
                        "flex items-center gap-3 rounded-lg border-2 px-4 py-4",
                        "font-semibold cursor-pointer transition-colors",
                        isSelected
                          ? "bg-usa-blue border-usa-blue text-white dark:bg-blue-600 dark:border-blue-600"
                          : "bg-gray-200 border-gray-300 text-gray-600 hover:bg-gray-300 dark:bg-gray-700 dark:border-gray-600 dark:text-gray-400 dark:hover:bg-gray-600",
                      ].join(" ")}
                    >
                      <input
                        type="radio"
                        name="team-drill-filter"
                        value={value}
                        checked={isSelected}
                        onChange={() =>
                          setSelectedFilters((previous) => ({
                            ...previous,
                            team_drill: [value],
                          }))
                        }
                        className={[
                          "h-5 w-5 appearance-none rounded-full border-2 transition-colors",
                          isSelected
                            ? "border-white bg-usa-blue checked:bg-usa-blue dark:bg-blue-600 dark:checked:bg-blue-600"
                            : "border-current bg-transparent checked:bg-current",
                        ].join(" ")}
                      />
                      <span>{label}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <h3 className="font-semibold text-gray-900 dark:text-gray-100 mb-2">Drill Options</h3>

            {/* Filter Dropdowns */}
            <div className="grid md:grid-cols-2 gap-4 mb-6">
              {POPUP_FILTER_CATEGORIES.map((category) => {
                const values = tagCategories[category];
                if (values.length === 0) return null;
                const dropdownId = `filter-${category}-menu`;
                const displayValues =
                  category === "space_required"
                    ? SPACE_AVAILABLE_VALUES.filter((value) => values.includes(value))
                    : values;

                return (
                  <div key={category} className="relative">
                    <button
                      type="button"
                      onClick={() => setOpenDropdown(openDropdown === category ? null : category)}
                      className="w-full bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-gray-100 px-4 py-2 rounded border border-gray-300 dark:border-gray-600 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors text-left flex justify-between items-center"
                      aria-expanded={openDropdown === category}
                      aria-controls={dropdownId}
                    >
                      <span className="font-semibold">
                        {category === "space_required"
                          ? "Space Available"
                          : formatTagName(category)}
                      </span>
                      <span className="text-sm text-gray-600 dark:text-gray-400">
                        {selectedFilters[category].length > 0 &&
                          `(${selectedFilters[category].length})`}
                        <span className="ml-2">{openDropdown === category ? "▲" : "▼"}</span>
                      </span>
                    </button>

                    {openDropdown === category && (
                      <div
                        id={dropdownId}
                        role="group"
                        aria-label={`${category === "space_required" ? "Space Available" : formatTagName(category)} filters`}
                        className="absolute z-10 w-full mt-1 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded shadow-lg max-h-60 overflow-y-auto"
                      >
                        {displayValues.map((value) => (
                          <label
                            key={value}
                            className="flex items-center px-4 py-2 hover:bg-gray-100 dark:hover:bg-gray-600 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={selectedFilters[category].includes(value)}
                              onChange={() => toggleFilter(category, value)}
                              className="mr-3 w-4 h-4"
                            />
                            <span className="text-gray-900 dark:text-gray-100">
                              {formatTagValue(value)}
                            </span>
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {isConfigured && isAuthenticated && (
            <div className="mb-6 flex flex-wrap items-center gap-3">
              <label
                htmlFor="modal-favorites-only"
                className={`inline-flex items-center gap-3 rounded-lg border px-4 py-2.5 text-sm font-semibold transition-colors ${
                  favoriteSlugs.size === 0
                    ? "cursor-not-allowed border-gray-200 bg-gray-100 text-gray-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-500"
                    : "cursor-pointer border-gray-300 bg-gray-100 text-gray-900 hover:bg-gray-200 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 dark:hover:bg-gray-600"
                }`}
              >
                <input
                  id="modal-favorites-only"
                  type="checkbox"
                  checked={favoritesOnly}
                  disabled={favoriteSlugs.size === 0}
                  aria-describedby={
                    favoriteSlugs.size === 0 ? "modal-favorites-only-hint" : undefined
                  }
                  onChange={(event) => setFavoritesOnly(event.target.checked)}
                  className="h-4 w-4 rounded border-gray-300 text-usa-red focus:ring-usa-blue disabled:cursor-not-allowed dark:border-gray-500"
                />
                <span>My Favorites only</span>
              </label>
              {favoriteSlugs.size === 0 ? (
                <span
                  id="modal-favorites-only-hint"
                  className="text-xs text-gray-500 dark:text-gray-400"
                >
                  Save favorite drills first
                </span>
              ) : (
                <span className="text-xs text-gray-600 dark:text-gray-300">
                  ({favoriteSlugs.size} saved)
                </span>
              )}
            </div>
          )}

          {/* Active Filters Display */}
          {visibleActiveFilters.length > 0 && (
            <div className="mb-6 pb-6 border-b border-gray-300 dark:border-gray-600">
              <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-3">
                Active Filters:
              </h3>
              <div className="flex flex-wrap gap-2">
                {visibleActiveFilters.map(({ category, value }) => (
                  <div
                    key={`${category}-${value}`}
                    className="bg-usa-blue dark:bg-blue-700 text-white px-3 py-1 rounded-full flex items-center gap-2 text-sm"
                  >
                    <span>
                      {formatTagName(category)}: {formatTagValue(value)}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeFilter(category, value)}
                      className="hover:bg-blue-800 dark:hover:bg-blue-900 rounded-full w-5 h-5 flex items-center justify-center transition-colors"
                      aria-label={`Remove ${category} filter: ${value}`}
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Results count */}
          <div className="mb-4 text-center text-gray-700 dark:text-gray-300">
            {availableDrills.length} drill{availableDrills.length !== 1 ? "s" : ""}{" "}
            {availableDrills.length === 1 ? "matches" : "match"} your filters
          </div>
        </div>

        {/* Non-scrolling footer — action buttons always visible */}
        <div className="px-8 pb-8 flex gap-4 flex-shrink-0">
          <button
            type="button"
            onClick={getDrill}
            className="flex-1 bg-usa-blue hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-700 text-white font-bold py-3 px-6 rounded-lg transition-colors"
          >
            Get Drill
          </button>
          <button
            type="button"
            onClick={handleResetFilters}
            className="flex-1 bg-usa-red hover:bg-red-700 dark:bg-red-800 dark:hover:bg-red-900 text-white font-bold py-3 px-6 rounded-lg transition-colors"
          >
            Reset Filters
          </button>
          <button
            type="button"
            onClick={handleClose}
            className="flex-1 bg-gray-400 hover:bg-gray-500 dark:bg-gray-600 dark:hover:bg-gray-700 text-white font-bold py-3 px-6 rounded-lg transition-colors"
          >
            Cancel
          </button>
        </div>
      </Modal>
    </>
  );
}
