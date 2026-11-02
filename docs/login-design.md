# Login design and branding

## Identity and approved reference

The product name is **Åben Bane**. A club installation may use **Åben Bane HIK** and the subtitle **HIK Tennis**. This identifies the club, not ownership of the app. The login footer states “Ikke en officiel HIK-app”. The values are **Spilleglæde · Gode kampe · Fællesskab**.

The approved reference supplied on 2026-10-28 is `Aaben Bane HIK loginside og logo.png`. Its two phone screens show the top and scrolled-down portions of one login page. The original was supplied at `C:\projects\Aaben Bane HIK loginside og logo.png`; that local path is not a build dependency.

The approved “Klassisk” icon contains a white strung racket, yellow tennis ball and straight court lines on dark blue. It was extracted from the reference, not redrawn. The older `AppTennisLogo*.png` and HIK crest files are not the current app identity.

## Presentation and preserved behavior

- Mobile uses one scrolling column: original hero artwork, login card, profile creation card, rules card, then legal/contact links. The artwork is a page background, not a separate image card. Court texture continues behind all cards and the footer, with dark navy at the top and light blue washes toward the bottom.
- Desktop uses the separately approved PC reference from 900 pixels: branding and values on the left, one visually continuous light card on the right containing login and profile creation, and discreet information links at the bottom. A full-screen dark blue tennis scene is supplied by `public/brand/login-desktop.webp`. Registration and recovery continue in the same card area; long forms can scroll without covering the footer.
- The original branding blends into the page using horizontal and vertical opacity masks. Desktop clips the old court/ball portion of the branding image so only the ball in the continuous desktop background remains. The mobile background and stacked cards are unchanged by the PC layout. All PC style overrides are restricted to widths of at least 900 pixels.
- The hero retains the reference's wordmark, club subtitle, values and tennis court as a raster image, with accessible text. Form text and controls remain HTML. The interface uses the existing Arial/Helvetica/system fallback stack; no separate font file was supplied.
- “Glemt pinkode?” is below the submit button on mobile and above it, aligned right, on desktop. “Opret profil” opens the existing registration form and still submits the `register` action with its existing privacy requirements.
- Members and administrators use the same login form. MFA enrollment, verification, recovery codes and remembered-device behavior remain separate existing flows.
- PIN reset, Enter-to-submit, notices, errors, rules, privacy, cookies and the contact email remain available. Login no longer automatically focuses an input, avoiding an immediately opened mobile keyboard.
- Presentation changes do not change database schemas, member records, authorization or match-planning rules.

## Source and maintenance

| File | Responsibility |
| --- | --- |
| `app/open-bane-app.tsx` | Login cards, existing form handlers, rules trigger and member header icon |
| `app/globals.css` | Scoped login styles and responsive layout |
| `app/layout.tsx` | Page metadata, theme color, browser and Apple icons |
| `app/manifest.ts` | Installed app name and 192/512-pixel icons |
| `public/brand/` | Extracted approved artwork and resized icons |
| `scripts/generate-app-icons.mjs` | Resizes the committed approved icon |

The login has its own legal links; the shared layout footer is hidden only while `.login-page` is present to avoid duplication. Other pages retain the shared footer.

See [asset provenance](../public/brand/README.md) for extraction coordinates. The source icon is approximately 274 pixels wide; the 512-pixel output is upscaled, not a high-resolution original. Request approved original artwork before replacing it. Do not invent a new logo or icon.

## Verification

For changes to these views:

1. Intercept `/api/**` with synthetic responses before opening the local page. Never exercise real member registration or reset email merely to verify styling.
2. Check 320- and 390-pixel mobile widths and a 1440-pixel desktop width for horizontal overflow, readable controls and accessible links.
3. Verify profile creation fields, required privacy acknowledgement and the `register` payload; PIN reset requests and reset-token submission; login via Enter; MFA verification/recovery navigation and return to login.
4. Open the rules dialog, privacy and cookies pages, and verify the contact link.
5. Check the manifest name and icon URLs, run TypeScript checks and compare lint findings with the existing baseline.

The initial implementation passed local Chromium checks at these widths with mocked API responses, including registration submission, PIN recovery and MFA navigation. TypeScript passed. Focused ESLint reported the same existing 70 errors and 14 warnings as the original main UI file. These checks do not establish physical-iPhone/Safari behavior, real email delivery, production authentication or deployment status. The one-off browser harness and screenshots were stored in ignored `.data/`; they are not a maintained test command.

The PC follow-up was checked at 900, 1024, 1440 and 1920 pixels, including a continuous login/profile card, recovery link above submit, clear footer placement, rules dialog and registration view. The existing form-flow checks also passed with a desktop viewport. At 320, 390 and 899 pixels, screenshots were pixel-identical when restoring the pre-PC DOM structure (removing only the desktop state class and the `display: contents` footer wrapper), with the development overlay hidden for comparison. This confirms those structural changes do not alter the mobile presentation.

## Authenticated member screens

The signed-in header continues the navy login palette with straight court lines and the existing approved app icon. Its profile button opens the complete profile form in a dialog, including privacy preferences, MFA settings when applicable, and logout. There is no separate Profile tab. Admin and SuperAdmin tabs retain their existing authorization and functionality.

Registration has three presentation states:

- Editing: hour tiles and one chronologically ordered, independently scrollable time list. The deadline and save action remain outside that scroll area. The existing confirmation dialog, selection validation and intermediate-time expansion are unchanged.
- Saved wishes: a confirmation banner, requested hours, selected times, deadline, edit and cancellation actions. “Meld afbud” invokes the existing cancellation action; it has the same eligibility restrictions as “Fjern mine ønsker”. Registered members are shown in an expandable list.
- Published plan with assigned matches: cancellation guidance opens the existing waitlist, replacement and rules dialogs. Assignment changes still use the existing match-plan workflow. Members without assigned matches retain the existing registration/waitlist eligibility.

Planning locks and deadlines continue to come from the existing registration helpers. Only the configured registration opening time appears directly below the registration heading (or saved confirmation); the open/closed status line and Admin reopening hint are omitted. The deadline remains beside the save action without a duplicate in the side column. Waitlist and replacement actions remain available in the side column. The former “Spillerunde, frist og regler” section has been removed. The decorative image under the published-plan guidance reuses the approved tennis-court asset; the illustrated player scene in the mockup is not available as a separate approved asset.

Use synthetic fixtures to verify these screens at compact mobile and desktop sizes. Check independent time scrolling, visible deadline/save controls, profile dialog access, existing action payloads, planning locks and replacement dialogs. These UI changes do not require a migration or deployment to verify locally.

The authenticated redesign was locally checked with synthetic data at 375×667, 390×844 and 1440×900: chronological time ordering, save-button visibility after scrolling, signup and cancellation action payloads, editing, planning locks, replacement dialog and profile popup. TypeScript and nine focused registration/signup tests passed. Screenshots and the one-off browser harness are in ignored `.data/`. Physical iPhone/Safari and Production were not exercised.

The registration editor uses compact hour tiles with the selection circle above the hour label and reduced spacing, without CSS/browser zoom or transform scaling. Time rows remain at least 44 pixels high; the list reserves room for four complete rows and scrolls independently. On unusually short viewports or with additional status messages, the card may grow and the page can scroll rather than clip controls or reduce text further.

The header also provides a separate, accessible “Log ud” icon next to the profile control, using the existing logout action. “Hej <first name>” appears below the profile icon. Both controls remain available on narrow screens; long first names wrap instead of hiding the logout button.

Header action order is logout on the left, then profile on the right, with a 16-pixel gap between the controls. The greeting sits below the profile icon and shares its right edge.

The main member tab bar is not a scroll container. On narrow screens, equal-width columns, compact spacing and text-only tab labels keep Tilmelding, Kampplan, Admin and SuperAdmin visible together. Decorative tab icons remain visible on desktop. Active indicators stay inside the bar.

Registration help icons appear immediately after “Vælg antal timer” and “Vælg de tider, du kan spille”, with their existing explanation dialogs. The general wishes help is attached to the hour-selection legend rather than the card title.

“Forklaring og regler” follows Kampplan in the member navigation. Registration guidance uses the current event opening/closing timestamps configured under “Åbn og luk tilmeldingen”; unauthenticated views without an event use generic guidance.

Under Tilmelding, the played-date list contains only the current round and dates after that round. Without a current round, it contains dates from today onward in Copenhagen time. The displayed count reflects that filtered list. Admin → Spilledage retains all dates and its existing management/history controls.

The registration sidebar shows “Se venteliste” and “Se tilmeldte” as matching expandable lists with counts. The waitlist reuses the same player details and match-specific replacement suggestions as the existing dialog; published-plan guidance can still open that dialog.

On mobile, the time list can shrink when browser chrome or the safe area reduces usable height. The save area remains outside that scrolling list, has bottom safe-area padding, and stays visible at the bottom of the card. Short screens may show fewer than four complete time rows so the save action is not clipped.

Both expandable member lists point their disclosure arrow right when collapsed and down when expanded, driven by the native `details[open]` state.

“Baner og tider” is generated from the current court-order and signup-time settings, including login help. Displayed courts are sorted numerically and compressed into consecutive ranges; gaps are preserved and the configured optimizer preference order is never mutated. Groups without courts or times are omitted.

On mobile, Tilmelding, Kampplan and Forklaring og regler share the first navigation row. Administrative tabs use a second row when present. Authentication transitions reset page scroll to the top after rendering; background refreshes do not reset the member's reading position.
