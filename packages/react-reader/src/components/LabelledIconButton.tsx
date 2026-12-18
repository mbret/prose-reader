import {
  IconButton,
  type IconButtonProps,
  Portal,
  Tooltip,
} from "@chakra-ui/react"

/**
 * A button that shows only an icon. Its label is its accessible name, and a
 * tooltip shows that label when the pointer is over the button or the
 * keyboard focuses it.
 *
 * It takes no `id`: the tooltip finds its button by the id it gives it. A
 * menu that the button opens gives its own id to its trigger, so it shares
 * that id through `buttonId`.
 */
export const LabelledIconButton = ({
  label,
  buttonId,
  ...iconButtonProps
}: Omit<IconButtonProps, "aria-label" | "id"> & {
  label: string
  buttonId?: string
}) => (
  <Tooltip.Root
    ids={buttonId === undefined ? undefined : { trigger: buttonId }}
    lazyMount
    unmountOnExit
    // Above its button, a tooltip covers no other button of the row. Where
    // there is no room above, as in the top bar, it shows under the button.
    positioning={{ placement: "top" }}
  >
    <Tooltip.Trigger asChild>
      <IconButton aria-label={label} {...iconButtonProps} />
    </Tooltip.Trigger>
    <Portal>
      <Tooltip.Positioner>
        <Tooltip.Content>{label}</Tooltip.Content>
      </Tooltip.Positioner>
    </Portal>
  </Tooltip.Root>
)
