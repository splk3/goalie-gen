describe("Gatsby site URL", () => {
  const originalSiteUrl = process.env.GATSBY_SITE_URL;

  afterEach(() => {
    if (originalSiteUrl === undefined) {
      delete process.env.GATSBY_SITE_URL;
    } else {
      process.env.GATSBY_SITE_URL = originalSiteUrl;
    }
    jest.resetModules();
  });

  it("defaults to the production domain", () => {
    delete process.env.GATSBY_SITE_URL;

    jest.isolateModules(() => {
      const config =
        jest.requireActual<typeof import("./gatsby-config")>("./gatsby-config").default;
      expect(config.siteMetadata?.siteUrl).toBe("https://goaliegen.com");
    });
  });
});
