# prose-reader-front

The website: the landing page, the demo and the 404 page. `README.md` says how
each one is built.

## Screenshots of the demo come from the capture

- Make every screenshot of the demo that the website shows with
  `pnpm run screenshots`, from `screenshots/scenes.spec.ts`. Never take one by
  hand or edit a captured one.
- A new screenshot gets a scene, named after what it shows, in the target
  whose viewport it needs. Import its images from `src/screenshots` by that
  name.
- Keep the scenes working. CI runs the capture only when the capture itself
  changes. After a change to the demo, to `@prose-reader/react-reader` or to a
  book that a scene opens, run it, fix the scenes it breaks, and commit the
  images that changed, rendered by the `screenshots` workflow (`README.md`,
  *Screenshots*).
