# CI/CD and Deployments

Goalie Gen utilizes GitHub Actions and cloud deployment platforms for continuous integration, automated linting/testing, and static site hosting. This document details the CI workflows and deployment configurations.

---

## 🔄 GitHub Actions Workflows

All workflows are configured in `.github/workflows/`.

| Workflow                     | File                           | Trigger                                                                 | Purpose                                                                                                                |
| ---------------------------- | ------------------------------ | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| **Test Build**               | `test-build.yml`               | PRs to any branch, manual triggers, or weekly Saturdays at 3:00 AM UTC  | Runs full Jest test suites, verifies Gatsby builds, and asserts that compilation succeeds.                             |
| **Test Document Generators** | `test-document-generators.yml` | PRs to any branch, manual triggers, or weekly Saturdays at 3:30 AM UTC  | Runs all CLI document generators (default + custom args), validates generated DOCX/PDF outputs, and uploads artifacts. |
| **Lint Codebase**            | `super-linter.yml`             | Push to any branch, weekly Saturdays at 2:00 AM UTC, or manual dispatch | Validates quality using formatting checkers. Biome linters are disabled to prevent conflicts.                          |
| **CodeQL Advanced**          | `codeql.yml`                   | Push/PR to `main` branch, weekly Sundays                                | Runs GitHub CodeQL security scanning for vulnerabilities.                                                              |
| **Update Docs Agent**        | `update-docs-agent.lock.yml`   | Manual dispatch (weekly schedule currently commented out)               | Runs an AI docs-maintenance workflow. Pull requests from this workflow are forbidden from modifying GitHub workflows.  |
| **Copilot Setup Steps**      | `copilot-setup-steps.yml`      | Manual dispatch or edits to this workflow file                          | Integrates environment dependencies for GitHub Copilot Agent setup processes.                                          |

---

## 🚀 Deployment Targets & Configurations

### Cloudflare Pages

- **Production URL**: `https://goaliegen.com`
- **Production deployment**: Commits and merges to `main`.
- **Preview deployments**: Pull requests and pushes to other branches are tested through Cloudflare Pages previews.
- **Configuration**: Deployment variables and routes are configured in `wrangler.jsonc`.
- **Security headers**: `static/_headers` defines the production headers. Gatsby updates the CSP hashes from built HTML during `onPostBuild`; do not edit the generated `public/_headers` file.
- **API catalog**: `static/.well-known/api-catalog` lists Cloudflare's Search for Agents endpoint, with its OpenAPI description in `static/.well-known/search-openapi.json`. Update both if that Cloudflare feature is disabled or its interface changes.
