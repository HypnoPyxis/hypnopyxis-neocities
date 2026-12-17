# HypnoPyxis

A customizable, single-page roleplay profile built with Eleventy, Nunjucks, CSS and vanilla JavaScript for Neocities.

**Website:** [hypnopyxis.neocities.org](https://hypnopyxis.neocities.org/)

> **Note:** The site is primarily designed for Spanish-language use. Codex is the main development assistant for implementing features, fixing bugs and maintaining the project.

## Requirements

- Node.js 26.14.0 (`.nvmrc`) and npm 11.21.3.

## Development

```sh
npm ci
npm run dev
```

Open [localhost:8080](http://localhost:8080).

Optional: run `npm run setup` to create `config/*.local.json` files for customization. Existing files are preserved; without local overrides, the site uses `config/*.example.json`.

## Build

```sh
npm run build
```

Generates the site in `_site/`, including configured local assets when available.

```sh
npm run build:public
```

Generates the same output using only example configuration and public placeholders, excluding local overrides and private assets. Each build replaces `_site/`.

Run `npm test` to check the project. See [HYPNO_PROJECT.md](HYPNO_PROJECT.md) for the specification and [AGENTS.md](AGENTS.md) for contributor rules.

The adult confirmation button stays synchronized with the checkbox when browsers restore form state on reload or history navigation. A restored check enables entry but does not accept the warning automatically.

Sound is hidden and excluded from builds by default for Neocities free accounts. Set `soundAvailable` to `true` in an effects override only on hosting that accepts audio; playback remains opt-in.

## Optional Neocities deployment

After successful public checks, the workflow can build with JSON from GitHub Secrets and authorized images from a private Cloudflare R2 bucket. It uses an isolated temporary workspace, uploads only changed site files, verifies their remote hashes and retains unrelated files. No build artifacts are uploaded to GitHub.

After merging into protected `main`, successful public checks automatically deploy to Neocities. Configure the `neocities` environment without required reviewers so deployment proceeds without a separate approval. Start setup with the manual workflow's **dry_run** option. See [deployment setup and testing](docs/deployment.md) for all Secret names, R2 paths and environment settings. `npm run deploy:check` validates the personalized pipeline without publishing; `npm run deploy` publishes with the same environment settings. Neither command changes your local configuration, private assets or `_site/`.

Commit messages use English and Conventional Commits; see [CONTRIBUTING.md](CONTRIBUTING.md).

## Optional Django archive

The **Historias en cifras** and **Comentarios** sections read public aggregate metrics and consented messages from the separate HypnoPyxis Django project. Configure URLs, labels and visibility in `site.community`; existing local overrides remain supported. On localhost it uses `http://localhost:8000`, and on hosted domains it uses the configured HTTPS API. Run the Django development server alongside `npm run dev` to test locally. **Mi espacio** opens the Django login and profile editor, including avatar uploads. No credentials or private role details are sent to the static site. If the API is unavailable, the profile and login link remain usable.

The static output still works on Neocities without a server runtime. See the sibling `HypnoPyxis-PythonAnywhere` project's README for invitation setup, tests and manual PythonAnywhere updates. This integration does not publish either site.

Deploy Django first, then update `HYPNO_SITE_JSON` with the production `community.baseUrl` if needed and publish the static site. New community fields inherit example defaults; no additional GitHub Secrets or R2 objects are required for comments and metrics. See [archive deployment and ongoing updates](docs/deployment.md#optional-django-archive-and-ongoing-updates) for the two-host checklist.

**Completed encounter counts and trust:** public cards show completed normal/hypnosis roles separately from completed interactions, labeled simply as roles and interactions. The API ranks by roles, then interactions, with stable ties. A normal/hypnosis role with JubilantNebula earns the trust heart regardless of state; an interaction alone does not. Names and photos remain hidden for anonymous profiles. Labels are configurable in `site.community`; existing local or Secret overrides of the four `completedRole(s)Label` / `completedInteraction(s)Label` fields take precedence over the new defaults.

**Archive layout:** three metrics (people, ongoing and completed encounters) sit immediately below About; public comments appear immediately before Credits. Both categories are included in the single desktop/mobile navigation, with configurable short labels; the metrics have no extra jump link. Silent profiles are omitted from comments while API ranking and pagination are retained. A small accessible heart overlays the avatar corner to indicate trust, including on a missing or unavailable photo; it is separate from the person's name. Both regions share the first API request, load when visible and provide in-tone retry messages if the archive is unavailable. Configure all copy in `site.community`; local overrides remain intact.
