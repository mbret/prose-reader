import { Fieldset, Stack } from "@chakra-ui/react"
import type { RefitEnhancerOptions } from "@prose-reader/enhancer-refit"
import { memo } from "react"
import { useObserve } from "reactjrx"
import { SettingsDialog } from "../components/SettingsDialog.tsx"
import { Field } from "../components/ui/field.tsx"
import { Radio, RadioGroup } from "../components/ui/radio.tsx"
import { Slider } from "../components/ui/slider.tsx"
import { hasRefitEnhancer, useReader } from "../context/useReader.ts"

type OptionValue = RefitEnhancerOptions["viewportFit"]

export const RefitDialog = memo(
  ({ open, setOpen }: { open: boolean; setOpen: (open: boolean) => void }) => {
    const defaultCustomWidth = 60
    const reader = useReader()
    const readerWithRefit = hasRefitEnhancer(reader) ? reader : undefined
    const { data: refitSettings } = useObserve(
      () => readerWithRefit?.refit.settings$,
      [readerWithRefit],
    )

    return (
      <SettingsDialog open={open} onOpenChange={setOpen} title="Viewport fit">
        <Fieldset.Root>
          <Fieldset.HelperText>
            Adjust the viewport for a more comfortable reading experience.
          </Fieldset.HelperText>
          <Fieldset.Content>
            <Field label="Profile">
              <RadioGroup
                defaultValue={`fit` satisfies OptionValue}
                onValueChange={(e) => {
                  const value = e.value as OptionValue
                  readerWithRefit?.refit.update({
                    viewportFit: value,
                    customWidth: defaultCustomWidth,
                  })
                }}
                value={refitSettings?.viewportFit ?? `fit`}
              >
                <Stack gap={2}>
                  <Radio value={`desktop` satisfies OptionValue}>Desktop</Radio>
                  <Radio value={`tablet` satisfies OptionValue}>Tablet</Radio>
                  <Radio value={`fit` satisfies OptionValue}>
                    Full width (default)
                  </Radio>
                  <Radio value={`custom` satisfies OptionValue}>Custom</Radio>
                </Stack>
              </RadioGroup>
            </Field>
            <Slider
              label="Maximum width (%)"
              showValue
              max={100}
              min={10}
              step={1}
              disabled={refitSettings?.viewportFit !== `custom`}
              value={[refitSettings?.customWidth ?? defaultCustomWidth]}
              onValueChange={(e) => {
                const value = e.value[0] ?? 0

                readerWithRefit?.refit.update({
                  customWidth: value,
                })
              }}
            />
          </Fieldset.Content>
        </Fieldset.Root>
      </SettingsDialog>
    )
  },
)
