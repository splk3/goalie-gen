import * as React from "react";
import { Link, graphql } from "gatsby";
import Seo from "../components/SEO";
import PageLayout from "../components/PageLayout";
import Pagination from "../components/Pagination";
import { buildCacheBustedAssetPath } from "../utils/staticAsset";
import { FRESH_CONTENT_WINDOW_MS } from "../utils/constants";
import {
  DEFAULT_FILTER_STATE,
  FilterState,
  SPACE_AVAILABLE_VALUES,
  useDrillFilters,
} from "../hooks/useDrillFilters";
import ShareButton from "../components/ShareButton";
import BackLinkButton from "../components/BackLinkButton";
import { drillMarkdownToSearchText } from "../utils/drillMarkdown";
import { useAuth } from "../context/AuthContext";
import { useDrillEngagement } from "../context/DrillEngagementContext";
import DrillStarRating from "../components/DrillStarRating";
import DrillFavoriteButton from "../components/DrillFavoriteButton";

interface DrillNode {
  slug: string;
  name: string;
  description?: string;
  drill_steps: string | string[];
  coaching_focus_points: string | string[];
  shooter_focus_points?: string | string[];
  drill_image?: string;
  drill_creation_date: string;
  drill_updated_date?: string;
  tags: {
    skill_level?: string[];
    team_drill?: string;
    age_level?: string[];
    fundamental_skill?: string[];
    skating_skill?: string[];
    equipment?: string[];
    space_required?: string[];
    game_situations?: string[];
  };
}

interface GoalieDrillsProps {
  data: {
    allDrill: {
      nodes: DrillNode[];
    };
  };
  location?: {
    search: string;
  };
}

type SortOrder =
  | "created_newest"
  | "created_oldest"
  | "updated_newest"
  | "updated_oldest"
  | "highest_rated"
  | "most_favorited";

interface DrillCardData extends DrillNode {
  imageUrl: string;
  creationTimestamp: number | null;
  updatedTimestamp: number | null;
  isNewContent: boolean;
  isUpdatedContent: boolean;
  searchableText: string;
}

const FILTER_STATE_KEYS: Array<keyof FilterState> = [
  "skill_level",
  "team_drill",
  "age_level",
  "fundamental_skill",
  "skating_skill",
  "equipment",
  "space_required",
  "game_situations",
];

const parseTimestamp = (value?: string): number | null => {
  if (!value) {
    return null;
  }

  const timestamp = new Date(value).getTime();
  return Number.isNaN(timestamp) ? null : timestamp;
};

const isTimestampWithinLast30Days = (timestamp: number | null, nowTimestamp: number): boolean => {
  if (timestamp === null || timestamp > nowTimestamp) {
    return false;
  }

  return nowTimestamp - timestamp <= FRESH_CONTENT_WINDOW_MS;
};

const parseFiltersFromSearchParams = (searchParams: URLSearchParams): FilterState => {
  const parsedFilters: FilterState = {
    ...DEFAULT_FILTER_STATE,
  };

  FILTER_STATE_KEYS.forEach((category) => {
    const paramValue = searchParams.get(category);
    if (!paramValue) {
      return;
    }

    parsedFilters[category] = paramValue
      .split(",")
      .map((value) => value.trim())
      .filter((value) =>
        category === "space_required" ? SPACE_AVAILABLE_VALUES.includes(value) : Boolean(value)
      )
      .sort();
  });

  return parsedFilters;
};

const areFiltersEqual = (left: FilterState, right: FilterState): boolean => {
  return FILTER_STATE_KEYS.every((category) => {
    const leftValues = left[category];
    const rightValues = right[category];
    if (leftValues.length !== rightValues.length) {
      return false;
    }

    return leftValues.every((value, index) => value === rightValues[index]);
  });
};

const parsePageFromSearchParams = (searchParams: URLSearchParams): number => {
  const pageParam = searchParams.get("page");
  if (!pageParam) {
    return 1;
  }

  const parsed = parseInt(pageParam, 10);
  return !Number.isNaN(parsed) && parsed > 0 ? parsed : 1;
};

const parseSortFromSearchParams = (searchParams: URLSearchParams): SortOrder => {
  const sortParam = searchParams.get("sort");
  if (
    sortParam === "created_newest" ||
    sortParam === "created_oldest" ||
    sortParam === "updated_newest" ||
    sortParam === "updated_oldest" ||
    sortParam === "highest_rated" ||
    sortParam === "most_favorited"
  ) {
    return sortParam;
  }

  return "updated_newest";
};

const parseFavoritesFromSearchParams = (searchParams: URLSearchParams): boolean => {
  const favoritesParam = searchParams.get("favorites");
  return favoritesParam === "1" || favoritesParam === "true";
};

const compareTimestampsDesc = (a: number | null, b: number | null): number => {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return b - a;
};

const parseTextQueryFromSearchParams = (searchParams: URLSearchParams): string => {
  return searchParams.get("q") || "";
};

const URL_QUERY_DEBOUNCE_MS = 300;

export default function GoalieDrills({ data, location }: GoalieDrillsProps) {
  const { isConfigured, isAuthenticated, openAuthModal } = useAuth();
  const { favoriteSlugs, getStats } = useDrillEngagement();
  const search = location?.search || "";
  const initialSearchParams = React.useMemo(() => new URLSearchParams(search), [search]);
  const browseTimestamp = React.useMemo(() => Date.now(), []);
  const drills = React.useMemo<DrillCardData[]>(
    () =>
      data.allDrill.nodes.map((node) => {
        const image = node.drill_image || "placeholder.png";
        const creationTimestamp = parseTimestamp(node.drill_creation_date);
        const explicitUpdatedTimestamp = parseTimestamp(node.drill_updated_date);
        const searchableText = [
          node.name,
          drillMarkdownToSearchText(node.description || ""),
          drillMarkdownToSearchText(node.drill_steps),
          drillMarkdownToSearchText(node.coaching_focus_points),
          drillMarkdownToSearchText(node.shooter_focus_points || ""),
        ]
          .join(" ")
          .toLowerCase();
        const isNewContent = isTimestampWithinLast30Days(creationTimestamp, browseTimestamp);
        const isUpdatedContent = isTimestampWithinLast30Days(
          explicitUpdatedTimestamp,
          browseTimestamp
        );

        return {
          ...node,
          imageUrl: buildCacheBustedAssetPath(`/drills/${node.slug}/${image}`),
          creationTimestamp,
          updatedTimestamp: explicitUpdatedTimestamp ?? creationTimestamp,
          isNewContent,
          isUpdatedContent,
          searchableText,
        };
      }),
    [browseTimestamp, data.allDrill.nodes]
  );

  const initialFilters = React.useMemo<FilterState>(
    () => parseFiltersFromSearchParams(initialSearchParams),
    [initialSearchParams]
  );
  const initialPage = React.useMemo(
    () => parsePageFromSearchParams(initialSearchParams),
    [initialSearchParams]
  );
  const initialSort = React.useMemo<SortOrder>(
    () => parseSortFromSearchParams(initialSearchParams),
    [initialSearchParams]
  );
  const initialTextQuery = React.useMemo(
    () => parseTextQueryFromSearchParams(initialSearchParams),
    [initialSearchParams]
  );
  const initialFavoritesOnly = React.useMemo<boolean>(
    () => parseFavoritesFromSearchParams(initialSearchParams),
    [initialSearchParams]
  );

  const {
    selectedFilters,
    setSelectedFilters,
    tagCategories,
    filteredDrills,
    toggleFilter,
    removeFilter,
    resetFilters,
    formatTagName,
    formatTagValue,
    activeFilters,
  } = useDrillFilters(drills, initialFilters, {
    spaceMatching: "capacity",
  });

  // State for pagination - initialize from URL if present
  const [currentPage, setCurrentPage] = React.useState<number>(initialPage);
  const itemsPerPage = 15;

  // State for sorting - initialize from URL if present
  const [sortOrder, setSortOrder] = React.useState<SortOrder>(initialSort);
  const [textQuery, setTextQuery] = React.useState<string>(initialTextQuery);
  const [debouncedTextQuery, setDebouncedTextQuery] = React.useState<string>(
    initialTextQuery.trim()
  );
  const [favoritesOnly, setFavoritesOnly] = React.useState<boolean>(initialFavoritesOnly);

  // State for dropdown visibility
  const [openDropdown, setOpenDropdown] = React.useState<string | null>(null);
  const dropdownRef = React.useRef<HTMLDivElement>(null);
  const hasMountedRef = React.useRef(false);
  const suppressNextPageResetRef = React.useRef(false);
  const selectedFiltersRef = React.useRef(initialFilters);
  const textQueryRef = React.useRef(initialTextQuery);
  const favoritesOnlyRef = React.useRef(initialFavoritesOnly);

  React.useEffect(() => {
    selectedFiltersRef.current = selectedFilters;
  }, [selectedFilters]);

  React.useEffect(() => {
    textQueryRef.current = textQuery;
  }, [textQuery]);

  React.useEffect(() => {
    favoritesOnlyRef.current = favoritesOnly;
  }, [favoritesOnly]);

  React.useEffect(() => {
    const params = new URLSearchParams(search);
    const nextFilters = parseFiltersFromSearchParams(params);
    const nextPage = parsePageFromSearchParams(params);
    const nextSort = parseSortFromSearchParams(params);
    const nextTextQuery = parseTextQueryFromSearchParams(params);
    const nextFavoritesOnly = parseFavoritesFromSearchParams(params);
    const filtersWillChange = !areFiltersEqual(selectedFiltersRef.current, nextFilters);
    const textWillChange = textQueryRef.current.trim() !== nextTextQuery.trim();
    const favoritesWillChange = favoritesOnlyRef.current !== nextFavoritesOnly;

    if (filtersWillChange || textWillChange || favoritesWillChange) {
      suppressNextPageResetRef.current = true;
    }

    setSelectedFilters((previous) => {
      return areFiltersEqual(previous, nextFilters) ? previous : nextFilters;
    });
    setCurrentPage((previous) => (previous === nextPage ? previous : nextPage));
    setSortOrder((previous) => (previous === nextSort ? previous : nextSort));
    setTextQuery((previous) => {
      return previous.trim() === nextTextQuery.trim() ? previous : nextTextQuery;
    });
    setFavoritesOnly((previous) => (previous === nextFavoritesOnly ? previous : nextFavoritesOnly));
  }, [search, setSelectedFilters]);

  React.useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setDebouncedTextQuery(textQuery.trim());
    }, URL_QUERY_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [textQuery]);

  const normalizedTextQuery = React.useMemo(() => textQuery.trim().toLowerCase(), [textQuery]);

  const textFilteredDrills = React.useMemo(() => {
    const textMatched = normalizedTextQuery
      ? filteredDrills.filter((drill) => drill.searchableText.includes(normalizedTextQuery))
      : filteredDrills;

    if (!favoritesOnly || !isConfigured) {
      return textMatched;
    }

    if (!isAuthenticated) {
      return [];
    }

    return textMatched.filter((drill) => favoriteSlugs.has(drill.slug));
  }, [
    favoriteSlugs,
    favoritesOnly,
    filteredDrills,
    isAuthenticated,
    isConfigured,
    normalizedTextQuery,
  ]);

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

  // Sort drills based on sortOrder
  const sortedDrills = React.useMemo(() => {
    const sorted = [...textFilteredDrills];

    sorted.sort((a, b) => {
      if (sortOrder === "highest_rated") {
        const statsA = getStats(a.slug);
        const statsB = getStats(b.slug);
        const aRated = statsA.rating_count > 0 && statsA.average_rating !== null;
        const bRated = statsB.rating_count > 0 && statsB.average_rating !== null;

        if (aRated !== bRated) {
          return aRated ? -1 : 1;
        }

        if (aRated && bRated) {
          const averageDiff = (statsB.average_rating as number) - (statsA.average_rating as number);
          if (averageDiff !== 0) {
            return averageDiff;
          }

          const countDiff = statsB.rating_count - statsA.rating_count;
          if (countDiff !== 0) {
            return countDiff;
          }
        }

        return compareTimestampsDesc(a.updatedTimestamp, b.updatedTimestamp);
      }

      if (sortOrder === "most_favorited") {
        const statsA = getStats(a.slug);
        const statsB = getStats(b.slug);
        const favoriteDiff = statsB.favorite_count - statsA.favorite_count;
        if (favoriteDiff !== 0) {
          return favoriteDiff;
        }

        const averageDiff = (statsB.average_rating ?? -1) - (statsA.average_rating ?? -1);
        if (averageDiff !== 0) {
          return averageDiff;
        }

        return compareTimestampsDesc(a.updatedTimestamp, b.updatedTimestamp);
      }

      const isUpdatedSort = sortOrder === "updated_newest" || sortOrder === "updated_oldest";
      const dateA = isUpdatedSort ? a.updatedTimestamp : a.creationTimestamp;
      const dateB = isUpdatedSort ? b.updatedTimestamp : b.creationTimestamp;
      if (dateA === null && dateB === null) return 0;
      if (dateA === null) return 1;
      if (dateB === null) return -1;

      // Sort based on direction (newest vs oldest)
      const isNewest = sortOrder === "created_newest" || sortOrder === "updated_newest";
      return isNewest ? dateB - dateA : dateA - dateB;
    });

    return sorted;
  }, [getStats, sortOrder, textFilteredDrills]);

  // Reset to page 1 when filters change
  // Use a stable key to prevent unnecessary rerenders
  const filterKey = React.useMemo(() => {
    // Create a stable key by sorting categories and their values
    const sortedEntries = Object.entries(selectedFilters)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, values]) => `${key}:${[...values].sort().join(",")}`)
      .join("|");
    return sortedEntries;
  }, [selectedFilters]);

  React.useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      return;
    }

    if (suppressNextPageResetRef.current) {
      suppressNextPageResetRef.current = false;
      return;
    }

    setCurrentPage(1);
  }, [filterKey, normalizedTextQuery, favoritesOnly]);

  // Keep page/sort/text query state synchronized with the URL in one atomic update
  React.useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const searchParams = new URLSearchParams(window.location.search);
    FILTER_STATE_KEYS.forEach((category) => {
      const values = selectedFilters[category];
      if (values.length === 0) {
        searchParams.delete(category);
        return;
      }

      const serializedValues = [...values].sort().join(",");
      searchParams.set(category, serializedValues);
    });

    if (currentPage > 1) {
      searchParams.set("page", String(currentPage));
    } else {
      searchParams.delete("page");
    }

    if (sortOrder !== "updated_newest") {
      searchParams.set("sort", sortOrder);
    } else {
      searchParams.delete("sort");
    }

    if (debouncedTextQuery) {
      searchParams.set("q", debouncedTextQuery);
    } else {
      searchParams.delete("q");
    }

    if (favoritesOnly) {
      searchParams.set("favorites", "1");
    } else {
      searchParams.delete("favorites");
    }

    const url = new URL(window.location.href);
    url.search = searchParams.toString();

    window.history.replaceState(null, "", url);
  }, [currentPage, debouncedTextQuery, favoritesOnly, selectedFilters, sortOrder]);

  const handleResetFilters = React.useCallback(() => {
    resetFilters();
    setTextQuery("");
    setFavoritesOnly(false);
  }, [resetFilters]);

  const handleFavoritesToggle = React.useCallback(() => {
    if (!isAuthenticated) {
      if (favoritesOnly) {
        setFavoritesOnly(false);
        return;
      }

      openAuthModal({
        mode: "sign_in",
        reason: "Sign in to filter your favorite drills",
        returnTo: "/goalie-drills?favorites=1",
      });
      return;
    }

    setFavoritesOnly((previous) => !previous);
  }, [favoritesOnly, isAuthenticated, openAuthModal]);

  // Calculate pagination values
  const totalPages = Math.ceil(sortedDrills.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const paginatedDrills = sortedDrills.slice(startIndex, endIndex);

  return (
    <PageLayout>
      <div className="bg-usa-red dark:bg-red-900 text-usa-white p-8 rounded-lg shadow-lg mb-8">
        <div className="flex flex-col md:flex-row items-center gap-6">
          <div className="flex-1">
            <h1 className="text-4xl font-bold mb-4">Goalie Drills</h1>
            <p className="text-lg mb-4">
              Develop your goalies during goalie-focused time or involve the whole team!
            </p>
            <p className="text-lg mb-4">Drills require only 10-15 minutes of practice time.</p>
            <p className="text-lg">
              All drills created and organized in CoachThem. CoachThem has generously sponsored the
              projects on this site to enable the team to collaborate on drill design using
              CoachThem&apos;s digital drill drawing and design tools. For more information about
              CoachThem, visit{" "}
              <a
                href="https://coachthem.com/sports/ice-hockey"
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-usa-blue dark:hover:text-blue-400"
              >
                CoachThem.com
              </a>
              .
            </p>
          </div>
          <div className="flex-shrink-0 w-full md:w-auto flex flex-wrap justify-center md:justify-end gap-3">
            <ShareButton
              label="Share"
              title="Goalie Drills — Goalie Gen"
              className="inline-flex items-center gap-2 justify-center rounded-md bg-white dark:bg-white/90 px-4 py-2 font-semibold text-usa-red transition-colors hover:bg-gray-100 dark:hover:bg-white"
            />
            <a
              href="https://github.com/splk3/goalie-gen/issues/new?template=new-drill-template.yml"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center rounded-md bg-white dark:bg-white/90 px-4 py-2 font-semibold text-usa-red transition-colors hover:bg-gray-100 dark:hover:bg-white"
            >
              Share a Drill Idea
            </a>
          </div>
        </div>
      </div>

      {/* Sort Section */}
      <div className="bg-white dark:bg-gray-800 p-4 rounded-lg shadow-lg mb-4">
        <div className="flex items-center justify-between">
          <span className="text-gray-900 dark:text-gray-100 font-semibold">
            Showing {sortedDrills.length} drill{sortedDrills.length !== 1 ? "s" : ""}
          </span>
          <div className="flex items-center gap-2">
            <label htmlFor="sort-select" className="text-gray-900 dark:text-gray-100 font-semibold">
              Sort by:
            </label>
            <select
              id="sort-select"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as SortOrder)}
              className="bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-gray-100 px-4 py-2 rounded border border-gray-300 dark:border-gray-600 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
            >
              <option value="created_newest">Creation Date: Newest First</option>
              <option value="created_oldest">Creation Date: Oldest First</option>
              <option value="updated_newest">Updated Date: Newest First</option>
              <option value="updated_oldest">Updated Date: Oldest First</option>
              {(isConfigured ||
                sortOrder === "highest_rated" ||
                sortOrder === "most_favorited") && (
                <>
                  <option value="highest_rated">Highest Rated</option>
                  <option value="most_favorited">Most Favorited</option>
                </>
              )}
            </select>
          </div>
        </div>
      </div>

      {/* Filter Section */}
      <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-lg mb-8">
        <h2 className="text-2xl font-bold text-usa-blue dark:text-blue-400 mb-4">Filter Drills</h2>

        {/* Filter Dropdowns */}
        <div ref={dropdownRef} className="grid md:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
          {Object.entries(tagCategories).map(([category, values]) => {
            const filterCategory = category as keyof FilterState;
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
                  aria-haspopup="listbox"
                  aria-controls={dropdownId}
                >
                  <span className="font-semibold">
                    {category === "space_required" ? "Space Available" : formatTagName(category)}
                  </span>
                  <span className="text-sm text-gray-600 dark:text-gray-400">
                    {selectedFilters[filterCategory].length > 0 &&
                      `(${selectedFilters[filterCategory].length})`}
                    <span className="ml-2">{openDropdown === category ? "▲" : "▼"}</span>
                  </span>
                </button>

                {openDropdown === category && (
                  <div
                    id={dropdownId}
                    role="listbox"
                    className="absolute z-10 w-full mt-1 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded shadow-lg max-h-60 overflow-y-auto"
                  >
                    {displayValues.map((value) => (
                      <label
                        key={value}
                        className="flex items-center px-4 py-2 hover:bg-gray-100 dark:hover:bg-gray-600 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={selectedFilters[filterCategory].includes(value)}
                          onChange={() => toggleFilter(filterCategory, value)}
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

        <div className="mb-6">
          <label
            htmlFor="drill-text-search"
            className="block text-gray-900 dark:text-gray-100 font-semibold mb-2"
          >
            Text Search
          </label>
          <input
            id="drill-text-search"
            type="search"
            value={textQuery}
            onChange={(event) => setTextQuery(event.target.value)}
            placeholder="Search title, description, steps, and focus points"
            className="w-full bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-gray-100 px-4 py-2 rounded border border-gray-300 dark:border-gray-600"
          />
        </div>

        {/* Favorites Toggle & Reset Button */}
        <div
          className={`flex flex-wrap items-center gap-4 ${
            isConfigured ? "justify-between" : "justify-end"
          }`}
        >
          {isConfigured && (
            <div className="flex items-center gap-3">
              <label
                htmlFor="favorites-only-filter"
                className="inline-flex cursor-pointer items-center gap-2.5 rounded border border-gray-300 bg-gray-100 px-4 py-2 font-semibold text-gray-900 transition-colors hover:bg-gray-200 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 dark:hover:bg-gray-600"
              >
                <input
                  id="favorites-only-filter"
                  type="checkbox"
                  checked={favoritesOnly}
                  onChange={handleFavoritesToggle}
                  className="h-4 w-4 rounded border-gray-300 text-usa-red focus:ring-usa-blue dark:border-gray-500"
                />
                <span>Favorites Only</span>
              </label>
              {isAuthenticated && (
                <span className="text-sm text-gray-600 dark:text-gray-300">
                  ({favoriteSlugs.size} saved)
                </span>
              )}
            </div>
          )}
          <button
            type="button"
            onClick={handleResetFilters}
            className="bg-usa-red hover:bg-red-700 dark:bg-red-800 dark:hover:bg-red-900 text-white font-semibold py-2 px-6 rounded transition-colors"
          >
            Reset Filters
          </button>
        </div>

        {/* Active Filters Display */}
        {(activeFilters.length > 0 || (isConfigured && favoritesOnly)) && (
          <div className="mt-6 pt-6 border-t border-gray-300 dark:border-gray-600">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-3">
              Active Filters:
            </h3>
            <div className="flex flex-wrap gap-2">
              {isConfigured && favoritesOnly && (
                <div className="bg-usa-blue dark:bg-blue-700 text-white px-3 py-1 rounded-full flex items-center gap-2">
                  <span className="text-sm">Favorites: Saved Drills</span>
                  <button
                    type="button"
                    onClick={() => setFavoritesOnly(false)}
                    className="hover:bg-blue-800 dark:hover:bg-blue-900 rounded-full w-5 h-5 flex items-center justify-center transition-colors"
                    aria-label="Remove favorites filter"
                  >
                    ✕
                  </button>
                </div>
              )}
              {activeFilters.map(({ category, value }) => (
                <div
                  key={`${category}-${value}`}
                  className="bg-usa-blue dark:bg-blue-700 text-white px-3 py-1 rounded-full flex items-center gap-2"
                >
                  <span className="text-sm">
                    {category === "space_required" ? "Space Available" : formatTagName(category)}:{" "}
                    {formatTagValue(value)}
                  </span>
                  <button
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
      </div>

      {favoritesOnly && isConfigured && !isAuthenticated && (
        <div
          role="status"
          className="mb-6 rounded-lg border border-blue-200 bg-blue-50 p-4 text-blue-950 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-100"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-semibold">Sign in to view your favorite drills</p>
              <p className="text-sm text-blue-900/80 dark:text-blue-200/80">
                Your saved favorites are linked to your Goalie Gen account.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  openAuthModal({
                    mode: "sign_in",
                    returnTo: "/goalie-drills?favorites=1",
                  })
                }
                className="rounded bg-usa-blue px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-700"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => setFavoritesOnly(false)}
                className="rounded border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-800 transition-colors hover:bg-gray-100 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
              >
                Show All Drills
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8 mb-8">
        {paginatedDrills.map((drill) => (
          <article
            key={drill.slug}
            className="bg-white dark:bg-gray-800 rounded-lg shadow-lg overflow-hidden hover:shadow-xl transition-shadow flex flex-col"
          >
            <Link to={`/drills/${drill.slug}`} aria-label={drill.name} className="block flex-1">
              <div className="aspect-video bg-gray-200 dark:bg-gray-700">
                <img
                  src={drill.imageUrl}
                  alt=""
                  className="w-full h-full object-contain"
                  loading="lazy"
                  decoding="async"
                />
              </div>
              <div className="p-6">
                <h2
                  className="text-xl font-bold text-usa-blue dark:text-blue-400 mb-4"
                  aria-hidden="true"
                >
                  {drill.name}
                </h2>
                <div className="flex items-end justify-between gap-4">
                  <span
                    aria-hidden="true"
                    className="inline-block bg-usa-blue dark:bg-blue-600 text-white font-semibold py-2 px-6 rounded"
                  >
                    View Drill
                  </span>
                  <div className="text-right text-sm text-gray-700 dark:text-gray-300">
                    {drill.isUpdatedContent && (
                      <p className="flex items-center justify-end gap-1 font-semibold">
                        <img
                          src={buildCacheBustedAssetPath("/images/fire.svg")}
                          alt=""
                          aria-hidden="true"
                          className="w-4 h-4"
                          loading="lazy"
                          decoding="async"
                        />
                        Updated Content!
                      </p>
                    )}
                    {!drill.isUpdatedContent && drill.isNewContent && (
                      <p className="flex items-center justify-end gap-1 font-semibold">
                        <img
                          src={buildCacheBustedAssetPath("/images/fire.svg")}
                          alt=""
                          aria-hidden="true"
                          className="w-4 h-4"
                          loading="lazy"
                          decoding="async"
                        />
                        New Content!
                      </p>
                    )}
                    {drill.tags.team_drill === "yes" && (
                      <p className="flex items-center justify-end gap-1 font-semibold">
                        <img
                          src={buildCacheBustedAssetPath("/images/trophy.svg")}
                          alt=""
                          aria-hidden="true"
                          className="w-4 h-4"
                          loading="lazy"
                          decoding="async"
                        />
                        Team Drill!
                      </p>
                    )}
                    {drill.drill_updated_date && (
                      <p>
                        <span className="font-semibold">Updated:</span> {drill.drill_updated_date}
                      </p>
                    )}
                    <p>
                      <span className="font-semibold">Created:</span> {drill.drill_creation_date}
                    </p>
                  </div>
                </div>
              </div>
            </Link>
            {isConfigured && (
              <div className="px-6 py-3 border-t border-gray-200 dark:border-gray-700 flex items-center justify-between gap-2">
                <DrillStarRating slug={drill.slug} drillName={drill.name} mode="compact" />
                <DrillFavoriteButton slug={drill.slug} drillName={drill.name} size="sm" />
              </div>
            )}
          </article>
        ))}
      </div>

      {/* Pagination Controls */}
      <Pagination currentPage={currentPage} totalPages={totalPages} onPageChange={setCurrentPage} />

      <div className="mt-8 text-center">
        <BackLinkButton to="/" className="w-full max-w-xs sm:w-auto">
          Back to Home
        </BackLinkButton>
      </div>

      <div className="mt-8">
        <a href="https://coachthem.com/sports/ice-hockey" target="_blank" rel="noopener noreferrer">
          <img
            src="/images/coachthem/ct-banner.png"
            alt="CoachThem"
            className="w-full h-auto dark:opacity-90 dark:brightness-90"
          />
        </a>
      </div>
    </PageLayout>
  );
}

export const Head = () => <Seo title="Goalie Drills" />;

export const query = graphql`
  query GoalieDrillsPage {
    allDrill {
      nodes {
        slug
        name
        description
        drill_steps
        coaching_focus_points
        shooter_focus_points
        drill_image
        drill_creation_date
        drill_updated_date
        tags {
          skill_level
          team_drill
          age_level
          fundamental_skill
          skating_skill
          equipment
          space_required
          game_situations
        }
      }
    }
  }
`;
