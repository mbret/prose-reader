const docs = "https://doc.prose-reader.com"

/**
 * The address of a page of the docs, from its path on the docs site, such as
 * `/learn/zoom`.
 */
export const docsUrl = (path: string) => `${docs}${path}`

/**
 * Where the website's pages send people. The demo is served by this app, at
 * `DEMO_BASE_PATH`.
 */
export const links = {
  docs: `${docs}/`,
  gettingStarted: docsUrl("/get-started/getting-started"),
  contact: docsUrl("/get-started/contact-community-links"),
  features: "/features",
  alternatives: "/alternatives",
  epub: docsUrl("/learn/contents-supports#epub"),
  comics: docsUrl("/learn/contents-supports#comics"),
  pdf: docsUrl("/learn/pdf"),
  kindle: docsUrl("/learn/contents-supports#mobi"),
  pagination: docsUrl("/learn/pagination"),
  enhancers: docsUrl("/learn/enhancers"),
  annotations: docsUrl("/learn/annotations"),
  narration: docsUrl("/enhancers/narration"),
  streamer: docsUrl("/learn/streamer"),
  reactReader: docsUrl("/react-reader/introduction"),
  reactNative: docsUrl("/react-native/introduction"),
  github: "https://github.com/mbret/prose-reader",
  githubIssues: "https://github.com/mbret/prose-reader/issues",
  discord: "https://discord.gg/dffDEgwNc5",
  oboku: "https://oboku.me/",
  author: "https://www.linkedin.com/in/maxime-bret/",
}
