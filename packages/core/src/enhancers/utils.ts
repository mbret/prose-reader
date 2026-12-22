import { injectCSS, isHtmlElement } from "../utils/dom.ts"
import { extendReader } from "./extendReader.ts"
import type { EnhancerOutput, RootEnhancer } from "./types/enhancer.ts"

export const utilsEnhancer =
  <InheritOptions, InheritOutput extends EnhancerOutput<RootEnhancer>>(
    next: (options: InheritOptions) => InheritOutput,
  ) =>
  (
    options: InheritOptions,
  ): InheritOutput & {
    utils: {
      isOrIsWithinValidLink: (target: Event[`target`]) => boolean
      /**
       * Injects `styleTemplate` into the reader's document, with every
       * `${id}` replaced by the reader's id. The style is removed when the
       * reader is destroyed, or earlier by the function this returns.
       */
      injectScopedCSS: (scope: string, styleTemplate: string) => () => void
    }
  } => {
    const reader = next(options)

    const isOrIsWithinValidLink = (target: Event[`target`]) => {
      if (isHtmlElement(target)) {
        const link = target.nodeName === `a` ? target : target.closest(`a`)
        if (link?.getAttribute(`href`)) {
          return true
        }
      }

      return false
    }

    const injectScopedCSS = (scope: string, styleTemplate: string) => {
      // biome-ignore lint/suspicious/noTemplateCurlyInString: Expected
      const styleWithIdReplaced = styleTemplate.replaceAll("${id}", reader.id)

      const removeStyle = injectCSS(
        reader.context.document,
        `${scope}-${reader.id}`,
        styleWithIdReplaced,
      )

      reader.$.destroy$.subscribe(removeStyle)

      return removeStyle
    }

    return extendReader(reader, {
      utils: {
        isOrIsWithinValidLink,
        injectScopedCSS,
      },
    })
  }
